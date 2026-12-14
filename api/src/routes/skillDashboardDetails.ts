import { Router, Request, Response, NextFunction } from 'express';
import type { SkillQuarter } from '@prisma/client';
import prisma from '../db';
import { NotFoundError, UnauthorizedError } from '../errors';
import { parsedBody, parsedParams, parsedQuery, validate } from '../middleware/validate';
import {
  assignGroupMembersSchema,
  skillDashboardGroupMemberParamsSchema,
  skillDashboardGroupParamsSchema,
  skillDashboardPeriodQuerySchema,
  skillDashboardSkillParamsSchema,
} from '../schemas/skillDashboard';
import {
  calculateDistinctAssessedEmployees,
  calculateGroupActualLevel,
  calculateGroupTargetLevel,
  calculateLevelDistribution,
  calculateSkillActualLevel,
  calculateSkillGap,
} from '../services/skillDashboardMetrics';

const QUARTER_RANK: Record<SkillQuarter, number> = {
  Q1: 1,
  Q2: 2,
  Q3: 3,
  Q4: 4,
};

function getLatestAssessedAt(
  assessments: Array<{ assessedAt: Date | string }>,
): string | null {
  let latestMs: number | null = null;
  for (const item of assessments) {
    const ms = new Date(item.assessedAt).getTime();
    if (Number.isFinite(ms) && (latestMs === null || ms > latestMs)) {
      latestMs = ms;
    }
  }
  return latestMs === null ? null : new Date(latestMs).toISOString();
}

const router = Router();

// ─── GET /api/skill-dashboard/groups/:groupId — Capability Group Detail (SD-18) ─
router.get(
  '/groups/:groupId',
  validate({
    params: skillDashboardGroupParamsSchema,
    query: skillDashboardPeriodQuerySchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { groupId } = parsedParams<typeof skillDashboardGroupParamsSchema>(req);
      const { year, quarter } = parsedQuery<typeof skillDashboardPeriodQuerySchema>(req);

      const group = await prisma.capabilityGroup.findUnique({
        where: { id: groupId },
      });

      if (!group) {
        throw new NotFoundError('Capability group not found');
      }

      const allGroupSkills = await prisma.skill.findMany({
        where: { groupId },
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      });

      const activeSkills = allGroupSkills.filter((skill) => skill.status === 'ACTIVE');
      const inactiveSkillCount = allGroupSkills.length - activeSkills.length;
      const allGroupSkillIds = allGroupSkills.map((skill) => skill.id);
      const allGroupSkillIdSet = new Set(allGroupSkillIds);
      const activeSkillIds = activeSkills.map((skill) => skill.id);

      const assessments =
        activeSkillIds.length > 0
          ? await prisma.skillAssessment.findMany({
              where: {
                skillId: { in: activeSkillIds },
                year,
                quarter,
              },
              include: {
                employee: {
                  select: {
                    id: true,
                    fullName: true,
                    jobTitle: true,
                  },
                },
              },
            })
          : [];

      // Determine latest update timestamp and actor across group, skills in group, and assessments in group
      let latestChangeMs: number | null = null;
      let latestChangeActorId: string | null = null;

      const considerChange = (at: Date | string | null | undefined, actorId: string | null | undefined) => {
        if (!at) return;
        const ms = new Date(at).getTime();
        if (!Number.isFinite(ms)) return;
        if (latestChangeMs === null || ms > latestChangeMs) {
          latestChangeMs = ms;
          latestChangeActorId = actorId ?? null;
        }
      };

      for (const assessment of assessments) {
        considerChange(assessment.assessedAt, assessment.assessedBy);
      }

      if (typeof prisma.skillAuditLog?.findMany === 'function') {
        const recentAuditLogs = await prisma.skillAuditLog.findMany({
          where: {
            OR: [
              { entityType: 'GROUP', entityId: groupId },
              ...(allGroupSkillIds.length > 0
                ? [{ entityType: 'SKILL', entityId: { in: allGroupSkillIds } }]
                : []),
              { entityType: 'ASSESSMENT' },
            ],
          },
          orderBy: [{ changedAt: 'desc' }],
          take: 100,
        });

        for (const log of recentAuditLogs) {
          if (log.entityType === 'ASSESSMENT') {
            const afterObj = (log.afterData && typeof log.afterData === 'object' ? log.afterData : null) as Record<string, unknown> | null;
            const beforeObj = (log.beforeData && typeof log.beforeData === 'object' ? log.beforeData : null) as Record<string, unknown> | null;
            const skillId =
              (typeof afterObj?.skillId === 'string' && afterObj.skillId) ||
              (typeof beforeObj?.skillId === 'string' && beforeObj.skillId) ||
              null;
            if (!skillId || !allGroupSkillIdSet.has(skillId)) {
              continue;
            }
          }
          considerChange(log.changedAt, log.changedBy);
        }
      }

      const lastUpdatedAt =
        latestChangeMs !== null ? new Date(latestChangeMs).toISOString() : group.updatedAt.toISOString();

      let lastUpdatedBy: string | null = latestChangeActorId;
      let lastUpdatedByRole: string | null = null;
      if (latestChangeActorId && typeof prisma.employee?.findUnique === 'function') {
        const actor = await prisma.employee.findUnique({
          where: { id: latestChangeActorId },
          select: { fullName: true, role: true },
        });
        if (actor) {
          lastUpdatedBy = actor.fullName;
          lastUpdatedByRole = actor.role;
        }
      }

      const assessmentsBySkillId = new Map<string, typeof assessments>();
      for (const assessment of assessments) {
        const list = assessmentsBySkillId.get(assessment.skillId);
        if (list) {
          list.push(assessment);
        } else {
          assessmentsBySkillId.set(assessment.skillId, [assessment]);
        }
      }

      const skillActuals = activeSkills.map((skill) => {
        const skillAssessments = assessmentsBySkillId.get(skill.id) ?? [];
        return calculateSkillActualLevel(skillAssessments.map((item) => item.level));
      });

      const actualLevel = calculateGroupActualLevel(skillActuals);
      const targetLevel = calculateGroupTargetLevel(group.targetLevel, activeSkills);
      const gap = calculateSkillGap(actualLevel, targetLevel);
      const employeeCount = calculateDistinctAssessedEmployees(assessments);
      const lastAssessmentAt = getLatestAssessedAt(assessments);
      const levelDistribution = calculateLevelDistribution(
        assessments.map((item) => item.level),
      );

      // Build employee × active skills matrix (assigned group members + any employee assessed in this period)
      const employeeMap = new Map<
        string,
        {
          employee: { id: string; fullName: string; jobTitle: string | null };
          cellsBySkillId: Map<string, { level: number; assessmentId: string }>;
        }
      >();

      if (typeof prisma.employeeCapabilityGroup?.findMany === 'function') {
        const now = new Date();
        const assignedMembers = await prisma.employeeCapabilityGroup.findMany({
          where: {
            groupId,
            employee: {
              OR: [{ endDate: null }, { endDate: { gt: now } }],
            },
          },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                jobTitle: true,
              },
            },
          },
        });

        for (const membership of assignedMembers) {
          if (!employeeMap.has(membership.employeeId)) {
            employeeMap.set(membership.employeeId, {
              employee: {
                id: membership.employee.id,
                fullName: membership.employee.fullName,
                jobTitle: membership.employee.jobTitle ?? null,
              },
              cellsBySkillId: new Map<string, { level: number; assessmentId: string }>(),
            });
          }
        }
      }

      for (const assessment of assessments) {
        let entry = employeeMap.get(assessment.employeeId);
        if (!entry) {
          entry = {
            employee: {
              id: assessment.employee.id,
              fullName: assessment.employee.fullName,
              jobTitle: assessment.employee.jobTitle ?? null,
            },
            cellsBySkillId: new Map<string, { level: number; assessmentId: string }>(),
          };
          employeeMap.set(assessment.employeeId, entry);
        }
        entry.cellsBySkillId.set(assessment.skillId, {
          level: assessment.level,
          assessmentId: assessment.id,
        });
      }

      const employees = Array.from(employeeMap.values())
        .sort((a, b) => a.employee.fullName.localeCompare(b.employee.fullName))
        .map(({ employee, cellsBySkillId }) => {
          const skills = activeSkills.map((skill) => {
            const found = cellsBySkillId.get(skill.id);
            return {
              skillId: skill.id,
              level: found ? found.level : null,
              assessmentId: found ? found.assessmentId : null,
            };
          });
          const nonNullLevels = skills
            .map((cell) => cell.level)
            .filter((lvl): lvl is number => lvl !== null);
          const averageLevel = calculateSkillActualLevel(nonNullLevels);

          return {
            employee,
            skills,
            averageLevel,
          };
        });

      res.json({
        period: { year, quarter },
        group: {
          id: group.id,
          frameworkId: group.frameworkId,
          code: group.code,
          name: group.name,
          description: group.description,
          targetLevel,
          status: group.status,
          displayOrder: group.displayOrder,
          createdAt: group.createdAt.toISOString(),
          updatedAt: group.updatedAt.toISOString(),
          period: { year, quarter },
          actualLevel,
          gap,
          employeeCount,
          lastAssessmentAt,
          lastUpdatedAt,
          lastUpdatedBy,
          lastUpdatedByRole,
          activeSkillCount: activeSkills.length,
          inactiveSkillCount,
        },
        levelDistribution,
        skills: activeSkills.map((skill) => ({
          id: skill.id,
          groupId: skill.groupId,
          code: skill.code,
          name: skill.name,
          description: skill.description,
          targetLevel: skill.targetLevel,
          status: skill.status,
          displayOrder: skill.displayOrder,
          createdAt: skill.createdAt.toISOString(),
          updatedAt: skill.updatedAt.toISOString(),
        })),
        employees,
      });
    } catch (error) {
      next(error);
    }
  },
);

// ─── GET /api/skill-dashboard/skills/:skillId — Skill Detail & History (SD-19) ─
router.get(
  '/skills/:skillId',
  validate({
    params: skillDashboardSkillParamsSchema,
    query: skillDashboardPeriodQuerySchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { skillId } = parsedParams<typeof skillDashboardSkillParamsSchema>(req);
      const { year, quarter } = parsedQuery<typeof skillDashboardPeriodQuerySchema>(req);

      // Do not filter by status so INACTIVE skills remain viewable with historical records
      const skill = await prisma.skill.findUnique({
        where: { id: skillId },
        include: {
          group: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
        },
      });

      if (!skill) {
        throw new NotFoundError('Skill not found');
      }

      const [periodAssessments, allSkillAssessments, periodLocks] = await Promise.all([
        prisma.skillAssessment.findMany({
          where: { skillId, year, quarter },
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                jobTitle: true,
              },
            },
          },
          orderBy: [{ employee: { fullName: 'asc' } }],
        }),
        prisma.skillAssessment.findMany({
          where: { skillId },
          select: {
            employeeId: true,
            year: true,
            quarter: true,
            level: true,
            targetLevelSnapshot: true,
            assessedAt: true,
          },
        }),
        prisma.skillPeriodLock.findMany({
          select: {
            year: true,
            quarter: true,
            isLocked: true,
          },
        }),
      ]);

      const sortedPeriodByTime = [...periodAssessments].sort(
        (a, b) => new Date(b.assessedAt).getTime() - new Date(a.assessedAt).getTime(),
      );
      const periodTargetSnapshot = sortedPeriodByTime.find(
        (item) => item.targetLevelSnapshot !== null && item.targetLevelSnapshot !== undefined,
      );
      const targetLevel = periodTargetSnapshot?.targetLevelSnapshot ?? skill.targetLevel;
      const actualLevel = calculateSkillActualLevel(
        periodAssessments.map((item) => item.level),
      );
      const gap = calculateSkillGap(actualLevel, targetLevel);
      const employeeCount = calculateDistinctAssessedEmployees(periodAssessments);
      const lastAssessmentAt = getLatestAssessedAt(periodAssessments);
      const levelDistribution = calculateLevelDistribution(
        periodAssessments.map((item) => item.level),
      );

      // Build quarterly history grouped by (year, quarter), sorted newest first
      const lockMap = new Map<string, boolean>();
      for (const lock of periodLocks) {
        lockMap.set(`${lock.year}-${lock.quarter}`, lock.isLocked);
      }

      const historyGroups = new Map<
        string,
        {
          year: number;
          quarter: SkillQuarter;
          items: typeof allSkillAssessments;
        }
      >();

      for (const item of allSkillAssessments) {
        const key = `${item.year}-${item.quarter}`;
        const existing = historyGroups.get(key);
        if (existing) {
          existing.items.push(item);
        } else {
          historyGroups.set(key, {
            year: item.year,
            quarter: item.quarter,
            items: [item],
          });
        }
      }

      const quarterlyHistory = Array.from(historyGroups.values())
        .sort((a, b) => {
          if (b.year !== a.year) return b.year - a.year;
          return (QUARTER_RANK[b.quarter] ?? 0) - (QUARTER_RANK[a.quarter] ?? 0);
        })
        .map(({ year: histYear, quarter: histQuarter, items }) => {
          // Prefer targetLevelSnapshot if available (from the most recent assessment with a snapshot), fallback to skill.targetLevel
          const sortedByTime = [...items].sort(
            (a, b) => new Date(b.assessedAt).getTime() - new Date(a.assessedAt).getTime(),
          );
          const snapshotItem = sortedByTime.find(
            (i) => i.targetLevelSnapshot !== null && i.targetLevelSnapshot !== undefined,
          );
          const periodTarget = snapshotItem?.targetLevelSnapshot ?? skill.targetLevel;
          const periodActual = calculateSkillActualLevel(items.map((i) => i.level));
          const periodGap = calculateSkillGap(periodActual, periodTarget);
          const periodEmployeeCount = calculateDistinctAssessedEmployees(items);
          const isLocked = lockMap.get(`${histYear}-${histQuarter}`) ?? false;

          return {
            period: { year: histYear, quarter: histQuarter },
            targetLevel: periodTarget,
            actualLevel: periodActual,
            gap: periodGap,
            employeeCount: periodEmployeeCount,
            isLocked,
          };
        });

      res.json({
        period: { year, quarter },
        skill: {
          id: skill.id,
          groupId: skill.groupId,
          code: skill.code,
          name: skill.name,
          description: skill.description,
          targetLevel: skill.targetLevel,
          status: skill.status,
          displayOrder: skill.displayOrder,
          createdAt: skill.createdAt.toISOString(),
          updatedAt: skill.updatedAt.toISOString(),
        },
        group: {
          id: skill.group.id,
          code: skill.group.code,
          name: skill.group.name,
        },
        metrics: {
          targetLevel,
          actualLevel,
          gap,
          employeeCount,
          lastAssessmentAt,
        },
        levelDistribution,
        assessments: periodAssessments.map((item) => ({
          id: item.id,
          employeeId: item.employeeId,
          skillId: item.skillId,
          year: item.year,
          quarter: item.quarter,
          level: item.level,
          note: item.note,
          assessedBy: item.assessedBy,
          assessedAt: item.assessedAt.toISOString(),
          createdAt: item.createdAt.toISOString(),
          updatedAt: item.updatedAt.toISOString(),
          employee: {
            id: item.employee.id,
            fullName: item.employee.fullName,
            jobTitle: item.employee.jobTitle ?? null,
          },
        })),
        quarterlyHistory,
      });
    } catch (error) {
      next(error);
    }
  },
);

// ─── Group Membership Endpoints (Mục 2.2 & Mục 4) ─────────────────────────────
router.get(
  '/employees/group-memberships',
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const rows = await prisma.employeeCapabilityGroup.findMany({
        select: {
          employeeId: true,
          groupId: true,
        },
        orderBy: [{ employeeId: 'asc' }, { groupId: 'asc' }],
      });

      const byEmployee = new Map<string, string[]>();
      for (const row of rows) {
        const list = byEmployee.get(row.employeeId);
        if (list) {
          list.push(row.groupId);
        } else {
          byEmployee.set(row.employeeId, [row.groupId]);
        }
      }

      const memberships = Array.from(byEmployee.entries()).map(([employeeId, groupIds]) => ({
        employeeId,
        groupIds,
      }));

      res.json(memberships);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/groups/:groupId/members',
  validate({
    params: skillDashboardGroupParamsSchema,
    body: assignGroupMembersSchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { groupId } = parsedParams<typeof skillDashboardGroupParamsSchema>(req);
      const { employeeIds } = parsedBody<typeof assignGroupMembersSchema>(req);
      const actorId = (req as Request & { user?: { sub?: string } }).user?.sub;
      if (!actorId) {
        throw new UnauthorizedError('Unauthorized');
      }

      const uniqueEmployeeIds = Array.from(new Set(employeeIds));

      const [group, existingEmployees] = await Promise.all([
        prisma.capabilityGroup.findUnique({ where: { id: groupId }, select: { id: true } }),
        prisma.employee.findMany({
          where: { id: { in: uniqueEmployeeIds } },
          select: { id: true },
        }),
      ]);

      if (!group) {
        throw new NotFoundError('Capability group not found');
      }

      if (existingEmployees.length !== uniqueEmployeeIds.length) {
        throw new NotFoundError('One or more employees were not found');
      }

      await prisma.employeeCapabilityGroup.createMany({
        data: uniqueEmployeeIds.map((employeeId) => ({
          employeeId,
          groupId,
          assignedBy: actorId,
        })),
        skipDuplicates: true,
      });

      const updatedMembers = await prisma.employeeCapabilityGroup.findMany({
        where: { groupId },
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              jobTitle: true,
            },
          },
        },
        orderBy: [{ employee: { fullName: 'asc' } }],
      });

      res.status(201).json({
        groupId,
        members: updatedMembers.map((m) => ({
          id: m.employee.id,
          fullName: m.employee.fullName,
          jobTitle: m.employee.jobTitle ?? null,
        })),
      });
    } catch (error) {
      next(error);
    }
  },
);

router.delete(
  '/groups/:groupId/members/:employeeId',
  validate({
    params: skillDashboardGroupMemberParamsSchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { groupId, employeeId } = parsedParams<typeof skillDashboardGroupMemberParamsSchema>(req);

      const group = await prisma.capabilityGroup.findUnique({
        where: { id: groupId },
        select: { id: true },
      });
      if (!group) {
        throw new NotFoundError('Capability group not found');
      }

      const result = await prisma.employeeCapabilityGroup.deleteMany({
        where: { groupId, employeeId },
      });

      if (result.count === 0) {
        throw new NotFoundError('Employee membership not found in this capability group');
      }

      res.json({ removed: true, groupId, employeeId });
    } catch (error) {
      next(error);
    }
  },
);

export default router;


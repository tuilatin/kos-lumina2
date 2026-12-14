import { Router, Request, Response, NextFunction } from 'express';
import type { SkillQuarter } from '@prisma/client';
import prisma from '../db';
import { requireAuth } from '../middleware/auth';
import { requireSkillDashboardRole } from '../middleware/skillDashboardRbac';
import { parsedQuery, validate } from '../middleware/validate';
import { skillDashboardDashboardQuerySchema } from '../schemas/skillDashboard';
import skillDashboardAssessmentRoutes from './skillDashboardAssessments';
import skillDashboardFrameworkRoutes from './skillDashboardFramework';
import skillDashboardDetailRoutes from './skillDashboardDetails';
import {
  calculateDistinctAssessedEmployees,
  calculateGroupActualLevel,
  calculateGroupTargetLevel,
  calculateSkillActualLevel,
  calculateSkillGap,
} from '../services/skillDashboardMetrics';

const QUARTERS: SkillQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

function getCurrentPeriod(date: Date = new Date()): { year: number; quarter: SkillQuarter } {
  const quarterIndex = Math.floor(date.getUTCMonth() / 3);
  return {
    year: date.getUTCFullYear(),
    quarter: QUARTERS[quarterIndex] ?? 'Q1',
  };
}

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

// Global RBAC guard for all Skill Dashboard endpoints (Admin and PMO only)
router.use(requireAuth, requireSkillDashboardRole);

// Sub-router slots for team integration:
// [Person 1] Framework, Group, Skill management & Audit Log routes:
router.use('/', skillDashboardFrameworkRoutes);
// [Person 2] Group Detail & Skill Detail routes (SD-18, SD-19):
router.use('/', skillDashboardDetailRoutes);
// [Person 4] Assessments & Period Lock routes:
router.use('/', skillDashboardAssessmentRoutes);

// ─── GET /api/skill-dashboard — Overview metrics & radar (SD-17) ──────────────
router.get(
  '/',
  validate({ query: skillDashboardDashboardQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = parsedQuery<typeof skillDashboardDashboardQuerySchema>(req);

      let year: number;
      let quarter: SkillQuarter;

      if (query.year !== undefined && query.quarter !== undefined) {
        year = query.year;
        quarter = query.quarter;
      } else {
        const latestAssessment = await prisma.skillAssessment.findFirst({
          orderBy: [{ year: 'desc' }, { quarter: 'desc' }],
          select: { year: true, quarter: true },
        });
        const fallbackPeriod = latestAssessment ?? getCurrentPeriod();
        year = fallbackPeriod.year;
        quarter = fallbackPeriod.quarter;
      }

      const now = new Date();
      const [lockRow, capabilityGroups, assessments, groupMemberships] = await Promise.all([
        prisma.skillPeriodLock.findUnique({
          where: { year_quarter: { year, quarter } },
          select: {
            year: true,
            quarter: true,
            isLocked: true,
            lockedAt: true,
            lockedBy: true,
          },
        }),
        prisma.capabilityGroup.findMany({
          orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
          include: {
            skills: {
              orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
            },
          },
        }),
        prisma.skillAssessment.findMany({
          where: { year, quarter },
          select: {
            employeeId: true,
            skillId: true,
            level: true,
            assessedAt: true,
          },
        }),
        typeof prisma.employeeCapabilityGroup?.findMany === 'function'
          ? prisma.employeeCapabilityGroup.findMany({
              where: {
                employee: {
                  OR: [{ endDate: null }, { endDate: { gt: now } }],
                },
              },
              select: {
                groupId: true,
                employeeId: true,
              },
            })
          : Promise.resolve([]),
      ]);

      const periodLock = lockRow
        ? {
            year: lockRow.year,
            quarter: lockRow.quarter,
            isLocked: lockRow.isLocked,
            lockedAt: lockRow.lockedAt ? lockRow.lockedAt.toISOString() : null,
            lockedBy: lockRow.lockedBy,
          }
        : {
            year,
            quarter,
            isLocked: false,
            lockedAt: null,
            lockedBy: null,
          };

      const assessmentsBySkillId = new Map<string, typeof assessments>();
      for (const assessment of assessments) {
        const list = assessmentsBySkillId.get(assessment.skillId);
        if (list) {
          list.push(assessment);
        } else {
          assessmentsBySkillId.set(assessment.skillId, [assessment]);
        }
      }

      const membersByGroupId = new Map<string, Set<string>>();
      for (const membership of groupMemberships) {
        let memberSet = membersByGroupId.get(membership.groupId);
        if (!memberSet) {
          memberSet = new Set<string>();
          membersByGroupId.set(membership.groupId, memberSet);
        }
        memberSet.add(membership.employeeId);
      }

      const groups = capabilityGroups.map((group) => {
        const groupAssessments: typeof assessments = [];
        const skillActuals: Array<number | null> = [];

        for (const skill of group.skills) {
          const skillAssessments = assessmentsBySkillId.get(skill.id) ?? [];
          groupAssessments.push(...skillAssessments);
          skillActuals.push(
            calculateSkillActualLevel(skillAssessments.map((item) => item.level)),
          );
        }

        const actualLevel = calculateGroupActualLevel(skillActuals);
        const targetLevel = calculateGroupTargetLevel(group.targetLevel, group.skills);
        const gap = calculateSkillGap(actualLevel, targetLevel);
        const totalGroupMemberIds = new Set<string>(membersByGroupId.get(group.id) ?? []);
        for (const assessment of groupAssessments) {
          totalGroupMemberIds.add(assessment.employeeId);
        }
        const employeeCount =
          totalGroupMemberIds.size > 0
            ? totalGroupMemberIds.size
            : calculateDistinctAssessedEmployees(groupAssessments);
        const lastAssessmentAt = getLatestAssessedAt(groupAssessments);

        return {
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
        };
      });

      const radar = groups.map((group) => ({
        groupId: group.id,
        groupName: group.name,
        targetLevel: group.targetLevel,
        actualLevel: group.actualLevel,
        gap: group.gap,
      }));

      const updatedAt = getLatestAssessedAt(assessments);

      res.json({
        period: { year, quarter },
        periodLock,
        groups,
        radar,
        updatedAt,
      });
    } catch (error) {
      next(error);
    }
  },
);

export default router;

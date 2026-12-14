import { Router, Request, Response, NextFunction } from 'express';
import { Prisma, type SkillAssessment, type SkillQuarter } from '@prisma/client';
import prisma from '../db';
import { ConflictError, NotFoundError, UnauthorizedError } from '../errors';
import { parsedBody, parsedParams, parsedQuery, validate } from '../middleware/validate';
import { requireSkillDashboardAdmin, requireSkillDashboardPmo } from '../middleware/skillDashboardRbac';
import {
  createSkillAssessmentSchema,
  skillDashboardAssessmentListQuerySchema,
  skillDashboardAssessmentParamsSchema,
  skillDashboardPeriodParamsSchema,
  updateSkillAssessmentSchema,
} from '../schemas/skillDashboard';
import { recordSkillAuditLog } from '../services/skillDashboardAudit';
import { enqueueNotification } from '../services/notificationService';
import type { SkillDashboardPeriodQuery } from '../schemas/skillDashboard';

function getActorEmployeeId(req: Request): string {
  const sub = (req as Request & { user?: { sub?: string } }).user?.sub;
  if (!sub) {
    throw new UnauthorizedError('Unauthorized');
  }
  return sub;
}

function serializeAssessment(assessment: SkillAssessment) {
  return {
    id: assessment.id,
    employeeId: assessment.employeeId,
    skillId: assessment.skillId,
    year: assessment.year,
    quarter: assessment.quarter,
    level: assessment.level,
    note: assessment.note,
    assessedBy: assessment.assessedBy,
    assessedAt: assessment.assessedAt.toISOString(),
    createdAt: assessment.createdAt.toISOString(),
    updatedAt: assessment.updatedAt.toISOString(),
  };
}

function serializePeriodLock(lock: {
  year: number;
  quarter: SkillQuarter;
  isLocked: boolean;
  lockedAt: Date | null;
  lockedBy: string | null;
}) {
  return {
    year: lock.year,
    quarter: lock.quarter,
    isLocked: lock.isLocked,
    lockedAt: lock.lockedAt?.toISOString() ?? null,
    lockedBy: lock.lockedBy,
  };
}

function assessmentSnapshot(assessment: SkillAssessment): Record<string, unknown> {
  return {
    employeeId: assessment.employeeId,
    skillId: assessment.skillId,
    year: assessment.year,
    quarter: assessment.quarter,
    level: assessment.level,
    note: assessment.note,
    assessedBy: assessment.assessedBy,
    assessedAt: assessment.assessedAt.toISOString(),
  };
}

function rethrowMappedDbError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictError('An assessment already exists for this employee, skill, and period');
  }
  throw error;
}

function periodLockSnapshot(lock: {
  isLocked: boolean;
  lockedAt: Date | null;
  lockedBy: string | null;
}): Record<string, unknown> {
  return {
    isLocked: lock.isLocked,
    lockedAt: lock.lockedAt?.toISOString() ?? null,
    lockedBy: lock.lockedBy,
  };
}

async function setPeriodLock(
  period: SkillDashboardPeriodQuery,
  isLocked: boolean,
  changedBy: string,
) {
  return prisma.$transaction(async (tx) => {
    const where = { year_quarter: { year: period.year, quarter: period.quarter } };
    const existing = await tx.skillPeriodLock.findUnique({ where });
    if (existing?.isLocked === isLocked) {
      return serializePeriodLock(existing);
    }

    if (!existing && !isLocked) {
      return serializePeriodLock({
        ...period,
        isLocked: false,
        lockedAt: null,
        lockedBy: null,
      });
    }

    const now = new Date();
    const updated = await tx.skillPeriodLock.upsert({
      where,
      create: {
        ...period,
        isLocked,
        lockedAt: isLocked ? now : null,
        lockedBy: isLocked ? changedBy : null,
      },
      update: {
        isLocked,
        lockedAt: isLocked ? now : null,
        lockedBy: isLocked ? changedBy : null,
      },
    });

    await recordSkillAuditLog(tx, {
      entityType: 'PERIOD_LOCK',
      entityId: updated.id,
      action: isLocked ? 'LOCK' : 'UNLOCK',
      year: period.year,
      quarter: period.quarter,
      beforeData: existing ? periodLockSnapshot(existing) : null,
      afterData: periodLockSnapshot(updated),
      changedBy,
    });

    return serializePeriodLock(updated);
  });
}

const router = Router();

router.get(
  '/assessments',
  validate({ query: skillDashboardAssessmentListQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { year, quarter, employeeId } = parsedQuery<typeof skillDashboardAssessmentListQuerySchema>(req);
      const assessments = await prisma.skillAssessment.findMany({
        where: { year, quarter, ...(employeeId ? { employeeId } : {}) },
        orderBy: [{ assessedAt: 'desc' }, { id: 'asc' }],
      });
      res.json(assessments.map(serializeAssessment));
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  '/periods/:year/:quarter',
  validate({ params: skillDashboardPeriodParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { year, quarter } = parsedParams<typeof skillDashboardPeriodParamsSchema>(req);
      const lock = await prisma.skillPeriodLock.findUnique({
        where: { year_quarter: { year, quarter } },
      });
      res.json(serializePeriodLock(lock ?? {
        year,
        quarter,
        isLocked: false,
        lockedAt: null,
        lockedBy: null,
      }));
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/assessments',
  validate({ body: createSkillAssessmentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = parsedBody<typeof createSkillAssessmentSchema>(req);
      const changedBy = getActorEmployeeId(req);
      const [employee, group, skill] = await Promise.all([
        prisma.employee.findUnique({
          where: { id: body.employeeId },
          select: { id: true, endDate: true },
        }),
        prisma.capabilityGroup.findUnique({
          where: { id: body.groupId },
          select: { id: true, status: true },
        }),
        prisma.skill.findUnique({
          where: { id: body.skillId },
          include: { framework: { select: { status: true } } },
        }),
      ]);

      if (!employee) throw new NotFoundError('Employee not found');
      if (!group) throw new NotFoundError('Capability group not found');
      if (!skill) throw new NotFoundError('Skill not found');
      if (employee.endDate && employee.endDate.getTime() <= Date.now()) {
        throw new ConflictError('Assessments can only be created for active employees');
      }
      if (group.status !== 'ACTIVE') {
        throw new ConflictError('Assessments cannot be created for an inactive capability group');
      }
      if (skill.groupId !== group.id) {
        throw new ConflictError('Skill does not belong to the selected capability group');
      }
      if (skill.status !== 'ACTIVE' || skill.framework.status !== 'ACTIVE') {
        throw new ConflictError('Assessments can only be created for active skills and frameworks');
      }

      const created = await prisma.$transaction(async (tx) => {
        const periodLock = await tx.skillPeriodLock.findUnique({
          where: { year_quarter: { year: body.year, quarter: body.quarter } },
          select: { isLocked: true },
        });
        if (periodLock?.isLocked) {
          throw new ConflictError(`Assessment period ${body.quarter} ${body.year} is locked`);
        }

        const now = new Date();
        const assessment = await tx.skillAssessment.create({
          data: {
            employeeId: body.employeeId,
            skillId: body.skillId,
            year: body.year,
            quarter: body.quarter,
            level: body.level,
            targetLevelSnapshot: skill.targetLevel,
            note: body.note ?? null,
            assessedBy: changedBy,
            assessedAt: now,
          },
        });

        await recordSkillAuditLog(tx, {
          entityType: 'ASSESSMENT',
          entityId: assessment.id,
          action: 'CREATE',
          year: assessment.year,
          quarter: assessment.quarter,
          beforeData: null,
          afterData: assessmentSnapshot(assessment),
          changedBy,
        });

        return assessment;
      }).catch(rethrowMappedDbError);

      res.status(201).json(serializeAssessment(created));
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/assessments/:assessmentId',
  validate({
    params: skillDashboardAssessmentParamsSchema,
    body: updateSkillAssessmentSchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { assessmentId } = parsedParams<typeof skillDashboardAssessmentParamsSchema>(req);
      const body = parsedBody<typeof updateSkillAssessmentSchema>(req);
      const changedBy = getActorEmployeeId(req);
      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.skillAssessment.findUnique({
          where: { id: assessmentId },
        });
        if (!existing) throw new NotFoundError('Assessment not found');

        const periodLock = await tx.skillPeriodLock.findUnique({
          where: {
            year_quarter: {
              year: existing.year,
              quarter: existing.quarter,
            },
          },
          select: { isLocked: true },
        });
        if (periodLock?.isLocked) {
          throw new ConflictError(`Assessment period ${existing.quarter} ${existing.year} is locked`);
        }

        const assessment = await tx.skillAssessment.update({
          where: { id: assessmentId },
          data: {
            ...(body.level !== undefined ? { level: body.level } : {}),
            ...(body.note !== undefined ? { note: body.note } : {}),
            assessedBy: changedBy,
            assessedAt: new Date(),
          },
        });

        await recordSkillAuditLog(tx, {
          entityType: 'ASSESSMENT',
          entityId: assessment.id,
          action: 'UPDATE',
          year: assessment.year,
          quarter: assessment.quarter,
          beforeData: assessmentSnapshot(existing),
          afterData: assessmentSnapshot(assessment),
          changedBy,
        });

        return assessment;
      });

      res.json(serializeAssessment(updated));
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/periods/:year/:quarter/lock',
  validate({ params: skillDashboardPeriodParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const period = parsedParams<typeof skillDashboardPeriodParamsSchema>(req);
      const lock = await setPeriodLock(period, true, getActorEmployeeId(req));
      res.json(lock);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/periods/:year/:quarter/unlock-request',
  requireSkillDashboardPmo,
  validate({ params: skillDashboardPeriodParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const period = parsedParams<typeof skillDashboardPeriodParamsSchema>(req);
      const requesterId = getActorEmployeeId(req);
      await prisma.$transaction(async (tx) => {
        const lock = await tx.skillPeriodLock.findUnique({
          where: { year_quarter: { year: period.year, quarter: period.quarter } },
        });
        if (!lock?.isLocked) {
          throw new ConflictError(`Assessment period ${period.quarter} ${period.year} is not locked`);
        }

        const now = new Date();
        const admins = await tx.employee.findMany({
          where: {
            role: 'Admin',
            OR: [{ endDate: null }, { endDate: { gt: now } }],
          },
          select: { id: true },
        });
        if (admins.length === 0) {
          throw new ConflictError('No active Admin is available to receive the unlock request');
        }

        const lockVersion = lock.lockedAt?.toISOString() ?? lock.id;
        await enqueueNotification(tx, {
          recipientIds: admins.map((admin) => admin.id),
          eventKey: `skill-period-unlock:${period.year}:${period.quarter}:${lockVersion}:${requesterId}:v1`,
          type: 'SKILL_PERIOD_UNLOCK_REQUEST',
          title: 'Assessment period unlock requested',
          body: `A PMO requested that the locked assessment period ${period.quarter} ${period.year} be unlocked.`,
          url: `/skill-dashboard?year=${period.year}&quarter=${period.quarter}`,
        });
      });

      res.status(202).json({ requested: true });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/periods/:year/:quarter/unlock',
  requireSkillDashboardAdmin,
  validate({ params: skillDashboardPeriodParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const period = parsedParams<typeof skillDashboardPeriodParamsSchema>(req);
      const lock = await setPeriodLock(period, false, getActorEmployeeId(req));
      res.json(lock);
    } catch (error) {
      next(error);
    }
  },
);

export default router;

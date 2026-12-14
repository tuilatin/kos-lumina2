import { Router, Request, Response, NextFunction } from 'express';
import {
  Prisma,
  type CapabilityFramework,
  type CapabilityGroup,
  type Skill,
  type SkillAuditLog,
  type SkillDashboardStatus,
} from '@prisma/client';
import prisma from '../db';
import { ConflictError, NotFoundError, UnauthorizedError } from '../errors';
import { parsedBody, parsedParams, parsedQuery, validate } from '../middleware/validate';
import {
  createCapabilityFrameworkSchema,
  createCapabilityGroupSchema,
  createSkillSchema,
  skillDashboardAuditQuerySchema,
  skillDashboardFrameworkParamsSchema,
  skillDashboardGroupParamsSchema,
  skillDashboardSkillParamsSchema,
  updateCapabilityFrameworkSchema,
  updateCapabilityGroupSchema,
  updateSkillSchema,
} from '../schemas/skillDashboard';
import { recordSkillAuditLog, type SkillAuditAction } from '../services/skillDashboardAudit';

function getActorEmployeeId(req: Request): string {
  const sub = (req as Request & { user?: { sub?: string } }).user?.sub;
  if (!sub) {
    throw new UnauthorizedError('Unauthorized');
  }
  return sub;
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function rethrowMappedDbError(err: unknown, conflictMessage: string): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    throw new ConflictError(conflictMessage);
  }
  throw err;
}

function resolveUpdateAuditAction(
  prevStatus: SkillDashboardStatus,
  nextStatus: SkillDashboardStatus,
): SkillAuditAction {
  if (prevStatus === 'ACTIVE' && nextStatus === 'INACTIVE') {
    return 'DEACTIVATE';
  }
  if (prevStatus === 'INACTIVE' && nextStatus === 'ACTIVE') {
    return 'ACTIVATE';
  }
  return 'UPDATE';
}

function serializeFramework(framework: CapabilityFramework) {
  return {
    id: framework.id,
    code: framework.code,
    name: framework.name,
    description: framework.description,
    version: framework.version,
    status: framework.status,
    createdAt: framework.createdAt.toISOString(),
    updatedAt: framework.updatedAt.toISOString(),
  };
}

function serializeFrameworkSnapshot(framework: CapabilityFramework): Record<string, unknown> {
  return {
    code: framework.code,
    name: framework.name,
    description: framework.description,
    version: framework.version,
    status: framework.status,
  };
}

function serializeSkill(skill: Skill) {
  return {
    id: skill.id,
    frameworkId: skill.frameworkId,
    groupId: skill.groupId,
    code: skill.code,
    name: skill.name,
    description: skill.description,
    targetLevel: skill.targetLevel,
    status: skill.status,
    displayOrder: skill.displayOrder,
    createdAt: skill.createdAt.toISOString(),
    updatedAt: skill.updatedAt.toISOString(),
  };
}

function serializeSkillSnapshot(skill: Skill): Record<string, unknown> {
  return {
    frameworkId: skill.frameworkId,
    groupId: skill.groupId,
    code: skill.code,
    name: skill.name,
    description: skill.description,
    targetLevel: skill.targetLevel,
    status: skill.status,
    displayOrder: skill.displayOrder,
  };
}

function serializeGroup(group: CapabilityGroup & { skills?: Skill[] }) {
  const base = {
    id: group.id,
    frameworkId: group.frameworkId,
    code: group.code,
    name: group.name,
    description: group.description,
    targetLevel: group.targetLevel,
    status: group.status,
    displayOrder: group.displayOrder,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
  };

  if (Array.isArray(group.skills)) {
    return {
      ...base,
      skills: group.skills.map(serializeSkill),
    };
  }

  return base;
}

function serializeGroupSnapshot(group: CapabilityGroup): Record<string, unknown> {
  return {
    frameworkId: group.frameworkId,
    code: group.code,
    name: group.name,
    description: group.description,
    targetLevel: group.targetLevel,
    status: group.status,
    displayOrder: group.displayOrder,
  };
}

function serializeAuditLog(entry: SkillAuditLog) {
  return {
    id: entry.id,
    entityType: entry.entityType,
    entityId: entry.entityId,
    action: entry.action,
    year: entry.year,
    quarter: entry.quarter,
    beforeData: entry.beforeData,
    afterData: entry.afterData,
    changedBy: entry.changedBy,
    changedAt: entry.changedAt.toISOString(),
  };
}

const router = Router();

// ─── SD-09: Capability Framework Endpoints ───────────────────────────────────

router.get('/frameworks', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const frameworks = await prisma.capabilityFramework.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
    res.json(frameworks.map(serializeFramework));
  } catch (error) {
    next(error);
  }
});

router.get(
  '/frameworks/:frameworkId',
  validate({ params: skillDashboardFrameworkParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { frameworkId } = parsedParams<typeof skillDashboardFrameworkParamsSchema>(req);
      const framework = await prisma.capabilityFramework.findUnique({
        where: { id: frameworkId },
      });
      if (!framework) {
        throw new NotFoundError('Capability framework not found');
      }
      res.json(serializeFramework(framework));
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/frameworks',
  validate({ body: createCapabilityFrameworkSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = parsedBody<typeof createCapabilityFrameworkSchema>(req);
      const changedBy = getActorEmployeeId(req);
      const normalizedCode = normalizeCode(body.code);

      const existing = await prisma.capabilityFramework.findUnique({
        where: { code: normalizedCode },
      });
      if (existing) {
        throw new ConflictError('Framework code already exists');
      }

      const created = await prisma
        .$transaction(async (tx) => {
          const framework = await tx.capabilityFramework.create({
            data: {
              code: normalizedCode,
              name: body.name,
              description: body.description ?? null,
              version: body.version ?? null,
              status: body.status,
            },
          });

          await recordSkillAuditLog(tx, {
            entityType: 'FRAMEWORK',
            entityId: framework.id,
            action: 'CREATE',
            beforeData: null,
            afterData: serializeFrameworkSnapshot(framework),
            changedBy,
          });

          return framework;
        })
        .catch((err) => rethrowMappedDbError(err, 'Framework code already exists'));

      res.status(201).json(serializeFramework(created));
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/frameworks/:frameworkId',
  validate({
    params: skillDashboardFrameworkParamsSchema,
    body: updateCapabilityFrameworkSchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { frameworkId } = parsedParams<typeof skillDashboardFrameworkParamsSchema>(req);
      const body = parsedBody<typeof updateCapabilityFrameworkSchema>(req);
      const changedBy = getActorEmployeeId(req);

      const existing = await prisma.capabilityFramework.findUnique({
        where: { id: frameworkId },
      });
      if (!existing) {
        throw new NotFoundError('Capability framework not found');
      }

      let nextCode: string | undefined;
      if (body.code !== undefined) {
        nextCode = normalizeCode(body.code);
        if (nextCode !== existing.code) {
          const duplicate = await prisma.capabilityFramework.findUnique({
            where: { code: nextCode },
          });
          if (duplicate && duplicate.id !== existing.id) {
            throw new ConflictError('Framework code already exists');
          }
        }
      }

      const updated = await prisma
        .$transaction(async (tx) => {
          const framework = await tx.capabilityFramework.update({
            where: { id: frameworkId },
            data: {
              ...(nextCode !== undefined ? { code: nextCode } : {}),
              ...(body.name !== undefined ? { name: body.name } : {}),
              ...(body.description !== undefined ? { description: body.description } : {}),
              ...(body.version !== undefined ? { version: body.version } : {}),
              ...(body.status !== undefined ? { status: body.status } : {}),
            },
          });

          await recordSkillAuditLog(tx, {
            entityType: 'FRAMEWORK',
            entityId: framework.id,
            action: resolveUpdateAuditAction(existing.status, framework.status),
            beforeData: serializeFrameworkSnapshot(existing),
            afterData: serializeFrameworkSnapshot(framework),
            changedBy,
          });

          return framework;
        })
        .catch((err) => rethrowMappedDbError(err, 'Framework code already exists'));

      res.json(serializeFramework(updated));
    } catch (error) {
      next(error);
    }
  },
);

// ─── SD-10: Capability Group Endpoints ───────────────────────────────────────

router.get('/groups', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const groups = await prisma.capabilityGroup.findMany({
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      include: {
        skills: {
          orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
        },
      },
    });
    res.json(groups.map(serializeGroup));
  } catch (error) {
    next(error);
  }
});

router.post(
  '/groups',
  validate({ body: createCapabilityGroupSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = parsedBody<typeof createCapabilityGroupSchema>(req);
      const changedBy = getActorEmployeeId(req);
      const normalizedCode = normalizeCode(body.code);

      const framework = await prisma.capabilityFramework.findUnique({
        where: { id: body.frameworkId },
      });
      if (!framework) {
        throw new NotFoundError('Capability framework not found');
      }

      const duplicate = await prisma.capabilityGroup.findUnique({
        where: {
          frameworkId_code: {
            frameworkId: body.frameworkId,
            code: normalizedCode,
          },
        },
      });
      if (duplicate) {
        throw new ConflictError('Capability group code already exists in this framework');
      }

      const created = await prisma
        .$transaction(async (tx) => {
          const group = await tx.capabilityGroup.create({
            data: {
              frameworkId: body.frameworkId,
              code: normalizedCode,
              name: body.name,
              description: body.description ?? null,
              targetLevel: body.targetLevel ?? null,
              status: body.status,
              displayOrder: body.displayOrder,
            },
          });

          await recordSkillAuditLog(tx, {
            entityType: 'GROUP',
            entityId: group.id,
            action: 'CREATE',
            beforeData: null,
            afterData: serializeGroupSnapshot(group),
            changedBy,
          });

          return group;
        })
        .catch((err) =>
          rethrowMappedDbError(err, 'Capability group code already exists in this framework'),
        );

      res.status(201).json(serializeGroup(created));
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/groups/:groupId',
  validate({
    params: skillDashboardGroupParamsSchema,
    body: updateCapabilityGroupSchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { groupId } = parsedParams<typeof skillDashboardGroupParamsSchema>(req);
      const body = parsedBody<typeof updateCapabilityGroupSchema>(req);
      const changedBy = getActorEmployeeId(req);

      const existing = await prisma.capabilityGroup.findUnique({
        where: { id: groupId },
      });
      if (!existing) {
        throw new NotFoundError('Capability group not found');
      }

      let nextCode: string | undefined;
      if (body.code !== undefined) {
        nextCode = normalizeCode(body.code);
        if (nextCode !== existing.code) {
          const duplicate = await prisma.capabilityGroup.findUnique({
            where: {
              frameworkId_code: {
                frameworkId: existing.frameworkId,
                code: nextCode,
              },
            },
          });
          if (duplicate && duplicate.id !== existing.id) {
            throw new ConflictError('Capability group code already exists in this framework');
          }
        }
      }

      const updated = await prisma
        .$transaction(async (tx) => {
          const group = await tx.capabilityGroup.update({
            where: { id: groupId },
            data: {
              ...(nextCode !== undefined ? { code: nextCode } : {}),
              ...(body.name !== undefined ? { name: body.name } : {}),
              ...(body.description !== undefined ? { description: body.description } : {}),
              ...(body.targetLevel !== undefined ? { targetLevel: body.targetLevel } : {}),
              ...(body.displayOrder !== undefined ? { displayOrder: body.displayOrder } : {}),
              ...(body.status !== undefined ? { status: body.status } : {}),
            },
          });

          await recordSkillAuditLog(tx, {
            entityType: 'GROUP',
            entityId: group.id,
            action: resolveUpdateAuditAction(existing.status, group.status),
            beforeData: serializeGroupSnapshot(existing),
            afterData: serializeGroupSnapshot(group),
            changedBy,
          });

          return group;
        })
        .catch((err) =>
          rethrowMappedDbError(err, 'Capability group code already exists in this framework'),
        );

      res.json(serializeGroup(updated));
    } catch (error) {
      next(error);
    }
  },
);

// ─── SD-11: Skill Endpoints ──────────────────────────────────────────────────

router.post(
  '/skills',
  validate({ body: createSkillSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = parsedBody<typeof createSkillSchema>(req);
      const changedBy = getActorEmployeeId(req);
      const normalizedCode = normalizeCode(body.code);

      const group = await prisma.capabilityGroup.findUnique({
        where: { id: body.groupId },
      });
      if (!group) {
        throw new NotFoundError('Capability group not found');
      }

      const duplicate = await prisma.skill.findUnique({
        where: {
          frameworkId_code: {
            frameworkId: group.frameworkId,
            code: normalizedCode,
          },
        },
      });
      if (duplicate) {
        throw new ConflictError('Skill code already exists in this framework');
      }

      const created = await prisma
        .$transaction(async (tx) => {
          const skill = await tx.skill.create({
            data: {
              frameworkId: group.frameworkId,
              groupId: group.id,
              code: normalizedCode,
              name: body.name,
              description: body.description ?? null,
              targetLevel: body.targetLevel ?? null,
              status: body.status,
              displayOrder: body.displayOrder,
            },
          });

          await recordSkillAuditLog(tx, {
            entityType: 'SKILL',
            entityId: skill.id,
            action: 'CREATE',
            beforeData: null,
            afterData: serializeSkillSnapshot(skill),
            changedBy,
          });

          return skill;
        })
        .catch((err) => rethrowMappedDbError(err, 'Skill code already exists in this framework'));

      res.status(201).json(serializeSkill(created));
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/skills/:skillId',
  validate({
    params: skillDashboardSkillParamsSchema,
    body: updateSkillSchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { skillId } = parsedParams<typeof skillDashboardSkillParamsSchema>(req);
      const body = parsedBody<typeof updateSkillSchema>(req);
      const changedBy = getActorEmployeeId(req);

      const existing = await prisma.skill.findUnique({
        where: { id: skillId },
      });
      if (!existing) {
        throw new NotFoundError('Skill not found');
      }

      let nextCode: string | undefined;
      if (body.code !== undefined) {
        nextCode = normalizeCode(body.code);
        if (nextCode !== existing.code) {
          const duplicate = await prisma.skill.findUnique({
            where: {
              frameworkId_code: {
                frameworkId: existing.frameworkId,
                code: nextCode,
              },
            },
          });
          if (duplicate && duplicate.id !== existing.id) {
            throw new ConflictError('Skill code already exists in this framework');
          }
        }
      }

      const updated = await prisma
        .$transaction(async (tx) => {
          const skill = await tx.skill.update({
            where: { id: skillId },
            data: {
              ...(nextCode !== undefined ? { code: nextCode } : {}),
              ...(body.name !== undefined ? { name: body.name } : {}),
              ...(body.description !== undefined ? { description: body.description } : {}),
              ...(body.targetLevel !== undefined ? { targetLevel: body.targetLevel } : {}),
              ...(body.displayOrder !== undefined ? { displayOrder: body.displayOrder } : {}),
              ...(body.status !== undefined ? { status: body.status } : {}),
            },
          });

          await recordSkillAuditLog(tx, {
            entityType: 'SKILL',
            entityId: skill.id,
            action: resolveUpdateAuditAction(existing.status, skill.status),
            beforeData: serializeSkillSnapshot(existing),
            afterData: serializeSkillSnapshot(skill),
            changedBy,
          });

          return skill;
        })
        .catch((err) => rethrowMappedDbError(err, 'Skill code already exists in this framework'));

      res.json(serializeSkill(updated));
    } catch (error) {
      next(error);
    }
  },
);

// ─── SD-12: Audit History Endpoint ───────────────────────────────────────────

router.get(
  '/audit-logs',
  validate({ query: skillDashboardAuditQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = parsedQuery<typeof skillDashboardAuditQuerySchema>(req);
      const logs = await prisma.skillAuditLog.findMany({
        where: {
          ...(query.entityType ? { entityType: query.entityType } : {}),
          ...(query.entityId ? { entityId: query.entityId } : {}),
          ...(query.year !== undefined ? { year: query.year } : {}),
          ...(query.quarter ? { quarter: query.quarter } : {}),
        },
        orderBy: [{ changedAt: 'desc' }],
        take: query.limit,
      });
      res.json(logs.map(serializeAuditLog));
    } catch (error) {
      next(error);
    }
  },
);

export default router;

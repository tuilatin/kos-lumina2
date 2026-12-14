import { Router, Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import prisma from '../db';
import { requireAuth, requireRole, getRelationPmScope, auditLog } from '../middleware/auth';
import { ForbiddenError, NotFoundError } from '../errors';
import { validate } from '../middleware/validate';
import { assertPmProjectAccess } from '../services/projectAccess';
import { createRaidSchema, updateRaidSchema, raidQuerySchema } from '../schemas/raid';

const router = Router();
router.use(requireAuth);

// ─── GET /api/raid — List RAID items (optional: ?status=OPEN,IN_PROGRESS&impact=High,Critical&projectId=X&raidType=Risk) ──
router.get('/', validate({ query: raidQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = (req.validated?.query ?? {}) as import('../schemas/raid').RaidQuery;
    const splitCsv = (s?: string) => s ? s.split(',').map((v) => v.trim()).filter(Boolean) : undefined;

    const statusFilter = splitCsv(query.status);
    const impactFilter = splitCsv(query.impact);
    const typeFilter   = splitCsv(query.raidType);

    const where = {
      ...getRelationPmScope(req),
      ...(query.projectId && { projectId: query.projectId }),
      ...(statusFilter?.length  && { status:   { in: statusFilter } }),
      ...(impactFilter?.length  && { impact:   { in: impactFilter } }),
      ...(typeFilter?.length    && { raidType: { in: typeFilter } }),
    };

    const items = await prisma.raidItem.findMany({
      where,
      include: {
        project: { select: { id: true, name: true } },
        squad: { select: { id: true, name: true } },
        owner: { select: { id: true, fullName: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(items);
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/raid — Create RAID item ───────────────────────────────────────
router.post('/', requireRole('Admin', 'PMO', 'PM'), validate({ body: createRaidSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const { projectId, raidType, description, impact, status, ownerId, mitigation, category } = req.body;
    await assertPmProjectAccess(user, projectId);

    const id = `RAID-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const item = await prisma.raidItem.create({
      data: {
        id,
        projectId,
        raidType, // Risk | Assumption | Issue | Dependency
        description,
        impact: impact ?? 'Medium',
        status: status ?? 'OPEN',
        ownerId: ownerId ?? user.sub,
        mitigation: mitigation ?? null,
        category: category ?? null,
        createdAt: new Date(),
      },
      include: {
        project: { select: { id: true, name: true } },
        owner: { select: { id: true, fullName: true } }
      }
    });

    auditLog('CREATE', 'raidItem', item.id, user.sub, { projectId, raidType });
    res.status(201).json(item);
  } catch (error) {
    next(error);
  }
});

// ─── DELETE /api/raid/:id — Delete RAID item ─────────────────────────────────
router.delete('/:id', requireRole('Admin', 'PMO', 'PM'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing = await prisma.raidItem.findUnique({
      where: { id },
      include: { project: { select: { pmId: true } } }
    });
    if (!existing) throw new NotFoundError('RAID item not found');
    if (user.role === 'PM' && existing.project?.pmId !== user.sub) {
      throw new ForbiddenError('PMs can only delete RAID items in their own projects');
    }

    await prisma.raidItem.delete({ where: { id } });
    auditLog('DELETE', 'raidItem', id, user.sub, {});
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// ─── PATCH /api/raid/:id — Partial update RAID item ──────────────────────────
router.patch('/:id', requireRole('Admin', 'PMO', 'PM'), validate({ body: updateRaidSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing = await prisma.raidItem.findUnique({
      where: { id },
      include: { project: { select: { pmId: true } } }
    });
    if (!existing) throw new NotFoundError('RAID item not found');
    if (user.role === 'PM' && existing.project?.pmId !== user.sub) {
      throw new ForbiddenError('PMs can only edit RAID items in their own projects');
    }

    const { raidType, description, impact, status, ownerId, mitigation, category } = req.body;
    const item = await prisma.raidItem.update({
      where: { id },
      data: {
        ...(raidType !== undefined && { raidType }),
        ...(description !== undefined && { description }),
        ...(impact !== undefined && { impact }),
        ...(status !== undefined && { status }),
        ...(ownerId !== undefined && { ownerId }),
        ...(mitigation !== undefined && { mitigation }),
        ...(category !== undefined && { category }),
        lastUpdate: new Date(),
      },
      include: {
        project: { select: { id: true, name: true } },
        owner: { select: { id: true, fullName: true } }
      }
    });

    auditLog('UPDATE', 'raidItem', id, user.sub, req.body);
    res.json(item);
  } catch (error) {
    next(error);
  }
});

export default router;

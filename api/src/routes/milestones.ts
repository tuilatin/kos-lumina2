import { Router, Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import prisma from '../db';
import { requireAuth, requireRole, getRelationPmScope, auditLog } from '../middleware/auth';
import { ForbiddenError, NotFoundError } from '../errors';
import { validate } from '../middleware/validate';
import { assertPmProjectAccess } from '../services/projectAccess';
import { createMilestoneSchema, updateMilestoneSchema } from '../schemas/milestones';

const router = Router();
router.use(requireAuth);

// ─── GET /api/milestones — List milestones ───────────────────────────────────
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const milestones = await prisma.milestone.findMany({
      where: getRelationPmScope(req),
      include: { project: { select: { id: true, name: true } } },
      orderBy: { startDate: 'desc' }
    });
    res.json(milestones);
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/milestones — Create milestone ────────────────────────────────
router.post('/', requireRole('Admin', 'PMO', 'PM'), validate({ body: createMilestoneSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const { projectId, deliverableName, startDate, endDate, deliveryStatus, paymentStatus, paymentMilestone, acceptanceCriteria } = req.body;
    await assertPmProjectAccess(user, projectId);

    const id = `MS-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const milestone = await prisma.milestone.create({
      data: {
        id,
        projectId,
        deliverableName,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        deliveryStatus: deliveryStatus ?? 'Not Started',
        paymentStatus: paymentStatus ?? 'Pending',
        paymentMilestone: paymentMilestone ?? null,
        acceptanceCriteria: acceptanceCriteria ?? null,
      },
      include: { project: { select: { id: true, name: true } } }
    });

    auditLog('CREATE', 'milestone', milestone.id, user.sub, { projectId, deliverableName });
    res.status(201).json(milestone);
  } catch (error) {
    next(error);
  }
});

// ─── DELETE /api/milestones/:id — Delete milestone ───────────────────────────
router.delete('/:id', requireRole('Admin', 'PMO', 'PM'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing = await prisma.milestone.findUnique({
      where: { id },
      include: { project: { select: { pmId: true } } }
    });
    if (!existing) throw new NotFoundError('Milestone not found');
    if (user.role === 'PM' && existing.project?.pmId !== user.sub) {
      throw new ForbiddenError('PMs can only delete milestones in their own projects');
    }

    await prisma.milestone.delete({ where: { id } });
    auditLog('DELETE', 'milestone', id, user.sub, {});
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// ─── PATCH /api/milestones/:id — Partial update milestone ────────────────────
router.patch('/:id', requireRole('Admin', 'PMO', 'PM'), validate({ body: updateMilestoneSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing = await prisma.milestone.findUnique({
      where: { id },
      include: { project: { select: { pmId: true } } }
    });
    if (!existing) throw new NotFoundError('Milestone not found');
    if (user.role === 'PM' && existing.project?.pmId !== user.sub) {
      throw new ForbiddenError('PMs can only edit milestones in their own projects');
    }

    const { deliverableName, startDate, endDate, deliveryStatus, paymentStatus, paymentMilestone, acceptanceCriteria } = req.body;
    const milestone = await prisma.milestone.update({
      where: { id },
      data: {
        ...(deliverableName !== undefined && { deliverableName }),
        ...(startDate !== undefined && { startDate: startDate ? new Date(startDate) : null }),
        ...(endDate !== undefined && { endDate: endDate ? new Date(endDate) : null }),
        ...(deliveryStatus !== undefined && { deliveryStatus }),
        ...(paymentStatus !== undefined && { paymentStatus }),
        ...(paymentMilestone !== undefined && { paymentMilestone }),
        ...(acceptanceCriteria !== undefined && { acceptanceCriteria }),
      },
      include: { project: { select: { id: true, name: true } } }
    });

    auditLog('UPDATE', 'milestone', id, user.sub, req.body);
    res.json(milestone);
  } catch (error) {
    next(error);
  }
});

export default router;

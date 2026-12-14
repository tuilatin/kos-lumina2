import { Router, Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import prisma from '../db';
import { requireAuth, requireRole, getRelationPmScope, auditLog } from '../middleware/auth';
import { ForbiddenError, NotFoundError } from '../errors';
import { validate } from '../middleware/validate';
import { assertPmProjectAccess } from '../services/projectAccess';
import { createActionSchema, updateActionSchema } from '../schemas/actions';

const router = Router();
router.use(requireAuth);

// ─── GET /api/actions — List action items ────────────────────────────────────
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actions = await prisma.actionItem.findMany({
      where: getRelationPmScope(req),
      include: {
        pic: { select: { id: true, fullName: true } },
        project: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(actions);
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/actions — Create action item ──────────────────────────────────
router.post('/', requireRole('Admin', 'PMO', 'PM'), validate({ body: createActionSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const { projectId, title, description, picId, priority, status, actionType } = req.body;
    await assertPmProjectAccess(user, projectId);

    const id = `ACT-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const action = await prisma.actionItem.create({
      data: {
        id,
        projectId,
        title,
        description: description ?? null,
        picId: picId ?? null,
        priority: priority ?? 'Medium',
        status: status ?? 'Open',
        actionType: actionType ?? null,
        createdAt: new Date(),
      },
      include: {
        pic: { select: { id: true, fullName: true } },
        project: { select: { id: true, name: true } }
      }
    });

    auditLog('CREATE', 'actionItem', action.id, user.sub, { projectId });
    res.status(201).json(action);
  } catch (error) {
    next(error);
  }
});

// ─── DELETE /api/actions/:id — Delete action item ────────────────────────────
router.delete('/:id', requireRole('Admin', 'PMO', 'PM'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing = await prisma.actionItem.findUnique({
      where: { id },
      include: { project: { select: { pmId: true } } }
    });
    if (!existing) throw new NotFoundError('Action item not found');
    if (user.role === 'PM' && existing.project?.pmId !== user.sub) {
      throw new ForbiddenError('PMs can only delete actions in their own projects');
    }

    await prisma.actionItem.delete({ where: { id } });
    auditLog('DELETE', 'actionItem', id, user.sub, {});
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// ─── PATCH /api/actions/:id — Partial update action item ─────────────────────
router.patch('/:id', requireRole('Admin', 'PMO', 'PM'), validate({ body: updateActionSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing = await prisma.actionItem.findUnique({
      where: { id },
      include: { project: { select: { pmId: true } } }
    });
    if (!existing) throw new NotFoundError('Action item not found');
    if (user.role === 'PM' && existing.project?.pmId !== user.sub) {
      throw new ForbiddenError('PMs can only edit actions in their own projects');
    }

    const { title, description, picId, priority, status, actionType } = req.body;
    const action = await prisma.actionItem.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(picId !== undefined && { picId }),
        ...(priority !== undefined && { priority }),
        ...(status !== undefined && { status }),
        ...(actionType !== undefined && { actionType }),
        updatedAt: new Date(),
      },
      include: {
        pic: { select: { id: true, fullName: true } },
        project: { select: { id: true, name: true } }
      }
    });

    auditLog('UPDATE', 'actionItem', id, user.sub, req.body);
    res.json(action);
  } catch (error) {
    next(error);
  }
});

export default router;

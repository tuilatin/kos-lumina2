import { Router, Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import prisma from '../db';
import { requireAuth, auditLog } from '../middleware/auth';
import { ForbiddenError, NotFoundError } from '../errors';
import { validate } from '../middleware/validate';
import { createLogworkSchema, updateLogworkSchema, logworkQuerySchema, type LogworkQuery } from '../schemas/logwork';
import { paginated, paginationParams } from '../schemas/pagination';

const router = Router();
router.use(requireAuth);

// ─── GET /api/logwork — List logwork entries ─────────────────────────────────
// Employees see only their own entries; Admin/PMO see all.
router.get('/', validate({ query: logworkQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const query = (req.validated?.query ?? {}) as LogworkQuery;

    const isAdmin = ['Admin', 'PMO'].includes(user?.role);
    if (!isAdmin && query.employeeId && query.employeeId !== user.sub) {
      throw new ForbiddenError('You can only read your own logwork');
    }
    const where: Record<string, unknown> = {
      ...(query.employeeId ? { employeeId: query.employeeId } : !isAdmin ? { employeeId: user.sub } : {}),
      ...(query.projectId && { projectId: query.projectId }),
      ...((query.dateFrom || query.dateTo) && {
        date: {
          ...(query.dateFrom && { gte: new Date(query.dateFrom) }),
          ...(query.dateTo && { lte: new Date(query.dateTo) }),
        },
      }),
    };

    const include = {
      employee: { select: { id: true, fullName: true } },
      project: { select: { id: true, name: true } },
    };

    const page = paginationParams(query);
    if (!page) {
      const entries = await prisma.logwork.findMany({
        where,
        include,
        orderBy: { date: 'desc' },
      });
      return res.json(entries);
    }

    const [data, total] = await Promise.all([
      prisma.logwork.findMany({ where, include, orderBy: { date: 'desc' }, skip: page.skip, take: page.take }),
      prisma.logwork.count({ where }),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/logwork — Create logwork entry ────────────────────────────────
// User can only log work for themselves (unless Admin/PMO).
router.post('/', validate({ body: createLogworkSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const { employeeId, projectId, date, effort, note, seniority } = req.body;

    if (employeeId !== user.sub && !['Admin', 'PMO'].includes(user.role)) {
      throw new ForbiddenError('You can only log work for yourself');
    }

    const id = `LW-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;

    // srMd = effort * seniority (rounded to 3 decimals), only when both present.
    const srMd =
      effort != null && seniority != null && !Number.isNaN(Number(seniority))
        ? Math.round(Number(effort) * Number(seniority) * 1000) / 1000
        : null;

    const entry = await prisma.logwork.create({
      data: {
        id,
        employeeId,
        projectId,
        date: new Date(date),
        effort,
        note: note ?? null,
        seniority: seniority ?? null,
        srMd,
      },
      include: {
        employee: { select: { id: true, fullName: true } },
        project: { select: { id: true, name: true } },
      },
    });

    auditLog('CREATE', 'logwork', entry.id, user.sub, { employeeId, projectId, date });
    res.status(201).json(entry);
  } catch (error) {
    next(error);
  }
});

// ─── PATCH /api/logwork/:id — Partial update ─────────────────────────────────
router.patch('/:id', validate({ body: updateLogworkSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;
    const existing = await prisma.logwork.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Logwork entry not found');
    if (existing.employeeId !== user.sub && !['Admin', 'PMO'].includes(user.role)) {
      throw new ForbiddenError('You can only edit your own logwork entries');
    }

    const { employeeId, projectId, date, effort, note, seniority } = req.body;

    const nextEffort = effort ?? Number(existing.effort);
    const nextSeniority = seniority ?? (existing.seniority != null ? Number(existing.seniority) : null);
    const srMd =
      nextEffort != null && nextSeniority != null
        ? Math.round(Number(nextEffort) * Number(nextSeniority) * 1000) / 1000
        : null;

    const entry = await prisma.logwork.update({
      where: { id },
      data: {
        ...(employeeId !== undefined && { employeeId }),
        ...(projectId !== undefined && { projectId }),
        ...(date !== undefined && { date: new Date(date) }),
        ...(effort !== undefined && { effort }),
        ...(note !== undefined && { note }),
        ...(seniority !== undefined && { seniority }),
        ...(srMd !== null && { srMd }),
      },
      include: {
        employee: { select: { id: true, fullName: true } },
        project: { select: { id: true, name: true } },
      },
    });

    auditLog('UPDATE', 'logwork', id, user.sub, req.body);
    res.json(entry);
  } catch (error) {
    next(error);
  }
});

// ─── DELETE /api/logwork/:id ─────────────────────────────────────────────────
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;
    const existing = await prisma.logwork.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Logwork entry not found');
    if (existing.employeeId !== user.sub && !['Admin', 'PMO'].includes(user.role)) {
      throw new ForbiddenError('You can only delete your own logwork entries');
    }

    await prisma.logwork.delete({ where: { id } });
    auditLog('DELETE', 'logwork', id, user.sub);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default router;

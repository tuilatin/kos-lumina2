import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../db';
import { requireAuth, requireRole, getPmProjectIds } from '../middleware/auth';
import { notificationOrigin } from '../middleware/notificationOrigin';
import { validate, parsedQuery, parsedBody } from '../middleware/validate';
import { inboxQuerySchema, readNotificationsSchema } from '../schemas/notifications';

const router = Router();

router.use(requireAuth);

router.get('/', validate({ query: inboxQuerySchema }), async (req: Request, res: Response) => {
  const recipientId = (req as any).user.sub as string;
  const { page, pageSize } = parsedQuery<typeof inboxQuerySchema>(req);
  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where: { recipientId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: pageSize, skip: (page - 1) * pageSize,
      select: { id: true, type: true, title: true, body: true, url: true, readAt: true, createdAt: true } }),
    prisma.notification.count({ where: { recipientId } }),
    prisma.notification.count({ where: { recipientId, readAt: null } }),
  ]);
  res.json({ items, total, unreadCount, page, pageSize });
});

router.post('/read', notificationOrigin, validate({ body: readNotificationsSchema }), async (req: Request, res: Response) => {
  const body = parsedBody<typeof readNotificationsSchema>(req);
  const result = await prisma.notification.updateMany({
    where: { recipientId: (req as any).user.sub, readAt: null, ...('ids' in body ? { id: { in: body.ids } } : {}) },
    data: { readAt: new Date() },
  });
  res.json({ updated: result.count });
});

// Keep the existing operational alerts separate from personal unread messages.
router.get('/alerts', requireRole('Admin', 'PMO', 'PM'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const pmProjectIds = await getPmProjectIds(req);

    // Filter projects based on PM scope (if undefined, user is Admin/PMO and sees all)
    const projectFilter = pmProjectIds ? { projectId: { in: pmProjectIds } } : {};

    // 1. Pending Claims
    const pendingClaims = await prisma.allocClaim.findMany({
      where: { ...projectFilter, status: 'Pending' },
      include: { employee: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' }
    });

    // 2. Overdue Milestones
    const overdueMilestones = await prisma.milestone.findMany({
      where: { ...projectFilter, endDate: { lt: new Date() }, deliveryStatus: { not: 'Completed' } },
      include: { project: { select: { name: true } } },
      orderBy: { endDate: 'asc' }
    });

    // 3. High Impact RAIDs (open or in-progress, high/critical)
    const highRaids = await prisma.raidItem.findMany({
      where: { ...projectFilter, impact: { in: ['High', 'Critical'] }, status: { in: ['OPEN', 'IN_PROGRESS', 'Open', 'In Progress'] } },
      include: { project: { select: { name: true } } },
    });

    // Format for notification bell list
    const notifications = [
      ...pendingClaims.map((c: typeof pendingClaims[number]) => ({
        id: c.id,
        type: 'CLAIM',
        title: `Pending Claim for ${c.employee?.fullName || 'Unknown'}`,
        description: `Requested ${c.claimWorkload} MD(s) for role ${c.role || 'N/A'}.`,
        date: c.createdAt,
        link: '/allocations',
      })),
      ...overdueMilestones.map((m: typeof overdueMilestones[number]) => ({
        id: m.id,
        type: 'MILESTONE',
        title: `Overdue Milestone: ${m.deliverableName}`,
        description: `Project: ${m.project?.name || 'Unknown'}. Due: ${m.endDate?.toISOString().split('T')[0]}`,
        date: m.endDate || new Date(),
        link: `/projects/${m.projectId}`,
      })),
      ...highRaids.map((r: typeof highRaids[number]) => ({
        id: r.id,
        type: 'RAID',
        title: `${r.impact} Risk: ${r.raidType || 'General'}`,
        description: `Project: ${r.project?.name || 'Unknown'}. ${r.description && r.description.length > 50 ? r.description.substring(0, 50) + '...' : r.description}`,
        date: r.targetEndDate || new Date(),
        link: `/projects/${r.projectId}`,
      })),
    ];

    // Sort by date descending
    notifications.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    res.json({
      count: notifications.length,
      items: notifications
    });
  } catch (error) {
    next(error);
  }
});

export default router;

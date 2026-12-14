import { Router, Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import axios from 'axios';
import prisma from '../db';
import { requireAuth, requireRole, getRelationPmScope, getPmProjectIds, auditLog } from '../middleware/auth';
import { config } from '../config';
import { UnauthorizedError, ForbiddenError, NotFoundError } from '../errors';
import { logger } from '../logger';
import { validate } from '../middleware/validate';
import {
  createAllocationSchema,
  updateAllocationSchema,
  createClaimSchema,
  reviewClaimSchema,
} from '../schemas/allocations';
import { paginated, paginationParams, paginationQuerySchema, type PaginationQuery } from '../schemas/pagination';
import { claimListWhere } from '../services/claimAccess';
import { createClaim, reviewClaim } from '../services/claimWorkflow';
import { isEmploymentEnded } from '../services/employment';

const router = Router();

// All allocation routes require authentication
router.use(requireAuth);

// ─── GET /api/allocations — List all allocations (optionally paginated) ─────
router.get('/', validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const where = getRelationPmScope(req);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);

    if (!page) {
      const allocations = await prisma.allocation.findMany({
        where,
        include: { employee: { include: { squad: true, chapter: true } }, project: true },
        orderBy: { startDate: 'desc' },
      });
      return res.json(allocations);
    }

    const [data, total] = await Promise.all([
      prisma.allocation.findMany({
        where,
        include: { employee: { include: { squad: true, chapter: true } }, project: true },
        orderBy: { startDate: 'desc' },
        skip: page.skip,
        take: page.take,
      }),
      prisma.allocation.count({ where }),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/allocations/claims — List allocation claims ────────────────────
router.get('/claims', requireRole('Admin', 'PMO', 'PM'), validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pmProjectIds = await getPmProjectIds(req);
    const where = claimListWhere((req as any).user, pmProjectIds ?? []);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);

    const enrich = async <T extends { projectId?: string | null }>(claims: T[]) => {
      const projects = await prisma.project.findMany({ select: { id: true, name: true } });
      const projectMap = projects.reduce((acc: Record<string, string>, p: { id: string; name: string }) => ({ ...acc, [p.id]: p.name }), {});
      return claims.map((c) => ({ ...c, projectName: c.projectId ? (projectMap[c.projectId] || c.projectId) : '-' }));
    };

    if (!page) {
      const claims = await prisma.allocClaim.findMany({ where, include: { employee: { include: { squad: true } } }, orderBy: { createdAt: 'desc' } });
      return res.json(await enrich(claims));
    }

    const [claims, total] = await Promise.all([
      prisma.allocClaim.findMany({ where, include: { employee: { include: { squad: true } } }, orderBy: { createdAt: 'desc' }, skip: page.skip, take: page.take }),
      prisma.allocClaim.count({ where }),
    ]);
    res.json(paginated(await enrich(claims), total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/allocations/claims — Submit an allocation claim ──────────────
router.post('/claims', requireRole('PM'), validate({ body: createClaimSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const claim = await createClaim(user, req.body);

    auditLog('CREATE', 'allocClaim', claim.id, user.sub, { employeeId: claim.employeeId, projectId: claim.projectId });

    // Send email to PMO asynchronously
    try {
      const { sendEmail } = await import('../services/emailService.js');
      const project = claim.projectId ? await prisma.project.findUnique({ where: { id: claim.projectId } }) : null;
      
      sendEmail({
        to: config.pmoEmail, // PMO inbox
        subject: `[Lumina] New Allocation Claim pending review (${claim.id})`,
        templateName: 'Template_ClaimReminder',
        templateData: {
          pmoName: 'PMO Delivery Team',
          projectName: project ? project.name : 'General Bench/Unknown',
          employeeName: (claim as any).employee?.fullName || 'Unknown Employee',
          requestedBy: user.sub,
          workloadInfo: `${claim.claimWorkload ?? 0}% for role ${claim.role || 'N/A'}${claim.claimStart ? ` from ${claim.claimStart.toISOString().split('T')[0]}` : ''}`,
          claimUrl: new URL(`/claims?claimId=${encodeURIComponent(claim.id)}`, config.dashboardUrl).toString(),
        }
      }).catch((err: any) => logger.error({ err }, 'Failed to send email async'));
    } catch (emailErr: any) {
      logger.error({ err: emailErr }, 'Email module error');
    }

    res.status(201).json(claim);
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/allocations — Create allocation ──────────────────────────────
// ⚠️ WARNING: Data may be overwritten by Google Sheets sync (Phase 1.5 SSOT constraint)
router.post('/', requireRole('Admin', 'PMO', 'PM'), validate({ body: createAllocationSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const { employeeId, projectId, startDate, endDate, planMd, spentMd, role } = req.body;

    // PM can only create allocations for own projects
    if (user.role === 'PM') {
      const project = await prisma.project.findFirst({ where: { id: projectId, pmId: user.sub } });
      if (!project) throw new ForbiddenError('PMs can only allocate to their own projects');
    }

    const id = `ALC-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const allocation = await prisma.allocation.create({
      data: {
        id,
        employee: { connect: { id: employeeId as string } },
        project: { connect: { id: projectId as string } },
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        planMd: planMd ?? null,
        spentMd: spentMd ?? null,
        role: role ?? null,
      },
      include: {
        employee: { select: { id: true, fullName: true } },
        project: { select: { id: true, name: true } }
      }
    });

    auditLog('CREATE', 'allocation', allocation.id, user.sub, { employeeId, projectId });
    res.status(201).json(allocation);
  } catch (error) {
    logger.error({ err: error }, 'Create allocation error');
    next(error);
  }
});

// ─── PATCH /api/allocations/:id — Partial update allocation ─────────────────
router.patch('/:id', requireRole('Admin', 'PMO', 'PM'), validate({ body: updateAllocationSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    // Check existence & PM ownership
    const existing = await prisma.allocation.findUnique({
      where: { id },
      include: { project: { select: { pmId: true } } }
    });
    if (!existing) throw new NotFoundError('Allocation not found');
    if (user.role === 'PM' && existing.project?.pmId !== user.sub) {
      throw new ForbiddenError('PMs can only edit allocations in their own projects');
    }

    const { startDate, endDate, planMd, spentMd, role, workload, bookingStatus, note } = req.body;
    const allocation = await prisma.allocation.update({
      where: { id },
      data: {
        ...(startDate !== undefined && { startDate: new Date(startDate) }),
        ...(endDate !== undefined && { endDate: new Date(endDate) }),
        ...(planMd !== undefined && { planMd }),
        ...(spentMd !== undefined && { spentMd }),
        ...(role !== undefined && { role }),
        ...(workload !== undefined && { workload }),
        ...(bookingStatus !== undefined && { bookingStatus }),
        ...(note !== undefined && { note }),
      }
    });

    auditLog('UPDATE', 'allocation', id, user.sub, req.body);
    res.json(allocation);
  } catch (error) {
    next(error);
  }
});

// ─── DELETE /api/allocations/:id — Delete allocation ────────────────────────
router.delete('/:id', requireRole('Admin', 'PMO'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing = await prisma.allocation.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Allocation not found');

    await prisma.allocation.delete({ where: { id } });

    auditLog('DELETE', 'allocation', id, user.sub);
    res.json({ success: true, message: 'Allocation deleted' });
  } catch (error) {
    next(error);
  }
});

// ─── PATCH /api/allocations/claims/:id — Approve/Reject claim ───────────────
router.patch('/claims/:id', requireRole('Admin', 'PMO'), validate({ body: reviewClaimSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;
    const { status, approvalNote } = req.body; // 'Approved' | 'Rejected'

    const claim = await reviewClaim(user, { claimId: id, status, approvalNote });

    auditLog('REVIEW', 'allocClaim', id, user.sub, { status });
    res.json(claim);
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/availability — Resource Availability ───────────────────────────
// Note: mounted as /api/availability in index.ts
export const availabilityHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const employees = await prisma.employee.findMany({
      where: {
        AND: [
          { typeName: { not: null } }, { typeName: { not: '' } },
          { NOT: { typeName: { contains: 'resignation', mode: 'insensitive' } } },
          { NOT: { typeName: { contains: 'freelancer', mode: 'insensitive' } } },
        ]
      },
      include: {
        squad: { select: { id: true, name: true } },
        allocations: {
          where: {
            AND: [
              { startDate: { lte: new Date(new Date().setMonth(new Date().getMonth() + 6)) } },
              { endDate: { gte: new Date(new Date().setMonth(new Date().getMonth() - 1)) } }
            ]
          },
          include: { project: { select: { id: true, name: true, status: true, type: true } } }
        }
      },
      orderBy: { fullName: 'asc' }
    });
    res.json(employees);
  } catch (error) {
    next(error);
  }
};

const toNumber = (value: any): number => {
  if (value == null) return 0;
  const parsed = typeof value === 'string' ? parseFloat(value) : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const isClaimResolved = (status: string | null | undefined): boolean => {
  const normalized = String(status || '').toLowerCase();
  return normalized === 'approved' || normalized === 'confirmed';
};

const resolvePortalUserEmail = async (req: Request): Promise<string | null> => {
  const erpUrl = config.erp.url;
  const cookieHeader = String(req.headers.cookie || '').trim();

  if (!erpUrl || !cookieHeader) {
    return null;
  }

  try {
    const response = await axios.get(`${erpUrl}/api/method/frappe.auth.get_logged_user`, {
      headers: {
        Cookie: cookieHeader,
        Accept: 'application/json',
      },
      validateStatus: () => true,
    });

    const email = String(response.data?.message || '').trim().toLowerCase();
    if (response.status >= 200 && response.status < 300 && email && email !== 'guest') {
      return email;
    }
  } catch (error) {
    logger.error({ err: error }, 'Failed to resolve Portal user from ERP session');
  }

  return null;
};

// ─── GET /api/my-allocations — My Allocations ────────────────────────────────
export const myAllocationsHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const luminaEmployeeId = String((req as any).user?.sub || '').trim();
    const portalEmail = luminaEmployeeId ? null : await resolvePortalUserEmail(req);
    if (!luminaEmployeeId && !portalEmail) throw new UnauthorizedError('Unauthorized');
    const query = (req.validated?.query ?? {}) as PaginationQuery;
    const page = paginationParams(query);
    const employee = await prisma.employee.findUnique({
      where: luminaEmployeeId ? { id: luminaEmployeeId } : { email: portalEmail! },
      include: {
        squad: { select: { id: true, name: true } },
        chapter: { select: { id: true, name: true } },
        allocations: {
          include: { project: { select: { id: true, name: true, status: true, type: true } } },
          orderBy: { startDate: 'desc' }
        },
        // Safety cap: when `?page=` absent, default to env-tunable `take` to prevent
        // unbounded load of historical claims. `allocClaimTotal` is always
        // computed separately so the response includes the full count.
        allocClaims: page
          ? { orderBy: { createdAt: 'desc' }, take: page.take, skip: page.skip }
          : { orderBy: { createdAt: 'desc' }, take: config.allocationClaimDefaultCap }
      }
    });
    if (!employee) throw new NotFoundError('Employee not found');
    if (isEmploymentEnded(employee)) throw new UnauthorizedError('Employment has ended');

    const allocClaimTotal = await prisma.allocClaim.count({ where: { employeeId: employee.id } });

    const claimProjectIds = [...new Set(employee.allocClaims.map((claim: typeof employee.allocClaims[number]) => claim.projectId).filter(Boolean) as string[])];
    const claimProjects = claimProjectIds.length
      ? await prisma.project.findMany({
          where: { id: { in: claimProjectIds } },
          select: { id: true, name: true, status: true, type: true }
        })
      : [];
    const projectLookup = claimProjects.reduce((acc: Record<string, { id: string; name: string; status: string | null; type: string | null }>, project: typeof claimProjects[number]) => {
      acc[project.id] = project;
      return acc;
    }, {} as Record<string, { id: string; name: string; status: string | null; type: string | null }>);

    const sortedClaims = [...employee.allocClaims].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const now = new Date();
    const claimedProjectIds = new Set<string>();

    const activeAllocations = employee.allocations
      .filter((allocation: typeof employee.allocations[number]) => !allocation.endDate || new Date(allocation.endDate) >= now)
      .map((allocation: typeof employee.allocations[number]) => {
        const claim = sortedClaims.find(
          (item) => item.projectId === allocation.projectId && !isClaimResolved(item.status)
        );
        if (claim?.projectId) {
          claimedProjectIds.add(claim.projectId);
        }
        return {
          id: allocation.id,
          projectId: allocation.projectId,
          role: allocation.role,
          startDate: allocation.startDate,
          endDate: allocation.endDate,
          workload: toNumber(allocation.workload),
          seniority: toNumber(allocation.seniority),
          planMd: toNumber(allocation.planMd),
          spentMd: toNumber(allocation.spentMd),
          remainMd: toNumber(allocation.remainMd),
          planSrMd: toNumber(allocation.planSrMd),
          bookingStatus: allocation.bookingStatus,
          note: allocation.note,
          project: allocation.project,
          claim: claim
            ? {
                id: claim.id,
                source: claim.source,
                projectId: claim.projectId,
                projectName: claim.projectId ? projectLookup[claim.projectId]?.name || claim.projectId : '-',
                status: claim.status,
                role: claim.role,
                note: claim.note,
                approvalNote: claim.approvalNote,
                claimStart: claim.claimStart,
                claimEnd: claim.claimEnd,
                claimWorkload: toNumber(claim.claimWorkload),
                createdAt: claim.createdAt,
              }
            : null
        };
      });

    const pastAllocations = employee.allocations
      .filter((allocation: typeof employee.allocations[number]) => allocation.endDate && new Date(allocation.endDate) < now)
      .map((allocation: typeof employee.allocations[number]) => ({
        id: allocation.id,
        projectId: allocation.projectId,
        role: allocation.role,
        startDate: allocation.startDate,
        endDate: allocation.endDate,
        workload: toNumber(allocation.workload),
        planMd: toNumber(allocation.planMd),
        spentMd: toNumber(allocation.spentMd),
        remainMd: toNumber(allocation.remainMd),
        project: allocation.project,
      }));

    const pendingRequests = sortedClaims
      .filter((claim) => !isClaimResolved(claim.status))
      .filter((claim) => !claim.projectId || !claimedProjectIds.has(claim.projectId))
      .map((claim) => ({
        id: claim.id,
        source: claim.source,
        projectId: claim.projectId,
        projectName: claim.projectId ? projectLookup[claim.projectId]?.name || claim.projectId : 'General Bench / Unknown',
        projectStatus: claim.projectId ? projectLookup[claim.projectId]?.status || null : null,
        role: claim.role,
        status: claim.status,
        note: claim.note,
        approvalNote: claim.approvalNote,
        claimStart: claim.claimStart,
        claimEnd: claim.claimEnd,
        claimWorkload: toNumber(claim.claimWorkload),
        createdAt: claim.createdAt,
      }));

    const summary = {
      activeCount: activeAllocations.length,
      pastCount: pastAllocations.length,
      pendingCount: sortedClaims.filter((claim) => ['pending', 'claimed'].includes(String(claim.status || '').toLowerCase())).length,
      rejectedCount: sortedClaims.filter((claim) => ['rejected'].includes(String(claim.status || '').toLowerCase())).length,
      totalPlanMd: activeAllocations.reduce((sum: number, allocation: typeof activeAllocations[number]) => sum + allocation.planMd, 0),
      totalSpentMd: activeAllocations.reduce((sum: number, allocation: typeof activeAllocations[number]) => sum + allocation.spentMd, 0),
      totalRemainMd: activeAllocations.reduce((sum: number, allocation: typeof activeAllocations[number]) => sum + allocation.remainMd, 0),
    };

    res.json({
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        email: employee.email,
        jobTitle: employee.jobTitle,
        department: employee.department,
        level: employee.level,
        squad: employee.squad,
        chapter: employee.chapter,
      },
      summary,
      activeAllocations,
      pastAllocations,
      pendingRequests,
      claims: sortedClaims.map((claim) => ({
        id: claim.id,
        source: claim.source,
        projectId: claim.projectId,
        projectName: claim.projectId ? projectLookup[claim.projectId]?.name || claim.projectId : 'General Bench / Unknown',
        status: claim.status,
        role: claim.role,
        note: claim.note,
        approvalNote: claim.approvalNote,
        claimStart: claim.claimStart,
        claimEnd: claim.claimEnd,
        claimWorkload: toNumber(claim.claimWorkload),
        createdAt: claim.createdAt,
      })),
      fetchedAt: new Date().toISOString(),
      allocClaimTotal,
      ...(page
        ? {
            allocClaimsPagination: {
              total: allocClaimTotal,
              page: page.page,
              pageSize: page.pageSize,
              totalPages: Math.ceil(allocClaimTotal / page.pageSize),
            },
          }
        : {}),
    });
  } catch (error) {
    next(error);
  }
};

export default router;

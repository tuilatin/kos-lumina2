import { weeklyReportId } from '../services/weeklyReportKeys';
import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../db';
import { requireAuth, requireRole, getPmScope, getRelationPmScope, getPmProjectIds } from '../middleware/auth';
import { config } from '../config';
import { AppError, ValidationError, ForbiddenError, NotFoundError } from '../errors';
import { logger } from '../logger';
import { validate } from '../middleware/validate';
import {
  createProjectSchema,
  updateProjectSchema,
  submitWeeklyReportSchema,
} from '../schemas/projects';
import { normalizeProjectDetailForUi } from './projectDetailContract';
import { paginated, paginationParams, paginationQuerySchema } from '../schemas/pagination';
import { getProjectWritebackMode, getWeeklyReportToEmail, PROJECT_WRITEBACK_MODES } from '../services/appSettings';
import { googleSheetsWritebackService } from '../services/GoogleSheetsWriteback';
import { resolveWeeklyReportRecipients } from '../services/weeklyReportRecipients';
import { sendEmail } from '../services/emailService';
import { assertPmProjectAccess } from '../services/projectAccess';

const router = Router();

// All project routes require authentication
router.use(requireAuth);

// ─── GET /api/projects — List all projects (optionally paginated) ───────────
router.get('/', validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const where = getPmScope(req);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);

    if (!page) {
      // Backward-compat: return full array when caller doesn't ask for pagination.
      const projects = await prisma.project.findMany({
        where,
        include: { pm: true, am: true, dm: true, squad: true, client: true },
        orderBy: { startDate: 'desc' },
      });
      return res.json(projects);
    }

    const [data, total] = await Promise.all([
      prisma.project.findMany({
        where,
        include: { pm: true, am: true, dm: true, squad: true, client: true },
        orderBy: { startDate: 'desc' },
        skip: page.skip,
        take: page.take,
      }),
      prisma.project.count({ where }),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/projects/:id — Project detail (drill-down) ────────────────────
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const project = await prisma.project.findFirst({
      where: { id: id as string, ...getPmScope(req) },
      include: {
        pm: { select: { id: true, fullName: true, jobTitle: true } },
        am: { select: { id: true, fullName: true, jobTitle: true } },
        dm: { select: { id: true, fullName: true, jobTitle: true } },
        squad: true,
        client: true,
        description: true,
        allocations: {
          include: { employee: { select: { id: true, fullName: true, jobTitle: true, level: true } } },
          orderBy: { startDate: 'asc' }
        },
        milestones: { orderBy: { startDate: 'asc' } },
        raidItems: {
          include: { owner: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'desc' }
        },
        pnlReports: { orderBy: { weekReport: 'desc' }, take: 10 },
        budgets: {
          include: {
            requestBy: { select: { id: true, fullName: true } },
            approvedBy: { select: { id: true, fullName: true } }
          },
          orderBy: { createdDate: 'desc' }
        },
        payments: { orderBy: { invoiceDate: 'desc' } },
        contracts: {
          include: {
            client: { select: { id: true, name: true } }
          },
          orderBy: { id: 'asc' }
        },
        weeklyReports: { orderBy: { weekReport: 'desc' }, take: 8 },
        actionItems: {
          include: { pic: { select: { id: true, fullName: true } } },
          where: { status: { not: 'Done' } },
          orderBy: { priority: 'asc' }
        }
      }
    });
    if (!project) throw new NotFoundError('Project not found');
    res.json(normalizeProjectDetailForUi(project));
  } catch (error) {
    next(error);
  }
});

// ─── PATCH /api/projects/:id — Update existing project ─────────────────────
router.patch('/:id', requireRole('Admin', 'PMO', 'PM'), validate({ body: updateProjectSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing = await prisma.project.findUnique({
      where: { id },
      select: { id: true, pmId: true }
    });

    if (!existing) {
      throw new NotFoundError('Project not found');
    }

    if (user?.role === 'PM' && existing.pmId !== user.sub) {
      throw new ForbiddenError('PMs can only edit their own projects');
    }

    const editableFields = [
      'name',
      'status',
      'type',
      'subType',
      'clientId',
      'squadId',
      'pmId',
      'amId',
      'dmId',
      'reportType',
      'startDate',
      'endDate',
    ] as const;
    const sanitizedPatch = Object.fromEntries(
      editableFields
        .filter((field) => Object.prototype.hasOwnProperty.call(req.body, field))
        .map((field) => [field, req.body[field]])
    ) as Record<string, unknown>;
    const hasChanges = Object.keys(sanitizedPatch).some((key) => sanitizedPatch[key] !== undefined);

    if (!hasChanges) {
      throw new ValidationError('No editable project fields were provided');
    }

    const project = await prisma.project.update({
      where: { id },
      data: {
        ...(sanitizedPatch.name !== undefined && { name: sanitizedPatch.name as string }),
        ...(sanitizedPatch.status !== undefined && { status: sanitizedPatch.status as string | null }),
        ...(sanitizedPatch.type !== undefined && { type: sanitizedPatch.type as string | null }),
        ...(sanitizedPatch.subType !== undefined && { subType: sanitizedPatch.subType as string | null }),
        ...(sanitizedPatch.clientId !== undefined && { clientId: sanitizedPatch.clientId as string | null }),
        ...(sanitizedPatch.squadId !== undefined && { squadId: sanitizedPatch.squadId as string | null }),
        ...(sanitizedPatch.pmId !== undefined && { pmId: sanitizedPatch.pmId as string | null }),
        ...(sanitizedPatch.amId !== undefined && { amId: sanitizedPatch.amId as string | null }),
        ...(sanitizedPatch.dmId !== undefined && { dmId: sanitizedPatch.dmId as string | null }),
        ...(sanitizedPatch.reportType !== undefined && { reportType: sanitizedPatch.reportType as string | null }),
        ...(sanitizedPatch.startDate !== undefined && { startDate: sanitizedPatch.startDate ? new Date(sanitizedPatch.startDate as string) : null }),
        ...(sanitizedPatch.endDate !== undefined && { endDate: sanitizedPatch.endDate ? new Date(sanitizedPatch.endDate as string) : null }),
      },
      include: { pm: true, am: true, dm: true, squad: true, client: true }
    });

    const writebackMode = await getProjectWritebackMode();
    let sync: Record<string, unknown> = {
      target: 'Lumina DB',
      mode: writebackMode,
      status: 'local-only',
      appliedFields: Object.keys(sanitizedPatch),
      warning: 'Google Sheets remains source of truth. Local project edits do not sync back and may be overwritten by next import.'
    };

    if (writebackMode === PROJECT_WRITEBACK_MODES.DB_AND_SHEETS) {
      try {
        const writeback = await googleSheetsWritebackService.updateById('project', id, sanitizedPatch, {
          triggeredBy: (req as any).user?.sub,
        });
        sync = {
          target: 'Lumina DB + Google Sheets',
          mode: writebackMode,
          status: writeback.status,
          updatedCells: writeback.updatedCells,
          appliedFields: writeback.appliedFields,
          skippedFields: writeback.skippedFields,
          skippedFormulaCells: writeback.skippedFormulaCells,
        };
      } catch (writebackError) {
        logger.error({ err: writebackError, projectId: id }, '[PATCH /projects/:id] Google Sheets writeback failed');
        // The DB write already succeeded, so this is a soft failure: return 200
        // with a `sync.partial` payload rather than propagating to errorHandler.
        // Surface the typed error's `code`/`details` so the Admin UI can tell a
        // duplicate-row conflict (CONFLICT) apart from a missing record (NOT_FOUND)
        // instead of only seeing a free-form message string.
        sync = {
          target: 'Lumina DB + Google Sheets',
          mode: writebackMode,
          status: 'partial',
          appliedFields: Object.keys(sanitizedPatch),
          warning: 'Project was saved to Lumina DB, but Google Sheets writeback failed.',
          error: writebackError instanceof Error ? writebackError.message : String(writebackError),
          ...(writebackError instanceof AppError && {
            errorCode: writebackError.code,
            ...(writebackError.details !== undefined && { errorDetails: writebackError.details }),
          }),
        };
      }
    }

    res.json({
      ...project,
      sync
    });
  } catch (error) {
    logger.error({ err: error }, '[PATCH /projects/:id]');
    next(error);
  }
});

// ─── POST /api/projects — Create new project ─────────────────────────────────
router.post('/', requireRole('Admin', 'PMO', 'PM'), validate({ body: createProjectSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id, name, clientId, squadId, pmId, amId, dmId, status, type, subType, reportType, startDate, endDate } = req.body;

    // Insert project
    const project = await prisma.project.create({
      data: {
        id,
        name,
        clientId,
        squadId,
        pmId,
        amId,
        dmId,
        status: status || 'NEW',
        type: type ?? null,
        subType: subType ?? null,
        reportType: reportType ?? null,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        createdById: (req as any).user?.sub || 'SYSTEM'
      },
      include: {
        pm: true, dm: true, am: true, squad: true, client: true
      }
    });

    // Send Email
    await sendEmail({
      to: 'all@example.test',
      subject: `[Lumina] NEW PROJECT CREATED - ${project.id} - ${project.name}`,
      templateName: 'Template_ProjectCreated',
      templateData: { project, appUrl: config.appUrl },
    });

    res.status(201).json(project);
  } catch (error) {
    logger.error({ err: error }, '[POST /projects]');
    next(error);
  }
});

// ─── POST /api/projects/:id/weekly-reports/send — Submit + Send Weekly Report ─
router.post('/:id/weekly-reports/send', requireRole('Admin', 'PMO', 'PM'), validate({ body: submitWeeklyReportSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const { weekReport } = req.body;
    await assertPmProjectAccess((req as any).user, id);

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        pm: true, am: true, dm: true, squad: true, client: true,
        pnlReports: { orderBy: { weekReport: 'desc' }, take: 1 },
        raidItems: { where: { impact: { in: ['High', 'Critical'] } }, include: { owner: true } },
        milestones: true,
        actionItems: { where: { status: 'Open' } },
        payments: true
      }
    });

    if (!project) throw new NotFoundError('Project not found');

    const p: any = project;
    const pnl = p.pnlReports?.[0];
    const metrics = {
      saleMd: p.saleMd || pnl?.totalRevenueMd || 0,
      allocMd: p.allocMd || pnl?.totalBudgetMd || 0,
      totalPlanCostMd: p.totalCostMd || pnl?.totalPlanCostMd || 0,
      kdLaborCostMd: pnl?.kdPlanCostMd || 0,
      nonKdLaborCostMd: p.expenseMd || pnl?.nonKdPlanCostMd || 0,
      totalActualCostMd: pnl?.spentCostMd || 0,
      remainSrMd: pnl?.remainingPlanCostMd || 0,
      remainingBudget: Number(p.allocMd || 0) - Number(p.expenseMd || 0) - Number(pnl?.spentCostMd || 0),
      grossProfit: pnl?.grossProfitMd || 0,
      margin: pnl?.profitMarginPct ? Number(pnl.profitMarginPct) : 0
    };

    const payments = {
      paidMd: p.payments?.filter((pay: any) => pay.paymentStatus === 'Paid').reduce((sum: number, pay: any) => sum + Number(pay.salesMd || 0), 0) || 0,
      invoicedMd: p.payments?.filter((pay: any) => pay.paymentStatus === 'Invoiced').reduce((sum: number, pay: any) => sum + Number(pay.salesMd || 0), 0) || 0,
      remainingMd: 0
    };

    const raids = p.raidItems?.map((r: any) => ({
      type: r.raidType,
      impact: r.impact,
      status: r.status,
      description: r.description,
      nextAction: r.mitigation,
      owner: r.owner?.fullName || 'N/A',
      targetDate: r.targetEndDate ? new Date(r.targetEndDate).toLocaleDateString() : 'N/A'
    })) || [];

    const milestones = p.milestones?.map((m: any) => ({
      name: m.deliverableName,
      startDate: m.startDate ? new Date(m.startDate).toLocaleDateString() : 'N/A',
      endDate: m.endDate ? new Date(m.endDate).toLocaleDateString() : 'N/A',
      status: m.deliveryStatus
    })) || [];

    const proposedActions = p.actionItems?.map((a: any) => ({
      color: a.priority === 'Critical' ? '#b71c1c' : '#e65100',
      html: `<strong>${a.title}</strong>: ${a.description || 'No description'} - PIC: ${a.picId || 'N/A'}`
    })) || [];

    const recipients = resolveWeeklyReportRecipients([
      { role: 'Project Manager', email: p.pm?.email },
      { role: 'Delivery Manager', email: p.dm?.email },
      { role: 'Account Manager', email: p.am?.email },
    ]);

    const weeklyReportToEmail = await getWeeklyReportToEmail(config.weeklyReportToEmail);
    await sendEmail({
      to: weeklyReportToEmail,
      cc: recipients.cc,
      subject: `[Lumina] Weekly Report - ${weekReport} - ${p.id} - ${p.name}`,
      templateName: 'Template_ProjectReport',
      templateData: {
        weekReport,
        project: p,
        metrics,
        payments,
        raids,
        milestones,
        proposedActions,
        appUrl: config.appUrl,
      },
    });

    const existingReport = await prisma.weeklyReport.findFirst({ where: { projectId: id, weekReport }, select: { id: true } });
    const reportId = existingReport?.id ?? weeklyReportId(id, weekReport);
    await prisma.weeklyReport.upsert({
      where: { id: reportId },
      create: {
        id: reportId, projectId: id, pmId: (req as any).user.sub, weekReport,
        sentStatus: 'Sent', sentTime: new Date()
      },
      update: {
        sentStatus: 'Sent', sentTime: new Date()
      }
    });

    const warnings: string[] = [];
    if (recipients.missingCcRoles.length > 0) {
      warnings.push(`Missing CC email for: ${recipients.missingCcRoles.join(', ')}`);
    }
    if (recipients.dedupedCount > 0) {
      warnings.push(`Removed ${recipients.dedupedCount} duplicate CC email(s).`);
    }

    res.json({
      message: 'Weekly report submitted and email sent successfully.',
      recipients: {
        to: weeklyReportToEmail,
        cc: recipients.cc,
        missingCcRoles: recipients.missingCcRoles,
        dedupedCount: recipients.dedupedCount,
      },
      warnings
    });
  } catch (error) {
    logger.error({ err: error }, '[POST /projects/:id/weekly-reports/send]');
    next(error);
  }
});

// ─── GET /api/projects/health — Project Health (Data-driven RAG) ─────────────
// Note: mounted as /api/project-health in index.ts
export const projectHealthHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projects = await prisma.project.findMany({
      where: {
        status: { notIn: ['CLOSED', 'CANCELLED', 'LIQUIDATION'] },
      },
      include: {
        pm: { select: { id: true, fullName: true } },
        pnlReports: { orderBy: { weekReport: 'desc' }, take: 1 },
        raidItems: { where: { status: { in: ['Open', 'In Progress', 'Escalated', 'OPEN', 'IN_PROGRESS'] } } },
        milestones: { where: { deliveryStatus: { notIn: ['Done', 'Completed', 'Delivered'] } } },
        allocations: { select: { planMd: true, spentMd: true } },
        weeklyReports: { orderBy: { weekReport: 'desc' }, take: 1 }
      }
    });

    const now = new Date();
    const nextWeek = new Date();
    nextWeek.setDate(now.getDate() + 7);

    const healthData = projects.map((p: any) => {
      let pnlStatus = 'N/A';
      const latestPnl = p.pnlReports.length > 0 ? p.pnlReports[0] : null;
      if (latestPnl) {
        let margin = 0;
        if (latestPnl.profitMarginPct) margin = Number(latestPnl.profitMarginPct.toString());
        if (margin < 20) pnlStatus = 'Red';
        else if (margin < 30) pnlStatus = 'Yellow';
        else pnlStatus = 'Green';
      }

      let raidStatus = 'Green';
      if (p.raidItems.length > 0) {
        const hasHigh = p.raidItems.some((r: any) => r.impact === 'High' || r.impact === 'Critical');
        raidStatus = hasHigh ? 'Red' : 'Yellow';
      }

      let milestoneStatus = 'Green';
      if (p.milestones.length > 0) {
        for (const m of p.milestones) {
          if (m.endDate) {
            const mDate = new Date(m.endDate);
            if (mDate < now) { milestoneStatus = 'Red'; break; }
            else if (mDate <= nextWeek && milestoneStatus !== 'Red') milestoneStatus = 'Yellow';
          }
        }
      }

      let allocationStatus = 'Green';
      let totalPlan = 0, totalSpent = 0;
      for (const a of p.allocations) {
        totalPlan += a.planMd ? Number(a.planMd) : 0;
        totalSpent += a.spentMd ? Number(a.spentMd) : 0;
      }
      if (totalPlan > 0) {
        const ratio = totalSpent / totalPlan;
        if (ratio > 1.0) allocationStatus = 'Red';
        else if (ratio >= 0.9) allocationStatus = 'Yellow';
      } else if (totalSpent > 0 && totalPlan === 0) {
        allocationStatus = 'Red';
      }

      return {
        id: p.id, projectId: p.id,
        project: { id: p.id, name: p.name, status: p.status },
        pm: p.pm,
        weekReport: p.weeklyReports[0]?.weekReport || '-',
        pnlStatus, raidStatus, allocationStatus, milestoneStatus,
        remarks: 'Auto-calculated'
      };
    });

    res.json(healthData);
  } catch (error) {
    next(error);
  }
};

// ─── GET /api/dashboard/metrics ──────────────────────────────────────────────
export const dashboardMetricsHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pmProjectIds = await getPmProjectIds(req);
    const [employees, projects, claims, raidCount] = await Promise.all([
      prisma.employee.count({
        where: {
          AND: [
            { typeName: { not: null } }, { typeName: { not: '' } },
            { NOT: { typeName: { contains: 'resignation', mode: 'insensitive' } } },
            { NOT: { typeName: { contains: 'freelancer', mode: 'insensitive' } } },
          ]
        }
      }),
      prisma.project.count({
        where: { AND: [{ status: { notIn: ['CLOSED', 'CANCELLED', 'LIQUIDATION'] } }, getPmScope(req)] }
      }),
      prisma.allocClaim.count({
        where: { status: 'Pending', ...(pmProjectIds ? { projectId: { in: pmProjectIds } } : {}) }
      }),
      prisma.raidItem.count({
        where: { status: { in: ['Open', 'In Progress', 'Escalated', 'OPEN', 'IN_PROGRESS'] }, ...getRelationPmScope(req) }
      })
    ]);
    res.json({ totalEmployees: employees, activeProjects: projects, pendingClaims: claims, pendingRaids: raidCount });
  } catch (error) {
    next(error);
  }
};

export default router;

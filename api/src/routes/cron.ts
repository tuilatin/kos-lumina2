import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../db';
import { sendEmail } from '../services/emailService';
import { config } from '../config';
import { logger } from '../logger';
import { validate } from '../middleware/validate';
import { requireCronSecret } from '../middleware/cronSecret';
import { triggerSummarySchema } from '../schemas/cron';

const router = Router();

// Helper to determine Monday of current week for "WXX-YYYY"
function getCurrentWeekString() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `W${weekNo.toString().padStart(2, '0')}-${d.getUTCFullYear()}`;
}

function getCurrentMonthString() {
  const d = new Date();
  return d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
}

function roundMd(val: any): number {
  const num = Number(val) || 0;
  return Math.round(num * 100) / 100;
}

// ─── Shared Logic for Summary Generation ─────────────────────────────────────
async function generateSummaryPayload(entityType: 'Squad' | 'Chapter', entityId: string, weekStr: string) {
  // 1. Fetch Entity Data
  let entityName = '';
  let employees: any[] = [];
  let projectsRaw: any[] = [];

  if (entityType === 'Squad') {
    const squad = await prisma.squad.findUnique({
      where: { id: entityId },
      include: {
        employees: true,
        projects: {
          where: { status: 'DELIVERING' },
          include: {
            pm: true,
            pnlReports: { orderBy: { weekReport: 'desc' }, take: 1 },
            payments: true,
            weeklyReports: { where: { weekReport: weekStr }, take: 1 }
          }
        }
      }
    });
    if (!squad) return null;
    entityName = squad.name;
    employees = squad.employees;
    projectsRaw = squad.projects;
  } else {
    const chapter = await prisma.chapter.findUnique({
      where: { id: entityId },
      include: {
        employees: true
      }
    });
    if (!chapter) return null;
    entityName = chapter.name;
    employees = chapter.employees;

    // Projects for Chapter usually mean projects where Chapter members are allocated?
    // Or projects assigned to Squads that belong to Tribes where Chapter members exist?
    // Let's assume the legacy template meant Projects where PM belongs to this Chapter.
    projectsRaw = await prisma.project.findMany({
      where: { status: 'DELIVERING', pm: { chapterId: entityId } },
      include: {
        pm: true,
        pnlReports: { orderBy: { weekReport: 'desc' }, take: 1 },
        payments: true,
        weeklyReports: { where: { weekReport: weekStr }, take: 1 }
      }
    });
  }

  // 2. Capacity Calculation — based on real Allocation records overlapping current month
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const employeeIds = employees.map((e: typeof employees[number]) => e.id);

  const allocations = employeeIds.length > 0
    ? await prisma.allocation.findMany({
        where: {
          employeeId: { in: employeeIds },
          startDate: { lte: monthEnd },
          OR: [
            { endDate: { gte: monthStart } },
            { endDate: null }, // include open-ended allocations (no end date)
          ],
        },
        include: {
          project: { select: { type: true } },
        },
      })
    : [];

  const WORKING_DAYS_PER_MONTH = 20;
  const OVERLOAD_THRESHOLD = WORKING_DAYS_PER_MONTH * 1.1;
  const UNDERLOAD_THRESHOLD = WORKING_DAYS_PER_MONTH * 0.5;

  const employeeMdMap = new Map<string, { billable: number; nonBillable: number; info: string }>();
  for (const emp of employees) {
    employeeMdMap.set(emp.id, { billable: 0, nonBillable: 0, info: `${emp.fullName} (${emp.jobTitle || 'N/A'})` });
  }
  for (const alloc of allocations) {
    if (!alloc.employeeId || !alloc.planMd) continue;
    const entry = employeeMdMap.get(alloc.employeeId);
    if (!entry) continue;
    const md = Number(alloc.planMd);
    if (alloc.project?.type === 'Billable') {
      entry.billable += md;
    } else {
      entry.nonBillable += md;
    }
  }

  let totalBillableMD = 0;
  let totalNonBillableMD = 0;
  const overloads: string[] = [];
  const underloads: string[] = [];
  const idles: string[] = [];

  for (const [, entry] of employeeMdMap) {
    const totalMd = entry.billable + entry.nonBillable;
    totalBillableMD += entry.billable;
    totalNonBillableMD += entry.nonBillable;
    if (totalMd === 0) {
      idles.push(entry.info);
    } else if (totalMd >= OVERLOAD_THRESHOLD) {
      overloads.push(entry.info);
    } else if (totalMd < UNDERLOAD_THRESHOLD) {
      underloads.push(entry.info);
    }
  }

  const capacity = {
    headCount: employees.length,
    totalMD: employees.length * WORKING_DAYS_PER_MONTH,
    billableMD: Math.round(totalBillableMD * 100) / 100,
    nonBillableMD: Math.round(totalNonBillableMD * 100) / 100,
    idleMD: idles.length * WORKING_DAYS_PER_MONTH,
    overloads,
    underloads,
    idles,
  };

  // 3. Project Transforms
  let requiredReports = projectsRaw.length;
  let submittedReports = 0;
  
  const formattedProjects = projectsRaw.map((p: any) => {
    const pnl = p.pnlReports?.[0];
    const reportSent = p.weeklyReports && p.weeklyReports.length > 0;
    if (reportSent) submittedReports++;

    return {
      id: p.id,
      name: p.name,
      status: p.status,
      pm: p.pm?.fullName || null,
      type: p.type, // Billable or Non-Billable
      reportSent,
      reportTime: reportSent ? new Date(p.weeklyReports[0].sentTime).toLocaleString() : null,
      perf: {
        saleMd: roundMd(p.saleMd || pnl?.totalRevenueMd || 0),
        allocMd: roundMd(p.allocMd || pnl?.totalBudgetMd || 0),
        totalPlan: roundMd(p.totalCostMd || pnl?.totalPlanCostMd || 0),
        kdCost: roundMd(pnl?.kdPlanCostMd || 0),
        nonKdCost: roundMd(p.expenseMd || pnl?.nonKdPlanCostMd || 0),
        actualCost: roundMd(pnl?.spentCostMd || 0),
        remainCost: roundMd(pnl?.remainingPlanCostMd || 0),
        remainBudget: roundMd(Number(p.allocMd || 0) - Number(p.expenseMd || 0) - Number(pnl?.spentCostMd || 0))
      },
      pay: {
        paidMd: roundMd(p.payments?.filter((pay: any) => pay.paymentStatus === 'Paid').reduce((s: number, pay: any) => s + Number(pay.salesMd || 0), 0) || 0),
        invoicedMd: roundMd(p.payments?.filter((pay: any) => pay.paymentStatus === 'Invoiced').reduce((s: number, pay: any) => s + Number(pay.salesMd || 0), 0) || 0),
        remainingMd: 0
      }
    };
  });

  const billableProjects = formattedProjects.filter((p: any) => p.type === 'Billable');
  const nonBillableProjects = formattedProjects.filter((p: any) => p.type !== 'Billable');

  // 4. Actionable Warnings
  const actionableProjects = projectsRaw.filter((p: any) => {
    const reportSent = p.weeklyReports && p.weeklyReports.length > 0;
    return !reportSent || !p.pmId || !p.amId || !p.dmId || !p.startDate || !p.endDate || (!p.allocMd && p.type === 'Billable');
  }).map((p: any) => {
    const msgs = [];
    const reportSent = p.weeklyReports && p.weeklyReports.length > 0;
    
    if (!reportSent) msgs.push(`Submit Weekly Report for ${weekStr}`);
    if (!p.pmId) msgs.push('Missing PM');
    if (!p.startDate) msgs.push('Missing Start Date');
    if (!p.endDate) msgs.push('Missing End Date');
    if (!p.allocMd && p.type === 'Billable') msgs.push('Budget Update Required');

    return {
      id: p.id,
      name: p.name,
      url: `${config.appUrl}/projects/${p.id}`,
      messages: msgs
    };
  });

  return {
    entityName,
    capacity,
    metrics: {
      required: requiredReports,
      submitted: submittedReports,
      pending: requiredReports - submittedReports
    },
    billableProjects,
    nonBillableProjects,
    actionableProjects
  };
}

// ─── API: POST /api/cron/weekly-summary ──────────────────────────────────────
router.post('/weekly-summary', requireCronSecret, validate({ body: triggerSummarySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { targetEmail, targetSquadName } = req.body;
    const weekStr = getCurrentWeekString();
    
    logger.info({ body: req.body }, '[CronRouter] Received weekly-summary request');
    
    const squadWhere = targetSquadName ? { name: { contains: targetSquadName.trim(), mode: 'insensitive' as const } } : {};
    const squads = await prisma.squad.findMany({ where: squadWhere, select: { id: true, name: true } });
    
    let sendCount = 0;
    // Loop through all squads and generate/send
    for (const squad of squads) {
      const payload = await generateSummaryPayload('Squad', squad.id, weekStr);
      if (!payload) continue;

      await sendEmail({
        to: targetEmail || 'squad.leads@example.test',
        subject: `[Lumina] Weekly Summary - ${weekStr} - Squad ${squad.name}`,
        templateName: 'Template_SummaryReport',
        templateData: {
          reportType: 'SUMMARY WEEKLY REPORT',
          period: `Week: ${weekStr}`,
          entityType: 'Squad',
          appUrl: config.appUrl,
          ...payload
        }
      });
      sendCount++;
    }

    res.json({ message: `Weekly Summary generated for ${sendCount} squads.` });
  } catch (error) {
    logger.error({ err: error }, '[CRON /weekly-summary]');
    next(error);
  }
});

// ─── API: POST /api/cron/monthly-summary ─────────────────────────────────────
router.post('/monthly-summary', requireCronSecret, validate({ body: triggerSummarySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { targetEmail, targetSquadName, targetChapterName } = req.body;
    const weekStr = getCurrentWeekString();
    const monthStr = getCurrentMonthString();
    
    logger.info({ body: req.body }, '[CronRouter] Received monthly-summary request');

    // 1. Squads
    const squadWhere = targetSquadName ? { name: { contains: targetSquadName.trim(), mode: 'insensitive' as const } } : {};
    const squads = await prisma.squad.findMany({ where: squadWhere, select: { id: true, name: true } });
    let sendCount = 0;
    
    for (const squad of squads) {
      const payload = await generateSummaryPayload('Squad', squad.id, weekStr);
      if (!payload) continue;

      await sendEmail({
        to: targetEmail || 'squad.leads@example.test',
        subject: `[Lumina] Monthly Report - ${monthStr} - Squad ${squad.name}`,
        templateName: 'Template_SummaryReport',
        templateData: {
          reportType: 'SQUAD MONTHLY REPORT',
          period: `Month: ${monthStr} (Check: ${weekStr})`,
          entityType: 'Squad',
          appUrl: config.appUrl,
          ...payload
        }
      });
      sendCount++;
    }

    // 2. Chapters
    const chapterWhere = targetChapterName ? { name: { contains: targetChapterName.trim(), mode: 'insensitive' as const } } : {};
    const chapters = await prisma.chapter.findMany({ where: chapterWhere, select: { id: true, name: true } });
    let chapterSendCount = 0;

    for (const chapter of chapters) {
      const payload = await generateSummaryPayload('Chapter', chapter.id, weekStr);
      if (!payload) continue;

      await sendEmail({
        to: targetEmail || 'chapter.leads@example.test',
        subject: `[Lumina] Monthly Report - ${monthStr} - Chapter ${chapter.name}`,
        templateName: 'Template_SummaryReport',
        templateData: {
          reportType: 'CHAPTER MONTHLY REPORT',
          period: `Month: ${monthStr} (Check: ${weekStr})`,
          entityType: 'Chapter',
          appUrl: config.appUrl,
          ...payload
        }
      });
      chapterSendCount++;
    }

    res.json({ message: `Monthly Summary generated for ${sendCount} squads and ${chapterSendCount} chapters.` });
  } catch (error) {
    logger.error({ err: error }, '[CRON /monthly-summary]');
    next(error);
  }
});

export default router;

import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../db';
import { submitBudget, decideBudget } from '../services/budgetWorkflow';
import { requireAuth, requireRole, getRelationPmScope } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { approveOrRejectBudgetSchema, submitBudgetSchema } from '../schemas/finance';
import { paginated, paginationParams, paginationQuerySchema } from '../schemas/pagination';
import { ForbiddenError } from '../errors';
import { roleAliases } from '../services/roles';

const router = Router();
router.use(requireAuth);

// UI visibility is not authorization: read the current permission matrix on
// every request so revocations also affect existing sessions.
function requireFinanceRead(resource: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as any).user;
      const permissions = await prisma.webPermission.findMany({ where: {
        role: { in: roleAliases(user.role) }, resource: { in: [resource, '*'] }, action: { in: ['read', 'write'] },
      } });
      if (!permissions.length) throw new ForbiddenError('Read permission required');
      // Historical null scopes mean all; PM ownership remains an upper bound.
      res.locals.financeOwn = !permissions.some(permission => permission.scope == null || permission.scope === 'all');
      next();
    } catch (error) { next(error); }
  };
}

function financeScope(req: Request, res: Response) {
  return res.locals.financeOwn ? { project: { pmId: (req as any).user.sub } } : getRelationPmScope(req);
}

const normalizePercentValue = (value: unknown) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return value;
  if (num === 0) return 0;
  return Math.abs(num) <= 1 ? num * 100 : num;
};

// ─── GET /api/contracts ──────────────────────────────────────────────────────
router.get('/contracts', requireFinanceRead('contracts'), validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const where = financeScope(req, res);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);
    const include = {
      client: { select: { id: true, name: true } },
      project: { select: { id: true, name: true, status: true } },
      payments: true
    };
    if (!page) {
      return res.json(await prisma.contract.findMany({ where, include, orderBy: { id: 'asc' } }));
    }
    const [data, total] = await Promise.all([
      prisma.contract.findMany({ where, include, orderBy: { id: 'asc' }, skip: page.skip, take: page.take }),
      prisma.contract.count({ where }),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/payments ───────────────────────────────────────────────────────
router.get('/payments', requireFinanceRead('payments'), validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const where = financeScope(req, res);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);
    const include = {
      project: { select: { id: true, name: true } },
      contract: { select: { id: true } }
    };
    if (!page) {
      return res.json(await prisma.payment.findMany({ where, include, orderBy: { invoiceDate: 'desc' } }));
    }
    const [data, total] = await Promise.all([
      prisma.payment.findMany({ where, include, orderBy: { invoiceDate: 'desc' }, skip: page.skip, take: page.take }),
      prisma.payment.count({ where }),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/budgets ────────────────────────────────────────────────────────
router.get('/budgets', requireFinanceRead('budgets'), validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const where = financeScope(req, res);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);
    const include = {
      project: { select: { id: true, name: true } },
      requestBy: { select: { id: true, fullName: true } },
      approvedBy: { select: { id: true, fullName: true } }
    };
    if (!page) {
      return res.json(await prisma.budget.findMany({ where, include, orderBy: { createdDate: 'desc' } }));
    }
    const [data, total] = await Promise.all([
      prisma.budget.findMany({ where, include, orderBy: { createdDate: 'desc' }, skip: page.skip, take: page.take }),
      prisma.budget.count({ where }),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/expenses ───────────────────────────────────────────────────────
router.get('/expenses', requireFinanceRead('expenses'), validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const where = financeScope(req, res);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);
    const include = {
      project: { select: { id: true, name: true } },
      squad: { select: { id: true, name: true } }
    };
    if (!page) {
      return res.json(await prisma.expense.findMany({ where, include, orderBy: { paymentDate: 'desc' } }));
    }
    const [data, total] = await Promise.all([
      prisma.expense.findMany({ where, include, orderBy: { paymentDate: 'desc' }, skip: page.skip, take: page.take }),
      prisma.expense.count({ where }),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/pnl — PnL Reports ─────────────────────────────────────────────
router.get('/pnl', requireFinanceRead('pnl'), validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const where = financeScope(req, res);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);
    const include = {
      project: { select: { id: true, name: true, status: true } },
      squad: { select: { id: true, name: true } }
    };
    const normalize = <T extends { profitMarginPct: unknown; pctCompleted: unknown }>(reports: T[]) =>
      reports.map((report) => ({
        ...report,
        profitMarginPct: normalizePercentValue(report.profitMarginPct),
        pctCompleted: normalizePercentValue(report.pctCompleted),
      }));
    if (!page) {
      return res.json(normalize(await prisma.pnlReport.findMany({ where, include, orderBy: { submitDate: 'desc' } })));
    }
    const [data, total] = await Promise.all([
      prisma.pnlReport.findMany({ where, include, orderBy: { submitDate: 'desc' }, skip: page.skip, take: page.take }),
      prisma.pnlReport.count({ where }),
    ]);
    res.json(paginated(normalize(data), total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/weekly-reports ─────────────────────────────────────────────────
router.get('/weekly-reports', requireFinanceRead('weekly-reports'), validate({ query: paginationQuerySchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const where = financeScope(req, res);
    const query = (req.validated?.query ?? {}) as import('../schemas/pagination').PaginationQuery;
    const page = paginationParams(query);
    const include = {
      project: { select: { id: true, name: true } },
      pm: { select: { id: true, fullName: true } }
    };
    if (!page) {
      return res.json(await prisma.weeklyReport.findMany({ where, include, orderBy: { weekReport: 'desc' } }));
    }
    const [data, total] = await Promise.all([
      prisma.weeklyReport.findMany({ where, include, orderBy: { weekReport: 'desc' }, skip: page.skip, take: page.take }),
      prisma.weeklyReport.count({ where }),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// Budget mutations: business state and outbox commit together.
router.post('/budgets/submit', requireRole('Admin', 'PMO', 'PM'), validate({ body: submitBudgetSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.status(201).json(await submitBudget((req as any).user, req.body));
  } catch (error) { next(error); }
});

router.post('/budgets/:id/approve', requireRole('Admin', 'PMO'), validate({ body: approveOrRejectBudgetSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await decideBudget((req as any).user, { budgetId: String(req.params.id), decision: 'approved', note: req.body.note }));
  } catch (error) { next(error); }
});

router.post('/budgets/:id/reject', requireRole('Admin', 'PMO'), validate({ body: approveOrRejectBudgetSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await decideBudget((req as any).user, { budgetId: String(req.params.id), decision: 'rejected', note: req.body.note }));
  } catch (error) { next(error); }
});

export default router;

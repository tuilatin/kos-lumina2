import { assertLocalEnvironment } from './demo/policy';
import demoAuth from './routes/demoAuth';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { config } from './config';
import { logger } from './logger';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiLimiter, authLimiter, cronLimiter } from './middleware/rateLimit';
import { validate } from './middleware/validate';
import { paginated, paginationParams, paginationQuerySchema, type PaginationQuery } from './schemas/pagination';
import { openApiDocument } from './openapi';

const prisma = require('./db').default;
const { requireAuth, attachSessionIfPresent } = require('./middleware/auth');

// Route modules
const authRoutes = require('./routes/auth').default;
const projectsModule = require('./routes/projects');
const allocationsModule = require('./routes/allocations');
const raidRoutes = require('./routes/raid').default;
const actionRoutes = require('./routes/actions').default;
const milestoneRoutes = require('./routes/milestones').default;
const financeRoutes = require('./routes/finance').default;
const rbacRoutes = require('./routes/rbac').default;
const settingsRoutes = require('./routes/settings').default;
const notificationRoutes = require('./routes/notifications').default;
const pushRoutes = require('./routes/push').default;
const logworkRoutes = require('./routes/logwork').default;
const skillDashboardRoutes = require('./routes/skillDashboard').default;

const projectRoutes = projectsModule.default;
const { projectHealthHandler, dashboardMetricsHandler } = projectsModule;
const allocationRoutes = allocationsModule.default;
const { availabilityHandler, myAllocationsHandler } = allocationsModule;

assertLocalEnvironment({ ...process.env, CRON_ENABLED: String(config.cronEnabled), RUN_SYNC_ON_START: String(config.runSyncOnStart) });
const app = express();
const PORT = config.port;
const corsOrigins = config.corsOrigins;

// Behind nginx in production — trust X-Forwarded-* headers so rate-limit + req.ip
// reflect the real client IP, not the proxy. Loopback only (`1`) for safety.
if (config.nodeEnv === 'production') {
  app.set('trust proxy', 1);
}

// Global middleware
app.use(pinoHttp({ logger }));
app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Health check (not rate-limited)
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'k-os-lumina-api', version: '1.5.0' });
});

// OpenAPI spec + Swagger UI (not rate-limited; mounted before /api limiter)
app.get('/api/openapi.json', (_req, res) => res.json(openApiDocument));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument as any, { customSiteTitle: 'Lumina API Docs' }));

// Global API rate limit (applied to all /api/* after health)
app.use('/api', apiLimiter);

// Mount routes (auth gets stricter limits, cron gets very strict)
// Local exposes demo identities only; imported integration routes stay inaccessible.
app.use(['/api/auth/google', '/api/sync', '/api/cron'], (_req, res) => {
  res.status(403).json({ error: { code: 'LOCAL_ONLY', message: 'External integrations are disabled in local.' } });
});
app.use('/api/auth', authLimiter, demoAuth, authRoutes);
app.use('/api/cron', cronLimiter);
app.use('/api/projects', projectRoutes);
app.use('/api/allocations', allocationRoutes);
app.use('/api/raid', raidRoutes);
app.use('/api/actions', actionRoutes);
app.use('/api/milestones', milestoneRoutes);
app.use('/api/rbac', rbacRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/logwork', logworkRoutes);
app.use('/api/skill-dashboard', skillDashboardRoutes);

// Standalone endpoints (auth-protected)
app.get('/api/availability', requireAuth, availabilityHandler);
app.get('/api/my-allocations', attachSessionIfPresent, validate({ query: paginationQuerySchema }), myAllocationsHandler);
app.get('/api/project-health', requireAuth, projectHealthHandler);
app.get('/api/dashboard/metrics', requireAuth, dashboardMetricsHandler);

// Finance sub-routes (mounted at /api/ for backward compat)
app.use('/api', financeRoutes);

// Employees (auth-protected, optional pagination)
app.get('/api/employees', requireAuth, validate({ query: paginationQuerySchema }), async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const query = (req.validated?.query ?? {}) as PaginationQuery;
    const page = paginationParams(query);

    if (!page) {
      const employees = await prisma.employee.findMany({
        include: { squad: true, chapter: true },
        orderBy: { fullName: 'asc' },
      });
      return res.json(employees);
    }

    const [data, total] = await Promise.all([
      prisma.employee.findMany({
        include: { squad: true, chapter: true },
        orderBy: { fullName: 'asc' },
        skip: page.skip,
        take: page.take,
      }),
      prisma.employee.count(),
    ]);
    res.json(paginated(data, total, page.page, page.pageSize));
  } catch (error) {
    next(error);
  }
});

// Clients & Squads (auth-protected, used by edit forms)
app.get('/api/clients', requireAuth, async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const clients = await prisma.client.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' }
    });
    res.json(clients);
  } catch (error) {
    next(error);
  }
});

app.get('/api/squads', requireAuth, async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const squads = await prisma.squad.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' }
    });
    res.json(squads);
  } catch (error) {
    next(error);
  }
});

// CRM Pipeline (auth-protected)
app.get('/api/crm/opportunities', requireAuth, async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const data = await prisma.dimOpportunity.findMany({
      orderBy: [{ stage: 'asc' }, { value: 'desc' }]
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
});

// 404 catch-all (after all routes)
app.use(notFoundHandler);

// Centralized error handler — MUST be last middleware
app.use(errorHandler);

// Start server
app.listen(PORT, process.env.API_BIND_HOST === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1', async () => {
  logger.info({ port: PORT, version: '1.5.0' }, 'Lumina API running');
  logger.info('Routes: auth, projects, allocations, raid, actions, milestones, finance, rbac, sync');
  logger.info('All endpoints require authentication (except /api/health)');

  const { initCronJobs } = await import('./cron/index.js');
  initCronJobs();

  const { startNotificationDeliveryWorker } = await import('./services/notificationDelivery.js');
  startNotificationDeliveryWorker();

  if (config.runSyncOnStart) {
    const { syncService } = await import('./services/GoogleSheetsSync.js');
    syncService.runFullSync();
  }
});

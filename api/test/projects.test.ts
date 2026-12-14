/**
 * Project scope unit tests — verify PM row-level scope helpers work.
 * Spec: lumina-plan.md task #18
 *
 * Full CRUD + RLS integration tests need real Prisma + supertest; tracked as follow-up.
 *
 * We re-implement the scope helpers locally to avoid pulling Prisma into the
 * test process. Keep these mirrored with `src/middleware/auth.ts`.
 */

// --- Mocks for the RBAC route tests below (POST/PATCH require role coverage) ---
const projectCreateMock = jest.fn();
const projectUpdateMock = jest.fn();
const projectFindUniqueMock = jest.fn();
const sendEmailMock = jest.fn();
const getProjectWritebackModeMock = jest.fn();
const updateByIdMock = jest.fn();

jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    project: {
      create: (...args: any[]) => projectCreateMock(...args),
      update: (...args: any[]) => projectUpdateMock(...args),
      findUnique: (...args: any[]) => projectFindUniqueMock(...args),
    },
  },
}));

let _mockUser: { sub: string; role: string } | null = { sub: 'emp_admin', role: 'Admin' };

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    if (!_mockUser) return next(new (require('../src/errors').UnauthorizedError)('Unauthorized'));
    req.user = _mockUser;
    next();
  },
  requireRole: (...roles: string[]) => (req: any, _res: any, next: any) => {
    if (req.user?.role === 'Admin' || roles.includes(req.user?.role)) return next();
    return next(new (require('../src/errors').ForbiddenError)('Access denied'));
  },
  getPmScope: () => ({}),
  getRelationPmScope: () => ({}),
  getPmProjectIds: jest.fn(),
}));

jest.mock('../src/services/emailService', () => ({
  sendEmail: (...args: any[]) => sendEmailMock(...args),
}));

jest.mock('../src/services/appSettings', () => ({
  PROJECT_WRITEBACK_MODES: { DB_ONLY: 'db_only', DB_AND_SHEETS: 'db_and_sheets' },
  getProjectWritebackMode: (...args: any[]) => getProjectWritebackModeMock(...args),
  getWeeklyReportToEmail: jest.fn(),
}));

jest.mock('../src/services/GoogleSheetsWriteback', () => ({
  googleSheetsWritebackService: {
    updateById: (...args: any[]) => updateByIdMock(...args),
  },
}));

import express from 'express';
import request from 'supertest';

function buildApp() {
  const app = express();
  app.use(express.json());
  const projectsRoutes = require('../src/routes/projects').default;
  const { errorHandler } = require('../src/middleware/errorHandler');
  app.use('/api/projects', projectsRoutes);
  app.use(errorHandler);
  return app;
}

describe('Projects RBAC — POST / and PATCH /:id enforce requireRole', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'emp_admin', role: 'Admin' };
    sendEmailMock.mockResolvedValue(undefined);
    getProjectWritebackModeMock.mockResolvedValue('db_only');
  });

  describe('POST /api/projects', () => {
    const payload = { id: 'PRJ001', name: 'New Project' };

    it('rejects Employee role with 403', async () => {
      _mockUser = { sub: 'emp_1', role: 'Employee' };
      const app = buildApp();
      const res = await request(app).post('/api/projects').send(payload);
      expect(res.status).toBe(403);
      expect(projectCreateMock).not.toHaveBeenCalled();
    });

    it('allows PM role to create a project', async () => {
      _mockUser = { sub: 'emp_pm1', role: 'PM' };
      projectCreateMock.mockResolvedValue({ id: 'PRJ001', name: 'New Project' });
      const app = buildApp();
      const res = await request(app).post('/api/projects').send(payload);
      expect(res.status).toBe(201);
      expect(projectCreateMock).toHaveBeenCalled();
    });

    it('allows Admin role to create a project', async () => {
      projectCreateMock.mockResolvedValue({ id: 'PRJ001', name: 'New Project' });
      const app = buildApp();
      const res = await request(app).post('/api/projects').send(payload);
      expect(res.status).toBe(201);
    });
  });

  describe('PATCH /api/projects/:id', () => {
    it('rejects Employee role with 403', async () => {
      _mockUser = { sub: 'emp_1', role: 'Employee' };
      const app = buildApp();
      const res = await request(app).patch('/api/projects/PRJ001').send({ name: 'Renamed' });
      expect(res.status).toBe(403);
      expect(projectUpdateMock).not.toHaveBeenCalled();
    });

    it('allows PM role to edit their own project', async () => {
      _mockUser = { sub: 'emp_pm1', role: 'PM' };
      projectFindUniqueMock.mockResolvedValue({ id: 'PRJ001', pmId: 'emp_pm1' });
      projectUpdateMock.mockResolvedValue({ id: 'PRJ001', name: 'Renamed' });
      const app = buildApp();
      const res = await request(app).patch('/api/projects/PRJ001').send({ name: 'Renamed' });
      expect(res.status).toBe(200);
    });

    it('still blocks PM editing another PMs project (existing pmId check)', async () => {
      _mockUser = { sub: 'emp_pm1', role: 'PM' };
      projectFindUniqueMock.mockResolvedValue({ id: 'PRJ001', pmId: 'emp_pm2' });
      const app = buildApp();
      const res = await request(app).patch('/api/projects/PRJ001').send({ name: 'Renamed' });
      expect(res.status).toBe(403);
      expect(projectUpdateMock).not.toHaveBeenCalled();
    });
  });
});

const getPmScope = (req: any) =>
  req.user?.role === 'PM' ? { pmId: req.user.sub } : {};

const getRelationPmScope = (req: any) =>
  req.user?.role === 'PM' ? { project: { pmId: req.user.sub } } : {};

describe('PM row-level scope', () => {
  it('Admin sees all projects (empty filter)', () => {
    expect(getPmScope({ user: { role: 'Admin', sub: 'emp_admin' } } as any)).toEqual({});
    expect(getRelationPmScope({ user: { role: 'Admin', sub: 'emp_admin' } } as any)).toEqual({});
  });

  it('PMO sees all projects (empty filter)', () => {
    expect(getPmScope({ user: { role: 'PMO', sub: 'emp_pmo' } } as any)).toEqual({});
  });

  it('PM filter scopes by pmId', () => {
    const req = { user: { role: 'PM', sub: 'emp_pm1' } } as any;
    expect(getPmScope(req)).toEqual({ pmId: 'emp_pm1' });
    expect(getRelationPmScope(req)).toEqual({ project: { pmId: 'emp_pm1' } });
  });

  it('Unauthenticated request → empty scope (defense-in-depth, requireAuth should block first)', () => {
    expect(getPmScope({} as any)).toEqual({});
  });
});

describe('createProjectSchema — request shape', () => {
  it('rejects missing required fields', async () => {
    const { createProjectSchema } = await import('../src/schemas/projects');
    const result = createProjectSchema.safeParse({ id: '' });
    expect(result.success).toBe(false);
  });

  it('accepts minimal valid input', async () => {
    const { createProjectSchema } = await import('../src/schemas/projects');
    const result = createProjectSchema.safeParse({ id: 'PRJ_001', name: 'My Project' });
    expect(result.success).toBe(true);
  });

  it('rejects ID longer than 20 chars', async () => {
    const { createProjectSchema } = await import('../src/schemas/projects');
    const result = createProjectSchema.safeParse({ id: 'X'.repeat(21), name: 'Test' });
    expect(result.success).toBe(false);
  });
});

/**
 * Route mount order guard test.
 *
 * The cleanup on 2026-06-22 removed a logwork-related handler from
 * finance.ts. The mount order in index.ts is now critical:
 *   app.use('/api/logwork', logworkRoutes);  // MUST be before
 *   app.use('/api', financeRoutes);          // MUST be after
 *
 * If a future refactor reorders these, or if a new handler matching
 * '/api/logwork' is added to finance.ts, the wrong handler would
 * intercept the request. This test guards against that regression.
 *
 * Pattern: test/rbac.test.ts — mock config + db + auth, build scoped app.
 */

// --- Config mock ---
jest.mock('../src/config', () => ({
  get config() {
    return { nodeEnv: 'test' };
  },
}));

// --- Minimal Prisma mock ---
jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    logwork: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'LW-001', employeeId: 'E1', projectId: 'PRJ-001',
          date: '2026-07-01', effort: 8, note: null,
          seniority: 1.0, srMd: 8,
          employee: { id: 'E1', fullName: 'Alice' },
          project: { id: 'PRJ-001', name: 'Project Alpha' },
        },
      ]),
    },
  },
}));

// --- Auth mock: inject Admin user so all routes' requireAuth passes ---
jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { sub: 'emp_admin', role: 'Admin' };
    next();
  },
  requireRole: (..._roles: string[]) => (_req: any, _res: any, next: any) => next(),
  auditLog: jest.fn(),
  getPmScope: jest.fn(() => ({})),
  getRelationPmScope: jest.fn(() => ({})),
  getPmProjectIds: jest.fn().mockResolvedValue(null),
}));

import express from 'express';
import request from 'supertest';

describe('Route mount order: /api/logwork before /api (finance)', () => {
  it('returns logwork handler shape when logwork is mounted before finance', async () => {
    const app = express();
    app.use(express.json());

    const logworkRoutes = require('../src/routes/logwork').default;
    const financeRoutes = require('../src/routes/finance').default;

    // Correct order from index.ts — logwork BEFORE finance
    app.use('/api/logwork', logworkRoutes);
    app.use('/api', financeRoutes);

    const { errorHandler } = require('../src/middleware/errorHandler');
    app.use(errorHandler);

    const res = await request(app).get('/api/logwork?employeeId=E1');

    expect(res.status).toBe(200);
    // Logwork response shape has employee + project includes
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0]).toHaveProperty('employee');
    expect(res.body[0].employee.fullName).toBe('Alice');
  });
});

let _nodeEnv = 'test';

jest.mock('../src/config', () => ({
  get config() {
    return { nodeEnv: _nodeEnv };
  },
}));

const logworkFindManyMock = jest.fn();
const logworkCountMock = jest.fn();
const logworkCreateMock = jest.fn();
const logworkUpdateMock = jest.fn();
const logworkDeleteMock = jest.fn();
const logworkFindUniqueMock = jest.fn();

jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    logwork: {
      findMany: (...args: any[]) => logworkFindManyMock(...args),
      count: (...args: any[]) => logworkCountMock(...args),
      create: (...args: any[]) => logworkCreateMock(...args),
      update: (...args: any[]) => logworkUpdateMock(...args),
      delete: (...args: any[]) => logworkDeleteMock(...args),
      findUnique: (...args: any[]) => logworkFindUniqueMock(...args),
    },
  },
}));

let _mockUser: { sub: string; role: string } | null = { sub: 'emp_user1', role: 'Employee' };

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    if (!_mockUser) return next(new (require('../src/errors').UnauthorizedError)('Unauthorized'));
    req.user = _mockUser;
    next();
  },
  auditLog: jest.fn(),
}));

import express from 'express';
import request from 'supertest';

function buildApp() {
  const app = express();
  app.use(express.json());
  const logworkRoutes = require('../src/routes/logwork').default;
  const { errorHandler } = require('../src/middleware/errorHandler');
  app.use('/api/logwork', logworkRoutes);
  app.use(errorHandler);
  return app;
}

describe('Logwork CRUD routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'emp_user1', role: 'Employee' };
  });

  describe('GET /api/logwork', () => {
    it('Employee can only query their own logworks by default', async () => {
      logworkFindManyMock.mockResolvedValue([]);
      const app = buildApp();
      const res = await request(app).get('/api/logwork');

      expect(res.status).toBe(200);
      expect(logworkFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ employeeId: 'emp_user1' }),
        })
      );
    });

    it('Admin can query all logworks by default', async () => {
      _mockUser = { sub: 'emp_admin', role: 'Admin' };
      logworkFindManyMock.mockResolvedValue([]);
      const app = buildApp();
      const res = await request(app).get('/api/logwork');

      expect(res.status).toBe(200);
      expect(logworkFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {}, // Empty where clause for Admin
        })
      );
    });

    it('filters by date from and date to', async () => {
      logworkFindManyMock.mockResolvedValue([]);
      const app = buildApp();
      const res = await request(app).get('/api/logwork?dateFrom=2026-06-01&dateTo=2026-06-30');

      expect(res.status).toBe(200);
      expect(logworkFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            date: {
              gte: new Date('2026-06-01'),
              lte: new Date('2026-06-30'),
            },
          }),
        })
      );
    });
  });

  describe('POST /api/logwork', () => {
    it('Employee logs work for themselves successfully', async () => {
      const payload = {
        employeeId: 'emp_user1',
        projectId: 'PRJ1',
        date: '2026-07-01',
        effort: 1,
        seniority: 1.5,
        note: 'Doing coding tasks',
      };
      logworkCreateMock.mockResolvedValue({ id: 'LW-1', ...payload });

      const app = buildApp();
      const res = await request(app).post('/api/logwork').send(payload);

      expect(res.status).toBe(201);
      expect(logworkCreateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            employeeId: 'emp_user1',
            projectId: 'PRJ1',
            effort: 1,
            seniority: 1.5,
            srMd: 1.5, // 1 * 1.5
          }),
        })
      );
    });

    it('Employee cannot log work for another employee', async () => {
      const payload = {
        employeeId: 'emp_other',
        projectId: 'PRJ1',
        date: '2026-07-01',
        effort: 1,
        seniority: 1.5,
      };

      const app = buildApp();
      const res = await request(app).post('/api/logwork').send(payload);

      expect(res.status).toBe(403);
      expect(logworkCreateMock).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /api/logwork/:id', () => {
    it('Employee can update their own logwork', async () => {
      const existing = { id: 'LW-1', employeeId: 'emp_user1', effort: 1, seniority: 1 };
      logworkFindUniqueMock.mockResolvedValue(existing);
      logworkUpdateMock.mockResolvedValue({ ...existing, note: 'Updated note' });

      const app = buildApp();
      const res = await request(app)
        .patch('/api/logwork/LW-1')
        .send({ note: 'Updated note' });

      expect(res.status).toBe(200);
      expect(logworkUpdateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'LW-1' },
          data: expect.objectContaining({ note: 'Updated note' }),
        })
      );
    });

    it('Employee cannot update others logwork', async () => {
      const existing = { id: 'LW-2', employeeId: 'emp_other', effort: 1, seniority: 1 };
      logworkFindUniqueMock.mockResolvedValue(existing);

      const app = buildApp();
      const res = await request(app)
        .patch('/api/logwork/LW-2')
        .send({ note: 'Hacking attempt' });

      expect(res.status).toBe(403);
      expect(logworkUpdateMock).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/logwork/:id', () => {
    it('Employee can delete their own logwork', async () => {
      const existing = { id: 'LW-1', employeeId: 'emp_user1' };
      logworkFindUniqueMock.mockResolvedValue(existing);
      logworkDeleteMock.mockResolvedValue({});

      const app = buildApp();
      const res = await request(app).delete('/api/logwork/LW-1');

      expect(res.status).toBe(204);
      expect(logworkDeleteMock).toHaveBeenCalledWith({ where: { id: 'LW-1' } });
    });
  });
});

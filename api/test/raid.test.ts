let _nodeEnv = 'test';

jest.mock('../src/config', () => ({
  get config() {
    return { nodeEnv: _nodeEnv };
  },
}));

const raidItemFindManyMock = jest.fn();
const raidItemCreateMock = jest.fn();
const raidItemUpdateMock = jest.fn();
const raidItemDeleteMock = jest.fn();
const raidItemFindUniqueMock = jest.fn();

jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    raidItem: {
      findMany: (...args: any[]) => raidItemFindManyMock(...args),
      create: (...args: any[]) => raidItemCreateMock(...args),
      update: (...args: any[]) => raidItemUpdateMock(...args),
      delete: (...args: any[]) => raidItemDeleteMock(...args),
      findUnique: (...args: any[]) => raidItemFindUniqueMock(...args),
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
    if (roles.includes(req.user?.role) || req.user?.role === 'Admin') return next();
    return next(new (require('../src/errors').ForbiddenError)('Access denied'));
  },
  getRelationPmScope: (req: any) => {
    if (req.user?.role === 'PM') return { project: { pmId: req.user.sub } };
    return {};
  },
  auditLog: jest.fn(),
}));

import express from 'express';
import request from 'supertest';

function buildApp() {
  const app = express();
  app.use(express.json());
  const raidRoutes = require('../src/routes/raid').default;
  const { errorHandler } = require('../src/middleware/errorHandler');
  app.use('/api/raid', raidRoutes);
  app.use(errorHandler);
  return app;
}

describe('RaidItem CRUD routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'emp_admin', role: 'Admin' };
  });

  describe('GET /api/raid', () => {
    it('queries RAID items with CSV filters', async () => {
      raidItemFindManyMock.mockResolvedValue([]);
      const app = buildApp();
      const res = await request(app).get('/api/raid?status=OPEN,IN_PROGRESS&impact=High,Critical');

      expect(res.status).toBe(200);
      expect(raidItemFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: ['OPEN', 'IN_PROGRESS'] },
            impact: { in: ['High', 'Critical'] },
          }),
        })
      );
    });
  });

  describe('POST /api/raid', () => {
    it('creates RAID item successfully', async () => {
      const payload = {
        projectId: 'PRJ1',
        raidType: 'Risk',
        description: 'Critical Server Outage Risk',
        impact: 'Critical',
      };
      raidItemCreateMock.mockResolvedValue({ id: 'RAID-1', ...payload });

      const app = buildApp();
      const res = await request(app).post('/api/raid').send(payload);

      expect(res.status).toBe(201);
      expect(raidItemCreateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            projectId: 'PRJ1',
            raidType: 'Risk',
            description: 'Critical Server Outage Risk',
            impact: 'Critical',
          }),
        })
      );
    });
  });

  describe('DELETE /api/raid/:id', () => {
    it('allows Admin to delete RAID item', async () => {
      const existing = { id: 'RAID-1', project: { pmId: 'emp_pm2' } };
      raidItemFindUniqueMock.mockResolvedValue(existing);

      const app = buildApp();
      const res = await request(app).delete('/api/raid/RAID-1');

      expect(res.status).toBe(204);
      expect(raidItemDeleteMock).toHaveBeenCalledWith({ where: { id: 'RAID-1' } });
    });
  });

  describe('PATCH /api/raid/:id', () => {
    it('allows PM to update RAID item in their own project', async () => {
      _mockUser = { sub: 'emp_pm1', role: 'PM' };
      const existing = { id: 'RAID-1', project: { pmId: 'emp_pm1' } };
      raidItemFindUniqueMock.mockResolvedValue(existing);
      raidItemUpdateMock.mockResolvedValue({ id: 'RAID-1', status: 'IN_PROGRESS' });

      const app = buildApp();
      const res = await request(app)
        .patch('/api/raid/RAID-1')
        .send({ status: 'IN_PROGRESS' });

      expect(res.status).toBe(200);
      expect(raidItemUpdateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'RAID-1' },
          data: expect.objectContaining({ status: 'IN_PROGRESS' }),
        })
      );
    });

    it('forbids PM from updating RAID item outside their project', async () => {
      _mockUser = { sub: 'emp_pm1', role: 'PM' };
      const existing = { id: 'RAID-2', project: { pmId: 'emp_pm2' } };
      raidItemFindUniqueMock.mockResolvedValue(existing);

      const app = buildApp();
      const res = await request(app)
        .patch('/api/raid/RAID-2')
        .send({ status: 'CLOSED' });

      expect(res.status).toBe(403);
      expect(raidItemUpdateMock).not.toHaveBeenCalled();
    });
  });
});

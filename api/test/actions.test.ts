let _nodeEnv = 'test';

jest.mock('../src/config', () => ({
  get config() {
    return { nodeEnv: _nodeEnv };
  },
}));

const actionItemFindManyMock = jest.fn();
const actionItemCreateMock = jest.fn();
const actionItemUpdateMock = jest.fn();
const actionItemDeleteMock = jest.fn();
const actionItemFindUniqueMock = jest.fn();

jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    actionItem: {
      findMany: (...args: any[]) => actionItemFindManyMock(...args),
      create: (...args: any[]) => actionItemCreateMock(...args),
      update: (...args: any[]) => actionItemUpdateMock(...args),
      delete: (...args: any[]) => actionItemDeleteMock(...args),
      findUnique: (...args: any[]) => actionItemFindUniqueMock(...args),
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
  const actionsRoutes = require('../src/routes/actions').default;
  const { errorHandler } = require('../src/middleware/errorHandler');
  app.use('/api/actions', actionsRoutes);
  app.use(errorHandler);
  return app;
}

describe('ActionItem CRUD routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'emp_admin', role: 'Admin' };
  });

  describe('GET /api/actions', () => {
    it('Admin queries all actions', async () => {
      actionItemFindManyMock.mockResolvedValue([]);
      const app = buildApp();
      const res = await request(app).get('/api/actions');

      expect(res.status).toBe(200);
      expect(actionItemFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
        })
      );
    });

    it('PM queries scoped actions', async () => {
      _mockUser = { sub: 'emp_pm1', role: 'PM' };
      actionItemFindManyMock.mockResolvedValue([]);
      const app = buildApp();
      const res = await request(app).get('/api/actions');

      expect(res.status).toBe(200);
      expect(actionItemFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { project: { pmId: 'emp_pm1' } },
        })
      );
    });
  });

  describe('POST /api/actions', () => {
    it('creates action item successfully', async () => {
      const payload = {
        projectId: 'PRJ1',
        title: 'Action Item 1',
        priority: 'High',
      };
      actionItemCreateMock.mockResolvedValue({ id: 'ACT-1', ...payload });

      const app = buildApp();
      const res = await request(app).post('/api/actions').send(payload);

      expect(res.status).toBe(201);
      expect(actionItemCreateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            projectId: 'PRJ1',
            title: 'Action Item 1',
            priority: 'High',
          }),
        })
      );
    });
  });

  describe('PATCH /api/actions/:id', () => {
    it('Admin updates action item successfully', async () => {
      const existing = { id: 'ACT-1', projectId: 'PRJ1', title: 'Old Title', project: { pmId: 'emp_pm2' } };
      actionItemFindUniqueMock.mockResolvedValue(existing);
      actionItemUpdateMock.mockResolvedValue({ ...existing, title: 'New Title' });

      const app = buildApp();
      const res = await request(app)
        .patch('/api/actions/ACT-1')
        .send({ title: 'New Title' });

      expect(res.status).toBe(200);
      expect(actionItemUpdateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'ACT-1' },
          data: expect.objectContaining({ title: 'New Title' }),
        })
      );
    });

    it('PM cannot update action item of another PMs project', async () => {
      _mockUser = { sub: 'emp_pm1', role: 'PM' };
      const existing = { id: 'ACT-1', projectId: 'PRJ1', project: { pmId: 'emp_pm2' } };
      actionItemFindUniqueMock.mockResolvedValue(existing);

      const app = buildApp();
      const res = await request(app)
        .patch('/api/actions/ACT-1')
        .send({ title: 'Hack attempt' });

      expect(res.status).toBe(403);
      expect(actionItemUpdateMock).not.toHaveBeenCalled();
    });
  });
});

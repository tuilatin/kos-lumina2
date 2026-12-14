let _nodeEnv = 'test';

jest.mock('../src/config', () => ({
  get config() {
    return { nodeEnv: _nodeEnv };
  },
}));

const milestoneFindManyMock = jest.fn();
const milestoneCreateMock = jest.fn();
const milestoneUpdateMock = jest.fn();
const milestoneDeleteMock = jest.fn();
const milestoneFindUniqueMock = jest.fn();

jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    milestone: {
      findMany: (...args: any[]) => milestoneFindManyMock(...args),
      create: (...args: any[]) => milestoneCreateMock(...args),
      update: (...args: any[]) => milestoneUpdateMock(...args),
      delete: (...args: any[]) => milestoneDeleteMock(...args),
      findUnique: (...args: any[]) => milestoneFindUniqueMock(...args),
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
  const milestonesRoutes = require('../src/routes/milestones').default;
  const { errorHandler } = require('../src/middleware/errorHandler');
  app.use('/api/milestones', milestonesRoutes);
  app.use(errorHandler);
  return app;
}

describe('Milestone CRUD routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'emp_admin', role: 'Admin' };
  });

  describe('GET /api/milestones', () => {
    it('queries milestones', async () => {
      milestoneFindManyMock.mockResolvedValue([]);
      const app = buildApp();
      const res = await request(app).get('/api/milestones');

      expect(res.status).toBe(200);
      expect(milestoneFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
        })
      );
    });
  });

  describe('POST /api/milestones', () => {
    it('creates milestone successfully', async () => {
      const payload = {
        projectId: 'PRJ1',
        deliverableName: 'Milestone 1',
        deliveryStatus: 'Not Started',
      };
      milestoneCreateMock.mockResolvedValue({ id: 'MS-1', ...payload });

      const app = buildApp();
      const res = await request(app).post('/api/milestones').send(payload);

      expect(res.status).toBe(201);
      expect(milestoneCreateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            projectId: 'PRJ1',
            deliverableName: 'Milestone 1',
            deliveryStatus: 'Not Started',
          }),
        })
      );
    });
  });
});

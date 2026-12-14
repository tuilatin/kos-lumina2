let _nodeEnv = 'test';

jest.mock('../src/config', () => ({
  get config() {
    return { nodeEnv: _nodeEnv };
  },
}));

const allocClaimFindManyMock = jest.fn();
const milestoneFindManyMock = jest.fn();
const raidItemFindManyMock = jest.fn();

jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    allocClaim: {
      findMany: (...args: any[]) => allocClaimFindManyMock(...args),
    },
    milestone: {
      findMany: (...args: any[]) => milestoneFindManyMock(...args),
    },
    raidItem: {
      findMany: (...args: any[]) => raidItemFindManyMock(...args),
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
  getPmProjectIds: async (req: any) => {
    if (req.user?.role === 'PM') return ['PRJ1'];
    return undefined;
  },
  requireRole: () => (_req: any, _res: any, next: any) => next(),
}));

import express from 'express';
import request from 'supertest';

function buildApp() {
  const app = express();
  app.use(express.json());
  const notificationsRoutes = require('../src/routes/notifications').default;
  const { errorHandler } = require('../src/middleware/errorHandler');
  app.use('/api/notifications', notificationsRoutes);
  app.use(errorHandler);
  return app;
}

describe('GET /api/notifications/alerts (legacy operational alerts)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'emp_admin', role: 'Admin' };

    allocClaimFindManyMock.mockResolvedValue([
      {
        id: 'CLAIM1',
        status: 'Pending',
        claimWorkload: 5,
        role: 'Developer',
        createdAt: new Date('2026-07-01T00:00:00.000Z'),
        employee: { fullName: 'Alice' },
      },
    ]);

    milestoneFindManyMock.mockResolvedValue([
      {
        id: 'MS1',
        deliverableName: 'Deliverable 1',
        endDate: new Date('2026-06-30T00:00:00.000Z'),
        projectId: 'PRJ1',
        project: { name: 'Project 1' },
      },
    ]);

    raidItemFindManyMock.mockResolvedValue([
      {
        id: 'RAID1',
        impact: 'High',
        raidType: 'Risk',
        description: 'Test Risk description',
        targetEndDate: new Date('2026-07-02T00:00:00.000Z'),
        projectId: 'PRJ1',
        project: { name: 'Project 1' },
      },
    ]);
  });

  it('returns sorted notification list for Admin', async () => {
    const app = buildApp();
    const res = await request(app).get('/api/notifications/alerts');

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(3);
    expect(res.body.items).toHaveLength(3);

    // Verify sort order: CLAIM (7/01) -> RAID (7/02) -> MS (6/30) is sorted by date descending:
    // Dates: RAID (7/02), CLAIM (7/01), MS (6/30)
    expect(res.body.items[0].id).toBe('RAID1');
    expect(res.body.items[1].id).toBe('CLAIM1');
    expect(res.body.items[2].id).toBe('MS1');

    expect(allocClaimFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'Pending' }),
      })
    );
    expect(raidItemFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { in: ['OPEN', 'IN_PROGRESS', 'Open', 'In Progress'] },
          impact: { in: ['High', 'Critical'] },
        }),
      })
    );
  });

  it('scopes by PM project IDs for PM user', async () => {
    _mockUser = { sub: 'emp_pm1', role: 'PM' };
    const app = buildApp();
    const res = await request(app).get('/api/notifications/alerts');

    expect(res.status).toBe(200);
    expect(allocClaimFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          projectId: { in: ['PRJ1'] },
          status: 'Pending',
        }),
      })
    );
  });

  it('returns 401 when requireAuth sees no user', async () => {
    _mockUser = null;
    const app = buildApp();
    const res = await request(app).get('/api/notifications/alerts');
    expect(res.status).toBe(401);
  });
});

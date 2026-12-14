let _mockUser: { sub: string; role: string } | null = { sub: 'admin-1', role: 'Admin' };

const findFirstAssessmentMock = jest.fn();
const findManyAssessmentsMock = jest.fn();
const findManyGroupsMock = jest.fn();
const findUniquePeriodLockMock = jest.fn();
const findManyGroupMembershipsMock = jest.fn();

jest.mock('../db', () => ({
  __esModule: true,
  default: {
    skillAssessment: {
      findFirst: (...args: unknown[]) => findFirstAssessmentMock(...args),
      findMany: (...args: unknown[]) => findManyAssessmentsMock(...args),
    },
    capabilityGroup: {
      findMany: (...args: unknown[]) => findManyGroupsMock(...args),
    },
    skillPeriodLock: {
      findUnique: (...args: unknown[]) => findUniquePeriodLockMock(...args),
    },
    employeeCapabilityGroup: {
      findMany: (...args: unknown[]) => findManyGroupMembershipsMock(...args),
    },
  },
}));

jest.mock('../middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    if (!_mockUser) {
      return next(new (require('../errors').UnauthorizedError)('Unauthorized'));
    }
    req.user = _mockUser;
    next();
  },
}));

import express from 'express';
import request from 'supertest';
import skillDashboardRoutes from '../routes/skillDashboard';
import { errorHandler } from '../middleware/errorHandler';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/skill-dashboard', skillDashboardRoutes);
  app.use(errorHandler);
  return app;
}

describe('SD-17: GET /api/skill-dashboard overview API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'admin-1', role: 'Admin' };
    findUniquePeriodLockMock.mockResolvedValue(null);
    findManyGroupsMock.mockResolvedValue([]);
    findManyAssessmentsMock.mockResolvedValue([]);
    findFirstAssessmentMock.mockResolvedValue(null);
    findManyGroupMembershipsMock.mockResolvedValue([]);
  });

  describe('RBAC & Authentication', () => {
    it('returns 401 when unauthenticated', async () => {
      _mockUser = null;
      const res = await request(buildApp()).get('/api/skill-dashboard?year=2026&quarter=Q1');

      expect(res.status).toBe(401);
      expect(res.body.error?.code).toBe('UNAUTHORIZED');
    });

    it.each(['PM', 'Project Manager', 'Employee'])(
      'returns 403 when user has disallowed role: %s',
      async (role) => {
        _mockUser = { sub: 'user-1', role };
        const res = await request(buildApp()).get('/api/skill-dashboard?year=2026&quarter=Q1');

        expect(res.status).toBe(403);
        expect(res.body.error?.code).toBe('FORBIDDEN');
      },
    );

    it.each(['Admin', 'PMO'])('returns 200 when user has %s role', async (role) => {
      _mockUser = { sub: 'user-1', role };
      const res = await request(buildApp()).get('/api/skill-dashboard?year=2026&quarter=Q1');

      expect(res.status).toBe(200);
      expect(res.body.period).toEqual({ year: 2026, quarter: 'Q1' });
    });
  });

  describe('Query validation & default period fallback', () => {
    it('returns 400 when quarter is invalid or only one of year/quarter is provided', async () => {
      const app = buildApp();

      const invalidQuarter = await request(app).get('/api/skill-dashboard?year=2026&quarter=Q5');
      expect(invalidQuarter.status).toBe(400);
      expect(invalidQuarter.body.error?.code).toBe('VALIDATION_ERROR');

      const partialQuery = await request(app).get('/api/skill-dashboard?year=2026');
      expect(partialQuery.status).toBe(400);
      expect(partialQuery.body.error?.code).toBe('VALIDATION_ERROR');
    });

    it('uses the latest assessment period when year and quarter are omitted', async () => {
      findFirstAssessmentMock.mockResolvedValue({ year: 2025, quarter: 'Q4' });

      const res = await request(buildApp()).get('/api/skill-dashboard');

      expect(res.status).toBe(200);
      expect(res.body.period).toEqual({ year: 2025, quarter: 'Q4' });
      expect(findManyAssessmentsMock).toHaveBeenCalledWith(
        expect.objectContaining({ where: { year: 2025, quarter: 'Q4' } }),
      );
    });

    it('falls back to the current quarter when no assessments exist and query is omitted', async () => {
      findFirstAssessmentMock.mockResolvedValue(null);
      const now = new Date();
      const expectedYear = now.getUTCFullYear();
      const expectedQuarter = (['Q1', 'Q2', 'Q3', 'Q4'] as const)[Math.floor(now.getUTCMonth() / 3)];

      const res = await request(buildApp()).get('/api/skill-dashboard');

      expect(res.status).toBe(200);
      expect(res.body.period).toEqual({ year: expectedYear, quarter: expectedQuarter });
    });
  });

  describe('Overview metrics, target fallback, periodLock, and empty state', () => {
    it('computes period, periodLock, groups, radar, target fallback, actual, gap, employeeCount, and updatedAt', async () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      const updatedAtGroup = new Date('2026-01-02T00:00:00.000Z');
      const lockedAt = new Date('2026-03-31T10:00:00.000Z');
      const t1 = new Date('2026-03-10T08:00:00.000Z');
      const t2 = new Date('2026-03-20T08:30:00.000Z');

      findUniquePeriodLockMock.mockResolvedValue({
        year: 2026,
        quarter: 'Q1',
        isLocked: true,
        lockedAt,
        lockedBy: 'admin-1',
      });

      findManyGroupsMock.mockResolvedValue([
        {
          id: 'grp-explicit',
          frameworkId: 'fw-1',
          code: 'DATA',
          name: 'Data Engineering',
          description: 'Data capability',
          targetLevel: 4,
          status: 'ACTIVE',
          displayOrder: 1,
          createdAt,
          updatedAt: updatedAtGroup,
          skills: [
            { id: 'sk-1', status: 'ACTIVE', targetLevel: 3 },
            { id: 'sk-2', status: 'ACTIVE', targetLevel: 5 },
          ],
        },
        {
          id: 'grp-fallback',
          frameworkId: 'fw-1',
          code: 'AI',
          name: 'AI Engineering',
          description: null,
          targetLevel: null,
          status: 'ACTIVE',
          displayOrder: 2,
          createdAt,
          updatedAt: updatedAtGroup,
          skills: [
            { id: 'sk-3', status: 'ACTIVE', targetLevel: 3 },
            { id: 'sk-4', status: 'ACTIVE', targetLevel: 5 },
            { id: 'sk-5', status: 'INACTIVE', targetLevel: 1 }, // excluded from fallback target
          ],
        },
      ]);

      findManyAssessmentsMock.mockResolvedValue([
        // grp-explicit: sk-1 avg = (3 + 4)/2 = 3.5; sk-2 has no assessments (excluded) -> groupActual = 3.5
        { employeeId: 'emp-1', skillId: 'sk-1', level: 3, assessedAt: t1 },
        { employeeId: 'emp-2', skillId: 'sk-1', level: 4, assessedAt: t1 },
        // grp-fallback: sk-3 avg = 2; sk-4 avg = 3; emp-1 assessed on both -> distinct employeeCount = 2
        { employeeId: 'emp-1', skillId: 'sk-3', level: 2, assessedAt: t1 },
        { employeeId: 'emp-2', skillId: 'sk-4', level: 3, assessedAt: t2 },
        { employeeId: 'emp-1', skillId: 'sk-4', level: 3, assessedAt: t1 },
      ]);

      const res = await request(buildApp()).get('/api/skill-dashboard?year=2026&quarter=Q1');

      expect(res.status).toBe(200);
      expect(res.body.period).toEqual({ year: 2026, quarter: 'Q1' });
      expect(res.body.periodLock).toEqual({
        year: 2026,
        quarter: 'Q1',
        isLocked: true,
        lockedAt: lockedAt.toISOString(),
        lockedBy: 'admin-1',
      });

      expect(res.body.groups).toHaveLength(2);
      expect(res.body.groups[0]).toEqual({
        id: 'grp-explicit',
        frameworkId: 'fw-1',
        code: 'DATA',
        name: 'Data Engineering',
        description: 'Data capability',
        targetLevel: 4,
        status: 'ACTIVE',
        displayOrder: 1,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAtGroup.toISOString(),
        period: { year: 2026, quarter: 'Q1' },
        actualLevel: 3.5,
        gap: -0.5,
        employeeCount: 2,
        lastAssessmentAt: t1.toISOString(),
      });

      // Fallback target = (3 + 5) / 2 = 4; actual = (2 + 3) / 2 = 2.5; gap = -1.5
      expect(res.body.groups[1]).toEqual({
        id: 'grp-fallback',
        frameworkId: 'fw-1',
        code: 'AI',
        name: 'AI Engineering',
        description: null,
        targetLevel: 4,
        status: 'ACTIVE',
        displayOrder: 2,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAtGroup.toISOString(),
        period: { year: 2026, quarter: 'Q1' },
        actualLevel: 2.5,
        gap: -1.5,
        employeeCount: 2,
        lastAssessmentAt: t2.toISOString(),
      });

      expect(res.body.radar).toEqual([
        {
          groupId: 'grp-explicit',
          groupName: 'Data Engineering',
          targetLevel: 4,
          actualLevel: 3.5,
          gap: -0.5,
        },
        {
          groupId: 'grp-fallback',
          groupName: 'AI Engineering',
          targetLevel: 4,
          actualLevel: 2.5,
          gap: -1.5,
        },
      ]);

      expect(res.body.updatedAt).toBe(t2.toISOString());
    });

    it('returns 200 OK with null metrics and employeeCount 0 for Empty State', async () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      findUniquePeriodLockMock.mockResolvedValue(null);
      findManyGroupsMock.mockResolvedValue([
        {
          id: 'grp-empty',
          frameworkId: 'fw-1',
          code: 'MVP',
          name: 'MVP Delivery',
          description: null,
          targetLevel: 3,
          status: 'ACTIVE',
          displayOrder: 1,
          createdAt,
          updatedAt: createdAt,
          skills: [{ id: 'sk-1', status: 'ACTIVE', targetLevel: 3 }],
        },
      ]);
      findManyAssessmentsMock.mockResolvedValue([]);

      const res = await request(buildApp()).get('/api/skill-dashboard?year=2026&quarter=Q2');

      expect(res.status).toBe(200);
      expect(res.body.period).toEqual({ year: 2026, quarter: 'Q2' });
      expect(res.body.periodLock).toEqual({
        year: 2026,
        quarter: 'Q2',
        isLocked: false,
        lockedAt: null,
        lockedBy: null,
      });
      expect(res.body.groups[0]).toMatchObject({
        id: 'grp-empty',
        targetLevel: 3,
        actualLevel: null,
        gap: null,
        employeeCount: 0,
        lastAssessmentAt: null,
      });
      expect(res.body.radar).toEqual([
        {
          groupId: 'grp-empty',
          groupName: 'MVP Delivery',
          targetLevel: 3,
          actualLevel: null,
          gap: null,
        },
      ]);
      expect(res.body.updatedAt).toBeNull();
    });

    it('counts total group members (including unassessed) in employeeCount while keeping actualLevel and gap unchanged', async () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      findUniquePeriodLockMock.mockResolvedValue(null);
      findManyGroupsMock.mockResolvedValue([
        {
          id: 'grp-mvp',
          frameworkId: 'fw-1',
          code: 'MVP',
          name: 'MVP Delivery',
          description: null,
          targetLevel: 3,
          status: 'ACTIVE',
          displayOrder: 1,
          createdAt,
          updatedAt: createdAt,
          skills: [{ id: 'sk-1', status: 'ACTIVE', targetLevel: 3 }],
        },
      ]);
      findManyAssessmentsMock.mockResolvedValue([]);
      findManyGroupMembershipsMock.mockResolvedValue([
        { groupId: 'grp-mvp', employeeId: 'emp-1' },
        { groupId: 'grp-mvp', employeeId: 'emp-2' },
      ]);

      const res = await request(buildApp()).get('/api/skill-dashboard?year=2026&quarter=Q2');

      expect(res.status).toBe(200);
      expect(res.body.groups[0]).toMatchObject({
        id: 'grp-mvp',
        targetLevel: 3,
        actualLevel: null,
        gap: null,
        employeeCount: 2,
        lastAssessmentAt: null,
      });
    });
  });
});

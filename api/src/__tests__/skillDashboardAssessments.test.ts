let _mockUser: { sub: string; role: string } | null = { sub: 'admin-1', role: 'Admin' };

const assessmentFindManyMock = jest.fn();
const assessmentFindUniqueMock = jest.fn();
const assessmentCreateMock = jest.fn();
const assessmentUpdateMock = jest.fn();
const employeeFindUniqueMock = jest.fn();
const employeeFindManyMock = jest.fn();
const enqueueNotificationMock = jest.fn();
const groupFindUniqueMock = jest.fn();
const skillFindUniqueMock = jest.fn();
const periodLockFindUniqueMock = jest.fn();
const periodLockUpsertMock = jest.fn();
const auditCreateMock = jest.fn();
const transactionMock = jest.fn();

jest.mock('../db', () => {
  const txClient = {
    skillAssessment: {
      findUnique: (...args: unknown[]) => assessmentFindUniqueMock(...args),
      create: (...args: unknown[]) => assessmentCreateMock(...args),
      update: (...args: unknown[]) => assessmentUpdateMock(...args),
    },
    skillPeriodLock: {
      findUnique: (...args: unknown[]) => periodLockFindUniqueMock(...args),
      upsert: (...args: unknown[]) => periodLockUpsertMock(...args),
    },
    employee: {
      findMany: (...args: unknown[]) => employeeFindManyMock(...args),
    },
    skillAuditLog: {
      create: (...args: unknown[]) => auditCreateMock(...args),
    },
  };

  return {
    __esModule: true,
    default: {
      skillAssessment: {
        findMany: (...args: unknown[]) => assessmentFindManyMock(...args),
      },
      employee: {
        findUnique: (...args: unknown[]) => employeeFindUniqueMock(...args),
        findMany: (...args: unknown[]) => employeeFindManyMock(...args),
      },
      capabilityGroup: {
        findUnique: (...args: unknown[]) => groupFindUniqueMock(...args),
      },
      skill: {
        findUnique: (...args: unknown[]) => skillFindUniqueMock(...args),
      },
      skillPeriodLock: {
        findUnique: (...args: unknown[]) => periodLockFindUniqueMock(...args),
      },
      $transaction: (...args: unknown[]) => transactionMock(txClient, ...args),
    },
  };
});

jest.mock('../services/notificationService', () => ({
  enqueueNotification: (...args: unknown[]) => enqueueNotificationMock(...args),
}));

jest.mock('../middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    if (!_mockUser) {
      return next(new (require('../errors').UnauthorizedError)('Unauthorized'));
    }
    req.user = _mockUser;
    next();
  },
  requireRole: (...roles: string[]) => (req: any, _res: any, next: any) => {
    if (req.user?.role === 'Admin' || roles.includes(req.user?.role)) return next();
    return next(new (require('../errors').ForbiddenError)('Access denied'));
  },
}));

import express from 'express';
import request from 'supertest';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import skillDashboardRoutes from '../routes/skillDashboard';
import { errorHandler } from '../middleware/errorHandler';

const now = new Date('2026-04-15T12:00:00.000Z');

function makeAssessment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'assessment-1',
    employeeId: 'employee-1',
    skillId: 'skill-1',
    year: 2026,
    quarter: 'Q2',
    level: 3,
    targetLevelSnapshot: 4,
    note: 'Assessment note',
    assessedBy: 'admin-1',
    assessedAt: now,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/skill-dashboard', skillDashboardRoutes);
  app.use(errorHandler);
  return app;
}

describe('SD-13 to SD-16: Assessments and Period Lock APIs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'admin-1', role: 'Admin' };
    assessmentFindManyMock.mockResolvedValue([]);
    assessmentFindUniqueMock.mockResolvedValue(null);
    assessmentCreateMock.mockResolvedValue(makeAssessment());
    assessmentUpdateMock.mockResolvedValue(makeAssessment());
    employeeFindUniqueMock.mockResolvedValue({ id: 'employee-1', endDate: null });
    employeeFindManyMock.mockResolvedValue([{ id: 'admin-1' }]);
    groupFindUniqueMock.mockResolvedValue({ id: 'group-1', status: 'ACTIVE' });
    skillFindUniqueMock.mockResolvedValue({
      id: 'skill-1',
      groupId: 'group-1',
      status: 'ACTIVE',
      targetLevel: 4,
      framework: { status: 'ACTIVE' },
    });
    periodLockFindUniqueMock.mockResolvedValue(null);
    periodLockUpsertMock.mockResolvedValue({
      id: 'lock-1',
      year: 2026,
      quarter: 'Q2',
      isLocked: true,
      lockedAt: now,
      lockedBy: 'admin-1',
    });
    auditCreateMock.mockResolvedValue({ id: 'audit-1' });
    transactionMock.mockImplementation(async (txClient, callback) => callback(txClient));
  });

  it('requires authentication and the Skill Dashboard role for all assessment routes', async () => {
    _mockUser = null;
    const unauthenticated = await request(buildApp()).get(
      '/api/skill-dashboard/assessments?year=2026&quarter=Q2',
    );
    expect(unauthenticated.status).toBe(401);

    _mockUser = { sub: 'employee-1', role: 'Employee' };
    const forbidden = await request(buildApp()).post('/api/skill-dashboard/periods/2026/Q2/lock');
    expect(forbidden.status).toBe(403);
  });

  it('lists only assessments for the required year and quarter', async () => {
    assessmentFindManyMock.mockResolvedValue([makeAssessment()]);

    const response = await request(buildApp()).get(
      '/api/skill-dashboard/assessments?year=2026&quarter=Q2',
    );

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({
      id: 'assessment-1',
      year: 2026,
      quarter: 'Q2',
      assessedAt: now.toISOString(),
    });
    expect(assessmentFindManyMock).toHaveBeenCalledWith({
      where: { year: 2026, quarter: 'Q2' },
      orderBy: [{ assessedAt: 'desc' }, { id: 'asc' }],
    });

    const employeeAssessments = await request(buildApp()).get(
      '/api/skill-dashboard/assessments?year=2026&quarter=Q2&employeeId=employee-1',
    );
    expect(employeeAssessments.status).toBe(200);
    expect(assessmentFindManyMock).toHaveBeenLastCalledWith({
      where: { year: 2026, quarter: 'Q2', employeeId: 'employee-1' },
      orderBy: [{ assessedAt: 'desc' }, { id: 'asc' }],
    });

    const missingPeriod = await request(buildApp()).get('/api/skill-dashboard/assessments?year=2026');
    expect(missingPeriod.status).toBe(400);

    const invalidEmployeeId = await request(buildApp()).get(
      '/api/skill-dashboard/assessments?year=2026&quarter=Q2&employeeId=',
    );
    expect(invalidEmployeeId.status).toBe(400);
  });

  it('creates an assessment with server-owned assessor fields and an audit record', async () => {
    const response = await request(buildApp())
      .post('/api/skill-dashboard/assessments')
      .send({
        employeeId: 'employee-1',
        groupId: 'group-1',
        skillId: 'skill-1',
        year: 2026,
        quarter: 'Q2',
        level: 3,
        note: 'Assessment note',
      });

    expect(response.status).toBe(201);
    expect(response.body.assessedBy).toBe('admin-1');
    expect(assessmentCreateMock).toHaveBeenCalledWith({
      data: expect.objectContaining({
        employeeId: 'employee-1',
        skillId: 'skill-1',
        targetLevelSnapshot: 4,
        assessedBy: 'admin-1',
        assessedAt: expect.any(Date),
      }),
    });
    expect(auditCreateMock).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        entityType: 'ASSESSMENT',
        entityId: 'assessment-1',
        action: 'CREATE',
        changedBy: 'admin-1',
      }),
    }));
  });

  it('rejects creation for inactive groups, mismatched skills, locked periods, and duplicates', async () => {
    groupFindUniqueMock.mockResolvedValueOnce({ id: 'group-1', status: 'INACTIVE' });
    const inactiveGroup = await request(buildApp())
      .post('/api/skill-dashboard/assessments')
      .send({
        employeeId: 'employee-1', groupId: 'group-1', skillId: 'skill-1',
        year: 2026, quarter: 'Q2', level: 3,
      });
    expect(inactiveGroup.status).toBe(409);

    skillFindUniqueMock.mockResolvedValueOnce({
      id: 'skill-1', groupId: 'another-group', status: 'ACTIVE',
      targetLevel: 4, framework: { status: 'ACTIVE' },
    });
    const mismatchedSkill = await request(buildApp())
      .post('/api/skill-dashboard/assessments')
      .send({
        employeeId: 'employee-1', groupId: 'group-1', skillId: 'skill-1',
        year: 2026, quarter: 'Q2', level: 3,
      });
    expect(mismatchedSkill.status).toBe(409);

    periodLockFindUniqueMock.mockResolvedValueOnce({ isLocked: true });
    const lockedPeriod = await request(buildApp())
      .post('/api/skill-dashboard/assessments')
      .send({
        employeeId: 'employee-1', groupId: 'group-1', skillId: 'skill-1',
        year: 2026, quarter: 'Q2', level: 3,
      });
    expect(lockedPeriod.status).toBe(409);

    assessmentCreateMock.mockRejectedValueOnce(new PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: '6.19.2' },
    ));
    const duplicate = await request(buildApp())
      .post('/api/skill-dashboard/assessments')
      .send({
        employeeId: 'employee-1', groupId: 'group-1', skillId: 'skill-1',
        year: 2026, quarter: 'Q2', level: 3,
      });
    expect(duplicate.status).toBe(409);
  });

  it('updates level/note, refreshes assessor metadata, and writes audit history', async () => {
    const updated = makeAssessment({
      level: 4,
      note: 'Updated note',
      assessedBy: 'admin-1',
    });
    assessmentFindUniqueMock.mockResolvedValue(makeAssessment());
    assessmentUpdateMock.mockResolvedValue(updated);

    const response = await request(buildApp())
      .patch('/api/skill-dashboard/assessments/assessment-1')
      .send({ level: 4, note: 'Updated note' });

    expect(response.status).toBe(200);
    expect(response.body.level).toBe(4);
    expect(assessmentUpdateMock).toHaveBeenCalledWith({
      where: { id: 'assessment-1' },
      data: {
        level: 4,
        note: 'Updated note',
        assessedBy: 'admin-1',
        assessedAt: expect.any(Date),
      },
    });
    expect(auditCreateMock).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'UPDATE', entityId: 'assessment-1' }),
    }));
  });

  it('returns 404 for missing assessments and 409 when updating a locked period', async () => {
    const missing = await request(buildApp())
      .patch('/api/skill-dashboard/assessments/missing')
      .send({ level: 4 });
    expect(missing.status).toBe(404);

    assessmentFindUniqueMock.mockResolvedValue(makeAssessment());
    periodLockFindUniqueMock.mockResolvedValueOnce({ isLocked: true });
    const locked = await request(buildApp())
      .patch('/api/skill-dashboard/assessments/assessment-1')
      .send({ level: 4 });
    expect(locked.status).toBe(409);
    expect(assessmentUpdateMock).not.toHaveBeenCalled();
  });

  it('returns an open period when no lock exists and audits lock/unlock transitions', async () => {
    const app = buildApp();
    const period = await request(app).get('/api/skill-dashboard/periods/2026/Q2');
    expect(period.status).toBe(200);
    expect(period.body).toEqual({
      year: 2026,
      quarter: 'Q2',
      isLocked: false,
      lockedAt: null,
      lockedBy: null,
    });

    const locked = await request(app).post('/api/skill-dashboard/periods/2026/Q2/lock');
    expect(locked.status).toBe(200);
    expect(locked.body).toMatchObject({ isLocked: true, lockedBy: 'admin-1' });
    expect(auditCreateMock).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        entityType: 'PERIOD_LOCK',
        action: 'LOCK',
        year: 2026,
        quarter: 'Q2',
      }),
    }));

    periodLockFindUniqueMock.mockResolvedValueOnce({
      id: 'lock-1', year: 2026, quarter: 'Q2', isLocked: true,
      lockedAt: now, lockedBy: 'admin-1',
    });
    periodLockUpsertMock.mockResolvedValueOnce({
      id: 'lock-1', year: 2026, quarter: 'Q2', isLocked: false,
      lockedAt: null, lockedBy: null,
    });
    const unlocked = await request(app).post('/api/skill-dashboard/periods/2026/Q2/unlock');
    expect(unlocked.status).toBe(200);
    expect(unlocked.body).toMatchObject({ isLocked: false, lockedAt: null, lockedBy: null });
  });

  it('allows PMO to lock periods but rejects PMO unlocks', async () => {
    _mockUser = { sub: 'pmo-1', role: 'PMO' };
    const app = buildApp();

    const locked = await request(app).post('/api/skill-dashboard/periods/2026/Q2/lock');
    expect(locked.status).toBe(200);
    expect(locked.body).toMatchObject({ isLocked: true });

    const unlocked = await request(app).post('/api/skill-dashboard/periods/2026/Q2/unlock');
    expect(unlocked.status).toBe(403);
  });

  it('sends an unlock request notification to active Admins for a locked period', async () => {
    _mockUser = { sub: 'pmo-1', role: 'PMO' };
    periodLockFindUniqueMock.mockResolvedValue({
      id: 'lock-1',
      year: 2026,
      quarter: 'Q2',
      isLocked: true,
      lockedAt: now,
      lockedBy: 'admin-1',
    });

    const response = await request(buildApp())
      .post('/api/skill-dashboard/periods/2026/Q2/unlock-request');

    expect(response.status).toBe(202);
    expect(response.body).toEqual({ requested: true });
    expect(employeeFindManyMock).toHaveBeenCalledWith({
      where: { role: 'Admin', OR: [{ endDate: null }, { endDate: { gt: expect.any(Date) } }] },
      select: { id: true },
    });
    expect(enqueueNotificationMock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      recipientIds: ['admin-1'],
      type: 'SKILL_PERIOD_UNLOCK_REQUEST',
      title: 'Assessment period unlock requested',
      body: 'A PMO requested that the locked assessment period Q2 2026 be unlocked.',
      url: '/skill-dashboard?year=2026&quarter=Q2',
    }));
  });

  it('does not send an unlock request when the period is open', async () => {
    _mockUser = { sub: 'pmo-1', role: 'PMO' };
    periodLockFindUniqueMock.mockResolvedValue(null);

    const response = await request(buildApp())
      .post('/api/skill-dashboard/periods/2026/Q2/unlock-request');

    expect(response.status).toBe(409);
    expect(enqueueNotificationMock).not.toHaveBeenCalled();
  });
});

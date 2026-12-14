
let _mockUser: { sub: string; role: string } | null = { sub: 'EMP-ADMIN-01', role: 'Admin' };

const frameworkFindManyMock = jest.fn();
const frameworkFindUniqueMock = jest.fn();
const frameworkCreateMock = jest.fn();
const frameworkUpdateMock = jest.fn();

const groupFindManyMock = jest.fn();
const groupFindUniqueMock = jest.fn();
const groupCreateMock = jest.fn();
const groupUpdateMock = jest.fn();

const skillFindUniqueMock = jest.fn();
const skillCreateMock = jest.fn();
const skillUpdateMock = jest.fn();

const auditFindManyMock = jest.fn();
const auditCreateMock = jest.fn();

const transactionMock = jest.fn();

jest.mock('../db', () => {
  const txClient = {
    capabilityFramework: {
      create: (...args: unknown[]) => frameworkCreateMock(...args),
      update: (...args: unknown[]) => frameworkUpdateMock(...args),
    },
    capabilityGroup: {
      create: (...args: unknown[]) => groupCreateMock(...args),
      update: (...args: unknown[]) => groupUpdateMock(...args),
    },
    skill: {
      create: (...args: unknown[]) => skillCreateMock(...args),
      update: (...args: unknown[]) => skillUpdateMock(...args),
    },
    skillAuditLog: {
      create: (...args: unknown[]) => auditCreateMock(...args),
    },
  };

  return {
    __esModule: true,
    default: {
      capabilityFramework: {
        findMany: (...args: unknown[]) => frameworkFindManyMock(...args),
        findUnique: (...args: unknown[]) => frameworkFindUniqueMock(...args),
        create: (...args: unknown[]) => frameworkCreateMock(...args),
        update: (...args: unknown[]) => frameworkUpdateMock(...args),
      },
      capabilityGroup: {
        findMany: (...args: unknown[]) => groupFindManyMock(...args),
        findUnique: (...args: unknown[]) => groupFindUniqueMock(...args),
        create: (...args: unknown[]) => groupCreateMock(...args),
        update: (...args: unknown[]) => groupUpdateMock(...args),
      },
      skill: {
        findUnique: (...args: unknown[]) => skillFindUniqueMock(...args),
        create: (...args: unknown[]) => skillCreateMock(...args),
        update: (...args: unknown[]) => skillUpdateMock(...args),
      },
      skillAuditLog: {
        findMany: (...args: unknown[]) => auditFindManyMock(...args),
        create: (...args: unknown[]) => auditCreateMock(...args),
      },
      $transaction: (...args: unknown[]) => transactionMock(txClient, ...args),
    },
  };
});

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
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import skillDashboardRoutes from '../routes/skillDashboard';
import { errorHandler } from '../middleware/errorHandler';

function createP2002Error() {
  return new PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.19.2',
    meta: { target: ['code'] },
  });
}

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/skill-dashboard', skillDashboardRoutes);
  app.use(errorHandler);
  return app;
}

describe('SD-09, SD-10, SD-11, SD-12: Framework, Group, Skill & Audit History APIs', () => {
  const now = new Date('2026-01-10T08:00:00.000Z');

  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'EMP-ADMIN-01', role: 'Admin' };

    frameworkFindManyMock.mockResolvedValue([]);
    frameworkFindUniqueMock.mockResolvedValue(null);
    frameworkCreateMock.mockResolvedValue(null);
    frameworkUpdateMock.mockResolvedValue(null);

    groupFindManyMock.mockResolvedValue([]);
    groupFindUniqueMock.mockResolvedValue(null);
    groupCreateMock.mockResolvedValue(null);
    groupUpdateMock.mockResolvedValue(null);

    skillFindUniqueMock.mockResolvedValue(null);
    skillCreateMock.mockResolvedValue(null);
    skillUpdateMock.mockResolvedValue(null);

    auditFindManyMock.mockResolvedValue([]);
    auditCreateMock.mockResolvedValue({ id: 'audit-1' });

    transactionMock.mockImplementation(async (txClient, callback) => callback(txClient));
  });

  describe('RBAC Guard', () => {
    it('returns 401 when unauthenticated and 403 for non-Admin/PMO roles', async () => {
      const app = buildApp();

      _mockUser = null;
      const unauth = await request(app).get('/api/skill-dashboard/frameworks');
      expect(unauth.status).toBe(401);

      _mockUser = { sub: 'emp-1', role: 'Employee' };
      const forbidden = await request(app).get('/api/skill-dashboard/audit-logs');
      expect(forbidden.status).toBe(403);
    });
  });

  describe('SD-09: Capability Framework API', () => {
    it('GET /frameworks returns both ACTIVE and INACTIVE frameworks ordered correctly', async () => {
      frameworkFindManyMock.mockResolvedValue([
        {
          id: 'fw-1',
          code: 'FW-2026',
          name: 'Lumina Tech Framework',
          description: null,
          version: '1.0',
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'fw-old',
          code: 'FW-2024',
          name: 'Legacy Framework',
          description: 'Old',
          version: '0.9',
          status: 'INACTIVE',
          createdAt: now,
          updatedAt: now,
        },
      ]);

      const res = await request(buildApp()).get('/api/skill-dashboard/frameworks');

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(frameworkFindManyMock).toHaveBeenCalledWith({
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      });
    });

    it('GET /frameworks/:frameworkId returns framework or 404 when missing', async () => {
      frameworkFindUniqueMock.mockResolvedValueOnce({
        id: 'fw-1',
        code: 'FW-2026',
        name: 'Lumina Tech Framework',
        description: null,
        version: '1.0',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      });

      const foundRes = await request(buildApp()).get('/api/skill-dashboard/frameworks/fw-1');
      expect(foundRes.status).toBe(200);
      expect(foundRes.body.code).toBe('FW-2026');

      frameworkFindUniqueMock.mockResolvedValueOnce(null);
      const missingRes = await request(buildApp()).get('/api/skill-dashboard/frameworks/missing');
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.error?.code).toBe('NOT_FOUND');
      expect(missingRes.body.error?.message).toBe('Capability framework not found');
    });

    it('POST /frameworks normalizes code, creates framework + audit log in transaction, returns 201', async () => {
      frameworkFindUniqueMock.mockResolvedValue(null);
      frameworkCreateMock.mockResolvedValue({
        id: 'fw-new',
        code: 'ENG-2026',
        name: 'Engineering Framework',
        description: 'Core skills',
        version: '1.0',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      });

      const res = await request(buildApp())
        .post('/api/skill-dashboard/frameworks')
        .send({
          code: '  eng-2026 ',
          name: 'Engineering Framework',
          description: 'Core skills',
          version: '1.0',
        });

      expect(res.status).toBe(201);
      expect(res.body.code).toBe('ENG-2026');
      expect(frameworkCreateMock).toHaveBeenCalledWith({
        data: {
          code: 'ENG-2026',
          name: 'Engineering Framework',
          description: 'Core skills',
          version: '1.0',
          status: 'ACTIVE',
        },
      });
      expect(auditCreateMock).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'FRAMEWORK',
          entityId: 'fw-new',
          action: 'CREATE',
          changedBy: 'EMP-ADMIN-01',
        }),
      });
    });

    it('POST /frameworks returns 409 CONFLICT on duplicate code', async () => {
      frameworkFindUniqueMock.mockResolvedValue({ id: 'fw-1', code: 'FW-2026' });

      const res = await request(buildApp())
        .post('/api/skill-dashboard/frameworks')
        .send({ code: 'fw-2026', name: 'Duplicate' });

      expect(res.status).toBe(409);
      expect(res.body.error?.code).toBe('CONFLICT');
      expect(res.body.error?.message).toBe('Framework code already exists');
      expect(frameworkCreateMock).not.toHaveBeenCalled();
    });

    it('POST /frameworks returns 409 when Prisma create throws P2002', async () => {
      frameworkFindUniqueMock.mockResolvedValue(null);
      frameworkCreateMock.mockRejectedValue(createP2002Error());

      const res = await request(buildApp())
        .post('/api/skill-dashboard/frameworks')
        .send({ code: 'FW-RACE', name: 'Framework Race' });

      expect(res.status).toBe(409);
      expect(res.body.error?.code).toBe('CONFLICT');
      expect(res.body.error?.message).toBe('Framework code already exists');
    });

    it('PATCH /frameworks/:frameworkId updates fields, handles ACTIVATE/DEACTIVATE, 404 and 409', async () => {
      const existing = {
        id: 'fw-1',
        code: 'FW-2026',
        name: 'Lumina Framework',
        description: null,
        version: '1.0',
        status: 'ACTIVE' as const,
        createdAt: now,
        updatedAt: now,
      };
      frameworkFindUniqueMock.mockResolvedValueOnce(existing);
      frameworkUpdateMock.mockResolvedValueOnce({ ...existing, status: 'INACTIVE' });

      const deactivateRes = await request(buildApp())
        .patch('/api/skill-dashboard/frameworks/fw-1')
        .send({ status: 'INACTIVE' });

      expect(deactivateRes.status).toBe(200);
      expect(auditCreateMock).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'FRAMEWORK',
          entityId: 'fw-1',
          action: 'DEACTIVATE',
          beforeData: expect.objectContaining({ status: 'ACTIVE' }),
          afterData: expect.objectContaining({ status: 'INACTIVE' }),
          changedBy: 'EMP-ADMIN-01',
        }),
      });

      // ACTIVATE
      frameworkFindUniqueMock.mockResolvedValueOnce({ ...existing, status: 'INACTIVE' });
      frameworkUpdateMock.mockResolvedValueOnce({ ...existing, status: 'ACTIVE' });

      const activateRes = await request(buildApp())
        .patch('/api/skill-dashboard/frameworks/fw-1')
        .send({ status: 'ACTIVE' });

      expect(activateRes.status).toBe(200);
      expect(auditCreateMock).toHaveBeenLastCalledWith({
        data: expect.objectContaining({
          action: 'ACTIVATE',
        }),
      });

      // 404
      frameworkFindUniqueMock.mockResolvedValueOnce(null);
      const notFoundRes = await request(buildApp())
        .patch('/api/skill-dashboard/frameworks/missing')
        .send({ name: 'New Name' });
      expect(notFoundRes.status).toBe(404);

      // 409 duplicate code
      frameworkFindUniqueMock
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce({ id: 'fw-2', code: 'FW-OTHER' });
      const conflictRes = await request(buildApp())
        .patch('/api/skill-dashboard/frameworks/fw-1')
        .send({ code: 'fw-other' });
      expect(conflictRes.status).toBe(409);
    });
  });

  describe('SD-10: Capability Group API', () => {
    it('GET /groups returns groups with nested skills including INACTIVE items', async () => {
      groupFindManyMock.mockResolvedValue([
        {
          id: 'grp-1',
          frameworkId: 'fw-1',
          code: 'GRP-AI',
          name: 'Agentic AI',
          description: null,
          targetLevel: 3,
          status: 'INACTIVE',
          displayOrder: 1,
          createdAt: now,
          updatedAt: now,
          skills: [
            {
              id: 'sk-1',
              frameworkId: 'fw-1',
              groupId: 'grp-1',
              code: 'SKL-1',
              name: 'Prompting',
              description: null,
              targetLevel: 4,
              status: 'INACTIVE',
              displayOrder: 1,
              createdAt: now,
              updatedAt: now,
            },
          ],
        },
      ]);

      const res = await request(buildApp()).get('/api/skill-dashboard/groups');

      expect(res.status).toBe(200);
      expect(res.body[0].status).toBe('INACTIVE');
      expect(res.body[0].skills[0].status).toBe('INACTIVE');
      expect(groupFindManyMock).toHaveBeenCalledWith({
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
        include: {
          skills: {
            orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
          },
        },
      });
    });

    it('POST /groups validates framework existence, duplicate code, normalizes code, and logs CREATE', async () => {
      // Missing framework -> 404
      frameworkFindUniqueMock.mockResolvedValueOnce(null);
      const missingFw = await request(buildApp())
        .post('/api/skill-dashboard/groups')
        .send({ frameworkId: 'fw-missing', code: 'GRP-1', name: 'Group 1' });
      expect(missingFw.status).toBe(404);

      // Duplicate group code in framework -> 409
      frameworkFindUniqueMock.mockResolvedValueOnce({ id: 'fw-1' });
      groupFindUniqueMock.mockResolvedValueOnce({ id: 'grp-existing' });
      const duplicateGrp = await request(buildApp())
        .post('/api/skill-dashboard/groups')
        .send({ frameworkId: 'fw-1', code: 'grp-1', name: 'Group 1' });
      expect(duplicateGrp.status).toBe(409);

      // Success -> 201
      frameworkFindUniqueMock.mockResolvedValueOnce({ id: 'fw-1' });
      groupFindUniqueMock.mockResolvedValueOnce(null);
      groupCreateMock.mockResolvedValueOnce({
        id: 'grp-new',
        frameworkId: 'fw-1',
        code: 'GRP-CLOUD',
        name: 'Cloud & DevOps',
        description: null,
        targetLevel: null,
        status: 'ACTIVE',
        displayOrder: 2,
        createdAt: now,
        updatedAt: now,
      });

      const createdRes = await request(buildApp())
        .post('/api/skill-dashboard/groups')
        .send({
          frameworkId: 'fw-1',
          code: ' grp-cloud ',
          name: 'Cloud & DevOps',
          targetLevel: null,
          displayOrder: 2,
        });

      expect(createdRes.status).toBe(201);
      expect(createdRes.body.code).toBe('GRP-CLOUD');
      expect(auditCreateMock).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'GROUP',
          entityId: 'grp-new',
          action: 'CREATE',
          changedBy: 'EMP-ADMIN-01',
        }),
      });
    });

    it('POST /groups returns 409 when Prisma create throws P2002', async () => {
      frameworkFindUniqueMock.mockResolvedValue({ id: 'fw-1' });
      groupFindUniqueMock.mockResolvedValue(null);
      groupCreateMock.mockRejectedValue(createP2002Error());

      const res = await request(buildApp())
        .post('/api/skill-dashboard/groups')
        .send({
          frameworkId: 'fw-1',
          code: 'GRP-RACE',
          name: 'Group Race',
        });

      expect(res.status).toBe(409);
      expect(res.body.error?.code).toBe('CONFLICT');
      expect(res.body.error?.message)
        .toBe('Capability group code already exists in this framework');
    });

    it('PATCH /groups/:groupId rejects frameworkId change, handles 404/409 and ACTIVATE/DEACTIVATE', async () => {
      const rejectFwChange = await request(buildApp())
        .patch('/api/skill-dashboard/groups/grp-1')
        .send({ frameworkId: 'fw-other', name: 'Hack' });
      expect(rejectFwChange.status).toBe(400);
      expect(rejectFwChange.body.error?.code).toBe('VALIDATION_ERROR');

      const existing = {
        id: 'grp-1',
        frameworkId: 'fw-1',
        code: 'GRP-AI',
        name: 'AI',
        description: null,
        targetLevel: 3,
        status: 'ACTIVE' as const,
        displayOrder: 1,
        createdAt: now,
        updatedAt: now,
      };

      // 404
      groupFindUniqueMock.mockResolvedValueOnce(null);
      const notFound = await request(buildApp())
        .patch('/api/skill-dashboard/groups/missing')
        .send({ name: 'Updated' });
      expect(notFound.status).toBe(404);

      // 409 duplicate code
      groupFindUniqueMock
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce({ id: 'grp-2', code: 'GRP-DATA' });
      const conflict = await request(buildApp())
        .patch('/api/skill-dashboard/groups/grp-1')
        .send({ code: 'grp-data' });
      expect(conflict.status).toBe(409);

      // DEACTIVATE -> ACTIVATE
      groupFindUniqueMock.mockResolvedValueOnce(existing);
      groupUpdateMock.mockResolvedValueOnce({ ...existing, status: 'INACTIVE' });
      const deactRes = await request(buildApp())
        .patch('/api/skill-dashboard/groups/grp-1')
        .send({ status: 'INACTIVE' });
      expect(deactRes.status).toBe(200);
      expect(auditCreateMock).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: 'DEACTIVATE' }),
      });
    });
  });

  describe('SD-11: Skill API', () => {
    it('POST /skills derives frameworkId from parent group, checks uniqueness across framework, logs CREATE', async () => {
      // Missing group -> 404
      groupFindUniqueMock.mockResolvedValueOnce(null);
      const missingGroup = await request(buildApp())
        .post('/api/skill-dashboard/skills')
        .send({ groupId: 'grp-missing', code: 'SKL-01', name: 'Skill 1' });
      expect(missingGroup.status).toBe(404);

      // Duplicate code in framework -> 409
      groupFindUniqueMock.mockResolvedValueOnce({ id: 'grp-1', frameworkId: 'fw-1' });
      skillFindUniqueMock.mockResolvedValueOnce({ id: 'sk-existing' });
      const dupSkill = await request(buildApp())
        .post('/api/skill-dashboard/skills')
        .send({ groupId: 'grp-1', code: 'skl-01', name: 'Skill 1' });
      expect(dupSkill.status).toBe(409);
      expect(dupSkill.body.error?.message).toBe('Skill code already exists in this framework');

      // Success -> 201
      groupFindUniqueMock.mockResolvedValueOnce({ id: 'grp-1', frameworkId: 'fw-1' });
      skillFindUniqueMock.mockResolvedValueOnce(null);
      skillCreateMock.mockResolvedValueOnce({
        id: 'sk-new',
        frameworkId: 'fw-1',
        groupId: 'grp-1',
        code: 'SKL-RAG',
        name: 'RAG Architecture',
        description: null,
        targetLevel: 4,
        status: 'ACTIVE',
        displayOrder: 2,
        createdAt: now,
        updatedAt: now,
      });

      const createdRes = await request(buildApp())
        .post('/api/skill-dashboard/skills')
        .send({
          groupId: 'grp-1',
          code: ' skl-rag ',
          name: 'RAG Architecture',
          targetLevel: 4,
          displayOrder: 2,
        });

      expect(createdRes.status).toBe(201);
      expect(skillCreateMock).toHaveBeenCalledWith({
        data: expect.objectContaining({
          frameworkId: 'fw-1',
          groupId: 'grp-1',
          code: 'SKL-RAG',
        }),
      });
      expect(auditCreateMock).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'SKILL',
          entityId: 'sk-new',
          action: 'CREATE',
          changedBy: 'EMP-ADMIN-01',
        }),
      });
    });

    it('POST /skills returns 409 when Prisma create throws P2002', async () => {
      groupFindUniqueMock.mockResolvedValue({
        id: 'grp-1',
        frameworkId: 'fw-1',
      });
      skillFindUniqueMock.mockResolvedValue(null);
      skillCreateMock.mockRejectedValue(createP2002Error());

      const res = await request(buildApp())
        .post('/api/skill-dashboard/skills')
        .send({
          groupId: 'grp-1',
          code: 'SKL-RACE',
          name: 'Skill Race',
        });

      expect(res.status).toBe(409);
      expect(res.body.error?.code).toBe('CONFLICT');
      expect(res.body.error?.message)
        .toBe('Skill code already exists in this framework');
    });

    it('PATCH /skills/:skillId blocks groupId/frameworkId change, supports ACTIVATE/DEACTIVATE, no DELETE endpoint', async () => {
      const rejectGroupChange = await request(buildApp())
        .patch('/api/skill-dashboard/skills/sk-1')
        .send({ groupId: 'grp-2', name: 'Move Group' });
      expect(rejectGroupChange.status).toBe(400);

      const deleteAttempt = await request(buildApp()).delete('/api/skill-dashboard/skills/sk-1');
      expect(deleteAttempt.status).toBe(404);

      const existing = {
        id: 'sk-1',
        frameworkId: 'fw-1',
        groupId: 'grp-1',
        code: 'SKL-1',
        name: 'Prompting',
        description: null,
        targetLevel: 3,
        status: 'ACTIVE' as const,
        displayOrder: 1,
        createdAt: now,
        updatedAt: now,
      };

      // 404
      skillFindUniqueMock.mockResolvedValueOnce(null);
      const notFound = await request(buildApp())
        .patch('/api/skill-dashboard/skills/missing')
        .send({ name: 'X' });
      expect(notFound.status).toBe(404);

      // 409
      skillFindUniqueMock
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce({ id: 'sk-2', code: 'SKL-DUP' });
      const conflict = await request(buildApp())
        .patch('/api/skill-dashboard/skills/sk-1')
        .send({ code: 'skl-dup' });
      expect(conflict.status).toBe(409);

      // Success DEACTIVATE
      skillFindUniqueMock.mockResolvedValueOnce(existing);
      skillUpdateMock.mockResolvedValueOnce({ ...existing, status: 'INACTIVE' });
      const deactRes = await request(buildApp())
        .patch('/api/skill-dashboard/skills/sk-1')
        .send({ status: 'INACTIVE' });
      expect(deactRes.status).toBe(200);
      expect(auditCreateMock).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'SKILL',
          entityId: 'sk-1',
          action: 'DEACTIVATE',
        }),
      });
    });
  });

  describe('SD-12: Audit History & Transaction Rollback', () => {
    it('GET /audit-logs supports default limit 50, filters, max limit 200, and rejects invalid limit', async () => {
      auditFindManyMock.mockResolvedValue([
        {
          id: 'audit-1',
          entityType: 'GROUP',
          entityId: 'grp-1',
          action: 'UPDATE',
          year: null,
          quarter: null,
          beforeData: { targetLevel: 2 },
          afterData: { targetLevel: 3 },
          changedBy: 'EMP-ADMIN-01',
          changedAt: now,
        },
      ]);

      const defaultRes = await request(buildApp()).get('/api/skill-dashboard/audit-logs');
      expect(defaultRes.status).toBe(200);
      expect(Array.isArray(defaultRes.body)).toBe(true);
      expect(auditFindManyMock).toHaveBeenCalledWith({
        where: {},
        orderBy: [{ changedAt: 'desc' }],
        take: 50,
      });

      const filteredRes = await request(buildApp()).get(
        '/api/skill-dashboard/audit-logs?entityType=ASSESSMENT&entityId=ass-1&year=2026&quarter=Q1&limit=200',
      );
      expect(filteredRes.status).toBe(200);
      expect(auditFindManyMock).toHaveBeenLastCalledWith({
        where: {
          entityType: 'ASSESSMENT',
          entityId: 'ass-1',
          year: 2026,
          quarter: 'Q1',
        },
        orderBy: [{ changedAt: 'desc' }],
        take: 200,
      });

      const invalidLimitOver = await request(buildApp()).get('/api/skill-dashboard/audit-logs?limit=201');
      expect(invalidLimitOver.status).toBe(400);

      const invalidLimitZero = await request(buildApp()).get('/api/skill-dashboard/audit-logs?limit=0');
      expect(invalidLimitZero.status).toBe(400);
    });

    it('rejects empty PATCH bodies with 400 VALIDATION_ERROR', async () => {
      const app = buildApp();
      expect((await request(app).patch('/api/skill-dashboard/frameworks/fw-1').send({})).status).toBe(400);
      expect((await request(app).patch('/api/skill-dashboard/groups/grp-1').send({})).status).toBe(400);
      expect((await request(app).patch('/api/skill-dashboard/skills/sk-1').send({})).status).toBe(400);
    });

    it('propagates failure and aborts transaction if audit log write fails', async () => {
      frameworkFindUniqueMock.mockResolvedValue(null);
      frameworkCreateMock.mockResolvedValue({
        id: 'fw-tx',
        code: 'FW-TX',
        name: 'TX Test',
        description: null,
        version: null,
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      });
      auditCreateMock.mockRejectedValueOnce(new Error('Audit write failed'));

      const res = await request(buildApp())
        .post('/api/skill-dashboard/frameworks')
        .send({ code: 'FW-TX', name: 'TX Test' });

      expect(res.status).toBe(500);
      expect(transactionMock).toHaveBeenCalledTimes(1);
    });
  });
});

let _mockUser: { sub: string; role: string } | null = { sub: 'admin-1', role: 'Admin' };

const findUniqueGroupMock = jest.fn();
const findManySkillsMock = jest.fn();
const findUniqueSkillMock = jest.fn();
const findManyAssessmentsMock = jest.fn();
const findManyPeriodLocksMock = jest.fn();
const findManyGroupMembersMock = jest.fn();
const createManyGroupMembersMock = jest.fn();
const deleteManyGroupMembersMock = jest.fn();
const findManyEmployeesMock = jest.fn();

jest.mock('../db', () => ({
  __esModule: true,
  default: {
    capabilityGroup: {
      findUnique: (...args: unknown[]) => findUniqueGroupMock(...args),
    },
    skill: {
      findMany: (...args: unknown[]) => findManySkillsMock(...args),
      findUnique: (...args: unknown[]) => findUniqueSkillMock(...args),
    },
    skillAssessment: {
      findMany: (...args: unknown[]) => findManyAssessmentsMock(...args),
    },
    skillPeriodLock: {
      findMany: (...args: unknown[]) => findManyPeriodLocksMock(...args),
    },
    employeeCapabilityGroup: {
      findMany: (...args: unknown[]) => findManyGroupMembersMock(...args),
      createMany: (...args: unknown[]) => createManyGroupMembersMock(...args),
      deleteMany: (...args: unknown[]) => deleteManyGroupMembersMock(...args),
    },
    employee: {
      findMany: (...args: unknown[]) => findManyEmployeesMock(...args),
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

describe('SD-18 & SD-19: Group Detail & Skill Detail APIs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'admin-1', role: 'Admin' };
    findUniqueGroupMock.mockResolvedValue(null);
    findManySkillsMock.mockResolvedValue([]);
    findUniqueSkillMock.mockResolvedValue(null);
    findManyAssessmentsMock.mockResolvedValue([]);
    findManyPeriodLocksMock.mockResolvedValue([]);
    findManyGroupMembersMock.mockResolvedValue([]);
    createManyGroupMembersMock.mockResolvedValue({ count: 0 });
    deleteManyGroupMembersMock.mockResolvedValue({ count: 0 });
    findManyEmployeesMock.mockResolvedValue([]);
  });

  describe('RBAC & Validation', () => {
    it('returns 401 when unauthenticated and 403 for disallowed roles', async () => {
      const app = buildApp();

      _mockUser = null;
      const unauthRes = await request(app).get('/api/skill-dashboard/groups/grp-1?year=2026&quarter=Q1');
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.error?.code).toBe('UNAUTHORIZED');

      _mockUser = { sub: 'emp-1', role: 'Employee' };
      const forbiddenRes = await request(app).get('/api/skill-dashboard/skills/sk-1?year=2026&quarter=Q1');
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.error?.code).toBe('FORBIDDEN');
    });

    it('returns 400 when year or quarter query is missing or invalid', async () => {
      const app = buildApp();

      const missingQuery = await request(app).get('/api/skill-dashboard/groups/grp-1');
      expect(missingQuery.status).toBe(400);
      expect(missingQuery.body.error?.code).toBe('VALIDATION_ERROR');

      const invalidQuarter = await request(app).get('/api/skill-dashboard/skills/sk-1?year=2026&quarter=Q9');
      expect(invalidQuarter.status).toBe(400);
      expect(invalidQuarter.body.error?.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('SD-18: GET /api/skill-dashboard/groups/:groupId', () => {
    it('returns 404 when capability group does not exist', async () => {
      findUniqueGroupMock.mockResolvedValue(null);

      const res = await request(buildApp()).get('/api/skill-dashboard/groups/missing-grp?year=2026&quarter=Q1');

      expect(res.status).toBe(404);
      expect(res.body.error?.code).toBe('NOT_FOUND');
    });

    it('returns metadata, target fallback, levelDistribution, active skills, and employee matrix without dividing by null cells', async () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      const updatedAt = new Date('2026-01-05T00:00:00.000Z');
      const t1 = new Date('2026-03-10T09:00:00.000Z');
      const t2 = new Date('2026-03-18T14:30:00.000Z');

      findUniqueGroupMock.mockResolvedValue({
        id: 'grp-arch',
        frameworkId: 'fw-1',
        code: 'GRP-ARCH',
        name: 'Solution Architecture',
        description: 'Cloud & architecture',
        targetLevel: null, // tests fallback to average of active skills: (4 + 2 + 3) / 3 = 3
        status: 'ACTIVE',
        displayOrder: 4,
        createdAt,
        updatedAt,
      });

      findManySkillsMock.mockResolvedValue([
        {
          id: 'sk-1',
          groupId: 'grp-arch',
          code: 'SK-1',
          name: 'Cloud Architecture',
          description: null,
          targetLevel: 4,
          status: 'ACTIVE',
          displayOrder: 1,
          createdAt,
          updatedAt,
        },
        {
          id: 'sk-2',
          groupId: 'grp-arch',
          code: 'SK-2',
          name: 'System Design',
          description: null,
          targetLevel: 2,
          status: 'ACTIVE',
          displayOrder: 2,
          createdAt,
          updatedAt,
        },
        {
          id: 'sk-3',
          groupId: 'grp-arch',
          code: 'SK-3',
          name: 'Security Design',
          description: null,
          targetLevel: 3,
          status: 'ACTIVE',
          displayOrder: 3,
          createdAt,
          updatedAt,
        },
      ]);

      // Alice: sk-1 = 4, sk-2 = 2, sk-3 = null -> averageLevel MUST be (4 + 2) / 2 = 3 (NOT 2!)
      // Bob:   sk-1 = 2, sk-2 = null, sk-3 = null -> averageLevel = 2
      // Skill actuals: sk-1 = (4+2)/2 = 3, sk-2 = 2, sk-3 = null (excluded) -> groupActual = (3+2)/2 = 2.5
      findManyAssessmentsMock.mockResolvedValue([
        {
          id: 'as-1',
          employeeId: 'emp-2',
          skillId: 'sk-1',
          year: 2026,
          quarter: 'Q1',
          level: 2,
          assessedAt: t1,
          employee: { id: 'emp-2', fullName: 'Bob Tran', jobTitle: 'Backend Engineer' },
        },
        {
          id: 'as-2',
          employeeId: 'emp-1',
          skillId: 'sk-1',
          year: 2026,
          quarter: 'Q1',
          level: 4,
          assessedAt: t1,
          employee: { id: 'emp-1', fullName: 'Alice Nguyen', jobTitle: 'Principal Architect' },
        },
        {
          id: 'as-3',
          employeeId: 'emp-1',
          skillId: 'sk-2',
          year: 2026,
          quarter: 'Q1',
          level: 2,
          assessedAt: t2,
          employee: { id: 'emp-1', fullName: 'Alice Nguyen', jobTitle: 'Principal Architect' },
        },
      ]);

      _mockUser = { sub: 'pmo-1', role: 'PMO' };
      const res = await request(buildApp()).get('/api/skill-dashboard/groups/grp-arch?year=2026&quarter=Q1');

      expect(res.status).toBe(200);
      expect(res.body.period).toEqual({ year: 2026, quarter: 'Q1' });
      expect(res.body.group).toEqual({
        id: 'grp-arch',
        frameworkId: 'fw-1',
        code: 'GRP-ARCH',
        name: 'Solution Architecture',
        description: 'Cloud & architecture',
        targetLevel: 3,
        status: 'ACTIVE',
        displayOrder: 4,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString(),
        period: { year: 2026, quarter: 'Q1' },
        actualLevel: 2.5,
        gap: -0.5,
        employeeCount: 2,
        lastAssessmentAt: t2.toISOString(),
        lastUpdatedAt: t2.toISOString(),
        lastUpdatedBy: null,
        lastUpdatedByRole: null,
        activeSkillCount: 3,
        inactiveSkillCount: 0,
      });

      expect(res.body.levelDistribution).toEqual([
        { level: 0, count: 0 },
        { level: 1, count: 0 },
        { level: 2, count: 2 },
        { level: 3, count: 0 },
        { level: 4, count: 1 },
        { level: 5, count: 0 },
      ]);

      expect(res.body.skills).toHaveLength(3);
      expect(res.body.employees).toEqual([
        {
          employee: { id: 'emp-1', fullName: 'Alice Nguyen', jobTitle: 'Principal Architect' },
          skills: [
            { skillId: 'sk-1', level: 4, assessmentId: 'as-2' },
            { skillId: 'sk-2', level: 2, assessmentId: 'as-3' },
            { skillId: 'sk-3', level: null, assessmentId: null },
          ],
          averageLevel: 3,
        },
        {
          employee: { id: 'emp-2', fullName: 'Bob Tran', jobTitle: 'Backend Engineer' },
          skills: [
            { skillId: 'sk-1', level: 2, assessmentId: 'as-1' },
            { skillId: 'sk-2', level: null, assessmentId: null },
            { skillId: 'sk-3', level: null, assessmentId: null },
          ],
          averageLevel: 2,
        },
      ]);
    });

    it('includes assigned unassessed group members in the matrix with null levels and averageLevel null', async () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      findUniqueGroupMock.mockResolvedValue({
        id: 'grp-mvp',
        frameworkId: 'fw-1',
        code: 'GRP-MVP',
        name: 'MVP Delivery',
        description: null,
        targetLevel: 3,
        status: 'ACTIVE',
        displayOrder: 5,
        createdAt,
        updatedAt: createdAt,
      });
      findManySkillsMock.mockResolvedValue([
        {
          id: 'sk-mvp-1',
          groupId: 'grp-mvp',
          code: 'SK-MVP-1',
          name: 'Rapid Prototyping',
          description: null,
          targetLevel: 3,
          status: 'ACTIVE',
          displayOrder: 1,
          createdAt,
          updatedAt: createdAt,
        },
      ]);
      findManyAssessmentsMock.mockResolvedValue([]);
      findManyGroupMembersMock.mockResolvedValue([
        {
          employeeId: 'emp-unassessed',
          groupId: 'grp-mvp',
          employee: { id: 'emp-unassessed', fullName: 'Charlie Le', jobTitle: 'Engineer' },
        },
      ]);

      const res = await request(buildApp()).get('/api/skill-dashboard/groups/grp-mvp?year=2026&quarter=Q2');

      expect(res.status).toBe(200);
      expect(res.body.group.employeeCount).toBe(0); // KPI still counts only assessed employees
      expect(res.body.employees).toEqual([
        {
          employee: { id: 'emp-unassessed', fullName: 'Charlie Le', jobTitle: 'Engineer' },
          skills: [{ skillId: 'sk-mvp-1', level: null, assessmentId: null }],
          averageLevel: null,
        },
      ]);
    });

    it('handles unassessed group cleanly with null metrics and empty employee matrix', async () => {
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      findUniqueGroupMock.mockResolvedValue({
        id: 'grp-mvp',
        frameworkId: 'fw-1',
        code: 'GRP-MVP',
        name: 'MVP Delivery',
        description: null,
        targetLevel: 3,
        status: 'ACTIVE',
        displayOrder: 5,
        createdAt,
        updatedAt: createdAt,
      });
      findManySkillsMock.mockResolvedValue([]);

      const res = await request(buildApp()).get('/api/skill-dashboard/groups/grp-mvp?year=2026&quarter=Q2');

      expect(res.status).toBe(200);
      expect(res.body.group).toMatchObject({
        id: 'grp-mvp',
        targetLevel: 3,
        actualLevel: null,
        gap: null,
        employeeCount: 0,
        lastAssessmentAt: null,
        activeSkillCount: 0,
      });
      expect(res.body.employees).toEqual([]);
      expect(findManyAssessmentsMock).not.toHaveBeenCalled();
    });
  });

  describe('SD-19: GET /api/skill-dashboard/skills/:skillId', () => {
    it('returns 404 when skill does not exist', async () => {
      findUniqueSkillMock.mockResolvedValue(null);

      const res = await request(buildApp()).get('/api/skill-dashboard/skills/missing-sk?year=2026&quarter=Q1');

      expect(res.status).toBe(404);
      expect(res.body.error?.code).toBe('NOT_FOUND');
    });

    it('returns metrics, levelDistribution, assessments with notes, and quarterlyHistory for ACTIVE skill', async () => {
      const createdAt = new Date('2025-10-01T00:00:00.000Z');
      const updatedAt = new Date('2026-01-05T00:00:00.000Z');
      const tQ1a = new Date('2026-03-10T08:00:00.000Z');
      const tQ1b = new Date('2026-03-15T10:00:00.000Z');
      const tQ4 = new Date('2025-12-20T09:00:00.000Z');

      findUniqueSkillMock.mockResolvedValue({
        id: 'sk-rag',
        groupId: 'grp-ai',
        code: 'SKL-AI-02',
        name: 'RAG Architecture',
        description: 'Hybrid retrieval pipelines',
        targetLevel: 4,
        status: 'ACTIVE',
        displayOrder: 2,
        createdAt,
        updatedAt,
        group: {
          id: 'grp-ai',
          code: 'GRP-AI',
          name: 'Agentic AI & FDE',
        },
      });

      // 1st call: periodAssessments; 2nd call: allSkillAssessments
      findManyAssessmentsMock
        .mockResolvedValueOnce([
          {
            id: 'as-1',
            employeeId: 'emp-1',
            skillId: 'sk-rag',
            year: 2026,
            quarter: 'Q1',
            level: 3,
            note: 'Strong reranker tuning.',
            assessedBy: 'DEMO-PMO',
            assessedAt: tQ1a,
            createdAt: tQ1a,
            updatedAt: tQ1a,
            employee: { id: 'emp-1', fullName: 'Alice Nguyen', jobTitle: 'Senior AI Engineer' },
          },
          {
            id: 'as-2',
            employeeId: 'emp-2',
            skillId: 'sk-rag',
            year: 2026,
            quarter: 'Q1',
            level: 5,
            note: null,
            assessedBy: 'DEMO-ADMIN',
            assessedAt: tQ1b,
            createdAt: tQ1b,
            updatedAt: tQ1b,
            employee: { id: 'emp-2', fullName: 'Bob Tran', jobTitle: 'Staff Engineer' },
          },
        ])
        .mockResolvedValueOnce([
          { employeeId: 'emp-1', year: 2025, quarter: 'Q4', level: 2, targetLevelSnapshot: 3, assessedAt: tQ4 },
          { employeeId: 'emp-1', year: 2026, quarter: 'Q1', level: 3, targetLevelSnapshot: 4, assessedAt: tQ1a },
          { employeeId: 'emp-2', year: 2026, quarter: 'Q1', level: 5, targetLevelSnapshot: 4, assessedAt: tQ1b },
        ]);

      findManyPeriodLocksMock.mockResolvedValue([
        { year: 2025, quarter: 'Q4', isLocked: true },
        { year: 2026, quarter: 'Q1', isLocked: false },
      ]);

      const res = await request(buildApp()).get('/api/skill-dashboard/skills/sk-rag?year=2026&quarter=Q1');

      expect(res.status).toBe(200);
      expect(res.body.period).toEqual({ year: 2026, quarter: 'Q1' });
      expect(res.body.group).toEqual({ id: 'grp-ai', code: 'GRP-AI', name: 'Agentic AI & FDE' });
      expect(res.body.metrics).toEqual({
        targetLevel: 4,
        actualLevel: 4,
        gap: 0,
        employeeCount: 2,
        lastAssessmentAt: tQ1b.toISOString(),
      });
      expect(res.body.levelDistribution).toEqual([
        { level: 0, count: 0 },
        { level: 1, count: 0 },
        { level: 2, count: 0 },
        { level: 3, count: 1 },
        { level: 4, count: 0 },
        { level: 5, count: 1 },
      ]);
      expect(res.body.assessments).toHaveLength(2);
      expect(res.body.assessments[0]).toMatchObject({
        id: 'as-1',
        level: 3,
        note: 'Strong reranker tuning.',
        employee: { id: 'emp-1', fullName: 'Alice Nguyen', jobTitle: 'Senior AI Engineer' },
      });
      expect(res.body.quarterlyHistory).toEqual([
        {
          period: { year: 2026, quarter: 'Q1' },
          targetLevel: 4,
          actualLevel: 4,
          gap: 0,
          employeeCount: 2,
          isLocked: false,
        },
        {
          period: { year: 2025, quarter: 'Q4' },
          targetLevel: 3,
          actualLevel: 2,
          gap: -1,
          employeeCount: 1,
          isLocked: true,
        },
      ]);
    });

    it('uses historical targetLevelSnapshot for metrics.targetLevel and metrics.gap to stay consistent with quarterlyHistory', async () => {
      const createdAt = new Date('2025-10-01T00:00:00.000Z');
      const tQ1 = new Date('2026-03-10T08:00:00.000Z');

      findUniqueSkillMock.mockResolvedValue({
        id: 'sk-rag',
        groupId: 'grp-ai',
        code: 'SKL-AI-02',
        name: 'RAG Architecture',
        description: null,
        targetLevel: 4,
        status: 'ACTIVE',
        displayOrder: 2,
        createdAt,
        updatedAt: createdAt,
        group: { id: 'grp-ai', code: 'GRP-AI', name: 'Agentic AI & FDE' },
      });

      findManyAssessmentsMock
        .mockResolvedValueOnce([
          {
            id: 'as-q1',
            employeeId: 'emp-1',
            skillId: 'sk-rag',
            year: 2026,
            quarter: 'Q1',
            level: 2,
            targetLevelSnapshot: 3,
            note: null,
            assessedBy: 'DEMO-ADMIN',
            assessedAt: tQ1,
            createdAt: tQ1,
            updatedAt: tQ1,
            employee: { id: 'emp-1', fullName: 'Alice Nguyen', jobTitle: 'Engineer' },
          },
        ])
        .mockResolvedValueOnce([
          { employeeId: 'emp-1', year: 2026, quarter: 'Q1', level: 2, targetLevelSnapshot: 3, assessedAt: tQ1 },
        ]);
      findManyPeriodLocksMock.mockResolvedValue([{ year: 2026, quarter: 'Q1', isLocked: true }]);

      const res = await request(buildApp()).get('/api/skill-dashboard/skills/sk-rag?year=2026&quarter=Q1');

      expect(res.status).toBe(200);
      expect(res.body.metrics.targetLevel).toBe(3);
      expect(res.body.metrics.gap).toBe(-1);
      expect(res.body.quarterlyHistory[0].targetLevel).toBe(3);
    });

    it('remains readable and returns full quarterlyHistory when skill.status is INACTIVE', async () => {
      const createdAt = new Date('2025-01-01T00:00:00.000Z');
      const updatedAt = new Date('2026-01-01T00:00:00.000Z');
      const tQ4 = new Date('2025-12-15T10:00:00.000Z');

      findUniqueSkillMock.mockResolvedValue({
        id: 'sk-legacy',
        groupId: 'grp-ai',
        code: 'SKL-AI-OLD',
        name: 'Legacy Dialogflow v1',
        description: 'Deprecated',
        targetLevel: 2,
        status: 'INACTIVE',
        displayOrder: 9,
        createdAt,
        updatedAt,
        group: {
          id: 'grp-ai',
          code: 'GRP-AI',
          name: 'Agentic AI & FDE',
        },
      });

      // Selected quarter (2026 Q1) has no assessments, but 2025 Q4 has historical assessments
      findManyAssessmentsMock
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { employeeId: 'emp-1', year: 2025, quarter: 'Q4', level: 2, targetLevelSnapshot: null, assessedAt: tQ4 },
          { employeeId: 'emp-2', year: 2025, quarter: 'Q4', level: 3, targetLevelSnapshot: null, assessedAt: tQ4 },
        ]);

      findManyPeriodLocksMock.mockResolvedValue([
        { year: 2025, quarter: 'Q4', isLocked: true },
      ]);

      const res = await request(buildApp()).get('/api/skill-dashboard/skills/sk-legacy?year=2026&quarter=Q1');

      expect(res.status).toBe(200);
      expect(res.body.skill.status).toBe('INACTIVE');
      expect(res.body.metrics).toEqual({
        targetLevel: 2,
        actualLevel: null,
        gap: null,
        employeeCount: 0,
        lastAssessmentAt: null,
      });
      expect(res.body.assessments).toEqual([]);
      expect(res.body.quarterlyHistory).toEqual([
        {
          period: { year: 2025, quarter: 'Q4' },
          targetLevel: 2, // falls back to skill.targetLevel when targetLevelSnapshot is null
          actualLevel: 2.5,
          gap: 0.5,
          employeeCount: 2,
          isLocked: true,
        },
      ]);
    });
  });

  describe('Group Membership APIs (Mục 2.2 & Mục 4)', () => {
    it('GET /employees/group-memberships groups groupIds by employeeId', async () => {
      findManyGroupMembersMock.mockResolvedValue([
        { employeeId: 'emp-1', groupId: 'grp-ai' },
        { employeeId: 'emp-1', groupId: 'grp-data' },
        { employeeId: 'emp-2', groupId: 'grp-swe' },
      ]);

      const res = await request(buildApp()).get('/api/skill-dashboard/employees/group-memberships');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { employeeId: 'emp-1', groupIds: ['grp-ai', 'grp-data'] },
        { employeeId: 'emp-2', groupIds: ['grp-swe'] },
      ]);
    });

    it('POST /groups/:groupId/members assigns employees and returns updated members list', async () => {
      findUniqueGroupMock.mockResolvedValue({ id: 'grp-ai' });
      findManyEmployeesMock.mockResolvedValue([{ id: 'emp-1' }, { id: 'emp-2' }]);
      createManyGroupMembersMock.mockResolvedValue({ count: 2 });
      findManyGroupMembersMock.mockResolvedValue([
        { employee: { id: 'emp-1', fullName: 'Alice Nguyen', jobTitle: 'AI Engineer' } },
        { employee: { id: 'emp-2', fullName: 'Bob Tran', jobTitle: 'Engineer' } },
      ]);

      const res = await request(buildApp())
        .post('/api/skill-dashboard/groups/grp-ai/members')
        .send({ employeeIds: ['emp-1', 'emp-2'] });

      expect(res.status).toBe(201);
      expect(createManyGroupMembersMock).toHaveBeenCalledWith(
        expect.objectContaining({ skipDuplicates: true }),
      );
      expect(res.body).toEqual({
        groupId: 'grp-ai',
        members: [
          { id: 'emp-1', fullName: 'Alice Nguyen', jobTitle: 'AI Engineer' },
          { id: 'emp-2', fullName: 'Bob Tran', jobTitle: 'Engineer' },
        ],
      });
    });

    it('DELETE /groups/:groupId/members/:employeeId removes membership or returns 404', async () => {
      findUniqueGroupMock.mockResolvedValue({ id: 'grp-ai' });
      deleteManyGroupMembersMock.mockResolvedValueOnce({ count: 1 });

      const okRes = await request(buildApp()).delete('/api/skill-dashboard/groups/grp-ai/members/emp-1');
      expect(okRes.status).toBe(200);
      expect(okRes.body).toEqual({ removed: true, groupId: 'grp-ai', employeeId: 'emp-1' });

      deleteManyGroupMembersMock.mockResolvedValueOnce({ count: 0 });
      const missingRes = await request(buildApp()).delete('/api/skill-dashboard/groups/grp-ai/members/emp-999');
      expect(missingRes.status).toBe(404);
    });
  });
});


jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    employee: { findUnique: jest.fn() },
    project: { findMany: jest.fn(), findUnique: jest.fn() },
    actionItem: { create: jest.fn().mockResolvedValue({ id: 'ACT1' }) },
    raidItem: { create: jest.fn().mockResolvedValue({ id: 'RAID1' }) },
    milestone: { create: jest.fn().mockResolvedValue({ id: 'MS1' }) },
    budget: { create: jest.fn().mockResolvedValue({ id: 'B1' }) },
    logwork: { findMany: jest.fn().mockResolvedValue([]) },
    weeklyReport: { findFirst: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue({ id: 'WR1' }) },
    config: { findUnique: jest.fn().mockResolvedValue(null) },
    allocClaim: { update: jest.fn().mockResolvedValue({ id: 'CLM1' }) },
  },
}));
jest.mock('../src/services/emailService', () => ({ sendEmail: jest.fn().mockResolvedValue({}) }));

import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import prisma from '../src/db';
import { JWT_SECRET, requireAuth, requireRole, getPmScope, getRelationPmScope, getPmProjectIds } from '../src/middleware/auth';
import projects from '../src/routes/projects';
import actions from '../src/routes/actions';
import raid from '../src/routes/raid';
import milestones from '../src/routes/milestones';
import finance from '../src/routes/finance';
import logwork from '../src/routes/logwork';
import allocations from '../src/routes/allocations';
import { errorHandler } from '../src/middleware/errorHandler';

function app() {
  const server = express();
  server.use(express.json(), cookieParser());
  server.get('/guard', requireAuth, requireRole('PM'), (_req, res) => res.sendStatus(204));
  server.get('/admin', requireAuth, requireRole('Admin'), (_req, res) => res.sendStatus(204));
  server.use('/api/projects', projects);
  server.use('/api/actions', actions);
  server.use('/api/raid', raid);
  server.use('/api/milestones', milestones);
  server.use('/api/logwork', logwork);
  server.use('/api/allocations', allocations);
  server.use('/api', finance);
  server.use(errorHandler);
  return server;
}

function cookie(role: string) {
  return `lumina2_session=${jwt.sign({ sub: 'EMP1', role }, JWT_SECRET)}`;
}

beforeEach(() => {
  jest.clearAllMocks();
  // Budget ownership is now checked inside its business transaction.
  (prisma as any).$transaction = jest.fn(async fn => fn(prisma));
  (prisma.project.findMany as jest.Mock).mockResolvedValue([]);
});

it.each(['PM', 'Project Manager'])('allows %s to use PM endpoints and scopes project reads', async role => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', role });
  expect((await request(app()).get('/guard').set('Cookie', cookie(role))).status).toBe(204);
  expect((await request(app()).get('/api/projects').set('Cookie', cookie(role))).status).toBe(200);
  expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { pmId: 'EMP1' } }));
});

it.each(['PM', 'Project Manager'])('scopes direct, related and project ID filters for %s', async role => {
  const req = { user: { sub: 'EMP1', role } };
  expect(getPmScope(req)).toEqual({ pmId: 'EMP1' });
  expect(getRelationPmScope(req)).toEqual({ project: { pmId: 'EMP1' } });
  (prisma.project.findMany as jest.Mock).mockResolvedValue([{ id: 'PRJ1' }]);
  expect(await getPmProjectIds(req)).toEqual(['PRJ1']);
});

it('denies another PM project when the DB stores the UI role name', async () => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', role: 'Project Manager' });
  (prisma.project.findUnique as jest.Mock).mockResolvedValue({ id: 'PRJ2', pmId: 'EMP2' });
  const res = await request(app()).patch('/api/projects/PRJ2').set('Cookie', cookie('Project Manager')).send({ name: 'Changed' });
  expect(res.status).toBe(403);
});

it('uses the current DB role after an Admin is demoted, even with an old JWT', async () => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', role: 'Employee' });
  expect((await request(app()).get('/admin').set('Cookie', cookie('Admin'))).status).toBe(403);
});

it('rejects a session whose employee no longer exists', async () => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue(null);
  expect((await request(app()).get('/guard').set('Cookie', cookie('PM'))).status).toBe(401);
});

it.each([
  ['/api/actions', { projectId: 'PRJ2', title: 'Action' }],
  ['/api/raid', { projectId: 'PRJ2', raidType: 'Risk', description: 'Risk' }],
  ['/api/milestones', { projectId: 'PRJ2', deliverableName: 'Milestone' }],
  ['/api/budgets/submit', { projectId: 'PRJ2', requestToId: 'EMP2', note: 'Budget' }],
  ['/api/projects/PRJ2/weekly-reports/send', { weekReport: '2026W41' }],
])('rejects PM mutations on another project at %s', async (path, body) => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', role: 'Project Manager' });
  (prisma.project.findUnique as jest.Mock).mockResolvedValue({ id: 'PRJ2', pmId: 'EMP2', name: 'Other' });
  const res = await request(app()).post(path as string).set('Cookie', cookie('Project Manager')).send(body);
  expect(res.status).toBe(403);
  expect(prisma.actionItem.create).not.toHaveBeenCalled();
  expect(prisma.raidItem.create).not.toHaveBeenCalled();
  expect(prisma.milestone.create).not.toHaveBeenCalled();
  expect(prisma.budget.create).not.toHaveBeenCalled();
});

it('does not allow an Employee to query another employee logwork by ID', async () => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', role: 'Employee' });
  const res = await request(app()).get('/api/logwork?employeeId=EMP2').set('Cookie', cookie('Employee'));
  expect(res.status).toBe(403);
  expect(prisma.logwork.findMany).not.toHaveBeenCalled();
});

it('records successful weekly submission against the authenticated employee FK', async () => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', role: 'Project Manager' });
  (prisma.project.findUnique as jest.Mock).mockResolvedValue({ id: 'PRJ1', pmId: 'EMP1', name: 'Own' });
  const res = await request(app()).post('/api/projects/PRJ1/weekly-reports/send').set('Cookie', cookie('Project Manager')).send({ weekReport: '2026W41' });
  expect(res.status).toBe(200);
  expect(prisma.weeklyReport.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ pmId: 'EMP1' }) }));
});

it('requires PMO/Admin to approve claims; a PM cannot approve their own request', async () => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', role: 'Project Manager' });
  const res = await request(app()).patch('/api/allocations/claims/CLM1').set('Cookie', cookie('Project Manager')).send({ status: 'Approved' });
  expect(res.status).toBe(403);
  expect(prisma.allocClaim.update).not.toHaveBeenCalled();
});

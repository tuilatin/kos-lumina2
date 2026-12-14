jest.mock('../src/db', () => ({ __esModule: true, default: {
  $transaction: jest.fn(), employee: { findUnique: jest.fn() }, project: { findUnique: jest.fn() },
  budget: { create: jest.fn(), findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
  allocation: { findMany: jest.fn() }, notification: { upsert: jest.fn() }, pushSubscription: { findMany: jest.fn() },
} }));
jest.mock('../src/services/emailService', () => ({ sendEmail: jest.fn().mockResolvedValue({}) }));
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import prisma from '../src/db';
import { config } from '../src/config';
import finance from '../src/routes/finance';
import { errorHandler } from '../src/middleware/errorHandler';
import { sendEmail } from '../src/services/emailService';

const server = express(); server.use(express.json(), cookieParser()); server.use('/api', finance); server.use(errorHandler);
const cookie = (id: string) => `lumina2_session=${jwt.sign({ sub: id, role: 'Admin' }, config.auth.jwtSecret)}`;
let budget: any;
let employees: Record<string, any>;
beforeEach(() => {
  jest.clearAllMocks();
  employees = {
    PM1: { id: 'PM1', role: 'Project Manager', fullName: 'PM', email: 'pm@example.test', endDate: null },
    A1: { id: 'A1', role: 'Admin', fullName: 'Admin', email: 'admin@example.test', endDate: null },
    PMO1: { id: 'PMO1', role: 'PMO', fullName: 'PMO', email: 'pmo@example.test', endDate: null },
    E1: { id: 'E1', role: 'Employee', fullName: 'Employee', email: 'employee@example.test', endDate: null },
  };
  budget = { id: 'B1', projectId: 'P1', requestById: 'PM1', requestToId: 'A1', status: 'SUBMITTED',
    project: { id: 'P1', name: 'Project', pmId: 'PM1' }, requestBy: employees.PM1, approvedBy: employees.A1 };
  (prisma.$transaction as jest.Mock).mockImplementation(async fn => fn(prisma));
  (prisma.employee.findUnique as jest.Mock).mockImplementation(async ({ where }) => employees[where.id] ?? null);
  (prisma.project.findUnique as jest.Mock).mockImplementation(async () => budget.project);
  (prisma.budget.findUnique as jest.Mock).mockImplementation(async () => budget);
  (prisma.budget.findUniqueOrThrow as jest.Mock).mockImplementation(async () => budget);
  (prisma.budget.create as jest.Mock).mockImplementation(async ({ data }) => { budget = { ...budget, ...data }; return budget; });
  (prisma.budget.update as jest.Mock).mockImplementation(async ({ data }) => { Object.assign(budget, data); return budget; });
  (prisma.budget.updateMany as jest.Mock).mockImplementation(async ({ data }) => { Object.assign(budget, data); return { count: 1 }; });
  (prisma.allocation.findMany as jest.Mock).mockResolvedValue([]);
  (prisma.pushSubscription.findMany as jest.Mock).mockResolvedValue([]);
  (prisma.notification.upsert as jest.Mock).mockResolvedValue({ id: 'N1' });
});
it('requires a session', async () => {
  expect((await request(server).post('/api/budgets/submit').send({ projectId: 'P1', requestToId: 'A1' })).status).toBe(401);
});
it('submits with the session requester and queues instead of sending directly', async () => {
  const result = await request(server).post('/api/budgets/submit').set('Cookie', cookie('PM1'))
    .send({ projectId: 'P1', requestToId: 'A1', requestById: 'ATTACKER', recipientIds: ['E1'] });
  expect(result.status).toBe(201); expect(result.body.requestById).toBe('PM1');
  expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ recipientId: 'A1', type: 'BUDGET_SUBMITTED' }) }));
  expect(sendEmail).not.toHaveBeenCalled();
});
it('rejects another PM project without recording notifications', async () => {
  budget.project.pmId = 'OTHER';
  expect((await request(server).post('/api/budgets/submit').set('Cookie', cookie('PM1')).send({ projectId: 'P1', requestToId: 'A1' })).status).toBe(403);
  expect(prisma.budget.create).not.toHaveBeenCalled(); expect(prisma.notification.upsert).not.toHaveBeenCalled();
});
it.each(['E1', 'PM1'])('denies review by %s using the current DB role despite an old Admin JWT', async id => {
  expect((await request(server).post('/api/budgets/B1/approve').set('Cookie', cookie(id)).send({})).status).toBe(403);
});
it.each(['A1', 'PMO1'])('allows %s to review with the existing response contract', async id => {
  const result = await request(server).post('/api/budgets/B1/approve').set('Cookie', cookie(id)).send({ note: 'Approved' });
  expect(result.status).toBe(200); expect(result.body).toMatchObject({ id: 'B1', status: 'APPROVED', approvedById: id });
  expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ recipientId: 'PM1', type: 'BUDGET_APPROVED' }) }));
  expect(sendEmail).not.toHaveBeenCalled();
});
it('does not notify a requester twice for decision replay', async () => {
  await request(server).post('/api/budgets/B1/reject').set('Cookie', cookie('A1')).send({}).expect(200);
  await request(server).post('/api/budgets/B1/reject').set('Cookie', cookie('A1')).send({}).expect(200);
  expect(prisma.notification.upsert).toHaveBeenCalledTimes(1);
});
it('returns structured 409 for an opposite decision', async () => {
  budget.status = 'REJECTED';
  const result = await request(server).post('/api/budgets/B1/approve').set('Cookie', cookie('A1')).send({});
  expect(result.status).toBe(409); expect(result.body.error.code).toBe('CONFLICT');
});
it.each([['E1', 400], ['MISSING', 404]] as const)('rejects approver %s with %i', async (id, status) => {
  expect((await request(server).post('/api/budgets/submit').set('Cookie', cookie('PM1')).send({ projectId: 'P1', requestToId: id })).status).toBe(status);
  expect(prisma.budget.create).not.toHaveBeenCalled();
});

jest.mock('../src/db', () => ({ __esModule: true, default: {
  $transaction: jest.fn(), employee: { findUnique: jest.fn() }, project: { findUnique: jest.fn(), findMany: jest.fn() },
  allocClaim: { create: jest.fn(), findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), updateMany: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  notification: { upsert: jest.fn() }, pushSubscription: { findMany: jest.fn() },
} }));
jest.mock('../src/services/emailService', () => ({ sendEmail: jest.fn().mockResolvedValue({}) }));
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import prisma from '../src/db';
import { config } from '../src/config';
import allocations from '../src/routes/allocations';
import { errorHandler } from '../src/middleware/errorHandler';
const server = express(); server.use(express.json(), cookieParser()); server.use('/api/allocations', allocations); server.use(errorHandler);
const cookie = (id: string) => `lumina2_session=${jwt.sign({ sub: id, role: 'Admin' }, config.auth.jwtSecret)}`;
const input = { employeeId: 'E1', assignedReviewerId: 'A1', projectId: 'P1', claimWorkload: 0.5, claimStart: '2026-10-20', claimEnd: '2026-10-21' };
let claim: any;
beforeEach(() => {
  jest.clearAllMocks();
  const employees: Record<string, any> = { PM1: { id: 'PM1', role: 'Project Manager' }, A1: { id: 'A1', role: 'PMO' }, E1: { id: 'E1', role: 'Employee' } };
  claim = { id: 'C1', source: 'LUMINA', requestedById: 'PM1', assignedReviewerId: 'A1', projectId: 'P1', status: 'Pending' };
  (prisma.$transaction as jest.Mock).mockImplementation(async fn => fn(prisma));
  (prisma.employee.findUnique as jest.Mock).mockImplementation(async ({ where }) => employees[where.id] ?? null);
  (prisma.project.findUnique as jest.Mock).mockResolvedValue({ id: 'P1', pmId: 'PM1' });
  (prisma.project.findMany as jest.Mock).mockResolvedValue([{ id: 'P1', name: 'Project' }]);
  (prisma.allocClaim.findUnique as jest.Mock).mockImplementation(async () => claim);
  (prisma.allocClaim.findUniqueOrThrow as jest.Mock).mockImplementation(async () => claim);
  (prisma.allocClaim.create as jest.Mock).mockImplementation(async ({ data }) => (claim = { ...claim, ...data }));
  (prisma.allocClaim.updateMany as jest.Mock).mockImplementation(async ({ data }) => { Object.assign(claim, data); return { count: 1 }; });
  (prisma.allocClaim.findMany as jest.Mock).mockResolvedValue([]); (prisma.allocClaim.count as jest.Mock).mockResolvedValue(0);
  (prisma.notification.upsert as jest.Mock).mockResolvedValue({ id: 'N1' }); (prisma.pushSubscription.findMany as jest.Mock).mockResolvedValue([]);
});
it('requires a session and rejects Employee list access', async () => {
  await request(server).get('/api/allocations/claims').expect(401);
  await request(server).get('/api/allocations/claims').set('Cookie', cookie('E1')).expect(403);
});
it('preserves canonical fields, enqueues selected reviewer and rejects forged identity', async () => {
  const result = await request(server).post('/api/allocations/claims').set('Cookie', cookie('PM1')).send(input).expect(201);
  expect(result.body).toMatchObject({ requestedById: 'PM1', claimWorkload: 0.5, claimStart: '2026-10-20T00:00:00.000Z' });
  expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ recipientId: 'A1' }) }));
  await request(server).post('/api/allocations/claims').set('Cookie', cookie('PM1')).send({ ...input, requestedById: 'E1' }).expect(400);
});
it('reviews uppercase, replays unchanged and rejects the opposite decision', async () => {
  await request(server).patch('/api/allocations/claims/C1').set('Cookie', cookie('A1')).send({ status: 'APPROVED', approvalNote: 'First' }).expect(200);
  const replay = await request(server).patch('/api/allocations/claims/C1').set('Cookie', cookie('A1')).send({ status: 'APPROVED', approvalNote: 'Replace' }).expect(200);
  expect(replay.body.approvalNote).toBe('First');
  await request(server).patch('/api/allocations/claims/C1').set('Cookie', cookie('A1')).send({ status: 'REJECTED' }).expect(409);
  await request(server).patch('/api/allocations/claims/C1').set('Cookie', cookie('PM1')).send({ status: 'APPROVED' }).expect(403);
});
it('scopes PM lists and counts identically including own bench', async () => {
  await request(server).get('/api/allocations/claims?page=1').set('Cookie', cookie('PM1')).expect(200);
  const where = { OR: [{ projectId: { in: ['P1'] } }, { source: 'LUMINA', projectId: null, requestedById: 'PM1' }] };
  expect(prisma.allocClaim.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
  expect(prisma.allocClaim.count).toHaveBeenCalledWith({ where });
});

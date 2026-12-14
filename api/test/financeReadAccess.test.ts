jest.mock('../src/db', () => ({ __esModule: true, default: {
  employee: { findUnique: jest.fn() }, webPermission: { findMany: jest.fn() },
  contract: { findMany: jest.fn(), count: jest.fn() }, payment: { findMany: jest.fn(), count: jest.fn() },
  budget: { findMany: jest.fn(), count: jest.fn() }, expense: { findMany: jest.fn(), count: jest.fn() },
  pnlReport: { findMany: jest.fn(), count: jest.fn() }, weeklyReport: { findMany: jest.fn(), count: jest.fn() },
} }));
jest.mock('../src/services/emailService', () => ({ sendEmail: jest.fn() }));
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import prisma from '../src/db';
import { config } from '../src/config';
import finance from '../src/routes/finance';
import { errorHandler } from '../src/middleware/errorHandler';

const app = express();
app.use(cookieParser()); app.use('/api', finance); app.use(errorHandler);
const cookie = () => `${config.auth.sessionCookieName}=${jwt.sign({ sub: 'E1', role: 'Admin' }, config.auth.jwtSecret)}`;
const routes = [
  ['contracts', 'contract'], ['payments', 'payment'], ['budgets', 'budget'],
  ['expenses', 'expense'], ['pnl', 'pnlReport'], ['weekly-reports', 'weeklyReport'],
] as const;
beforeEach(() => {
  jest.clearAllMocks();
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'E1', role: 'Employee', endDate: null });
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([]);
  for (const [, model] of routes) {
    (prisma[model].findMany as jest.Mock).mockResolvedValue([]);
    (prisma[model].count as jest.Mock).mockResolvedValue(0);
  }
});
it.each(routes)('denies %s without a matching permission before reading business data', async (resource, model) => {
  await request(app).get(`/api/${resource}`).set('Cookie', cookie()).expect(403);
  expect(prisma[model].findMany).not.toHaveBeenCalled();
});
it('denies anonymous finance reads', async () => {
  await request(app).get('/api/contracts').expect(401);
});
it.each(['Employee', 'Member', 'Project Manager', 'PM', 'PMO', 'Admin'])('honors permission revocation for %s despite an old Admin token', async role => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'E1', role });
  await request(app).get('/api/contracts').set('Cookie', cookie()).expect(403);
});
it.each(routes)('allows configured %s read permission', async (resource, model) => {
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([{ resource, action: 'read', scope: 'all' }]);
  await request(app).get(`/api/${resource}`).set('Cookie', cookie()).expect(200);
  expect(prisma[model].findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
  expect(prisma.webPermission.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
    role: { in: ['Member', 'Employee'] }, resource: { in: [resource, '*'] }, action: { in: ['read', 'write'] },
  } }));
});
it.each(['read', 'write'])('accepts wildcard %s permission', async action => {
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([{ resource: '*', action, scope: 'all' }]);
  await request(app).get('/api/contracts').set('Cookie', cookie()).expect(200);
});
it.each(['PM', 'Project Manager'])('keeps %s confined to own projects even with all permission', async role => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'E1', role });
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([{ resource: 'pnl', action: 'read', scope: 'all' }]);
  await request(app).get('/api/pnl').set('Cookie', cookie()).expect(200);
  expect(prisma.pnlReport.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { project: { pmId: 'E1' } } }));
});
it('restricts a custom own permission to projects managed by the session employee', async () => {
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([{ resource: 'contracts', action: 'read', scope: 'own' }]);
  await request(app).get('/api/contracts').set('Cookie', cookie()).expect(200);
  expect(prisma.contract.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { project: { pmId: 'E1' } } }));
});

it.each(routes)('scopes both paginated %s data and counts', async (resource, model) => {
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([{ resource, action: 'read', scope: 'own' }]);
  await request(app).get(`/api/${resource}?page=1&pageSize=10`).set('Cookie', cookie()).expect(200);
  const where = { project: { pmId: 'E1' } };
  expect(prisma[model].findMany).toHaveBeenCalledWith(expect.objectContaining({ where, skip: 0, take: 10 }));
  expect(prisma[model].count).toHaveBeenCalledWith({ where });
});

it('applies permission revocation to the next request with the same token', async () => {
  const tokenCookie = cookie();
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([{ resource: 'contracts', action: 'write', scope: 'all' }]);
  await request(app).get('/api/contracts').set('Cookie', tokenCookie).expect(200);
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([]);
  await request(app).get('/api/contracts').set('Cookie', tokenCookie).expect(403);
  expect(prisma.contract.findMany).toHaveBeenCalledTimes(1);
});

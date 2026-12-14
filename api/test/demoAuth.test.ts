import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import prisma from '../src/db';
import auth from '../src/routes/demoAuth';
import { config } from '../src/config';
import { errorHandler } from '../src/middleware/errorHandler';
jest.mock('../src/db', () => ({ __esModule: true, default: { employee: { findUnique: jest.fn() }, webPermission: { findMany: jest.fn() } } }));
const app = express(); app.use(express.json()); app.use('/api/auth', auth); app.use(errorHandler);

test('logs in a seeded demo identity with its current DB permissions and a cookie', async () => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'DEMO-PM', email: 'pm@example.test', role: 'Project Manager', endDate: null });
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([{ resource: 'raid', action: 'write' }]);
  const res = await request(app).post('/api/auth/demo').send({ identity: 'pm' });
  expect(res.status).toBe(200);
  expect(res.body.user.id).toBe('DEMO-PM');
  expect(res.body.permissions).toEqual([{ resource: 'raid', action: 'write' }]);
  const cookie = res.headers['set-cookie']![0]!;
  expect(cookie).toContain('HttpOnly');
  const token = decodeURIComponent(cookie.split(';')[0]!.split('=')[1]!);
  expect(jwt.verify(token, config.auth.jwtSecret)).toMatchObject({ sub: 'DEMO-PM', role: 'Project Manager' });
});

test('rejects arbitrary identities and refuses changed or inactive demo users', async () => {
  expect((await request(app).post('/api/auth/demo').send({ identity: 'someone@real.invalid' })).status).toBe(400);
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'DEMO-PM', email: 'real@corp.invalid', role: 'Admin' });
  expect((await request(app).post('/api/auth/demo').send({ identity: 'pm' })).status).toBe(403);
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue(null);
  expect((await request(app).post('/api/auth/demo').send({ identity: 'pm' })).status).toBe(403);
});

test('demo login honors an edited role without requiring a database reset', async () => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'DEMO-PM', email: 'pm@example.test', role: 'Employee', endDate: null });
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([]);
  const res = await request(app).post('/api/auth/demo').send({ identity: 'pm' });
  expect(res.status).toBe(200); expect(res.body.user.role).toBe('Employee');
});

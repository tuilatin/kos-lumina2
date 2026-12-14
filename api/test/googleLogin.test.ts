jest.mock('axios');
jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    employee: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    webPermission: { findMany: jest.fn() },
  },
}));
jest.mock('../src/config', () => ({
  config: {
    nodeEnv: 'test',
    auth: { jwtSecret: 'google-login-test', allowedLoginDomain: 'example.test', googleClientId: 'lumina.apps.googleusercontent.com', sessionCookieName: 'lumina2_session', secureCookies: true },
  },
}));

import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import axios from 'axios';
import prisma from '../src/db';
import auth from '../src/routes/auth';
import { errorHandler } from '../src/middleware/errorHandler';

const payload = { email: 'pm@example.test', email_verified: 'true', hd: 'example.test', aud: 'lumina.apps.googleusercontent.com', name: 'Project Manager' };

function app() {
  const server = express();
  server.use(express.json(), cookieParser());
  server.use('/api/auth', auth);
  server.use(errorHandler);
  return server;
}

beforeEach(() => {
  jest.clearAllMocks();
  (axios.get as jest.Mock).mockResolvedValue({ data: payload });
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', email: payload.email, role: 'Project Manager' });
  (prisma.webPermission.findMany as jest.Mock).mockResolvedValue([]);
});

it('rejects a valid Google token issued to another app before accessing the DB', async () => {
  (axios.get as jest.Mock).mockResolvedValue({ data: { ...payload, aud: 'another-app' } });
  const res = await request(app()).post('/api/auth/google').send({ token: 'google-token' });
  expect(res.status).toBe(401);
  expect(prisma.employee.findUnique).not.toHaveBeenCalled();
});

it('rejects an unverified corporate email even when hd matches', async () => {
  (axios.get as jest.Mock).mockResolvedValue({ data: { ...payload, email_verified: false } });
  expect((await request(app()).post('/api/auth/google').send({ token: 'google-token' })).status).toBe(403);
  expect(prisma.employee.findUnique).not.toHaveBeenCalled();
});

it('logs in with matching audience and loads permissions for both PM aliases', async () => {
  const res = await request(app()).post('/api/auth/google').send({ token: 'google-token' });
  expect(res.status).toBe(200);
  expect(prisma.webPermission.findMany).toHaveBeenCalledWith({ where: { role: { in: ['PM', 'Project Manager'] } } });
  const sessionCookie = res.headers['set-cookie']?.[0];
  expect(sessionCookie).toMatch(/HttpOnly/);
  expect(sessionCookie).toMatch(/Secure/);
  expect(sessionCookie).toMatch(/SameSite=Lax/);
});

it.each(['Employee', null])('does not issue a session to a former employee with role %s and a valid Google token', async role => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'EMP1', email: payload.email, role, endDate: new Date('2020-01-01') });
  const res = await request(app()).post('/api/auth/google').send({ token: 'google-token' });
  expect(res.status).toBe(403);
  expect(res.headers['set-cookie']).toBeUndefined();
  expect(prisma.employee.update).not.toHaveBeenCalled();
  expect(prisma.webPermission.findMany).not.toHaveBeenCalled();
});

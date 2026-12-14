jest.mock('../src/db', () => ({ __esModule: true, default: {
  employee: { findUnique: jest.fn() }, webPermission: { findMany: jest.fn().mockResolvedValue([]) },
} }));
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import prisma from '../src/db';
import { config } from '../src/config';
import { requireAuth, attachSessionIfPresent } from '../src/middleware/auth';
import auth from '../src/routes/auth';
import { errorHandler } from '../src/middleware/errorHandler';
const app = express(); app.use(cookieParser());
app.get('/protected', requireAuth, (_req, res) => res.sendStatus(204));
app.get('/optional', attachSessionIfPresent, (_req, res) => res.sendStatus(204));
app.use('/api/auth', auth); app.use(errorHandler);
const cookie = () => `${config.auth.sessionCookieName}=${jwt.sign({ sub: 'E1' }, config.auth.jwtSecret)}`;
beforeEach(() => { jest.clearAllMocks(); });
it.each(['/protected', '/api/auth/me', '/optional'])('rejects a former employee at %s', async url => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'E1', role: 'Admin', endDate: new Date('2020-01-01') });
  await request(app).get(url).set('Cookie', cookie()).expect(401);
});
it.each([null, new Date('2099-01-01')])('allows active employment with endDate %s', async endDate => {
  (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ id: 'E1', role: 'Employee', endDate });
  await request(app).get('/protected').set('Cookie', cookie()).expect(204);
  await request(app).get('/api/auth/me').set('Cookie', cookie()).expect(200);
});
it('keeps the optional integration path available without a Lumina cookie', async () => {
  await request(app).get('/optional').expect(204);
});

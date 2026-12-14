jest.mock('../src/config', () => ({ config: { nodeEnv: 'development' } }));

import express from 'express';
import request from 'supertest';

function app() {
  jest.resetModules();
  const { authLimiter } = require('../src/middleware/rateLimit');
  const server = express();
  server.use('/api/auth', authLimiter);
  server.get('/api/auth/me', (_req, res) => res.sendStatus(401));
  server.post('/api/auth/logout', (_req, res) => res.sendStatus(200));
  server.post('/api/auth/google', (_req, res) => res.sendStatus(401));
  return server;
}

it('does not consume login attempts when checking an anonymous session or logging out', async () => {
  const server = app();
  for (let i = 0; i < 24; i++) {
    expect((await request(server).get('/api/auth/me')).status).toBe(401);
    expect((await request(server).post('/api/auth/logout')).status).toBe(200);
  }
  expect((await request(server).post('/api/auth/google')).status).toBe(401);
});

it('still blocks the 21st login attempt and provides a retry interval', async () => {
  const server = app();
  for (let i = 0; i < 20; i++) expect((await request(server).post('/api/auth/google')).status).toBe(401);
  const blocked = await request(server).post('/api/auth/google');
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
});

it('also limits case-insensitive and trailing-slash variants of the login route', async () => {
  const server = app();
  for (let i = 0; i < 20; i++) await request(server).post('/api/auth/GOOGLE/');
  expect((await request(server).post('/api/auth/google')).status).toBe(429);
});

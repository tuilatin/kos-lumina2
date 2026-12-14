import express from 'express';
import request from 'supertest';

/**
 * Smoke test verifying Jest + supertest wiring works.
 * Spec: lumina-plan.md task #15
 */
describe('Health endpoint', () => {
  const app = express();
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'k-os-lumina-api', version: '1.5.0' });
  });

  it('returns 200 with service metadata', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'k-os-lumina-api',
    });
    expect(res.body.version).toBeDefined();
  });
});

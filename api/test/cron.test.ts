// --- Config mock (getter pattern so values can change between describe blocks) ---
let _nodeEnv = 'production';
let _cronSecret = 'test-cron-secret-32chars-minimum';

jest.mock('../src/config', () => ({
  get config() {
    return { nodeEnv: _nodeEnv, cronSecret: _cronSecret };
  },
}));

// --- Prisma mock (needed for route smoke tests) ---
jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    squad: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    chapter: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  },
}));

// --- Email mock ---
jest.mock('../src/services/emailService', () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
}));

import express from 'express';
import request from 'supertest';
import { Request, Response, NextFunction } from 'express';
import { UnauthorizedError } from '../src/errors';

// Helper: build minimal mock Express objects
function mockReqResNext(authHeader?: string) {
  const req = {
    headers: authHeader ? { authorization: authHeader } : {},
    ip: '127.0.0.1',
  } as unknown as Request;
  const res = {} as Response; // res unused by this middleware
  const next = jest.fn() as jest.MockedFunction<NextFunction>;
  return { req, res, next };
}

// ─── Unit tests for requireCronSecret ────────────────────────────────────────
describe('requireCronSecret middleware — production env', () => {
  let requireCronSecret: (req: Request, res: Response, next: NextFunction) => void;

  beforeAll(() => {
    _nodeEnv = 'production';
    _cronSecret = 'test-cron-secret-32chars-minimum';
    // Import AFTER mocks are in place
    ({ requireCronSecret } = require('../src/middleware/cronSecret'));
  });

  it('calls next(UnauthorizedError) when Authorization header is missing', () => {
    const { req, res, next } = mockReqResNext();
    requireCronSecret(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0]![0]).toBeInstanceOf(UnauthorizedError);
  });

  it('calls next(UnauthorizedError) when secret is wrong', () => {
    const { req, res, next } = mockReqResNext('Bearer wrong-secret');
    requireCronSecret(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0]![0]).toBeInstanceOf(UnauthorizedError);
  });

  it('calls next() with no error when secret is correct', () => {
    const { req, res, next } = mockReqResNext('Bearer test-cron-secret-32chars-minimum');
    requireCronSecret(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('calls next(UnauthorizedError) when Bearer prefix is absent', () => {
    const { req, res, next } = mockReqResNext('test-cron-secret-32chars-minimum');
    requireCronSecret(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0]![0]).toBeInstanceOf(UnauthorizedError);
  });
});

describe('requireCronSecret middleware — test env bypass', () => {
  let mwTest: (req: Request, res: Response, next: NextFunction) => void;

  beforeAll(() => {
    jest.resetModules();
    _nodeEnv = 'test';
    _cronSecret = '';
    ({ requireCronSecret: mwTest } = require('../src/middleware/cronSecret'));
  });

  afterAll(() => {
    jest.resetModules();
  });

  it('calls next() with no error even without a header when nodeEnv is test', () => {
    const { req, res, next } = mockReqResNext(); // no header
    mwTest(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });
});

function buildApp() {
  const app = express();
  app.use(express.json());
  // Require dynamically so both routes and errorHandler share the same module
  // instance of errors.ts — critical after jest.resetModules() clears the cache.
  const cronRoutes = require('../src/routes/cron').default;
  const { errorHandler } = require('../src/middleware/errorHandler');
  app.use('/api/cron', cronRoutes);
  app.use(errorHandler);
  return app;
}

// ─── Route auth rejection smoke test (production env) ────────────────────────
describe('POST /api/cron/weekly-summary — auth rejection smoke test', () => {
  beforeAll(() => {
    _nodeEnv = 'production';
    _cronSecret = 'test-cron-secret-32chars-minimum';
  });

  afterAll(() => {
    _nodeEnv = 'test';
    _cronSecret = '';
  });

  it('returns 401 when Authorization header is missing', async () => {
    const app = buildApp();
    const res = await request(app)
      .post('/api/cron/weekly-summary')
      .send({ targetEmail: 'test@example.test' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

// ─── Route smoke tests (test env — bypass active) ────────────────────────────
describe('POST /api/cron/weekly-summary — route smoke test', () => {
  beforeAll(() => {
    _nodeEnv = 'test';
    _cronSecret = '';
  });
  it('returns 200 with empty squad list (no squads in DB)', async () => {
    const app = buildApp();
    const res = await request(app)
      .post('/api/cron/weekly-summary')
      .send({ targetEmail: 'test@example.test' });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Weekly Summary generated for 0 squads/);
  });
});

describe('POST /api/cron/monthly-summary — route smoke test', () => {
  beforeAll(() => {
    _nodeEnv = 'test';
    _cronSecret = '';
  });
  it('returns 200 with empty squad/chapter lists (no data in DB)', async () => {
    const app = buildApp();
    const res = await request(app)
      .post('/api/cron/monthly-summary')
      .send({ targetEmail: 'test@example.test' });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Monthly Summary generated for 0 squads and 0 chapters/);
  });
});

let _nodeEnv = 'test';

jest.mock('../src/config', () => ({
  get config() {
    return { nodeEnv: _nodeEnv, weeklyReportToEmail: 'default@example.test' };
  },
}));

const getProjectWritebackModeMock = jest.fn();
const setProjectWritebackModeMock = jest.fn();
const getWeeklyReportToEmailMock = jest.fn();
const setWeeklyReportToEmailMock = jest.fn();

jest.mock('../src/services/appSettings', () => ({
  getProjectWritebackMode: (...args: any[]) => getProjectWritebackModeMock(...args),
  setProjectWritebackMode: (...args: any[]) => setProjectWritebackModeMock(...args),
  getWeeklyReportToEmail: (...args: any[]) => getWeeklyReportToEmailMock(...args),
  setWeeklyReportToEmail: (...args: any[]) => setWeeklyReportToEmailMock(...args),
}));

let _mockUser: { sub: string; role: string } | null = { sub: 'emp_admin', role: 'Admin' };

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    if (!_mockUser) return next(new (require('../src/errors').UnauthorizedError)('Unauthorized'));
    req.user = _mockUser;
    next();
  },
  requireRole: (...roles: string[]) => (req: any, _res: any, next: any) => {
    if (roles.includes(req.user?.role) || req.user?.role === 'Admin') return next();
    return next(new (require('../src/errors').ForbiddenError)('Access denied'));
  },
}));

import express from 'express';
import request from 'supertest';

function buildApp() {
  const app = express();
  app.use(express.json());
  const settingsRoutes = require('../src/routes/settings').default;
  const { errorHandler } = require('../src/middleware/errorHandler');
  app.use('/api/settings', settingsRoutes);
  app.use(errorHandler);
  return app;
}

describe('GET & PATCH /api/settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    _mockUser = { sub: 'emp_admin', role: 'Admin' };
  });

  it('GET /project-writeback-mode returns the current mode', async () => {
    getProjectWritebackModeMock.mockResolvedValue('db_only');
    const app = buildApp();
    const res = await request(app).get('/api/settings/project-writeback-mode');

    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('db_only');
    expect(getProjectWritebackModeMock).toHaveBeenCalledTimes(1);
  });

  it('PATCH /project-writeback-mode updates the mode for Admin', async () => {
    setProjectWritebackModeMock.mockResolvedValue('db_only');
    const app = buildApp();
    const res = await request(app)
      .patch('/api/settings/project-writeback-mode')
      .send({ mode: 'db_only' });

    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('db_only');
    expect(setProjectWritebackModeMock).toHaveBeenCalledWith('db_only');
  });

  it('PATCH /project-writeback-mode rejects non-Admin role', async () => {
    _mockUser = { sub: 'emp_pm', role: 'PM' };
    const app = buildApp();
    const res = await request(app)
      .patch('/api/settings/project-writeback-mode')
      .send({ mode: 'db_and_sheets' });

    expect(res.status).toBe(403);
    expect(setProjectWritebackModeMock).not.toHaveBeenCalled();
  });

  it('GET /weekly-report-recipient returns current recipient', async () => {
    getWeeklyReportToEmailMock.mockResolvedValue('custom@example.test');
    const app = buildApp();
    const res = await request(app).get('/api/settings/weekly-report-recipient');

    expect(res.status).toBe(200);
    expect(res.body.email).toBe('custom@example.test');
    expect(getWeeklyReportToEmailMock).toHaveBeenCalledWith('default@example.test');
  });

  it('PATCH /weekly-report-recipient updates recipient for Admin', async () => {
    setWeeklyReportToEmailMock.mockResolvedValue('new@example.test');
    const app = buildApp();
    const res = await request(app)
      .patch('/api/settings/weekly-report-recipient')
      .send({ email: 'new@example.test' });

    expect(res.status).toBe(200);
    expect(res.body.email).toBe('new@example.test');
    expect(setWeeklyReportToEmailMock).toHaveBeenCalledWith('new@example.test');
  });

  it('PATCH /weekly-report-recipient rejects invalid email format', async () => {
    const app = buildApp();
    const res = await request(app)
      .patch('/api/settings/weekly-report-recipient')
      .send({ email: 'invalid-email' });

    expect(res.status).toBe(400);
    expect(setWeeklyReportToEmailMock).not.toHaveBeenCalled();
  });
});

it('rejects Sheets writeback in local before persisting settings', async () => {
  jest.clearAllMocks(); _mockUser = { sub: 'emp_admin', role: 'Admin' };
  const res = await request(buildApp()).patch('/api/settings/project-writeback-mode').send({ mode: 'db_and_sheets' });
  expect(res.status).toBe(403);
  expect(setProjectWritebackModeMock).not.toHaveBeenCalled();
});

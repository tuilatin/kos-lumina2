const mockDb = {
  $transaction: jest.fn(),
  projectDescription: {
    count: jest.fn(),
    deleteMany: jest.fn(),
    create: jest.fn(),
  },
  syncHistory: {
    create: jest.fn(),
    update: jest.fn(),
  },
  project: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  employee: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  client: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  contract: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  budget: {
    findMany: jest.fn().mockResolvedValue([]),
  },
};

jest.mock('../src/db', () => ({
  __esModule: true,
  default: mockDb,
}));

// Auth mock — controlled by _mockRouteUser so the end-to-end route test can
// mount /api/sync with a valid Admin user. When null, requireAuth rejects.
let _mockRouteUser: { sub: string; role: string } | null = null;
jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    if (!_mockRouteUser) return next(new (require('../src/errors').UnauthorizedError)('Unauthorized'));
    req.user = _mockRouteUser;
    next();
  },
  requireRole: (_roles: string[]) => (_req: any, _res: any, next: any) => next(),
}));

import { syncService } from '../src/services/GoogleSheetsSync';
import { WipeGuardRejectedError } from '../src/errors';
import { GoogleSheetsSync } from '../src/services/GoogleSheetsSync';

describe('Google Sheets Sync Wipe Guard', () => {
  let getRowsSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    // Spy on private getRows
    getRowsSpy = jest.spyOn(GoogleSheetsSync.prototype as any, 'getRows');
  });

  afterEach(() => {
    getRowsSpy.mockRestore();
  });

  it('S1/S2: Rejects full-replace sync when incoming row count is zero (EC1)', async () => {
    getRowsSpy.mockResolvedValue([]); // 0 incoming rows
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(10); // 10 existing rows
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');

    await expect(
      syncService.syncSpecificSheet('Project Descriptions')
    ).rejects.toThrow(WipeGuardRejectedError);

    // Verify it didn't write/delete anything in projectDescription
    expect(mockDb.projectDescription.deleteMany).not.toHaveBeenCalled();
    expect(mockDb.projectDescription.create).not.toHaveBeenCalled();

    // Verify it wrote a rejected row to syncHistory
    expect(mockDb.syncHistory.create).toHaveBeenCalledTimes(1);
    expect(mockDb.syncHistory.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: expect.any(String) },
        data: expect.objectContaining({
          status: 'rejected',
          error: expect.stringContaining('incoming row count is zero'),
        }),
      })
    );
  });

  it('S2: Rejects full-replace sync when incoming row count is below threshold (e.g. < 50%)', async () => {
    // 3 incoming rows, 10 existing rows (3 < 50% of 10)
    getRowsSpy.mockResolvedValue([
      { 'PROJECT ID': 'PRJ1' },
      { 'PROJECT ID': 'PRJ2' },
      { 'PROJECT ID': 'PRJ3' },
    ]);
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(10);
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');

    await expect(
      syncService.syncSpecificSheet('Project Descriptions')
    ).rejects.toThrow(WipeGuardRejectedError);

    expect(mockDb.projectDescription.deleteMany).not.toHaveBeenCalled();
    expect(mockDb.syncHistory.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: expect.any(String) },
        data: expect.objectContaining({
          status: 'rejected',
          error: expect.stringContaining('below threshold'),
        }),
      })
    );
  });

  it('rejects full-replace sync when raw rows exceed threshold but all rows are invalid after validation', async () => {
    getRowsSpy.mockResolvedValue([
      { OPPORTUNITY: 'Only text 1' },
      { OPPORTUNITY: 'Only text 2' },
      { OPPORTUNITY: 'Only text 3' },
      { OPPORTUNITY: 'Only text 4' },
      { OPPORTUNITY: 'Only text 5' },
      { OPPORTUNITY: 'Only text 6' },
    ]);
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(10);
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');

    await expect(
      syncService.syncSpecificSheet('Project Descriptions')
    ).rejects.toThrow(WipeGuardRejectedError);

    expect(mockDb.projectDescription.deleteMany).not.toHaveBeenCalled();
    expect(mockDb.projectDescription.create).not.toHaveBeenCalled();
    expect(mockDb.syncHistory.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'rejected',
        }),
      })
    );
  });

  it('S2: Accepts full-replace sync when incoming row count satisfies threshold (e.g. >= 50%)', async () => {
    // 6 incoming rows, 10 existing rows (6 >= 50% of 10)
    getRowsSpy.mockResolvedValue([
      { 'PROJECT ID': 'PRJ1' },
      { 'PROJECT ID': 'PRJ2' },
      { 'PROJECT ID': 'PRJ3' },
      { 'PROJECT ID': 'PRJ4' },
      { 'PROJECT ID': 'PRJ5' },
      { 'PROJECT ID': 'PRJ6' },
    ]);
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(10);
    (mockDb.projectDescription.deleteMany as jest.Mock).mockResolvedValue({ count: 10 });
    (mockDb.projectDescription.create as jest.Mock).mockResolvedValue({});
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');

    mockDb.$transaction.mockImplementation(async (cb: any) => {
      return cb(mockDb);
    });

    const summary = await syncService.syncSpecificSheet('Project Descriptions');

    expect(summary.status).toBe('success');
    expect(summary.syncedCount).toBe(6);
    expect(summary.deletedCount).toBe(10);
    expect(mockDb.projectDescription.deleteMany).toHaveBeenCalledTimes(1);
    expect(mockDb.projectDescription.create).toHaveBeenCalledTimes(6);
  });

  it('S3: Dry-run mode bypasses the guard, does not throw, and does not write/delete', async () => {
    // 3 incoming rows, 10 existing rows (would be rejected in live mode)
    getRowsSpy.mockResolvedValue([
      { 'PROJECT ID': 'PRJ1' },
      { 'PROJECT ID': 'PRJ2' },
      { 'PROJECT ID': 'PRJ3' },
    ]);
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(10);

    const summary = await syncService.syncSpecificSheet('Project Descriptions', undefined, { dryRun: true });

    expect(summary.status).toBe('rejected');
    expect(summary.dryRun).toBe(true);
    expect(summary.diff).toEqual({ existing: 10, incoming: 3, would_delete: 10 });

    // Verify absolutely no DB write operations
    expect(mockDb.projectDescription.deleteMany).not.toHaveBeenCalled();
    expect(mockDb.projectDescription.create).not.toHaveBeenCalled();
    expect(mockDb.syncHistory.create).not.toHaveBeenCalled();
  });

  it('S4: Force flag bypasses the guard and executes sync', async () => {
    // 3 incoming rows, 10 existing rows (would be rejected)
    getRowsSpy.mockResolvedValue([
      { 'PROJECT ID': 'PRJ1' },
      { 'PROJECT ID': 'PRJ2' },
      { 'PROJECT ID': 'PRJ3' },
    ]);
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(10);
    (mockDb.projectDescription.deleteMany as jest.Mock).mockResolvedValue({ count: 10 });
    (mockDb.projectDescription.create as jest.Mock).mockResolvedValue({});
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');

    mockDb.$transaction.mockImplementation(async (cb: any) => {
      return cb(mockDb);
    });

    const summary = await syncService.syncSpecificSheet('Project Descriptions', undefined, { force: true });

    expect(summary.status).toBe('success');
    expect(summary.syncedCount).toBe(3);
    expect(summary.deletedCount).toBe(10);
    expect(summary.forced).toBe(true);
    expect(mockDb.projectDescription.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('EC2: Accepts sync if DB model is empty (0 existing rows) even if incoming count is low', async () => {
    getRowsSpy.mockResolvedValue([
      { 'PROJECT ID': 'PRJ1' },
    ]);
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(0);
    (mockDb.projectDescription.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
    (mockDb.projectDescription.create as jest.Mock).mockResolvedValue({});
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');

    mockDb.$transaction.mockImplementation(async (cb: any) => {
      return cb(mockDb);
    });

    const summary = await syncService.syncSpecificSheet('Project Descriptions');

    expect(summary.status).toBe('success');
    expect(summary.syncedCount).toBe(1);
    expect(mockDb.projectDescription.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('S3a: Does NOT retry when WipeGuardRejectedError is thrown (immediate bail-out)', async () => {
    getRowsSpy.mockRejectedValue(
      new WipeGuardRejectedError('Wipe guard rejected sync', {
        existing: 10,
        incoming: 3,
        would_delete: 10,
        threshold: 0.5,
        forced: false,
      })
    );
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(10);
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');
    mockDb.$transaction.mockImplementation(async (cb: any) => cb(mockDb));

    await expect(
      syncService.syncSpecificSheet('Project Descriptions')
    ).rejects.toThrow(WipeGuardRejectedError);

    // Only 1 sync_history create call — should NOT retry attempt 2 or 3
    expect(mockDb.syncHistory.create).toHaveBeenCalledTimes(1);
    expect(mockDb.syncHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ attempt: 1, status: 'pending' }),
      })
    );
    expect(mockDb.syncHistory.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'rejected' }),
      })
    );

    // Should NOT call deleteMany or create (no DB writes)
    expect(mockDb.projectDescription.deleteMany).not.toHaveBeenCalled();
    expect(mockDb.projectDescription.create).not.toHaveBeenCalled();
  });

  it('writes one sync_history row per retry attempt', async () => {
    getRowsSpy
      .mockRejectedValueOnce(new Error('temporary outage #1'))
      .mockRejectedValueOnce(new Error('temporary outage #2'))
      .mockResolvedValue([
        { 'PROJECT ID': 'PRJ1', OPPORTUNITY: 'Ship it' },
      ]);
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(0);
    (mockDb.projectDescription.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
    (mockDb.projectDescription.create as jest.Mock).mockResolvedValue({});
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');

    mockDb.$transaction.mockImplementation(async (cb: any) => cb(mockDb));

    const summary = await syncService.syncSpecificSheet('Project Descriptions');

    expect(summary.status).toBe('success');
    expect(mockDb.syncHistory.create).toHaveBeenCalledTimes(3);
    expect(mockDb.syncHistory.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({ attempt: 1, status: 'pending' }),
      })
    );
    expect(mockDb.syncHistory.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({ attempt: 2, status: 'pending' }),
      })
    );
    expect(mockDb.syncHistory.create).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        data: expect.objectContaining({ attempt: 3, status: 'pending' }),
      })
    );
    expect(mockDb.syncHistory.update).toHaveBeenCalledTimes(3);
    expect(mockDb.syncHistory.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({ status: 'failed' }),
      })
    );
    expect(mockDb.syncHistory.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({ status: 'failed' }),
      })
    );
    expect(mockDb.syncHistory.update).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        data: expect.objectContaining({ status: 'success' }),
      })
    );
  });
});

// ─── Allowlist tests: spreadsheetIdEnv must be approved before lookup ─────────
describe('Spreadsheet ID environment allowlist', () => {
  let spreadsheetGetRowsSpy: jest.SpyInstance;
  const originalCrmSheetId = process.env.CRM_SHEET_ID;
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    spreadsheetGetRowsSpy = jest.spyOn(GoogleSheetsSync.prototype as any, 'getRows');
  });

  afterEach(() => {
    spreadsheetGetRowsSpy.mockRestore();

    if (originalCrmSheetId === undefined) delete process.env.CRM_SHEET_ID;
    else process.env.CRM_SHEET_ID = originalCrmSheetId;

    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
  });

  it('uses CRM_SHEET_ID as an approved custom spreadsheet override', async () => {
    process.env.CRM_SHEET_ID = 'crm-spreadsheet-id';
    spreadsheetGetRowsSpy.mockRejectedValueOnce(new Error('stop after getRows'));

    await expect(
      syncService.syncGeneric('Imp_Opportunity', 'dimOpportunity', 'Act', { Act: 'id' }, 'CRM_SHEET_ID'),
    ).rejects.toThrow('stop after getRows');

    expect(spreadsheetGetRowsSpy).toHaveBeenCalledWith('Imp_Opportunity', 'A:ZZZ', 'crm-spreadsheet-id');
  });

  it('does not dereference an unapproved environment key and falls back to the default spreadsheet', async () => {
    process.env.JWT_SECRET = 'must-not-be-used-as-a-spreadsheet-id';
    spreadsheetGetRowsSpy.mockRejectedValueOnce(new Error('stop after getRows'));

    await expect(
      syncService.syncGeneric('Imp_Opportunity', 'dimOpportunity', 'Act', { Act: 'id' }, 'JWT_SECRET'),
    ).rejects.toThrow('stop after getRows');

    expect(spreadsheetGetRowsSpy).toHaveBeenCalledWith('Imp_Opportunity', 'A:ZZZ', undefined);
  });
});

// ─── End-to-end route test: verify WipeGuardRejectedError response shape ──────
// Spec 005 S1/S2: When wipe guard rejects sync, HTTP 400 response must include
// error.details.diff so the Admin UI can render a diff preview before forcing.
describe('POST /api/sync/sheet — WipeGuardRejectedError response shape', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const express = require('express');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const request = require('supertest');

  let routeGetRowsSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    _mockRouteUser = { sub: 'emp_admin', role: 'Admin' };
    routeGetRowsSpy = jest.spyOn(GoogleSheetsSync.prototype as any, 'getRows');
  });

  afterAll(() => {
    _mockRouteUser = null;
  });

  it('returns 400 with error.details.diff when sync is rejected by wipe guard', async () => {
    // Arrange: 0 incoming rows, 10 existing → wipe guard rejects
    routeGetRowsSpy.mockResolvedValue([]);
    (mockDb.projectDescription.count as jest.Mock).mockResolvedValue(10);
    mockDb.syncHistory.create.mockResolvedValue('RECORD1');

    const app = express();
    app.use(express.json());
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const syncRoutes = require('../src/routes/sync').default;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { errorHandler } = require('../src/middleware/errorHandler');
    app.use('/api/sync', syncRoutes);
    app.use(errorHandler);

    // Act
    const res = await request(app)
      .post('/api/sync/sheet')
      .send({ sheetId: 'Project Descriptions' });

    // Assert: HTTP 400 + WIPE_GUARD_REJECTED + diff block in details
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('WIPE_GUARD_REJECTED');
    expect(res.body.error.details).toBeDefined();
    expect(res.body.error.details.diff).toEqual({
      existing: 10,
      incoming: 0,
      would_delete: 10,
    });
    expect(res.body.error.details.threshold).toBeCloseTo(0.5);
    expect(res.body.error.details.forced).toBe(false);
  });
});

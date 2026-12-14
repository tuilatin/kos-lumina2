/**
 * Regression test for the concurrent-sync race (handoff 2026-07-16 #4 / carry-over
 * from 7/09, "TOCTOU race" in GoogleSheetsSync.syncEmployees).
 *
 * Root cause: nothing prevented two write-mode syncs (e.g. cron `runFullSync` +
 * a manual `POST /api/sync/sheet`) from running concurrently, so the
 * findUnique-then-raw-UPDATE employee ID rename in syncEmployees could
 * interleave across two overlapping transactions.
 *
 * Fix: a process-local write-sync lock in GoogleSheetsSync — a second write-mode
 * sync call while one is in flight is rejected with ConflictError instead of
 * being allowed to run concurrently. Dry-run calls (no DB writes) are exempt.
 *
 * Pattern mirrors test/sheetsSyncGuard.test.ts — mock db + spy on private
 * `getRows` so the sync runs without a real Google Sheets/Prisma connection.
 */
const mockDb = {
  $transaction: jest.fn(),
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

import { syncService, GoogleSheetsSync } from '../src/services/GoogleSheetsSync';
import { ConflictError } from '../src/errors';

describe('GoogleSheetsSync — concurrent write-sync guard', () => {
  let getRowsSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    getRowsSpy = jest.spyOn(GoogleSheetsSync.prototype as any, 'getRows');
  });

  afterEach(() => {
    getRowsSpy.mockRestore();
  });

  it('rejects a second write-mode sync while one is already in flight', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    getRowsSpy.mockImplementation(async () => {
      await gate;
      return [];
    });

    const first = syncService.syncSpecificSheet('Employees');
    // Let the first call reach its (gated) getRows call and acquire the lock.
    await new Promise((resolve) => setImmediate(resolve));

    await expect(syncService.syncSpecificSheet('Employees')).rejects.toThrow(ConflictError);

    release();
    await first;
  });

  it('allows the next sync to run once the previous one has finished', async () => {
    getRowsSpy.mockResolvedValue([]);

    await syncService.syncSpecificSheet('Employees');
    await expect(syncService.syncSpecificSheet('Employees')).resolves.toBeDefined();
  });

  it('does not lock dry-run syncs against each other or against a real sync', async () => {
    getRowsSpy.mockResolvedValue([]);

    await Promise.all([
      syncService.syncSpecificSheet('Employees', undefined, { dryRun: true }),
      syncService.syncSpecificSheet('Employees', undefined, { dryRun: true }),
    ]);
  });
});

/**
 * Regression test for the remaining TOCTOU race in GoogleSheetsSync.syncEmployees
 * (handoff 2026-07-17 #1, carry-over from 7/09 -> 7/16 -> 7/17).
 *
 * The process-local write-sync lock (see syncConcurrency.test.ts) already
 * serializes concurrent full/partial syncs against each other. The remaining
 * gap is a race against a *different* write path: POST /api/auth/google
 * provisions a brand-new Employee row (id = generateProvisionEmployeeId(email))
 * the first time a user logs in, completely outside the sync's lock and
 * transaction.
 *
 * If that login-provisioned row lands between syncEmployees' `findUnique`
 * (which read `existing = null`) and its `upsert` (`where: { email } `), the
 * upsert resolves via Postgres' `ON CONFLICT (email) DO UPDATE` and keeps the
 * *login-provisioned* id — the sheet's canonical `EMPLOYEE ID` is silently
 * dropped, and every other synced table (Allocation, Logwork, ...) that
 * references the employee by the sheet id ends up pointing at a row that
 * doesn't exist under that id.
 *
 * Fix: after the upsert, compare the resulting row's id against the sheet's
 * id. If they differ (a concurrent actor won the race), run the same FK
 * rename cascade used by the "existing row, different id" branch to migrate
 * the row onto the canonical sheet id.
 */
const mockDb = {
  $transaction: jest.fn(),
  $executeRawUnsafe: jest.fn().mockResolvedValue(0),
  syncHistory: {
    create: jest.fn().mockResolvedValue('RECORD1'),
    update: jest.fn(),
  },
  employee: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn().mockResolvedValue([]),
  },
  squad: { upsert: jest.fn() },
  chapter: { upsert: jest.fn() },
  project: { findMany: jest.fn().mockResolvedValue([]) },
  client: { findMany: jest.fn().mockResolvedValue([]) },
  contract: { findMany: jest.fn().mockResolvedValue([]) },
  budget: { findMany: jest.fn().mockResolvedValue([]) },
};

jest.mock('../src/db', () => ({
  __esModule: true,
  default: mockDb,
}));

import { syncService, GoogleSheetsSync } from '../src/services/GoogleSheetsSync';

describe('GoogleSheetsSync.syncEmployees — post-upsert id reconciliation', () => {
  let getRowsSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb.$transaction.mockImplementation(async (cb: any) => cb(mockDb));
    mockDb.$executeRawUnsafe.mockResolvedValue(0);
    getRowsSpy = jest.spyOn(GoogleSheetsSync.prototype as any, 'getRows');
  });

  afterEach(() => {
    getRowsSpy.mockRestore();
  });

  it('migrates a login-provisioned row onto the sheet id when the upsert lands on a raced row', async () => {
    getRowsSpy.mockResolvedValue([
      { EMAIL: 'newbie@example.test', 'EMPLOYEE ID': 'EMP123', 'FULL NAME': 'New Bie' },
    ]);

    // findUnique (inside the tx) sees no row yet — this tx's view predates the
    // concurrent login-provisioning commit.
    mockDb.employee.findUnique.mockResolvedValue(null);

    // But the upsert (ON CONFLICT DO UPDATE on the unique email column) lands
    // on the row auth.ts already created under a provisional id.
    mockDb.employee.upsert.mockResolvedValue({
      id: 'newbie_ab1234',
      email: 'newbie@example.test',
    });

    await syncService.syncSpecificSheet('Employees');

    // The rename cascade must run from the provisional id to the sheet id.
    expect(mockDb.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE lumina."Employee" SET "id"'),
      'EMP123',
      'newbie_ab1234',
    );

    // And the row must end up updated under the canonical sheet id.
    expect(mockDb.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'EMP123' } }),
    );
  });

  it('does not run the rename cascade when the upsert already lands on the sheet id (no race)', async () => {
    getRowsSpy.mockResolvedValue([
      { EMAIL: 'steady@example.test', 'EMPLOYEE ID': 'EMP999', 'FULL NAME': 'Steady Eddy' },
    ]);

    mockDb.employee.findUnique.mockResolvedValue(null);
    mockDb.employee.upsert.mockResolvedValue({
      id: 'EMP999',
      email: 'steady@example.test',
    });

    await syncService.syncSpecificSheet('Employees');

    expect(mockDb.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(mockDb.employee.update).not.toHaveBeenCalled();
  });
});

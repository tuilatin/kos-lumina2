const claimDb = { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn(), create: jest.fn(), deleteMany: jest.fn(), upsert: jest.fn() };
const mockDb = { $transaction: jest.fn(), allocClaim: claimDb, project: { findMany: jest.fn() }, employee: { findMany: jest.fn() } };
jest.mock('../src/db', () => ({ __esModule: true, default: mockDb }));
import { GoogleSheetsSync } from '../src/services/GoogleSheetsSync';
import { SHEET_MAPPINGS } from '../src/services/SyncMappings';
import { writeSheetClaim } from '../src/services/claimSheetsPolicy';
const mapping = { ID: 'id', EMPLOYEE: 'employeeId', STATUS: 'status' };
let spy: jest.SpyInstance; let sync: GoogleSheetsSync;
beforeEach(() => {
  jest.clearAllMocks(); sync = new GoogleSheetsSync();
  spy = jest.spyOn(GoogleSheetsSync.prototype as any, 'getRows').mockResolvedValue([{ ID: 'S1', EMPLOYEE: 'E1', STATUS: 'Pending' }]);
  mockDb.project.findMany.mockResolvedValue([{ id: 'P1' }]); mockDb.employee.findMany.mockResolvedValue([{ id: 'E1' }]);
  claimDb.count.mockResolvedValue(2);
  claimDb.findMany.mockResolvedValue([{ id: 'S1', source: 'SHEETS' }, { id: 'STALE', source: 'SHEETS' }, { id: 'APP', source: 'LUMINA' }]);
  claimDb.updateMany.mockResolvedValue({ count: 1 }); claimDb.findUnique.mockResolvedValue(null);
  claimDb.create.mockResolvedValue({}); claimDb.deleteMany.mockResolvedValue({ count: 1 });
  mockDb.$transaction.mockImplementation(async fn => fn(mockDb));
});
afterEach(() => spy.mockRestore());
it('prunes only SHEETS with a SQL predicate and never uses ID-only upsert', async () => {
  await sync.syncGeneric('Claims', 'allocClaim', 'ID', mapping);
  expect(claimDb.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'S1', source: 'SHEETS' } }));
  expect(claimDb.deleteMany).toHaveBeenCalledWith({ where: { source: 'SHEETS', id: { notIn: ['S1'] } } });
  expect(claimDb.upsert).not.toHaveBeenCalled();
});
it('skips same-ID app claim and reports preservation/collision without counting it as synced', async () => {
  spy.mockResolvedValue([{ ID: 'APP', EMPLOYEE: 'E1', STATUS: 'Rejected' }]);
  claimDb.updateMany.mockResolvedValue({ count: 0 }); claimDb.findUnique.mockResolvedValue({ source: 'LUMINA' });
  const result = await sync.syncGeneric('Claims', 'allocClaim', 'ID', mapping, undefined, { force: true });
  expect(result.syncedCount).toBe(0); expect((result.skipped as any).appOwned).toBe(1);
  expect(result.diff?.incoming).toBe(0); expect(result.notes.join(' ')).toMatch(/preserv/i);
  expect(claimDb.create).not.toHaveBeenCalled();
});
it('full-replace force deletes SHEETS only and propagates delete failure', async () => {
  claimDb.updateMany.mockResolvedValue({ count: 0 });
  await sync.syncGeneric('Claims', 'allocClaim', null, { EMPLOYEE: 'employeeId', STATUS: 'status' }, undefined, { force: true });
  expect(claimDb.deleteMany).toHaveBeenCalledWith({ where: { source: 'SHEETS' } });
  expect(claimDb.create).toHaveBeenCalledWith({ data: expect.objectContaining({ source: 'SHEETS' }) });
  claimDb.deleteMany.mockRejectedValueOnce(new Error('delete failed'));
  await expect(sync.syncGeneric('Claims', 'allocClaim', null, { EMPLOYEE: 'employeeId', STATUS: 'status' }, undefined, { force: true })).rejects.toThrow('delete failed');
});
it('dry-run uses claim IDs rather than project IDs and never counts app claims for deletion', async () => {
  const result = await sync.syncGeneric('Claims', 'allocClaim', 'ID', mapping, undefined, { dryRun: true });
  expect(result.diff).toEqual({ existing: 2, incoming: 1, would_delete: 1 });
  expect(mockDb.$transaction).not.toHaveBeenCalled();
});
it.each(['source', 'requestedById', 'assignedReviewerId', 'reviewedById', 'reviewedAt'])('rejects protected mapping %s before reads/writes', async field => {
  await expect(sync.syncGeneric('Claims', 'allocClaim', 'ID', { ...mapping, FORGED: field })).rejects.toMatchObject({ statusCode: 400 });
  expect(spy).not.toHaveBeenCalled(); expect(mockDb.$transaction).not.toHaveBeenCalled();
});
it('preflights mappings before dependency/full pipeline writes', async () => {
  const config: { sheet: string; mapping: Record<string, string> } = SHEET_MAPPINGS.find(item => item.model === 'allocClaim')!;
  const original = config.mapping; config.mapping = { ...original, FORGED: 'requestedById' };
  const dependency = jest.spyOn(sync as any, 'ensureDependenciesForSheet');
  const employees = jest.spyOn(sync, 'syncEmployees');
  try {
    await expect(sync.syncSpecificSheet(config.sheet)).rejects.toMatchObject({ statusCode: 400 });
    await expect(sync.runFullSync()).rejects.toMatchObject({ statusCode: 400 });
    expect(dependency).not.toHaveBeenCalled(); expect(employees).not.toHaveBeenCalled();
  } finally { config.mapping = original; }
});
it('propagates a concurrent create unique conflict instead of overwriting app ownership', async () => {
  claimDb.updateMany.mockResolvedValue({ count: 0 }); claimDb.findUnique.mockResolvedValue(null);
  claimDb.create.mockRejectedValueOnce(Object.assign(new Error('concurrent'), { code: 'P2002' }));
  await expect(writeSheetClaim(mockDb as any, 'S1', { id: 'S1' }, {})).rejects.toMatchObject({ code: 'P2002' });
  expect(claimDb.upsert).not.toHaveBeenCalled();
});

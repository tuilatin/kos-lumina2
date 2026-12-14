/**
 * GoogleSheetsWriteback unit tests — verifies Step 2 of the 2026-06-29
 * improvement sweep (journal: docs/improvement-journal-2026-06-29.md).
 *
 * Coverage:
 *  1. dryRun mode: returns planned `updates` without invoking the Sheets API
 *  2. dryRun mode: throws when the recordId matches more than one row
 *  3. dryRun mode: empty patch skips sheet read and audit
 *  4. live mode: writes through and closes the sync_history record as 'success'
 *  5. live mode: closes the sync_history record as 'failed' on a Sheets error
 *  6. live mode: multi-row match throws before opening an audit record
 */

const sheetsApiMock = {
  spreadsheets: {
    values: {
      get: jest.fn(),
      update: jest.fn(),
    },
  },
};

jest.mock('googleapis', () => ({
  google: {
    auth: {
      GoogleAuth: jest.fn().mockImplementation(() => ({})),
    },
    sheets: () => sheetsApiMock,
  },
}));

jest.mock('../src/config', () => ({
  config: {
    googleSheets: {
      spreadsheetId: 'test-sheet-id',
      serviceAccount: {
        client_email: 'svc@test.iam.gserviceaccount.com',
        private_key: '-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----\n',
      },
    },
  },
}));

const startSyncRecordMock = jest.fn();
const finishSyncRecordMock = jest.fn();
jest.mock('../src/services/syncHistory', () => ({
  startSyncRecord: (...args: any[]) => startSyncRecordMock(...args),
  finishSyncRecord: (...args: any[]) => finishSyncRecordMock(...args),
}));

import { GoogleSheetsWritebackService } from '../src/services/GoogleSheetsWriteback';
import {
  ValidationError,
  NotFoundError,
  ConflictError,
  ConfigError,
} from '../src/errors';

const HEADERS = ['PROJECT ID', 'PROJECT NAME', 'STATUS', 'START DATE'];
const SHEET_ROWS: string[][] = [
  HEADERS,
  ['HDR001', 'Alpha', 'Open', '2026-01-01'],
  ['HDR002', 'Beta', 'Closed', '2026-02-01'],
];

const buildService = () => new GoogleSheetsWritebackService();

describe('GoogleSheetsWritebackService — dryRun', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sheetsApiMock.spreadsheets.values.get.mockResolvedValue({ data: { values: SHEET_ROWS } });
  });

  it('returns planned updates without calling the Sheets API', async () => {
    const service = buildService();
    const result = await service.updateById(
      'project',
      'HDR001',
      { name: 'Alpha renamed', startDate: '2026-01-15' },
      { dryRun: true },
    );

    expect(result.dryRun).toBe(true);
    expect(result.status).toBe('none');
    expect(result.updatedCells).toBe(0);
    expect(result.appliedFields).toEqual([]);
    expect(result.skippedFields).toEqual([]);
    expect(result.skippedFormulaCells).toBe(0);
    expect(result.updates).toEqual([
      { range: 'Projects!B2', values: [['Alpha renamed']] },
      { range: 'Projects!D2', values: [['2026-01-15']] },
    ]);

    expect(sheetsApiMock.spreadsheets.values.update).not.toHaveBeenCalled();
    // Dry-run records an audit row with a `:dryrun` sheetId discriminator
    // so pre-flight checks are visible in sync_history.
    expect(startSyncRecordMock).toHaveBeenCalledWith({
      sheetId: 'writeback:project:HDR001:dryrun',
      triggeredBy: undefined,
    });
    const dryRunFinishCall = finishSyncRecordMock.mock.calls[0]?.[0];
    expect(dryRunFinishCall).toMatchObject({
      status: 'success',
      totalRows: 2,
      syncedCount: 0,
      skippedCount: 0,
    });
    expect(typeof dryRunFinishCall?.startedAt).toBe('number');
  });

  it('throws when the recordId matches more than one row', async () => {
    const service = buildService();
    const rowsWithDuplicate = [
      HEADERS,
      ['HDR001', 'Alpha', 'Open', '2026-01-01'],
      ['HDR001', 'Alpha-shadow', 'Open', '2026-01-02'],
    ];
    sheetsApiMock.spreadsheets.values.get.mockResolvedValue({ data: { values: rowsWithDuplicate } });

    await expect(
      service.updateById(
        'project',
        'HDR001',
        { name: 'Alpha renamed' },
        { dryRun: true },
      ),
    ).rejects.toThrow(/matched 2 rows/);

    expect(sheetsApiMock.spreadsheets.values.update).not.toHaveBeenCalled();
    expect(startSyncRecordMock).not.toHaveBeenCalled();
  });

  it('dryRun with empty patch returns dryRun:true with empty updates and still records an audit row', async () => {
    const service = buildService();
    const result = await service.updateById('project', 'HDR001', {}, { dryRun: true, triggeredBy: 'EMP_TEST' });

    expect(result.dryRun).toBe(true);
    expect(result.status).toBe('none');
    expect(result.updates).toEqual([]);
    expect(sheetsApiMock.spreadsheets.values.get).not.toHaveBeenCalled();
    expect(sheetsApiMock.spreadsheets.values.update).not.toHaveBeenCalled();
    // Audit row must still open even with zero planned updates — the fact
    // that an operator considered a no-op writeback is itself auditable.
    expect(startSyncRecordMock).toHaveBeenCalledWith({
      sheetId: 'writeback:project:HDR001:dryrun',
      triggeredBy: 'EMP_TEST',
    });
    const finishCall = finishSyncRecordMock.mock.calls[0]?.[0];
    expect(finishCall).toMatchObject({
      status: 'success',
      totalRows: 0,
      syncedCount: 0,
      skippedCount: 0,
    });
  });

  it('dryRun does not throw when the audit helper itself fails (sync_history unavailable)', async () => {
    startSyncRecordMock.mockRejectedValueOnce(new Error('sync_history table missing'));
    const service = buildService();

    // The dry-run must still return its planned updates — an audit failure
    // is a warn, not a throw (anti-pattern guard from handoff 2026-07-01).
    const result = await service.updateById(
      'project',
      'HDR001',
      { name: 'Alpha renamed' },
      { dryRun: true, triggeredBy: 'EMP_TEST' },
    );

    expect(result.dryRun).toBe(true);
    expect(result.updates).toEqual([
      { range: 'Projects!B2', values: [['Alpha renamed']] },
    ]);
    expect(sheetsApiMock.spreadsheets.values.update).not.toHaveBeenCalled();
    expect(startSyncRecordMock).toHaveBeenCalledTimes(1);
    expect(finishSyncRecordMock).not.toHaveBeenCalled();
  });
});

describe('GoogleSheetsWritebackService — live path audit trail', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sheetsApiMock.spreadsheets.values.get.mockResolvedValue({ data: { values: SHEET_ROWS } });
    startSyncRecordMock.mockResolvedValue('audit-uuid-1');
  });

  it('writes through and records a successful audit row', async () => {
    sheetsApiMock.spreadsheets.values.update.mockResolvedValue({ data: { updatedRange: 'Projects!B2:D2' } });
    const service = buildService();

    const result = await service.updateById(
      'project',
      'HDR002',
      { name: 'Beta renamed', startDate: '2026-02-15' },
      { triggeredBy: 'EMP_TEST' },
    );

    expect(result.dryRun).toBeUndefined();
    expect(result.status).toBe('full');
    expect(result.updatedCells).toBe(2);
    expect(result.appliedFields).toEqual(['name', 'startDate']);
    expect(sheetsApiMock.spreadsheets.values.update).toHaveBeenCalledTimes(2);

    expect(startSyncRecordMock).toHaveBeenCalledWith({
      sheetId: 'writeback:project:HDR002',
      triggeredBy: 'EMP_TEST',
    });

    const finishCall = finishSyncRecordMock.mock.calls[0]?.[0];
    expect(finishCall).toMatchObject({
      id: 'audit-uuid-1',
      status: 'success',
      totalRows: 2,
      syncedCount: 2,
      skippedCount: 0,
    });
    expect(typeof finishCall?.startedAt).toBe('number');
  });

  it('records a failed audit row when the Sheets API rejects', async () => {
    sheetsApiMock.spreadsheets.values.update.mockRejectedValue(new Error('PERMISSION_DENIED'));
    const service = buildService();

    await expect(
      service.updateById(
        'project',
        'HDR002',
        { name: 'Beta renamed' },
        { triggeredBy: 'EMP_TEST' },
      ),
    ).rejects.toThrow('PERMISSION_DENIED');

    expect(startSyncRecordMock).toHaveBeenCalledWith({
      sheetId: 'writeback:project:HDR002',
      triggeredBy: 'EMP_TEST',
    });

    const finishCall = finishSyncRecordMock.mock.calls[0]?.[0];
    expect(finishCall).toMatchObject({
      id: 'audit-uuid-1',
      status: 'failed',
      totalRows: 1,
      error: 'PERMISSION_DENIED',
    });
    expect(typeof finishCall?.startedAt).toBe('number');
  });

  it('throws before opening an audit record when the recordId matches more than one row', async () => {
    const rowsWithDuplicate = [
      HEADERS,
      ['HDR001', 'Alpha', 'Open', '2026-01-01'],
      ['HDR001', 'Alpha-shadow', 'Open', '2026-01-02'],
    ];
    sheetsApiMock.spreadsheets.values.get.mockResolvedValue({ data: { values: rowsWithDuplicate } });

    const service = buildService();

    await expect(
      service.updateById(
        'project',
        'HDR001',
        { name: 'Alpha renamed' },
        { triggeredBy: 'EMP_TEST' },
      ),
    ).rejects.toThrow(/matched 2 rows/);

    expect(sheetsApiMock.spreadsheets.values.update).not.toHaveBeenCalled();
    expect(startSyncRecordMock).not.toHaveBeenCalled();
    expect(finishSyncRecordMock).not.toHaveBeenCalled();
  });
});

describe('GoogleSheetsWritebackService — typed errors (CLAUDE.md §2.1)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sheetsApiMock.spreadsheets.values.get.mockResolvedValue({ data: { values: SHEET_ROWS } });
    startSyncRecordMock.mockResolvedValue('audit-uuid-1');
  });

  it('throws ValidationError (400) when recordId is missing', async () => {
    const service = buildService();
    await expect(
      service.updateById('project', '', { name: 'x' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('throws ValidationError (400) on an invalid date value', async () => {
    const service = buildService();
    await expect(
      service.updateById('project', 'HDR001', { startDate: 'not-a-date' }, { dryRun: true }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('throws NotFoundError (404) when the record is not present in the sheet', async () => {
    const service = buildService();
    await expect(
      service.updateById('project', 'MISSING999', { name: 'x' }, { dryRun: true }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('throws NotFoundError (404) when the sheet is empty', async () => {
    sheetsApiMock.spreadsheets.values.get.mockResolvedValue({ data: { values: [] } });
    const service = buildService();
    await expect(
      service.updateById('project', 'HDR001', { name: 'x' }, { dryRun: true }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('throws ConflictError (409) with details on a multi-row match', async () => {
    const rowsWithDuplicate = [
      HEADERS,
      ['HDR001', 'Alpha', 'Open', '2026-01-01'],
      ['HDR001', 'Alpha-shadow', 'Open', '2026-01-02'],
    ];
    sheetsApiMock.spreadsheets.values.get.mockResolvedValue({ data: { values: rowsWithDuplicate } });
    const service = buildService();

    const err = await service
      .updateById('project', 'HDR001', { name: 'x' }, { dryRun: true })
      .catch((e) => e);

    expect(err).toBeInstanceOf(ConflictError);
    expect(err.statusCode).toBe(409);
    expect(err.details).toMatchObject({ sheet: 'Projects', rowCount: 2 });
    expect((err.details as { rowIndices: number[] }).rowIndices).toEqual([2, 3]);
  });

  it('throws ConfigError (500) when the ID column cannot be found', async () => {
    sheetsApiMock.spreadsheets.values.get.mockResolvedValue({
      data: { values: [['NAME', 'STATUS'], ['Alpha', 'Open']] },
    });
    const service = buildService();
    await expect(
      service.updateById('project', 'HDR001', { name: 'x' }, { dryRun: true }),
    ).rejects.toBeInstanceOf(ConfigError);
  });

  it('throws ConfigError (500) when SPREADSHEET_ID is missing', async () => {
    const service = buildService();
    (service as unknown as { spreadsheetId: string }).spreadsheetId = '';
    await expect(
      service.updateById('project', 'HDR001', { name: 'x' }, { dryRun: true }),
    ).rejects.toBeInstanceOf(ConfigError);
  });
});

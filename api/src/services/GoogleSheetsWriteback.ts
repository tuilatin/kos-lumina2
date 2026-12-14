import { google } from 'googleapis';
import { config } from '../config';
import { logger } from '../logger';
import { startSyncRecord, finishSyncRecord } from './syncHistory';
import {
  ValidationError,
  NotFoundError,
  ConflictError,
  ConfigError,
  ServiceUnavailableError,
} from '../errors';

type WritebackPolicy = {
  sheetName: string;
  idHeaders: string[];
  editableFields: Record<string, string[]>;
};

type WritebackStatus = 'full' | 'partial' | 'none';

export type WritebackUpdate = {
  range: string;
  values: string[][];
};

export type WritebackResult = {
  updatedCells: number;
  status: WritebackStatus;
  appliedFields: string[];
  skippedFields: string[];
  skippedFormulaCells: number;
  // Present only when the call was executed in dry-run mode. `dryRun: true`
  // is a literal discriminator so callers can branch on it; `updates` is the
  // list of operations that *would* have been issued against Google Sheets.
  dryRun?: true;
  updates?: WritebackUpdate[];
};

export type UpdateByIdOptions = {
  // When true: do everything except call the Sheets API. The function still
  // reads the sheet, validates the ID lookup, and returns the planned
  // `updates` array. Use this for pre-flight checks before a real write.
  dryRun?: boolean;
  // Recorded in sync_history for the live (non-dryRun) path. Optional.
  triggeredBy?: string | undefined;
};

const PROJECT_WRITEBACK_POLICY: WritebackPolicy = {
  sheetName: 'Projects',
  idHeaders: ['PROJECT ID', 'ID'],
  editableFields: {
    name: ['PROJECT NAME', 'NAME'],
    status: ['STATUS'],
    type: ['TYPE'],
    subType: ['SUB TYPE', 'SUBTYPE'],
    clientId: ['CLIENT ID', 'CLIENT'],
    squadId: ['SQUAD ID', 'SQUAD'],
    pmId: ['PROJECT MANAGER ID', 'PM ID', 'PROJECT MANAGER'],
    amId: ['AM ID', 'ACCOUNT MANAGER ID', 'ACCOUNT MANAGER'],
    dmId: ['DM ID', 'DELIVERY MANAGER ID', 'DELIVERY MANAGER'],
    reportType: ['REPORT TYPE'],
    startDate: ['START DATE'],
    endDate: ['END DATE'],
  }
};

const POLICIES = {
  project: PROJECT_WRITEBACK_POLICY,
} as const;

type SupportedEntity = keyof typeof POLICIES;

const normalizeHeader = (value: string) => String(value || '').trim().toUpperCase();

const toColumnLetter = (index: number) => {
  let current = index + 1;
  let column = '';
  while (current > 0) {
    const remainder = (current - 1) % 26;
    column = String.fromCharCode(65 + remainder) + column;
    current = Math.floor((current - 1) / 26);
  }
  return column;
};

const formatDateForSheet = (value: Date | string) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError(`Invalid date value "${value}"`);
  }

  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatSheetValue = (field: string, value: unknown) => {
  if (value === undefined) return undefined;
  if (value === null) return '';

  if (field === 'startDate' || field === 'endDate') {
    return formatDateForSheet(value as Date | string);
  }

  return String(value);
};

export class GoogleSheetsWritebackService {
  private sheetsAPI: any;
  private spreadsheetId: string;

  /**
   * Open and close a sync_history audit row for a dry-run. Wrapped in
   * try/catch so a sync_history outage never breaks the dry-run path.
   * The `:dryrun` suffix on sheetId distinguishes pre-flight from real
   * writebacks when reviewing the audit log.
   */
  private async recordDryRunAudit(
    entity: SupportedEntity,
    recordId: string,
    triggeredBy: string | undefined,
    plannedUpdatesCount: number,
  ) {
    const auditStartedAt = Date.now();
    try {
      const auditId = await startSyncRecord({
        sheetId: `writeback:${entity}:${recordId}:dryrun`,
        triggeredBy,
      });
      await finishSyncRecord({
        id: auditId,
        status: 'success',
        totalRows: plannedUpdatesCount,
        syncedCount: 0,
        skippedCount: 0,
        startedAt: auditStartedAt,
      });
    } catch (err) {
      // Expected-fail: sync_history may be unavailable. Log a warning,
      // never let the audit path break the dry-run itself.
      logger.warn(
        { err, sheetId: `writeback:${entity}:${recordId}:dryrun` },
        '[Writeback] dry-run audit row skipped',
      );
    }
  }

  constructor() {
    this.spreadsheetId = config.googleSheets.spreadsheetId || '';
    this.initAuth();
  }

  private initAuth() {
    try {
      const saJSON = config.googleSheets.serviceAccount || {};
      if (!saJSON.client_email || !saJSON.private_key) {
        logger.warn('Google Service Account missing in .env during write-back init');
        return;
      }

      const auth = new google.auth.GoogleAuth({
        credentials: {
          client_email: saJSON.client_email,
          private_key: saJSON.private_key,
        },
        scopes: ['https://www.googleapis.com/auth/spreadsheets']
      });

      this.sheetsAPI = google.sheets({ version: 'v4', auth });
      logger.info('Google Sheets write-back API initialized successfully.');
    } catch (err) {
      logger.error({ err }, 'Failed to initialize Google Sheets write-back API');
    }
  }

  private ensureClient() {
    if (!this.sheetsAPI) {
      throw new ServiceUnavailableError('Sheets write-back API not initialized');
    }

    if (!this.spreadsheetId) {
      throw new ConfigError('SPREADSHEET_ID is missing. Check your .env file.');
    }
  }

  private async readSheetMatrix(sheetName: string) {
    this.ensureClient();
    const safeSheet = sheetName.includes(' ') ? `'${sheetName}'` : sheetName;
    const response = await this.sheetsAPI.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `${safeSheet}!A1:AZ2000`,
    });

    return response.data.values || [];
  }

  private getPolicy(entity: SupportedEntity) {
    return POLICIES[entity];
  }

  public sanitizePatch<T extends Record<string, unknown>>(entity: SupportedEntity, patch: T) {
    const policy = this.getPolicy(entity);
    const sanitized: Record<string, unknown> = {};

    for (const field of Object.keys(policy.editableFields)) {
      if (Object.prototype.hasOwnProperty.call(patch, field)) {
        sanitized[field] = patch[field];
      }
    }

    return sanitized as Partial<T>;
  }

  public async updateById(
    entity: SupportedEntity,
    recordId: string,
    patch: Record<string, unknown>,
    options?: UpdateByIdOptions,
  ) {
    const policy = this.getPolicy(entity);
    const sanitizedPatch = this.sanitizePatch(entity, patch);
    const patchEntries = Object.entries(sanitizedPatch).filter(([, value]) => value !== undefined);
    const dryRun = options?.dryRun === true;

    if (!recordId) {
      throw new ValidationError('recordId is required for sheet write-back');
    }

    if (patchEntries.length === 0) {
      if (dryRun) {
        await this.recordDryRunAudit(entity, recordId, options?.triggeredBy, 0);
        return {
          updatedCells: 0,
          status: 'none' as WritebackStatus,
          appliedFields: [],
          skippedFields: [],
          skippedFormulaCells: 0,
          dryRun: true,
          updates: [],
        };
      }
      return {
        updatedCells: 0,
        status: 'none' as WritebackStatus,
        appliedFields: [],
        skippedFields: [],
        skippedFormulaCells: 0,
      };
    }

    const rows = await this.readSheetMatrix(policy.sheetName);
    if (rows.length === 0) {
      throw new NotFoundError(`Sheet "${policy.sheetName}" is empty or unavailable`);
    }

    const headers = rows[0].map((header: string) => normalizeHeader(header));
    const idColumnIndex = headers.findIndex((header: string) => policy.idHeaders.includes(header));
    if (idColumnIndex < 0) {
      throw new ConfigError(`Unable to find ID column for sheet "${policy.sheetName}"`);
    }

    // Collect ALL matching row indices so we can refuse a partial overwrite
    // when the same recordId appears more than once. Google Sheets has no
    // unique constraint, so duplicates are possible and a silent update to
    // the first match would mask the second row.
    const matchingRowIndices: number[] = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i] || [];
      if (normalizeHeader(String(row[idColumnIndex] || '')) === normalizeHeader(recordId)) {
        matchingRowIndices.push(i);
      }
    }
    if (matchingRowIndices.length === 0) {
      throw new NotFoundError(`Record "${recordId}" was not found in sheet "${policy.sheetName}"`);
    }
    if (matchingRowIndices.length > 1) {
      // Sheet rows are 1-based (row 1 is the header), so the human-facing row
      // number is the array index + 1.
      const rowIndices = matchingRowIndices.map((idx) => idx + 1);
      throw new ConflictError(
        `Record "${recordId}" matched ${matchingRowIndices.length} rows in sheet "${policy.sheetName}" ` +
        `(sheet rows ${rowIndices.join(', ')}). ` +
        `Refusing to writeback to avoid silent partial overwrite.`,
        { sheet: policy.sheetName, recordId, rowCount: matchingRowIndices.length, rowIndices }
      );
    }
    const firstRowIndex = matchingRowIndices[0];
    if (firstRowIndex === undefined) {
      throw new NotFoundError(`Record "${recordId}" was not found in sheet "${policy.sheetName}"`);
    }
    const targetRowNumber = firstRowIndex + 1;

    const updates = patchEntries.map(([field, value]) => {
      const candidateHeaders = policy.editableFields[field] as string[] | undefined;
      if (!candidateHeaders) {
        throw new ConfigError(`Missing editable header mapping for field "${field}" in sheet "${policy.sheetName}"`);
      }
      const columnIndex = headers.findIndex((header: string) => candidateHeaders.includes(header));

      if (columnIndex < 0) {
        throw new ConfigError(`Missing editable column for field "${field}" in sheet "${policy.sheetName}"`);
      }

      return {
        range: `${policy.sheetName}!${toColumnLetter(columnIndex)}${targetRowNumber}`,
        values: [[formatSheetValue(field, value)]]
      };
    });

    if (dryRun) {
      // Pre-flight only. The sheet was read, ID was resolved, headers were
      // validated — caller gets the exact payload that *would* be sent.
      // Audit row records that a dry-run happened (fail-soft via helper).
      await this.recordDryRunAudit(entity, recordId, options?.triggeredBy, updates.length);
      return {
        updatedCells: 0,
        status: 'none' as WritebackStatus,
        appliedFields: [],
        skippedFields: [],
        skippedFormulaCells: 0,
        dryRun: true,
        updates,
      };
    }

    // Live path: open a sync_history record so the writeback is auditable.
    // startSyncRecord/finishSyncRecord are fail-soft (see syncHistory.ts), so
    // an unavailable sync_history table never blocks the actual write.
    const auditId = await startSyncRecord({
      sheetId: `writeback:${entity}:${recordId}`,
      triggeredBy: options?.triggeredBy,
    });
    const auditStartedAt = Date.now();
    let writebackResult: WritebackResult | null = null;
    let thrownError: unknown;

    try {
      const results = await Promise.allSettled(
        updates.map(update =>
          this.sheetsAPI.spreadsheets.values.update({
            spreadsheetId: this.spreadsheetId,
            range: update.range,
            valueInputOption: 'USER_ENTERED',
            requestBody: { values: update.values }
          })
        )
      );

      let written = 0;
      let skippedFormula = 0;
      const appliedFields: string[] = [];
      const skippedFields: string[] = [];
      let firstHardError: { reason: unknown; field: string } | null = null;

      for (const [index, result] of results.entries()) {
        const field = String(patchEntries[index]?.[0] || '');
        if (result.status === 'fulfilled') {
          written++;
          appliedFields.push(field);
        } else {
          const msg = String(result.reason?.message || result.reason || '');
          if (msg.includes('array formula') || msg.includes('merged cell')) {
            skippedFormula++;
            skippedFields.push(field);
            logger.warn({ sheet: policy.sheetName, msg }, '[Writeback] Skipped formula-protected cell');
          } else {
            if (!firstHardError) firstHardError = { reason: result.reason, field };
          }
        }
      }

      const status: WritebackStatus = written === 0 ? 'none' : skippedFields.length > 0 ? 'partial' : 'full';
      writebackResult = {
        updatedCells: written,
        status,
        appliedFields,
        skippedFields,
        skippedFormulaCells: skippedFormula,
      };

      if (firstHardError) {
        thrownError = firstHardError.reason;
      }
    } catch (err) {
      thrownError = err;
    } finally {
      if (thrownError) {
        await finishSyncRecord({
          id: auditId,
          status: 'failed',
          totalRows: updates.length,
          error: thrownError instanceof Error ? thrownError.message : String(thrownError),
          startedAt: auditStartedAt,
        });
      } else if (writebackResult) {
        await finishSyncRecord({
          id: auditId,
          status: 'success',
          totalRows: updates.length,
          syncedCount: writebackResult.updatedCells,
          skippedCount: writebackResult.skippedFormulaCells,
          startedAt: auditStartedAt,
        });
      }
    }

    if (thrownError) {
      throw thrownError;
    }
    return writebackResult as WritebackResult;
  }
}

export const googleSheetsWritebackService = new GoogleSheetsWritebackService();

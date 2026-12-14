import { Prisma } from '@prisma/client';
import prisma from '../db';
import { google } from 'googleapis';
import { config } from '../config';
import { logger } from '../logger';
import { withRetry } from '../utils/retry';
import { finishSyncRecord, startSyncRecord } from './syncHistory';
import { SHEET_MAPPINGS, parseBoolean, parseDateGeneric, parseDecimal, parsePercentage, FULL_REPLACE_THRESHOLDS } from './SyncMappings';
import { ConflictError, WipeGuardRejectedError } from '../errors';
import { randomUUID } from 'crypto';
import { validateClaimSheetMapping, writeSheetClaim } from './claimSheetsPolicy';



type RowData = Record<string, string | null>;

type SyncSkipped = {
  empty: number;
  missingId: number;
  missingEmployeeId: number;
  missingParentRef: number;
  missingRequired: number;
  writeError: number;
  appOwned: number;
};

type SyncIssue = {
  key: string;
  label: string;
  count: number;
  samples?: string[];
};

type ProcessedRowResult =
  | { kind: 'skip'; reason: Exclude<keyof SyncSkipped, 'writeError'> }
  | { kind: 'sync'; data: Record<string, any>; idValue?: string };

export type SyncSummary = {
  sheetId: string;
  sheet: string;
  model: string;
  status: 'success' | 'warning' | 'rejected';
  totalRows: number;
  syncedCount: number;
  skippedCount: number;
  deletedCount: number;
  skipped: SyncSkipped;
  issues: SyncIssue[];
  notes: string[];
  diff?: { existing: number; incoming: number; would_delete: number } | undefined;
  dryRun?: boolean | undefined;
  forced?: boolean | undefined;
};

const PROJECT_MODELS = new Set([
  'contract',
  'payment',
  'allocation',
  'allocClaim',
  'raidItem',
  'logwork',
  'weeklyReport',
  'milestone',
  'budget',
  'projectDescription',
  'actionItem',
  'pnlReport',
]);

const EMPLOYEE_MODELS = new Set([
  'allocation',
  'allocClaim',
  'raidItem',
  'logwork',
  'weeklyReport',
  'budget',
  'budgetSnapshot',
  'actionItem',
]);

const CLIENT_MODELS = new Set(['contract']);
const CONTRACT_MODELS = new Set(['payment']);
const BUDGET_MODELS = new Set(['allocation', 'budgetSnapshot']);
const NON_NULL_CREATED_AT_MODELS = new Set(['allocClaim', 'budgetSnapshot', 'logwork']);

const ALLOWED_SPREADSHEET_ID_ENV_KEYS = new Set(config.googleSheets.spreadsheetIdEnvAllowlist);

const resolveCustomSpreadsheetId = (spreadsheetIdEnv?: string): string | undefined => {
  if (!spreadsheetIdEnv || !ALLOWED_SPREADSHEET_ID_ENV_KEYS.has(spreadsheetIdEnv)) {
    return undefined;
  }

  return process.env[spreadsheetIdEnv];
};

const RELATION_KEYS = {
  project: new Set(['projectId']),
  employee: new Set(['employeeId', 'ownerId', 'picId', 'pmId', 'requestById', 'approvedById', 'createdById']),
  client: new Set(['clientId']),
  contract: new Set(['contractId']),
  budget: new Set(['budgetId', 'budgetRequestId']),
};

const REQUIRED_FIELDS: Record<string, string[]> = {
  actionItem: ['title'],
  dimOpportunity: ['name', 'stage'],
};

const ISSUE_LABELS: Record<keyof SyncSkipped, string> = {
  empty: 'Empty row or ID-only row',
  missingId: 'Missing ID',
  missingEmployeeId: 'Missing valid employeeId',
  missingParentRef: 'Missing valid parent reference',
  missingRequired: 'Missing required field',
  writeError: 'Data write failed',
  appOwned: 'Claim managed by Lumina; Sheets row skipped',
};

const emptySkipped = (): SyncSkipped => ({
  empty: 0,
  missingId: 0,
  missingEmployeeId: 0,
  missingParentRef: 0,
  missingRequired: 0,
  writeError: 0,
  appOwned: 0,
});

const splitCellCandidates = (value: unknown): string[] => {
  const raw = String(value || '').trim();
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean);
};

const unique = (values: string[]) => [...new Set(values)];

const parseInteger = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number.parseInt(String(value).replace(/[^0-9-]/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : null;
};

const pickFirst = <T>(...values: Array<T | null | undefined>): T | null => {
  for (const value of values) {
    if (value !== null && value !== undefined && value !== '') {
      return value;
    }
  }
  return null;
};

const normalizeLegacyRef = (value: unknown, validIds?: Set<string>): string | null => {
  const tokens = splitCellCandidates(value);
  if (tokens.length === 0) return null;

  const expanded = unique(tokens.flatMap((token) => {
    const cleaned = token.trim();
    const withoutOld = cleaned.replace(/^OLD-/i, '').trim();
    return unique([cleaned, withoutOld]).filter(Boolean);
  }));

  if (validIds && validIds.size > 0) {
    for (let i = expanded.length - 1; i >= 0; i -= 1) {
      const candidate = expanded[i];
      if (candidate && validIds.has(candidate)) return candidate;
    }
  }

  for (let i = expanded.length - 1; i >= 0; i -= 1) {
    const candidate = expanded[i];
    if (candidate && !/^OLD-/i.test(candidate)) return candidate;
  }

  return expanded[expanded.length - 1] || null;
};

const summarizeErrorKey = (message: string): string => {
  const lower = message.toLowerCase();
  if (lower.includes('foreign key constraint')) return 'fkConstraint';
  if (lower.includes('unique constraint')) return 'uniqueConstraint';
  if (lower.includes('must not be null')) return 'notNullConstraint';
  if (lower.includes('invalid value')) return 'invalidValue';
  return 'writeError';
};

const summarizeErrorLabel = (key: string): string => {
  switch (key) {
    case 'fkConstraint':
      return 'Foreign key constraint failed';
    case 'uniqueConstraint':
      return 'Unique constraint failed';
    case 'notNullConstraint':
      return 'Required field cannot be null';
    case 'invalidValue':
      return 'Invalid data format';
    default:
      return 'Data write failed';
  }
};

export class GoogleSheetsSync {
  private sheetsAPI: any;
  private spreadsheetId: string;
  // Guards against two write-mode syncs (e.g. cron + a manual trigger) running
  // concurrently, which raced on the employee-ID-rename cascade in syncEmployees
  // (findUnique-then-raw-UPDATE across 10 tables was not safe under overlap).
  // Dry-run syncs don't write, so they're exempt.
  private writeSyncInFlight = false;

  constructor() {
    this.spreadsheetId = config.googleSheets.spreadsheetId || '';
    this.initAuth();
  }

  // Migrates an Employee row's PK from oldId to newId within an existing
  // transaction. Every FK referencing Employee(id) (Allocation.employeeId,
  // AllocClaim.employeeId, Logwork.employeeId, RaidItem.ownerId,
  // ActionItem.picId, Budget.requestById/approvedById, Project.pmId/amId/dmId,
  // WeeklyReport.pmId) is declared `ON UPDATE CASCADE` in the schema
  // (see prisma/migrations/20260629071925_init/migration.sql), so renaming
  // Employee.id alone is sufficient — Postgres cascades it to every FK column.
  // Manually pre-updating those FK columns to newId here would violate the
  // constraint, since no Employee row has id = newId until this statement
  // runs (Postgres checks non-deferrable FKs immediately, per statement).
  // Idempotent: scoped by `WHERE "id" = oldId`, so a call that finds nothing
  // to move (oldId already renamed by a concurrent tx, or oldId === newId) is
  // a harmless no-op.
  private async reconcileEmployeeId(tx: Prisma.TransactionClient, oldId: string, newId: string): Promise<void> {
    if (oldId === newId) return;
    await tx.$executeRawUnsafe(`UPDATE lumina."Employee" SET "id" = $1 WHERE "id" = $2`, newId, oldId);
  }

  private async withWriteSyncLock<T>(dryRun: boolean | undefined, fn: () => Promise<T>): Promise<T> {
    if (dryRun) return fn();
    if (this.writeSyncInFlight) {
      throw new ConflictError('A Google Sheets sync is already in progress. Please wait for it to finish and try again.');
    }
    this.writeSyncInFlight = true;
    try {
      return await fn();
    } finally {
      this.writeSyncInFlight = false;
    }
  }

  private initAuth() {
    try {
      const saJSON = config.googleSheets.serviceAccount || {};
      if (!saJSON.client_email || !saJSON.private_key) {
        logger.warn('Google Service Account missing in .env during initAuth');
        return;
      }

      const auth = new google.auth.GoogleAuth({
        credentials: {
          client_email: saJSON.client_email,
          private_key: saJSON.private_key,
        },
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
      });

      this.sheetsAPI = google.sheets({ version: 'v4', auth });
      logger.info('Google Sheets API initialized successfully.');
    } catch (err) {
      logger.error({ err }, 'Failed to initialize Google Sheets API');
    }
  }

  private async getRows(
    sheetName: string,
    range = 'A:ZZZ',
    customSpreadsheetId?: string,
    valueRenderOption: 'FORMATTED_VALUE' | 'FORMULA' | 'UNFORMATTED_VALUE' = 'FORMATTED_VALUE'
  ): Promise<RowData[]> {
    if (!this.sheetsAPI) throw new Error('Sheets API not initialized');

    const safeSheet = sheetName.includes(' ') ? `'${sheetName}'` : sheetName;
    const targetSpreadsheetId = customSpreadsheetId || this.spreadsheetId;
    if (!targetSpreadsheetId) {
      throw new Error('Target spreadsheet ID is missing. Check your .env file.');
    }

    const res = await this.sheetsAPI.spreadsheets.values.get({
      spreadsheetId: targetSpreadsheetId,
      range: `${safeSheet}!${range}`,
      valueRenderOption,
    });

    const rows = res.data.values || [];
    if (rows.length === 0) return [];

    const headers = rows[0].map((header: string) => header.trim().toUpperCase());
    return rows.slice(1)
      .filter((row: string[]) => row.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== ''))
      .map((row: string[]) => {
        const obj: RowData = {};
        headers.forEach((header: string, index: number) => {
          const raw = row[index];
          obj[header] = raw !== null && raw !== undefined && String(raw).trim() !== '' ? String(raw).trim() : null;
        });
        return obj;
      });
  }

  private applyModelFallbacks(model: string, row: Record<string, unknown>, data: Record<string, any>) {
    if (model === 'dimOpportunity') {
      data.name = pickFirst(
        data.name,
        row['DEAL NAME (CLIENT NAME - PROJECT NAME)'],
        row['SALES CLOSE'],
        row.DEAL,
        data.id,
      );
      data.stage = pickFirst(data.stage, row.STATUS, row.INDUSTRY, 'Unknown');
      data.ownerName = pickFirst(data.ownerName, row['BD (SALES REP)'], row['DELIVER START']);
      data.value = pickFirst(
        parseDecimal(String(data.value ?? '')),
        parseDecimal(String(row['CUSTOMER GROUP'] ?? '')),
        parseDecimal(String(row['$ (USD)'] ?? '')),
      );
      data.probability = pickFirst(
        parseInteger(data.probability),
        parseInteger(parsePercentage(String(row['GROUP SERVICE'] ?? '')) ?? null),
        parseInteger(parsePercentage(String(row['% WIN'] ?? '')) ?? null),
      );
    }

    if (model === 'budgetSnapshot') {
      if (!data.data || typeof data.data !== 'object' || Array.isArray(data.data)) {
        data.data = {};
      }
      if (!data.version) {
        const nestedVersion = parseInteger((data.data as Record<string, unknown>).version);
        data.version = nestedVersion ?? 1;
      }
      (data.data as Record<string, unknown>).version = data.version;
    }

    if (NON_NULL_CREATED_AT_MODELS.has(model) && !data.createdAt) {
      data.createdAt = new Date();
    }
  }

  private nullifyUnknownRelations(
    model: string,
    data: Record<string, any>,
    refs: {
      projectIds: Set<string>;
      employeeIds: Set<string>;
      clientIds: Set<string>;
      contractIds: Set<string>;
      budgetIds: Set<string>;
    }
  ) {
    const shouldCheckProject = PROJECT_MODELS.has(model);
    const shouldCheckEmployee = EMPLOYEE_MODELS.has(model);
    const shouldCheckClient = CLIENT_MODELS.has(model);
    const shouldCheckContract = CONTRACT_MODELS.has(model);
    const shouldCheckBudget = BUDGET_MODELS.has(model);

    for (const key of RELATION_KEYS.project) {
      if (shouldCheckProject && data[key] && !refs.projectIds.has(String(data[key]))) data[key] = null;
    }
    for (const key of RELATION_KEYS.employee) {
      if (shouldCheckEmployee && data[key] && !refs.employeeIds.has(String(data[key]))) data[key] = null;
    }
    for (const key of RELATION_KEYS.client) {
      if (shouldCheckClient && data[key] && !refs.clientIds.has(String(data[key]))) data[key] = null;
    }
    for (const key of RELATION_KEYS.contract) {
      if (shouldCheckContract && data[key] && !refs.contractIds.has(String(data[key]))) data[key] = null;
    }
    for (const key of RELATION_KEYS.budget) {
      if (shouldCheckBudget && data[key] && !refs.budgetIds.has(String(data[key]))) data[key] = null;
    }
  }

  private hasMissingRequiredFields(model: string, data: Record<string, any>) {
    const requiredFields = REQUIRED_FIELDS[model] || [];
    return requiredFields.some((field) => data[field] === null || data[field] === undefined || String(data[field]).trim() === '');
  }

  private buildSummary(params: {
    sheetId: string;
    sheet?: string;
    model: string;
    totalRows: number;
    syncedCount: number;
    deletedCount?: number;
    skipped?: SyncSkipped | undefined;
    errorSamples?: Map<string, number> | undefined;
    notes?: string[] | undefined;
    status?: 'success' | 'warning' | 'rejected' | undefined;
    diff?: { existing: number; incoming: number; would_delete: number } | undefined;
    dryRun?: boolean | undefined;
    forced?: boolean | undefined;
  }): SyncSummary {
    const skipped = params.skipped || emptySkipped();
    const issues: SyncIssue[] = [];

    for (const [key, count] of Object.entries(skipped) as Array<[keyof SyncSkipped, number]>) {
      if (count > 0) {
        issues.push({
          key,
          label: ISSUE_LABELS[key],
          count,
        });
      }
    }

    if (params.errorSamples && params.errorSamples.size > 0) {
      const grouped = new Map<string, { count: number; samples: string[] }>();
      for (const [message, count] of params.errorSamples.entries()) {
        const key = summarizeErrorKey(message);
        const current = grouped.get(key) || { count: 0, samples: [] };
        current.count += count;
        if (current.samples.length < 3) {
          current.samples.push(message.split('\n').slice(-1)[0] || message);
        }
        grouped.set(key, current);
      }

      for (const [key, value] of grouped.entries()) {
        issues.push({
          key: `error:${key}`,
          label: summarizeErrorLabel(key),
          count: value.count,
          samples: value.samples,
        });
      }
    }

    const skippedCount = Object.values(skipped).reduce((sum, value) => sum + value, 0);
    const defaultStatus = skippedCount > 0 ? 'warning' : 'success';

    return {
      sheetId: params.sheetId,
      sheet: params.sheet || params.sheetId,
      model: params.model,
      status: params.status || defaultStatus,
      totalRows: params.totalRows,
      syncedCount: params.syncedCount,
      skippedCount,
      deletedCount: params.deletedCount || 0,
      skipped,
      issues,
      notes: params.notes || [],
      diff: params.diff,
      dryRun: params.dryRun,
      forced: params.forced,
    };
  }

  private processGenericRow(params: {
    row: RowData;
    formulaRow?: RowData | undefined;
    model: string;
    mapping: Record<string, string>;
    idCol: string | null;
    refs: {
      projectIds: Set<string>;
      employeeIds: Set<string>;
      clientIds: Set<string>;
      contractIds: Set<string>;
      budgetIds: Set<string>;
    };
    formulaDrivenHeaders: Set<string>;
    formulaMissingCounts: Map<string, number>;
  }): ProcessedRowResult {
    const {
      row,
      formulaRow,
      model,
      mapping,
      idCol,
      refs,
      formulaDrivenHeaders,
      formulaMissingCounts,
    } = params;

    const data: Record<string, any> = {};

    for (const [sheetKey, dbKey] of Object.entries(mapping)) {
      let value: any = row[sheetKey.toUpperCase()];
      if (value === undefined) continue;
      if (value === '' || value === '-') value = null;

      if (value !== null) {
        if (dbKey === 'projectId') {
          value = normalizeLegacyRef(value, refs.projectIds);
        } else if (RELATION_KEYS.employee.has(dbKey)) {
          value = normalizeLegacyRef(value, refs.employeeIds);
        } else if (dbKey === 'clientId') {
          value = normalizeLegacyRef(value, refs.clientIds);
        } else if (dbKey === 'contractId') {
          value = normalizeLegacyRef(value, refs.contractIds);
        } else if (RELATION_KEYS.budget.has(dbKey)) {
          value = normalizeLegacyRef(value, refs.budgetIds);
        }
      }

      if (value !== null) {
        const lowerDbKey = dbKey.toLowerCase();
        if (
          lowerDbKey.includes('date') ||
          lowerDbKey.includes('time') ||
          dbKey === 'createdAt' ||
          dbKey === 'updatedAt' ||
          dbKey === 'planStart' ||
          dbKey === 'planEnd' ||
          dbKey === 'claimStart' ||
          dbKey === 'claimEnd'
        ) {
          value = parseDateGeneric(value);
        } else if (dbKey === 'version') {
          value = parseInteger(value) ?? 1;
        } else if (model === 'dimOpportunity' && (dbKey === 'value' || dbKey === 'estimatedCost')) {
          value = parseDecimal(value);
        } else if (model === 'dimOpportunity' && dbKey === 'probability') {
          value = parseInteger(parsePercentage(value) ?? null);
        } else if (dbKey === 'pctCompleted' || dbKey === 'profitMarginPct') {
          value = parsePercentage(value);
        } else if (
          lowerDbKey.includes('md') ||
          lowerDbKey.includes('workload') ||
          dbKey === 'seniority' ||
          dbKey === 'effort' ||
          lowerDbKey.includes('amount') ||
          dbKey === 'salesMd'
        ) {
          value = parseDecimal(value);
        } else if (dbKey === 'isActive' || dbKey === 'isLocked') {
          value = parseBoolean(value);
        } else if (dbKey === 'data' && model === 'budgetSnapshot') {
          try {
            value = JSON.parse(value);
          } catch {
            value = {};
          }
          if (!value.version) value.version = 1;
          data.version = value.version;
        }
      }

      data[dbKey] = value;

      if (
        model === 'pnlReport' &&
        formulaDrivenHeaders.has(sheetKey.toUpperCase()) &&
        (value === null || value === undefined || value === '')
      ) {
        const formulaValue = String(formulaRow?.[sheetKey.toUpperCase()] || '').trim();
        if (formulaValue.startsWith('=')) {
          formulaMissingCounts.set(sheetKey, (formulaMissingCounts.get(sheetKey) || 0) + 1);
        }
      }
    }

    this.applyModelFallbacks(model, row, data);

    const hasValidData = Object.entries(data).some(([key, value]) => key !== 'id' && value !== null && value !== undefined && String(value).trim() !== '');
    if (!hasValidData) {
      return { kind: 'skip', reason: 'empty' };
    }

    if (['weeklyReport', 'pnlReport', 'budget', 'milestone', 'payment', 'contract', 'projectDescription'].includes(model)) {
      if (!data.projectId && !data.contractId) {
        return { kind: 'skip', reason: 'missingParentRef' };
      }
    }

    if (['raidItem', 'actionItem', 'expense'].includes(model)) {
      if (!data.projectId && !data.squadId && !data.targetTable) {
        return { kind: 'skip', reason: 'missingParentRef' };
      }
    }

    if (['allocation', 'allocClaim', 'logwork'].includes(model) && !data.employeeId) {
      return { kind: 'skip', reason: 'missingEmployeeId' };
    }

    if (this.hasMissingRequiredFields(model, data)) {
      return { kind: 'skip', reason: 'missingRequired' };
    }

    if (mapping._crmId && model === 'dimOpportunity') {
      data.crmId = data.id;
    }

    this.nullifyUnknownRelations(model, data, refs);

    if (idCol) {
      const idValue = row[idCol.toUpperCase()] || data.id;
      if (!idValue) {
        return { kind: 'skip', reason: 'missingId' };
      }
      data.id = idValue;
      return { kind: 'sync', data, idValue: String(idValue) };
    }

    return { kind: 'sync', data };
  }

  private async ensureDependenciesForSheet(sheetId: string, options?: { dryRun?: boolean; force?: boolean }) {
    const conf = SHEET_MAPPINGS.find((mapping) => mapping.sheet === sheetId);
    if (!conf) return;

    const dbKeys = new Set(Object.values(conf.mapping));
    const needsEmployees = Array.from(RELATION_KEYS.employee).some((key) => dbKeys.has(key));
    const needsProjects = Array.from(RELATION_KEYS.project).some((key) => dbKeys.has(key));
    const needsBudgets = Array.from(RELATION_KEYS.budget).some((key) => dbKeys.has(key));

    if (needsEmployees) {
      await this.syncEmployees(options);
    }
    if (needsProjects) {
      await this.syncProjects(options);
    }
    if (needsBudgets && sheetId !== 'Project Budgets') {
      const budgetConf = SHEET_MAPPINGS.find((mapping) => mapping.sheet === 'Project Budgets');
      if (budgetConf) {
        await this.syncGeneric(budgetConf.sheet, budgetConf.model, budgetConf.idCol, budgetConf.mapping, budgetConf.spreadsheetIdEnv, options);
      }
    }
  }

  public async syncEmployees(options?: { dryRun?: boolean; force?: boolean }): Promise<SyncSummary> {
    logger.info('[SYNC] Starting Employees sync...');
    try {
      const rawEmployees = await this.getRows('Employees');
      const employeeMap = new Map<string, RowData>();
      const errorSamples = new Map<string, number>();
      let duplicateEmails = 0;
      let count = 0;

      for (const employee of rawEmployees) {
        const email = String(employee.EMAIL || '').trim().toLowerCase();
        if (!email) continue;
        if (employeeMap.has(email)) duplicateEmails += 1;
        employeeMap.set(email, employee);
      }

      const employees = Array.from(employeeMap.values());
      if (duplicateEmails > 0) {
        logger.warn(`[SYNC] Employees sheet contains ${duplicateEmails} duplicate email rows. Keeping last row for each email.`);
      }

      for (const emp of employees) {
        const email = String(emp.EMAIL || '').trim().toLowerCase();
        if (!email) continue;

        const squadId = emp['SQUAD ID'];
        if (squadId && !options?.dryRun) {
          await prisma.squad.upsert({
            where: { id: squadId },
            update: { name: emp.SQUAD || squadId },
            create: { id: squadId, name: emp.SQUAD || squadId },
          });
        }

        const chapterId = emp['CHAPTER ID'];
        if (chapterId && !options?.dryRun) {
          await prisma.chapter.upsert({
            where: { id: chapterId },
            update: { name: emp.CHAPTER || chapterId },
            create: { id: chapterId, name: emp.CHAPTER || chapterId },
          });
        }

        const sheetId = emp['EMPLOYEE ID'];
        const employeePayload: any = {
          fullName: emp['FULL NAME'] || sheetId || email.split('@')[0],
          jobTitle: emp['JOB TITLE'] ?? null,
          department: emp.DEPARTMENT ?? null,
          squadId: squadId || null,
          chapterId: chapterId || null,
          level: emp.LEVEL ?? null,
          seniority: emp.SENIORITY ? parseDecimal(emp.SENIORITY) : null,
          typeName: emp['TYPE NAME'] || emp.TYPENAME || null,
          startDate: emp['START DATE'] ? parseDateGeneric(emp['START DATE']) : null,
          endDate: emp['END DATE'] ? parseDateGeneric(emp['END DATE']) : null,
          role: emp.ROLE || 'Member',
          email,
        };

        try {
          if (!options?.dryRun) {
            await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
              const existing = await tx.employee.findUnique({ where: { email } });
              if (existing && sheetId && existing.id !== sheetId) {
                await this.reconcileEmployeeId(tx, existing.id, sheetId);

                await tx.employee.update({
                  where: { id: sheetId },
                  data: employeePayload,
                });
              } else {
                const row = await tx.employee.upsert({
                  where: { email },
                  update: employeePayload,
                  create: {
                    id: sheetId || email.split('@')[0],
                    ...employeePayload,
                  },
                });

                // A concurrent actor outside this sync (e.g. POST /api/auth/google
                // provisioning a first-login employee) may have created this row,
                // under a different id, between our findUnique above and this
                // upsert — the ON CONFLICT (email) DO UPDATE then preserved that
                // id instead of the sheet's canonical EMPLOYEE ID. Detect and
                // migrate onto the sheet id so downstream FK-synced tables
                // (Allocation, Logwork, ...) resolve against the right row.
                if (sheetId && row.id !== sheetId) {
                  await this.reconcileEmployeeId(tx, row.id, sheetId);
                  await tx.employee.update({
                    where: { id: sheetId },
                    data: employeePayload,
                  });
                }
              }
            });
          }
          count += 1;
        } catch (error: any) {
          const msg = String(error?.message || error);
          errorSamples.set(msg, (errorSamples.get(msg) || 0) + 1);
        }
      }

      logger.info(`[SYNC] Upserted ${count} Employees.`);
      return this.buildSummary({
        sheetId: 'Employees',
        sheet: 'Employees',
        model: 'employee',
        totalRows: rawEmployees.length,
        syncedCount: count,
        skipped: {
          ...emptySkipped(),
          writeError: Array.from(errorSamples.values()).reduce((sum, value) => sum + value, 0),
        },
        errorSamples,
        notes: duplicateEmails > 0 ? [`Detected ${duplicateEmails} duplicate email rows. The last row for each email is retained.`] : [],
        dryRun: options?.dryRun,
      });
    } catch (error) {
      logger.error({ err: error }, '[SYNC] Failed to sync Employees');
      throw error;
    }
  }

  public async syncProjects(options?: { dryRun?: boolean; force?: boolean }): Promise<SyncSummary> {
    logger.info('[SYNC] Starting Projects sync...');
    try {
      const projects = await this.getRows('Projects');
      const errorSamples = new Map<string, number>();
      let count = 0;

      for (const proj of projects) {
        const id = proj['PROJECT ID'] || proj.ID;
        if (!id) continue;

        const extractId = (value: string | null | undefined) => value?.match(/\(([^)]+)\)/)?.[1] || value?.trim() || null;
        const clientId = proj['CLIENT ID'] || proj.CLIENT;

        if (clientId && !options?.dryRun) {
          await prisma.client.upsert({
            where: { id: clientId },
            update: { name: proj.CLIENT || clientId },
            create: { id: clientId, name: proj.CLIENT || clientId },
          });
        }

        const squadId = proj['SQUAD ID'] || proj.SQUAD;
        if (squadId && !options?.dryRun) {
          await prisma.squad.upsert({
            where: { id: squadId },
            update: { name: proj.SQUAD || squadId },
            create: { id: squadId, name: proj.SQUAD || squadId },
          });
        }

        try {
          const pmId = extractId(proj['PROJECT MANAGER ID']) || extractId(proj['PM ID']) || extractId(proj['PROJECT MANAGER']) || null;
          const amId = extractId(proj['AM ID']) || extractId(proj['ACCOUNT MANAGER ID']) || extractId(proj['ACCOUNT MANAGER']) || null;
          const dmId = extractId(proj['DM ID']) || extractId(proj['DELIVERY MANAGER ID']) || extractId(proj['DELIVERY MANAGER']) || null;
          const projectName = proj.NAME || proj['PROJECT NAME'] || 'Unnamed Project';
          const projectPayload: any = {
            name: projectName,
            status: proj.STATUS ?? null,
            type: proj.TYPE ?? null,
            subType: proj['SUB TYPE'] || proj.SUBTYPE || null,
            clientId: clientId || null,
            pmId,
            amId,
            dmId,
            squadId: squadId || null,
            reportType: proj['REPORT TYPE'] || null,
            startDate: proj['START DATE'] ? parseDateGeneric(proj['START DATE']) : null,
            endDate: proj['END DATE'] ? parseDateGeneric(proj['END DATE']) : null,
            saleMd: proj['SALE MD'] || proj['SALES MD'] ? parseDecimal(proj['SALE MD'] || proj['SALES MD'] || '') : null,
            allocMd: proj['ALLOC MD'] ? parseDecimal(proj['ALLOC MD']) : null,
            totalCostMd: proj['TOTAL COST MD'] ? parseDecimal(proj['TOTAL COST MD']) : null,
            expenseMd: proj['EXPENSE MD'] ? parseDecimal(proj['EXPENSE MD']) : null,
          };

          if (!options?.dryRun) {
            await prisma.project.upsert({
              where: { id },
              update: projectPayload,
              create: {
                id,
                ...projectPayload,
              },
            });
          }
          count += 1;
        } catch (error: any) {
          const msg = String(error?.message || error);
          errorSamples.set(msg, (errorSamples.get(msg) || 0) + 1);
          logger.error({ err: error, projectId: id }, '[SYNC] Failed to upsert project');
        }
      }

      logger.info(`[SYNC] Upserted ${count} Projects.`);
      return this.buildSummary({
        sheetId: 'Projects',
        sheet: 'Projects',
        model: 'project',
        totalRows: projects.length,
        syncedCount: count,
        skipped: {
          ...emptySkipped(),
          writeError: Array.from(errorSamples.values()).reduce((sum, value) => sum + value, 0),
        },
        errorSamples,
        dryRun: options?.dryRun,
      });
    } catch (error) {
      logger.error({ err: error }, '[SYNC] Failed to sync Projects');
      throw error;
    }
  }

  public async syncGeneric(
    sheet: string,
    model: string,
    idCol: string | null,
    mapping: Record<string, string>,
    spreadsheetIdEnv?: string,
    options?: { dryRun?: boolean; force?: boolean }
  ): Promise<SyncSummary> {
    logger.info(`[SYNC] Starting ${sheet} sync into ${model}...`);
    try {
      validateClaimSheetMapping(model, mapping);
      const customSpreadsheetId = resolveCustomSpreadsheetId(spreadsheetIdEnv);
      const rows = await this.getRows(sheet, 'A:ZZZ', customSpreadsheetId);
      const formulaRows = model === 'pnlReport'
        ? await this.getRows(sheet, 'A:ZZZ', customSpreadsheetId, 'FORMULA')
        : [];
      const skipped = emptySkipped();
      const errorSamples = new Map<string, number>();
      const incomingIds = new Set<string>();
      const shouldPruneMissing = !!idCol;
      const notes: string[] = [];
      let count = 0;
      let deletedCount = 0;
      const formulaDrivenHeaders = new Set<string>();
      const formulaMissingCounts = new Map<string, number>();

      if (model === 'pnlReport') {
        for (const formulaRow of formulaRows.slice(0, 3)) {
          for (const [sheetKey] of Object.entries(mapping)) {
            const v = String(formulaRow[sheetKey.toUpperCase()] || '').trim();
            if (v.startsWith('=')) formulaDrivenHeaders.add(sheetKey.toUpperCase());
          }
        }
      }

      const [projectIds, employeeIds, clientIds, contractIds, budgetIds] = await Promise.all([
        PROJECT_MODELS.has(model)
          ? prisma.project.findMany({ select: { id: true } }).then((items: { id: string }[]) => new Set(items.map((item) => item.id)))
          : Promise.resolve(new Set<string>()),
        EMPLOYEE_MODELS.has(model)
          ? prisma.employee.findMany({ select: { id: true } }).then((items: { id: string }[]) => new Set(items.map((item) => item.id)))
          : Promise.resolve(new Set<string>()),
        CLIENT_MODELS.has(model)
          ? prisma.client.findMany({ select: { id: true } }).then((items: { id: string }[]) => new Set(items.map((item) => item.id)))
          : Promise.resolve(new Set<string>()),
        CONTRACT_MODELS.has(model)
          ? prisma.contract.findMany({ select: { id: true } }).then((items: { id: string }[]) => new Set(items.map((item) => item.id)))
          : Promise.resolve(new Set<string>()),
        BUDGET_MODELS.has(model)
          ? prisma.budget.findMany({ select: { id: true } }).then((items: { id: string }[]) => new Set(items.map((item) => item.id)))
          : Promise.resolve(new Set<string>()),
      ]);

      const isClaim = model === 'allocClaim';
      const claimRows = isClaim ? await prisma.allocClaim.findMany({ select: { id: true, source: true } }) : [];
      const mirrorIds = new Set(claimRows.filter(row => row.source === 'SHEETS').map(row => row.id));
      const protectedIds = new Set(claimRows.filter(row => row.source === 'LUMINA').map(row => row.id));
      const existing = isClaim ? mirrorIds.size : await (prisma as any)[model].count();
      if (isClaim) notes.push(`Preserved ${protectedIds.size} app-owned claims; Sheets only manages SHEETS claims.`);
      if (isClaim && !idCol && Object.values(mapping).includes('id')) {
        const seen = new Set<string>();
        for (const row of rows) {
          const processed = this.processGenericRow({ row, model, mapping, idCol,
            refs: { projectIds, employeeIds, clientIds, contractIds, budgetIds }, formulaDrivenHeaders, formulaMissingCounts: new Map() });
          if (processed.kind !== 'sync' || !processed.data.id || protectedIds.has(processed.data.id)) continue;
          if (seen.has(processed.data.id)) throw new ConflictError('Duplicate claim ID in full-replace Sheets input');
          seen.add(processed.data.id);
        }
      }
      let incoming = rows.length;

      // --- WIPE GUARD CHECK FOR FULL-REPLACE STRATEGY (idCol === null) ---
      let isRejected = false;
      let rejectionReason = '';
      const threshold = FULL_REPLACE_THRESHOLDS[model] ?? 0.5;

      if (!idCol) {
        let syncableIncoming = 0;
        for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
          const row = rows[rowIndex];
          if (!row) continue;
          const processed = this.processGenericRow({
            row,
            formulaRow: formulaRows[rowIndex],
            model,
            mapping,
            idCol,
            refs: {
              projectIds,
              employeeIds,
              clientIds,
              contractIds,
              budgetIds,
            },
            formulaDrivenHeaders,
            formulaMissingCounts: new Map<string, number>(),
          });
          if (processed.kind === 'sync' && !(isClaim && processed.data.id && protectedIds.has(processed.data.id))) {
            syncableIncoming += 1;
          }
        }

        incoming = syncableIncoming;

        if (incoming === 0) {
          isRejected = true;
          rejectionReason = 'incoming row count is zero';
        } else if (existing > 0 && incoming < threshold * existing) {
          isRejected = true;
          rejectionReason = `incoming row count (${incoming}) is below threshold of ${threshold * 100}% of existing rows (${existing})`;
        }

        if (isRejected) {
          const diff = { existing, incoming, would_delete: existing };
          if (options?.dryRun) {
            notes.push(`Dry-run: Sync would be rejected because ${rejectionReason}`);
            return this.buildSummary({
              sheetId: sheet,
              sheet,
              model,
              totalRows: rows.length,
              syncedCount: 0,
              deletedCount: 0,
              skipped,
              notes,
              status: 'rejected',
              diff,
              dryRun: true,
              forced: false,
            });
          }

          if (!options?.force) {
            throw new WipeGuardRejectedError(`Wipe guard rejected sync for ${sheet}: ${rejectionReason}`, {
              diff,
              threshold,
              forced: false,
            });
          } else {
            notes.push(`Wipe guard bypassed by force flag.`);
          }
        }
      }

      if (options?.dryRun) {
        // --- DRY-RUN PARSING & VALIDATION ONLY (NO DB WRITE) ---
        for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
          const row = rows[rowIndex];
          if (!row) continue;
          const processed = this.processGenericRow({
            row,
            formulaRow: formulaRows[rowIndex],
            model,
            mapping,
            idCol,
            refs: {
              projectIds,
              employeeIds,
              clientIds,
              contractIds,
              budgetIds,
            },
            formulaDrivenHeaders,
            formulaMissingCounts,
          });

          if (processed.kind === 'skip') {
            skipped[processed.reason] += 1;
            continue;
          }

          if (isClaim && processed.data.id && protectedIds.has(processed.data.id)) {
            skipped.appOwned += 1;
            continue;
          }

          if (processed.idValue) {
            incomingIds.add(processed.idValue);
          }
          count += 1;
        }

        if (shouldPruneMissing) {
          const existingIds = isClaim ? mirrorIds : PROJECT_MODELS.has(model) ? projectIds :
                              EMPLOYEE_MODELS.has(model) ? employeeIds :
                              CLIENT_MODELS.has(model) ? clientIds :
                              CONTRACT_MODELS.has(model) ? contractIds :
                              BUDGET_MODELS.has(model) ? budgetIds : new Set<string>();
          let dryRunDeleted = 0;
          for (const extId of existingIds) {
            if (isClaim && incomingIds.size === 0) break;
            if (!incomingIds.has(extId)) {
              dryRunDeleted += 1;
            }
          }
          deletedCount = dryRunDeleted;
        } else {
          deletedCount = existing;
        }
      } else {
        // --- LIVE MODE: WRITE TO DB INSIDE TRANSACTION ---
        await prisma.$transaction(async (tx) => {
          if (!idCol) {
            logger.info(`[SYNC] ${sheet} uses full-replace strategy. Deleting old records...`);
            if (isClaim) {
              deletedCount = (await tx.allocClaim.deleteMany({ where: { source: 'SHEETS' } })).count;
            } else try {
              const wipeResult = await (tx as any)[model].deleteMany({});
              deletedCount = wipeResult.count;
              logger.info(`[SYNC] Wiped ${deletedCount} old ${model} records.`);
            } catch {
              logger.info(`[SYNC] DeleteMany skipped for ${model}`);
            }
          }

          for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
            const row = rows[rowIndex];
            if (!row) continue;
            const processed = this.processGenericRow({
              row,
              formulaRow: formulaRows[rowIndex],
              model,
              mapping,
              idCol,
              refs: {
                projectIds,
                employeeIds,
                clientIds,
                contractIds,
                budgetIds,
              },
              formulaDrivenHeaders,
              formulaMissingCounts,
            });

            if (processed.kind === 'skip') {
              skipped[processed.reason] += 1;
              continue;
            }

            const data = processed.data;

            if (model === 'contract' && data.clientId) {
              const normalizedClientId = String(data.clientId);
              if (!clientIds.has(normalizedClientId)) {
                await tx.client.upsert({
                  where: { id: normalizedClientId },
                  update: { name: normalizedClientId },
                  create: { id: normalizedClientId, name: normalizedClientId },
                });
                clientIds.add(normalizedClientId);
              }
            }

            if (isClaim) {
              const id = processed.idValue || data.id || `CLS-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
              const result = await writeSheetClaim(tx, id, { ...data, id }, data);
              if (result === 'protected') { skipped.appOwned += 1; continue; }
              if (idCol) incomingIds.add(id);
            } else if (idCol) {
              incomingIds.add(processed.idValue as string);
              await (tx as any)[model].upsert({
                where: { id: processed.idValue },
                update: data,
                create: data,
              });
            } else {
              await (tx as any)[model].create({ data });
            }
            count += 1;
          }

          if (shouldPruneMissing && incomingIds.size > 0) {
            const deleted = await (tx as any)[model].deleteMany({
              where: {
                ...(isClaim ? { source: 'SHEETS' } : {}),
                id: { notIn: Array.from(incomingIds) },
              },
            });
            deletedCount = deleted.count;
            logger.info(`[SYNC] Removed ${deletedCount} stale ${sheet} records not present in source sheet.`);
          }
        });
      }

      if (Object.values(skipped).some((value) => value > 0)) {
        logger.info({ skipped }, `[SYNC] Skip summary for ${sheet}`);
      }
      if (errorSamples.size > 0) {
        logger.info({ errors: Array.from(errorSamples.entries()).slice(0, 10) }, `[SYNC] Error summary for ${sheet}`);
      }
      if (formulaMissingCounts.size > 0) {
        const summary = Array.from(formulaMissingCounts.entries())
          .map(([key, v]) => `${key}:${v}`)
          .join(', ');
        notes.push(`Formula-driven columns missing evaluated values: ${summary}`);
        logger.warn({ sheet, formulaMissingCounts: Object.fromEntries(formulaMissingCounts) }, '[SYNC] Formula values missing');
      }

      logger.info(`[SYNC] Synchronized ${count} records for ${sheet}.`);
      return this.buildSummary({
        sheetId: sheet,
        sheet,
        model,
        totalRows: rows.length,
        syncedCount: count,
        deletedCount,
        skipped,
        errorSamples,
        notes,
        diff: { existing, incoming: isClaim ? count : rows.length, would_delete: idCol ? deletedCount : existing },
        dryRun: options?.dryRun,
        forced: options?.force,
      });
    } catch (error) {
      logger.error({ err: error, sheet }, '[SYNC] Failed to sync sheet');
      throw error;
    }
  }

  public getAvailableMappings() {
    return [
      { id: 'Employees', name: 'Employees', type: 'Core' },
      { id: 'Projects', name: 'Projects', type: 'Core' },
      ...SHEET_MAPPINGS.map((mapping) => ({ id: mapping.sheet, name: mapping.sheet, type: 'Data' })),
    ];
  }

  public async syncSpecificSheet(sheetId: string, triggeredBy?: string, options?: { dryRun?: boolean; force?: boolean }): Promise<SyncSummary> {
    logger.info(`[SYNC] Executing granular sync for: ${sheetId}`);
    const preflight = SHEET_MAPPINGS.find(mapping => mapping.sheet === sheetId);
    if (preflight) validateClaimSheetMapping(preflight.model, preflight.mapping);
    return this.withWriteSyncLock(options?.dryRun, () =>
      this.runWithRetry(sheetId, triggeredBy, options, async () => {
        if (sheetId === 'Employees') return this.syncEmployees(options);
        if (sheetId === 'Projects') return this.syncProjects(options);

        const conf = SHEET_MAPPINGS.find((mapping) => mapping.sheet === sheetId);
        if (!conf) throw new Error(`Mapping configuration not found for sheet: ${sheetId}`);

        await this.ensureDependenciesForSheet(sheetId, options);
        return this.syncGeneric(conf.sheet, conf.model, conf.idCol, conf.mapping, conf.spreadsheetIdEnv, options);
      }),
    );
  }

  public async runFullSync(triggeredBy?: string, options?: { dryRun?: boolean; force?: boolean }) {
    for (const mapping of SHEET_MAPPINGS) validateClaimSheetMapping(mapping.model, mapping.mapping);
    return this.withWriteSyncLock(options?.dryRun, async () => {
      logger.info('[SYNC] Executing Full Synchronization Pipeline...');
      const results: SyncSummary[] = [];

      results.push(await this.runWithRetry('Employees', triggeredBy, options, () => this.syncEmployees(options)));
      results.push(await this.runWithRetry('Projects', triggeredBy, options, () => this.syncProjects(options)));

      for (const conf of SHEET_MAPPINGS) {
        try {
          results.push(
            await this.runWithRetry(conf.sheet, triggeredBy, options, () =>
              this.syncGeneric(conf.sheet, conf.model, conf.idCol, conf.mapping, conf.spreadsheetIdEnv, options),
            ),
          );
        } catch (error) {
          logger.warn({ err: error, sheet: conf.sheet }, `[SYNC] Skipping ${conf.sheet} after retries exhausted.`);
        }
      }

      return { success: true, timestamp: new Date(), results };
    });
  }

  /**
   * Wrap one sheet sync in retry + persistence (sync_history).
   * Records: pending → success | failed | rejected.
   * Retry: 3 attempts, exponential backoff (500ms → 1s → 2s + jitter).
   */
  private async runWithRetry(
    sheetId: string,
    triggeredBy: string | undefined,
    options: { dryRun?: boolean; force?: boolean } | undefined,
    operation: () => Promise<SyncSummary>,
  ): Promise<SyncSummary> {
    if (options?.dryRun) {
      return operation();
    }

    let attemptCount = 0;
    try {
      const summary = await withRetry(
        async () => {
          attemptCount += 1;
          const startedAt = Date.now();
          const recordId = await startSyncRecord({ sheetId, triggeredBy, attempt: attemptCount });

          try {
            const attemptSummary = await operation();
            await finishSyncRecord({
              id: recordId,
              status: 'success',
              totalRows: attemptSummary.totalRows,
              syncedCount: attemptSummary.syncedCount,
              skippedCount: attemptSummary.skippedCount,
              deletedCount: attemptSummary.deletedCount,
              startedAt,
              metadata: {
                diff: attemptSummary.diff,
                threshold: FULL_REPLACE_THRESHOLDS[attemptSummary.model] ?? 0.5,
                forced: attemptSummary.forced ?? false,
              }
            });
            return attemptSummary;
          } catch (error) {
            const isWipeReject = error instanceof WipeGuardRejectedError;
            const details = isWipeReject ? (error.details as any) : undefined;

            await finishSyncRecord({
              id: recordId,
              status: isWipeReject ? 'rejected' : 'failed',
              error: error instanceof Error ? error.message : String(error),
              startedAt,
              metadata: details ? {
                diff: details.diff,
                threshold: details.threshold,
                forced: details.forced ?? false,
              } : undefined
            });
            throw error;
          }
        },
        {
          label: `sync:${sheetId}`,
          maxAttempts: 3,
          initialDelayMs: 500,
          factor: 2,
          shouldRetry: (err) => {
            if (err instanceof WipeGuardRejectedError) return false;
            // Bail on configuration errors that retry can't fix.
            const message = err instanceof Error ? err.message : String(err);
            return !/Mapping configuration not found|invalid_grant|Invalid Credentials|WIPE_GUARD_REJECTED/i.test(message);
          },
        },
      );
      if (attemptCount > 1) {
        logger.info({ sheetId, attempts: attemptCount }, '[SYNC] Succeeded after retries');
      }
      return summary;
    } catch (error) {
      throw error;
    }
  }
}

export const syncService = new GoogleSheetsSync();

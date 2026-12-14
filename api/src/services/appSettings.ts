import prisma from '../db';
import { ValidationError } from '../errors';

export const PROJECT_WRITEBACK_SETTING_KEY = 'PROJECT_WRITEBACK_MODE';
export const WEEKLY_REPORT_TO_EMAIL_SETTING_KEY = 'WEEKLY_REPORT_TO_EMAIL';

export const PROJECT_WRITEBACK_MODES = {
  DB_ONLY: 'db_only',
  DB_AND_SHEETS: 'db_and_sheets',
} as const;

export type ProjectWritebackMode = typeof PROJECT_WRITEBACK_MODES[keyof typeof PROJECT_WRITEBACK_MODES];

const VALID_PROJECT_WRITEBACK_MODES = new Set<string>(Object.values(PROJECT_WRITEBACK_MODES));

export const normalizeProjectWritebackMode = (value: unknown): ProjectWritebackMode => {
  if (value === PROJECT_WRITEBACK_MODES.DB_AND_SHEETS) {
    return PROJECT_WRITEBACK_MODES.DB_AND_SHEETS;
  }
  return PROJECT_WRITEBACK_MODES.DB_ONLY;
};

export const assertProjectWritebackMode = (value: unknown): ProjectWritebackMode => {
  if (typeof value !== 'string' || !VALID_PROJECT_WRITEBACK_MODES.has(value)) {
    throw new ValidationError('Invalid project writeback mode');
  }
  return value as ProjectWritebackMode;
};

export const getProjectWritebackMode = async (db: any = prisma): Promise<ProjectWritebackMode> => {
  const row = await db.config.findUnique({ where: { key: PROJECT_WRITEBACK_SETTING_KEY } });
  return normalizeProjectWritebackMode(row?.value);
};

export const setProjectWritebackMode = async (mode: ProjectWritebackMode, db: any = prisma): Promise<ProjectWritebackMode> => {
  const value = assertProjectWritebackMode(mode);
  const row = await db.config.upsert({
    where: { key: PROJECT_WRITEBACK_SETTING_KEY },
    create: { key: PROJECT_WRITEBACK_SETTING_KEY, value },
    update: { value },
  });
  return normalizeProjectWritebackMode(row.value);
};

const normalizeEmail = (value: unknown): string => String(value || '').trim().toLowerCase();

export const getWeeklyReportToEmail = async (fallbackEmail: string, db: any = prisma): Promise<string> => {
  const row = await db.config.findUnique({ where: { key: WEEKLY_REPORT_TO_EMAIL_SETTING_KEY } });
  const configured = normalizeEmail(row?.value);
  return configured || normalizeEmail(fallbackEmail);
};

export const setWeeklyReportToEmail = async (email: string, db: any = prisma): Promise<string> => {
  const normalized = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new ValidationError('Invalid weekly report recipient email');
  }

  const row = await db.config.upsert({
    where: { key: WEEKLY_REPORT_TO_EMAIL_SETTING_KEY },
    create: { key: WEEKLY_REPORT_TO_EMAIL_SETTING_KEY, value: normalized },
    update: { value: normalized },
  });
  return normalizeEmail(row.value);
};

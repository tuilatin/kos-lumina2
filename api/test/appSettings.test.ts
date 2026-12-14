jest.mock('../src/db', () => ({
  __esModule: true,
  default: {},
}));

import {
  getProjectWritebackMode,
  getWeeklyReportToEmail,
  PROJECT_WRITEBACK_MODES,
  setProjectWritebackMode,
  setWeeklyReportToEmail,
} from '../src/services/appSettings';

const createMockDb = (value?: string | null) => {
  const model = {
    findUnique: jest.fn().mockResolvedValue(value === undefined ? null : { value }),
    upsert: jest.fn().mockImplementation(async ({ update }) => ({ value: update.value })),
  };
  return {
    config: model,
    model,
  };
};

describe('project writeback app setting', () => {
  it('defaults project writeback mode to DB-only when unset', async () => {
    const db = createMockDb();

    await expect(getProjectWritebackMode(db as any)).resolves.toBe(PROJECT_WRITEBACK_MODES.DB_ONLY);
    expect(db.model.findUnique).toHaveBeenCalledWith({ where: { key: 'PROJECT_WRITEBACK_MODE' } });
  });

  it('returns DB + Sheets when setting is enabled', async () => {
    const db = createMockDb(PROJECT_WRITEBACK_MODES.DB_AND_SHEETS);

    await expect(getProjectWritebackMode(db as any)).resolves.toBe(PROJECT_WRITEBACK_MODES.DB_AND_SHEETS);
  });

  it('persists project writeback mode changes', async () => {
    const db = createMockDb();

    await expect(setProjectWritebackMode(PROJECT_WRITEBACK_MODES.DB_AND_SHEETS, db as any)).resolves.toBe(PROJECT_WRITEBACK_MODES.DB_AND_SHEETS);
    expect(db.model.upsert).toHaveBeenCalledWith({
      where: { key: 'PROJECT_WRITEBACK_MODE' },
      create: { key: 'PROJECT_WRITEBACK_MODE', value: PROJECT_WRITEBACK_MODES.DB_AND_SHEETS },
      update: { value: PROJECT_WRITEBACK_MODES.DB_AND_SHEETS },
    });
  });
});

describe('weekly report recipient app setting', () => {
  it('falls back to provided default when unset', async () => {
    const db = createMockDb();
    await expect(getWeeklyReportToEmail('pmo.delivery@example.test', db as any)).resolves.toBe('pmo.delivery@example.test');
  });

  it('returns configured weekly report recipient when set', async () => {
    const db = createMockDb('custom.recipient@example.test');
    await expect(getWeeklyReportToEmail('pmo.delivery@example.test', db as any)).resolves.toBe('custom.recipient@example.test');
  });

  it('validates and persists weekly report recipient', async () => {
    const db = createMockDb();
    await expect(setWeeklyReportToEmail('PMO.DELIVERY@EXAMPLE.TEST', db as any)).resolves.toBe('pmo.delivery@example.test');
    expect(db.model.upsert).toHaveBeenCalledWith({
      where: { key: 'WEEKLY_REPORT_TO_EMAIL' },
      create: { key: 'WEEKLY_REPORT_TO_EMAIL', value: 'pmo.delivery@example.test' },
      update: { value: 'pmo.delivery@example.test' },
    });
  });
});

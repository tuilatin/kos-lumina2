import { describe, it, expect } from '@jest/globals';
import {
  mapWeeklyAllocationStatus,
  mapPnlCompletionPct,
  pickProjectDescription,
  normalizeProjectDetailForUi,
} from '../src/routes/projectDetailContract';

describe('projectDetailContract', () => {
  it('maps weekly allocation status with legacy fallback', () => {
    expect(mapWeeklyAllocationStatus({ allocationStatus: 'Green' } as any)).toBe('Green');
    expect(mapWeeklyAllocationStatus({ allocStatus: 'Yellow' } as any)).toBe('Yellow');
    expect(mapWeeklyAllocationStatus({} as any)).toBeNull();
  });

  it('maps pnl completion pct with legacy fallback', () => {
    expect(mapPnlCompletionPct({ pctCompleted: 42 } as any)).toBe(42);
    expect(mapPnlCompletionPct({ completionPct: 15 } as any)).toBe(15);
    expect(mapPnlCompletionPct({} as any)).toBeNull();
  });

  it('picks description from real fields', () => {
    expect(pickProjectDescription({ objective: 'Obj', solution: 'Sol' } as any)).toContain('Obj');
    expect(pickProjectDescription({ opportunity: 'Opp' } as any)).toContain('Opp');
    expect(pickProjectDescription({} as any)).toBeNull();
  });

  it('normalizes contracts + weekly reports + pnl reports', () => {
    const normalized = normalizeProjectDetailForUi({
      contracts: [{ id: 'C1', salesMd: 10 }],
      weeklyReports: [{ weekReport: '2026W21', allocationStatus: 'Green' }, { weekReport: '2026W20', allocStatus: 'Yellow' }],
      pnlReports: [{ weekReport: '2026W21', pctCompleted: 33 }, { weekReport: '2026W20', completionPct: 44 }],
      description: { objective: 'Objective text' },
    } as any);

    expect(normalized.contracts).toHaveLength(1);
    expect(normalized.weeklyReports[0].allocStatus).toBe('Green');
    expect(normalized.weeklyReports[1].allocationStatus).toBe('Yellow');
    expect(normalized.pnlReports[0].completionPct).toBe(33);
    expect(normalized.pnlReports[1].pctCompleted).toBe(44);
    expect(normalized.pnlReports[0].pnlDataQuality.hasMissingFormulaData).toBe(true);
    expect(normalized.pnlReports[1].pnlDataQuality.hasMissingFormulaData).toBe(true);
    expect(normalized.descriptionText).toContain('Objective text');
  });
});

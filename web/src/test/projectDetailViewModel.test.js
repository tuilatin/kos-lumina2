import { describe, it, expect } from 'vitest';
import {
  getWeeklyStatus,
  getPnlProgress,
  getProjectDescriptionText,
  getPnlMetric,
  isPnlMetricMissing,
} from '../utils/projectDetailViewModel';

describe('projectDetailViewModel', () => {
  it('prefers allocationStatus then legacy allocStatus', () => {
    expect(getWeeklyStatus({ allocationStatus: 'Green', allocStatus: 'Red' })).toBe('Green');
    expect(getWeeklyStatus({ allocStatus: 'Yellow' })).toBe('Yellow');
    expect(getWeeklyStatus({})).toBe('N/A');
  });

  it('prefers pctCompleted then legacy completionPct', () => {
    expect(getPnlProgress({ pctCompleted: 60 })).toBe(60);
    expect(getPnlProgress({ completionPct: 45 })).toBe(45);
    expect(getPnlProgress({})).toBe(0);
  });

  it('maps pnl metrics from canonical fields first', () => {
    expect(getPnlMetric({ totalRevenueMd: 12, revenueMd: 9 }, 'revenue')).toBe(12);
    expect(getPnlMetric({ costMd: 7 }, 'cost')).toBe(7);
    expect(getPnlMetric({ grossProfitMd: 3 }, 'profit')).toBe(3);
    expect(isPnlMetricMissing({ totalRevenueMd: null }, 'revenue')).toBe(true);
    expect(isPnlMetricMissing({ totalRevenueMd: 0 }, 'revenue')).toBe(false);
  });

  it('joins description from objective/solution/opportunity', () => {
    expect(getProjectDescriptionText({ objective: 'Obj', solution: 'Sol' })).toContain('Obj');
    expect(getProjectDescriptionText({ opportunity: 'Opp' })).toContain('Opp');
    expect(getProjectDescriptionText(null)).toBe('');
  });
});

import { describe, it, expect } from '@jest/globals';
import {
  mapWeeklyAllocationStatus,
  mapPnlCompletionPct,
  pickProjectDescription,
  normalizeProjectDetailForUi,
} from '../src/routes/projectDetailContract';

describe('mapWeeklyAllocationStatus', () => {
  it('returns allocationStatus when present', () => {
    expect(mapWeeklyAllocationStatus({ allocationStatus: 'Green' } as any)).toBe('Green');
  });

  it('falls back to allocStatus when allocationStatus is missing', () => {
    expect(mapWeeklyAllocationStatus({ allocStatus: 'Yellow' } as any)).toBe('Yellow');
  });

  it('prefers allocationStatus over allocStatus when both present', () => {
    expect(mapWeeklyAllocationStatus({ allocationStatus: 'Red', allocStatus: 'Green' } as any)).toBe('Red');
  });

  it('returns null when neither field exists', () => {
    expect(mapWeeklyAllocationStatus({} as any)).toBeNull();
  });

  it('returns null when report is null/undefined', () => {
    expect(mapWeeklyAllocationStatus(null as any)).toBeNull();
    expect(mapWeeklyAllocationStatus(undefined as any)).toBeNull();
  });

  it('returns the value as-is for any truthy/falsy value (pass-through)', () => {
    expect(mapWeeklyAllocationStatus({ allocationStatus: 0 } as any)).toBe(0);
    expect(mapWeeklyAllocationStatus({ allocationStatus: '' } as any)).toBe('');
  });
});

describe('mapPnlCompletionPct', () => {
  it('returns pctCompleted as number when present', () => {
    expect(mapPnlCompletionPct({ pctCompleted: 42 } as any)).toBe(42);
  });

  it('falls back to completionPct as number', () => {
    expect(mapPnlCompletionPct({ completionPct: 15 } as any)).toBe(15);
  });

  it('prefers pctCompleted over completionPct when both present', () => {
    expect(mapPnlCompletionPct({ pctCompleted: 90, completionPct: 50 } as any)).toBe(90);
  });

  it('converts string numbers to numbers', () => {
    expect(mapPnlCompletionPct({ pctCompleted: '33' } as any)).toBe(33);
    expect(mapPnlCompletionPct({ completionPct: '75.5' } as any)).toBeCloseTo(75.5);
  });

  it('returns 0 for zero value (not null)', () => {
    expect(mapPnlCompletionPct({ pctCompleted: 0 } as any)).toBe(0);
  });

  it('returns null for NaN', () => {
    expect(mapPnlCompletionPct({ pctCompleted: NaN } as any)).toBeNull();
  });

  it('returns null for Infinity', () => {
    expect(mapPnlCompletionPct({ pctCompleted: Infinity } as any)).toBeNull();
  });

  it('returns null when report is null/undefined', () => {
    expect(mapPnlCompletionPct(null as any)).toBeNull();
    expect(mapPnlCompletionPct(undefined as any)).toBeNull();
  });

  it('returns null when neither field exists', () => {
    expect(mapPnlCompletionPct({} as any)).toBeNull();
  });
});

describe('pickProjectDescription', () => {
  it('joins objective, solution, opportunity with double newline', () => {
    const result = pickProjectDescription({
      objective: 'Goal',
      solution: 'Solution text',
      opportunity: 'Opportunity text',
    } as any);
    expect(result).toBe('Goal\n\nSolution text\n\nOpportunity text');
  });

  it('filters out empty strings', () => {
    const result = pickProjectDescription({
      objective: 'Goal',
      solution: '',
      opportunity: '  ',
    } as any);
    expect(result).toBe('Goal');
  });

  it('returns null when all fields are empty/whitespace', () => {
    const result = pickProjectDescription({
      objective: '',
      solution: '   ',
      opportunity: null,
    } as any);
    expect(result).toBeNull();
  });

  it('returns null when description is null', () => {
    expect(pickProjectDescription(null)).toBeNull();
  });

  it('returns null when description is undefined', () => {
    expect(pickProjectDescription(undefined)).toBeNull();
  });
});

describe('normalizeProjectDetailForUi', () => {
  it('returns project with empty defaults when no children', () => {
    const result = normalizeProjectDetailForUi({ id: 'PRJ_001', name: 'Test' } as any);
    expect(result.id).toBe('PRJ_001');
    expect(result.contracts).toEqual([]);
    expect(result.weeklyReports).toEqual([]);
    expect(result.pnlReports).toEqual([]);
    expect(result.descriptionText).toBeNull();
  });

  it('sets descriptionText to null when description field is missing', () => {
    const result = normalizeProjectDetailForUi({} as any);
    expect(result.descriptionText).toBeNull();
  });

  it('normalizes both allocationStatus and allocStatus on weekly reports', () => {
    const result = normalizeProjectDetailForUi({
      weeklyReports: [
        { weekReport: 'W21', allocationStatus: 'Green' },
        { weekReport: 'W20', allocStatus: 'Yellow' },
      ],
    } as any);

    expect(result.weeklyReports[0].allocationStatus).toBe('Green');
    expect(result.weeklyReports[0].allocStatus).toBe('Green');
    expect(result.weeklyReports[1].allocationStatus).toBe('Yellow');
    expect(result.weeklyReports[1].allocStatus).toBe('Yellow');
  });

  it('reports hasMissingFormulaData=true when formula fields are missing', () => {
    const result = normalizeProjectDetailForUi({
      pnlReports: [{ weekReport: 'W21' }],
    } as any);

    expect(result.pnlReports[0].pnlDataQuality.hasMissingFormulaData).toBe(true);
    expect(result.pnlReports[0].pnlDataQuality.missingFormulaFields.sort()).toEqual(
      ['grossProfitMd', 'pctCompleted', 'profitMarginPct', 'spentCostMd', 'totalPlanCostMd', 'totalRevenueMd']
    );
  });

  it('reports hasMissingFormulaData=false when all formula fields present', () => {
    const result = normalizeProjectDetailForUi({
      pnlReports: [{
        weekReport: 'W21',
        totalRevenueMd: 100,
        totalPlanCostMd: 80,
        spentCostMd: 60,
        grossProfitMd: 40,
        profitMarginPct: 40,
        pctCompleted: 100,
      }],
    } as any);

    expect(result.pnlReports[0].pnlDataQuality.hasMissingFormulaData).toBe(false);
    expect(result.pnlReports[0].pnlDataQuality.missingFormulaFields).toEqual([]);
  });

  it('handles multiple pnl reports with varying data quality', () => {
    const result = normalizeProjectDetailForUi({
      pnlReports: [
        { weekReport: 'W21', totalRevenueMd: 100, totalPlanCostMd: 80 },
        { weekReport: 'W20', totalRevenueMd: 90, totalPlanCostMd: 70, spentCostMd: 50, grossProfitMd: 40, profitMarginPct: 44, pctCompleted: 100 },
      ],
    } as any);

    expect(result.pnlReports[0].pnlDataQuality.hasMissingFormulaData).toBe(true);
    expect(result.pnlReports[1].pnlDataQuality.hasMissingFormulaData).toBe(false);
  });
});

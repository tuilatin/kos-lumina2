import { resolveWeeklyReportRecipients } from '../src/services/weeklyReportRecipients';

describe('resolveWeeklyReportRecipients', () => {
  it('returns all PM/DM/AM emails in CC when available', () => {
    const result = resolveWeeklyReportRecipients([
      { role: 'Project Manager', email: 'pm@example.test' },
      { role: 'Delivery Manager', email: 'dm@example.test' },
      { role: 'Account Manager', email: 'am@example.test' },
    ]);

    expect(result.cc).toEqual(['pm@example.test', 'dm@example.test', 'am@example.test']);
    expect(result.missingCcRoles).toEqual([]);
    expect(result.dedupedCount).toBe(0);
  });

  it('skips empty values and reports missing roles', () => {
    const result = resolveWeeklyReportRecipients([
      { role: 'Project Manager', email: 'pm@example.test' },
      { role: 'Delivery Manager', email: '' },
      { role: 'Account Manager', email: null },
    ]);

    expect(result.cc).toEqual(['pm@example.test']);
    expect(result.missingCcRoles).toEqual(['Delivery Manager', 'Account Manager']);
    expect(result.dedupedCount).toBe(0);
  });

  it('normalizes and deduplicates emails across roles', () => {
    const result = resolveWeeklyReportRecipients([
      { role: 'Project Manager', email: 'PM@EXAMPLE.TEST ' },
      { role: 'Delivery Manager', email: 'pm@example.test' },
      { role: 'Account Manager', email: 'am@example.test' },
    ]);

    expect(result.cc).toEqual(['pm@example.test', 'am@example.test']);
    expect(result.missingCcRoles).toEqual([]);
    expect(result.dedupedCount).toBe(1);
  });
});

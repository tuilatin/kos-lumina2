import { weeklyReportId, isoWeekLabel } from '../src/services/weeklyReportKeys';
test('keeps project/week keys stable and distinct within the database ID limit', () => {
  const first = weeklyReportId('DEMO-PROJECT-A', '2026W43');
  expect(first.length).toBeLessThanOrEqual(20);
  expect(first).toBe(weeklyReportId('DEMO-PROJECT-A', '2026W43'));
  expect(first).not.toBe(weeklyReportId('DEMO-PROJECT-A', '2026W44'));
  expect(first).not.toBe(weeklyReportId('DEMO-PROJECT-B', '2026W43'));
});
test('labels ISO weeks consistently at year boundaries', () => {
  expect(isoWeekLabel(new Date('2026-10-27T12:00:00Z'))).toBe('2026W44');
  expect(isoWeekLabel(new Date('2021-01-01T12:00:00Z'))).toBe('2020W53');
  expect(isoWeekLabel(new Date('2024-12-30T12:00:00Z'))).toBe('2025W01');
});

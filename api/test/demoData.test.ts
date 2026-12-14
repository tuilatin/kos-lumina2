import { buildDemoData } from '../src/demo/demoData';
test('provides related synthetic records and stable IDs across days', () => {
  const data = buildDemoData(new Date('2026-10-27T12:00:00Z'));
  const later = buildDemoData(new Date('2026-11-10T12:00:00Z'));
  expect(data.employees.length).toBeGreaterThanOrEqual(4);
  expect(data.projects.length).toBeGreaterThanOrEqual(2);
  expect(data.allocations.length).toBeGreaterThan(0);
  expect(data.milestones.length).toBeGreaterThan(0);
  expect(data.raidItems.length).toBeGreaterThan(0);
  expect(data.projects.map(p => (p as { id: string }).id)).toEqual(later.projects.map(p => (p as { id: string }).id));
  for (const employee of data.employees) expect((employee as { email: string }).email).toMatch(/@example\.test$/);
  const projectIds = new Set(data.projects.map(p => (p as { id: string }).id));
  for (const record of [...data.allocations, ...data.milestones, ...data.raidItems]) expect(projectIds.has((record as { projectId: string }).projectId)).toBe(true);
});

test('demo employees are eligible for dashboard headcount and availability', () => {
  const data = buildDemoData(new Date('2026-10-27T12:00:00Z'));
  for (const employee of data.employees) expect(employee).toHaveProperty('typeName', 'Full-time');
});

import { createClaimSchema, reviewClaimSchema } from '../src/schemas/allocations';

const minimal = { employeeId: 'RESOURCE', assignedReviewerId: 'REVIEWER' };
it('preserves canonical workload percentages and dates without stripping fields', () => {
  const input = { ...minimal, projectId: null, planStart: '2026-10-20', planEnd: '2026-10-21',
    claimStart: '2026-10-21', claimEnd: '2026-10-22', planWorkload: 1, claimWorkload: 0.5, note: 'Original note' };
  expect(createClaimSchema.parse(input)).toMatchObject(input);
});
it.each([0, 0.5, 1, 50, 100])('accepts %s percent unchanged', claimWorkload => {
  expect(createClaimSchema.parse({ ...minimal, claimWorkload })).toMatchObject({ claimWorkload });
});
it.each([-1, 100.01, 0.555, Infinity, NaN])('rejects invalid percent %s', claimWorkload => {
  expect(createClaimSchema.safeParse({ ...minimal, claimWorkload }).success).toBe(false);
});
it('requires an assigned reviewer even for legacy aliases', () => {
  expect(createClaimSchema.safeParse({ employeeId: 'RESOURCE', requestMd: 50 }).success).toBe(false);
});
it('normalizes compatible legacy aliases and accepts equivalent timestamps', () => {
  expect(createClaimSchema.parse({ ...minimal, startDate: '2026-10-20', claimStart: '2026-10-20T00:00:00Z', requestMd: 0.5 }))
    .toMatchObject({ claimStart: '2026-10-20T00:00:00Z', claimWorkload: 0.5 });
});
it.each([
  { startDate: '2026-10-20', claimStart: '2026-10-21' },
  { claimStart: null, startDate: '2026-10-20' },
  { requestMd: 50, claimWorkload: 1 },
  { claimStart: '2026-10-21', claimEnd: '2026-10-20' },
  { planStart: '2026-10-21', planEnd: '2026-10-20' },
])('rejects alias conflicts or reversed dates: %p', fields => {
  expect(createClaimSchema.safeParse({ ...minimal, ...fields }).success).toBe(false);
});
it.each(['source', 'requestedById', 'reviewedById', 'reviewedAt'])('rejects forged %s', key => {
  expect(createClaimSchema.safeParse({ ...minimal, [key]: 'forged' }).success).toBe(false);
});
it.each(['approved', 'APPROVED', ' Approved '])('normalizes decision %s', status => {
  expect(reviewClaimSchema.parse({ status }).status).toBe('Approved');
});
it.each(['Pending', 'PENDING', 'Draft', 'Approve'])('rejects unsupported decision %s', status => {
  expect(reviewClaimSchema.safeParse({ status }).success).toBe(false);
});

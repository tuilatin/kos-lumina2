import { claimListWhere, canReceiveClaimResult } from '../src/services/claimAccess';
const pm = { id: 'PM1', role: 'Project Manager', endDate: null };
const claim = { source: 'LUMINA', requestedById: 'PM1', projectId: 'P1' };
it('scopes PM project claims and own app-owned bench claims', () => {
  expect(claimListWhere({ sub: 'PM1', role: 'Project Manager' }, ['P1'])).toEqual({ OR: [
    { projectId: { in: ['P1'] } }, { source: 'LUMINA', projectId: null, requestedById: 'PM1' },
  ] });
});
it.each(['Employee', 'Member'])('denies %s from claim lists', role => {
  expect(() => claimListWhere({ sub: 'E1', role }, [])).toThrow('Access denied');
});
it.each(['Admin', 'PMO'])('permits %s list', role => expect(claimListWhere({ sub: 'A1', role }, [])).toEqual({}));
it('limits requester notifications by current project ownership and source', () => {
  expect(canReceiveClaimResult(pm, claim, { pmId: 'PM1' })).toBe(true);
  expect(canReceiveClaimResult(pm, claim, { pmId: 'OTHER' })).toBe(false);
  expect(canReceiveClaimResult(pm, claim, null)).toBe(false);
  expect(canReceiveClaimResult(pm, { ...claim, source: 'SHEETS' }, { pmId: 'PM1' })).toBe(false);
  expect(canReceiveClaimResult({ ...pm, role: 'Employee' }, claim, { pmId: 'PM1' })).toBe(false);
});
it('allows only own app bench result and denies deleted/inactive identities', () => {
  const bench = { ...claim, projectId: null };
  expect(canReceiveClaimResult(pm, bench, null)).toBe(true);
  expect(canReceiveClaimResult({ ...pm, id: 'OTHER' }, bench, null)).toBe(false);
  expect(canReceiveClaimResult(null, bench, null)).toBe(false);
  expect(canReceiveClaimResult({ ...pm, endDate: new Date('2020-01-01') }, bench, null)).toBe(false);
});

import { describe, it, expect } from 'vitest';
import { claimPercent, formatClaimPercent, normalizeClaimStatus, canCreateClaim, canReviewClaim } from './claimViewModel';
describe('claim percentages and roles', () => {
  it.each([0, 0.5, 1, 50, 100])('preserves app-owned %s percent', value => {
    expect(claimPercent(value, 'LUMINA')).toBe(value);
    expect(formatClaimPercent(String(value), 'LUMINA')).toBe(`${value}%`);
  });
  it('retains legacy fraction behavior and handles missing values', () => {
    expect(formatClaimPercent(0.5, 'SHEETS')).toBe('50%'); expect(formatClaimPercent(1, undefined)).toBe('100%');
    expect(formatClaimPercent(null, 'LUMINA')).toBe('-'); expect(claimPercent('invalid', 'LUMINA')).toBeNull();
  });
  it('normalizes legacy status without reopening workflow', () => {
    expect(normalizeClaimStatus(' Pending ')).toBe('pending'); expect(normalizeClaimStatus('Approve')).toBe('approved');
  });
  it('keeps PM create and PMO review role parity', () => {
    expect(canCreateClaim('Project Manager', true)).toBe(true); expect(canCreateClaim('PMO', true)).toBe(false);
    expect(canReviewClaim('PM', true)).toBe(false); expect(canReviewClaim('PMO', true)).toBe(true);
  });
});

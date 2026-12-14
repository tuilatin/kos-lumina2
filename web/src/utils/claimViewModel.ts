import { normalizeWorkloadPercent, formatWorkloadPercent } from './allocationLogic';
type Workload = string | number | null | undefined;
type Source = 'LUMINA' | 'SHEETS' | undefined;
export function claimPercent(value: Workload, source: Source): number | null {
  if (value == null || value === '') return null;
  const raw = Number(value);
  if (!Number.isFinite(raw)) return null;
  return source === 'LUMINA' ? raw : normalizeWorkloadPercent(value);
}
export function formatClaimPercent(value: Workload, source: Source): string {
  if (source !== 'LUMINA') return formatWorkloadPercent(value);
  const percent = claimPercent(value, source);
  return percent == null ? '-' : `${Number(percent.toFixed(2))}%`;
}
export function normalizeClaimStatus(status: string | null | undefined): string {
  const value = String(status ?? '').trim().toLowerCase();
  return value === 'approve' ? 'approved' : value === 'reject' ? 'rejected' : value;
}
export function canCreateClaim(role: string | null | undefined, canRead: boolean): boolean {
  return canRead && ['Admin', 'PM', 'Project Manager'].includes(role ?? '');
}
export function canReviewClaim(role: string | null | undefined, canWrite: boolean): boolean {
  return canWrite && ['Admin', 'PMO'].includes(role ?? '');
}

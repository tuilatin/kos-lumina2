import type { Prisma } from '@prisma/client';
import { ForbiddenError } from '../errors';
import { normalizeRole } from './roles';

export type ClaimActor = { sub: string; role: string };
export type ClaimRecipient = { id: string; role: string | null; endDate?: Date | null };
export type ClaimAccessSnapshot = { source: string; projectId: string | null; requestedById: string | null };
export const activeClaimRecipient = (employee: ClaimRecipient | null): employee is ClaimRecipient => Boolean(employee && (!employee.endDate || employee.endDate > new Date()));
export const isClaimReviewer = (employee: ClaimRecipient) => ['Admin', 'PMO'].includes(normalizeRole(employee.role));

export function claimListWhere(actor: ClaimActor, projectIds: string[]): Prisma.AllocClaimWhereInput {
  const role = normalizeRole(actor.role);
  if (['Admin', 'PMO'].includes(role)) return {};
  if (role !== 'PM') throw new ForbiddenError('Access denied for claim list');
  return { OR: [{ projectId: { in: projectIds } }, { source: 'LUMINA', projectId: null, requestedById: actor.sub }] };
}

export function canReceiveClaimResult(employee: ClaimRecipient | null, claim: ClaimAccessSnapshot, project: { pmId: string | null } | null): boolean {
  if (claim.source !== 'LUMINA' || !activeClaimRecipient(employee) || employee.id !== claim.requestedById) return false;
  if (claim.projectId && !project) return false;
  if (isClaimReviewer(employee)) return true;
  return normalizeRole(employee.role) === 'PM' && (claim.projectId ? project?.pmId === employee.id : true);
}

export function normalizeClaimStatus(status: string | null): string {
  const value = String(status ?? '').trim().toLowerCase();
  return value === 'approve' ? 'approved' : value === 'reject' ? 'rejected' : value;
}

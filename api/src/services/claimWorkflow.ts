import { randomUUID } from 'crypto';
import type { Prisma } from '@prisma/client';
import prisma from '../db';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../errors';
import type { CreateClaimInput } from '../schemas/allocations';
import { normalizeRole } from './roles';
import { activeClaimRecipient, isClaimReviewer, normalizeClaimStatus, type ClaimActor } from './claimAccess';
import { enqueueClaimNotification } from './claimNotifications';

type Database = { $transaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> };
type Decision = { claimId: string; status: 'Approved' | 'Rejected'; approvalNote?: string | null };
const date = (value: string | null | undefined) => value ? new Date(value) : null;
function assertRole(actor: ClaimActor, roles: string[]) {
  if (!roles.includes(normalizeRole(actor.role))) throw new ForbiddenError('Access denied for claim operation');
}
export function createClaimWorkflow(db: Database = prisma) {
  return {
    async createClaim(actor: ClaimActor, input: CreateClaimInput) {
      assertRole(actor, ['Admin', 'PM']);
      return db.$transaction(async tx => {
        if (input.projectId) {
          const project = await tx.project.findUnique({ where: { id: input.projectId } });
          if (!project) throw new NotFoundError('Project not found');
          if (normalizeRole(actor.role) === 'PM' && project.pmId !== actor.sub) throw new ForbiddenError('Cannot claim resources for projects you do not manage');
        }
        if (!await tx.employee.findUnique({ where: { id: input.employeeId } })) throw new NotFoundError('Employee not found');
        const reviewer = await tx.employee.findUnique({ where: { id: input.assignedReviewerId } });
        if (!reviewer) throw new NotFoundError('Reviewer not found');
        if (!activeClaimRecipient(reviewer) || !isClaimReviewer(reviewer)) throw new ValidationError('Reviewer must be an active Admin or PMO');
        const claim = await tx.allocClaim.create({ data: {
          id: `CLM-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`,
          employeeId: input.employeeId, projectId: input.projectId || null,
          source: 'LUMINA', requestedById: actor.sub, assignedReviewerId: input.assignedReviewerId,
          planStart: date(input.planStart), planEnd: date(input.planEnd), planWorkload: input.planWorkload ?? 0,
          claimStart: date(input.claimStart), claimEnd: date(input.claimEnd), claimWorkload: input.claimWorkload ?? 0,
          role: input.role ?? null, note: input.note ?? null, status: 'Pending',
        }, include: { employee: { select: { fullName: true } } } });
        await enqueueClaimNotification(tx, claim.id, 'submitted');
        return claim;
      });
    },
    async reviewClaim(actor: ClaimActor, input: Decision) {
      assertRole(actor, ['Admin', 'PMO']);
      if (!['Approved', 'Rejected'].includes(input.status)) throw new ValidationError('Unsupported claim decision');
      return db.$transaction(async tx => {
        const existing = await tx.allocClaim.findUnique({ where: { id: input.claimId } });
        if (!existing) throw new NotFoundError('Claim not found');
        const target = input.status.toLowerCase();
        if (normalizeClaimStatus(existing.status) === target) return existing;
        if (normalizeClaimStatus(existing.status) !== 'pending') throw new ConflictError('Claim has already been reviewed or is not pending');
        const changed = await tx.allocClaim.updateMany({ where: { id: existing.id, status: existing.status }, data: {
          status: input.status, reviewedById: actor.sub, reviewedAt: new Date(),
          ...(input.approvalNote !== undefined ? { approvalNote: input.approvalNote } : {}),
        } });
        if (!changed.count) {
          const current = await tx.allocClaim.findUnique({ where: { id: existing.id } });
          if (!current) throw new NotFoundError('Claim not found');
          if (normalizeClaimStatus(current.status) === target) return current;
          throw new ConflictError('Claim has already been reviewed');
        }
        await enqueueClaimNotification(tx, existing.id, input.status === 'Approved' ? 'approved' : 'rejected');
        return tx.allocClaim.findUniqueOrThrow({ where: { id: existing.id } });
      });
    },
  };
}
export const { createClaim, reviewClaim } = createClaimWorkflow();

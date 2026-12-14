import type { Prisma } from '@prisma/client';
import { ValidationError, NotFoundError } from '../errors';
import { logger } from '../logger';
import { enqueueNotification, type NotificationInput } from './notificationService';
import { activeClaimRecipient, isClaimReviewer, canReceiveClaimResult, normalizeClaimStatus } from './claimAccess';

export type ClaimEvent = 'submitted' | 'approved' | 'rejected';
type ReadClient = Pick<Prisma.TransactionClient, 'allocClaim' | 'employee' | 'project'>;
export function claimEventInput(claimId: string, recipientId: string, event: ClaimEvent): NotificationInput {
  const messages = {
    submitted: ['CLAIM_SUBMITTED', 'Claim review requested', 'is waiting for review.'],
    approved: ['CLAIM_APPROVED', 'Claim approved', 'was approved.'],
    rejected: ['CLAIM_REJECTED', 'Claim rejected', 'was rejected.'],
  } as const;
  const [type, title, suffix] = messages[event];
  return { recipientIds: [recipientId], eventKey: `claim:${claimId}:${event}:v1`, type, title,
    body: `Claim ${claimId} ${suffix}`, url: `/claims?claimId=${encodeURIComponent(claimId)}` };
}

export async function claimDeliverySkipReason(db: ReadClient, notification: { type: string; eventKey: string; recipientId: string }): Promise<string | null> {
  const match = /^claim:([^:]+):(submitted|approved|rejected):v1$/.exec(notification.eventKey);
  if (!match || notification.type !== `CLAIM_${match[2]!.toUpperCase()}`) return 'CLAIM_EVENT_INVALID';
  const event = match[2] as ClaimEvent;
  const claim = await db.allocClaim.findUnique({ where: { id: match[1]! } });
  if (!claim || claim.source !== 'LUMINA') return 'CLAIM_UNAVAILABLE';
  const expectedId = event === 'submitted' ? claim.assignedReviewerId : claim.requestedById;
  if (expectedId !== notification.recipientId) return 'CLAIM_RECIPIENT_UNAVAILABLE';
  const employee = await db.employee.findUnique({ where: { id: notification.recipientId } });
  const project = claim.projectId ? await db.project.findUnique({ where: { id: claim.projectId }, select: { pmId: true } }) : null;
  if (claim.projectId && !project) return 'CLAIM_UNAVAILABLE';
  if (event === 'submitted' ? !activeClaimRecipient(employee) || !isClaimReviewer(employee) : !canReceiveClaimResult(employee, claim, project)) return 'CLAIM_RECIPIENT_UNAVAILABLE';
  const status = normalizeClaimStatus(claim.status);
  if (status !== (event === 'submitted' ? 'pending' : event)) return 'CLAIM_EVENT_OBSOLETE';
  return null;
}

export async function enqueueClaimNotification(tx: Prisma.TransactionClient, claimId: string, event: ClaimEvent) {
  const claim = await tx.allocClaim.findUnique({ where: { id: claimId } });
  if (!claim) throw new NotFoundError('Claim not found');
  const recipientId = event === 'submitted' ? claim.assignedReviewerId : claim.requestedById;
  const reason = recipientId ? await claimDeliverySkipReason(tx, { type: `CLAIM_${event.toUpperCase()}`, eventKey: `claim:${claimId}:${event}:v1`, recipientId }) : 'CLAIM_RECIPIENT_UNAVAILABLE';
  if (reason) {
    if (event === 'submitted') throw new ValidationError('Claim reviewer is no longer available');
    logger.warn({ claimId, reason }, 'Claim notification skipped');
    return;
  }
  await enqueueNotification(tx, claimEventInput(claimId, recipientId!, event));
}

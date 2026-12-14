import type { Prisma } from '@prisma/client';
import { ConflictError, ValidationError } from '../errors';

const protectedFields = new Set(['source', 'requestedById', 'assignedReviewerId', 'reviewedById', 'reviewedAt']);
export function validateClaimSheetMapping(model: string, mapping: Record<string, string>) {
  if (model === 'allocClaim' && Object.values(mapping).some(field => protectedFields.has(field))) {
    throw new ValidationError('Claim workflow metadata cannot be managed by Sheets');
  }
}

/** SQL predicates protect ownership even when an app claim is created during sync. */
export async function writeSheetClaim(tx: Pick<Prisma.TransactionClient, 'allocClaim'>, id: string,
  create: Prisma.AllocClaimUncheckedCreateInput, update: Prisma.AllocClaimUncheckedUpdateManyInput) {
  const written = await tx.allocClaim.updateMany({ where: { id, source: 'SHEETS' }, data: update });
  if (written.count) return 'written' as const;
  const current = await tx.allocClaim.findUnique({ where: { id }, select: { source: true } });
  if (current?.source === 'LUMINA') return 'protected' as const;
  if (current) throw new ConflictError('Claim changed during Sheets import');
  // A unique race must abort the transaction. Never recover by ID-only upsert.
  await tx.allocClaim.create({ data: { ...create, source: 'SHEETS' } });
  return 'written' as const;
}

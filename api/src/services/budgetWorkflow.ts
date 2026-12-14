import { randomUUID } from 'crypto';
import type { Prisma } from '@prisma/client';
import prisma from '../db';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../errors';
import type { SubmitBudgetInput } from '../schemas/finance';
import { budgetInclude, enqueueBudgetNotification, isPendingBudget, requireBudgetApprover } from './budgetNotifications';
import { normalizeRole } from './roles';

type BudgetActor = { sub: string; role: string };
type DecisionInput = { budgetId: string; decision: 'approved' | 'rejected'; note?: string | null | undefined };
type Database = { $transaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> };

function assertRole(actor: BudgetActor, roles: string[]) {
  if (!roles.includes(normalizeRole(actor.role))) throw new ForbiddenError('Access denied for budget operation');
}

/** A client seam allows disposable-DB fault injection without production flags. */
export function createBudgetWorkflow(db: Database = prisma) {
  return {
    async submitBudget(actor: BudgetActor, input: SubmitBudgetInput) {
      assertRole(actor, ['Admin', 'PMO', 'PM']);
      return db.$transaction(async tx => {
        const project = await tx.project.findUnique({ where: { id: input.projectId } });
        if (normalizeRole(actor.role) === 'PM' && project?.pmId !== actor.sub) throw new ForbiddenError('PMs can only modify their own projects');
        if (!project) throw new NotFoundError('Project not found');
        await requireBudgetApprover(tx, input.requestToId);
        const allocMd = input.allocMd == null || input.allocMd === '' ? null : Number(input.allocMd);
        if (allocMd !== null && !Number.isFinite(allocMd)) throw new ValidationError('Allocation MD must be a finite number');
        const budget = await tx.budget.create({
          data: {
            id: `B-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
            projectId: input.projectId, allocMd, note: input.note ?? null,
            requestById: actor.sub, requestToId: input.requestToId,
            status: 'SUBMITTED', requestDate: new Date(), createdDate: new Date(), isActive: true,
          },
          include: { project: true, requestBy: true },
        });
        await enqueueBudgetNotification(tx, budget.id, 'submitted');
        return budget;
      });
    },
    async decideBudget(actor: BudgetActor, input: DecisionInput) {
      assertRole(actor, ['Admin', 'PMO']);
      return db.$transaction(async tx => {
        const existing = await tx.budget.findUnique({ where: { id: input.budgetId }, include: budgetInclude });
        if (!existing) throw new NotFoundError('Budget not found');
        const target = input.decision.toUpperCase();
        if (String(existing.status ?? '').trim().toUpperCase() === target) return existing;
        if (!isPendingBudget(existing.status)) throw new ConflictError('Budget has already been reviewed or is not pending');
        const changed = await tx.budget.updateMany({
          where: { id: existing.id, status: existing.status },
          data: { status: target, approvedById: actor.sub, approvedDate: new Date(),
            ...(input.note !== undefined ? { note: input.note } : {}),
          },
        });
        if (!changed.count) {
          const current = await tx.budget.findUnique({ where: { id: existing.id }, include: budgetInclude });
          if (!current) throw new NotFoundError('Budget not found');
          if (String(current.status ?? '').trim().toUpperCase() === target) return current;
          throw new ConflictError('Budget has already been reviewed');
        }
        await enqueueBudgetNotification(tx, existing.id, input.decision);
        return tx.budget.findUniqueOrThrow({ where: { id: existing.id }, include: budgetInclude });
      });
    },
  };
}

export const { submitBudget, decideBudget } = createBudgetWorkflow();

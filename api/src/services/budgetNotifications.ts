import type { Prisma } from '@prisma/client';
import { config } from '../config';
import { NotFoundError, ValidationError } from '../errors';
import { logger } from '../logger';
import { enqueueNotification, type NotificationInput } from './notificationService';
import { normalizeRole } from './roles';

export type BudgetEvent = 'submitted' | 'approved' | 'rejected';
export const budgetInclude = { project: true, requestBy: true, approvedBy: true } as const;
type BudgetSnapshot = Prisma.BudgetGetPayload<{ include: typeof budgetInclude }>;
type ReadClient = Pick<Prisma.TransactionClient, 'budget' | 'employee'>;
type Recipient = { id: string; role: string | null; endDate: Date | null };
const messages = {
  submitted: ['BUDGET_SUBMITTED', 'Budget approval requested', 'is waiting for review.', 'Template_BudgetSubmitted'],
  approved: ['BUDGET_APPROVED', 'Budget approved', 'was approved.', 'Template_BudgetApproved'],
  rejected: ['BUDGET_REJECTED', 'Budget rejected', 'was rejected.', 'Template_BudgetRejected'],
} as const;

export const isPendingBudget = (status: string | null) => ['SUBMITTED', 'PENDING'].includes(String(status ?? '').trim().toUpperCase());
const active = (employee: Recipient | null): employee is Recipient => Boolean(employee && (!employee.endDate || employee.endDate > new Date()));
const approverRole = (employee: Recipient) => ['Admin', 'PMO'].includes(normalizeRole(employee.role));
const canRead = (employee: Recipient, budget: BudgetSnapshot) => Boolean(budget.project &&
  (approverRole(employee) || (normalizeRole(employee.role) === 'PM' && budget.project.pmId === employee.id)));

export function buildBudgetNotification(input: {
  budgetId: string; recipientId: string; event: BudgetEvent; email: NonNullable<NotificationInput['email']>;
}): NotificationInput {
  const [type, title, suffix] = messages[input.event];
  return {
    recipientIds: [input.recipientId], eventKey: `budget:${input.budgetId}:${input.event}:v1`,
    type, title, body: `Budget ${input.budgetId} ${suffix}`,
    url: `/budgets?budgetId=${encodeURIComponent(input.budgetId)}`, email: input.email,
  };
}

export async function requireBudgetApprover(db: ReadClient, id: string) {
  const employee = await db.employee.findUnique({ where: { id } });
  if (!employee) throw new NotFoundError('Approver employee not found');
  if (!active(employee) || !approverRole(employee)) throw new ValidationError('Approver must be an active Admin or PMO');
  return employee;
}

/** Receives the business transaction: no nested transaction or outbound send. */
export async function enqueueBudgetNotification(tx: Prisma.TransactionClient, budgetId: string, event: BudgetEvent) {
  const budget = await tx.budget.findUnique({ where: { id: budgetId }, include: budgetInclude });
  if (!budget) throw new NotFoundError('Budget not found');
  const recipientId = event === 'submitted' ? budget.requestToId : budget.requestById;
  const recipient = recipientId ? await tx.employee.findUnique({ where: { id: recipientId } }) : null;
  if (!active(recipient) || !canRead(recipient, budget) || (event === 'submitted' && !approverRole(recipient))) {
    if (event === 'submitted') throw new ValidationError('Budget approver is no longer available');
    logger.warn({ budgetId, reason: 'BUDGET_RECIPIENT_UNAVAILABLE' }, 'Budget notification skipped');
    return;
  }
  const allocations = budget.projectId ? await tx.allocation.findMany({ where: { projectId: budget.projectId }, include: { employee: true } }) : [];
  const relativeUrl = `/budgets?budgetId=${encodeURIComponent(budget.id)}`;
  const templateData = JSON.parse(JSON.stringify({
    budget: event === 'submitted' ? { ...budget, requestTo: recipient } : budget,
    allocations, appUrl: config.appUrl, budgetUrl: new URL(relativeUrl, config.appUrl).toString(),
  }));
  const subject = event === 'submitted'
    ? `[Lumina] Budget Approval Request - ${budget.project?.name || budget.projectId}`
    : `[Lumina] Budget ${event.toUpperCase()} - ${budget.project?.name || 'Project'}`;
  await enqueueNotification(tx, buildBudgetNotification({ budgetId, recipientId: recipient.id, event,
    // Project names alone may use all 255 characters. Bound the full subject,
    // without leaving half a UTF-16 surrogate at the truncation boundary.
    email: { subject: subject.slice(0, 255).replace(/[\uD800-\uDBFF]$/, ''), templateName: messages[event][3], templateData },
  }));
}

/** Recheck current ownership/state before sending a stored snapshot externally. */
export async function budgetDeliverySkipReason(db: ReadClient, notification: { type: string; eventKey: string; recipientId: string }): Promise<string | null> {
  const match = /^budget:([^:]+):(submitted|approved|rejected):v1$/.exec(notification.eventKey);
  if (!match || notification.type !== `BUDGET_${match[2]!.toUpperCase()}`) return 'BUDGET_EVENT_INVALID';
  const event = match[2] as BudgetEvent;
  const budget = await db.budget.findUnique({ where: { id: match[1]! }, include: budgetInclude });
  if (!budget?.project) return 'BUDGET_UNAVAILABLE';
  const expectedId = event === 'submitted' ? budget.requestToId : budget.requestById;
  if (expectedId !== notification.recipientId) return 'BUDGET_RECIPIENT_UNAVAILABLE';
  const recipient = await db.employee.findUnique({ where: { id: notification.recipientId } });
  if (!active(recipient) || !canRead(recipient, budget) || (event === 'submitted' && !approverRole(recipient))) return 'BUDGET_RECIPIENT_UNAVAILABLE';
  const current = String(budget.status ?? '').trim().toUpperCase();
  if (event === 'submitted' ? !isPendingBudget(budget.status) : current !== event.toUpperCase()) return 'BUDGET_EVENT_OBSOLETE';
  return null;
}

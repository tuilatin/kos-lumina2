import fs from 'node:fs';
import path from 'node:path';
import ejs from 'ejs';
import { Prisma } from '@prisma/client';

jest.mock('../src/db', () => ({ __esModule: true, default: {} }));
jest.mock('../src/config', () => ({ config: { appUrl: 'https://lumina.test', push: { enabled: true } } }));
import { config } from '../src/config';
import { buildBudgetNotification, enqueueBudgetNotification, budgetDeliverySkipReason } from '../src/services/budgetNotifications';

const employee = { id: 'PM1', role: 'Project Manager', email: 'pm@example.test', fullName: 'Requester', endDate: null };
const approver = { id: 'A1', role: 'PMO', email: 'approver@example.test', fullName: 'Approver', endDate: null };
let budget: any;
const tx = {
  budget: { findUnique: jest.fn() }, employee: { findUnique: jest.fn() }, allocation: { findMany: jest.fn() },
  notification: { upsert: jest.fn() }, pushSubscription: { findMany: jest.fn() },
};
const db = tx as any;
beforeEach(() => {
  jest.clearAllMocks(); config.push.enabled = true;
  budget = { id: 'B-TEST1', projectId: 'P1', requestToId: 'A1', requestById: 'PM1', status: 'SUBMITTED',
    allocMd: new Prisma.Decimal('12.5'), note: '<script>private</script>', requestDate: new Date('2026-10-19'),
    project: { id: 'P1', name: 'Test project', pmId: 'PM1' }, requestBy: employee, approvedBy: approver };
  tx.budget.findUnique.mockImplementation(async () => budget);
  tx.employee.findUnique.mockImplementation(async ({ where }: any) => where.id === 'A1' ? approver : employee);
  tx.allocation.findMany.mockResolvedValue([{ employee, planSrMd: new Prisma.Decimal('1.5'), startDate: new Date('2026-10-19') }]);
  tx.pushSubscription.findMany.mockResolvedValue([{ id: 'S1' }]);
  tx.notification.upsert.mockImplementation(async (args: any) => args.create);
});

it.each([
  ['submitted', 'BUDGET_SUBMITTED', 'Budget approval requested', 'is waiting for review.'],
  ['approved', 'BUDGET_APPROVED', 'Budget approved', 'was approved.'],
  ['rejected', 'BUDGET_REJECTED', 'Budget rejected', 'was rejected.'],
] as const)('builds %s with a stable identity and minimal inbox content', (event, type, title, suffix) => {
  expect(buildBudgetNotification({ budgetId: 'B-TEST1', recipientId: 'PM1', event,
    email: { subject: 'Update', templateName: 'Template_BudgetSubmitted', templateData: {} } })).toMatchObject({
    recipientIds: ['PM1'], eventKey: `budget:B-TEST1:${event}:v1`, type, title,
    body: `Budget B-TEST1 ${suffix}`, url: '/budgets?budgetId=B-TEST1',
  });
});

it.each(['submitted', 'approved', 'rejected'] as const)('queues %s for the right person and renders its JSON snapshot with the real template', async event => {
  budget.status = event.toUpperCase();
  await enqueueBudgetNotification(db, budget.id, event);
  const notification = tx.notification.upsert.mock.calls[0]![0].create;
  expect(notification.recipientId).toBe(event === 'submitted' ? 'A1' : 'PM1');
  expect(notification.body).not.toContain(budget.note);
  const deliveries = notification.deliveries.create;
  expect(deliveries.map((value: any) => value.channel)).toEqual(['PUSH', 'EMAIL']);
  const email = deliveries[1].email;
  const snapshot = JSON.parse(JSON.stringify(email.templateData));
  expect(snapshot.budget.allocMd).toBe('12.5');
  expect(snapshot.budget.requestDate).toBe('2026-10-19T00:00:00.000Z');
  const template = fs.readFileSync(path.join(__dirname, '../src/templates', `${email.templateName}.ejs`), 'utf8');
  const html = ejs.render(template, snapshot);
  expect(html).toContain('https://lumina.test/budgets?budgetId=B-TEST1');
  expect(html).toContain('Test project');
  expect(html).not.toContain('<script>private</script>');
  expect(html).toContain('&lt;script&gt;private&lt;/script&gt;');
});

it('keeps inbox and email when push is disabled', async () => {
  config.push.enabled = false;
  await enqueueBudgetNotification(db, budget.id, 'submitted');
  expect(tx.pushSubscription.findMany).not.toHaveBeenCalled();
  expect(tx.notification.upsert.mock.calls[0]![0].create.deliveries.create).toEqual([
    expect.objectContaining({ channel: 'EMAIL' }),
  ]);
});
it.each(['submitted', 'approved', 'rejected'] as const)('does not block %s for a valid maximum-length project name', async event => {
  budget.project.name = 'A'.repeat(255);
  await expect(enqueueBudgetNotification(db, budget.id, event)).resolves.toBeUndefined();
  const email = tx.notification.upsert.mock.calls[0]![0].create.deliveries.create.find((item: any) => item.channel === 'EMAIL').email;
  expect(email.subject.length).toBeLessThanOrEqual(255);
});
it('keeps inbox and email without a registered device', async () => {
  tx.pushSubscription.findMany.mockResolvedValue([]);
  await enqueueBudgetNotification(db, budget.id, 'submitted');
  expect(tx.notification.upsert.mock.calls[0]![0].create.deliveries.create).toHaveLength(1);
});
it.each([null, { ...employee, role: 'Employee' }, { ...employee, endDate: new Date('2020-01-01') }])('skips an unavailable requester: %p', async recipient => {
  tx.employee.findUnique.mockResolvedValue(recipient);
  await enqueueBudgetNotification(db, budget.id, 'approved');
  expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it('does not notify a PM who no longer owns the project', async () => {
  budget.project.pmId = 'OTHER';
  await enqueueBudgetNotification(db, budget.id, 'approved');
  expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it('does not query allocations for a legacy missing project', async () => {
  budget.projectId = null; budget.project = null;
  await enqueueBudgetNotification(db, budget.id, 'approved');
  expect(tx.notification.upsert).not.toHaveBeenCalled();
  expect(tx.allocation.findMany).not.toHaveBeenCalled();
});

const notice = (event = 'submitted') => ({ type: `BUDGET_${event.toUpperCase()}`, eventKey: `budget:B-TEST1:${event}:v1`, recipientId: event === 'submitted' ? 'A1' : 'PM1' });
it('permits current approvers and scoped requesters before delivery', async () => {
  expect(await budgetDeliverySkipReason(db, notice())).toBeNull();
  budget.status = 'APPROVED';
  expect(await budgetDeliverySkipReason(db, notice('approved'))).toBeNull();
});
it('skips a stale request after a decision', async () => {
  budget.status = 'APPROVED';
  expect(await budgetDeliverySkipReason(db, notice())).toBe('BUDGET_EVENT_OBSOLETE');
});
it('skips a result whose status was changed by another source', async () => {
  expect(await budgetDeliverySkipReason(db, notice('approved'))).toBe('BUDGET_EVENT_OBSOLETE');
});
it('checks the current role rather than the old recipient snapshot', async () => {
  tx.employee.findUnique.mockResolvedValue({ ...approver, role: 'Employee' });
  expect(await budgetDeliverySkipReason(db, notice())).toBe('BUDGET_RECIPIENT_UNAVAILABLE');
});
it('checks requester project scope again', async () => {
  budget.status = 'APPROVED'; budget.project.pmId = 'OTHER';
  expect(await budgetDeliverySkipReason(db, notice('approved'))).toBe('BUDGET_RECIPIENT_UNAVAILABLE');
});
it('skips a deleted budget', async () => {
  budget = null;
  expect(await budgetDeliverySkipReason(db, notice())).toBe('BUDGET_UNAVAILABLE');
});
it('skips a changed recipient rather than transferring the old event', async () => {
  budget.requestToId = 'OTHER';
  expect(await budgetDeliverySkipReason(db, notice())).toBe('BUDGET_RECIPIENT_UNAVAILABLE');
});
it.each([
  { ...notice(), eventKey: 'invalid' }, { ...notice(), type: 'BUDGET_APPROVED' },
])('rejects malformed or mismatched identities without DB reads', async notification => {
  expect(await budgetDeliverySkipReason(db, notification)).toBe('BUDGET_EVENT_INVALID');
  expect(tx.budget.findUnique).not.toHaveBeenCalled();
});

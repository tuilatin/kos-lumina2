const tx = { notification: { upsert: jest.fn() }, pushSubscription: { findMany: jest.fn() } };
const transaction = jest.fn((fn: any) => fn(tx));
jest.mock('../src/db', () => ({ __esModule: true, default: { $transaction: (fn: any) => transaction(fn) } }));
jest.mock('../src/config', () => ({ config: { nodeEnv: 'test', push: { enabled: true } } }));
import { publishNotification } from '../src/services/notificationService';
const input = { recipientIds: ['E1', 'E1', 'E2'], eventKey: 'budget:B1:submitted:1', type: 'BUDGET', title: 'Approval requested', body: 'Please review', url: '/budgets' };
beforeEach(() => { jest.clearAllMocks(); tx.notification.upsert.mockImplementation(async (args: any) => ({ id: 'N1', ...args.create })); tx.pushSubscription.findMany.mockResolvedValue([{ id: 'S1' }]); });
it('deduplicates recipients and atomically creates an inbox item with its push deliveries', async () => {
  await publishNotification(input);
  expect(transaction).toHaveBeenCalledTimes(1);
  expect(tx.notification.upsert).toHaveBeenCalledTimes(2);
  expect(tx.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
    where: { recipientId_eventKey: { recipientId: 'E1', eventKey: input.eventKey } }, update: {},
    create: expect.objectContaining({ recipientId: 'E1', deliveries: { create: [{ channel: 'PUSH', subscriptionId: 'S1' }] } }),
  }));
  expect(tx.pushSubscription.findMany).toHaveBeenCalledWith({ where: { recipientId: 'E1', active: true }, select: { id: true } });
});
it('queues email separately only when explicitly requested', async () => {
  await publishNotification({ ...input, recipientIds: ['E1'], email: { subject: 'Approval', templateName: 'Template_BudgetSubmitted', templateData: {} } });
  expect(tx.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ deliveries: { create: expect.arrayContaining([expect.objectContaining({ channel: 'EMAIL', email: expect.objectContaining({ subject: 'Approval' }) })]) } }) }));
});
it('rejects external and malformed deep links before touching the database', async () => {
  for (const url of ['//other.test/path', '/\\other.test/path', 'https://other.test', '/\nother']) {
    await expect(publishNotification({ ...input, url })).rejects.toThrow();
  }
  expect(transaction).not.toHaveBeenCalled();
});
it('retries a unique-key race so concurrent calls reuse the existing event', async () => {
  transaction.mockRejectedValueOnce({ code: 'P2002' });
  await publishNotification(input);
  expect(transaction).toHaveBeenCalledTimes(2);
});

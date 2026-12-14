const delivery = { findMany: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() };
const subscriptions = { updateMany: jest.fn() };
const budget = { findUnique: jest.fn() };
const employee = { findUnique: jest.fn() };
const allocClaim = { findUnique: jest.fn() };
const project = { findUnique: jest.fn() };
const sendPush = jest.fn(); const sendMail = jest.fn();
jest.mock('../src/db', () => ({ __esModule: true, default: { notificationDelivery: delivery, pushSubscription: subscriptions, budget, employee, allocClaim, project } }));
jest.mock('../src/config', () => ({ config: { nodeEnv: 'test', push: { enabled: true } } }));
jest.mock('../src/services/webPush', () => ({ sendWebPush: (...args: any[]) => sendPush(...args) }));
jest.mock('../src/services/emailService', () => ({ sendEmail: (...args: any[]) => sendMail(...args) }));
import { drainNotificationDeliveries } from '../src/services/notificationDelivery';
let job: any;
beforeEach(() => {
  jest.clearAllMocks();
  job = { id: 'D1', channel: 'PUSH', attempts: 1, notificationId: 'N1', subscriptionId: 'S1', notification: { id: 'N1', recipientId: 'E1', title: 'Private budget', body: 'Private amount', url: '/budgets', recipient: { email: 'e1@example.test' } }, subscription: { id: 'S1', recipientId: 'E1', active: true, endpoint: 'https://fcm.googleapis.com/test', p256dh: 'key', auth: 'key' } };
  delivery.findMany.mockResolvedValue([{ id: 'D1' }]); delivery.updateMany.mockResolvedValue({ count: 1 }); delivery.findUnique.mockImplementation(async () => job);
  sendPush.mockResolvedValue({}); sendMail.mockResolvedValue({});
});
it('claims a delivery with a lease before sending and acknowledges only its own lease', async () => {
  await drainNotificationDeliveries();
  expect(delivery.updateMany.mock.calls[0][0]).toEqual(expect.objectContaining({ data: expect.objectContaining({ status: 'SENDING', lockToken: expect.any(String), attempts: { increment: 1 } }) }));
  expect(sendPush).toHaveBeenCalledTimes(1);
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'D1', lockToken: expect.any(String) }), data: expect.objectContaining({ status: 'SENT' }) }));
});
it('uses a generic device payload to avoid exposing private business data on the lock screen', async () => {
  await drainNotificationDeliveries();
  const payload = sendPush.mock.calls[0][1];
  expect(payload.title).toBe('Lumina'); expect(payload.body).not.toContain('Private'); expect(payload.tag).toBe('lumina:N1');
});
it('does not send if another worker has claimed the row', async () => {
  delivery.updateMany.mockResolvedValueOnce({ count: 0 });
  await drainNotificationDeliveries(); expect(sendPush).not.toHaveBeenCalled();
});
it.each([{ active: false }, { recipientId: 'OTHER' }])('skips disabled or reassigned devices: %p', async change => {
  Object.assign(job.subscription, change); await drainNotificationDeliveries();
  expect(sendPush).not.toHaveBeenCalled();
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'SKIPPED' }) }));
});
it('retires an expired subscription on HTTP 410 without retrying it', async () => {
  sendPush.mockRejectedValue({ statusCode: 410, body: 'sensitive provider detail' });
  await drainNotificationDeliveries();
  expect(subscriptions.updateMany).toHaveBeenCalledWith({ where: { id: 'S1', recipientId: 'E1' }, data: { active: false } });
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'SKIPPED', lastError: 'PUSH_410' }) }));
});
it('retries a transient failure without resending another channel', async () => {
  sendPush.mockRejectedValue({ statusCode: 503 }); await drainNotificationDeliveries();
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'PENDING', lastError: 'PUSH_503', nextAttemptAt: expect.any(Date) }) }));
  expect(sendMail).not.toHaveBeenCalled();
});
it('stops retrying after the fifth claimed attempt', async () => {
  job.attempts = 5; sendPush.mockRejectedValue(new Error('private endpoint')); await drainNotificationDeliveries();
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED', lastError: 'PUSH_NETWORK' }) }));
});
it('sends an email delivery using the current recipient address', async () => {
  job.channel = 'EMAIL'; job.email = { subject: 'Subject', templateName: 'Template_WeeklySummary', templateData: {} };
  await drainNotificationDeliveries();
  expect(sendMail).toHaveBeenCalledWith({ to: 'e1@example.test', ...job.email }); expect(sendPush).not.toHaveBeenCalled();
});
it.each([[421, 'PENDING'], [550, 'FAILED']])('classifies SMTP %i as %s without storing mail server details', async (responseCode, expectedStatus) => {
  job.channel = 'EMAIL'; job.email = { subject: 'Subject', templateName: 'Template_WeeklySummary', templateData: {} };
  sendMail.mockRejectedValue({ responseCode, message: 'private recipient address' });
  await drainNotificationDeliveries();
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: expectedStatus, lastError: `EMAIL_${responseCode}` }) }));
});

it.each(['PUSH', 'EMAIL'])('checks Budget recipient permissions before %s delivery', async channel => {
  job.channel = channel;
  job.email = { subject: 'Subject', templateName: 'Template_BudgetApproved', templateData: {} };
  Object.assign(job.notification, { type: 'BUDGET_APPROVED', eventKey: 'budget:B1:approved:v1' });
  budget.findUnique.mockResolvedValue({ id: 'B1', status: 'APPROVED', requestById: 'E1', project: { pmId: 'OTHER' } });
  employee.findUnique.mockResolvedValue({ id: 'E1', role: 'Project Manager', endDate: null });
  await drainNotificationDeliveries();
  expect(sendPush).not.toHaveBeenCalled(); expect(sendMail).not.toHaveBeenCalled();
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'SKIPPED', lastError: 'BUDGET_RECIPIENT_UNAVAILABLE' }) }));
});
it('retries a Budget authorization DB outage rather than sending or permanently skipping', async () => {
  Object.assign(job.notification, { type: 'BUDGET_APPROVED', eventKey: 'budget:B1:approved:v1' });
  budget.findUnique.mockRejectedValueOnce(new Error('DB offline'));
  await drainNotificationDeliveries();
  expect(sendPush).not.toHaveBeenCalled();
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'PENDING' }) }));
});

it('suppresses an obsolete Claim request before sending', async () => {
  Object.assign(job.notification, { type: 'CLAIM_SUBMITTED', eventKey: 'claim:C1:submitted:v1' });
  allocClaim.findUnique.mockResolvedValue({ source: 'LUMINA', assignedReviewerId: 'E1', projectId: null, status: 'Approved' });
  employee.findUnique.mockResolvedValue({ id: 'E1', role: 'PMO' });
  await drainNotificationDeliveries();
  expect(sendPush).not.toHaveBeenCalled();
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'SKIPPED', lastError: 'CLAIM_EVENT_OBSOLETE' }) }));
});
it('retries a Claim guard DB outage', async () => {
  Object.assign(job.notification, { type: 'CLAIM_APPROVED', eventKey: 'claim:C1:approved:v1' });
  allocClaim.findUnique.mockRejectedValueOnce(new Error('offline'));
  await drainNotificationDeliveries();
  expect(sendPush).not.toHaveBeenCalled();
  expect(delivery.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'PENDING' }) }));
});

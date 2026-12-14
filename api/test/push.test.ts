const subscriptions = { upsert: jest.fn(), updateMany: jest.fn(), count: jest.fn() };
const publish = jest.fn();
let enabled = true;
jest.mock('../src/db', () => ({ __esModule: true, default: { pushSubscription: subscriptions } }));
jest.mock('../src/services/notificationService', () => ({ publishNotification: (...args: any[]) => publish(...args) }));
jest.mock('../src/config', () => ({ get config() { return { nodeEnv: 'test', corsOrigins: ['https://lumina.test'], appUrl: 'https://lumina.test', push: { enabled, publicKey: 'public' } }; } }));
let signedIn = true;
jest.mock('../src/middleware/auth', () => ({ requireAuth: (req: any, _res: any, next: any) => {
  if (!signedIn) return next(new (require('../src/errors').UnauthorizedError)());
  req.user = { sub: 'EMP1', role: 'Member' }; next();
} }));
import express from 'express';
import request from 'supertest';
const endpoint = 'https://fcm.googleapis.com/fcm/send/test';
const subscription = { endpoint, expirationTime: null, keys: { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url'), auth: Buffer.alloc(16, 2).toString('base64url') } };
function app() {
  const server = express(); server.use(express.json());
  server.use('/api/push', require('../src/routes/push').default);
  server.use(require('../src/middleware/errorHandler').errorHandler); return server;
}
beforeEach(() => { jest.clearAllMocks(); signedIn = true; enabled = true; subscriptions.upsert.mockResolvedValue({ id: 'S1' }); subscriptions.updateMany.mockResolvedValue({ count: 1 }); subscriptions.count.mockResolvedValue(1); publish.mockResolvedValue([]); });
it('exposes only the public push configuration', async () => {
  expect((await request(app()).get('/api/push/config')).body).toEqual({ enabled: true, publicKey: 'public' });
  enabled = false;
  expect((await request(app()).get('/api/push/config')).body).toEqual({ enabled: false, publicKey: null });
});
it('binds a subscription to the session owner, never a supplied recipient ID', async () => {
  const res = await request(app()).post('/api/push/subscriptions').send({ subscription, recipientId: 'OTHER' });
  expect(res.status).toBe(200);
  expect(subscriptions.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { endpoint }, create: expect.objectContaining({ recipientId: 'EMP1' }), update: expect.objectContaining({ recipientId: 'EMP1', active: true }) }));
});
it.each(['http://fcm.googleapis.com/test', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.test/x', 'https://user:pass@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x'])('rejects unsafe push endpoints: %s', async bad => {
  expect((await request(app()).post('/api/push/subscriptions').send({ subscription: { ...subscription, endpoint: bad } })).status).toBe(400);
  expect(subscriptions.upsert).not.toHaveBeenCalled();
});
it('validates encryption keys', async () => {
  expect((await request(app()).post('/api/push/subscriptions').send({ subscription: { ...subscription, keys: { p256dh: 'bad', auth: 'bad' } } })).status).toBe(400);
});
it('deactivates only a subscription owned by the caller', async () => {
  expect((await request(app()).delete('/api/push/subscriptions').send({ endpoint })).status).toBe(200);
  expect(subscriptions.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { recipientId: 'EMP1', endpoint }, data: { active: false } }));
});
it('queues a test notification for the current user only', async () => {
  expect((await request(app()).post('/api/push/test').send({})).status).toBe(202);
  expect(publish).toHaveBeenCalledWith(expect.objectContaining({ recipientIds: ['EMP1'], type: 'PUSH_TEST', url: '/notifications' }));
});
it('cannot test without a registered device or when push is disabled', async () => {
  subscriptions.count.mockResolvedValue(0);
  expect((await request(app()).post('/api/push/test').send({})).status).toBe(409);
  enabled = false;
  expect((await request(app()).post('/api/push/test').send({})).status).toBe(503);
});
it('rejects cross-origin subscription writes and anonymous access', async () => {
  expect((await request(app()).post('/api/push/subscriptions').set('Origin', 'https://evil.test').send({ subscription })).status).toBe(403);
  signedIn = false;
  expect((await request(app()).get('/api/push/config')).status).toBe(401);
});

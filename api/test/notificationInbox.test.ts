const inbox = { findMany: jest.fn(), count: jest.fn(), updateMany: jest.fn() };
jest.mock('../src/db', () => ({ __esModule: true, default: { notification: inbox } }));
jest.mock('../src/config', () => ({ config: { nodeEnv: 'test', corsOrigins: ['https://lumina.test'], appUrl: 'https://lumina.test' } }));
let currentUser: { sub: string; role: string } | null = { sub: 'EMP1', role: 'Member' };
jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    if (!currentUser) return next(new (require('../src/errors').UnauthorizedError)());
    req.user = currentUser; next();
  },
  requireRole: () => (_req: any, _res: any, next: any) => next(),
  getPmProjectIds: jest.fn(),
}));
import express from 'express';
import request from 'supertest';
function app() {
  const server = express(); server.use(express.json());
  server.use('/api/notifications', require('../src/routes/notifications').default);
  server.use(require('../src/middleware/errorHandler').errorHandler); return server;
}
beforeEach(() => {
  jest.clearAllMocks(); currentUser = { sub: 'EMP1', role: 'Member' };
  inbox.findMany.mockResolvedValue([{ id: 'N1', title: 'Hello', readAt: null }]);
  inbox.count.mockResolvedValue(1); inbox.updateMany.mockResolvedValue({ count: 1 });
});
it('lists a bounded personal inbox for a Member, including unread count', async () => {
  const res = await request(app()).get('/api/notifications?recipientId=OTHER');
  expect(res.status).toBe(200); expect(res.body.unreadCount).toBe(1);
  expect(res.body.items[0].id).toBe('N1');
  expect(inbox.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { recipientId: 'EMP1' }, take: 20, skip: 0 }));
  expect(inbox.count).toHaveBeenCalledWith({ where: { recipientId: 'EMP1', readAt: null } });
});
it('bounds pagination and rejects invalid page sizes', async () => {
  expect((await request(app()).get('/api/notifications?pageSize=10000')).status).toBe(400);
  expect((await request(app()).get('/api/notifications?page=-1')).status).toBe(400);
});
it('marks only owned unread IDs even when another user ID is submitted', async () => {
  const res = await request(app()).post('/api/notifications/read').send({ ids: ['N1', 'OTHER'] });
  expect(res.status).toBe(200);
  expect(inbox.updateMany).toHaveBeenCalledWith({ where: { recipientId: 'EMP1', readAt: null, id: { in: ['N1', 'OTHER'] } }, data: { readAt: expect.any(Date) } });
});
it('marks all of the current user notifications read', async () => {
  expect((await request(app()).post('/api/notifications/read').send({ all: true })).status).toBe(200);
  expect(inbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { recipientId: 'EMP1', readAt: null } }));
});
it.each([{}, { ids: [] }, { all: false }, { all: true, ids: ['N1'] }])('rejects ambiguous or empty read requests: %p', async body => {
  expect((await request(app()).post('/api/notifications/read').send(body)).status).toBe(400);
});
it('rejects a cross-origin write', async () => {
  expect((await request(app()).post('/api/notifications/read').set('Origin', 'https://other.test').send({ all: true })).status).toBe(403);
  expect(inbox.updateMany).not.toHaveBeenCalled();
});
it('requires a session for reading and writing the inbox', async () => {
  currentUser = null;
  expect((await request(app()).get('/api/notifications')).status).toBe(401);
  expect((await request(app()).post('/api/notifications/read').send({ all: true })).status).toBe(401);
});

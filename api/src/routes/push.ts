import { randomUUID } from 'crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import prisma from '../db';
import { config } from '../config';
import { ConflictError, ServiceUnavailableError } from '../errors';
import { requireAuth } from '../middleware/auth';
import { notificationOrigin } from '../middleware/notificationOrigin';
import { validate } from '../middleware/validate';
import { pushSubscriptionSchema, removePushSubscriptionSchema, pushTestSchema } from '../schemas/push';
import { publishNotification } from '../services/notificationService';

const router = Router();
router.use(requireAuth);
router.get('/config', (_req, res) => res.json({ enabled: config.push.enabled, publicKey: config.push.enabled ? config.push.publicKey : null }));
router.use(notificationOrigin);

router.post('/subscriptions', validate({ body: pushSubscriptionSchema }), async (req, res) => {
  if (!config.push.enabled) throw new ServiceUnavailableError('Web Push is not configured');
  const { subscription } = req.body;
  const data = { recipientId: (req as any).user.sub as string, p256dh: subscription.keys.p256dh as string, auth: subscription.keys.auth as string, active: true, lastSeenAt: new Date() };
  await prisma.pushSubscription.upsert({ where: { endpoint: subscription.endpoint }, create: { endpoint: subscription.endpoint, ...data }, update: data });
  res.json({ enabled: true });
});
router.delete('/subscriptions', validate({ body: removePushSubscriptionSchema }), async (req, res) => {
  await prisma.pushSubscription.updateMany({ where: { recipientId: (req as any).user.sub, endpoint: req.body.endpoint }, data: { active: false } });
  res.json({ enabled: false });
});
const testLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => (req as any).user.sub as string, skip: () => config.nodeEnv === 'test' });
router.post('/test', testLimiter, validate({ body: pushTestSchema }), async (req, res) => {
  if (!config.push.enabled) throw new ServiceUnavailableError('Web Push is not configured');
  const recipientId = (req as any).user.sub as string;
  if (!await prisma.pushSubscription.count({ where: { recipientId, active: true } })) throw new ConflictError('Enable notifications on a device first');
  await publishNotification({ recipientIds: [recipientId], eventKey: `push-test:${randomUUID()}`, type: 'PUSH_TEST', title: 'Notifications are ready', body: 'This is a test notification from Lumina.', url: '/notifications' });
  res.status(202).json({ queued: true });
});
export default router;

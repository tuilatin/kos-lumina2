import { randomUUID } from 'crypto';
import type { Prisma } from '@prisma/client';
import prisma from '../db';
import { config } from '../config';
import { logger } from '../logger';
import { publishNotificationSchema } from '../schemas/notifications';
import { sendWebPush } from './webPush';
import { sendEmail } from './emailService';
import { budgetDeliverySkipReason } from './budgetNotifications';
import { claimDeliverySkipReason } from './claimNotifications';

const MAX_ATTEMPTS = 5;
const LEASE_MS = 120000;
type DeliverySenders = {
  push: (subscription: { endpoint: string; p256dh: string; auth: string }, payload: Record<string, string>) => Promise<unknown>;
  email: (message: Parameters<typeof sendEmail>[0]) => Promise<unknown>;
};
const due = (now: Date): Prisma.NotificationDeliveryWhereInput => ({ OR: [
  { status: 'PENDING', nextAttemptAt: { lte: now } },
  { status: 'SENDING', lockedUntil: { lt: now } },
] });

/** One bounded drain; persisted leases coordinate multiple API replicas. */
export async function drainNotificationDeliveries(senders: DeliverySenders = { push: sendWebPush, email: sendEmail }) {
  const candidates = await prisma.notificationDelivery.findMany({
    where: { ...due(new Date()), channel: { in: config.push.enabled ? ['PUSH', 'EMAIL'] : ['EMAIL'] } },
    select: { id: true }, orderBy: { nextAttemptAt: 'asc' }, take: 20,
  });
  for (const candidate of candidates) {
    const lockToken = randomUUID();
    const now = new Date();
    const claimed = await prisma.notificationDelivery.updateMany({ where: { id: candidate.id, ...due(now) },
      data: { status: 'SENDING', lockToken, lockedUntil: new Date(now.getTime() + LEASE_MS), attempts: { increment: 1 } } });
    if (!claimed.count) continue;
    const job = await prisma.notificationDelivery.findUnique({ where: { id: candidate.id }, include: { subscription: true, notification: { include: { recipient: { select: { email: true, endDate: true } } } } } });
    if (!job) continue; // Notification/user was deleted after the claim.
    const finish = (data: Prisma.NotificationDeliveryUpdateManyMutationInput) => prisma.notificationDelivery.updateMany({
      where: { id: job.id, status: 'SENDING', lockToken }, data: { ...data, lockedUntil: null, lockToken: null },
    });
    if (job.attempts > MAX_ATTEMPTS) { await finish({ status: 'FAILED', lastError: 'ATTEMPTS_EXHAUSTED' }); continue; }
    if (job.notification.recipient.endDate && job.notification.recipient.endDate <= now) { await finish({ status: 'SKIPPED', lastError: 'RECIPIENT_INACTIVE' }); continue; }
    try {
      if (['CLAIM_SUBMITTED', 'CLAIM_APPROVED', 'CLAIM_REJECTED'].includes(job.notification.type)) {
        const reason = await claimDeliverySkipReason(prisma, job.notification);
        if (reason) { await finish({ status: 'SKIPPED', lastError: reason }); continue; }
      }
      if (['BUDGET_SUBMITTED', 'BUDGET_APPROVED', 'BUDGET_REJECTED'].includes(job.notification.type)) {
        const reason = await budgetDeliverySkipReason(prisma, job.notification);
        if (reason) { await finish({ status: 'SKIPPED', lastError: reason }); continue; }
      }
      if (job.channel === 'PUSH') {
        const subscription = job.subscription;
        if (!subscription?.active || subscription.recipientId !== job.notification.recipientId) {
          await finish({ status: 'SKIPPED', lastError: 'SUBSCRIPTION_INACTIVE' }); continue;
        }
        // Business details stay behind authentication, including on shared devices.
        await senders.push(subscription, { title: 'Lumina', body: 'You have a new notification. Open Lumina to view it.', url: '/notifications', notificationId: job.notification.id, tag: `lumina:${job.notification.id}` });
      } else if (job.channel === 'EMAIL') {
        const email = publishNotificationSchema.shape.email.unwrap().parse(job.email);
        await senders.email({ to: job.notification.recipient.email, ...email });
      } else {
        await finish({ status: 'FAILED', lastError: 'UNKNOWN_CHANNEL' }); continue;
      }
      await finish({ status: 'SENT', sentAt: new Date(), lastError: null });
    } catch (error) {
      const detail = error as { statusCode?: number; responseCode?: number };
      const status = job.channel === 'EMAIL' ? detail.responseCode : detail.statusCode;
      const code = `${job.channel}_${typeof status === 'number' ? status : 'NETWORK'}`;
      if (job.channel === 'PUSH' && (status === 404 || status === 410)) {
        await prisma.pushSubscription.updateMany({ where: { id: job.subscriptionId!, recipientId: job.notification.recipientId }, data: { active: false } });
        await finish({ status: 'SKIPPED', lastError: code });
      } else {
        const permanent = typeof status === 'number' && (job.channel === 'EMAIL' ? status >= 500 : status >= 400 && status < 500 && status !== 408 && status !== 429);
        await finish({ status: permanent || job.attempts >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING', lastError: code,
          nextAttemptAt: new Date(Date.now() + Math.min(3600000, 60000 * 2 ** (job.attempts - 1))) });
      }
      // Never log subscription URLs/keys, mail content, or provider response bodies.
      logger.warn({ deliveryId: job.id, errorCode: code }, 'Notification delivery failed');
    }
  }
}

export function startNotificationDeliveryWorker() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await drainNotificationDeliveries(); }
    catch { logger.error('Notification queue drain failed; will retry'); }
    finally { running = false; }
  };
  const timer = setInterval(() => { void tick(); }, 15000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}

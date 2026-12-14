import type { Prisma } from '@prisma/client';
import prisma from '../db';
import { config } from '../config';
import { publishNotificationSchema } from '../schemas/notifications';
import type { z } from 'zod';

export type NotificationInput = z.input<typeof publishNotificationSchema>;

/** Call inside the business transaction when adding future domain triggers. */
export async function enqueueNotification(tx: Prisma.TransactionClient, raw: NotificationInput) {
  const input = publishNotificationSchema.parse(raw);
  const notifications = [];
  for (const recipientId of new Set(input.recipientIds)) {
    const subscriptions = config.push.enabled ? await tx.pushSubscription.findMany({ where: { recipientId, active: true }, select: { id: true } }) : [];
    const deliveries: Prisma.NotificationDeliveryUncheckedCreateWithoutNotificationInput[] = subscriptions.map(subscription => ({ channel: 'PUSH', subscriptionId: subscription.id }));
    if (input.email) deliveries.push({ channel: 'EMAIL', email: input.email as Prisma.InputJsonValue });
    // Only the create branch enqueues deliveries; repeated events cannot resend.
    notifications.push(await tx.notification.upsert({
      where: { recipientId_eventKey: { recipientId, eventKey: input.eventKey } }, update: {},
      create: { recipientId, eventKey: input.eventKey, type: input.type, title: input.title, body: input.body, url: input.url, deliveries: { create: deliveries } },
    }));
  }
  return notifications;
}

/** Cron/standalone entry point. Each event and all its channels commit together. */
export async function publishNotification(input: NotificationInput) {
  publishNotificationSchema.parse(input);
  for (let attempt = 0; ; attempt++) {
    try { return await prisma.$transaction(tx => enqueueNotification(tx, input)); }
    catch (error) {
      // Prisma nested upserts may race on the unique recipient/event key.
      if (attempt >= 2 || (error as { code?: string }).code !== 'P2002') throw error;
    }
  }
}

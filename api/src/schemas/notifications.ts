import { z } from 'zod';

export const inboxQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const readNotificationsSchema = z.union([
  z.object({ all: z.literal(true) }).strict(),
  z.object({ ids: z.array(z.string().min(1).max(100)).min(1).max(100) }).strict(),
]);

export const notificationUrlSchema = z.string().max(1000).refine(value => {
  try {
    if (!value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return false;
    return new URL(value, 'https://lumina.invalid').origin === 'https://lumina.invalid';
  } catch { return false; }
}, 'Notification links must be local application paths');

export const publishNotificationSchema = z.object({
  recipientIds: z.array(z.string().min(1).max(20)).min(1).max(100),
  eventKey: z.string().min(1).max(200),
  type: z.string().min(1).max(60),
  title: z.string().min(1).max(255),
  body: z.string().max(2000),
  url: notificationUrlSchema,
  email: z.object({
    subject: z.string().min(1).max(255),
    templateName: z.string().regex(/^Template_[A-Za-z0-9_]+$/),
    templateData: z.record(z.unknown()),
  }).optional(),
});

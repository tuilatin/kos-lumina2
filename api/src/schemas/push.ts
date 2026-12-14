import { z } from 'zod';

// These browser push providers are the only outbound destinations accepted.
// Prevents a saved subscription from becoming an arbitrary server-side request.
export function isPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || (url.port && url.port !== '443') || url.username || url.password || url.hash) return false;
    return url.hostname === 'fcm.googleapis.com' ||
      url.hostname === 'updates.push.services.mozilla.com' ||
      url.hostname.endsWith('.push.services.mozilla.com') ||
      url.hostname.endsWith('.push.apple.com') ||
      url.hostname.endsWith('.notify.windows.com');
  } catch { return false; }
}
const endpoint = z.string().max(2000).refine(isPushEndpoint, 'Unsupported or unsafe push endpoint');
const key = (bytes: number) => z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/).refine(value => Buffer.from(value, 'base64url').length === bytes, 'Invalid push encryption key');
export const pushSubscriptionSchema = z.object({
  subscription: z.object({ endpoint, expirationTime: z.number().nullable().optional(), keys: z.object({ p256dh: key(65), auth: key(16) }) }),
});
export const removePushSubscriptionSchema = z.object({ endpoint });
export const pushTestSchema = z.object({}).strict();

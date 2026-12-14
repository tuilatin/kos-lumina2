import webPush from 'web-push';
import { config } from '../config';
import { isPushEndpoint } from '../schemas/push';

export async function sendWebPush(subscription: { endpoint: string; p256dh: string; auth: string }, payload: Record<string, string>) {
  if (!config.push.enabled) throw new Error('Web Push is disabled');
  if (!isPushEndpoint(subscription.endpoint)) throw Object.assign(new Error('Unsafe push endpoint'), { statusCode: 400 });
  return webPush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(payload), {
    vapidDetails: { publicKey: config.push.publicKey, privateKey: config.push.privateKey, subject: config.push.subject },
    timeout: 10000, TTL: 3600, urgency: 'normal',
  });
}

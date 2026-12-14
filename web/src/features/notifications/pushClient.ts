import api from '../../lib/api';

export type PushSupport = 'supported' | 'needs-install' | 'unsupported' | 'insecure';
export function detectPushSupport(): PushSupport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'unsupported';
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = Boolean(window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone);
  if (ios && !installed) return 'needs-install';
  if (window.isSecureContext === false) return 'insecure';
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'supported' : 'unsupported';
}

export function safeNotificationPath(value: string | undefined): string {
  try {
    if (!value?.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/notifications';
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : '/notifications';
  } catch { return '/notifications'; }
}

function bounded<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('The browser did not respond. Please try again.')), ms); })])
    .finally(() => clearTimeout(timer));
}
function decodeKey(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '='));
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}
function keyMatches(subscription: PushSubscription, key: Uint8Array) {
  const existing = subscription.options?.applicationServerKey;
  if (!existing) return false;
  const bytes = new Uint8Array(existing);
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index]);
}
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await bounded(navigator.serviceWorker.getRegistration('/'), 3000);
  return registration ? bounded(registration.pushManager.getSubscription(), 3000) : null;
}
export async function enablePush(publicKey: string) {
  if (detectPushSupport() !== 'supported') throw new Error('This browser cannot enable push notifications.');
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notification permission was not granted. You can change it in your browser settings.');
  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  const registration = await bounded(navigator.serviceWorker.ready, 8000);
  const key = decodeKey(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !keyMatches(subscription, key)) {
    await subscription.unsubscribe(); subscription = null;
  }
  if (!subscription) {
    try { subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); }
    catch (error) {
      if ((error instanceof DOMException || error instanceof Error) && error.name === 'AbortError' && /push service/i.test(error.message)) {
        throw new Error('Your browser could not register with its push service. In Brave, open Settings → Privacy and security, enable "Use Google services for push messaging", then restart Brave and try again. If it is already enabled, check whether your network or VPN blocks the push service. Your Lumina inbox is still available.');
      }
      throw error;
    }
  }
  try { await api.post('/api/push/subscriptions', { subscription: subscription.toJSON() }); }
  catch (error) {
    // A browser-only registration is not a working Lumina device registration.
    await subscription.unsubscribe().catch(() => false); throw error;
  }
}
export async function disablePush() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  // Remove server ownership before confirming this device has stopped receiving.
  await api.delete('/api/push/subscriptions', { data: { endpoint: subscription.endpoint } });
  await subscription.unsubscribe();
}
export async function syncPushSubscription() {
  try {
    if (detectPushSupport() !== 'supported' || Notification.permission !== 'granted') return;
    const subscription = await currentSubscription();
    if (!subscription) return;
    const { data } = await api.get<{ enabled: boolean; publicKey: string | null }>('/api/push/config');
    if (!data.enabled || !data.publicKey) return;
    if (!keyMatches(subscription, decodeKey(data.publicKey))) { await disablePush(); return; }
    await api.post('/api/push/subscriptions', { subscription: subscription.toJSON() });
  } catch { /* The inbox remains available if push registration cannot be restored. */ }
}
export async function forgetPushOnLogout(notifyServer = true): Promise<void> {
  try {
    const subscription = await bounded(currentSubscription(), 1500);
    if (!subscription) return;
    const cleanup: Promise<unknown>[] = [bounded(subscription.unsubscribe(), 1500)];
    if (notifyServer) cleanup.push(api.delete('/api/push/subscriptions', { data: { endpoint: subscription.endpoint }, timeout: 1500, skipErrorToast: true }));
    await Promise.allSettled(cleanup);
  } catch { /* Cleanup must not block logout, including offline/expired sessions. */ }
}

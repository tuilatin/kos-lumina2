import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('../../lib/api', () => ({ default: client }));
import { detectPushSupport, enablePush, forgetPushOnLogout, syncPushSubscription, safeNotificationPath } from './pushClient';
let subscription: { endpoint: string; unsubscribe: ReturnType<typeof vi.fn>; toJSON: () => { endpoint: string; keys: object }; options: { applicationServerKey: ArrayBuffer } };
let registration: { pushManager: { getSubscription: ReturnType<typeof vi.fn>; subscribe: ReturnType<typeof vi.fn> }; active: object };
beforeEach(() => {
  vi.clearAllMocks();
  subscription = { endpoint: 'https://fcm.googleapis.com/test', unsubscribe: vi.fn().mockResolvedValue(true), toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/test', keys: {} }), options: { applicationServerKey: Uint8Array.of(1, 2, 3).buffer } };
  registration = { pushManager: { getSubscription: vi.fn().mockResolvedValue(subscription), subscribe: vi.fn().mockResolvedValue(subscription) }, active: {} };
  vi.stubGlobal('navigator', { userAgent: 'Chrome', serviceWorker: { register: vi.fn().mockResolvedValue(registration), getRegistration: vi.fn().mockResolvedValue(registration), ready: Promise.resolve(registration) } });
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: vi.fn().mockResolvedValue('granted') });
  vi.stubGlobal('PushManager', function () {}); vi.stubGlobal('isSecureContext', true);
  client.get.mockResolvedValue({ data: { enabled: true, publicKey: 'AQID' } }); client.post.mockResolvedValue({}); client.delete.mockResolvedValue({});
});
afterEach(() => vi.unstubAllGlobals());
it('detects unsupported browsers and iPhones that need installation', () => {
  vi.stubGlobal('navigator', { userAgent: 'iPhone', serviceWorker: {} });
  expect(detectPushSupport()).toBe('needs-install');
  vi.stubGlobal('navigator', { userAgent: 'Other' });
  expect(detectPushSupport()).toBe('unsupported');
});
it('enables push only after permission is granted and registers the device with Lumina', async () => {
  registration.pushManager.getSubscription.mockResolvedValue(null);
  await enablePush('AQID');
  expect(Notification.requestPermission).toHaveBeenCalledTimes(1);
  expect(registration.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: Uint8Array.of(1, 2, 3) });
  expect(client.post).toHaveBeenCalledWith('/api/push/subscriptions', { subscription: subscription.toJSON() });
});
it('does not subscribe when the user declines', async () => {
  vi.mocked(Notification.requestPermission).mockResolvedValue('denied');
  await expect(enablePush('AQID')).rejects.toThrow(/permission/i);
  expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
});
it('explains push service registration failures without registering a device in Lumina', async () => {
  registration.pushManager.getSubscription.mockResolvedValue(null);
  registration.pushManager.subscribe.mockRejectedValue(new DOMException('Registration failed - push service error', 'AbortError'));
  await expect(enablePush('AQID')).rejects.toThrow(/Use Google services for push messaging/);
  expect(client.post).not.toHaveBeenCalled();
});
it('preserves other subscription errors', async () => {
  registration.pushManager.getSubscription.mockResolvedValue(null);
  const error = new DOMException('Invalid applicationServerKey', 'InvalidAccessError');
  registration.pushManager.subscribe.mockRejectedValue(error);
  await expect(enablePush('AQID')).rejects.toBe(error);
  expect(client.post).not.toHaveBeenCalled();
});
it('does not misreport an API failure as a browser push service error', async () => {
  const error = new Error('Subscription could not be saved');
  client.post.mockRejectedValue(error);
  await expect(enablePush('AQID')).rejects.toBe(error);
  expect(subscription.unsubscribe).toHaveBeenCalled();
});
it('rotates a subscription when the VAPID public key changes', async () => {
  await enablePush('BAUG');
  expect(subscription.unsubscribe).toHaveBeenCalled(); expect(registration.pushManager.subscribe).toHaveBeenCalled();
});
it('rebinds existing subscriptions on session load without requesting permission', async () => {
  await syncPushSubscription();
  expect(client.post).toHaveBeenCalledWith('/api/push/subscriptions', { subscription: subscription.toJSON() });
  expect(Notification.requestPermission).not.toHaveBeenCalled();
});
it('unsubscribes locally on logout even when server cleanup fails', async () => {
  client.delete.mockRejectedValue(new Error('Offline'));
  await expect(forgetPushOnLogout()).resolves.toBeUndefined();
  expect(subscription.unsubscribe).toHaveBeenCalled();
  expect(client.delete).toHaveBeenCalledWith('/api/push/subscriptions', expect.objectContaining({ data: { endpoint: subscription.endpoint } }));
});
it.each(['//evil.test', '/\\evil.test', 'https://evil.test', '/\nevil'])('does not allow a notification click to leave Lumina: %s', path => {
  expect(safeNotificationPath(path)).toBe('/notifications');
});

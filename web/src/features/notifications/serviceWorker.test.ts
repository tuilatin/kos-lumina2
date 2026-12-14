/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { URL as NodeURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

function worker(hasTab = true) {
  const handlers = new Map<string, (event: unknown) => void>();
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const tab = { url: 'https://lumina.test/projects', navigate: vi.fn().mockResolvedValue(undefined), focus: vi.fn().mockResolvedValue(undefined), postMessage: vi.fn() };
  const openWindow = vi.fn().mockResolvedValue(undefined);
  const self = { location: { origin: 'https://lumina.test' }, addEventListener: (type: string, handler: (event: unknown) => void) => handlers.set(type, handler),
    registration: { showNotification }, clients: { matchAll: vi.fn().mockResolvedValue(hasTab ? [tab] : []), openWindow } };
  runInNewContext(readFileSync(new NodeURL('../../../public/sw.js', import.meta.url), 'utf8'), { self, URL: NodeURL });
  const fire = async (type: string, event: object) => {
    let pending: Promise<unknown> | undefined;
    handlers.get(type)!({ ...event, waitUntil: (promise: Promise<unknown>) => { pending = promise; } });
    await pending;
  };
  return { showNotification, tab, openWindow, fire };
}
it('shows a generic notification and tells open tabs to refresh', async () => {
  const sw = worker();
  await sw.fire('push', { data: { json: () => ({ title: 'Sensitive budget', body: 'Sensitive amount', tag: 'lumina:N1', url: '/notifications' }) } });
  expect(sw.showNotification).toHaveBeenCalledWith('Lumina', expect.objectContaining({ body: 'You have a new notification. Open Lumina to view it.', tag: 'lumina:N1' }));
  expect(sw.tab.postMessage).toHaveBeenCalledWith({ type: 'lumina:notification' });
});
it('still displays a notification if a malformed push payload arrives', async () => {
  const sw = worker(); await sw.fire('push', { data: { json: () => { throw new Error('not JSON'); } } });
  expect(sw.showNotification).toHaveBeenCalledTimes(1);
});
it('focuses and navigates an existing tab on notification click', async () => {
  const sw = worker(); const close = vi.fn();
  await sw.fire('notificationclick', { notification: { close, data: { url: '/notifications' } } });
  expect(close).toHaveBeenCalled(); expect(sw.tab.navigate).toHaveBeenCalledWith('https://lumina.test/notifications'); expect(sw.tab.focus).toHaveBeenCalled();
});
it('never opens an external notification target', async () => {
  const sw = worker(false);
  await sw.fire('notificationclick', { notification: { close: vi.fn(), data: { url: '//evil.test' } } });
  expect(sw.openWindow).toHaveBeenCalledWith('https://lumina.test/notifications');
});

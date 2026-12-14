// Push only: authenticated API responses and application pages are never cached.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

function localPath(value) {
  try {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/notifications';
    const url = new URL(value, self.location.origin);
    return url.origin === self.location.origin ? `${url.pathname}${url.search}${url.hash}` : '/notifications';
  } catch { return '/notifications'; }
}
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { /* Generic notification below. */ }
  event.waitUntil((async () => {
    await self.registration.showNotification('Lumina', {
      body: 'You have a new notification. Open Lumina to view it.',
      icon: '/icons/lumina-192.png', badge: '/icons/lumina-192.png',
      tag: typeof data.tag === 'string' ? data.tag : 'lumina',
      data: { url: localPath(data.url) },
    });
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    tabs.forEach(tab => tab.postMessage({ type: 'lumina:notification' }));
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(localPath(event.notification.data?.url), self.location.origin);
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = tabs.find(tab => new URL(tab.url).origin === self.location.origin);
    if (existing) {
      try { await existing.navigate(target.href); await existing.focus(); return; }
      catch { /* A closed tab can disappear between matching and navigation. */ }
    }
    await self.clients.openWindow(target.href);
  })());
});

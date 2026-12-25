const CACHE = 'jarvis-fitness-shell-v3';
self.addEventListener('install', event => event.waitUntil((async () => { const cache = await caches.open(CACHE); await cache.addAll(['/','/manifest.webmanifest','/icon.svg']); await self.skipWaiting(); })()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith('jarvis-fitness-shell-') && key !== CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok && !event.request.url.includes('/api/')) caches.open(CACHE).then(cache => cache.put(event.request, response.clone()));
    return response;
  }).catch(() => caches.match(event.request).then(cached => cached || caches.match('/'))));
});
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data?.text() || 'You have a JARVIS reminder.' }; }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const visible = windows.find(client => client.visibilityState === 'visible');
    const notification = self.registration.showNotification(payload.title || 'JARVIS reminder', {
      body: payload.body || 'It is time for your scheduled routine.', icon: '/icon.svg', badge: '/icon.svg',
      tag: payload.tag || 'jarvis-reminder', renotify: false, vibrate: [250, 100, 250], timestamp: Date.now(), data: { url: payload.url || '/' }
    });
    if (visible) visible.postMessage({ type: 'JARVIS_REMINDER', payload });
    await notification;
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) { if ('navigate' in client) await client.navigate(target); await client.focus(); return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});

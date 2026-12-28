const CACHE = 'jarvis-fitness-shell-v4';

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(['/','/manifest.webmanifest','/icon.svg']);
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith('jarvis-fitness-shell-') && key !== CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  const isNavigation = request.mode === 'navigate';
  const isStaticAsset = /\.(?:js|css|svg|png|jpe?g|webp|woff2?|webmanifest)$/i.test(url.pathname);
  if (!isNavigation && !isStaticAsset) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(isNavigation ? '/' : request, response.clone());
      }
      return response;
    } catch {
      const cached = await caches.match(isNavigation ? '/' : request);
      return cached || new Response('You are offline. Reconnect and try again.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  })());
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

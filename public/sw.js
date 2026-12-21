const CACHE = 'nediyavila-v2';
const SHELL = ['/', '/manifest.webmanifest', '/fonts/Manjari-Regular.ttf', '/fonts/Manjari-Bold.ttf', '/icons/ayyappa.svg', '/icons/ayyappa-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const hashed = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/');
  const store = (res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request.mode === 'navigate' ? '/' : e.request, copy)); }
    return res;
  };
  // Hashed files never change: cache first. Everything else: network first, cache when offline.
  e.respondWith(
    hashed
      ? caches.match(e.request).then((hit) => hit || fetch(e.request).then(store))
      : fetch(e.request).then(store).catch(() => caches.match(e.request.mode === 'navigate' ? '/' : e.request)),
  );
});

// Reminders sent by the server through Firebase Cloud Messaging (data messages).
self.addEventListener('push', (e) => {
  const data = e.data?.json().data ?? {};
  e.waitUntil(self.registration.showNotification(data.title || 'നെടിയവിള ഉത്സവം', { body: data.body || '', icon: '/icons/ayyappa-192.png', tag: data.tag }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('/notifications'));
});

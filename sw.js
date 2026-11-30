// Wordle Masters service worker: shows reminder notifications. No offline caching (always loads the latest game).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Wordle Masters', {
    body: d.body || "Don't forget today's Wordle Masters!",
    icon: 'icon-192-xmas.png', badge: 'icon-192-xmas.png', tag: d.tag || 'wordle-masters',
    data: { url: d.url || self.registration.scope }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
        if (typeof c.navigate === 'function') return c.navigate(url).then(w => (w || c).focus());
        c.postMessage({ poke: 1 });
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});

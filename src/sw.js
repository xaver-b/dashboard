// Service Worker: Offline-Betrieb und Mitteilungen
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

// Kein sofortiges skipWaiting: Die offene App braucht ihre alten Dateien noch. main.js gibt beim nächsten Start das Zeichen.
self.addEventListener('message', e => { if (e.data?.type === 'skip') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), caches.delete('dash-widget')]))); // dash-widget: Rest vom früheren Widget
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
// App-Hülle auch offline für jede Navigation
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));
// Wetter: frisch aus dem Netz, nur offline (oder nach 4 s) das zuletzt geladene. Vorher kam immer erst der alte Stand.
registerRoute(({ url }) => url.hostname.endsWith('open-meteo.com'), new NetworkFirst({ cacheName: 'weather', networkTimeoutSeconds: 4, plugins: [new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 86400 })] }));

// ---------------- Mitteilungen ----------------
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch { /* leer */ }
  // Das iPhone verlangt, dass jede Nachricht auch angezeigt wird
  e.waitUntil(self.registration.showNotification(m.title || 'Dashboard', { body: m.body || '', tag: m.tag || undefined, icon: scopeUrl('icon-192.png'), badge: scopeUrl('favicon-64.png'), lang: 'de', data: { url: m.url || '#/heute' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const hash = String(e.notification.data?.url || '').startsWith('#/') ? e.notification.data.url : '#/heute';
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    if (!open) return self.clients.openWindow(scopeUrl('./' + hash));
    open.postMessage({ type: 'goto', hash });
    return open.focus();
  })());
});

const scopeUrl = p => new URL(p, self.registration.scope).toString();

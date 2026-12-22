// Service Worker: Offline-Betrieb + Windows-11-Widget (Widgets Board, über Microsoft Edge)
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

self.skipWaiting();
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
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

// ---------------- Windows-Widget ----------------
const WIDGET_CACHE = 'dash-widget';
const scopeUrl = p => new URL(p, self.registration.scope).toString();

async function widgetData() {
  const c = await caches.open(WIDGET_CACHE);
  const ep = await c.match(scopeUrl('widget/endpoint'));
  if (ep) {
    try {
      const url = await ep.text();
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); await c.put(scopeUrl('widget/local.json'), new Response(JSON.stringify(j))); return j; }
    } catch { /* offline → lokaler Stand */ }
  }
  const local = await c.match(scopeUrl('widget/local.json'));
  return local ? local.json() : null;
}

const fmtTime = iso => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
function widgetView(s) {
  if (!s) return { title: 'Dashboard', subtitle: 'Öffne das Dashboard einmal, dann erscheinen hier deine Daten.', events: [], todos: [], exam: '', habits: '' };
  const events = (s.events || []).slice(0, 3).map(e => ({ text: `${e.allDay ? 'ganztägig' : fmtTime(e.start)} · ${e.title}` }));
  const todos = (s.todos?.items || []).slice(0, 3).map(t => ({ text: `${t.overdue ? '⚠️ ' : '☐ '}${t.title}${t.subject ? ' (' + t.subject + ')' : ''}` }));
  const ex = s.nextExam;
  return {
    title: 'Heute',
    subtitle: new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }),
    events: events.length ? events : [{ text: 'Keine Termine' }],
    todos: todos.length ? todos : [{ text: 'Keine offenen To-dos 🎉' }],
    todoCount: `${s.todos?.open ?? 0} offen`,
    exam: ex ? `📝 ${ex.kind} ${ex.subject} – ${ex.inDays === 0 ? 'heute' : ex.inDays === 1 ? 'morgen' : 'in ' + ex.inDays + ' Tagen'}` : '📝 Keine Klausur geplant',
    habits: s.habits?.total ? `🌱 Habits: ${s.habits.done} / ${s.habits.total}` : '',
    grade: s.grades?.abiNote != null ? `🎓 Abi ${String(s.grades.abiNote).replace('.', ',')}` : ''
  };
}

async function renderWidget(widget) {
  if (!self.widgets) return;
  const tpl = await (await fetch(scopeUrl(widget.definition.msAcTemplate || 'widgets/heute-template.json'))).text();
  const data = JSON.stringify(widgetView(await widgetData()));
  await self.widgets.updateByInstanceId(widget.instances?.[0]?.id ?? widget.instanceId, { template: tpl, data });
}
async function renderAll(tag = 'heute') {
  if (!self.widgets) return;
  const w = await self.widgets.getByTag(tag);
  if (!w) return;
  const tpl = await (await fetch(scopeUrl(w.definition.msAcTemplate || 'widgets/heute-template.json'))).text();
  await self.widgets.updateByTag(tag, { template: tpl, data: JSON.stringify(widgetView(await widgetData())) });
}
async function registerPeriodic(widget) {
  const tag = widget.definition.tag;
  if ('periodicSync' in self.registration) {
    try { await self.registration.periodicSync.register(tag, { minInterval: (widget.definition.update || 900) * 1000 }); } catch { /* nicht erlaubt */ }
  }
}

self.addEventListener('widgetinstall', e => e.waitUntil((async () => { await renderAll(e.widget.definition.tag); await registerPeriodic(e.widget); })()));
self.addEventListener('widgetresume', e => e.waitUntil(renderAll(e.widget.definition.tag)));
self.addEventListener('widgetuninstall', e => e.waitUntil((async () => {
  if (e.widget.instances.length === 1 && 'periodicSync' in self.registration) { try { await self.registration.periodicSync.unregister(e.widget.definition.tag); } catch {} }
})()));
self.addEventListener('widgetclick', e => {
  if (e.action === 'open') e.waitUntil(self.clients.openWindow(scopeUrl('./#/')));
  else if (e.action === 'refresh') e.waitUntil(renderAll(e.widget.definition.tag));
});
self.addEventListener('periodicsync', e => { if (e.tag === 'heute') e.waitUntil(renderAll('heute')); });
self.addEventListener('message', e => { if (e.data?.type === 'widget-refresh') e.waitUntil?.(renderAll('heute').catch(() => {})); });
void renderWidget;

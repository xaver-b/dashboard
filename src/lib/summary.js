// Lokale Zusammenfassung (gleicher Aufbau wie der Server-Endpunkt "summary").
// Wird für das Windows-Widget im Service-Worker-Cache abgelegt.
import { list, getDoc } from './store.js';
import { today, daysBetween } from './util.js';
import { ls } from './util.js';

export function localSummary(events = []) {
  const td = today();
  const open = list('todos').filter(t => !t.done).sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : 1);
  const ex = list('exams').filter(e => e.date && e.date >= td).sort((a, b) => a.date < b.date ? -1 : 1)[0] || null;
  const abi = getDoc('abi_summary');
  const logs = new Set(list('habit_logs').filter(l => l.date === td && l.done).map(l => l.habit));
  const habits = list('habits').filter(h => !h.archived).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map(h => ({ name: h.name, emoji: h.emoji || '✅', done: logs.has(h.id) }));
  const now = Date.now();
  return {
    generatedAt: new Date().toISOString(), date: td, source: 'app',
    events: events.filter(e => (e.allDay ? e.end > td : Date.parse(e.end) > now)).slice(0, 6).map(e => ({ title: e.title, start: e.start, end: e.end, allDay: e.allDay, location: e.location || null })),
    todos: { open: open.length, overdue: open.filter(t => t.due && t.due < td).length, dueToday: open.filter(t => t.due === td).length, items: open.slice(0, 8).map(t => ({ title: t.title, subject: t.subject || null, due: t.due || null, overdue: !!(t.due && t.due < td) })) },
    nextExam: ex ? { subject: ex.subject, date: ex.date, time: ex.time || null, topic: ex.topic || null, kind: ex.kind || 'Klausur', inDays: daysBetween(td, ex.date) } : null,
    grades: abi ? { abiNote: abi.note ?? null, punkte: abi.punkte ?? null, schnittPunkte: abi.schnittPunkte ?? null, vollstaendig: !!abi.complete } : null,
    habits: { done: habits.filter(h => h.done).length, total: habits.length, items: habits }
  };
}

/** Für das Windows-Widget: Daten und (optional) Endpunkt im Cache des Service Workers ablegen */
export async function publishWidgetData(events) {
  if (!('caches' in window)) return;
  try {
    const c = await caches.open('dash-widget');
    await c.put('./widget/local.json', new Response(JSON.stringify(localSummary(events)), { headers: { 'Content-Type': 'application/json' } }));
    const ep = ls.get('dash:widget:endpoint', '');
    if (ep) await c.put('./widget/endpoint', new Response(ep));
    else await c.delete('./widget/endpoint');
    navigator.serviceWorker?.controller?.postMessage({ type: 'widget-refresh' });
  } catch (e) { console.warn('Widget-Daten', e); }
}

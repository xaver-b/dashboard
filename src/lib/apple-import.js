// Einmalige Übernahme aus dem Apple-Kalender. Dort wird nur gelesen, nichts geändert oder gelöscht.
import { callFunction } from './supabase.js';
import { list, get, put, getDoc, putDoc } from './store.js';
import { ownCalendars } from './calendar.js';
import { parseIcs } from './cal-core.js';

export const importDone = () => getDoc('cal_import');
export const skipImport = () => putDoc('cal_import', { at: new Date().toISOString(), skipped: true });
/** Gibt zurück, was übernommen wurde. Zweimal ausführen schadet nicht: Vorhandenes bleibt, wie es ist. */
export async function importApple() {
  const r = await callFunction('caldav', { action: 'export' });
  // Klausuren und Ferien hat das Dashboard selbst, sie wären sonst doppelt
  const exams = new Set(list('exams').map(e => e.calHref).filter(Boolean)), cals = ownCalendars().map(c => ({ ...c })), used = new Map();
  let events = 0, birthdays = 0; const skipped = [];
  for (const c of r.calendars) {
    if (/ferien|feiertag|holiday/i.test(c.name)) { skipped.push(c.name); continue; }
    for (const it of r.items) {
      if (it.calendar !== c.href || exams.has(it.href)) continue;
      if (!used.has(c.href)) {
        let own = cals.find(x => x.name.toLowerCase() === c.name.toLowerCase());
        if (!own) cals.push(own = { id: 'a_' + (c.href.split('/').filter(Boolean).pop() || c.name).replace(/[^\w-]/g, '').slice(0, 60), name: c.name, color: c.color || '#2563eb' });
        used.set(c.href, own.id);
      }
      for (const { id, data } of parseIcs(it.ics, used.get(c.href))) if (!get('docs', id)) { put('docs', id, data); events++; }
    }
  }
  for (const b of r.birthdays) {
    const id = 'bd_' + (b.uid || b.name).replace(/[^\w@.-]+/g, '-').slice(0, 120);
    if (!get('docs', id)) { put('docs', id, { name: b.name, month: b.month, day: b.day, year: b.year }); birthdays++; }
  }
  if (used.size) putDoc('cal_list', cals);
  if (!r.failed.length) putDoc('cal_import', { at: new Date().toISOString(), events, birthdays });
  return { events, birthdays, skipped, failed: r.failed };
}

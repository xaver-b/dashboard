// Einmalige Übernahme aus dem Apple-Kalender. Dort wird nur gelesen, nichts geändert oder gelöscht.
import { callFunction } from './supabase.js';
import { list, get, put, remove, getDoc, putDoc } from './store.js';
import { ownCalendars } from './calendar.js';
import { parseIcs } from './cal-core.js';

export const importDone = () => getDoc('cal_import');
export const skipImport = () => putDoc('cal_import', { at: new Date().toISOString(), skipped: true });
/** Übernommene Einträge, die du seitdem nicht geändert hast (Geändertes zählt als deins) */
export const fromApple = () => list('docs').filter(d => d.src === 'apple' && /^(ev|bd)_/.test(d.id));
export function deleteFromApple() {
  const all = fromApple(); for (const d of all) remove('docs', d.id);
  // Leere Apple-Kalender verschwinden aus der Auswahl
  const used = new Set(list('docs').filter(d => d.id.startsWith('ev_')).map(d => d.cal)), cals = ownCalendars(), keep = cals.filter(c => !c.id.startsWith('a_') || used.has(c.id));
  if (keep.length !== cals.length) putDoc('cal_list', keep);
  return all.length;
}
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
        if (!own) cals.push(own = { id: 'a_' + (c.href.split('/').filter(Boolean).pop() || c.name).replace(/[^\w-]/g, '').slice(0, 60), name: c.name, color: c.color || '#3b82f6' });
        used.set(c.href, own.id);
      }
      for (const { id, data } of parseIcs(it.ics, used.get(c.href))) if (!get('docs', id)) { put('docs', id, { ...data, src: 'apple' }); events++; }
    }
  }
  for (const b of r.birthdays) {
    const id = 'bd_' + (b.uid || b.name).replace(/[^\w@.-]+/g, '-').slice(0, 120);
    if (!get('docs', id)) { put('docs', id, { name: b.name, month: b.month, day: b.day, year: b.year, src: 'apple' }); birthdays++; }
  }
  if (used.size) putDoc('cal_list', cals);
  if (!r.failed.length) putDoc('cal_import', { at: new Date().toISOString(), events, birthdays });
  return { events, birthdays, skipped, failed: r.failed };
}

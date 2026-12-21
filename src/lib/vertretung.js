// Vertretungsplan aus dem Schüler-Portal. Der Server (Edge Function "vertretung") holt ihn morgens und legt ihn
// als Dokument "vertretungen" ab; hier wird er gelesen, auf „meine Kurse“ gefiltert und für Kalender/Startseite aufbereitet.
import { getDoc, putDoc, sync } from './store.js';
import { callFunction } from './supabase.js';
import { today } from './util.js';

export const KIND = {
  entfall: { name: 'Entfall', color: '#d94f3d' },
  vertretung: { name: 'Vertretung', color: '#e08a1e' },
  info: { name: 'Hinweis', color: '#7d8590' }
};

export const vData = () => getDoc('vertretungen', null);
export const myCodes = () => { const c = getDoc('vertretung_kurse', []); return Array.isArray(c) ? c : []; };
export const setMyCodes = list => putDoc('vertretung_kurse', [...new Set(list.map(s => String(s).trim()).filter(Boolean))].sort());
const norm = s => String(s || '').trim().toLowerCase();
const real = s => { const v = String(s || '').trim(); return v && v !== '-' ? v : ''; };

/** entfall | vertretung | info (z. B. „Sondereinsatz Klausur“: Lehrer woanders eingesetzt, kein Ausfall für dich) */
export function kindOf(it) {
  const t = norm(it.text + ' ' + it.reason);
  if (/entf[aä]ll|entf[aä]llt|ausfall|frei/.test(t)) return 'entfall';
  if (real(it.vertr) || (real(it.vuf) && norm(it.vuf) !== norm(it.uf)) || /vertret|raum|tausch|verleg/.test(t)) return 'vertretung';
  return 'info';
}
export const hours = it => (it.hour == null ? '' : it.hourEnd && it.hourEnd > it.hour ? `${it.hour}.–${it.hourEnd}. Std.` : `${it.hour}. Std.`);
export const isMine = (it, codes = myCodes()) => { const s = new Set(codes.map(norm)); return s.has(norm(it.uf)) || (real(it.vuf) && s.has(norm(it.vuf))); };

/** Alle Einträge ab heute (optional nur ein Tag), sortiert nach Datum und Stunde. */
export function entries({ day = null, onlyMine = false } = {}) {
  const d = vData(); if (!d || !Array.isArray(d.items)) return [];
  const codes = myCodes(), t = today();
  return d.items.filter(it => it.date >= t && (!day || it.date === day) && (!onlyMine || isMine(it, codes)))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.hour ?? 0) - (b.hour ?? 0));
}

/** Eigene Entfälle/Vertretungen eines Tages als Kalender-Einträge (Info-Einträge bleiben draußen). */
export function calendarEvents(day, periodTimes, atTime) {
  if (!myCodes().length) return [];
  return entries({ day, onlyMine: true }).filter(it => it.hour != null && kindOf(it) !== 'info').map((it, i) => {
    const k = kindOf(it), T = periodTimes(), a = T[it.hour - 1], b = T[(it.hourEnd || it.hour) - 1] || a; if (!a) return null;
    const who = real(it.vertr);
    return { id: `sub-${day}-${it.hour}-${i}`, kind: 'vertretung', title: k === 'entfall' ? `Entfall ${it.uf}` : `Vertretung ${it.uf}${who ? ' · ' + who.replace(/\s*\(.*\)/, '') : ''}`,
      color: KIND[k].color, start: atTime(day, a[0]).toISOString(), end: atTime(day, b[1]).toISOString(), allDay: false, location: real(it.room), notes: it.text };
  }).filter(Boolean);
}

/** Server den Plan neu holen lassen und danach die Daten herunterladen. */
export async function refreshVertretung() {
  const r = await callFunction('vertretung', {});
  await sync();
  return r;
}

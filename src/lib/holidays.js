// Schulferien und Feiertage in Bayern (OpenHolidays API), 30 Tage im localStorage zwischengespeichert.
import { ls, isoDate, parseDate, addDays } from './util.js';
import { FERIEN, plusDays } from './cal-core.js';

const KEY = 'dash:holidays:v2';
ls.del('dash:holidays:v1');
const TTL = 30 * 864e5;
const BASE = 'https://openholidaysapi.org/';
const Q = 'countryIsoCode=DE&subdivisionCode=DE-BY&languageIsoCode=DE';
const listeners = new Set();
let data = null, loading = null;
let index = { school: new Map(), pub: new Map() };

const nameOf = h => (h.name?.find(n => n.language === 'DE') || h.name?.[0] || {}).text || 'Ferien';
const inBY = h => h.nationwide || (h.subdivisions || []).some(s => s.code === 'DE-BY');

function build() {
  index = { school: new Map(), pub: new Map() };
  if (!data) return;
  const add = (map, list) => {
    for (const h of list || []) {
      if (!h.startDate || !h.endDate) continue;
      let d = parseDate(h.startDate); const end = parseDate(h.endDate);
      for (let i = 0; d <= end && i < 120; i++, d = addDays(d, 1)) { const k = isoDate(d); map.set(k, map.has(k) ? map.get(k) + ' / ' + nameOf(h) : nameOf(h)); }
    }
  };
  add(index.school, data.school);
  add(index.pub, (data.pub || []).filter(inBY));
}
function load() { const c = ls.get(KEY, null); if (c && c.school && c.pub) { data = c; build(); } return c; }
load();

/** Lädt (falls nötig) die Daten; ruft danach die Abonnenten auf, damit sie neu zeichnen. */
export async function ensureHolidays() {
  const c = data || load();
  if (c && Date.now() - (c.at || 0) < TTL) return;
  if (loading) return loading;
  loading = (async () => {
    try {
      // Die Quelle liefert höchstens drei Jahre auf einmal
      const from = isoDate(addDays(new Date(), -90)), to = isoDate(addDays(new Date(), 1000)), qs = `?${Q}&validFrom=${from}&validTo=${to}`;
      const [s, p] = await Promise.all(['SchoolHolidays', 'PublicHolidays'].map(async n => {
        const r = await fetch(BASE + n + qs, { headers: { accept: 'application/json' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }));
      data = { at: Date.now(), from, to, school: s, pub: p };
      ls.set(KEY, data); build();
      listeners.forEach(fn => { try { fn(); } catch {} });
    } catch { /* offline oder Fehler: alter Cache bleibt, sonst werden Stunden einfach angezeigt */ }
    finally { loading = null; }
  })();
  return loading;
}
/** Ferien und Feiertage als ganztägige Termine */
export function holidayEvents(from, to) {
  if (!data) return [];
  const seen = new Set();
  return [...data.school, ...data.pub.filter(inBY)].filter(h => h.startDate && h.startDate <= to && h.endDate >= from && !seen.has(h.startDate + nameOf(h)) && seen.add(h.startDate + nameOf(h)))
    .map(h => ({ id: `ferien-${h.startDate}-${nameOf(h)}`, holiday: true, title: nameOf(h), calendar: FERIEN.href, allDay: true, start: h.startDate, end: plusDays(h.endDate, 1), location: '', notes: '' }));
}
export function onHolidaysChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** {holiday: 'Weihnachtsferien'|null, publicHoliday: 'Neujahr'|null} für einen Tag 'YYYY-MM-DD' */
export function dayInfo(day) { return { holiday: index.school.get(day) || null, publicHoliday: index.pub.get(day) || null }; }
export function isSchoolFree(day) { const i = dayInfo(day); return !!(i.holiday || i.publicHoliday); }

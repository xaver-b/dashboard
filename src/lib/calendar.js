// Dein eigener Kalender: Termine und Geburtstage liegen in "docs" und werden wie alles andere synchronisiert (auch offline).
// Dazu kommen Klausuren, Ferien, Formel 1 und Kalender per Link. Die Logik steht in cal-core.js.
import { list, get, getDoc, put, putDoc, remove } from './store.js';
import { ls, uid, isoDate, parseDate, addDays } from './util.js';
import { DEFAULT_CALS, BDAY, F1, FERIEN, CAL_PREFS, eventsFromDocs, examEvent, sortEvents, parseF1, toIcs, plusDays } from './cal-core.js';
import { holidayEvents } from './holidays.js';
import { pickColor, FIT_COLORS } from './cal-colors.js';
import { deliver } from './deliver.js';

for (const k of ['dash:cal:cache', 'dash:cal:list']) ls.del(k); // Reste der früheren Apple-Verbindung
export const calPrefs = () => ({ ...CAL_PREFS, ...getDoc('cal_prefs') });
export const setCalPrefs = p => putDoc('cal_prefs', { ...calPrefs(), ...p });
/** Eigene Kalender, in die man Termine eintragen kann */
const OLD = { privat: '#2563eb', schule: '#e5484d' }; // frühere Standardfarben, stehen noch in gespeicherten Listen
export const ownCalendars = () => { const l = getDoc('cal_list'); return Array.isArray(l) && l.length ? l.map(c => OLD[c.id] === c.color ? { ...c, color: DEFAULT_CALS.find(d => d.id === c.id).color } : c) : DEFAULT_CALS; };
export const subscriptions = () => list('docs').filter(d => d.id.startsWith('sub_')).sort((a, b) => (a.name < b.name ? -1 : 1));
/** Alle Kalender mit Name und Farbe */
const baseCalendars = () => [...ownCalendars().map(c => ({ href: c.id, name: c.name, color: c.color })), ...subscriptions().map(s => ({ href: s.id, name: s.name, color: s.color })), BDAY, F1, FERIEN];
export const allCalendars = () => baseCalendars().map(c => ({ ...c, color: pickColor(c.href, c.color) }));
/** Alles, was eine eigene Farbe haben kann: { key, name, color, std } */
export const colorList = () => [...baseCalendars().map(c => [c.href, c.name, c.color]), ...Object.entries(EXAM_CATS).map(([k, c]) => ['x_' + k, c.plural, c.color]), ['fit_training', 'Training', FIT_COLORS.fit_training], ['fit_sport', 'Sport', FIT_COLORS.fit_sport]]
  .map(([key, name, std]) => ({ key, name, std, color: pickColor(key, std) }));

/** Alle Termine zwischen zwei Tagen (inklusive). holidays = auch Ferien und Feiertage */
export function eventsBetween(fromDay, toDay, { holidays = false } = {}) {
  const ex = list('exams').filter(e => e.date >= fromDay && e.date <= toDay).map(e => ({ ...examEvent(e, examTitle(e)), color: examColor(e), cat: examCat(e) }));
  return sortEvents([...eventsFromDocs(list('docs'), fromDay, toDay), ...ex, ...(holidays && calPrefs().ferien ? holidayEvents(fromDay, toDay) : [])]);
}

/* ---------- Eintragen und ändern ---------- */
export const getEvent = id => get('docs', id);
export function saveEvent(id, data) { const k = id || 'ev_' + uid(); put('docs', k, data); return k; }
export function saveBirthday(id, data) { const k = id || 'bd_' + uid(); put('docs', k, data); return k; }
export const deleteEntry = id => remove('docs', id);
/** Aus einer Serie nur diesen einen Tag herausnehmen */
export function skipDay(id, day) { const e = getEvent(id); if (e) put('docs', id, { ...e, ex: [...new Set([...(e.ex || []), day])] }); }
/** Termin mit Datum und Uhrzeit vom Gerät. Ohne Uhrzeit ganztägig, ohne Ende eine Stunde. */
export function makeEvent({ title, cal, date, date2, time, end, location = '', notes = '' }) {
  const base = { title: title.trim(), cal: cal || ls.get('dash:cal:lastcal', '') || ownCalendars()[0].id, location: location.trim(), notes: notes.trim() };
  if (!ownCalendars().some(c => c.id === base.cal)) base.cal = ownCalendars()[0].id;
  if (!time) return { ...base, allDay: true, start: date, end: plusDays(date2 > date ? date2 : date, 1) };
  const at = (t, day = date) => { const [h, m] = t.split(':').map(Number), d = parseDate(day); d.setHours(h, m, 0, 0); return d; };
  const s = at(time), e = end ? at(end, date2 > date ? date2 : date) : new Date(+s + 36e5); if (e <= s) e.setDate(e.getDate() + 1);
  return { ...base, allDay: false, start: s.toISOString(), end: e.toISOString() };
}

/* ---------- Formel 1: einmal pro Woche nachsehen, ob sich etwas geändert hat ---------- */
const F1_AT = 'dash:f1:at', WEEK = 7 * 864e5;
export async function refreshF1(force = false) {
  if (calPrefs().f1 === 'off' || !navigator.onLine || (!force && getDoc('f1_data') && Date.now() - ls.get(F1_AT, 0) < WEEK)) return;
  const y = new Date().getFullYear(), years = {};
  await Promise.all([y, y + 1].map(async n => {
    try { const r = await fetch(`https://raw.githubusercontent.com/sportstimes/f1/main/_db/f1/${n}.json`); if (r.ok) years[n] = parseF1(await r.json()); } catch { /* offline: alter Stand bleibt */ }
  }));
  const old = getDoc('f1_data')?.years || {}, next = {};
  for (const n of [y, y + 1]) if (years[n] || old[n]) next[n] = years[n] || old[n];
  if (!Object.keys(years).length) return;
  ls.set(F1_AT, Date.now());
  if (JSON.stringify(next) !== JSON.stringify(old)) putDoc('f1_data', { years: next });
}

/** Eigene Termine, Geburtstage und Klausuren als Kalenderdatei. Gibt die Anzahl zurück, 0 = nichts da, -1 = abgebrochen */
export async function exportCalendar() {
  const docs = list('docs'), events = docs.filter(d => d.id.startsWith('ev_')), birthdays = docs.filter(d => d.id.startsWith('bd_')), exams = list('exams').filter(e => e.date).map(e => examEvent(e, examTitle(e)));
  const n = events.length + birthdays.length + exams.length; if (!n) return 0;
  return await deliver(`kalender-${isoDate(new Date())}.ics`, toIcs({ events, birthdays, exams, cals: ownCalendars() }), 'text/calendar') ? n : -1;
}

/** An welchen lokalen Tagen findet ein Termin statt? */
export function eventDays(e) {
  const days = [];
  if (e.allDay) {
    let d = parseDate(e.start); const end = parseDate(e.end);
    do { days.push(isoDate(d)); d = addDays(d, 1); } while (d < end && days.length < 60);
  } else {
    const s = new Date(e.start), en = new Date(Math.max(new Date(e.end) - 1, s));
    let d = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    while (d <= en && days.length < 60) { days.push(isoDate(d)); d = addDays(d, 1); }
  }
  return days;
}
export function eventsOn(events, day) {
  const from = parseDate(day), to = addDays(from, 1);
  const on = e => {
    if (e.allDay) return e.start === day || (e.start < day && e.end > day);
    const s = new Date(e.start); return s < to && new Date(Math.max(new Date(e.end) - 1, s)) >= from;
  };
  return events.filter(on).sort((a, b) => (b.allDay - a.allDay) || (a.start < b.start ? -1 : 1));
}

/** Lesbare Textfarbe (Weiß oder fast Schwarz) für einen farbigen Hintergrund (#hex, rgb(), hsl()). null = unbekannt. */
export function onColor(c) {
  const rgb = parseColor(c); if (!rgb) return null;
  const lin = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const L = .2126 * lin(rgb[0]) + .7152 * lin(rgb[1]) + .0722 * lin(rgb[2]);
  return L > .3 ? '#111111' : '#ffffff';
}
function parseColor(c) {
  const s = String(c || '').trim().toLowerCase();
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1]; if (h.length === 3 || h.length === 4) h = h.split('').map(x => x + x).join('');
    if (h.length < 6) return null;
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  }
  m = s.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/);
  if (m) return [+m[1], +m[2], +m[3]];
  m = s.match(/^hsla?\(\s*([\d.]+)(?:deg)?[ ,]+([\d.]+)%[ ,]+([\d.]+)%/);
  if (m) {
    const h = (+m[1] % 360) / 360, sa = +m[2] / 100, l = +m[3] / 100, q = l < .5 ? l * (1 + sa) : l + sa - l * sa, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return Math.round(255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p)); };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
  }
  return null;
}
/** CSS-Variablen für einen vollfarbigen Termin-Block: --c Hintergrund, --on Textfarbe */
export function colorVars(c) { const on = onColor(c); return `--c:${/^[#\w(),.%\s-]+$/.test(c || '') ? c : 'var(--accent)'}${on ? `;--on:${on}` : ''}`; }

/** Unauffälliges Grau für Unterricht / „Schule“ (folgt jedem Theme über Variablen) */
export const LESSON_VARS = '--c:color-mix(in srgb, var(--ink) 9%, var(--surface));--on:var(--ink-2)';
export const LESSON_DOT = 'var(--ink-3)';

/** Klausuren, Tests, Schultermine: Kategorien, Farben (nur im Dashboard) und Titel */
export const EXAM_CATS = {
  klausur: { name: 'Klausur', plural: 'Klausuren', color: '#e0337a' },
  test: { name: 'Test', plural: 'Tests', color: '#f472b6' },
  termin: { name: 'Schultermin', plural: 'Schultermine', color: '#c026d3' }
};
export const TEST_KINDS = ['Test', 'Ex', 'Kurzarbeit'];
export const KLAUSUR_KINDS = ['Schulaufgabe', 'Klausur', 'Abiturprüfung', 'Referat'];
export const examCat = e => (e && EXAM_CATS[e.cat] ? e.cat : e && TEST_KINDS.includes(e.kind) ? 'test' : 'klausur');
export const examColor = e => { const c = examCat(e); return pickColor('x_' + c, EXAM_CATS[c].color); };
export const examTitle = e => examCat(e) === 'termin' ? (e.title || e.subject || 'Schultermin') : `${e.kind || 'Klausur'} ${e.subject || ''}`.trim();

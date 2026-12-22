// Termine über die Edge Function "caldav" laden, mit Zwischenspeicher für offline.
import { callFunction } from './supabase.js';
import { ls, isoDate, parseDate, addDays } from './util.js';

const CACHE = 'dash:cal:cache';
const MAX_KEYS = 16;
const FRESH = 3 * 60e3; // so lange gelten geladene Termine als frisch (iCloud-Abruf dauert 1–2 s)
let staleBefore = 0;
/** Beim nächsten Anzeigen neu laden (Sync-Knopf) */
export const refreshEvents = () => { staleBefore = Date.now(); };
const isDemo = () => import.meta.env.DEV && new URLSearchParams(location.search).has('demo');

function cacheGet(key) { const c = ls.get(CACHE, {}) || {}; return c[key] || null; }
function cacheSet(key, val) {
  const c = ls.get(CACHE, {}) || {};
  c[key] = { ...val, at: Date.now() };
  const keys = Object.keys(c).sort((a, b) => c[b].at - c[a].at);
  for (const k of keys.slice(MAX_KEYS)) delete c[k];
  ls.set(CACHE, c);
}
export const cachedCalendars = () => ls.get('dash:cal:list', []) || [];

/** Lädt Termine zwischen zwei lokalen Tagen (inklusive). onUpdate wird mit Cache und danach mit frischen Daten aufgerufen. */
export async function loadEvents(fromDay, toDay, onUpdate) {
  const key = fromDay + '_' + toDay;
  const cached = cacheGet(key);
  if (cached && !cached.failed && cached.at > staleBefore && Date.now() - cached.at < FRESH) { onUpdate({ ...cached, fromCache: false }); return; }
  if (cached) onUpdate({ ...cached, fromCache: true });
  if (isDemo()) { onUpdate({ events: demoEvents(fromDay), calendars: [{ href: 'demo', name: 'Demo', color: '#2563eb' }], fromCache: false }); return; }
  if (!navigator.onLine) { onUpdate(cached ? { ...cached, fromCache: false, offline: true } : { events: [], calendars: cachedCalendars(), error: 'Offline – für diesen Zeitraum sind keine Termine gespeichert' }); return; }
  try {
    const from = parseDate(fromDay), to = addDays(parseDate(toDay), 1);
    const r = await callFunction('caldav', { action: 'events', from: from.toISOString(), to: to.toISOString() });
    // Einzelne Kalender nicht erreichbar: anzeigen, aber den vollständigen alten Stand nicht überschreiben
    if (r.failed?.length) { onUpdate({ ...(cached || { events: r.events, calendars: r.calendars }), error: `Gerade nicht geladen: ${r.failed.join(', ')}`, fromCache: false }); return; }
    cacheSet(key, { events: r.events, calendars: r.calendars });
    ls.set('dash:cal:list', r.calendars);
    onUpdate({ events: r.events, calendars: r.calendars, fromCache: false });
  } catch (e) {
    onUpdate({ ...(cached || { events: [], calendars: cachedCalendars() }), error: e.message, fromCache: !!cached });
  }
}
export function invalidateEvents() { ls.del(CACHE); }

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

function demoEvents(fromDay) {
  const d = parseDate(fromDay), mk = (off, h, dur, title) => { const s = addDays(d, off); s.setHours(h, 0, 0, 0); return { id: title + off, uid: title, href: '', calendar: 'demo', title, start: s.toISOString(), end: new Date(+s + dur * 36e5).toISOString(), allDay: false, location: '', notes: '' }; };
  return [mk(0, 8, 1, 'Mathe-Nachhilfe'), mk(1, 15, 2, 'Training'), mk(3, 18, 1, 'Geburtstag Oma'), mk(9, 10, 1, 'Zahnarzt')];
}

/** Lesbare Textfarbe (Weiß oder fast Schwarz) für einen farbigen Hintergrund (#hex, rgb(), hsl()). null = unbekannt. */
export function onColor(c) {
  const rgb = parseColor(c); if (!rgb) return null;
  const lin = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const L = .2126 * lin(rgb[0]) + .7152 * lin(rgb[1]) + .0722 * lin(rgb[2]);
  return L > .4 ? '#111111' : '#ffffff';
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
/** Farbe des Kalenders „Schule“ (Name enthält „schule“), sonst Rot */
export function schoolColor(calendars) { return ((calendars || []).find(c => c.href !== 'birthdays' && /schule/i.test(c.name || '')) || {}).color || '#e5484d'; }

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
export const examColor = e => EXAM_CATS[examCat(e)].color;
export const examTitle = e => examCat(e) === 'termin' ? (e.title || e.subject || 'Schultermin') : `${e.kind || 'Klausur'} ${e.subject || ''}`.trim();

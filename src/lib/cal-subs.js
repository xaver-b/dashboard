// Kalender per Link (iCal). Fremde Seiten lassen sich nicht direkt aus der App laden, deshalb holt sie die Server-Funktion "ical".
import { put, get, remove } from './store.js';
import { callFunction } from './supabase.js';
import { stable } from './merge.js';
import { subscriptions } from './calendar.js';
import { ls, uid } from './util.js';

const AT = 'dash:subs:at', DAY = 864e5;
export const COLORS = ['#7c3aed', '#0f766e', '#c2410c', '#be185d', '#4d7c0f', '#0369a1'];
const mark = id => ls.set(AT, { ...ls.get(AT, {}), [id]: Date.now() });
export const lastLoaded = id => ls.get(AT, {})?.[id] || null;
/** webcal://… und Links ohne https:// annehmen */
export function cleanUrl(s) {
  const t = String(s || '').trim().replace(/^(webcals?|http):\/\//i, 'https://');
  try { const u = new URL(/^https:\/\//i.test(t) ? t : 'https://' + t); return u.hostname.includes('.') ? u.href : null; } catch { return null; }
}
async function load(id, url) {
  const r = await callFunction('ical', { url });
  const key = 'subd_' + id.slice(4), old = get('docs', key);
  if (stable(old?.events) !== stable(r.events)) put('docs', key, { events: r.events });
  mark(id); return r;
}
export async function addSub(input, name) {
  const url = cleanUrl(input); if (!url) throw new Error('Das ist kein gültiger Link.');
  if (subscriptions().some(s => s.url === url)) throw new Error('Diesen Kalender hast du schon eingefügt.');
  const id = 'sub_' + uid(), r = await load(id, url), n = subscriptions().length;
  put('docs', id, { name: name.trim() || r.name || 'Kalender', url, color: COLORS[n % COLORS.length] });
  return r.events.length;
}
export function removeSub(id) { remove('docs', id); remove('docs', 'subd_' + id.slice(4)); }
export const refreshSub = id => load(id, get('docs', id).url);
/** Einmal am Tag nachsehen, ob es Neues gibt. Fehler stören nicht: der alte Stand bleibt. */
export async function refreshSubs() {
  if (!navigator.onLine) return;
  for (const s of subscriptions()) if (Date.now() - (lastLoaded(s.id) || 0) > DAY) await load(s.id, s.url).catch(e => console.warn('Kalender per Link', s.name, e));
}

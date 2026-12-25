export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Eingebettetes Foto (Data-URL) nur unverändert durchlassen, wenn es wirklich eins ist */
export const safeImg = s => (typeof s === 'string' && s.startsWith('data:image/') && !s.includes('"') ? s : '');
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
export const pad = n => String(n).padStart(2, '0');
export const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDate(new Date());
export const parseDate = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const startOfWeek = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; };
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 864e5);
export const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const wdIndex = d => (d.getDay() + 6) % 7; // Montag = 0
// toLocaleDateString baut jedes Mal einen neuen Formatierer (teuer in langen Listen). Die Abweichung zur Weltzeit gehört zum Schlüssel, falls das Gerät die Zeitzone wechselt.
const fmts = new Map();
export function fmtLocal(d, opt) {
  if (isNaN(d)) return 'Invalid Date';
  const k = JSON.stringify(opt) + d.getTimezoneOffset(); let f = fmts.get(k);
  if (!f) fmts.set(k, f = new Intl.DateTimeFormat('de-DE', opt));
  return f.format(d);
}
export const fmtDate = (s, opt = { weekday: 'short', day: 'numeric', month: 'short' }) => fmtLocal(parseDate(s), opt);
export const fmtTime = d => fmtLocal(d instanceof Date ? d : new Date(d), { hour: '2-digit', minute: '2-digit' });
export function relDay(s) {
  const n = daysBetween(today(), s);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n === -1) return 'gestern';
  if (n > 1 && n < 7) return fmtDate(s, { weekday: 'long' });
  if (n < 0) return `vor ${-n} Tagen`;
  return fmtDate(s);
}
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const ls = {
  get(k, def = null) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
export const dayOfYear = (d = new Date()) => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
export const compactMQ = matchMedia('(max-width: 767px), (max-height: 500px) and (pointer: coarse)');

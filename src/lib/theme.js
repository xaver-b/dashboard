// Themen: Hell, Warm, Schwarz (mit wählbarer Farbe) und Loft (Tag und Abend). Gilt pro Gerät.
import { blackPalette, validColor } from './black.js';
import { isDaylight } from './sun.js';
const KEY = 'dash:theme', COLOR = 'dash:accent', CSS = 'dash:accent:css', LOFT = 'dash:loft', TONE = 'dash:loft:tone';
const listeners = new Set(), root = document.documentElement, sysDark = matchMedia('(prefers-color-scheme: dark)');
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
export const THEMES = [['auto', 'Wie System'], ['light', 'Hell'], ['warm', 'Warm'], ['dark', 'Schwarz'], ['loft', 'Loft']];
// „Glas“ gibt es nicht mehr, Geräte mit dieser Einstellung bekommen Schwarz
export const getThemePref = () => { const p = read(KEY); return p === 'glass' ? 'dark' : THEMES.some(([k]) => k === p) ? p : 'auto'; };
export const getAccent = () => validColor(read(COLOR));
export const getLoft = () => (['day', 'eve'].includes(read(LOFT)) ? read(LOFT) : 'auto');
export const currentTheme = () => root.dataset.theme || 'light';
const META = { warm: '#332318', dark: '#000000', day: '#4b2f20', eve: '#1c110c' };
export function applyTheme() {
  const p = getThemePref(), t = p === 'auto' ? (sysDark.matches ? 'dark' : 'light') : p;
  const css = Object.entries(blackPalette(getAccent()).vars).map(([k, v]) => `${k}:${v}`).join(';'); write(CSS, css);
  root.style.cssText = t === 'dark' ? css : '';
  const tone = getLoft() === 'auto' ? (isDaylight() ? 'day' : 'eve') : getLoft(); write(TONE, tone);
  if (t === 'loft') root.dataset.tone = tone; else delete root.dataset.tone;
  root.dataset.theme = t;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.dataset.orig ||= m.getAttribute('content'); m.setAttribute('content', META[t === 'loft' ? tone : t] || m.dataset.orig); });
  listeners.forEach(f => f(t !== 'light'));
}
export function setThemePref(p) { write(KEY, p); applyTheme(); }
export function setAccent(c) { write(COLOR, validColor(c)); applyTheme(); }
export function setLoft(t) { write(LOFT, t); applyTheme(); }
export const onTheme = f => { listeners.add(f); return () => listeners.delete(f); };
sysDark.addEventListener?.('change', applyTheme);
// Loft wechselt bei Sonnenauf- und -untergang von selbst
const recheck = () => { if (!document.hidden && root.dataset.tone && getLoft() === 'auto' && root.dataset.tone !== (isDaylight() ? 'day' : 'eve')) applyTheme(); };
document.addEventListener('visibilitychange', recheck); setInterval(recheck, 60000);

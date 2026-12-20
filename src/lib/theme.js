import { ls } from './util.js';
const KEY = 'dash:theme';
const listeners = new Set();
export const getThemePref = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };
export const isDark = () => document.documentElement.dataset.theme === 'dark' || document.documentElement.dataset.theme === 'warm';
export const currentTheme = () => document.documentElement.dataset.theme || 'light';
const META_BG = { light: '#e9ebe6', warm: '#1c1510', dark: '#0d0e0d' };
export function applyTheme() {
  const p = getThemePref();
  const dark = p === 'dark' || (p === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const t = p === 'warm' ? 'warm' : dark ? 'dark' : 'light';
  const isDarkTheme = t !== 'light';
  document.documentElement.dataset.theme = t;
  // Warm: Statusleistenfarbe explizit setzen (die Meta-Tags in index.html folgen sonst nur dem System-Modus)
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
    if (!m.dataset.orig) m.dataset.orig = m.getAttribute('content');
    m.setAttribute('content', t === 'warm' ? META_BG.warm : m.dataset.orig);
  });
  listeners.forEach(f => f(isDarkTheme));
}
export function setThemePref(p) { try { localStorage.setItem(KEY, p); } catch {} applyTheme(); }
export const onTheme = f => { listeners.add(f); return () => listeners.delete(f); };
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
void ls;

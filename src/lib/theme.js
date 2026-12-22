import { glassPalette, validColor } from './glass.js';
const KEY = 'dash:theme', GLASS_KEY = 'dash:glass', GLASS_CSS = 'dash:glass:css';
const listeners = new Set();
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
export const getThemePref = () => read(KEY) || 'auto';
export const getGlassColor = () => validColor(read(GLASS_KEY));
export const currentTheme = () => document.documentElement.dataset.theme || 'light';
const root = document.documentElement;
const META_BG = { warm: '#1c1510' };
export function applyTheme() {
  const p = getThemePref();
  const dark = p === 'dark' || (p === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const t = p === 'warm' || p === 'glass' ? p : dark ? 'dark' : 'light';
  root.style.cssText = '';
  let meta = META_BG[t], isDarkTheme = t !== 'light';
  if (t === 'glass') {
    const g = glassPalette(getGlassColor()), css = Object.entries(g.vars).map(([k, v]) => `${k}:${v}`).join(';');
    root.style.cssText = css; write(GLASS_CSS, css); // index.html setzt das beim nächsten Start vor dem ersten Zeichnen
    meta = g.vars['--g-bg']; isDarkTheme = g.dark;
  }
  root.dataset.theme = t;
  // Warm und Glas: Statusleistenfarbe explizit setzen (die Meta-Tags in index.html folgen sonst nur dem System-Modus)
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
    if (!m.dataset.orig) m.dataset.orig = m.getAttribute('content');
    m.setAttribute('content', meta || m.dataset.orig);
  });
  listeners.forEach(f => f(isDarkTheme));
}
export function setThemePref(p) { write(KEY, p); applyTheme(); }
export function setGlassColor(c) { write(GLASS_KEY, validColor(c)); applyTheme(); }
export const onTheme = f => { listeners.add(f); return () => listeners.delete(f); };
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

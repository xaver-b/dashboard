import { ls } from './util.js';
const KEY = 'dash:theme';
const listeners = new Set();
export const getThemePref = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };
export const isDark = () => document.documentElement.dataset.theme === 'dark';
export function applyTheme() {
  const p = getThemePref();
  const dark = p === 'dark' || (p === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  listeners.forEach(f => f(dark));
}
export function setThemePref(p) { try { localStorage.setItem(KEY, p); } catch {} applyTheme(); }
export const onTheme = f => { listeners.add(f); return () => listeners.delete(f); };
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
void ls;

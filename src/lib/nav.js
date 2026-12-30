// Navigation: Linien-Icons (einfarbig, folgen currentColor), Beschriftungen und die Reihenfolge der Bereiche
import { getDoc } from './store.js';
import { area, areas, areaIcon } from './areas.js';

const s = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  heute: s('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
  kalender: s('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  todos: s('<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-4.8"/>'),
  stundenplan: s('<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M3.5 9.5h17M3.5 15h17M10 3.5v17"/>'),
  mehr: s('<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>'),
  abi: s('<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6 11.6V16c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-4.4M21.5 9.5V15"/>'),
  finanzen: s('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/>'),
  notizen: s('<path d="M6.5 3.5H15l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M14.5 3.5V8H19M8.5 12.5h7M8.5 16h5"/>'),
  habits: s('<path d="M12 20v-8"/><path d="M12 12c0-3.500-2.500-5.500-6-5.500 0 3.500 2.500 5.500 6 5.500zM12 14.500c0-3 2.200-4.800 5.500-4.800 0 3-2.200 4.800-5.500 4.800z"/>'),
  zukunft: s('<path d="m12 3 1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z"/><path d="M19 16v4M17 18h4"/>'),
  fitness: s('<path d="M8.500 12h7M6 7.500v9M8.500 6v12M15.500 6v12M18 7.500v9M3.500 10.500v3M20.500 10.500v3"/>'),
  einstellungen: s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  home: s('<path d="M4 11.200 12 4.500l8 6.700V19a1 1 0 0 1-1 1h-4.500v-5.500h-5V20H5a1 1 0 0 1-1-1z"/>'),
  mic: s('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  sync: s('<path d="M20 11a8 8 0 0 0-14.300-4.500L4 8.500M4 4v4.500h4.500M4 13a8 8 0 0 0 14.300 4.500l1.700-2M20 20v-4.500h-4.500"/>'),
  palette: s('<path d="M12 3.500a8.500 8.500 0 0 0 0 17c1.300 0 2-.9 2-1.900 0-1.300-1-1.600-1-2.700 0-1 .8-1.700 1.900-1.700h2A3.600 3.600 0 0 0 20.500 10.600C20.200 6.500 16.500 3.500 12 3.500z"/><circle cx="7.800" cy="11.500" r=".9"/><circle cx="11" cy="7.800" r=".9"/><circle cx="15.500" cy="8.800" r=".9"/>'),
  back: s('<path d="m14.500 5.500-6.500 6.500 6.500 6.500"/>'),
};
export const NAV_LABELS = { heute: 'Heute', kalender: 'Kalender', todos: 'To-dos', stundenplan: 'Stundenplan', abi: 'Abi', finanzen: 'Finanzen', habits: 'Journal', zukunft: 'Zukunft', fitness: 'Fitness', notizen: 'Notizen', einstellungen: 'Einstellungen' };
const DEFAULT = ['heute', 'kalender', 'todos', 'stundenplan', 'abi', 'finanzen', 'habits', 'zukunft', 'fitness', 'notizen'];
/** Eigene Reihenfolge (wird abgeglichen); was darin fehlt, kommt hinten dran */
export function navOrder() { const o = getDoc('nav_order'), all = [...DEFAULT, ...areas().map(a => a.id)]; return [...new Set([...(Array.isArray(o) ? o : []).filter(id => all.includes(id)), ...all])]; }
/** Name und Symbol, auch für eigene Bereiche */
export const navLabel = id => NAV_LABELS[id] || area(id)?.name || '';
export const navIcon = id => ICONS[id] || areaIcon(area(id));

/* ---------- Leiste am PC und iPad: Home fest oben, darunter Gruppen zum Aufklappen ----------
   Dokument nav_groups = [{ id, name, ids }], wird abgeglichen. Welche Gruppe zu ist, merkt sich jedes Gerät selbst. */
const SCHOOL = ['stundenplan', 'abi'];
export const cleanName = s => String(s ?? '').trim().slice(0, 24) || 'Gruppe';
export function navGroups() {
  const all = navOrder().filter(id => id !== 'heute'), saved = getDoc('nav_groups'), seen = new Set();
  if (!Array.isArray(saved) || !saved.length) return [{ id: 'privat', name: 'Privat', ids: all.filter(id => !SCHOOL.includes(id)) }, { id: 'schule', name: 'Schule', ids: all.filter(id => SCHOOL.includes(id)) }];
  const take = id => all.includes(id) && !seen.has(id) && seen.add(id);
  const G = saved.filter(g => g?.id).map(g => ({ id: String(g.id), name: cleanName(g.name), ids: (Array.isArray(g.ids) ? g.ids : []).filter(take) }));
  if (!G.length) return [{ id: 'privat', name: 'Privat', ids: all }];
  G[0].ids.push(...all.filter(take)); // kein Bereich geht verloren, auch keiner, den es beim Speichern noch nicht gab
  return G;
}

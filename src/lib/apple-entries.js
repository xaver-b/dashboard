// Einträge, die am Anfang einmal aus dem Apple-Kalender übernommen wurden. Eine Verbindung zu Apple gibt es nicht mehr.
import { list, remove, putDoc } from './store.js';
import { ownCalendars } from './calendar.js';

/** Übernommene Einträge, die du seitdem nicht geändert hast (Geändertes zählt als deins) */
export const fromApple = () => list('docs').filter(d => d.src === 'apple' && /^(ev|bd)_/.test(d.id));
export function deleteFromApple() {
  const all = fromApple(); for (const d of all) remove('docs', d.id);
  // Leere Apple-Kalender verschwinden aus der Auswahl
  const used = new Set(list('docs').filter(d => d.id.startsWith('ev_')).map(d => d.cal)), cals = ownCalendars(), keep = cals.filter(c => !c.id.startsWith('a_') || used.has(c.id));
  if (keep.length !== cals.length) putDoc('cal_list', keep);
  return all.length;
}

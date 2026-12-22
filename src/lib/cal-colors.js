// Selbst gewählte Farben für Kalender, Klausuren und Training. Gespeichert wird nur, was vom Standard abweicht: cal_colors { <kalender>: '#rrggbb' }
import { getDoc, putDoc } from './store.js';

const ok = c => /^#[0-9a-f]{6}$/i.test(c || '');
export const FIT_COLORS = { fit_training: '#22a06b', fit_sport: '#14b8a6' };
/** Gewählte Farbe oder der Standard */
export const pickColor = (key, std) => { const c = getDoc('cal_colors')?.[key]; return ok(c) ? c : std; };
/** color = null stellt den Standard wieder her */
export function setColor(key, color) {
  const all = { ...getDoc('cal_colors') };
  if (ok(color)) all[key] = color; else delete all[key];
  putDoc('cal_colors', all);
}
export const resetColors = () => putDoc('cal_colors', {});

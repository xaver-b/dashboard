import { getDoc, list } from './store.js';
/** Alle bekannten Fächer: aus dem Abi-Rechner, dem Stundenplan, Klausuren und To-dos */
export function subjects() {
  const s = new Set();
  const abi = getDoc('abi');
  (abi?.subs || []).forEach(x => x.name && s.add(x.name));
  list('lessons').forEach(x => x.subject && s.add(x.subject));
  list('exams').forEach(x => x.subject && s.add(x.subject));
  list('todos').forEach(x => x.subject && s.add(x.subject));
  return [...s].sort((a, b) => a.localeCompare(b, 'de'));
}
export const subjectList = id => `<datalist id="${id}">${subjects().map(x => `<option value="${x.replace(/"/g, '&quot;')}">`).join('')}</datalist>`;
/** Feste Farbe pro Fach */
export function subjectColor(name) {
  let h = 0; for (const c of String(name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 65% 50%)`;
}

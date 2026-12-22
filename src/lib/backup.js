// Backup als Datei sichern, einmal im Monat daran erinnern, fehlende Einträge zurückholen
import { today, daysBetween, isoDate, addDays } from './util.js';
import { exportAll, getDoc, putDoc, list } from './store.js';
import { deliver } from './deliver.js';

export async function saveBackup() {
  if (!(await deliver(`dashboard-backup-${today()}.json`, JSON.stringify(exportAll(), null, 2), 'application/json'))) return false;
  putDoc('backup', { at: today() }); return true;
}
export const lastBackup = () => getDoc('backup')?.at || null;
export const snoozeBackup = () => putDoc('backup', { ...getDoc('backup'), later: isoDate(addDays(new Date(), 7)) });
/** null = nichts zu tun, sonst Text für die Startseite */
export function backupHint() {
  const b = getDoc('backup') || {}, n = b.at ? daysBetween(b.at, today()) : null;
  if ((n != null && n < 30) || (b.later && b.later > today()) || list('docs').length + list('todos').length < 10) return null;
  return n == null ? 'Du hast noch kein Backup' : `Letztes Backup vor ${n} Tagen`;
}

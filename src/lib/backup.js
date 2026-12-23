// Backup als Datei sichern (Einstellungen → Backup). Zurückholen: importMissing in store.js
import { today } from './util.js';
import { exportAll, getDoc, putDoc } from './store.js';
import { deliver } from './deliver.js';

export async function saveBackup() {
  if (!(await deliver(`dashboard-backup-${today()}.json`, JSON.stringify(exportAll(), null, 2), 'application/json'))) return false;
  putDoc('backup', { at: today() }); return true;
}
export const lastBackup = () => getDoc('backup')?.at || null;

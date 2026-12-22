// Knopf „Aus Apple übernehmen“ (Kalender und Einstellungen)
import { sheet, toast, confirmBox } from '../lib/ui.js';
import { esc } from '../lib/util.js';
import { importApple, skipImport } from '../lib/apple-import.js';

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export async function runImport(btn) {
  if (!navigator.onLine) return toast('Dafür brauchst du Internet');
  btn.disabled = true; btn.textContent = 'Übernehme…';
  try {
    const r = await importApple();
    sheet(r.failed.length ? 'Fast fertig' : 'Übernommen', `<p>${many(r.events, 'Termin', 'Termine')} und ${many(r.birthdays, 'Geburtstag', 'Geburtstage')} sind jetzt in deinem eigenen Kalender.</p>
      ${r.skipped.length ? `<p class="small">Nicht kopiert: ${esc(r.skipped.join(', '))}. Ferien und Feiertage hat das Dashboard schon selbst.</p>` : ''}
      ${r.failed.length ? `<p class="err">Gerade nicht erreichbar: ${esc(r.failed.join(', '))}. Tippe später noch einmal auf „Jetzt übernehmen“, doppelt wird nichts.</p>` : ''}`);
  } catch (e) { toast('Hat nicht geklappt: ' + e.message); }
  if (btn.isConnected) { btn.disabled = false; btn.textContent = 'Jetzt übernehmen'; }
}
export async function dismissImport() { if (await confirmBox('Nichts übernehmen?', 'Dann startet dein eigener Kalender leer. In den Einstellungen kannst du es später noch nachholen.', 'Leer starten', false)) skipImport(); }

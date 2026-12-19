// Klausuren automatisch im iCloud-Kalender "Schule" eintragen, ändern und löschen.
// Die Klausur merkt sich den Termin über calHref. Ohne Internet wird calDirty gesetzt und später nachgeholt.
import { list, get, put, getDoc, putDoc } from './store.js';
import { callFunction } from './supabase.js';
import { cachedCalendars, invalidateEvents } from './calendar.js';
import { ls, today } from './util.js';

const isDemo = () => new URLSearchParams(location.search).has('demo');
const SCHOOL = /schule/i;

async function schoolCalendar() {
  let cals = cachedCalendars().filter(c => c.href !== 'birthdays');
  let cal = cals.find(c => SCHOOL.test(c.name));
  if (!cal) {
    cals = (await callFunction('caldav', { action: 'calendars' })).calendars || [];
    ls.set('dash:cal:list', cals);
    cal = cals.find(c => SCHOOL.test(c.name));
  }
  if (!cal) throw new Error('Kein iCloud-Kalender mit „Schule“ im Namen gefunden');
  return cal;
}

function eventFor(e, calHref) {
  const title = `${e.kind || 'Klausur'} ${e.subject || ''}`.trim();
  const notes = e.topic ? 'Stoff: ' + e.topic : '';
  if (!e.time) {
    const end = new Date(e.date + 'T12:00:00'); end.setDate(end.getDate() + 1);
    return { calendar: calHref, title, start: e.date, end: end.toISOString().slice(0, 10), allDay: true, location: e.room || '', notes };
  }
  const s = new Date(`${e.date}T${e.time}:00`);
  return { calendar: calHref, title, start: s.toISOString(), end: new Date(+s + 90 * 60e3).toISOString(), allDay: false, location: e.room || '', notes };
}

let running = Promise.resolve();
/** Eine Klausur mit dem Kalender abgleichen (anlegen oder ändern). Läuft nacheinander, nie doppelt. */
export function syncExam(id) {
  running = running.then(() => doSync(id)).catch(err => console.warn('Klausur → Kalender', err));
  return running;
}
async function doSync(id) {
  const e = get('exams', id);
  if (!e || !e.date || isDemo()) return;
  if (!navigator.onLine) { if (!e.calDirty) put('exams', id, { ...e, calDirty: true }); return; }
  const cal = await schoolCalendar();
  const ev = eventFor(e, cal.href);
  let href = e.calHref;
  if (href) {
    try { await callFunction('caldav', { action: 'update', href, event: ev }); }
    catch (err) { if (/nicht gefunden|404/i.test(err.message)) href = null; else throw err; }
  }
  if (!href) href = (await callFunction('caldav', { action: 'create', event: ev })).href;
  const now = get('exams', id); if (!now) return;
  put('exams', id, { ...now, calHref: href, calDirty: false });
  invalidateEvents();
}

// Offene Löschungen (z. B. offline gelöscht) werden synchronisiert gemerkt und später nachgeholt.
const DEL_KEY = 'exam_cal_deletes';
/** hrefs von iCloud-Terminen gelöschter Klausuren, die noch entfernt werden müssen */
export const pendingExamDeletes = () => getDoc(DEL_KEY, []) || [];
const setDeletes = arr => putDoc(DEL_KEY, [...new Set(arr)]);

/** Klausur gelöscht → Termin entfernen (sofort, sonst später) */
export async function unsyncExam(exam) {
  if (!exam?.calHref || isDemo()) return;
  setDeletes([...pendingExamDeletes(), exam.calHref]);
  await flushDeletes();
}
async function flushDeletes() {
  if (!navigator.onLine) return;
  for (const href of pendingExamDeletes()) {
    try {
      await callFunction('caldav', { action: 'delete', href });
    } catch (err) {
      // "Ungültig"/"nicht gelöscht werden" = nie wieder versuchen; Netzfehler = später nochmal
      if (!/ungültig|kann nicht/i.test(err.message)) { console.warn('Klausur-Termin löschen', err); continue; }
    }
    setDeletes(pendingExamDeletes().filter(h => h !== href));
    invalidateEvents();
  }
}

/** Alle künftigen Klausuren ohne Termin (oder mit offener Änderung) nachtragen, offene Löschungen nachholen */
export function syncPendingExams() {
  if (isDemo() || !navigator.onLine) return;
  flushDeletes();
  for (const e of list('exams')) if (e.date && e.date >= today() && (!e.calHref || e.calDirty)) syncExam(e.id);
}

// Sobald das Internet zurück ist: Offenes nachholen
if (typeof window !== 'undefined') window.addEventListener('online', () => setTimeout(syncPendingExams, 2000));

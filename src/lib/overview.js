// Kurzer Live-Text und Zahl für jeden Bereich (Handy-Liste). Rechnet nur mit Daten, die schon auf dem Gerät liegen.
import { today, isoDate, addDays, fmtTime, fmtDate, wdIndex, daysBetween } from './util.js';
import { list, get, getDoc } from './store.js';
import { eventsBetween, examCat, examTitle } from './calendar.js';
import { isSchoolFree } from './holidays.js';
import { vEntriesToday } from './vertretung.js';
import { finBalance } from './finance.js';
import { balanceHidden } from './balance-eye.js';
import { fitState } from './fitness-data.js';
import { nextTraining } from './fitness.js';
import * as news from './news.js';
import { upcomingExams, lessonsOn, periodTimes } from '../modules/schedule.js';
import { habitsActive, isDone } from '../modules/habits.js';

const dayName = d => { const n = daysBetween(today(), d); return n === 0 ? 'Heute' : n === 1 ? 'Morgen' : fmtDate(d, { weekday: 'long' }); };
function nextLesson() {
  const wd = wdIndex(new Date()); if (wd > 4 || isSchoolFree(today())) return null;
  const now = fmtTime(new Date()), T = periodTimes();
  for (const l of lessonsOn(wd)) { const t = T[l.period - 1]?.[0]; if (t && t > now) return { t, l }; }
  return null;
}
const INFO = {
  heute() { const n = nextLesson(); return { text: n ? `${n.l.subject || 'Unterricht'} um ${n.t}` : fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'long' }) }; },
  kalender() {
    const now = Date.now(), e = eventsBetween(today(), isoDate(addDays(new Date(), 7))).filter(x => !x.exam && (x.allDay || Date.parse(x.end) > now)).sort((a, b) => String(a.start) < String(b.start) ? -1 : 1)[0];
    if (!e) return { text: 'Diese Woche keine Termine' };
    const day = e.allDay ? String(e.start).slice(0, 10) : isoDate(new Date(e.start));
    return { text: `${day < today() ? 'Heute' : dayName(day)}${e.allDay ? '' : ' ' + fmtTime(e.start)}: ${e.title}` };
  },
  todos() {
    const open = list('todos').filter(t => !t.done), due = open.filter(t => t.due && t.due <= today()).sort((a, b) => (a.due < b.due ? -1 : 1));
    return { text: due[0]?.title || (open.length ? `${open.length} offen, heute nichts fällig` : 'Alles erledigt'), n: due.length };
  },
  stundenplan() {
    const n = vEntriesToday(), x = upcomingExams().find(e => examCat(e) !== 'termin');
    if (n) return { text: n === 1 ? '1 Vertretung heute' : `${n} Vertretungen heute`, n };
    return { text: x ? `${examTitle(x)}, ${dayName(x.date) === 'Heute' || dayName(x.date) === 'Morgen' ? dayName(x.date).toLowerCase() : `in ${daysBetween(today(), x.date)} Tagen`}` : 'Keine Klausur eingetragen' };
  },
  abi() { const a = getDoc('abi_summary'); return { text: Number.isFinite(a?.note) ? `Schnitt ${a.note.toFixed(1).replace('.', ',')}` : 'Noch keine Noten' }; },
  finanzen() { const b = finBalance(getDoc('finanzen')); return { text: b == null ? 'Noch nicht eingerichtet' : balanceHidden() ? 'Kontostand ausgeblendet' : 'Kontostand ' + new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(b) }; },
  habits() {
    const H = habitsActive(), d = H.filter(h => isDone(h.id, today())).length, r = get('journal', today())?.rating;
    return { text: [H.length ? `${d} von ${H.length} Habits` : '', r ? `Tag ${r} von 10` : 'Tag noch nicht bewertet'].filter(Boolean).join(', ') };
  },
  zukunft() { const b = list('docs').filter(d => d.id.startsWith('zk_b_')); return { text: b.length ? `${b.filter(d => d.done).length} von ${b.length} erlebt` : 'Vision Board und Bucketlist' }; },
  fitness() { const s = fitState(); if (!s.versions.length) return { text: 'Trainingsplan einrichten' }; const n = nextTraining(s); return { text: n ? `${dayName(n.day)} ${n.training.time}: ${n.training.title}` : 'Kein Training geplant' }; },
  notizen() { const n = list('notes').sort((a, b) => ((b.updated || b.created || '') < (a.updated || a.created || '') ? -1 : 1))[0]; return { text: n ? (n.title || '').trim() || 'Notiz ohne Titel' : 'Noch keine Notizen' }; },
  news() { return { text: news.topics()[0]?.title || 'Themen der Tagesschau' }; },
};
export function overview(id) { try { return INFO[id]?.() || { text: '' }; } catch (e) { console.error(e); return { text: '' }; } }

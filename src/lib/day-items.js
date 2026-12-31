// Unterricht, Termine, Klausuren, Training und Sport eines Tages in einer Liste (Startseite am iPhone).
import { isoDate, addDays, wdIndex } from './util.js';
import { list, getDoc } from './store.js';
import { eventsBetween, eventsOn, allCalendars, examTitle, examColor, colorList } from './calendar.js';
import { isSchoolFree } from './holidays.js';
import { entries, myCodes, kindOf, KIND, hours } from './vertretung.js';
import { fitState } from './fitness-data.js';
import { daySlot } from './fitness.js';
import { lessonsOn, periodTimes } from '../modules/schedule.js';

const at = (day, t) => new Date(`${day}T${t}:00`), nice = it => [hours(it), KIND[kindOf(it)].name, it.room && it.room !== '-' && 'Raum ' + it.room].filter(Boolean).join(' ');
/** Eigene Vertretungen eines Tages; ohne ausgewählte Kurse keine, sonst stünden fremde da */
export const changes = day => (myCodes().length ? entries({ day, onlyMine: true }).filter(it => kindOf(it) !== 'info') : []);
/** Fach zu einem Eintrag, sonst das Kurskürzel */
export const subjectOf = it => lessonsOn(wdIndex(new Date(it.date + 'T12:00'))).find(l => it.hour >= +l.period && it.hour < +l.period + (+l.len || 1))?.subject || it.uf || 'Unterricht';

/** Unterricht eines Tages. Stunden, die komplett entfallen, fehlen; andere Änderungen stehen in note. */
function lessons(day) {
  const wd = wdIndex(new Date(day + 'T12:00')); if (wd > 4 || isSchoolFree(day)) return [];
  const T = periodTimes(), ch = changes(day), hits = (it, h) => h >= it.hour && h <= (it.hourEnd || it.hour);
  return lessonsOn(wd).flatMap(l => {
    const len = l.len || 1, hs = Array.from({ length: len }, (_, i) => +l.period + i), a = T[l.period - 1], b = T[l.period + len - 2] || a; if (!a?.[0] || !b?.[1]) return [];
    const mine = ch.filter(it => hs.some(h => hits(it, h))), off = mine.filter(it => kindOf(it) === 'entfall');
    if (hs.every(h => off.some(it => hits(it, h)))) return [];
    return [{ kind: 'lesson', s: at(day, a[0]), e: at(day, b[1]), title: l.subject || 'Unterricht', sub: [len > 1 ? `${l.period}. bis ${hs.at(-1)}. Stunde` : `${l.period}. Stunde`, l.room && 'Raum ' + l.room].filter(Boolean).join(', '), note: mine.map(nice).join('; '), href: mine.length ? '#/stundenplan?tab=vertretungen' : '#/stundenplan' }];
  });
}
/** Termine, Klausuren, Training und Sport eines Tages */
function others(day) {
  const cals = allCalendars(), names = Object.fromEntries(cals.map(c => [c.href, c.name])), cols = Object.fromEntries(cals.map(c => [c.href, c.color])), fit = k => colorList().find(c => c.key === k)?.color, school = e => /schule/i.test(names[e.calendar] || '') && String(e.title || '').trim().toLowerCase() === 'schule';
  const out = eventsOn(eventsBetween(day, isoDate(addDays(new Date(day + 'T12:00'), 1))), day).filter(e => !e.exam && !school(e))
    .map(e => ({ kind: 'event', color: e.color || cols[e.calendar], all: !!e.allDay, s: e.allDay ? at(day, '00:00') : new Date(e.start), e: e.allDay ? at(day, '23:59') : new Date(e.end), title: e.title, sub: e.location || '', href: `#/kalender?v=tag&d=${day}` }));
  for (const x of list('exams').filter(x => x.date === day)) { const s = at(day, x.time || '00:00'); out.push({ kind: 'exam', color: examColor(x), all: !x.time, s, e: x.time ? new Date(+s + 90 * 60e3) : at(day, '23:59'), title: examTitle(x), sub: x.room || '', href: '#/stundenplan?tab=klausuren' }); }
  const st = fitState();
  if (st.versions.length || st.changes.length) {
    const f = daySlot(st, day), add = (title, t, dur, k) => { const s = at(day, t || '17:00'); out.push({ kind: 'sport', color: fit(k), s, e: new Date(+s + (dur || 60) * 60e3), title, sub: `${dur || 60} Minuten`, href: '#/fitness' }); };
    if (!f.sick) for (const x of f.sports) if (!x.off && !x.done) add(x.name, x.time, x.dur, 'fit_sport');
    if (f.training && st.logs?.[day]?.status !== 'fertig') add(f.training.title, f.training.time, f.training.dur, 'fit_training');
  }
  return out;
}
/** Alles an einem Tag: { kind, all, s, e, title, sub, href, color } */
export const dayItems = day => [...lessons(day), ...others(day)].sort((a, b) => (!!b.all - !!a.all) || a.s - b.s);

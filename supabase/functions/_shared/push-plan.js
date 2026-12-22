// Wann kommt welche Benachrichtigung und was steht drin? Reine Logik (kein Netz, kein Speicher), geprüft in src/lib/push.test.mjs.
//   07:00 Vertretungsplan für heute (nur wenn heute Schule ist)
//   18:00 Vertretungsplan für morgen (nur wenn morgen Schule ist)
//   20:30 Themen der 20-Uhr-Tagesschau (Text in news.js)
//   To-do zur eingestellten Uhrzeit am Fälligkeitstag        Training und Sport kurz vor Beginn
import { stateFrom, daySlot, shiftDay, weekday } from '../../../src/lib/fitness.js';
import { kindOf, hours, isMine, real } from '../../../src/lib/vertretung-core.js';

export const PREFS = { evening: true, planMorning: true, todos: true, training: true, newsDay: true, lead: 15 };
export const MORNING = 7 * 60, EVENING = 18 * 60, NEWS_DAY = 20 * 60 + 30;
const LATE = 30; // so viele Minuten wird nachgeholt, falls der Server zur genauen Minute nicht erreichbar war
export const toMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const inLate = (now, at, late = LATE) => at != null && now >= at && now < at + late;

/** Was ist jetzt dran? now = { day, min } in deutscher Zeit; todos = offene, heute fällige mit Uhrzeit; fit = Fitness-Dokumente */
export function dueNow({ now, prefs = {}, todos = [], fit = [] }) {
  const p = { ...PREFS, ...prefs }, out = [];
  if (p.planMorning && inLate(now.min, MORNING)) out.push({ key: 'morgen:' + now.day, type: 'planMorning' });
  if (p.evening && inLate(now.min, EVENING)) out.push({ key: 'abend:' + now.day, type: 'evening' });
  // Die Themenliste erscheint meistens genau um 20:30. Fehlt sie noch, wird jede Minute nachgesehen, höchstens bis 22 Uhr.
  if (p.newsDay && inLate(now.min, NEWS_DAY, 90)) out.push({ key: 'newstag:' + now.day, type: 'newsDay' });
  if (p.todos) for (const t of todos) if (!t.done && t.due === now.day && inLate(now.min, toMin(t.time))) {
    out.push({ key: `todo:${t.id}:${t.due}:${t.time}`, type: 'msg', ttl: 6 * 3600, msg: { title: t.title, body: [t.kind === 'ha' ? 'Hausaufgabe' : 'To-do', t.subject, `heute ${t.time} Uhr`].filter(Boolean).join(' · '), url: '#/todos', tag: 'todo-' + t.id } });
  }
  if (p.training) for (const x of trainings(fit, now.day)) {
    const at = toMin(x.time), left = at - now.min;
    if (at != null && left > 0 && left <= p.lead) out.push({ key: `sport:${now.day}:${x.id}:${x.time}`, type: 'msg', ttl: left * 60, msg: { title: `${x.name} um ${x.time} Uhr`, body: `Geht in ${left} ${left === 1 ? 'Minute' : 'Minuten'} los · ${x.dur} Min.`, url: '#/fitness', tag: 'sport-' + x.id } });
  }
  return out;
}
/** Training und Sport eines Tages, ohne Ausgefallenes, Begonnenes und Erledigtes */
export function trainings(fit, day) {
  const st = stateFrom(fit, day); if (!st.versions.length && !st.changes.length) return [];
  const s = daySlot(st, day), out = s.sports.filter(x => !x.off && !x.done).map(x => ({ id: x.id, name: x.name, time: x.time || '17:00', dur: x.dur || 60 }));
  if (s.training && !s.training.log) out.push({ id: 'plan', name: 'Training: ' + s.training.title, time: s.training.time, dur: s.training.dur });
  return out.sort((a, b) => toMin(a.time) - toMin(b.time));
}

const lessonsOn = (lessons, day) => lessons.filter(l => +l.day === weekday(day)).sort((a, b) => a.period - b.period);
/** Schultag? Nicht am Wochenende, nicht in den Ferien, und im Stundenplan steht etwas (leerer Stundenplan: Mo–Fr). */
export const isSchoolDay = (day, { lessons = [], free = [] }) => weekday(day) < 5 && !free.some(f => f.from <= day && day <= f.to) && (!lessons.length || lessonsOn(lessons, day).length > 0);

/** Eigene Änderungen eines Tages als Zeilen, Entfall zuerst */
export function planLines(day, { items = [], codes = [], lessons = [] }) {
  const L = lessonsOn(lessons, day), rows = items.filter(it => it.date === day && isMine(it, codes) && kindOf(it) !== 'info');
  const rank = it => (kindOf(it) === 'entfall' ? 0 : 1);
  const text = rows.sort((a, b) => rank(a) - rank(b) || (a.hour ?? 0) - (b.hour ?? 0)).map(it => {
    const l = L.find(x => it.hour >= +x.period && it.hour < +x.period + (+x.len || 1)), name = l ? `${l.subject} (${it.uf})` : it.uf;
    const head = [hours(it), name].filter(Boolean).join(' ');
    if (kindOf(it) === 'entfall') return `${head} entfällt`;
    const who = real(it.vertr).replace(/\s*\(.*\)/, ''), same = real(it.vertr) === real(it.abs);
    return `${head}: ${[who && !same ? 'Vertretung ' + who : real(it.text) || 'Änderung', real(it.room) && 'Raum ' + it.room].filter(Boolean).join(', ')}`;
  });
  return [...new Set(text)];
}
/** Hinweis, wenn der Plan gerade nicht frisch geholt werden konnte */
const stale = (fetched, nowMs) => (!fetched ? 'Der Vertretungsplan konnte nicht geladen werden.' : nowMs - Date.parse(fetched) > 90 * 60e3
  ? `Achtung, Stand: ${new Date(fetched).toLocaleString('de-DE', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })} Uhr` : '');

export function eveningMsg(day, d) {
  const next = shiftDay(day, 1); if (!isSchoolDay(next, d)) return null;
  return planMsg('Vertretungsplan morgen', next, d);
}
export function morningMsg(day, d) {
  if (!isSchoolDay(day, d)) return null;
  return { ...planMsg('Vertretungsplan heute', day, d), tag: 'plan-heute-' + day }; // eigene Kennung, sonst ersetzt sie die vom Vorabend ohne Ton
}
function planMsg(title, day, d) {
  const old = stale(d.fetched, d.nowMs), base = { title, url: '#/stundenplan?tab=vertretungen', tag: 'plan-' + day };
  if (!d.codes.length) return { ...base, body: 'Wähle im Stundenplan unter „Vertretungen“ zuerst deine Kurse aus.' };
  const lines = d.fetched ? planLines(day, d) : [];
  return { ...base, body: [...(lines.length ? lines : d.fetched ? ['Für deine Kurse ist nichts eingetragen.'] : []), old].filter(Boolean).join('\n') };
}

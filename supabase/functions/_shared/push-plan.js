// Wann kommt welche Benachrichtigung und was steht drin? Reine Logik (kein Netz, kein Speicher), geprüft in src/lib/push.test.mjs.
//   07:00 Tagesüberblick, an Schultagen dazu der Vertretungsplan für heute
//   18:00 Vertretungsplan für morgen (nur wenn morgen Schule ist)
//   18:00 neueste „tagesschau in 100 Sekunden“, 21:00 Themen des Tages (Texte in news.js)
//   To-do zur eingestellten Uhrzeit am Fälligkeitstag        Training und Sport kurz vor Beginn
import { stateFrom, daySlot, shiftDay, weekday } from '../../../src/lib/fitness.js';
import { kindOf, hours, isMine, real } from '../../../src/lib/vertretung-core.js';
import { wmo } from '../../../src/lib/wmo.js';

export const PREFS = { morning: true, evening: true, todos: true, training: true, news100: true, newsDay: true, lead: 15 };
export const MORNING = 7 * 60, EVENING = 18 * 60, NEWS_DAY = 21 * 60;
const LATE = 30; // so viele Minuten wird nachgeholt, falls der Server zur genauen Minute nicht erreichbar war
export const toMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const inLate = (now, at) => at != null && now >= at && now < at + LATE;
const dateText = day => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); };

/** Was ist jetzt dran? now = { day, min } in deutscher Zeit; todos = offene, heute fällige mit Uhrzeit; fit = Fitness-Dokumente */
export function dueNow({ now, prefs = {}, todos = [], fit = [] }) {
  const p = { ...PREFS, ...prefs }, out = [];
  if (p.morning && inLate(now.min, MORNING)) out.push({ key: 'morgen:' + now.day, type: 'morning' });
  if (p.evening && inLate(now.min, EVENING)) out.push({ key: 'abend:' + now.day, type: 'evening' });
  if (p.news100 && inLate(now.min, EVENING)) out.push({ key: 'news100:' + now.day, type: 'news100' });
  // Die Themenliste kommt erst nach der 20-Uhr-Sendung. Fehlt sie noch, wird 20 Minuten lang gewartet, danach kommen die Schlagzeilen.
  if (p.newsDay && inLate(now.min, NEWS_DAY)) out.push({ key: 'newstag:' + now.day, type: 'newsDay', last: now.min >= NEWS_DAY + 20 });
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
function planMsg(title, day, d) {
  const old = stale(d.fetched, d.nowMs), base = { title, url: '#/stundenplan?tab=vertretungen', tag: 'plan-' + day };
  if (!d.codes.length) return { ...base, body: 'Wähle im Stundenplan unter „Vertretungen“ zuerst deine Kurse aus.' };
  const lines = d.fetched ? planLines(day, d) : [];
  return { ...base, body: [...(lines.length ? lines : d.fetched ? ['Für deine Kurse ist nichts eingetragen.'] : []), old].filter(Boolean).join('\n') };
}

const tm = iso => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
const dayOf = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });
const some = (list, n) => list.slice(0, n).join(', ') + (list.length > n ? ` und ${list.length - n} weitere` : '');
/** 7 Uhr: eine oder zwei Nachrichten (Vertretungsplan nur, wenn sich heute etwas ändert; sonst steht es im Überblick) */
export function morningMsgs(day, d) {
  const out = [], lines = [], school = isSchoolDay(day, d);
  const w = d.weather;
  if (w) lines.push(`${wmo(w.code)[0]} ${wmo(w.code)[1]}, ${Math.round(w.min)} bis ${Math.round(w.max)} Grad${w.rain >= 30 ? `, Regen ${w.rain} %` : ''}`);
  if (school) {
    const L = lessonsOn(d.lessons, day), T = d.times, last = L.reduce((m, l) => Math.max(m, +l.period + (+l.len || 1) - 1), 0);
    const a = L.length && T[L[0].period - 1], b = L.length && T[last - 1];
    const plan = planMsg('Vertretungsplan heute', day, d), changes = d.codes.length && d.fetched ? planLines(day, d).length : 0;
    if (changes) out.push(plan);
    const note = changes ? `${changes} ${changes === 1 ? 'Änderung' : 'Änderungen'} im Plan` : plan.body.replace('Für deine Kurse ist nichts eingetragen.', 'keine Vertretungen').replace(/\n/g, '. ');
    lines.push([a && b ? `Schule ${a[0]} bis ${b[1]}` : 'Schule', note].filter(Boolean).join(' · '));
  }
  const exams = d.exams.filter(e => e.date === day);
  for (const e of exams) lines.push((e.cat === 'termin' ? e.title || e.subject || 'Schultermin' : `${e.kind || 'Klausur'} ${e.subject || ''}`.trim()) + (e.time ? ` um ${e.time}` : ''));
  const ex = new Set(d.exams.map(e => e.calHref).filter(Boolean));
  const ev = d.events.filter(e => !(e.href && ex.has(e.href)) && (e.allDay ? e.start <= day && day < e.end : dayOf(e.start) === day));
  ev.sort((a, b) => (a.allDay === b.allDay ? (a.start < b.start ? -1 : 1) : a.allDay ? -1 : 1));
  if (ev.length) lines.push(some(ev.map(e => (e.allDay ? e.title : `${tm(e.start)} ${e.title}`)), 4));
  const sport = trainings(d.fit, day); if (sport.length) lines.push(sport.map(x => `${x.time} ${x.name}`).join(', '));
  const due = d.todos.filter(t => !t.done && t.due === day), over = d.todos.filter(t => !t.done && t.due && t.due < day);
  if (due.length) lines.push(`Fällig: ${some(due.map(t => (t.time ? `${t.title} (${t.time})` : t.title)), 3)}`);
  if (over.length) lines.push(`${over.length} ${over.length === 1 ? 'To-do' : 'To-dos'} überfällig`);
  if (d.calendarError) lines.push('iCloud-Kalender gerade nicht erreichbar');
  out.push({ title: `Dein Tag: ${dateText(day)}`, body: lines.join('\n') || 'Heute steht nichts an.', url: '#/heute', tag: 'tag-' + day });
  return out;
}

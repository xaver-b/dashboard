// Wiederholte To-dos: Beim Abhaken entsteht das nächste. Reine Rechnung mit Tagen als 'JJJJ-MM-TT'.
export const REPEAT = { day: 'Jeden Tag', work: 'Montag bis Freitag', week: 'Jede Woche', week2: 'Alle zwei Wochen', month: 'Jeden Monat', year: 'Jedes Jahr' };
export const repeatShort = { day: 'täglich', work: 'Mo bis Fr', week: 'wöchentlich', week2: 'alle 2 Wochen', month: 'monatlich', year: 'jährlich' };

const DAY = 864e5, ms = s => Date.parse(s + 'T00:00:00Z'), iso = t => new Date(t).toISOString().slice(0, 10);
/** Der nächste Tag nach `due`. repDay = gewünschter Tag im Monat, damit der 31. nach dem Februar wieder der 31. wird */
export function stepDay(due, rep, repDay = +due.slice(8)) {
  if (rep === 'day') return iso(ms(due) + DAY);
  if (rep === 'week') return iso(ms(due) + 7 * DAY);
  if (rep === 'week2') return iso(ms(due) + 14 * DAY);
  if (rep === 'work') { let t = ms(due) + DAY; while ([0, 6].includes(new Date(t).getUTCDay())) t += DAY; return iso(t); }
  const [y, m] = due.split('-').map(Number), first = new Date(Date.UTC(rep === 'year' ? y + 1 : y, rep === 'year' ? m - 1 : m, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return iso(first.getTime() + (Math.min(repDay, last) - 1) * DAY);
}
/** Nächster Termin nach `due`, der nicht schon vorbei ist: Verpasstes wird übersprungen, heute zählt noch */
export function nextDue({ due, rep, repDay }, today) {
  if (!REPEAT[rep] || !due) return null;
  let d = stepDay(due, rep, repDay);
  while (d < today) d = stepDay(d, rep, repDay);
  return d;
}
/** Was beim Abhaken von t entstehen soll: { id, data } oder null. find(id) liefert ein vorhandenes To-do.
    Die id hängt an Serie und Tag, damit zwei Geräte beim Abhaken nicht zwei gleiche anlegen. */
export function nextTodo(t, today, find, now) {
  if (t.next && find(t.next)) return null;
  const series = t.series || t.id;
  let due = nextDue(t, today); if (!due) return null;
  let id = `${series}_${due}`;
  while (id !== t.id && find(id)?.done) { due = stepDay(due, t.rep, t.repDay); id = `${series}_${due}`; }
  if (id === t.id) id += 'b';
  if (find(id)) return { id, data: null };
  const { id: _i, _updated, done, doneAt, next, study, ...rest } = t;
  return { id, data: { ...rest, series, due, done: false, doneAt: null, created: now } };
}

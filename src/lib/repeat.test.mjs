import test from 'node:test';
import assert from 'node:assert/strict';
import { nextDue, nextTodo } from './repeat.js';
const N = (due, rep, today = due, repDay) => nextDue({ due, rep, repDay }, today);

test('Nächster Tag je Art', () => {
  assert.equal(N('2026-12-31', 'day'), '2027-01-01');
  assert.equal(N('2027-01-01', 'work'), '2027-01-04'); // Freitag auf Montag
  assert.equal(N('2027-01-02', 'work'), '2027-01-04');
  assert.equal(N('2026-12-30', 'week'), '2027-01-06');
  assert.equal(N('2026-12-30', 'week2'), '2027-01-13');
  assert.equal(N('2026-12-15', 'month'), '2027-01-15');
  assert.equal(N('2026-12-30', 'year'), '2027-12-30');
});
test('Monatsende und Schaltjahr', () => {
  assert.equal(N('2027-01-31', 'month', '2027-01-31', 31), '2027-02-28');
  assert.equal(N('2027-02-28', 'month', '2027-02-28', 31), '2027-03-31');
  assert.equal(N('2028-02-29', 'year', '2028-02-29', 29), '2029-02-28');
  assert.equal(N('2031-02-28', 'year', '2031-02-28', 29), '2032-02-29');
});
test('Sommerzeit verschiebt nichts', () => { assert.equal(N('2027-03-27', 'day'), '2027-03-28'); assert.equal(N('2027-03-28', 'day'), '2027-03-29'); assert.equal(N('2027-10-31', 'week'), '2027-11-07'); });
test('Verpasstes wird übersprungen, heute zählt', () => {
  assert.equal(N('2026-12-29', 'day', '2026-12-30'), '2026-12-30');
  assert.equal(N('2026-12-02', 'week', '2026-12-30'), '2026-12-30');
  assert.equal(N('2026-12-02', 'week', '2026-12-31'), '2027-01-06');
  assert.equal(N('2027-01-06', 'week', '2026-12-30'), '2027-01-13'); // früher erledigt
});
test('Kaputte Angaben', () => { assert.equal(N('', 'day'), null); assert.equal(N('2026-12-30', 'quatsch'), null); assert.equal(N('2026-12-30', undefined), null); });
test('Nächstes To-do: Inhalt, feste id, nichts doppelt', () => {
  const t = { id: 'a', title: 'Müll', due: '2026-12-30', rep: 'week', time: '18:00', notes: 'x', done: true, doneAt: 'z', study: { exam: 'e' } };
  const n = nextTodo(t, '2026-12-30', () => null, 'jetzt');
  assert.equal(n.id, 'a_2027-01-06'); assert.deepEqual(n.data, { title: 'Müll', due: '2027-01-06', rep: 'week', time: '18:00', notes: 'x', series: 'a', done: false, doneAt: null, created: 'jetzt' });
  assert.equal(nextTodo({ ...n.data, id: n.id }, '2027-01-06', () => null, '').id, 'a_2027-01-13');
  assert.equal(nextTodo(t, '2026-12-30', id => (id === n.id ? { done: false } : null), '').data, null);
  assert.equal(nextTodo({ ...t, next: 'b' }, '2026-12-30', id => (id === 'b' ? { done: true } : null), ''), null);
});
test('Verschobenes To-do beendet die Serie nicht', () => {
  const t = { id: 'a_2027-01-06', series: 'a', due: '2026-12-30', rep: 'week' };
  assert.equal(nextTodo(t, '2026-12-30', id => (id === t.id ? t : null), '').id, 'a_2027-01-06b');
  assert.equal(nextTodo({ ...t, id: 'a' }, '2026-12-30', id => (id === 'a_2027-01-06' ? { done: true } : null), '').id, 'a_2027-01-13');
});

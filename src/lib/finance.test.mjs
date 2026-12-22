import test from 'node:test';
import assert from 'node:assert/strict';
import { bookDue, nextDue, perMonth, finBalance } from './finance.js';
import { merge } from './merge.js';

const abo = (x = {}) => ({ id: 'a', name: 'Netflix', amount: 9.99, account: 'bank', category: 'abos', every: 1, from: '2027-01-31', done: null, ...x });
const st = (...subs) => ({ version: 1, setup: { bankStart: 100, cashStart: 0 }, tx: [], subs });
test('Bucht jeden Monat, am Monatsende richtig, und nur einmal', () => {
  const a = bookDue(st(abo()), '2027-04-15');
  assert.deepEqual(a.tx.map(t => t.date), ['2027-01-31', '2027-02-28', '2027-03-31']); assert.equal(finBalance(a), 70.03);
  assert.equal(bookDue(a, '2027-04-29'), null); assert.equal(bookDue(a, '2027-04-30').tx.length, 4); assert.equal(nextDue(a.subs[0]), '2027-04-30');
});
test('Gelöschte Buchung kommt nicht wieder, Pause und Zukunft buchen nichts', () => {
  const a = bookDue(st(abo()), '2027-01-31'); a.tx = []; assert.equal(bookDue(a, '2027-02-01'), null);
  assert.equal(bookDue(st(abo({ paused: true })), '2027-06-01'), null); assert.equal(bookDue(st(abo({ from: '2028-01-01' })), '2027-06-01'), null);
  assert.equal(bookDue({ ...st(abo()), setup: null }, '2027-06-01'), null); assert.equal(bookDue(null, '2027-06-01'), null); assert.equal(bookDue({ setup: {}, tx: [] }, '2027-06-01'), null);
});
test('Zwei Geräte buchen dasselbe Abo nicht doppelt', () => {
  const base = st(abo()), a = bookDue(base, '2027-02-10'), b = bookDue(base, '2027-03-31'), m = merge(base, a, b);
  assert.equal(m.tx.length, 3); assert.equal(bookDue(m, '2027-03-31')?.tx.length ?? m.tx.length, 3);
});
test('Kosten pro Monat', () => { assert.equal(perMonth([abo(), abo({ every: 12, amount: 60 }), abo({ paused: true })]), 14.99); assert.equal(nextDue(abo({ every: 12, from: '2028-02-29', done: '2028-02-29' })), '2029-02-28'); });

import test from 'node:test';
import assert from 'node:assert/strict';
import { bookDue, nextDue, perMonth, finBalance } from './finance.js';
import { merge } from './merge.js';
import * as fin from './finance.js';
const parseAmount = s => fin.parseAmount(s);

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
test('Wochen und Einnahmen', () => {
  const lohn = abo({ id: 'l', type: 'income', name: 'Job', amount: 70, category: 'job', every: 'w1', from: '2027-02-22' }), a = bookDue(st(lohn), '2027-03-10');
  assert.deepEqual(a.tx.map(t => [t.date, t.type]), [['2027-02-22', 'income'], ['2027-03-01', 'income'], ['2027-03-08', 'income']]); assert.equal(finBalance(a), 310); assert.equal(nextDue(a.subs[0]), '2027-03-15');
  assert.equal(nextDue(abo({ every: 'w2', from: '2027-12-27', done: '2027-12-27' })), '2028-01-10');
  assert.equal(perMonth([lohn, abo()], 'income'), 304.38); assert.equal(perMonth([lohn, abo()]), 9.99);
});
test('Kosten pro Monat', () => { assert.equal(perMonth([abo(), abo({ every: 12, amount: 60 }), abo({ paused: true })]), 14.99); assert.equal(nextDue(abo({ every: 12, from: '2028-02-29', done: '2028-02-29' })), '2029-02-28'); });

test('Gesamtstand mit PayPal; ohne PayPal-Startwert bleibt alles wie vorher', () => {
  const tx = [{ id: '1', type: 'expense', amount: 5, account: 'paypal', date: '2027-01-01' }, { id: '2', type: 'transfer', amount: 20, from: 'bank', to: 'paypal', date: '2027-01-01' }];
  assert.equal(finBalance({ setup: { bankStart: 100, cashStart: 10, paypalStart: 30 }, tx }), 135); assert.equal(finBalance({ setup: { bankStart: 100, cashStart: 10 }, tx: [] }), 110);
});

test('Beträge lesen: deutsch, einfach und eingefügt; Unklares wird abgelehnt statt falsch gespeichert', () => {
  for (const [s, v] of [['12,50', 12.5], ['12.50', 12.5], ['1.234,56', 1234.56], ['1234', 1234], ['1.234', 1234], ['1.234.567', 1234567], ['1.234.567,8', 1234567.8], ['-5', -5], ['−5,5', -5.5], [' 3 € ', 3], ['0.500', .5], ['0,1', .1], [',5', .5], ['.5', .5], ['12,', 12], ['0', 0]])
    assert.equal(parseAmount(s).value, v, s);
  for (const s of ['1,234.56', '1.234.5', '12.34,5', '1,2,3', 'abc', '1e5', '-', ',', '1..2']) assert.equal(parseAmount(s).invalid, true, s);
  assert.equal(parseAmount('').empty, true); assert.equal(parseAmount(null).empty, true);
});
test('Leeres Konto ist 0 und nicht -0', () => {
  const s = { setup: { bankStart: .3, cashStart: 0 }, tx: [.1, .2].map((amount, i) => ({ id: '' + i, type: 'expense', amount, account: 'bank', date: '2027-01-01' })) };
  assert.ok(Object.is(finBalance(s), 0), String(finBalance(s)));
});

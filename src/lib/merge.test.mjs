import test from 'node:test';
import assert from 'node:assert/strict';
import { merge } from './merge.js';

test('Buchungen von zwei Geräten bleiben beide erhalten', () => {
  const a = { id: 'a', amount: 1 }, b = { id: 'b', amount: 2 }, c = { id: 'c', amount: 3 };
  const base = { value: { setup: { bankStart: 1 }, tx: [a] } };
  const r = merge(base, { value: { setup: { bankStart: 1 }, tx: [a, b] } }, { value: { setup: { bankStart: 5 }, tx: [c, a] } });
  assert.deepEqual(r.value.tx.map(t => t.id), ['c', 'a', 'b']);
  assert.equal(r.value.setup.bankStart, 5);
});
test('Löschen gilt, außer die andere Seite hat geändert', () => {
  const a = { id: 'a', n: 1 }, b = { id: 'b', n: 1 };
  assert.deepEqual(merge([a, b], [a], [a, b]), [a]);
  assert.deepEqual(merge([a, b], [{ ...a, n: 2 }, b], [a]), [{ id: 'a', n: 2 }]);
  assert.deepEqual(merge([a, b], [a], [{ ...a, n: 3 }, { ...b, n: 9 }]), [{ id: 'a', n: 3 }, { id: 'b', n: 9 }]);
});
test('Verschiedene Felder werden zusammengeführt, gleiches Feld: dieses Gerät gewinnt', () => {
  assert.deepEqual(merge({ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 3 }), { x: 2, y: 3 });
  assert.deepEqual(merge({ x: 1 }, { x: 2 }, { x: 3 }), { x: 2 });
  assert.deepEqual(merge(undefined, { rating: 5 }, { sleep: 7 }), { rating: 5, sleep: 7 });
});
test('Listen ohne id: feste Plätze, Texte, Noten, Zahlen', () => {
  assert.deepEqual(merge([1, 1, 1], [0, 1, 1], [1, 1, 2]), [0, 1, 2]);
  assert.deepEqual(merge(['a', 'b'], ['a', 'b', 'c'], ['b', 'c', 'd']), ['b', 'c', 'd']);
  assert.deepEqual(merge([{ v: 12 }], [{ v: 12 }, { v: 9 }], [{ v: 12 }, { v: 12 }]), [{ v: 12 }, { v: 9 }, { v: 12 }]);
  assert.deepEqual(merge([1], [1, 2], [1, 3, 4]), [1, 2]);
});

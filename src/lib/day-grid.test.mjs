import test from 'node:test'; import assert from 'node:assert/strict'; import { dayGrid } from './day-grid.js';
const at = (h, m = 0) => new Date(2026, 11, 31, h, m), it = (n, s, e, o = {}) => ({ n, s, e, ...o }), names = g => g.blocks.map(b => b.it.n).join();
test('zeigt ab jetzt höchstens 6 Stunden, Späteres steht darunter', () => {
  const g = dayGrid([it('schule', at(8), at(9, 30)), it('training', at(17), at(17, 45))], at(7, 20));
  assert.deepEqual([g.a, g.b], [7, 13]); assert.equal(names(g), 'schule'); assert.deepEqual(g.after.map(x => x.n), ['training']); assert.ok(Math.abs(g.now - 1 / 3) < .01);
});
test('lange nichts: beginnt beim nächsten Termin, ohne Jetzt-Strich', () => {
  const g = dayGrid([it('x', at(18), at(19))], at(9)); assert.deepEqual([g.a, g.b], [18, 21]); assert.equal(g.now, null);
});
test('nichts mehr oder nur Ganztägiges: null; spät abends bleibt es im Tag', () => {
  assert.equal(dayGrid([it('x', at(8), at(9)), it('y', at(0), at(23, 59), { all: true })], at(12)), null); assert.equal(dayGrid([], at(12)), null);
  const g = dayGrid([it('x', at(23), new Date(2027, 0, 1, 2))], at(22, 30)); assert.deepEqual([g.a, g.b], [21, 24]); assert.equal(g.blocks[0].len, 1);
});
test('Überlappendes nebeneinander, Angefangenes oben abgeschnitten, Winziges bleibt lesbar', () => {
  const g = dayGrid([it('a', at(9), at(12)), it('b', at(10), at(11)), it('c', at(11), at(12)), it('d', at(12), at(13)), it('e', at(13), at(13, 5))], at(10, 30)), b = Object.fromEntries(g.blocks.map(x => [x.it.n, x]));
  assert.deepEqual([b.a.col, b.a.cols, b.b.col, b.c.col, b.c.cols, b.d.cols], [0, 2, 1, 1, 2, 1]); assert.equal(b.a.top, 0); assert.equal(b.a.len, 2); assert.equal(b.e.len, .5);
});
test('fünf Minuten über die Stunde machen keine leere Zeile', () => assert.equal(dayGrid([it('x', at(8), at(13, 5))], at(8)).b, 13));

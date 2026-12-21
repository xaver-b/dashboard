import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOutfit, colorsOk, comboKey } from './wardrobe.js';

const it = (id, type, color, more = {}) => ({ id, type, color, warmth: 2, occasions: ['schule', 'freizeit'], worn: [], ...more });
const base = [it('t1', 'tshirt', 'weiss'), it('h1', 'hoodie', 'rot', { warmth: 3 }), it('b1', 'jeans', 'blau'), it('s', 'shorts', 'schwarz', { warmth: 1 }), it('sh', 'sneaker', 'weiss'), it('j', 'jacke', 'schwarz'), it('r', 'regenjacke', 'navy')];
const ctx = { date: '2026-12-22', temp: 4, rain: true, occasion: 'schule', rnd: () => 0 };
const types = o => o.items.map(i => i.type);

test('kalt und Regen: Regenjacke, keine Shorts', () => {
  const t = types(buildOutfit(base, ctx));
  assert.ok(t.includes('regenjacke'));
  assert.ok(!t.includes('shorts'));
  assert.equal(t.length, 4);
});
test('heiß und trocken: keine Jacke', () => {
  assert.equal(buildOutfit(base, { ...ctx, temp: 27, rain: false }).items.length, 3);
});
test('Wäsche wird nicht vorgeschlagen', () => {
  const items = base.map(i => i.id === 'h1' ? { ...i, wash: true } : i);
  assert.ok(!buildOutfit(items, ctx).items.some(i => i.id === 'h1'));
});
test('fehlende Teile werden genannt', () => {
  assert.deepEqual(buildOutfit([base[0]], ctx).missing, ['Hose', 'Schuhe']);
});
test('neues Outfit weicht dem vorigen aus', () => {
  const a = buildOutfit(base, ctx);
  const b = buildOutfit(base, { ...ctx, exclude: new Set([comboKey(a.items.map(i => i.id))]) });
  assert.notEqual(comboKey(a.items.map(i => i.id)), comboKey(b.items.map(i => i.id)));
});
test('Farbregeln', () => {
  assert.ok(colorsOk(['weiss', 'blau', 'rot']));
  assert.ok(!colorsOk(['rot', 'gruen', 'blau']));
  assert.ok(!colorsOk(['schwarz', 'braun'], [['schwarz', 'braun']]));
});

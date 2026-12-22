import test from 'node:test';
import assert from 'node:assert/strict';
import { glassPalette, contrast, hex, validColor, GLASS_COLORS, GLASS_DEFAULT } from './glass.js';

const grid = GLASS_COLORS.map(([c]) => c);
for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) grid.push(hex([r, g, b]));

test('Glas: Text ist bei jeder Farbe auf jeder Fläche lesbar', () => {
  for (const c of grid) {
    const { colors: k, backgrounds } = glassPalette(c);
    for (const [name, min] of [['ink', 6], ['ink2', 4.5], ['ink3', 4.5], ['accent', 4.5], ['good', 4.5], ['warn', 4.5], ['bad', 4.5]])
      for (const b of backgrounds) assert.ok(contrast(k[name], b) >= min, `${c}: ${name} hat nur ${contrast(k[name], b).toFixed(2)} auf ${hex(b)}`);
    assert.ok(contrast(k.accent, k.accentInk) >= 4.5, `${c}: Knopftext`);
  }
});
test('Glas: ungültige Farben fallen auf die Standardfarbe zurück', () => {
  for (const c of [null, '', 'rot', '#fff', '#12345g', 'url(x)']) assert.equal(validColor(c), GLASS_DEFAULT);
});

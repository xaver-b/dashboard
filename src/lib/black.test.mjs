// Thema „Schwarz“: Schrift muss bei jeder gewählten Farbe lesbar bleiben
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCENTS, blackPalette, contrast, validColor, ACCENT_DEFAULT } from './black.js';
const colors = [...ACCENTS.map(c => c[0])];
for (let h = 0; h < 4096; h += 7) colors.push('#' + [h >> 8, (h >> 4) & 15, h & 15].map(x => (x * 17).toString(16).padStart(2, '0')).join(''));
test('Akzent, Schrift und Widget-Töne sind bei jeder Farbe lesbar', () => {
  for (const c of colors) {
    const p = blackPalette(c);
    assert.ok(contrast(p.ink, p.accent) >= 4.5, c + ' Schrift auf Akzent'); assert.ok(contrast(p.muted, p.accent) >= 4.5, c + ' gedämpft auf Akzent');
    for (const s of p.surfaces) assert.ok(contrast(p.text, s) >= 4.5, c + ' Akzentschrift');
    for (const t of p.tones) for (const b of [t.bg, t.raised]) { assert.ok(contrast([255, 255, 255], b) >= 4.5, c + ' Weiß auf Widget'); assert.ok(contrast(t.ink2, b) >= 4.5, c + ' gedämpft auf Widget'); }
  }
});
test('Die drei Widget-Töne sind unterschiedlich hell', () => {
  for (const [c] of ACCENTS) { const l = blackPalette(c).tones.map(t => t.bg[0] + t.bg[1] + t.bg[2]); assert.ok(l[0] > l[1] + 20 && l[1] > l[2] + 20, c + ' ' + l); }
});
test('Ungültige Farbe fällt auf Beige zurück', () => { assert.equal(validColor('kaputt'), ACCENT_DEFAULT); assert.equal(validColor(null), ACCENT_DEFAULT); });

// Thema „Schwarz“: Aus einer frei gewählten Farbe entstehen Akzent und mehrere hellere und dunklere Töne für die Widgets.
// Jede Schriftfarbe wird so weit aufgehellt, bis sie auf ihrer Fläche lesbar ist (WCAG-Kontrast).
export const ACCENTS = [
  ['#e6d0a9', 'Beige'], ['#cf2f2b', 'Rot'], ['#8fcaff', 'Hellblau'], ['#3f7cf0', 'Blau'], ['#7fc79a', 'Grün'],
  ['#b79cf5', 'Violett'], ['#f0a3bd', 'Rosa'], ['#ffb14d', 'Honig'], ['#c9ccd3', 'Silber']
];
export const ACCENT_DEFAULT = ACCENTS[0][0];
export const validColor = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : ACCENT_DEFAULT);

const WHITE = [255, 255, 255], BLACK = [0, 0, 0], SURFACE = [22, 22, 24], SURFACE2 = [35, 35, 38];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function readable(c, bgs, ratio, toward = WHITE) {
  for (let t = 0; t < 1; t += .04) { const x = mix(c, toward, t).map(Math.round); if (bgs.every(b => contrast(x, b) >= ratio)) return x; }
  return toward;
}
/** Gleicher Farbton, andere Helligkeit l (0–1), etwas weniger bunt */
function tone(c, l) {
  const [r, g, b] = c.map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const s = d < .02 ? 0 : Math.min(.62, d / max * 1.1);
  const h = d < .02 ? 0 : ((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
}
export function blackPalette(color) {
  const c = rgb(validColor(color));
  const accent = readable(c, [SURFACE, BLACK], 3), text = readable(c, [SURFACE2, SURFACE, BLACK], 4.5);
  const dark = readable(mix(accent, BLACK, .86).map(Math.round), [accent], 4.5, BLACK), ink = contrast(accent, WHITE) >= 4.5 ? WHITE : dark;
  const muted = readable(mix(ink, accent, .3), [accent], 4.5, ink);
  // Drei Töne der gewählten Farbe für die Widgets: mittel, dunkler, ganz dunkel
  const tones = [.38, .24, .14].map(l => { let x = tone(c, l); while (contrast(WHITE, mix(x, WHITE, .1)) < 4.7) x = mix(x, BLACK, .06); const raised = mix(x, WHITE, .1).map(Math.round); x = x.map(Math.round); return { bg: x, raised, ink2: readable(mix(WHITE, x, .3), [x, raised], 4.5) }; });
  const vars = { '--accent': hex(accent), '--accent-ink': hex(ink), '--accent-tx': hex(text), '--accent-soft': hex(mix(SURFACE, c, .22)), '--on-accent-muted': hex(muted), '--ring': hex(text) };
  tones.forEach((t, i) => { vars[`--w${i + 2}`] = hex(t.bg); vars[`--w${i + 2}r`] = hex(t.raised); vars[`--w${i + 2}i`] = hex(t.ink2); });
  return { accent, ink, text, muted, tones, surfaces: [BLACK, SURFACE, SURFACE2], vars };
}

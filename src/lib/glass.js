// Design „Glas“: berechnet aus einer frei gewählten Farbe alle Farben des Designs.
// Helle Farben ergeben helles Glas mit dunkler Schrift, dunkle Farben dunkles Glas mit heller Schrift.
// Jede Textfarbe wird so lange Richtung Schwarz/Weiß geschoben, bis sie auf allen Flächen lesbar ist (WCAG-Kontrast).

export const GLASS_COLORS = [
  ['#2f6fed', 'Blau'], ['#0f766e', 'Petrol'], ['#6d3fd1', 'Violett'], ['#a3264f', 'Beere'], ['#26313f', 'Nacht'],
  ['#8ec5ff', 'Himmel'], ['#9fe0c0', 'Minze'], ['#f7b5cd', 'Rosa'], ['#ffc48a', 'Pfirsich'], ['#cfc4f5', 'Flieder']
];
export const GLASS_DEFAULT = GLASS_COLORS[0][0];
export const validColor = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : GLASS_DEFAULT);

const BLACK = [0, 0, 0], WHITE = [255, 255, 255];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const rgba = (c, a) => `rgba(${c.map(Math.round).join(', ')}, ${a})`;
/** a zu Anteil t mit b mischen; zugleich: b mit Deckkraft t über a legen */
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const worst = (c, bgs) => Math.min(...bgs.map(b => contrast(c, b)));
function readable(c, bgs, ratio, toward) {
  for (let t = 0; t < 1; t += .04) { const x = mix(c, toward, t).map(Math.round); if (worst(x, bgs) >= ratio) return x; }
  return toward;
}
/** Farbton drehen (für den Farbverlauf); Grau bleibt Grau */
function rotate(c, deg) {
  const [r, g, b] = c.map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (d < .04) return c;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = ((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + deg + 720) % 360;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => 255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
}

export function glassPalette(color) {
  const c = rgb(validColor(color)), dark = lum(c) < .22;
  const far = dark ? WHITE : BLACK;                       // Richtung, in die Schrift lesbarer wird
  // Hintergrund: drei verwandte Töne, so weit aufgehellt/abgedunkelt, dass Schrift darauf sicher lesbar ist
  const ground = x => { for (let t = 0; t < 1; t += .04) { const y = mix(x, dark ? BLACK : WHITE, t); if (dark ? lum(y) <= .036 : lum(y) >= .56) return y; } return dark ? BLACK : WHITE; };
  const stops = [ground(rotate(c, -22)), ground(c), ground(rotate(c, 20))];
  const A = dark ? { s: .1, s2: .2, soft: .07 } : { s: .5, s2: .06, soft: .1 }; // Deckkraft der Glasflächen
  const surface = b => mix(b, WHITE, A.s);
  const solid = dark ? mix(stops[1], WHITE, .05) : mix(stops[1], WHITE, .66), solid2 = mix(solid, BLACK, A.s2);
  // Alle Untergründe, auf denen Schrift stehen kann
  const base = [...stops, solid], flats = [...base, ...base.map(surface)];
  const bgs = [...flats, ...flats.map(b => mix(b, BLACK, A.s2)), ...flats.map(b => mix(b, far, A.soft))];
  const ink = readable(mix(c, far, .88), bgs, 9, far), ink2 = readable(mix(c, far, .6), bgs, 5.5, far), ink3 = readable(mix(c, far, .45), bgs, 4.5, far);
  const accent = readable(c, bgs, 4.5, far);
  const on = x => (contrast(x, WHITE) >= contrast(x, [17, 19, 17]) ? WHITE : [17, 19, 17]);
  const accentInk = on(accent);
  const signal = h => { let x = rgb(h); for (let i = 0; i < 4; i++) { const soft = flats.map(b => mix(b, x, .15)); x = readable(x, [...bgs, ...soft], 4.5, far); } return x; };
  const good = signal(dark ? '#7fd49a' : '#2c7a48'), warn = signal(dark ? '#f0c06a' : '#8a5a12'), bad = signal(dark ? '#ff9c90' : '#b3372a');
  return {
    dark, colors: { ink, ink2, ink3, accent, accentInk, good, warn, bad }, backgrounds: bgs,
    vars: {
      '--g-bg': hex(stops[1]), '--g-1': hex(stops[0]), '--g-2': hex(stops[2]),
      '--g-surface': rgba(WHITE, A.s), '--g-surface-2': rgba(BLACK, A.s2), '--g-solid': hex(solid), '--g-solid-2': hex(solid2), '--g-bar': rgba(solid, .8),
      '--g-ink': hex(ink), '--g-ink-2': hex(ink2), '--g-ink-3': hex(ink3), '--g-line': rgba(ink, .16), '--g-edge': rgba(WHITE, dark ? .16 : .6),
      '--g-accent': hex(accent), '--g-accent-ink': hex(accentInk), '--g-accent-soft': rgba(far, A.soft), '--g-on-accent-muted': hex(readable(mix(accentInk, accent, .3), [accent], 4.5, accentInk)),
      '--g-good': hex(good), '--g-warn': hex(warn), '--g-bad': hex(bad), '--g-on-bad': hex(on(bad)),
      '--g-good-soft': rgba(good, .15), '--g-warn-soft': rgba(warn, .15), '--g-bad-soft': rgba(bad, .15),
      '--g-shadow': dark ? 'rgba(0, 0, 0, .45)' : rgba(mix(c, BLACK, .7), .22), 'color-scheme': dark ? 'dark' : 'light'
    }
  };
}

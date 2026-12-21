// Kleiderschrank: Outfit-Vorschläge nach festen Regeln (ohne KI). Nur reine Funktionen.
export const SLOTS = { top: 'Oberteil', bottom: 'Hose', shoes: 'Schuhe', outer: 'Jacke' };
const all = ['schule', 'freizeit'];
export const TYPES = {
  tshirt: { name: 'T-Shirt', slot: 'top', warm: 1, occ: all },
  langarm: { name: 'Langarmshirt', slot: 'top', warm: 2, occ: all },
  hemd: { name: 'Hemd', slot: 'top', warm: 2, occ: ['schule', 'ausgehen'] },
  hoodie: { name: 'Hoodie', slot: 'top', warm: 3, occ: all },
  pulli: { name: 'Pulli', slot: 'top', warm: 3, occ: ['schule', 'freizeit', 'ausgehen'] },
  trikot: { name: 'Sportshirt', slot: 'top', warm: 1, occ: ['sport'] },
  jeans: { name: 'Jeans', slot: 'bottom', warm: 2, occ: ['schule', 'freizeit', 'ausgehen'] },
  chino: { name: 'Chino', slot: 'bottom', warm: 2, occ: ['schule', 'ausgehen'] },
  jogger: { name: 'Jogginghose', slot: 'bottom', warm: 3, occ: ['freizeit', 'sport'] },
  shorts: { name: 'Shorts', slot: 'bottom', warm: 1, occ: ['freizeit', 'sport'] },
  sneaker: { name: 'Sneaker', slot: 'shoes', warm: 2, occ: ['schule', 'freizeit', 'ausgehen'] },
  boots: { name: 'Boots', slot: 'shoes', warm: 3, occ: ['schule', 'freizeit', 'ausgehen'] },
  sportschuh: { name: 'Sportschuhe', slot: 'shoes', warm: 2, occ: ['sport'] },
  sandalen: { name: 'Sandalen', slot: 'shoes', warm: 1, occ: ['freizeit'] },
  jacke: { name: 'Jacke', slot: 'outer', warm: 2, occ: ['schule', 'freizeit', 'ausgehen', 'sport'] },
  regenjacke: { name: 'Regenjacke', slot: 'outer', warm: 2, occ: ['schule', 'freizeit', 'sport'] },
  winterjacke: { name: 'Winterjacke', slot: 'outer', warm: 3, occ: ['schule', 'freizeit', 'ausgehen'] }
};
export const COLORS = {
  schwarz: ['Schwarz', '#1d1d1f'], weiss: ['Weiß', '#f4f4f2'], grau: ['Grau', '#8b8d90'], beige: ['Beige', '#d8c6a3'], braun: ['Braun', '#7a5236'],
  navy: ['Dunkelblau', '#1f2d52'], blau: ['Blau', '#3f6fb5'], gruen: ['Grün', '#3f7d4e'], rot: ['Rot', '#c23b35'], gelb: ['Gelb', '#e6c02f'],
  orange: ['Orange', '#e07b2a'], lila: ['Lila', '#7b56a8'], rosa: ['Rosa', '#e59ab0']
};
const NEUTRAL = new Set(['schwarz', 'weiss', 'grau', 'beige', 'braun', 'navy', 'blau']);
export const OCCASIONS = { schule: 'Schule', freizeit: 'Freizeit', ausgehen: 'Ausgehen', sport: 'Sport' };
export const WARMTH = { 1: 'Dünn', 2: 'Mittel', 3: 'Warm' };

export const pairKey = (a, b) => [a, b].sort().join('+');
export const defaultOccasion = date => { const d = new Date(date + 'T12:00:00').getDay(); return d === 0 || d === 6 ? 'freizeit' : 'schule'; };

/** Passen die Farben zusammen? Höchstens eine Akzentfarbe (gleiche darf doppelt vorkommen), keine verbotenen Paare. */
export function colorsOk(colors, banned = []) {
  if (new Set(colors.filter(c => !NEUTRAL.has(c))).size > 1) return false;
  return !banned.some(([a, b]) => { const i = colors.indexOf(a); return i >= 0 && colors.some((c, j) => j !== i && c === b); });
}

const daysAgo = (worn, date) => (worn || []).reduce((best, w) => { const n = Math.round((Date.parse(date) - Date.parse(w)) / 864e5); return n > 0 && n < best ? n : best; }, 999);

function itemScore(it, ctx) {
  const target = ctx.temp >= 22 ? 1 : ctx.temp >= 12 ? 2 : 3;
  const slot = TYPES[it.type].slot, ago = daysAgo(it.worn, ctx.date);
  let s = 10 - Math.abs((it.warmth || 2) - target) * (slot === 'shoes' ? 1 : 3);
  // Hosen, Jacken und Schuhe darf man öfter tragen als Oberteile
  if (ago <= 3) s -= (4 - ago) * (slot === 'top' ? 4 : slot === 'bottom' ? 1.5 : .5);
  s += Math.max(-4, Math.min(4, it.likes || 0));
  return s;
}

/** Teile, die grundsätzlich infrage kommen (nicht in der Wäsche, passend zu Wetter und Anlass). */
function candidates(items, slot, ctx) {
  let c = items.filter(i => TYPES[i.type]?.slot === slot && !i.wash);
  if (ctx.temp < 20) c = c.filter(i => i.type !== 'shorts');
  if (ctx.temp < 22 || ctx.rain) c = c.filter(i => i.type !== 'sandalen');
  if (ctx.temp >= 15) c = c.filter(i => i.type !== 'winterjacke');
  const occ = c.filter(i => (i.occasions || []).includes(ctx.occasion));
  return { list: occ.length ? occ : c, fallback: !occ.length && c.length > 0 };
}

export const comboKey = ids => [...ids].sort().join('|');

/**
 * Bestes Outfit für { date, temp, rain, occasion, likes: {paar: n}, banned: [[farbe,farbe]], exclude: Set, rnd }.
 * Ergebnis: { items: [...], notes: [...] } oder { items: [], missing: [...] }.
 */
export function buildOutfit(items, ctx) {
  const rnd = ctx.rnd || Math.random;
  const notes = [], needOuter = ctx.temp < 15 || ctx.rain;
  const slots = ['top', 'bottom', 'shoes', ...(needOuter ? ['outer'] : [])];
  const pools = [], missing = [];
  for (const slot of slots) {
    const { list, fallback } = candidates(items, slot, ctx);
    if (!list.length) { if (slot !== 'outer') missing.push(SLOTS[slot]); else notes.push('Keine passende Jacke im Schrank.'); continue; }
    if (fallback) notes.push(`${SLOTS[slot]}: nichts für „${OCCASIONS[ctx.occasion]}“ markiert, ich nehme etwas anderes.`);
    pools.push(list.map(it => {
      let s = itemScore(it, ctx);
      if (slot === 'outer' && ctx.rain && it.type === 'regenjacke') s += 6;
      if (slot === 'outer' && ctx.temp < 5 && it.type === 'winterjacke') s += 6;
      return { it, s: s + rnd() * 2 };
    }).sort((a, b) => b.s - a.s).slice(0, 10));
  }
  if (missing.length) return { items: [], missing, notes };
  let combos = [{ parts: [], s: 0 }];
  for (const pool of pools) combos = combos.flatMap(c => pool.map(p => ({ parts: [...c.parts, p.it], s: c.s + p.s })));
  for (const c of combos) for (let i = 0; i < c.parts.length; i++) for (let j = i + 1; j < c.parts.length; j++) c.s += Math.max(-3, Math.min(3, (ctx.likes || {})[pairKey(c.parts[i].id, c.parts[j].id)] || 0));
  combos.sort((a, b) => b.s - a.s);
  const fresh = c => !ctx.exclude?.has(comboKey(c.parts.map(p => p.id)));
  const fits = c => colorsOk(c.parts.map(p => p.color), ctx.banned);
  let best = combos.find(c => fits(c) && fresh(c)) || combos.find(fits);
  if (!best) { best = combos[0]; notes.push('Farblich gibt dein Schrank gerade nichts Besseres her.'); }
  return { items: best.parts, notes };
}

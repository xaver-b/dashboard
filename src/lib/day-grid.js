// Ausschnitt aus dem Tag für die Startseite am iPhone: höchstens 6 Stunden ab jetzt, Überlappendes liegt nebeneinander.
const H = 36e5, SPAN = 6, MIN = 3;
/** items: [{ all, s: Date, e: Date, … }] eines Tages. null = heute kommt nichts mehr mit Uhrzeit.
 *  Sonst { a, b, now, blocks: [{ it, top, len, col, cols }], after }: Stunden ab Mitternacht, after = was erst nach dem Ausschnitt kommt */
export function dayGrid(items, now) {
  const zero = new Date(now); zero.setHours(0, 0, 0, 0);
  const h = d => Math.min(24, Math.max(0, (d - zero) / H)), t = h(now);
  const timed = items.filter(x => !x.all).map(it => { const s = h(it.s); return { it, s, e: Math.min(24, Math.max(h(it.e), s + .5)) }; }).sort((x, y) => x.s - y.s || y.e - x.e);
  const next = timed.filter(x => x.e > t); if (!next.length) return null;
  // Kommt lange nichts, beginnt der Ausschnitt erst beim Nächsten statt mit leeren Stunden
  let a = Math.floor(t); const first = Math.floor(Math.max(t, next[0].s)); if (first - a > 2) a = first;
  a = Math.min(a, 24 - MIN);
  const b = Math.min(24, a + SPAN, Math.max(a + MIN, Math.ceil(Math.max(...next.map(x => x.e)) - .25)));
  const seen = timed.filter(x => x.e > a && x.s < b), blocks = [];
  let group = [], end = -1;
  const flush = () => { const cols = Math.max(0, ...group.map(g => g.col + 1)); for (const g of group) blocks.push({ it: g.it, top: Math.max(a, g.s) - a, len: Math.min(b, g.e) - Math.max(a, g.s), col: g.col, cols }); group = []; };
  for (const x of seen) {
    if (x.s >= end) { flush(); end = -1; }
    let col = 0; while (group.some(g => g.col === col && g.e > x.s)) col++;
    group.push({ ...x, col }); end = Math.max(end, x.e);
  }
  flush();
  return { a, b, now: t >= a && t <= b ? t - a : null, blocks, after: next.filter(x => x.s >= b).map(x => x.it) };
}

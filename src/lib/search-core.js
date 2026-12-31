// Suche über alles: rechnet nur, die Daten sammelt search-ui.js
const plain = s => String(s ?? '').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Umlaute egal: „fuer“, „für“ und „fur“ finden dasselbe */
const loose = s => plain(s).replace(/([aou])e/g, '$1');
/** entries: [{ title, text?, kind, date? }]. Jedes Wort muss vorkommen; Titel zählt mehr als Text, Kommendes mehr als Vergangenes. */
export function search(q, entries, today, max = 40) {
  const words = loose(q).split(/\s+/).filter(Boolean); if (!words.length) return [];
  const out = [];
  entries.forEach((x, i) => {
    const t = loose(x.title), all = t + ' ' + loose([x.text, x.kind].filter(Boolean).join(' ')); if (!words.every(w => all.includes(w))) return;
    let p = 0; for (const w of words) p += t.startsWith(w) ? 5 : t.includes(' ' + w) ? 4 : t.includes(w) ? 3 : 0;
    out.push({ x, i, p: p + (x.area ? 2 : 0) - (x.done ? 2 : 0), late: x.date && x.date < today ? 1 : 0 });
  });
  const near = o => !o.x.date ? '' : o.late ? '' : o.x.date;
  return out.sort((a, b) => b.p - a.p || a.late - b.late || (a.late ? (a.x.date < b.x.date ? 1 : a.x.date > b.x.date ? -1 : 0) : near(a) < near(b) ? -1 : near(a) > near(b) ? 1 : 0) || a.i - b.i).slice(0, max).map(o => o.x);
}
/** Stelle im Text rund um den Treffer, damit man sieht, warum etwas gefunden wurde */
export function snippet(text, q, len = 90) {
  const s = String(text || '').replace(/\s+/g, ' ').trim(), w = String(q).trim().toLowerCase().split(/\s+/)[0] || '', i = w ? s.toLowerCase().indexOf(w) : -1;
  if (s.length <= len) return s; const from = Math.max(0, i - 25); return (from ? '… ' : '') + s.slice(from, from + len).trim() + (from + len < s.length ? ' …' : '');
}

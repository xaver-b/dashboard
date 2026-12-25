// Lernplan: verteilt Themen auf die Tage vor einer Prüfung. Reine Rechenregeln, keine KI.
// Aufbau: erst lernen (Schweres länger), Gelerntes nach frühestens zwei Tagen wiederholen, am letzten Lerntag alles noch einmal.
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const weekday = s => (parse(s).getDay() + 6) % 7; // Montag = 0

export const WEIGHTS = { 1: 'Kann ich', 2: 'Geht so', 3: 'Schwer' };
export const MINUTES = [20, 30, 45, 60, 90, 120];
const MAX_LEARN = { 1: 2, 2: 4, 3: 6 }; // mehr Blöcke werden zum Üben genutzt statt zum Lernen
export const PART = {
  neu: ['lernen', 'Hefteintrag durchgehen und das Wichtigste auf einen Zettel schreiben. Dann ein bis zwei Aufgaben dazu lösen.'],
  wdh: ['wiederholen', 'Erst ohne Heft aufschreiben, was du noch weißt. Dann nachschauen, was gefehlt hat.'],
  ueben: ['üben', 'Aufgaben ohne Hilfe lösen, wie in der Prüfung. Was nicht klappt, noch einmal nachlesen.'],
  alles: ['Alles wiederholen', 'Heute nichts Neues mehr. Geh deine Zettel durch und übe das, was noch wackelt.']
};

/** Themen aus dem Textfeld: eins pro Zeile (Komma und Strichpunkt trennen auch) */
export function splitThemes(text) {
  const seen = new Set();
  return String(text || '').split(/[\n;]+|,(?!\d)/).map(t => t.replace(/^\s*(?:[-•*]\s+)?/, '').trim().slice(0, 100)).filter(t => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())).slice(0, 40);
}

/** Zusammenhängende Gruppen, falls es mehr Themen als Lernblöcke gibt */
function group(list, n) {
  const out = []; let rest = list.reduce((a, t) => a + t.w, 0), i = 0;
  for (let g = n; g > 0; g--) {
    const goal = rest / g, part = []; let sum = 0;
    while (i < list.length && list.length - i > g - 1 && (!part.length || sum + list[i].w / 2 <= goal)) { sum += list[i].w; part.push(list[i++]); }
    if (g === 1) while (i < list.length) part.push(list[i++]);
    rest -= sum; out.push({ ts: part.map(t => t.t), w: Math.max(...part.map(t => t.w)) });
  }
  return out;
}

/**
 * themes: [{ t, w: 1–3, known }], from/exam: Datum, min: Minuten pro Tag, days: erlaubte Wochentage (Mo = 0), half(day): nur halb so lange
 * Ergebnis: [{ date, items: [{ ts, part, min }] }]
 */
export function studyPlan({ themes, from, exam, min, days = [0, 1, 2, 3, 4, 5, 6], half = () => false }) {
  if (!themes.length) return [];
  const D = [];
  for (let d = from; d < exam && D.length < 1000; d = shift(d, 1)) if (days.includes(weekday(d))) {
    const m = half(d) ? Math.max(10, Math.round(min / 10) * 5) : min;
    D.push({ date: d, min: m, n: Math.max(1, Math.floor(m / 30)), items: [] });
  }
  if (!D.length) return [];
  D.splice(0, D.length - 120); // Prüfung weit weg: die letzten 120 Lerntage davor
  const add = (day, ts, part) => {
    const m = day.min / day.n, same = day.items.find(x => x.part === part && x.ts.join('|') === ts.join('|'));
    if (same) same.min += m; else day.items.push({ ts, part, min: m });
  };
  const last = D.length > 1 ? D[D.length - 1] : null, work = last ? D.slice(0, -1) : D;
  const N = work.reduce((a, d) => a + d.n, 0), fresh = themes.filter(t => !t.known);
  const units = fresh.length > N ? group(fresh, N) : fresh.map(t => ({ ts: [t.t], w: t.w }));
  // Wie viele Blöcke bekommt jedes Thema? Erst eins für jedes, den Rest nach Schwierigkeit
  const quota = units.map(() => 1), spare = N - units.length, reviews = work.length > 2 ? Math.min(units.length, Math.floor(spare * .4)) : 0;
  for (let left = spare - reviews; left > 0; left--) {
    let best = -1;
    units.forEach((u, i) => { if (quota[i] < MAX_LEARN[u.w] && (best < 0 || u.w / quota[i] > units[best].w / quota[best])) best = i; });
    if (best < 0) break;
    quota[best]++;
  }
  const queue = units.flatMap((u, i) => Array.from({ length: quota[i] }, (_, k) => ({ u, end: k === quota[i] - 1 })));
  const pool = themes.filter(t => t.known).map(t => ({ ts: [t.t], w: t.w, at: -9, seen: 0 })); // fertig gelernt
  let budget = reviews + pool.length, wasReview = false, slots = N;
  work.forEach((day, i) => {
    const used = new Set(); let reviewed = 0;
    for (let b = 0; b < day.n; b++) {
      const room = slots-- > queue.length; // bleibt nach einer Wiederholung noch Platz für alles Neue?
      const due = pool.filter(p => !p.seen && p.at <= i - 2 && !used.has(p)).sort((a, c) => c.w - a.w || a.at - c.at)[0];
      if (queue.length && !(due && room && budget > 0 && !reviewed && (day.n > 1 ? b === day.n - 1 : !wasReview))) {
        const { u, end } = queue.shift(); add(day, u.ts, 'neu'); wasReview = false;
        if (end) { const p = { ...u, at: i, seen: 0 }; pool.push(p); used.add(p); }
        continue;
      }
      // Kein neuer Stoff mehr: am seltensten Wiederholtes zuerst, Schweres öfter
      const p = due || [...pool].sort((a, c) => used.has(a) - used.has(c) || a.seen / a.w - c.seen / c.w || c.w - a.w)[0];
      add(day, p.ts, p.seen ? 'ueben' : 'wdh'); p.seen++; used.add(p); budget--; reviewed++; wasReview = true;
    }
  });
  if (last) last.items.push({ ts: themes.map(t => t.t), part: 'alles', min: last.min });
  return D.map(({ date, items }) => ({ date, items: items.map(x => ({ ...x, min: Math.round(x.min) })) }));
}
export const itemTitle = it => it.part === 'alles' ? PART.alles[0] : `${it.ts.join(' + ')} ${PART[it.part][0]}`;

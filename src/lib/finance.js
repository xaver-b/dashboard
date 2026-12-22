// Finanzen: reine Logik für App und Server (Tests: finance.test.mjs)
const p2 = n => String(n).padStart(2, '0');
/** Rhythmus: Zahl = Monate, 'w1'/'w2' = Wochen */
export const EVERY = { w1: 'jede Woche', w2: 'alle 2 Wochen', 1: 'jeden Monat', 3: 'alle 3 Monate', 6: 'alle 6 Monate', 12: 'jedes Jahr' };

const weeks = every => +(/^w(\d+)$/.exec(every)?.[1] || 0);
/** k-te Buchung einer Wiederholung. Gibt es den Tag im Monat nicht (31.), zählt der letzte Tag. */
function dueDate(sub, k) {
  const [y, m, d] = sub.from.split('-').map(Number), w = weeks(sub.every);
  if (w) return new Date(Date.UTC(y, m - 1, d + k * 7 * w)).toISOString().slice(0, 10);
  const t = m - 1 + k * (+sub.every || 1), yy = y + Math.floor(t / 12), mm = t % 12 + 1;
  return `${yy}-${p2(mm)}-${p2(Math.min(d, new Date(Date.UTC(yy, mm, 0)).getUTCDate()))}`;
}
/** Nächste Abbuchung, die noch nicht gebucht ist */
export function nextDue(sub) { for (let k = 0; k < 2400; k++) { const d = dueDate(sub, k); if (!sub.done || d > sub.done) return d; } return null; }
/** Alles, was gerade läuft, auf einen Monat umgerechnet. type = 'expense' oder 'income' (alte Einträge ohne Angabe sind Ausgaben) */
export const perMonth = (subs, type = 'expense') => Math.round((subs || []).filter(s => !s.paused && (s.type || 'expense') === type)
  .reduce((n, s) => { const w = weeks(s.every); return n + (w ? s.amount * 365.25 / 12 / 7 / w : s.amount / (+s.every || 1)); }, 0) * 100) / 100;

/** Fällige Wiederholungen als Buchungen eintragen. Gibt den neuen Stand zurück oder null, wenn nichts fällig ist.
 *  done merkt sich die letzte Abbuchung: eine gelöschte Buchung kommt nicht wieder. Feste IDs: zwei Geräte buchen nicht doppelt. */
export function bookDue(state, today) {
  if (!state?.setup || !state.subs?.length) return null;
  const tx = [...state.tx], have = new Set(tx.map(t => t.id)); let hit = false;
  const subs = state.subs.map(s => {
    if (s.paused) return s;
    let done = s.done || null;
    for (let d = nextDue(s); d && d <= today; d = nextDue({ ...s, done })) {
      const id = `abo-${s.id}-${d}`;
      if (!have.has(id)) tx.push({ id, type: s.type || 'expense', amount: s.amount, date: d, note: s.name, account: s.account, category: s.category, abo: s.id, created: Date.parse(d) });
      done = d; hit = true;
    }
    return done === (s.done || null) ? s : { ...s, done };
  });
  return hit ? { ...state, tx, subs } : null;
}

/** Gesamtstand (Bank + Bar + PayPal) aus dem FINANZEN-Datenstand */
export function finBalance(s) {
  if (!s || !s.setup) return null;
  let b = (+s.setup.bankStart || 0) + (+s.setup.cashStart || 0) + (+s.setup.paypalStart || 0);
  for (const t of s.tx || []) b += t.type === 'income' || t.type === 'correction' ? +t.amount : t.type === 'expense' ? -t.amount : 0;
  return Math.round(b * 100) / 100;
}

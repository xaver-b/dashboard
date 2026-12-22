// Finanzen: reine Logik für App und Server (Tests: finance.test.mjs)
const p2 = n => String(n).padStart(2, '0');
export const EVERY = { 1: 'jeden Monat', 3: 'alle 3 Monate', 6: 'alle 6 Monate', 12: 'jedes Jahr' };

/** k-te Abbuchung eines Abos. Gibt es den Tag im Monat nicht (31.), zählt der letzte Tag. */
function dueDate(sub, k) {
  const [y, m, d] = sub.from.split('-').map(Number), t = m - 1 + k * (+sub.every || 1), yy = y + Math.floor(t / 12), mm = t % 12 + 1;
  return `${yy}-${p2(mm)}-${p2(Math.min(d, new Date(Date.UTC(yy, mm, 0)).getUTCDate()))}`;
}
/** Nächste Abbuchung, die noch nicht gebucht ist */
export function nextDue(sub) { for (let k = 0; k < 2400; k++) { const d = dueDate(sub, k); if (!sub.done || d > sub.done) return d; } return null; }
/** Kosten aller laufenden Abos, auf einen Monat umgerechnet */
export const perMonth = subs => Math.round((subs || []).filter(s => !s.paused).reduce((n, s) => n + s.amount / (+s.every || 1), 0) * 100) / 100;

/** Fällige Abos als Buchungen eintragen. Gibt den neuen Stand zurück oder null, wenn nichts fällig ist.
 *  done merkt sich die letzte Abbuchung: eine gelöschte Buchung kommt nicht wieder. Feste IDs: zwei Geräte buchen nicht doppelt. */
export function bookDue(state, today) {
  if (!state?.setup || !state.subs?.length) return null;
  const tx = [...state.tx], have = new Set(tx.map(t => t.id)); let hit = false;
  const subs = state.subs.map(s => {
    if (s.paused) return s;
    let done = s.done || null;
    for (let d = nextDue(s); d && d <= today; d = nextDue({ ...s, done })) {
      const id = `abo-${s.id}-${d}`;
      if (!have.has(id)) tx.push({ id, type: 'expense', amount: s.amount, date: d, note: s.name, account: s.account, category: s.category, abo: s.id, created: Date.parse(d) });
      done = d; hit = true;
    }
    return done === (s.done || null) ? s : { ...s, done };
  });
  return hit ? { ...state, tx, subs } : null;
}

/** Gesamtstand (Bank + Bar) aus dem FINANZEN-Datenstand */
export function finBalance(s) {
  if (!s || !s.setup) return null;
  let b = (+s.setup.bankStart || 0) + (+s.setup.cashStart || 0);
  for (const t of s.tx || []) b += t.type === 'income' || t.type === 'correction' ? +t.amount : t.type === 'expense' ? -t.amount : 0;
  return Math.round(b * 100) / 100;
}

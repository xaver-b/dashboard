/** Gesamtstand (Bank + Bar) aus dem FINANZEN-Datenstand */
export function finBalance(s) {
  if (!s || !s.setup) return null;
  let b = (+s.setup.bankStart || 0) + (+s.setup.cashStart || 0);
  for (const t of s.tx || []) b += t.type === 'income' || t.type === 'correction' ? +t.amount : t.type === 'expense' ? -t.amount : 0;
  return Math.round(b * 100) / 100;
}

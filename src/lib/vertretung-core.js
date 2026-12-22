// Vertretungsplan: reine Auswertung ohne Browser und Speicher (App und Server-Funktion "push" benutzen sie gemeinsam).
export const norm = s => String(s || '').trim().toLowerCase();
export const real = s => { const v = String(s || '').trim(); return v && v !== '-' ? v : ''; };

/** entfall | vertretung | info (z. B. „Sondereinsatz Klausur“: Lehrer woanders eingesetzt, kein Ausfall für dich) */
export function kindOf(it) {
  const t = norm(it.text + ' ' + it.reason);
  if (/entf[aä]ll|entf[aä]llt|ausfall|frei/.test(t)) return 'entfall';
  if (real(it.vertr) || (real(it.vuf) && norm(it.vuf) !== norm(it.uf)) || /vertret|raum|tausch|verleg/.test(t)) return 'vertretung';
  return 'info';
}
export const hours = it => (it.hour == null ? '' : it.hourEnd && it.hourEnd > it.hour ? `${it.hour}.–${it.hourEnd}. Std.` : `${it.hour}. Std.`);
export const isMine = (it, codes) => { const s = new Set(codes.map(norm)); return s.has(norm(it.uf)) || !!(real(it.vuf) && s.has(norm(it.vuf))); };

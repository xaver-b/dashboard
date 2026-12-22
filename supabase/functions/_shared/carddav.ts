// Geburtstage aus iCloud-Kontakten (vCard). Reine Funktionen ohne Netzwerk, damit sie testbar sind.
// Das Abrufen per CardDAV passiert in caldav.ts (listBirthdays), weil dort der Login-Helfer liegt.

export interface Birthday { uid: string; name: string; month: number; day: number; year: number | null; }

const unescV = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;:\\])/g, '$1').trim();

/** BDAY-Wert lesen: 1990-05-14, 19900514, --0514, --05-14, 1604-05-14 (Jahr unbekannt), evtl. mit Uhrzeit. */
export function parseBday(value: string, params: Record<string, string> = {}): { month: number; day: number; year: number | null } | null {
  const v = value.trim().split('T')[0];
  let y: number | null = null, mo: number, d: number;
  let m = v.match(/^(\d{4})-?(\d{2})-?(\d{2})$/);
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else {
    m = v.match(/^--(\d{2})-?(\d{2})$/);
    if (!m) return null;
    mo = +m[1]; d = +m[2];
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  // Gültigkeit prüfen (Schaltjahr 2000, damit 29.02. ohne Jahr erlaubt ist)
  const chk = new Date(Date.UTC(y && y !== 1604 ? y : 2000, mo - 1, d));
  if (chk.getUTCMonth() !== mo - 1) return null;
  if (y === 1604 || params['X-APPLE-OMIT-YEAR'] === String(y) || (y != null && y < 1800)) y = null;
  return { month: mo, day: d, year: y };
}

/** Alle Kontakte mit Geburtstag aus einem oder mehreren vCards. */
export function birthdaysFromVcards(text: string): Birthday[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  const out: Birthday[] = [];
  for (const card of unfolded.matchAll(/BEGIN:VCARD\r?\n([\s\S]*?)END:VCARD/gi)) {
    let fn = '', n = '', uid = '', bday: ReturnType<typeof parseBday> = null;
    for (const line of card[1].split(/\r?\n/)) {
      const i = line.indexOf(':'); if (i <= 0) continue;
      const [rawName, ...ps] = line.slice(0, i).split(';');
      const name = rawName.replace(/^[^.]*\./, '').toUpperCase(); // "item1.BDAY" → "BDAY"
      const value = line.slice(i + 1);
      const params: Record<string, string> = {};
      for (const p of ps) { const j = p.indexOf('='); if (j > 0) params[p.slice(0, j).toUpperCase()] = p.slice(j + 1).replace(/^"|"$/g, ''); }
      if (name === 'FN') fn = unescV(value);
      else if (name === 'N') n = value;
      else if (name === 'UID') uid = value.trim();
      else if (name === 'BDAY' && !bday) bday = parseBday(value, params);
    }
    if (!bday) continue;
    let name = fn;
    if (!name && n) {
      const [last = '', first = ''] = n.split(/(?<!\\);/).map(unescV);
      name = [first, last].filter(Boolean).join(' ');
    }
    if (!name) continue;
    out.push({ uid, name, ...bday });
  }
  return out;
}

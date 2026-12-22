// Drei-Wege-Abgleich für den Sync: Was haben dieses Gerät (local) und der Server (remote) seit dem gemeinsamen Stand (base) geändert?
// Beide Änderungen bleiben erhalten, z. B. zwei Buchungen, die auf zwei Geräten eingetragen wurden.
// Haben beide denselben Einzelwert geändert, gewinnt dieses Gerät.

/** JSON mit sortierten Schlüsseln, damit gleiche Inhalte auch gleich aussehen */
export const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);
const same = (a, b) => a === b || stable(a) === stable(b);
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const withIds = a => a.every(x => isObj(x) && x.id != null) && new Set(a.map(x => x.id)).size === a.length;

export function merge(base, local, remote) {
  if (same(local, remote) || same(base, remote)) return local;
  if (same(base, local)) return remote;
  if (isObj(local) && isObj(remote)) return mergeObj(isObj(base) ? base : {}, local, remote);
  if (Array.isArray(local) && Array.isArray(remote)) return mergeArr(Array.isArray(base) ? base : [], local, remote);
  return local;
}

function mergeObj(base, local, remote) {
  const out = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const inL = has(local, k), inR = has(remote, k), inB = has(base, k);
    if (inL && inR) out[k] = merge(base[k], local[k], remote[k]);
    // Auf einer Seite gelöscht: gilt nur, wenn die andere Seite den Wert nicht geändert hat
    else if (inL) { if (!inB || !same(base[k], local[k])) out[k] = local[k]; }
    else if (!inB || !same(base[k], remote[k])) out[k] = remote[k];
  }
  return out;
}

function mergeArr(base, local, remote) {
  if (withIds(base) && withIds(local) && withIds(remote)) return mergeById(base, local, remote);
  // Feste Plätze (z. B. Halbjahre, Stundenzeiten): Platz für Platz
  if (base.length === local.length && base.length === remote.length) return local.map((x, i) => merge(base[i], x, remote[i]));
  // Reine Zahlenlisten hängen an der Position: nicht mischen
  if ([...local, ...remote].some(x => x === null || !['string', 'object'].includes(typeof x))) return local;
  // Lose Listen (Texte, Noten): auf dem Server Hinzugekommenes ergänzen, dort Entferntes weglassen
  const count = a => { const m = new Map(); for (const x of a) { const k = stable(x); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const b = count(base), r = count(remote), gone = new Map();
  for (const [k, n] of b) gone.set(k, Math.max(0, n - (r.get(k) || 0)));
  const out = local.filter(x => { const k = stable(x), n = gone.get(k) || 0; if (n) gone.set(k, n - 1); return !n; });
  const have = count(local);
  for (const x of remote) {
    const k = stable(x), extra = (r.get(k) || 0) - (b.get(k) || 0);
    // Dasselbe auf beiden Geräten hinzugefügt zählt bei Texten nur einmal (z. B. gleicher Kurs)
    if (extra > 0 && !(typeof x === 'string' && have.has(k))) { out.push(x); r.set(k, r.get(k) - 1); }
  }
  return out;
}

function mergeById(base, local, remote) {
  const map = a => new Map(a.map(x => [x.id, x])), B = map(base), L = map(local), R = map(remote);
  const out = [];
  for (const x of local) {
    if (R.has(x.id)) out.push(merge(B.get(x.id), x, R.get(x.id)));
    else if (!B.has(x.id) || !same(B.get(x.id), x)) out.push(x); // neu oder hier geändert; sonst auf dem anderen Gerät gelöscht
  }
  // Neues vom Server hinter seinen dortigen Vorgänger einsortieren
  remote.forEach((x, i) => {
    if (L.has(x.id) || (B.has(x.id) && same(B.get(x.id), x))) return;
    let at = 0;
    for (let k = i - 1; k >= 0; k--) { const j = out.findIndex(y => y.id === remote[k].id); if (j >= 0) { at = j + 1; break; } }
    out.splice(at, 0, x);
  });
  return out;
}

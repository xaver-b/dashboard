// Zukunft → Entwicklung: ein Foto pro Tag.
// Im Dokument zk_e_<Tag> steht nur, welche Datei dazugehört (wird wie alles aus „Zukunft“ verschlüsselt abgeglichen).
// Die Fotos selbst sind zu groß für den normalen Speicher (etwa 5 MB). Sie liegen auf dem Gerät in IndexedDB und
// verschlüsselt im Supabase-Speicher „entwicklung“, unter zufälligem Namen ohne Datum.
import { list, get, put, remove, isDemo } from './store.js';
import { deviceKid, encodeFile, decodeFile } from './crypt.js';
import { sb } from './supabase.js';
import { ls } from './util.js';

const BUCKET = 'entwicklung', PRE = 'zk_e_', DEL = 'dash:face:del';
export const PENDING = 'dash:face:wait'; // main.js: gibt es noch etwas hochzuladen?
const okName = p => /^[0-9a-f]{32}$/.test(p || '');
const newName = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

/** Alle Tage mit Foto, ältester zuerst: [{ day, p }] */
export const faceDays = () => list('docs').filter(d => d.id.startsWith(PRE) && okName(d.p)).map(d => ({ day: d.id.slice(PRE.length), p: d.p })).sort((a, b) => (a.day < b.day ? -1 : 1));
/** Ohne Verschlüsselung wird kein Gesichtsfoto gespeichert */
export const canSave = () => isDemo() || !!deviceKid();

// ---------- Speicher auf dem Gerät ----------
let dbp = null;
const db = () => dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open('dash-face', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('f');
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); };
  r.onerror = () => { dbp = null; rej(new Error('Der Foto-Speicher auf diesem Gerät lässt sich nicht öffnen.')); };
});
async function idb(mode, fn) {
  const tx = (await db()).transaction('f', mode), r = fn(tx.objectStore('f'));
  return new Promise((res, rej) => { tx.oncomplete = () => res(r.result); tx.onerror = tx.onabort = () => rej(tx.error || new Error('Der Speicher auf diesem Gerät ist voll.')); });
}
const local = p => idb('readonly', s => s.get(p));            // { b: Bytes, up: hochgeladen }
const keep = (p, v) => idb('readwrite', s => s.put(v, p));
const drop = p => idb('readwrite', s => s.delete(p));

// ---------- Speichern, Laden, Löschen ----------
export async function saveFace(day, bytes) {
  if (!canSave()) throw new Error('Schalte zuerst in den Einstellungen die Verschlüsselung ein.');
  const p = newName(), old = get('docs', PRE + day)?.p;
  await keep(p, { b: bytes, up: false });
  put('docs', PRE + day, { p, at: new Date().toISOString() });
  ls.set(PENDING, true);
  if (okName(old)) await forget(old);
  flushFaces().catch(e => console.warn('Foto', e));
}
export async function removeFace(day) {
  const p = get('docs', PRE + day)?.p; remove('docs', PRE + day);
  if (okName(p)) { await forget(p); flushFaces().catch(e => console.warn('Foto', e)); }
}
async function forget(p) { ls.set(DEL, [...new Set([...(ls.get(DEL, []) || []), p])]); ls.set(PENDING, true); await drop(p); }

async function folder() {
  const c = await sb(), uid = (await c.auth.getSession()).data?.session?.user?.id;
  if (!uid) throw new Error('Nicht angemeldet');
  return { f: c.storage.from(BUCKET), uid };
}
/** Foto als Bytes: vom Gerät, sonst vom Server (und dann für später hier behalten) */
export async function loadFace(p) {
  if (!okName(p)) throw new Error('Foto nicht gefunden');
  const have = await local(p).catch(() => null); if (have) return have.b;
  if (isDemo()) throw new Error('Foto nicht gefunden');
  const { f, uid } = await folder(), { data, error } = await f.download(`${uid}/${p}`);
  if (error) throw new Error(navigator.onLine === false ? 'Dafür brauchst du Internet.' : 'Dieses Foto ist noch nicht hochgeladen.');
  const b = await decodeFile(p, new Uint8Array(await data.arrayBuffer()));
  keep(p, { b, up: true }).catch(() => {});
  return b;
}

let running = null;
/** Wartende Fotos hochladen und gelöschte auf dem Server entfernen. Klappt es nicht, versucht es der nächste Start wieder. */
export function flushFaces() { return running ||= flush().finally(() => { running = null; }); }
async function flush() {
  if (isDemo() || !ls.get(PENDING) || !deviceKid() || navigator.onLine === false) return;
  const { f, uid } = await folder();
  const wait = async () => { const out = []; for (const { p } of faceDays()) { const r = await local(p); if (r && !r.up) out.push([p, r]); } return out; };
  for (const [p, r] of await wait()) {
    const { error } = await f.upload(`${uid}/${p}`, new Blob([await encodeFile(p, r.b)], { type: 'application/octet-stream' }), { contentType: 'application/octet-stream', upsert: true });
    if (error) throw new Error(error.message);
    if (await local(p)) await keep(p, { b: r.b, up: true }); // inzwischen gelöscht: nicht wiederbeleben
  }
  const gone = ls.get(DEL, []) || [];
  if (gone.length) { const { error } = await f.remove(gone.map(p => `${uid}/${p}`)); if (error) throw new Error(error.message); ls.set(DEL, (ls.get(DEL, []) || []).filter(p => !gone.includes(p))); }
  if (!(ls.get(DEL, []) || []).length && !(await wait()).length) ls.del(PENDING);
}
/** Wie viele Fotos sind noch nicht auf dem Server? */
export async function waiting() { if (isDemo()) return 0; let n = 0; for (const { p } of faceDays()) { const r = await local(p).catch(() => null); if (r && !r.up) n++; } return n; }

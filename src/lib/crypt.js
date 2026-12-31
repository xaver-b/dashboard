// Ende-zu-Ende-Verschlüsselung: Was hier als "geheim" gilt, verlässt das Gerät nur verschlüsselt (AES-256-GCM).
// Ein zufälliger Datenschlüssel verschlüsselt die Einträge. Er liegt auf jedem deiner Geräte und, eingepackt mit deinem
// Passwort und noch einmal mit dem Notfall-Code, im Dokument "crypt" auf dem Server. Passwort und Code kennt der Server nie.
import { ls } from './util.js';

const KEY = 'dash:crypt'; // { kid, key } auf diesem Gerät
/** Ganze Tabellen und einzelne Dokumente. Gleiche Liste wie in supabase/migrations/007_abi_habits.sql (Test vergleicht beide). */
export const SECRET_TABLES = ['notes', 'journal', 'exams', 'habits', 'habit_logs'];
export const SECRET_DOCS = '^(finanzen$|abi$|abi_summary$|journal_questions$|note_folders$|cal_|ev_|bd_|sub_|subd_|zk_)';
const RE = new RegExp(SECRET_DOCS);
export const isSecret = (t, id) => SECRET_TABLES.includes(t) || (t === 'docs' && RE.test(id));
export const isEnc = d => typeof d?.enc === 'string' && typeof d?.kid === 'string';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rnd = n => crypto.getRandomValues(new Uint8Array(n));

async function sealRaw(key, bytes, aad) {
  const iv = rnd(12), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
const openRaw = async (key, u, aad) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: enc.encode(aad) }, key, u.subarray(12)));
const seal = async (key, bytes, aad) => b64(await sealRaw(key, bytes, aad));
const open = (key, text, aad) => openRaw(key, unb64(text), aad);
const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function fromSecret(secret, salt, iter) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return aes(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, 256));
}
async function wrap(raw, kid, secret, iter) {
  const salt = rnd(16); return { salt: b64(salt), iter, box: await seal(await fromSecret(secret, salt, iter), raw, 'key|' + kid) };
}

// ---------- Schlüssel auf diesem Gerät ----------
let cache = null; // { kid, key: CryptoKey }
export const deviceKid = () => ls.get(KEY)?.kid || null;
export const forgetKey = () => { cache = null; ls.del(KEY); };
async function keyFor(kid) {
  const s = ls.get(KEY); if (!s || s.kid !== kid) return null;
  if (cache?.kid !== kid) cache = { kid, key: await aes(unb64(s.key)) };
  return cache.key;
}
function saveKey(kid, raw) {
  cache = null;
  if (!ls.set(KEY, { kid, key: b64(raw) })) throw new Error('Der Speicher auf diesem Gerät ist voll, deshalb wurde nichts geändert.');
}

// ---------- Einträge ----------
export async function encode(t, id, data) {
  const kid = deviceKid(), key = await keyFor(kid);
  if (!key) throw new Error('Auf diesem Gerät fehlt der Schlüssel');
  return { enc: await seal(key, enc.encode(JSON.stringify(data)), `${t}|${id}`), kid };
}
/** Zeile vom Server lesbar machen. null = hier fehlt der Schlüssel, oder der Eintrag ist beschädigt */
export async function decode(t, row) {
  if (!isEnc(row.data)) return row;
  const key = await keyFor(row.data.kid); if (!key) return null;
  try { return { ...row, data: JSON.parse(dec.decode(await open(key, row.data.enc, `${t}|${row.id}`))) }; }
  catch (e) { console.warn('Eintrag nicht lesbar', t, row.id, e); return null; }
}

/** Dateien (Fotos) ver- und entschlüsseln. name gehört dazu: Vertauscht jemand auf dem Server zwei Dateien, fällt das auf */
async function deviceKey() { const k = await keyFor(deviceKid()); if (!k) throw new Error('Auf diesem Gerät fehlt der Schlüssel'); return k; }
export const encodeFile = async (name, bytes) => sealRaw(await deviceKey(), bytes, 'file|' + name);
export const decodeFile = async (name, bytes) => openRaw(await deviceKey(), bytes, 'file|' + name);

// ---------- Passwort und Notfall-Code ----------
export const MIN_PW = 10, ITER = 600000, CODE_ITER = 100000;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne 0, O, 1 und I
export const newCode = () => [...rnd(32)].map((b, i) => (i && i % 4 === 0 ? '-' : '') + ABC[b & 31]).join('');
const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
const cleanPw = s => String(s).normalize('NFC');

/** Neuen Datenschlüssel erzeugen. Gibt das Dokument für den Server zurück; keep() legt den Schlüssel auf dem Gerät ab. */
export async function create(password, code) {
  const raw = rnd(32), kid = b64(rnd(9));
  const [pw, rec] = await Promise.all([wrap(raw, kid, cleanPw(password), ITER), wrap(raw, kid, cleanCode(code), CODE_ITER)]);
  return { meta: { v: 1, kid, pw, rec, at: new Date().toISOString() }, keep: () => saveKey(kid, raw) };
}
/** Mit Passwort oder Notfall-Code entsperren. false = falsch */
export async function unlock(meta, secret, isCode = false) {
  const w = isCode ? meta.rec : meta.pw;
  let raw;
  try { raw = await open(await fromSecret(isCode ? cleanCode(secret) : cleanPw(secret), unb64(w.salt), w.iter), w.box, 'key|' + meta.kid); } catch { return false; }
  saveKey(meta.kid, raw); return true;
}
/** Neues Passwort und/oder neuer Notfall-Code. Die Einträge müssen dafür nicht neu verschlüsselt werden. */
export async function rewrap(meta, { password, code }) {
  const s = ls.get(KEY); if (s?.kid !== meta.kid) throw new Error('Auf diesem Gerät fehlt der Schlüssel');
  const raw = unb64(s.key), out = { ...meta };
  if (password) out.pw = await wrap(raw, meta.kid, cleanPw(password), ITER);
  if (code) out.rec = await wrap(raw, meta.kid, cleanCode(code), CODE_ITER);
  return out;
}

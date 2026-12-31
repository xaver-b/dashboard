// Offline-fähiger Datenspeicher mit Sync zu Supabase.
// Jede Tabelle hat dieselbe Form: (user_id, id, data jsonb, deleted, updated_at).
// Lokal liegt eine Kopie im localStorage; Änderungen landen in einer Warteschlange (Outbox)
// und werden hochgeladen, sobald Internet da ist. Beim Herunterladen gewinnt der Server,
// außer ein Eintrag hat noch eine lokale, nicht hochgeladene Änderung.
// Hat inzwischen ein anderes Gerät denselben Eintrag geändert, werden beide Stände zusammengeführt (merge.js);
// dafür merkt sich "bases" zu jeder wartenden Änderung den Server-Stand, von dem sie ausging.
import { sb } from './supabase.js';
import { ls, uid, debounce } from './util.js';
import { merge, stable } from './merge.js';
import { SECRET_TABLES, isSecret, isEnc, deviceKid, forgetKey, encode, decode, create, rewrap } from './crypt.js';

export const TABLES = ['docs', 'todos', 'lessons', 'exams', 'notes', 'habits', 'habit_logs', 'journal'];

const rows = {};        // table -> Map(id -> {id, data, deleted, updated_at})
let outbox = {};        // "table|id" -> Änderungszähler
let bases = {};         // "table|id" -> Server-Stand vor der wartenden Änderung (null = neu angelegt)
let cursors = {};       // table -> letzter updated_at vom Server
let rev = 0;
let localOnly = false;  // Demo-Modus ohne Server
const listeners = new Set();
export const status = { state: 'idle', last: null, error: null, full: false }; // full = Gerätespeicher voll

export const isDemo = () => localOnly;

const keyRows = t => 'dash:t:' + t;

export function initStore({ demo = false, user = null } = {}) {
  localOnly = demo;
  // Meldet sich ein anderes Konto an, dürfen sich die Daten nicht mischen
  if (user) { const prev = ls.get('dash:uid', null); if (prev && prev !== user) clearStore(); ls.set('dash:uid', user); }
  ver = ls.get(VER); touched.clear();
  outbox = ls.get('dash:outbox', {}) || {};
  bases = ls.get('dash:base', {}) || {};
  cursors = ls.get('dash:cursors', {}) || {}; savedCursors = { ...cursors };
  for (const t of TABLES) {
    const arr = ls.get(keyRows(t), []) || [];
    // Fertig gelöschte Einträge braucht das Gerät nicht mehr (auf dem Server bleiben sie als gelöscht markiert)
    rows[t] = new Map(arr.filter(r => !r.deleted || outbox[t + '|' + r.id]).map(r => [r.id, r]));
  }
  dropUnread(); if (!demo) newList();
  status.last = ls.get('dash:lastsync', null);
  // Beim Verlassen speichern: Was andere Bereiche erst danach ablegen (z. B. eine offene Notiz), schreibt queue() sofort
  const leave = () => { leaving = true; persistNow(); }, back = () => { leaving = false; };
  window.addEventListener('pagehide', leave); window.addEventListener('pageshow', back);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? back() : leave());
  window.addEventListener('storage', e => { if (e.key === VER) adopt(); });
  if (!demo) {
    // Herunterladen bei jedem Öffnen, bei offener App alle 2 Stunden; Hochladen passiert nach Änderungen (3 s Pause) und beim Verlassen.
    window.addEventListener('online', () => syncIfDue());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') syncOnOpen();
      else if (pendingCount()) upload();
    });
    window.addEventListener('pagehide', () => { if (pendingCount()) upload(); });
    setInterval(() => { if (document.visibilityState === 'visible') syncIfDue(); }, 60000);
    document.addEventListener('focusout', () => setTimeout(flushDeferred, 60));
  }
}

export function clearStore() {
  forgetKey();
  for (const t of TABLES) { ls.del(keyRows(t)); rows[t] = new Map(); }
  outbox = {}; bases = {}; cursors = {}; savedCursors = {}; dirty.clear(); touched.clear();
  for (const k of ['dash:outbox', 'dash:base', 'dash:cursors', 'dash:lastsync', 'dash:uid', 'dash:f1:at', 'dash:subs:at', DONE, 'dash:cal:lastcal', 'nt:collapsed', 'dash:fit:draft', 'dash:face:wait', 'dash:face:del', ...CACHES]) ls.del(k);
  globalThis.caches?.delete('weather').catch(() => {});
}

// ---------- Verschlüsselung (crypt.js) ----------
// Auf dem Gerät liegen die Einträge lesbar, auf dem Server verschlüsselt. Ver- und entschlüsselt wird nur beim Hoch- und Herunterladen.
// DONE: Dieses Gerät hat geprüft, dass auf dem Server nichts Lesbares mehr liegt. Kommt ein Bereich zur Verschlüsselung dazu, LIST erhöhen:
// Dann prüft jedes Gerät noch einmal und holt alles Verschlüsselte einmal neu (die alte Version hat davon vielleicht etwas übersprungen).
const DONE = 'dash:crypt:done', LISTV = 'dash:crypt:list', LIST = 2;
function newList() {
  if (ls.get(LISTV) === LIST) return;
  ls.del(DONE); if (cryptMeta()) reload(['docs', ...SECRET_TABLES]);
  ls.set(LISTV, LIST);
}
export const cryptMeta = () => getDoc('crypt');
/** Verschlüsselung ist eingerichtet, aber dieses Gerät kennt den Schlüssel (noch) nicht */
export const isLocked = () => { const m = cryptMeta(); return !!m && deviceKid() !== m.kid; };
const reload = ts => { for (const t of ts) { delete cursors[t]; delete savedCursors[t]; } ls.set('dash:cursors', savedCursors); ls.del('dash:lastsync'); status.last = null; };
/** Nach dem Entsperren: alles Verschlüsselte noch einmal holen, diesmal lesbar */
export const afterUnlock = () => reload(['docs', ...SECRET_TABLES]);
/** Eine ältere App-Version auf diesem Gerät hat Verschlüsseltes geladen, ohne es zu verstehen: wegwerfen und neu holen */
function dropUnread() {
  const bad = new Set();
  for (const t of TABLES) for (const [id, r] of rows[t]) {
    const k = t + '|' + id;
    if (!isEnc(r.data) && !isEnc(bases[k]?.data)) continue;
    rows[t].delete(id); delete outbox[k]; delete bases[k]; bad.add(t); save(t, id);
  }
  if (bad.size) { reload(bad); persistNow(); }
}
function setMeta(r) { rows.docs.set('crypt', r); save('docs', 'crypt'); persistNow(); }
const one = async q => { const { data, error } = await q; if (error) throw new Error(/duplicate|unique/i.test(error.message) ? 'Die Verschlüsselung ist schon eingerichtet. Synchronisiere und gib dort dein Passwort ein.' : error.message); if (!data?.length) throw new Error('Der Server hat nichts gespeichert'); return data[0]; };
/** Verschlüsselung einschalten und alles auf dem Server umwandeln */
export async function startCrypt(password, code) {
  if (localOnly) throw new Error('Im Demo-Modus geht das nicht.');
  await sync();
  if (cryptMeta()) throw new Error('Die Verschlüsselung ist schon eingerichtet.');
  if (status.state !== 'ok') throw new Error(status.state === 'offline' ? 'Dafür brauchst du Internet.' : status.error || 'Gerade ging das Synchronisieren nicht. Versuch es gleich noch einmal.');
  const { meta, keep } = await create(password, code), db = await sb();
  keep(); // erst auf dem Gerät sichern, dann auf dem Server
  try { setMeta(await one(db.from('docs').insert({ id: 'crypt', data: { value: meta } }).select('id,data,deleted,updated_at'))); }
  catch (e) { forgetKey(); throw e; }
  await sync();
  if (status.state === 'error') throw new Error('Eingerichtet, aber noch nicht alles umgewandelt. Tippe auf „Jetzt synchronisieren“. ' + status.error);
}
export const cryptDone = () => !!ls.get(DONE);
/** Neues Passwort und/oder neuer Notfall-Code */
export async function changeCrypt(o) {
  const db = await sb(), now = await one(db.from('docs').select('id,data,deleted,updated_at').in('id', ['crypt']));
  const value = await rewrap(now.data.value, o);
  setMeta(await one(db.from('docs').update({ data: { value } }).eq('id', 'crypt').select('id,data,deleted,updated_at')));
}
/** Alles Private, das noch lesbar auf dem Server liegt (auch Gelöschtes), verschlüsseln. Bricht es ab, macht der nächste Sync weiter. */
async function encryptRest() {
  const db = await sb(), ask = async q => { const { data, error } = await q; if (error) throw new Error('Verschlüsseln: ' + error.message); return data || []; };
  for (let round = 0; round < 4; round++) {
    let open = 0;
    for (const t of ['docs', ...SECRET_TABLES]) {
      const ids = [];
      for (let from = ''; ;) {
        const got = await ask(db.from(t).select('id').is('data->>enc', null).gt('id', from).order('id', { ascending: true }).limit(1000));
        ids.push(...got.map(r => r.id).filter(id => isSecret(t, id)));
        if (got.length < 1000) break;
        from = got[got.length - 1].id;
      }
      open += ids.length;
      for (const part of chunks(ids, 10)) {
        const got = await ask(db.from(t).select('id,data,updated_at').in('id', part));
        // Nur ersetzen, wenn sich der Eintrag seit dem Lesen nicht geändert hat
        await Promise.all(got.filter(r => !isEnc(r.data)).map(async r => ask(db.from(t).update({ data: await encode(t, r.id, r.data) }).eq('id', r.id).eq('updated_at', r.updated_at).select('id'))));
      }
    }
    if (!open) { ls.set(DONE, true); return; }
  }
  throw new Error('Verschlüsseln: noch nicht ganz fertig, beim nächsten Synchronisieren geht es weiter');
}

// ---------- Auf dem Gerät speichern ----------
// Reihenfolge: erst die Einträge, dann Warteschlange und Lesezeichen. So zeigt ein Lesezeichen nie auf Daten, die lokal fehlen.
const CACHES = ['dash:weather']; // kommt jederzeit neu aus dem Netz
const dirty = new Set();
let metaDirty = false, savedCursors = {}, leaving = false;
// Zwei Fenster auf einem Gerät: VER ändert sich bei jedem Speichern. Hat das andere Fenster seit unserem letzten Lesen gespeichert,
// wird erst dessen Stand übernommen. touched = hier geänderte, noch nicht gespeicherte Einträge, die behalten wir.
const VER = 'dash:ver', touched = new Set();
let ver = null;
function adopt() {
  const now = ls.get(VER); if (now === ver) return;
  ver = now;
  const take = (key, mine) => { const o = ls.get(key, {}) || {}; for (const k of touched) if (k in mine) o[k] = mine[k]; else delete o[k]; return o; };
  outbox = take('dash:outbox', outbox); bases = take('dash:base', bases);
  const cur = ls.get('dash:cursors', {}) || {}, changed = [];
  for (const t of TABLES) {
    if (!cur[t]) delete cursors[t]; else if (!cursors[t] || cur[t] > cursors[t]) cursors[t] = cur[t];
    const next = new Map((ls.get(keyRows(t), []) || []).filter(r => !r.deleted || outbox[t + '|' + r.id]).map(r => [r.id, r]));
    for (const k of touched) if (k.startsWith(t + '|')) { const id = k.slice(t.length + 1), r = rows[t].get(id); if (r) next.set(id, r); else next.delete(id); }
    if (JSON.stringify([...next.values()]) !== JSON.stringify([...rows[t].values()])) changed.push(t);
    rows[t] = next;
  }
  savedCursors = { ...cur }; status.last = ls.get('dash:lastsync', status.last);
  for (const t of changed) emit(t, 'remote');
}
function write(k, v) {
  if (ls.set(k, v)) return true;
  CACHES.forEach(ls.del); // Speicher voll: Zwischenspeicher opfern und noch einmal versuchen
  return ls.set(k, v);
}
export function persistNow() {
  if (!dirty.size && !metaDirty) return; // nichts geändert (ein zweites offenes Fenster soll nichts überschreiben)
  adopt();
  let ok = true;
  for (const t of [...dirty]) if (write(keyRows(t), [...rows[t].values()])) dirty.delete(t); else ok = false;
  if (!write('dash:base', bases)) ok = false;
  if (!write('dash:outbox', outbox)) ok = false;
  for (const t of TABLES) if (!dirty.has(t) && cursors[t]) savedCursors[t] = cursors[t];
  ls.set('dash:cursors', savedCursors);
  metaDirty = !ok; if (ok) touched.clear();
  ls.set(VER, ver = uid());
  if (status.full === ok) { status.full = !ok; emit('_status', 'status'); }
}
const persistSoon = debounce(persistNow, 150);
function save(t, ...ids) { dirty.add(t); for (const id of ids) touched.add(t + '|' + id); metaDirty = true; persistSoon(); }

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const rawEmit = (table, source) => listeners.forEach(fn => { try { fn(table, source); } catch (e) { console.error(e); } });

// Fokus-Schutz: Server-Änderungen zeichnen Module neu und würden ein Eingabefeld unter dem Cursor wegnehmen.
// Solange getippt wird, werden sie zurückgestellt und nach dem Verlassen des Feldes nachgeholt.
const deferred = new Set();
function isEditing() {
  const el = document.activeElement;
  if (!el || el === document.body || !el.matches) return false;
  if (el.matches('input')) return !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/i.test(el.type);
  return el.matches('textarea, select, [contenteditable]:not([contenteditable="false"])');
}
// Tipp-Schutz: Wird gerade getippt/gedrückt, zeichnen Server-Änderungen und Timer nichts neu. Sonst ersetzt ein Neuzeichnen
// den Knopf zwischen Finger-runter und Finger-hoch, und der Tipp geht verloren (z. B. beim Abhaken oder bei „✕“).
let pressing = false, pressT = 0;
const pressEnd = ms => { clearTimeout(pressT); pressT = setTimeout(() => { pressing = false; flushDeferred(); runIdle(); }, ms); };
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { pressing = true; pressEnd(1500); }, true);
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => pressEnd(80), true);
}
const idleFns = new Map();
/** Führt fn sofort aus – oder erst, wenn der Finger/die Maus wieder oben ist. Gleicher key: nur das letzte zählt. */
export function whenIdle(key, fn) { if (!pressing) fn(); else idleFns.set(key, fn); }
function runIdle() { const fs = [...idleFns.values()]; idleFns.clear(); for (const f of fs) { try { f(); } catch (e) { console.error(e); } } }
// Beim Tippen aufgeschobener Abgleich: wantPull = herunterladen, wantMerge = Zusammenführen + hochladen
let wantPull = false, wantMerge = false;
const pressed = async () => { while (pressing) await new Promise(r => setTimeout(r, 60)); };
function flushDeferred() {
  if (isEditing() || pressing) return;
  const ts = [...deferred]; deferred.clear();
  for (const t of ts) rawEmit(t, 'remote');
  if (wantPull || wantMerge) run(wantPull);
}
const emit = (table, source) => {
  if (source === 'remote' && (isEditing() || pressing)) { deferred.add(table); return; }
  if (source === 'remote') deferred.delete(table);
  rawEmit(table, source);
};

/** Alle (nicht gelöschten) Einträge einer Tabelle als {id, ...data}. */
export function list(table) {
  const out = [];
  for (const r of rows[table].values()) if (!r.deleted) out.push({ ...r.data, id: r.id, _updated: r.updated_at });
  return out;
}
export function get(table, id) {
  const r = rows[table].get(id);
  return r && !r.deleted ? { ...r.data, id: r.id } : null;
}
export function put(table, id, data) {
  const { id: _i, _updated, ...clean } = data || {};
  const old = rows[table].get(id);
  rows[table].set(id, { id, data: clean, deleted: false, updated_at: new Date().toISOString() });
  queue(table, id, old);
}
export function remove(table, id) {
  const r = rows[table].get(id);
  if (!r) return;
  rows[table].set(id, { ...r, deleted: true, updated_at: new Date().toISOString() });
  queue(table, id, r);
}
// Große Dokumente (Abi, Finanzen, Einstellungen) liegen in "docs" unter einem festen Schlüssel
export const getDoc = (key, def = null) => { const r = rows.docs.get(key); return r && !r.deleted ? r.data.value : def; };
export const putDoc = (key, value) => put('docs', key, { value });

function queue(table, id, old) {
  const k = table + '|' + id;
  if (!(k in outbox)) bases[k] = old ? { data: old.data, deleted: !!old.deleted, updated_at: old.updated_at } : null;
  outbox[k] = Date.now() + ++rev / 1000; // auch nach einem Neustart eindeutig
  save(table, id);
  if (leaving) persistNow();
  emit(table, 'local');
  if (!localOnly && !running && status.state !== 'pending' && status.state !== 'offline') setStatus('pending');
  if (leaving && !localOnly) upload(); else scheduleFlush();
}
const scheduleFlush = debounce(() => upload(), 3000);

const SYNC_EVERY = 2 * 60 * 60 * 1000;
let openDue = false; // seit dem Öffnen noch nicht abgeglichen (z. B. weil kein Netz da war)
const isDue = () => openDue || !status.last || Date.now() - new Date(status.last).getTime() > SYNC_EVERY;
/** Vollständiger Sync nur, wenn der letzte länger als 2 Stunden her ist; sonst nur Ausstehendes hochladen. */
export function syncIfDue() {
  if (localOnly) return Promise.resolve();
  if (isDue()) return sync();
  return pendingCount() ? upload() : Promise.resolve();
}

/** App geöffnet oder wieder in den Vordergrund geholt: abgleichen, bei schnellem Hin und Her höchstens einmal pro Minute */
export async function syncOnOpen() {
  if (localOnly) return;
  if (status.last && Math.abs(Date.now() - new Date(status.last).getTime()) < 60000) return syncIfDue();
  openDue = true;
  await sync();
  // Direkt nach dem Aufwachen ist das Netz am Handy oft noch nicht da
  if (openDue && status.state === 'error') setTimeout(() => { if (openDue && document.visibilityState === 'visible') syncIfDue(); }, 4000);
}

export const pendingCount = () => Object.keys(outbox).length;

let running = null;
/** Nur hochladen (kein Herunterladen). */
export function upload() { return run(false); }
/** Hochladen + Herunterladen (Sync-Knopf, beim Öffnen, alle 2 Stunden). */
export function sync() { return run(true); }
function run(full) {
  if (localOnly) { setStatus('local'); return Promise.resolve(); }
  if (!navigator.onLine) { setStatus('offline'); return Promise.resolve(); }
  if (running) return running.then(() => full ? run(true) : (pendingCount() ? scheduleFlush() : undefined));
  running = (async () => {
    setStatus('syncing');
    try {
      wantMerge = false; if (full) wantPull = false;
      const err = await flush();
      if (full) {
        if (await pull()) { openDue = false; status.last = new Date().toISOString(); ls.set('dash:lastsync', status.last); }
        else wantPull = true;
        if (cryptMeta() && !isLocked() && !cryptDone()) await encryptRest();
      }
      if (err) throw err;
      setStatus(pendingCount() || wantPull ? 'pending' : 'ok');
    } catch (e) {
      console.warn('Sync-Fehler', e);
      status.error = e.message || String(e);
      setStatus(navigator.onLine ? 'error' : 'offline');
    } finally { running = null; if (wantPull || wantMerge) setTimeout(flushDeferred, 300); }
  })();
  return running;
}
function setStatus(s) { status.state = s; if (s !== 'error') status.error = null; emit('_status', 'status'); }

const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** Wartende Änderungen hochladen. Ein Fehler in einer Tabelle hält die anderen nicht auf; er wird zurückgegeben. */
async function flush() {
  const snap = { ...outbox }, byTable = {};
  let err = null;
  const locked = isLocked(); // ohne Schlüssel bleibt Privates auf dem Gerät und wartet
  for (const k of Object.keys(snap)) { const [t, id] = k.split(/\|(.*)/s); if (!(locked && isSecret(t, id))) (byTable[t] ||= []).push(id); }
  for (const [t, ids] of Object.entries(byTable)) {
    try { for (const part of chunks(ids, 50)) await flushPart(t, part, snap); }
    catch (e) { err ||= new Error(`${t}: ${e.message}`); }
  }
  persistNow();
  return err;
}
async function flushPart(t, ids, snap) {
  const db = await sb(), key = id => t + '|' + id;
  const ask = async q => { const { data, error } = await q; if (error) throw new Error(error.message); return data || []; };
  // Hat ein anderes Gerät einen dieser Einträge geändert, seit wir ihn zuletzt gesehen haben?
  const heads = await ask(db.from(t).select('id,updated_at').in('id', ids));
  const foreign = heads.filter(h => key(h.id) in bases && bases[key(h.id)]?.updated_at !== h.updated_at).map(h => h.id);
  const held = new Set();
  if (foreign.length) {
    const raw = await ask(db.from(t).select('id,data,deleted,updated_at').in('id', foreign));
    const theirs = (await Promise.all(raw.map(r => decode(t, r)))).filter((r, i) => r || !held.add(raw[i].id));
    await pressed();
    let changed = false;
    for (const r of theirs) { const x = resolve(t, r); if (x === 'wait') held.add(r.id); else if (x) changed = true; }
    save(t, ...theirs.map(r => r.id)); if (changed) emit(t, 'remote');
  }
  for (const id of ids) if (!rows[t].has(id)) { delete outbox[key(id)]; delete bases[key(id)]; touched.add(key(id)); metaDirty = true; }
  const sent = new Map(ids.filter(id => !held.has(id)).map(id => [id, rows[t].get(id)]).filter(([, r]) => r));
  if (!sent.size) return;
  const hide = !!cryptMeta(), out = await Promise.all([...sent.values()].map(async r => ({ id: r.id, data: hide && isSecret(t, r.id) ? await encode(t, r.id, r.data) : r.data, deleted: !!r.deleted })));
  // Merken, was unterwegs ist: Kommt es an, aber die Antwort geht verloren, ist es beim nächsten Mal unser eigener Stand und kein fremder
  for (const [id, r] of sent) bases[key(id)] = { updated_at: null, ...bases[key(id)], sent: sig(r) };
  save(t, ...sent.keys()); persistNow();
  const done = await ask(db.from(t).upsert(out, { onConflict: 'user_id,id' }).select('id,updated_at'));
  for (const { id, updated_at } of done) {
    const k = key(id), r = sent.get(id); if (!r) continue;
    touched.add(k);
    if (!(k in outbox)) { delete bases[k]; continue; } // ein zweites Fenster war schneller
    if (outbox[k] !== snap[k]) { bases[k] = { data: r.data, deleted: !!r.deleted, updated_at }; continue; } // während des Hochladens weiter geändert
    delete outbox[k]; delete bases[k];
    if (r.deleted) rows[t].delete(id); else rows[t].set(id, { ...rows[t].get(id), updated_at });
  }
  save(t);
}

const sig = r => stable([!!r.deleted, r.data]);
/** Fremde Änderung an einem Eintrag mit wartender eigener Änderung. true = Inhalt hier hat sich geändert, 'wait' = erst nach dem Tippen. */
function resolve(t, theirs) {
  const k = t + '|' + theirs.id, base = bases[k], mine = rows[t].get(theirs.id);
  if (!mine || (base && base.deleted === !!theirs.deleted && stable(base.data) === stable(theirs.data))) { bases[k] = theirs; return false; }
  if (base?.sent && base.sent === sig(theirs)) { bases[k] = theirs; return false; } // unser eigener Stand, nur die Antwort fehlte
  if (isEditing()) { wantMerge = true; return 'wait'; }
  let data = mine.data;
  if (mine.deleted) data = theirs.data;                 // hier gelöscht: bleibt gelöscht, der Server behält den neuesten Inhalt
  else if (!theirs.deleted) {
    // Notiz auf beiden Geräten umgeschrieben: Text lässt sich nicht sicher mischen, also beide Fassungen behalten
    const text = d => d?.html ?? d?.body ?? '', b = text(base?.data);
    if (t === 'notes' && text(theirs.data) !== b && text(data) !== b && text(theirs.data) !== text(data))
      put('notes', uid(), { ...theirs.data, title: `${theirs.data.title || 'Notiz'} (Fassung vom anderen Gerät)`, pinned: false });
    data = merge(base?.data, data, theirs.data);
  }
  bases[k] = { data: theirs.data, deleted: !!theirs.deleted, updated_at: theirs.updated_at };
  if (stable(data) === stable(mine.data)) return false;
  rows[t].set(theirs.id, { ...mine, data });
  return true;
}

async function fetchNew(db, t) {
  const out = [];
  for (let from = cursors[t]; ;) {
    let q = db.from(t).select('id,data,deleted,updated_at').order('updated_at', { ascending: true }).limit(1000);
    if (from) q = q.gt('updated_at', from);
    const { data, error } = await q;
    if (error) throw new Error(`${t}: ${error.message}`);
    // Ohne Schlüssel (Gerät noch gesperrt) bleibt Verschlüsseltes draußen; nach dem Entsperren wird es neu geholt
    out.push(...await Promise.all(data.map(async r => await decode(t, r) || { ...r, data: null })));
    if (data.length < 1000) return out;
    from = data[data.length - 1].updated_at;
  }
}
/** Neues herunterladen. false = verschoben, weil gerade getippt wird (sonst überschreibt das Feld danach die neuen Daten). */
async function pull() {
  if (isEditing()) return false;
  const db = await sb(), got = await Promise.all(TABLES.map(t => fetchNew(db, t)));
  await pressed();
  if (isEditing()) return false;
  const changed = [];
  TABLES.forEach((t, i) => {
    let diff = false;
    for (const r of got[i]) {
      cursors[t] = r.updated_at;
      if (outbox[t + '|' + r.id] || (!r.data && !r.deleted)) continue;
      const loc = rows[t].get(r.id);
      if (r.deleted) { if (rows[t].delete(r.id)) diff = true; }
      else if (loc && stable(loc.data) === stable(r.data)) rows[t].set(r.id, { ...loc, updated_at: r.updated_at }); // gleicher Inhalt: kein Neuzeichnen
      else { rows[t].set(r.id, r); diff = true; }
    }
    if (got[i].length) save(t, ...got[i].map(r => r.id).filter(id => !outbox[t + '|' + id]));
    if (diff) changed.push(t);
  });
  persistNow();
  for (const t of changed) emit(t, 'remote');
  return true;
}

/** Alles als JSON (für ein eigenes Backup). */
export function exportAll() {
  const o = { exported: new Date().toISOString() };
  for (const t of TABLES) o[t] = [...rows[t].values()].filter(r => !r.deleted && !(t === 'docs' && r.id === 'crypt'));
  return o;
}
/** Backup zurückholen: ergänzt nur, was fehlt. Vorhandenes bleibt, wie es ist. Gibt die Anzahl zurück, null = keine Backup-Datei. */
export function importMissing(o) {
  if (!o || typeof o !== 'object' || !TABLES.some(t => Array.isArray(o[t]))) return null;
  let n = 0;
  for (const t of TABLES) {
    const hit = [];
    for (const r of Array.isArray(o[t]) ? o[t] : []) {
      if (!r || typeof r.id !== 'string' || !r.id || r.id.length > 200 || !r.data || typeof r.data !== 'object' || isEnc(r.data) || (t === 'docs' && ['crypt', 'backup'].includes(r.id))) continue;
      const old = rows[t].get(r.id); if (old && !old.deleted) continue;
      const k = t + '|' + r.id;
      if (!(k in outbox)) bases[k] = old ? { data: old.data, deleted: !!old.deleted, updated_at: old.updated_at } : null;
      rows[t].set(r.id, { id: r.id, data: r.data, deleted: false, updated_at: new Date().toISOString() });
      outbox[k] = Date.now() + ++rev / 1000; hit.push(r.id); n++;
    }
    if (hit.length) { save(t, ...hit); emit(t, 'local'); }
  }
  if (n) { persistNow(); if (!localOnly) scheduleFlush(); }
  return n;
}

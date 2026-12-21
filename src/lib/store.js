// Offline-fähiger Datenspeicher mit Sync zu Supabase.
// Jede Tabelle hat dieselbe Form: (user_id, id, data jsonb, deleted, updated_at).
// Lokal liegt eine Kopie im localStorage; Änderungen landen in einer Warteschlange (Outbox)
// und werden hochgeladen, sobald Internet da ist. Beim Herunterladen gewinnt der Server,
// außer ein Eintrag hat noch eine lokale, nicht hochgeladene Änderung.
import { sb } from './supabase.js';
import { ls, debounce } from './util.js';

export const TABLES = ['docs', 'todos', 'lessons', 'exams', 'notes', 'habits', 'habit_logs', 'journal'];

const rows = {};        // table -> Map(id -> {id, data, deleted, updated_at})
let outbox = {};        // "table|id" -> Änderungszähler
let cursors = {};       // table -> letzter updated_at vom Server
let rev = 0;
let localOnly = false;  // Demo-Modus ohne Server
const listeners = new Set();
export const status = { state: 'idle', last: null, error: null };

const keyRows = t => 'dash:t:' + t;

export function initStore({ demo = false } = {}) {
  localOnly = demo;
  for (const t of TABLES) {
    const arr = ls.get(keyRows(t), []) || [];
    rows[t] = new Map(arr.map(r => [r.id, r]));
  }
  outbox = ls.get('dash:outbox', {}) || {};
  cursors = ls.get('dash:cursors', {}) || {};
  status.last = ls.get('dash:lastsync', null);
  if (!demo) {
    // Automatisch nur alle 2 Stunden herunterladen; Hochladen passiert nach Änderungen (3 s Pause) und beim Verlassen.
    window.addEventListener('online', () => { if (pendingCount()) upload(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') syncIfDue();
      else if (pendingCount()) upload();
    });
    window.addEventListener('pagehide', () => { if (pendingCount()) upload(); });
    setInterval(() => { if (document.visibilityState === 'visible') syncIfDue(); }, 60000);
    document.addEventListener('focusout', () => setTimeout(flushDeferred, 60));
  }
}

export function clearStore() {
  for (const t of TABLES) { ls.del(keyRows(t)); rows[t] = new Map(); }
  outbox = {}; cursors = {};
  ls.del('dash:outbox'); ls.del('dash:cursors'); ls.del('dash:lastsync');
}

const persistTables = new Set();
const persistAll = debounce(() => { for (const t of persistTables) ls.set(keyRows(t), [...rows[t].values()]); persistTables.clear(); }, 150);
function save(t) { persistTables.add(t); persistAll(); }
const saveMeta = () => { ls.set('dash:outbox', outbox); ls.set('dash:cursors', cursors); };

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
function flushDeferred() {
  if (!deferred.size || isEditing() || pressing) return;
  const ts = [...deferred]; deferred.clear();
  for (const t of ts) rawEmit(t, 'remote');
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
  rows[table].set(id, { id, data: clean, deleted: false, updated_at: new Date().toISOString() });
  queue(table, id);
}
export function remove(table, id) {
  const r = rows[table].get(id);
  if (!r) return;
  rows[table].set(id, { ...r, deleted: true, updated_at: new Date().toISOString() });
  queue(table, id);
}
// Große Dokumente (Abi, Finanzen, Einstellungen) liegen in "docs" unter einem festen Schlüssel
export const getDoc = (key, def = null) => { const r = rows.docs.get(key); return r && !r.deleted ? r.data.value : def; };
export const putDoc = (key, value) => put('docs', key, { value });

function queue(table, id) {
  outbox[table + '|' + id] = ++rev;
  save(table); saveMeta();
  emit(table, 'local');
  if (!localOnly && !running && status.state !== 'pending' && status.state !== 'offline') setStatus('pending');
  scheduleFlush();
}
const scheduleFlush = debounce(() => upload(), 3000);

const SYNC_EVERY = 2 * 60 * 60 * 1000;
const isDue = () => !status.last || Date.now() - new Date(status.last).getTime() > SYNC_EVERY;
/** Vollständiger Sync nur, wenn der letzte länger als 2 Stunden her ist; sonst nur Ausstehendes hochladen. */
export function syncIfDue() {
  if (localOnly) return Promise.resolve();
  if (isDue()) return sync();
  return pendingCount() ? upload() : Promise.resolve();
}

export const pendingCount = () => Object.keys(outbox).length;

let running = null;
/** Nur hochladen (kein Herunterladen). */
export function upload() { return run(false); }
/** Hochladen + Herunterladen (Sync-Knopf, alle 2 Stunden). */
export function sync() { return run(true); }
function run(full) {
  if (localOnly) { setStatus('local'); return Promise.resolve(); }
  if (!navigator.onLine) { setStatus('offline'); return Promise.resolve(); }
  if (running) return running.then(() => full ? run(true) : (pendingCount() ? scheduleFlush() : undefined));
  running = (async () => {
    setStatus('syncing');
    try {
      await flush();
      if (full) {
        await pull();
        status.last = new Date().toISOString(); ls.set('dash:lastsync', status.last);
      }
      setStatus(pendingCount() ? 'pending' : 'ok');
    } catch (e) {
      console.warn('Sync-Fehler', e);
      status.error = e.message || String(e);
      setStatus(navigator.onLine ? 'error' : 'offline');
    } finally { running = null; }
  })();
  return running;
}
function setStatus(s) { status.state = s; if (s !== 'error') status.error = null; emit('_status', 'status'); }

async function flush() {
  const snap = { ...outbox };
  const byTable = {};
  for (const k of Object.keys(snap)) { const [t, id] = k.split(/\|(.*)/s); (byTable[t] ||= []).push(id); }
  for (const [t, ids] of Object.entries(byTable)) {
    const payload = ids.map(id => rows[t].get(id)).filter(Boolean).map(r => ({ id: r.id, data: r.data, deleted: !!r.deleted }));
    for (let i = 0; i < payload.length; i += 200) {
      const { error } = await sb().from(t).upsert(payload.slice(i, i + 200), { onConflict: 'user_id,id' });
      if (error) throw new Error(`${t}: ${error.message}`);
    }
    for (const id of ids) { const k = t + '|' + id; if (outbox[k] === snap[k]) delete outbox[k]; }
  }
  saveMeta();
}

const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);

async function pull() {
  for (const t of TABLES) {
    let changed = false;
    for (;;) {
      let q = sb().from(t).select('id,data,deleted,updated_at').order('updated_at', { ascending: true }).limit(1000);
      if (cursors[t]) q = q.gt('updated_at', cursors[t]);
      const { data, error } = await q;
      if (error) throw new Error(`${t}: ${error.message}`);
      for (const r of data) {
        if (!outbox[t + '|' + r.id]) {
          const loc = rows[t].get(r.id);
          if (loc && !!loc.deleted === !!r.deleted && stable(loc.data) === stable(r.data)) rows[t].set(r.id, { ...loc, updated_at: r.updated_at }); // gleicher Inhalt: kein Neuzeichnen
          else { rows[t].set(r.id, r); changed = true; }
        }
        cursors[t] = r.updated_at;
      }
      if (data.length < 1000) break;
    }
    save(t);
    if (changed) emit(t, 'remote');
  }
  saveMeta();
}

/** Alles als JSON (für ein eigenes Backup). */
export function exportAll() {
  const o = { exported: new Date().toISOString() };
  for (const t of TABLES) o[t] = [...rows[t].values()].filter(r => !r.deleted);
  return o;
}

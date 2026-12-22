// Sync-Tests mit zwei "Geräten" und einem kleinen Server im Speicher
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(s, ctx, next) { return s === './supabase.js' ? { url: 'data:text/javascript,export const sb = async () => globalThis.fakeSb', shortCircuit: true } : next(s, ctx); }
});

const db = {}; let clock = 0, failWrites = false;
globalThis.fakeSb = {
  from(t) {
    const T = db[t] ||= new Map();
    const q = rows => ({ rows, order: () => q(rows.sort((a, b) => a.updated_at < b.updated_at ? -1 : 1)), limit: () => q(rows), gt: (_, v) => q(rows.filter(r => r.updated_at > v)),
      in: (_, ids) => q(rows.filter(r => ids.includes(r.id))), select: () => q(rows), then: f => f({ data: structuredClone(rows), error: null }) });
    return {
      select: () => q([...T.values()]),
      upsert: list => q(list.map(r => { const x = { ...structuredClone(r), updated_at: String(++clock).padStart(9, '0') }; T.set(r.id, x); return x; }))
    };
  }
};
class Storage { constructor() { this.m = new Map(); }
  getItem(k) { return this.m.get(k) ?? null; }
  setItem(k, v) { if (failWrites && k.startsWith('dash:t:')) throw new Error('voll'); this.m.set(k, v); }
  removeItem(k) { this.m.delete(k); } }
const noop = () => {};
globalThis.document = { addEventListener: noop, visibilityState: 'visible', body: {}, activeElement: null };
globalThis.window = { addEventListener: noop };
globalThis.matchMedia = () => ({ matches: false });
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
const realInterval = globalThis.setInterval; globalThis.setInterval = noop;

let n = 0;
async function device() {
  const store = new Storage(); globalThis.localStorage = store;
  const mod = await import('./store.js?d=' + ++n); mod.initStore();
  const on = fn => async (...a) => { globalThis.localStorage = store; return fn(...a); };
  const boot = async () => { globalThis.localStorage = store; const m = await import('./store.js?d=' + ++n); m.initStore(); return m; };
  return { store, sync: on(mod.sync), put: on(mod.put), remove: on(mod.remove), persist: on(mod.persistNow), get: mod.get, list: mod.list, pending: mod.pendingCount, status: mod.status, boot };
}

test('Buchungen von zwei Geräten gehen beim Sync nicht verloren', async () => {
  const a = await device(), b = await device();
  await a.put('docs', 'finanzen', { value: { tx: [{ id: '1' }] } }); await a.sync(); await b.sync();
  await b.put('docs', 'finanzen', { value: { tx: [{ id: '1' }, { id: 'b' }] } }); await b.sync();
  await a.put('docs', 'finanzen', { value: { tx: [{ id: '1' }, { id: 'a' }] } }); await a.sync(); await b.sync();
  for (const d of [a, b]) assert.deepEqual(d.get('docs', 'finanzen').value.tx.map(t => t.id).sort(), ['1', 'a', 'b']);
  assert.equal(a.pending(), 0);
});
test('Zweimal hintereinander hochladen ist kein Konflikt', async () => {
  const a = await device();
  await a.put('notes', 'x', { html: 'eins' }); await a.sync();
  await a.put('notes', 'x', { html: 'zwei' }); await a.sync();
  assert.equal(a.list('notes').length, 1); assert.equal(db.notes.get('x').data.html, 'zwei');
});
test('Notiz auf beiden Geräten umgeschrieben: beide Fassungen bleiben', async () => {
  const a = await device(), b = await device(); await a.sync(); await b.sync();
  await b.put('notes', 'x', { title: 'T', html: 'vom iPad' }); await b.sync();
  await a.put('notes', 'x', { title: 'T', html: 'vom PC' }); await a.sync(); await a.sync();
  assert.deepEqual([...db.notes.values()].map(r => r.data.html).sort(), ['vom PC', 'vom iPad']);
});
test('Löschen kommt an und wird lokal aufgeräumt; erneutes Anlegen geht', async () => {
  const a = await device(), b = await device();
  await a.put('todos', 't', { title: 'x' }); await a.sync(); await b.sync();
  await a.remove('todos', 't'); await a.sync(); await b.sync();
  assert.equal(b.get('todos', 't'), null); assert.equal(db.todos.get('t').deleted, true);
  await a.persist(); assert.equal(a.store.getItem('dash:t:todos'), '[]');
  await a.put('todos', 't', { title: 'y' }); await a.sync(); await b.sync();
  assert.equal(b.get('todos', 't').title, 'y');
});
test('Wartende Änderung samt Ausgangsstand überlebt einen Neustart', async () => {
  const a = await device(), b = await device();
  await a.put('journal', 'd', { rating: 1 }); await a.sync(); await b.sync();
  await a.put('journal', 'd', { rating: 5 }); await a.persist();
  await b.put('journal', 'd', { rating: 1, sleep: 7 }); await b.sync();
  const a2 = await a.boot(); await a2.sync();
  assert.deepEqual(db.journal.get('d').data, { rating: 5, sleep: 7 });
});
test('Voller Speicher: Lesezeichen wandert nicht weiter, nach Neustart fehlt nichts', async () => {
  const a = await device(), b = await device(); await b.sync();
  await a.put('exams', 'e', { subject: 'Ma' }); await a.sync();
  failWrites = true; await b.sync(); assert.equal(b.status.full, true); failWrites = false;
  const b2 = await b.boot(); assert.equal(b2.get('exams', 'e'), null);
  await b2.sync(); assert.equal(b2.get('exams', 'e').subject, 'Ma');
});
test('Beim Tippen wird nichts heruntergeladen', async () => {
  const a = await device(), b = await device(); await b.sync();
  await a.put('habits', 'h', { name: 'x' }); await a.sync();
  document.activeElement = { type: 'text', matches: s => s === 'input' };
  await b.sync(); assert.equal(b.get('habits', 'h'), null); assert.equal(b.status.state, 'pending');
  document.activeElement = null; await b.sync(); assert.equal(b.get('habits', 'h').name, 'x');
});
test.after(() => { globalThis.setInterval = realInterval; });

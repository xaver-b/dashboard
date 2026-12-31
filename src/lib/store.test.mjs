// Sync-Tests mit zwei "Geräten" und einem kleinen Server im Speicher
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

registerHooks({
  resolve(s, ctx, next) { return s === './supabase.js' ? { url: 'data:text/javascript,export const sb = async () => globalThis.fakeSb', shortCircuit: true } : next(s, ctx); }
});

const db = {}; let clock = 0, failWrites = false, failUpdates = 0, dropAnswer = false;
// Wie in der Datenbank (007_abi_habits.sql): Ist die Verschlüsselung eingerichtet, kommt Privates nur noch verschlüsselt an
const guard = (t, r) => { if (isSecret(t, r.id) && db.docs?.has('crypt') && !isEnc(r.data)) throw new Error('Dieser Bereich ist verschlüsselt'); };
globalThis.fakeSb = {
  from(t) {
    const T = db[t] ||= new Map(), val = (r, c) => c === 'data->>enc' ? r.data?.enc ?? null : r[c];
    const store = r => { guard(t, r); const x = { ...T.get(r.id), ...structuredClone(r), updated_at: String(++clock).padStart(9, '0') }; T.set(r.id, x); return x; };
    const q = (rows, act) => { const w = p => q(rows.filter(p), act);
      return { order: c => q(rows.sort((a, b) => a[c] < b[c] ? -1 : 1), act), limit: () => q(rows, act), select: () => q(rows, act), gt: (c, v) => w(r => r[c] > v), eq: (c, v) => w(r => r[c] === v), is: (c, v) => w(r => val(r, c) === v), in: (_, ids) => w(r => ids.includes(r.id)),
        then: f => { let data; try { data = structuredClone(act ? rows.map(act) : rows); } catch (e) { return f({ data: null, error: e }); } return f({ data, error: null }); } }; };
    return {
      select: () => q([...T.values()]),
      // dropAnswer: Der Server speichert, aber die Antwort kommt nicht mehr an (Funkloch, iPhone legt die App schlafen)
      upsert: list => { if (dropAnswer) { list.forEach(store); return { select: async () => ({ data: null, error: new Error('Antwort verloren') }) }; } return q(list, store); },
      insert: r => q([r], x => { if (T.has(x.id)) throw new Error('duplicate key'); return store({ deleted: false, ...x }); }),
      update: p => q([...T.values()], r => { if (failUpdates && !--failUpdates) throw new Error('Netz weg'); return store({ ...r, ...p }); })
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
// Verzögertes Speichern gehört zu dem Gerät, auf dem es ausgelöst wurde
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms) => { const own = globalThis.localStorage; return realTimeout(() => { const now = globalThis.localStorage; globalThis.localStorage = own; try { fn(); } finally { globalThis.localStorage = now; } }, ms); };
const realInterval = globalThis.setInterval; globalThis.setInterval = noop;

const { isSecret, isEnc, newCode, unlock, SECRET_DOCS, SECRET_TABLES } = await import('./crypt.js');
let n = 0;
async function device(store = new Storage()) {
  globalThis.localStorage = store;
  const mod = await import('./store.js?d=' + ++n); mod.initStore();
  const on = fn => async (...a) => { globalThis.localStorage = store; return fn(...a); };
  const boot = async () => { globalThis.localStorage = store; const m = await import('./store.js?d=' + ++n); m.initStore(); return m; };
  return { store, sync: on(mod.sync), put: on(mod.put), remove: on(mod.remove), persist: on(mod.persistNow), get: mod.get, list: mod.list, pending: mod.pendingCount, status: mod.status, boot, locked: on(mod.isLocked), start: on(mod.startCrypt), change: on(mod.changeCrypt), again: on(mod.afterUnlock), unlock: on((x, code) => unlock(mod.cryptMeta(), x, code)) };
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

// ---------- Verschlüsselung ----------
const PW = 'ein langes Passwort', CODE = newCode(), wipe = () => { for (const k of Object.keys(db)) delete db[k]; };
const FIN = { value: { setup: { bank: 100 }, tx: [{ id: '1', note: 'GEHEIM-Buchung' }] } }, onServer = () => JSON.stringify(Object.fromEntries(Object.entries(db).map(([t, m]) => [t, [...m.values()]])));
async function filled() {
  wipe(); const a = await device();
  await a.put('docs', 'finanzen', FIN); await a.put('docs', 'ev_1', { title: 'GEHEIM-Termin' }); await a.put('docs', 'zk_b_1', { title: 'GEHEIM-Wunsch' }); await a.put('notes', 'n', { html: 'GEHEIM-Notiz' });
  await a.put('notes', 'weg', { html: 'GEHEIM-gelöscht' }); await a.put('journal', 'd', { answer: 'GEHEIM-Tagebuch' }); await a.put('exams', 'k', { subject: 'GEHEIM-Klausur' }); await a.put('todos', 't', { title: 'offen' }); await a.put('docs', 'settings', { value: { ort: 'offen' } });
  await a.sync(); await a.remove('notes', 'weg'); await a.sync(); return a;
}
test('Einschalten: auf dem Server ist nichts Privates mehr lesbar, auch nichts Gelöschtes', async () => {
  const a = await filled(); assert.match(onServer(), /GEHEIM/);
  await a.start(PW, CODE);
  assert.doesNotMatch(onServer(), /GEHEIM/); assert.equal(db.todos.get('t').data.title, 'offen'); assert.equal(db.docs.get('settings').data.value.ort, 'offen');
  assert.ok(!onServer().includes(PW) && !onServer().includes(CODE)); assert.equal(a.status.state, 'ok');
  await a.sync(); assert.deepEqual(a.get('docs', 'finanzen').value, FIN.value); assert.equal(a.get('notes', 'n').html, 'GEHEIM-Notiz');
  await a.put('notes', 'neu', { html: 'GEHEIM-neu' }); await a.sync(); assert.doesNotMatch(onServer(), /GEHEIM/); assert.equal(a.pending(), 0);
  await assert.rejects(a.start(PW, CODE), /schon eingerichtet/);
});
test('Zweites Gerät: erst gesperrt, falsches Passwort zählt nicht, danach ist alles da', async () => {
  const a = await filled(), b = await device(); await b.sync(); const c = await device();
  await b.put('docs', 'finanzen', { value: { ...FIN.value, tx: [...FIN.value.tx, { id: 'b' }] } }); // noch nicht hochgeladen
  await a.start(PW, CODE); await b.sync(); assert.ok((await b.locked())); assert.doesNotMatch(onServer(), /GEHEIM/);
  assert.equal(await b.unlock('falsch falsch'), false); assert.ok((await b.locked())); assert.equal(await b.unlock(PW), true); await b.again(); await b.sync();
  assert.ok(!(await b.locked())); assert.equal(b.pending(), 0); await a.sync(); assert.deepEqual(a.get('docs', 'finanzen').value.tx.map(t => t.id), ['1', 'b']);
  await c.sync(); assert.ok((await c.locked())); assert.equal(c.get('docs', 'finanzen'), null); assert.equal(c.get('todos', 't').title, 'offen');
  assert.equal(await c.unlock(CODE.toLowerCase().replaceAll('-', ' '), true), true); await c.again(); await c.sync();
  for (const [t, id] of [['docs', 'finanzen'], ['docs', 'ev_1'], ['docs', 'zk_b_1'], ['notes', 'n'], ['journal', 'd'], ['exams', 'k']]) assert.ok(c.get(t, id), t + id);
  await b.put('notes', 'n', { html: 'neu' }); await b.sync(); await c.sync(); assert.equal(c.get('notes', 'n').html, 'neu');
});
test('Alte App-Version kann nichts überschreiben, nach dem Update stimmt alles', async () => {
  const a = await filled(); await a.start(PW, CODE); const enc = structuredClone(db.docs.get('finanzen')), s = new Storage();
  s.setItem('dash:t:docs', JSON.stringify([{ id: 'finanzen', data: { value: { tx: [] } }, deleted: false, updated_at: 'x' }, structuredClone(db.docs.get('ev_1')), { id: 'ev_neu', data: { title: 'vom alten Gerät' }, deleted: false, updated_at: 'x' }]));
  s.setItem('dash:outbox', JSON.stringify({ 'docs|finanzen': 1, 'docs|ev_neu': 2 })); s.setItem('dash:base', JSON.stringify({ 'docs|finanzen': enc, 'docs|ev_neu': null })); s.setItem('dash:cursors', JSON.stringify({ docs: '999999999' }));
  assert.throws(() => guard('docs', { id: 'finanzen', data: { value: { tx: [] } } }), /verschlüsselt/);
  globalThis.localStorage = s; const m = await import('./store.js?alt'); m.initStore(); assert.equal(m.pendingCount(), 1); await m.sync(); assert.ok(m.isLocked());
  assert.ok(await unlock(m.cryptMeta(), PW)); m.afterUnlock(); await m.sync(); await m.sync();
  assert.deepEqual(m.getDoc('finanzen'), FIN.value); assert.equal(m.get('docs', 'ev_1').title, 'GEHEIM-Termin'); await a.sync(); assert.equal(a.get('docs', 'ev_neu').title, 'vom alten Gerät');
});
test('Abbruch mitten im Umwandeln: der nächste Sync macht fertig', async () => {
  const a = await filled(); failUpdates = 3; await assert.rejects(a.start(PW, CODE), /noch nicht alles/); failUpdates = 0; assert.match(onServer(), /GEHEIM/);
  await a.sync(); assert.doesNotMatch(onServer(), /GEHEIM/); assert.equal(a.status.state, 'ok');
});
test('Neues Passwort und neuer Notfall-Code: die alten gelten nicht mehr', async () => {
  const a = await filled(); await a.start(PW, CODE); const code = newCode(); await a.change({ password: 'ganz anderes Wort' }); await a.change({ code });
  const b = await device(); await b.sync(); assert.equal(await b.unlock(PW), false); assert.equal(await b.unlock(CODE, true), false); assert.equal(await b.unlock('ganz anderes Wort'), true); await b.again(); await b.sync(); assert.equal(b.get('notes', 'n').html, 'GEHEIM-Notiz');
  const c = await device(); await c.sync(); assert.equal(await c.unlock(code, true), true);
});
test('Abi und Habits kommen später dazu: wird nachträglich verschlüsselt, nichts geht verloren', async () => {
  const a = await filled(), b = await device(); await a.start(PW, CODE); await b.sync(); await b.unlock(PW); await b.again(); await b.sync();
  // So liegt es heute auf dem Server: Verschlüsselung an, Abi und Habits noch lesbar, beide Geräte halten das Umwandeln für erledigt
  const plain = (t, id, data, deleted = false) => (db[t] ||= new Map()).set(id, { id, data, deleted, updated_at: String(++clock).padStart(9, '0') });
  plain('docs', 'abi', { value: { v: 1, subs: ['GEHEIM-Fach'] } }); plain('docs', 'abi_summary', { value: { note: 'GEHEIM-2,1' } }); plain('habits', 'h1', { name: 'GEHEIM-Habit' }); plain('habits', 'h2', { name: 'GEHEIM-weg' }, true);
  for (let i = 0; i < 25; i++) plain('habit_logs', `h1|${i}`, { habit: 'h1', date: 'GEHEIM' + i, done: true });
  await a.sync(); await b.sync(); assert.match(onServer(), /GEHEIM/); // Haken von früher: es wird nichts mehr umgewandelt
  for (const d of [a, b]) { d.store.removeItem('dash:crypt:list'); assert.equal(d.store.getItem('dash:crypt:done'), 'true'); }
  await b.put('habits', 'h1', { name: 'GEHEIM-Habit', emoji: 'x' }); await b.remove('habit_logs', 'h1|3'); await b.persist(); // wartet noch, während a umwandelt
  const a2 = await device(a.store), b2 = await device(b.store); // beide öffnen die neue Version
  await a2.sync(); assert.doesNotMatch(onServer(), /GEHEIM/); assert.equal(a2.status.state, 'ok');
  await b2.sync(); await a2.sync(); assert.doesNotMatch(onServer(), /GEHEIM/); assert.equal(b2.pending(), 0);
  for (const d of [a2, b2]) { assert.deepEqual(d.get('docs', 'abi').value.subs, ['GEHEIM-Fach']); assert.equal(d.get('docs', 'abi_summary').value.note, 'GEHEIM-2,1'); assert.equal(d.get('habits', 'h1').emoji, 'x'); assert.equal(d.get('habits', 'h2'), null); assert.equal(d.list('habit_logs').length, 24); }
  const c = await device(); await c.sync(); assert.ok(await c.locked()); assert.equal(c.get('docs', 'abi'), null); await c.unlock(PW); await c.again(); await c.sync(); assert.equal(c.list('habit_logs').length, 24); assert.deepEqual(c.get('docs', 'abi').value.subs, ['GEHEIM-Fach']);
});
test('App und Datenbank schützen dieselben Einträge', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/007_abi_habits.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`!~ '${SECRET_DOCS}'`)); assert.ok(sql.includes(`array['docs', ${SECRET_TABLES.map(t => `'${t}'`).join(', ')}]`));
  for (const id of ['settings', 'schedule_times', 'vertretungen', 'vertretung_kurse', 'push_prefs', 'fit_v_1', 'abi_x', 'crypt', 'home_layout']) assert.ok(!isSecret('docs', id), id);
  for (const id of ['abi', 'abi_summary', 'zk_x_1']) assert.ok(isSecret('docs', id), id);
});
test.after(() => { globalThis.setInterval = realInterval; });
test('Backup zurückholen ergänzt nur, was fehlt', async () => {
  const a = await device(); globalThis.localStorage = a.store;
  const m = await a.boot();
  m.put('todos', 'bk1', { title: 'neu' }); m.put('todos', 'bk2', { title: 'weg' }); m.remove('todos', 'bk2');
  const file = { exported: 'x', todos: [{ id: 'bk1', data: { title: 'alt' } }, { id: 'bk2', data: { title: 'weg' } }, { id: 'bk3', data: { title: 'fehlt' } }, { id: 5 }, null], docs: [{ id: 'crypt', data: { value: 1 } }] };
  assert.equal(m.importMissing(file), 2);
  assert.equal(m.get('todos', 'bk1').title, 'neu'); assert.equal(m.get('todos', 'bk2').title, 'weg'); assert.equal(m.get('todos', 'bk3').title, 'fehlt');
  assert.equal(m.importMissing(file), 0); assert.equal(m.importMissing({ tx: [] }), null); assert.equal(m.importMissing(null), null);
});
test('Beim Öffnen wird abgeglichen, aber nicht ständig', async () => {
  const a = await device(), b = await device();
  await a.sync(); await b.put('todos', 'auf1', { title: 'vom anderen Gerät' }); await b.sync();
  globalThis.localStorage = a.store; const m = await a.boot();
  await m.syncOnOpen(); assert.equal(m.get('todos', 'auf1'), null); // vor Sekunden erst abgeglichen
  m.status.last = new Date(Date.now() - 5 * 60e3).toISOString();
  await m.syncOnOpen(); assert.equal(m.get('todos', 'auf1').title, 'vom anderen Gerät');
});

test('Antwort beim Hochladen verloren: der eigene Stand gilt nicht als fremde Änderung', async () => {
  for (const t in db) delete db[t]; // leerer Server ohne Verschlüsselung
  const a = await device(), lost = async () => { dropAnswer = true; await a.sync(); dropAnswer = false; };
  await a.put('todos', 'v1', { title: 'x', done: false }); await a.put('notes', 'v2', { title: 'N', html: 'a' }); await a.put('docs', 'v3', { value: { tx: [{ id: '1' }] } }); await a.sync();
  await a.put('todos', 'v1', { title: 'x', done: true }); await a.put('notes', 'v2', { title: 'N', html: 'ab' }); await a.put('docs', 'v3', { value: { tx: [{ id: '1' }, { id: 'falsch' }] } }); await lost();
  assert.equal(db.todos.get('v1').data.done, true); assert.ok(a.pending() >= 3);
  await a.put('todos', 'v1', { title: 'x', done: false }); await a.put('notes', 'v2', { title: 'N', html: 'abc' }); await a.put('docs', 'v3', { value: { tx: [{ id: '1' }] } }); await a.sync(); await a.sync();
  assert.equal(a.get('todos', 'v1').done, false); assert.equal(db.todos.get('v1').data.done, false);
  assert.deepEqual(a.list('notes').filter(x => /^N/.test(x.title)).map(x => x.html), ['abc']);
  assert.deepEqual(a.get('docs', 'v3').value.tx.map(x => x.id), ['1']); assert.equal(a.pending(), 0);
});
test('Antwort verloren und danach hat ein anderes Gerät geändert: beides bleibt', async () => {
  const a = await device(), b = await device();
  await a.put('docs', 'v4', { value: { tx: [{ id: '1' }] } }); await a.sync(); await b.sync();
  await a.put('docs', 'v4', { value: { tx: [{ id: '1' }, { id: 'a' }] } }); dropAnswer = true; await a.sync(); dropAnswer = false;
  await b.sync(); await b.put('docs', 'v4', { value: { tx: [{ id: '1' }, { id: 'a' }, { id: 'b' }] } }); await b.sync(); await a.sync();
  assert.deepEqual(a.get('docs', 'v4').value.tx.map(x => x.id).sort(), ['1', 'a', 'b']);
});
test('Zwei Fenster auf einem Gerät überschreiben sich nicht', async () => {
  const s = new Storage(), a = await device(s), b = await device(s);
  await a.put('todos', 'f1', { title: 'aus Fenster 1' }); await a.persist();
  await b.put('todos', 'f2', { title: 'aus Fenster 2' }); await b.persist();
  const ids = JSON.parse(s.getItem('dash:t:todos')).map(r => r.id); assert.ok(ids.includes('f1') && ids.includes('f2'), ids.join());
  assert.deepEqual(Object.keys(JSON.parse(s.getItem('dash:outbox'))).sort(), ['todos|f1', 'todos|f2']);
  assert.equal(b.get('todos', 'f1').title, 'aus Fenster 1');
  await b.sync(); assert.equal(db.todos.get('f1').data.title, 'aus Fenster 1'); assert.equal(db.todos.get('f2').data.title, 'aus Fenster 2');
  // Löschen und Ändern in verschiedenen Fenstern
  await a.persist(); await a.put('todos', 'f3', { title: 'drei' }); await a.persist(); await b.put('todos', 'f4', { title: 'vier' }); await b.remove('todos', 'f2'); await b.persist();
  await a.put('todos', 'f1', { title: 'geändert' }); await a.persist(); await a.sync();
  assert.equal(db.todos.get('f2').deleted, true); assert.equal(db.todos.get('f1').data.title, 'geändert'); assert.equal(db.todos.get('f4').data.title, 'vier');
  await b.persist(); await b.put('todos', 'f5', { title: 'fünf' }); await b.sync();
  assert.equal(b.pending(), 0); assert.equal(b.get('todos', 'f1').title, 'geändert'); assert.equal(b.get('todos', 'f2'), null);
});

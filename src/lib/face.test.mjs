// Fotos aus „Entwicklung“: verschlüsselt hoch, lesbar zurück, Löschen kommt auf dem Server an
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const files = new Map(); let fail = false;
globalThis.fakeSb = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) }, storage: { from: () => ({
  upload: async (p, blob) => { if (fail) return { error: { message: 'Netz weg' } }; files.set(p, new Uint8Array(await blob.arrayBuffer())); return { error: null }; },
  download: async p => (files.has(p) ? { data: new Blob([files.get(p)]) } : { error: { message: 'fehlt' } }),
  remove: async ps => { ps.forEach(p => files.delete(p)); return { error: null }; } }) } };
globalThis.docs = new Map();
const store = `export const isDemo=()=>false;export const list=()=>[...docs].map(([id,d])=>({id,...d}));export const get=(t,id)=>docs.get(id)||null;export const put=(t,id,d)=>docs.set(id,d);export const remove=(t,id)=>docs.delete(id);`;
registerHooks({ resolve(s, c, next) { const u = s === './supabase.js' ? 'export const sb=async()=>globalThis.fakeSb' : s === './store.js' ? store : null; return u ? { url: 'data:text/javascript,' + encodeURIComponent(u), shortCircuit: true } : next(s, c); } });
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
globalThis.document = { addEventListener() {} }; globalThis.matchMedia = () => ({ matches: false });
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
// Kleine IndexedDB im Speicher
let box = new Map();
globalThis.indexedDB = { open() { const r = {}; queueMicrotask(() => { r.result = { createObjectStore() {}, transaction() { const tx = { objectStore: () => ({ get: k => ({ result: structuredClone(box.get(k)) }), put: (v, k) => { box.set(k, structuredClone(v)); return {}; }, delete: k => { box.delete(k); return {}; } }) }; setTimeout(() => tx.oncomplete(), 0); return tx; } }; r.onsuccess(); }); return r; } };

const crypt = await import('./crypt.js'), face = await import('./face.js');
const bytes = new TextEncoder().encode('GEHEIMES-GESICHT'.repeat(50)), text = u => new TextDecoder().decode(u);
const idle = async () => { await face.flushFaces(); await face.flushFaces(); };

test('Ohne Schlüssel wird nichts gespeichert oder hochgeladen', async () => {
  await assert.rejects(face.saveFace('2027-01-01', bytes), /Verschlüsselung/); assert.equal(box.size, 0); assert.equal(files.size, 0);
});
test('Foto geht nur verschlüsselt und ohne Datum im Namen hoch und kommt auf einem anderen Gerät lesbar an', async () => {
  (await crypt.create('ein langes Testwort', crypt.newCode())).keep();
  await face.saveFace('2027-01-01', bytes); await idle();
  assert.equal(files.size, 1); const [name, data] = [...files][0];
  assert.match(name, /^u1\/[0-9a-f]{32}$/); assert.ok(!text(data).includes('GESICHT')); assert.equal(await face.waiting(), 0); assert.equal(mem.has(face.PENDING), false);
  box = new Map(); assert.equal(text(await face.loadFace(face.faceDays()[0].p)), text(bytes)); // zweites Gerät: nichts lokal
});
test('Vertauschte Dateien fallen auf', async () => {
  await face.saveFace('2027-01-02', new TextEncoder().encode('zwei')); await idle();
  const [a, b] = face.faceDays().map(d => 'u1/' + d.p), keep = files.get(a); files.set(a, files.get(b)); box = new Map();
  await assert.rejects(face.loadFace(face.faceDays()[0].p)); files.set(a, keep);
});
test('Ohne Netz bleibt das Foto auf dem Gerät und geht später hoch', async () => {
  fail = true; await face.saveFace('2027-01-03', bytes); await face.flushFaces().catch(() => {});
  assert.equal(await face.waiting(), 1); assert.equal(files.size, 2); assert.ok(mem.get(face.PENDING));
  fail = false; await idle(); assert.equal(await face.waiting(), 0); assert.equal(files.size, 3);
});
test('Neu machen und löschen entfernt die alte Datei auch auf dem Server', async () => {
  await face.saveFace('2027-01-03', new TextEncoder().encode('neu')); await idle(); assert.equal(files.size, 3); assert.equal(face.faceDays().length, 3);
  await face.removeFace('2027-01-03'); await idle(); assert.equal(files.size, 2); assert.equal(face.faceDays().length, 2);
});
test('Der Foto-Speicher ist privat und nur für den eigenen Ordner offen', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/006_entwicklung.sql', import.meta.url), 'utf8');
  assert.match(sql, /'entwicklung', 'entwicklung', false/); assert.equal((sql.match(/auth\.uid\(\)/g) || []).length, 5); assert.ok(!/ to (anon|public)\b/.test(sql));
});

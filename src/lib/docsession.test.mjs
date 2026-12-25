// Finanzen und Abi halten ihren Stand im Speicher; Änderungen von außen dürfen dabei nicht verloren gehen
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const docs = globalThis.__docs = new Map();
registerHooks({ resolve(s, ctx, next) { return s === './store.js' ? { url: 'data:text/javascript,export const getDoc = k => globalThis.__docs.get(k) ?? null; export const putDoc = (k, v) => globalThis.__docs.set(k, v);', shortCircuit: true } : next(s, ctx); } });
const { docSession } = await import('./docsession.js');
const ids = () => docs.get('f').tx.map(t => t.id).sort();

test('Fremde Änderung bleibt auch beim zweiten Speichern', () => {
  docs.set('f', { tx: [{ id: '1' }, { id: '2' }], name: 'alt' });
  const s = docSession('f'), st = s.load();
  docs.set('f', { tx: [{ id: '1' }, { id: '2' }, { id: 'fremd' }], name: 'neu' });
  st.tx.push({ id: 'a' }); s.save(st); assert.deepEqual(ids(), ['1', '2', 'a', 'fremd']);
  st.tx.push({ id: 'b' }); s.save(st); assert.deepEqual(ids(), ['1', '2', 'a', 'b', 'fremd']);
  st.tx = st.tx.filter(t => t.id !== '2'); s.save(st); assert.deepEqual(ids(), ['1', 'a', 'b', 'fremd']);
  assert.equal(docs.get('f').name, 'neu');
});
test('Alles löschen löscht alles', () => {
  docs.set('f', { tx: [{ id: '1' }] }); const s = docSession('f'); s.load(); s.save({ tx: [] }); assert.deepEqual(ids(), []);
  s.save({ tx: [{ id: 'n' }] }); assert.deepEqual(ids(), ['n']);
});

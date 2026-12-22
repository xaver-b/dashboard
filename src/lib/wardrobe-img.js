// Fotos vom Kleiderschrank: Zwischenspeicher auf dem Gerät (IndexedDB, weil localStorage zu klein ist)
// und privater Supabase-Speicher "wardrobe" (jeder sieht nur seinen eigenen Ordner).
import { sb } from './supabase.js';

const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const urls = new Map();
let dbp = null;

function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('dash-wardrobe', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('img', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function run(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction('img', mode), req = fn(tx.objectStore('img'));
    tx.oncomplete = () => res(req.result);
    tx.onerror = () => rej(tx.error);
  });
}
async function path(id) {
  const { data } = await (await sb()).auth.getSession();
  return data.session ? `${data.session.user.id}/${id}.jpg` : null;
}
async function push(rec) {
  if (DEMO || !navigator.onLine) return false;
  try {
    const p = await path(rec.id); if (!p) return false;
    const { error } = await (await sb()).storage.from('wardrobe').upload(p, rec.blob, { upsert: true, contentType: 'image/jpeg' });
    if (error) return false;
    await run('readwrite', s => s.put({ ...rec, pending: false }));
    return true;
  } catch { return false; }
}

export async function saveImage(id, blob) {
  const rec = { id, blob, pending: true };
  await run('readwrite', s => s.put(rec));
  push(rec);
}
/** Noch nicht hochgeladene Fotos nachholen. Ergebnis: wie viele weiter warten. */
export async function flushImages() {
  if (DEMO) return 0;
  const waiting = (await run('readonly', s => s.getAll())).filter(r => r.pending);
  let left = 0;
  for (const r of waiting) if (!await push(r)) left++;
  return left;
}
export async function imageUrl(id) {
  if (urls.has(id)) return urls.get(id);
  let rec = await run('readonly', s => s.get(id));
  if (!rec && !DEMO) {
    try {
      const p = await path(id);
      const { data } = p ? await (await sb()).storage.from('wardrobe').download(p) : {};
      if (data) { rec = { id, blob: data, pending: false }; await run('readwrite', s => s.put(rec)); }
    } catch {}
  }
  if (!rec) return null;
  const u = URL.createObjectURL(rec.blob);
  urls.set(id, u);
  return u;
}
export async function removeImage(id) {
  URL.revokeObjectURL(urls.get(id)); urls.delete(id);
  await run('readwrite', s => s.delete(id));
  if (!DEMO) try { const p = await path(id); if (p) await (await sb()).storage.from('wardrobe').remove([p]); } catch {}
}
/** Beim Abmelden: Fotos vom Gerät entfernen (bleiben in Supabase). */
export async function clearImages() {
  urls.forEach(u => URL.revokeObjectURL(u)); urls.clear();
  await run('readwrite', s => s.clear());
}

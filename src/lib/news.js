// News: Text und Hörfolge laden, unterwegs sparsam mit Daten umgehen. Aufbereitet werden sie auf dem Server (Edge Function "news").
// Gespeichert wird nur auf diesem Gerät, nichts davon wird synchronisiert.
import { callFunction } from './supabase.js';
import { confirmBox, toast } from './ui.js';
import { ls } from './util.js';

const KEY = 'dash:news', WIFI = 'dash:news:wifi', SAVED = 'dash:news:saved', CACHE = 'news-audio';
const FRESH = 20 * 60e3;
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const subs = new Set(), emit = () => subs.forEach(f => f());
export const onNews = f => { subs.add(f); return () => subs.delete(f); };
export const state = { loading: false, error: '', playing: false, buffering: false, saving: false, pos: 0, len: 0, url: '' };
export const getNews = () => ls.get(KEY, null);
export const getSaved = () => ls.get(SAVED, null);

/* ---------- Nur im WLAN ---------- */
export const wifiOnly = () => ls.get(WIFI, false) === true;
export const setWifiOnly = on => { ls.set(WIFI, !!on); emit(); };
/** 'wifi', 'mobil' oder 'unbekannt'. iPhone, iPad und die meisten PCs verraten es keiner Web-App. */
export function network(c = navigator.connection) {
  return ['wifi', 'ethernet'].includes(c?.type) ? 'wifi' : ['cellular', 'wimax', 'bluetooth'].includes(c?.type) ? 'mobil' : 'unbekannt';
}
const autoOk = () => navigator.onLine && (!wifiOnly() || network() === 'wifi');
/** Darf jetzt geladen werden? Wo das Gerät es nicht verrät, entscheidet der Nutzer. */
async function mayLoad(what) {
  if (!navigator.onLine) { toast('Du bist gerade offline'); return false; }
  if (!wifiOnly() || network() === 'wifi') return true;
  if (network() === 'mobil') { toast('Kein WLAN: Du hast „Nur im WLAN“ eingeschaltet'); return false; }
  return confirmBox('Bist du im WLAN?', `${what} Das Gerät verrät der App nicht, ob du im WLAN bist.`, 'Ja, laden', false);
}
export const mb = n => (n ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : 'etwa 2 MB');

/* ---------- Text ---------- */
/** auto = von selbst beim Öffnen: höchstens alle 20 Minuten und nie gegen die WLAN-Einstellung */
export async function refresh({ auto = false } = {}) {
  if (state.loading) return;
  if (auto) { if (!autoOk() || Date.now() - Date.parse(getNews()?.fetched || 0) < FRESH) return; }
  else if (!await mayLoad('Die Schlagzeilen sind nur wenige Kilobyte groß.')) return;
  state.loading = true; state.error = ''; emit();
  try { ls.set(KEY, DEMO ? demoNews() : await callFunction('news', {})); }
  catch (e) { state.error = e.message || 'Die News konnten nicht geladen werden.'; }
  state.loading = false; emit();
}

/* ---------- Hören ---------- */
let player = null, blob = null; // blob = { url, src }: gespeicherte Folge, vorab geöffnet (das iPhone spielt nur direkt nach dem Antippen)
function audio() {
  if (player) return player;
  player = new Audio(); player.preload = 'none';
  const set = o => { Object.assign(state, o); emit(); };
  player.onplaying = () => set({ playing: true, buffering: false });
  player.onwaiting = () => set({ buffering: true });
  player.onpause = () => set({ playing: false, buffering: false });
  player.onended = () => set({ playing: false, pos: 0 });
  player.ondurationchange = () => set({ len: Number.isFinite(player.duration) ? player.duration : 0 });
  player.ontimeupdate = () => { state.pos = player.currentTime; subs.forEach(f => f('pos')); };
  return player;
}
/** Gespeicherte Folge zum Abspielen bereitlegen */
export async function prepare() {
  const s = getSaved(); if (!s || blob?.url === s.url || !('caches' in window)) return;
  const r = await (await caches.open(CACHE)).match(s.url);
  if (!r) { ls.del(SAVED); emit(); return; } // vom System aufgeräumt
  const src = URL.createObjectURL(await r.blob());
  if (blob && state.url !== blob.url) URL.revokeObjectURL(blob.src);
  blob = { url: s.url, src };
}
export async function toggle(ep) {
  const p = audio();
  if (state.url === ep.url && !p.paused) { p.pause(); return; }
  if (state.url !== ep.url || p.error) {
    const local = blob?.url === ep.url;
    if (!local && !await mayLoad(`Die Folge braucht ${mb(ep.size)}.`)) return;
    p.src = local ? blob.src : ep.url;
    Object.assign(state, { url: ep.url, pos: 0, len: ep.dur || 0 });
  }
  state.buffering = true; emit();
  try {
    await p.play();
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: 'tagesschau in 100 Sekunden', artist: 'tagesschau' });
  } catch (e) {
    state.buffering = false; emit();
    if (e.name !== 'AbortError') toast(e.name === 'NotAllowedError' ? 'Tippe noch einmal auf Abspielen' : 'Die Folge lässt sich gerade nicht abspielen');
  }
}
export function seek(sec) { if (player && state.url) player.currentTime = sec; }

/** Folge aufs Gerät laden und dort ohne Internet hören. Es bleibt immer nur die letzte liegen. */
export async function save(ep) {
  if (state.saving || !await mayLoad(`Die Folge braucht ${mb(ep.size)}. Danach hörst du sie ohne Internet.`)) return;
  state.saving = true; emit();
  try {
    const r = await fetch(ep.url); if (!r.ok) throw new Error('Status ' + r.status);
    const c = await caches.open(CACHE); await c.put(ep.url, r);
    for (const k of await c.keys()) if (k.url !== new URL(ep.url, location.href).href) await c.delete(k);
    ls.set(SAVED, ep); await prepare(); toast('Gespeichert, geht jetzt auch ohne Internet');
  } catch { toast('Speichern hat nicht geklappt'); }
  state.saving = false; emit();
}
/** Beim Abmelden alles vom Gerät nehmen */
export function clearNews() { for (const k of [KEY, SAVED, WIFI]) ls.del(k); return 'caches' in window ? caches.delete(CACHE) : null; }

function demoNews() {
  const t = h => new Date(Date.now() - h * 3600e3).toISOString(), it = (ressort, n, h) => ({ ressort, title: `Beispiel-Schlagzeile ${n} aus dem Bereich ${ressort}`, text: 'Hier steht ein kurzer Text der Redaktion, damit man schon weiß, worum es geht.', link: 'https://www.tagesschau.de/', at: t(h) });
  return { fetched: t(0), audio: { url: './demo.mp3', at: t(1), dur: 112, size: 2112907 }, topics: { day: t(20).slice(0, 10), list: ['Erstes Beispielthema', 'Zweites Beispielthema mit einem etwas längeren Titel', 'Drittes Beispielthema'] }, items: [it('Inland', 1, 1), it('Ausland', 2, 2), it('Wirtschaft', 3, 5), it('Wissen', 4, 20)] };
}

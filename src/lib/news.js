// News: Themen der 20-Uhr-Tagesschau laden, unterwegs sparsam mit Daten umgehen. Aufbereitet werden sie auf dem Server (Edge Function "news").
// Gespeichert wird nur auf diesem Gerät, nichts davon wird synchronisiert.
import { callFunction } from './supabase.js';
import { confirmBox, toast } from './ui.js';
import { ls } from './util.js';

const KEY = 'dash:news', WIFI = 'dash:news:wifi';
const FRESH = 20 * 60e3;
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const subs = new Set(), emit = () => subs.forEach(f => f());
export const onNews = f => { subs.add(f); return () => subs.delete(f); };
export const state = { loading: false, error: '' };
export const getNews = () => ls.get(KEY, null);
/** [{ title, text?, link? }] der letzten Sendung */
export const topics = () => { const t = getNews()?.topics; return t ? t.list.map((title, i) => ({ title, ...t.info?.[i] })) : []; };
/** Artikel verschwinden nach ein bis zwei Tagen aus den Feeds: schon geladene Texte derselben Sendung behalten */
export function keepTexts(old, now) {
  if (!now?.topics || old?.topics?.day !== now.topics.day) return now;
  const had = new Map(old.topics.list.map((t, i) => [t, old.topics.info?.[i]]));
  return { ...now, topics: { ...now.topics, info: now.topics.list.map((t, i) => now.topics.info?.[i] || had.get(t) || null) } };
}

/* ---------- Nur im WLAN ---------- */
export const wifiOnly = () => ls.get(WIFI, false) === true;
export const setWifiOnly = on => { ls.set(WIFI, !!on); emit(); };
/** 'wifi', 'mobil' oder 'unbekannt'. iPhone, iPad und die meisten PCs verraten es keiner Web-App. */
export function network(c = navigator.connection) {
  return ['wifi', 'ethernet'].includes(c?.type) ? 'wifi' : ['cellular', 'wimax', 'bluetooth'].includes(c?.type) ? 'mobil' : 'unbekannt';
}
const autoOk = () => navigator.onLine && (!wifiOnly() || network() === 'wifi');
/** Darf jetzt geladen werden? Wo das Gerät es nicht verrät, entscheidet der Nutzer. */
async function mayLoad() {
  if (!navigator.onLine) { toast('Du bist gerade offline'); return false; }
  if (!wifiOnly() || network() === 'wifi') return true;
  if (network() === 'mobil') { toast('Kein WLAN: Du hast „Nur im WLAN“ eingeschaltet'); return false; }
  return confirmBox('Bist du im WLAN?', 'Die News sind nur wenige Kilobyte groß. Das Gerät verrät der App nicht, ob du im WLAN bist.', 'Ja, laden', false);
}

/** auto = von selbst beim Öffnen: höchstens alle 20 Minuten und nie gegen die WLAN-Einstellung */
export async function refresh({ auto = false } = {}) {
  if (state.loading) return;
  if (auto) { if (!autoOk() || Date.now() - Date.parse(getNews()?.fetched || 0) < FRESH) return; }
  else if (!await mayLoad()) return;
  state.loading = true; state.error = ''; emit();
  try { ls.set(KEY, keepTexts(getNews(), DEMO ? demoNews() : await callFunction('news', {}))); }
  catch (e) { state.error = e.message || 'Die News konnten nicht geladen werden.'; }
  state.loading = false; emit();
}

/** Beim Abmelden alles vom Gerät nehmen */
export function clearNews() { ls.del(KEY); ls.del(WIFI); }

function demoNews() {
  const x = { text: 'Hier steht ein kurzer Text der Redaktion, damit man schon weiß, worum es geht. Er ist meistens ein bis zwei Sätze lang.', link: 'https://www.tagesschau.de/' };
  return { fetched: new Date().toISOString(), topics: { day: new Date(Date.now() - 864e5).toISOString().slice(0, 10), list: ['Erstes Beispielthema', 'Zweites Beispielthema mit einem etwas längeren Titel', 'Drittes Beispielthema', 'Viertes Beispielthema'], info: [x, null, x, null] } };
}

// News: Schlagzeilen und Themen laden, unterwegs sparsam mit Daten umgehen. Angehört wird auf Spotify. Aufbereitet werden sie auf dem Server (Edge Function "news").
// Gespeichert wird nur auf diesem Gerät, nichts davon wird synchronisiert.
import { callFunction } from './supabase.js';
import { confirmBox, toast } from './ui.js';
import { ls } from './util.js';

const KEY = 'dash:news', WIFI = 'dash:news:wifi';
/** „tagesschau in 100 Sekunden“ auf Spotify, die neueste Folge steht dort oben */
export const SPOTIFY = 'https://open.spotify.com/show/4QwUbrMJZ27DpjuYmN4Tun';
const FRESH = 20 * 60e3;
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const subs = new Set(), emit = () => subs.forEach(f => f());
export const onNews = f => { subs.add(f); return () => subs.delete(f); };
export const state = { loading: false, error: '' };
export const getNews = () => ls.get(KEY, null);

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
  try { ls.set(KEY, DEMO ? demoNews() : await callFunction('news', {})); }
  catch (e) { state.error = e.message || 'Die News konnten nicht geladen werden.'; }
  state.loading = false; emit();
}

/** Beim Abmelden alles vom Gerät nehmen */
export function clearNews() { ls.del(KEY); ls.del(WIFI); }

function demoNews() {
  const t = h => new Date(Date.now() - h * 3600e3).toISOString(), it = (ressort, n, h) => ({ ressort, title: `Beispiel-Schlagzeile ${n} aus dem Bereich ${ressort}`, text: 'Hier steht ein kurzer Text der Redaktion, damit man schon weiß, worum es geht.', link: 'https://www.tagesschau.de/', at: t(h) });
  return { fetched: t(0), audio: { at: t(1), dur: 112 }, topics: { day: t(20).slice(0, 10), list: ['Erstes Beispielthema', 'Zweites Beispielthema mit einem etwas längeren Titel', 'Drittes Beispielthema'] }, items: [it('Inland', 1, 1), it('Ausland', 2, 2), it('Wirtschaft', 3, 5), it('Wissen', 4, 20)] };
}

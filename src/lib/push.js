// Mitteilungen auf diesem Gerät ein- und ausschalten. Verschickt werden sie vom Server (Edge Function "push"),
// gezeigt vom Service Worker (sw.js), auch wenn die App zu ist.
import { callFunction } from './supabase.js';
import { getDoc, putDoc } from './store.js';
import { ls } from './util.js';

const KEY = 'dash:push'; // { endpoint, at } wenn auf diesem Gerät eingeschaltet
export const PREFS = { morning: true, evening: true, todos: true, training: true, news100: true, newsDay: true, lead: 15 };
export const getPrefs = () => ({ ...PREFS, ...(getDoc('push_prefs') || {}) });
export const setPrefs = p => putDoc('push_prefs', { ...getPrefs(), ...p });

export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isOn = () => supported() && Notification.permission === 'granted' && !!ls.get(KEY);
export const denied = () => supported() && Notification.permission === 'denied';

const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('Die App ist noch nicht fertig geladen. Schließ sie ganz, öffne sie neu und versuch es noch einmal.')), 8000))]);
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const device = () => (/iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android' : /Windows/.test(navigator.userAgent) ? 'Windows' : 'Gerät');

async function register() {
  const reg = await ready(), { key } = await callFunction('push', { action: 'key' }), want = bytes(key);
  let sub = await reg.pushManager.getSubscription();
  const have = sub?.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
  if (have && (have.length !== want.length || have.some((b, i) => b !== want[i]))) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  await callFunction('push', { action: 'subscribe', sub: sub.toJSON(), device: device() });
  ls.set(KEY, { endpoint: sub.endpoint, at: Date.now() });
}
/** Direkt aus einem Fingertipp aufrufen, sonst fragt das iPhone nicht nach der Erlaubnis */
export async function enable() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Ohne deine Erlaubnis kann das Dashboard keine Mitteilungen schicken.');
  await register();
}
export async function disable() {
  const saved = ls.get(KEY); ls.del(KEY);
  const sub = await ready().then(r => r.pushManager.getSubscription()).catch(() => null), endpoint = sub?.endpoint || saved?.endpoint;
  await sub?.unsubscribe().catch(() => {}); // ab hier kommt nichts mehr an, auch wenn der Server gerade nicht erreichbar ist
  if (endpoint) await callFunction('push', { action: 'unsubscribe', endpoint });
}
export const test = () => callFunction('push', { action: 'test', endpoint: ls.get(KEY)?.endpoint });

/** Beim Start: Hat das Gerät eine neue Adresse bekommen (kommt vor), dem Server Bescheid geben. Sonst einmal pro Woche. */
export async function keepAlive() {
  if (!isOn() || !navigator.onLine) return;
  const saved = ls.get(KEY), sub = await ready().then(r => r.pushManager.getSubscription());
  if (sub?.endpoint !== saved.endpoint || Date.now() - saved.at > 7 * 864e5) await register();
}

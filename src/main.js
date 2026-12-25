import './app.css';
import { $, $$, esc, ls, today } from './lib/util.js';
import { toast, closeAllSheets, confirmBox } from './lib/ui.js';
import './lib/install.js';
import { refreshF1 } from './lib/calendar.js';
import { refreshSubs } from './lib/cal-subs.js';
import { bookSubs } from './lib/fin-subs.js';
import { sb, isConfigured, getConfig, savedUser } from './lib/supabase.js';
import { initStore, sync, syncOnOpen, onChange, status, clearStore, isLocked, pendingCount, persistNow } from './lib/store.js';
import { applyTheme, currentTheme, setThemePref, onTheme } from './lib/theme.js';
import { ICONS, NAV_LABELS, RICH_EXTRA, positionNavIndicator, wireNavIndicator } from './lib/nav.js';
import { MODULES, TABBAR, preloadModules } from './modules/index.js';

applyTheme();
ls.del('dash:widget:endpoint'); // Rest vom früheren Widget
const app = $('#app');
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
let voice = null; // schon geladen: direkt öffnen, damit das Mikrofon noch zum Antippen zählt (iPhone)
const loadVoice = () => import('./lib/voice.js').then(m => voice = m);
const openVoice = opt => voice ? voice.openVoice(opt) : loadVoice().then(m => m.openVoice(opt)).catch(() => toast('Konnte nicht geladen werden. Bitte die App neu öffnen.'));

// ---------- Service Worker (offline + Mitteilungen) ----------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Ein geladenes Update wartet, bis die App das nächste Mal startet. Mittendrin aktiviert, fehlten der laufenden App ihre alten Dateien.
  let asked = false;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked || (had && document.hidden)) location.reload(); });
  navigator.serviceWorker.getRegistration().then(r => { if (r?.waiting && had) { asked = true; r.waiting.postMessage({ type: 'skip' }); } }).catch(() => {});
  navigator.serviceWorker.register('./sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Update geladen – beim nächsten Öffnen aktiv'); });
    });
  }).catch(() => {});
  // Mitteilung angetippt, während die App offen ist
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.type === 'goto' && /^#\/[\w?=-]*$/.test(e.data.hash)) location.hash = e.data.hash; });
}

// ---------- Einrichtung (falls config.js leer ist) ----------
function renderSetup() {
  const c = getConfig();
  app.innerHTML = `<div class="auth"><div class="card">
    <img src="./icon-192.png" alt=""><h1>Einrichten</h1>
    <p class="muted">Trag einmal die Daten deines Supabase-Projekts ein (Supabase → Project Settings → API). Sie werden nur auf diesem Gerät gespeichert.</p>
    <label class="f"><span>Project URL</span><input id="s-url" placeholder="https://xxxx.supabase.co" value="${esc(c.url)}" autocomplete="off"></label>
    <label class="f"><span>Publishable / anon key</span><input id="s-key" placeholder="sb_publishable_… oder eyJ…" value="${esc(c.key)}" autocomplete="off"></label>
    <p class="err hidden" id="s-err"></p>
    <div class="btn-row"><button class="btn" id="s-save">Speichern</button></div></div></div>`;
  $('#s-save').onclick = () => {
    const url = $('#s-url').value.trim(), key = $('#s-key').value.trim();
    if (!/^https:\/\/.+/.test(url) || key.length < 20) { const e = $('#s-err'); e.textContent = 'Bitte URL (https://…) und Key prüfen.'; e.classList.remove('hidden'); return; }
    ls.set('dash:config', { url, key }); location.reload();
  };
}

// ---------- Login ----------
function renderLogin() {
  app.innerHTML = `<div class="auth"><form class="card" id="login">
    <img src="./icon-192.png" alt=""><h1>Anmelden</h1><p class="muted">Dein persönliches Dashboard</p>
    <label class="f"><span>E-Mail</span><input id="l-mail" type="email" autocomplete="username" required></label>
    <label class="f"><span>Passwort</span><input id="l-pw" type="password" autocomplete="current-password" required></label>
    <p class="err hidden" id="l-err"></p>
    <div class="btn-row"><button class="btn" id="l-go">Anmelden</button></div>
    <p class="small" style="margin-top:16px">Probleme? <button type="button" class="link" id="l-cfg">Supabase-Verbindung ändern</button></p></form></div>`;
  $('#l-cfg').onclick = renderSetup;
  $('#login').onsubmit = async e => {
    e.preventDefault();
    const btn = $('#l-go'), err = $('#l-err'); btn.disabled = true; err.classList.add('hidden');
    const { data, error } = await sb().then(c => c.auth.signInWithPassword({ email: $('#l-mail').value.trim(), password: $('#l-pw').value })).catch(e => ({ error: e }));
    btn.disabled = false;
    if (error) { err.textContent = error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch.' : error.message; err.classList.remove('hidden'); return; }
    start(data.user.id);
  };
}

// ---------- App-Hülle ----------
let current = null;
function renderShell() {
  // Eine Navigation für beide Modi: oben schwebende Pillen-Leiste (Windows/iPad), unten Tab-Leiste (iPhone)
  const link = id => { const m = MODULES.find(x => x.id === id); const x = RICH_EXTRA[id]; return `<a href="#/${m.id}" data-m="${m.id}"${x ? ` data-x="${x}" title="${esc(m.title)}" aria-label="${esc(m.title)}"` : ''}><span class="ic">${ICONS[m.id] || m.icon}</span><span class="lb">${esc(NAV_LABELS[m.id] || m.short || m.title)}</span></a>`; };
  app.innerHTML = `<div class="shell">
    <header class="topbar">
      <div class="tb-row">
        <a class="brand" href="#/heute" aria-label="Dashboard – Heute"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="5" width="6" height="6" rx="1.6" opacity=".35"/><rect x="13" y="5" width="6" height="6" rx="1.6"/><rect x="5" y="13" width="6" height="6" rx="1.6" opacity=".35"/><rect x="13" y="13" width="6" height="6" rx="1.6" opacity=".35"/></svg></span><b>Dashboard</b></a>
        <nav class="tabbar" aria-label="Navigation"><span class="nav-ind" aria-hidden="true"></span>${[...TABBAR.filter(i => i !== 'mehr'), ...Object.keys(RICH_EXTRA), 'mehr'].map(link).join('')}</nav>
        <div class="tb-actions">
          <button class="sync" id="sync" title="Jetzt synchronisieren" aria-label="Jetzt synchronisieren"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4.5L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.5l1.7-2M20 20v-4.5h-4.5"/></svg><span></span></button>
          <button class="talk" id="talk" title="Sprechen oder schreiben (Taste /)" aria-label="Sprechen"><span>${ICONS.mic}</span><b>Sag was</b></button>
          <button class="icon-btn tb-theme" id="theme-tg" aria-label="Hell/Dunkel umschalten" title="Hell/Dunkel"></button>
          <a class="icon-btn tb-set" href="#/einstellungen" data-m="einstellungen" aria-label="Einstellungen" title="Einstellungen">${ICONS.einstellungen}</a>
        </div>
      </div>
      <h1 id="title"></h1>
    </header>
    <main class="content" id="view"></main>
  </div>`;
  const tg = $('#theme-tg');
  // Zyklus Hell -> Warm -> Dunkel -> Glas -> Hell; das Icon zeigt das nächste Design
  const DROP = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5c3.5 4 6 7 6 10.2a6 6 0 0 1-12 0C6 10.5 8.5 7.5 12 3.5z"/><path d="M9.2 14a2.9 2.9 0 0 0 2.6 2.8"/></svg>';
  const CUP = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10h12v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4z"/><path d="M16.5 11.5h1.5a2.5 2.5 0 0 1 0 5h-1.5M8 3.5c-.8 1 .8 1.8 0 3M12 3.5c-.8 1 .8 1.8 0 3"/></svg>';
  const NEXT = { light: ['warm', CUP, 'Warm'], warm: ['dark', ICONS.moon, 'Dunkel'], dark: ['glass', DROP, 'Glas'], glass: ['light', ICONS.sun, 'Hell'] };
  const paintTheme = () => {
    const [, icon, name] = NEXT[currentTheme()] || NEXT.light;
    tg.innerHTML = icon; tg.title = `Design: ${name}`; tg.setAttribute('aria-label', `Zu Design ${name} wechseln`);
  };
  tg.onclick = () => setThemePref((NEXT[currentTheme()] || NEXT.light)[0]);
  onTheme(paintTheme); paintTheme();
  $('#talk').onclick = () => openVoice({ auto: true });
  document.addEventListener('keydown', e => { if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) { e.preventDefault(); openVoice(); } });
  $('#sync').onclick = () => {
    document.activeElement?.blur?.(); // solange ein Feld aktiv ist, wird nichts heruntergeladen
    sync().then(() => toast(status.state === 'ok' ? 'Synchronisiert' : status.error || (status.state === 'offline' ? 'Offline – wird später hochgeladen' : 'Wird gleich synchronisiert')));
  };
  let warned = false;
  onChange(t => {
    if (t !== '_status') return;
    paintSync();
    if (status.full && !warned) { warned = true; toast('Der Speicher auf diesem Gerät ist voll. Bitte online bleiben, bis alles synchron ist.'); }
    if (!status.full) warned = false;
  });
  paintSync();
  window.addEventListener('hashchange', route);
  window.addEventListener('hashchange', positionNavIndicator); // läuft nach route(): Pille zum aktiven Link schieben
  route();
  positionNavIndicator(); wireNavIndicator();
}
const SYNC_TXT = { idle: '', syncing: 'Sync…', ok: 'Synchron', pending: 'Ausstehend', offline: 'Offline', error: 'Sync-Fehler', local: 'Demo' };
function paintSync() {
  const b = $('#sync'); if (!b) return;
  b.className = 'sync ' + status.state; b.querySelector('span').textContent = SYNC_TXT[status.state] || '';
  const last = status.last ? 'Zuletzt: ' + new Date(status.last).toLocaleString('de-DE') : 'Noch nicht synchronisiert';
  b.title = (status.error ? status.error + ' – ' : '') + last + ' (Klick: jetzt synchronisieren)';
}
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  return { id: path || 'heute', params: new URLSearchParams(qs || '') };
}
// ---------- Router mit Seitenwechsel-Animation ----------
// route() = prepare (altes Modul weg, Blätter zu, Navigation markieren) + swap (Titel, neues Modul).
// Danach wird die neue Seite sanft eingeblendet (siehe styles/motion.css).
let currentId = null, navToken = 0;
const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
const NAV_ORDER = [...TABBAR, ...MODULES.map(m => m.id).filter(id => !TABBAR.includes(id))];
function route() {
  // ---- prepare ----
  const { id, params } = parseHash();
  const mod = MODULES.find(m => m.id === id) || MODULES[0];
  const prevId = currentId;
  const sheetOpen = !!document.querySelector('.sheet-bg'); // vor dem Schließen prüfen
  if (typeof current === 'function') { try { current(); } catch (e) { console.error(e); } }
  current = null;
  closeAllSheets();
  $$('[data-m]').forEach(a => a.classList.toggle('on', a.dataset.m === mod.id || (a.dataset.m === 'mehr' && a.closest('.tabbar') && !TABBAR.includes(mod.id))));
  currentId = mod.id;
  const token = ++navToken;
  // ---- swap ----
  const swap = () => {
    if (token !== navToken) return; // von einem schnelleren Wechsel überholt
    $('#title').textContent = mod.head || mod.title;
    document.title = mod.title + ' · Dashboard';
    // Jede Seite bekommt einen frischen, leeren Container. Sonst bleiben die Klick-Handler der vorherigen Seiten
    // am alten Element hängen und reagieren mit (z. B. doppeltes Abhaken, falscher Seiteninhalt).
    const prev = $('#view'), view = prev.cloneNode(false); prev.replaceWith(view); view.className = 'content mod-' + mod.id;
    window.scrollTo(0, 0);
    if (params.get && params.get('sag')) setTimeout(() => openVoice({ auto: true }), 300);
    try { current = mod.mount(view, { params, setTitle: t => { $('#title').textContent = t; } }); }
    catch (e) { console.error(e); view.innerHTML = `<div class="card"><b>Fehler im Modul</b><p class="muted">${esc(e.message)}</p></div>`; }
  };
  // ---- animieren oder direkt ----
  // Bewusst ohne View-Transition-API: die friert die Seite ein und fotografiert sie (ruckelt auf schwächeren PCs).
  // Stattdessen: neue Seite sofort einsetzen und nur mit opacity/transform einblenden (läuft auf der Grafikkarte).
  swap();
  if (prevId === null || prevId === mod.id || sheetOpen || reduceMQ.matches || document.hidden) return;
  const view = $('#view'), title = $('#title');
  const dir = NAV_ORDER.indexOf(mod.id) >= NAV_ORDER.indexOf(prevId) ? 'fwd' : 'back';
  for (const n of [view, title]) { n.classList.remove('pg-in', 'fwd', 'back'); void n.offsetWidth; n.classList.add('pg-in', dir); }
  view.addEventListener('animationend', () => view.classList.remove('pg-in', 'fwd', 'back'), { once: true });
}

// ---------- Nach längerer Pause auffrischen ----------
// Die installierte App bleibt oft tagelang offen. Ohne das stünde morgens noch „Heute“ von gestern mit altem Wetter da.
function wireRefresh() {
  let day = today(), seenAt = Date.now();
  const check = () => {
    if (document.hidden) return;
    const away = Date.now() - seenAt; seenAt = Date.now();
    const newDay = day !== today();
    if (!newDay && !(away > 15 * 60e3 && currentId === 'heute')) return;
    if (!['heute', 'kalender', 'todos', 'stundenplan', 'habits', 'fitness'].includes(currentId)) { day = today(); return; }
    const el = document.activeElement;
    if (document.querySelector('.sheet-bg, .hm-editing, .ft-setup') || /INPUT|TEXTAREA|SELECT/.test(el?.tagName)) return; // nicht mitten in einer Eingabe
    day = today(); bookSubs(); route();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) seenAt = Date.now(); else check(); });
  setInterval(check, 60000);
}

/** Auf einem anderen Gerät wurde die Verschlüsselung eingeschaltet: erst entsperren, dann weiter */
async function lockScreen() {
  const { renderLocked } = await import('./modules/crypt-ui.js');
  renderLocked(app, async () => {
    const n = pendingCount();
    if (!(await confirmBox('Abmelden?', n ? `${n} Änderungen auf diesem Gerät sind noch nicht hochgeladen und gehen dabei verloren.` : 'In deinem Konto bleibt alles erhalten.', 'Abmelden', !!n))) return;
    if (!DEMO) await import('./lib/push.js').then(p => p.isOn() && p.disable()).catch(() => {}); // abgemeldete Geräte bekommen nichts mehr
    ls.set('dash:logout', true); const { error } = await (await sb()).auth.signOut({ scope: 'local' }).catch(e => ({ error: e }));
    if (error) { ls.del('dash:logout'); toast('Abmelden hat nicht geklappt: ' + error.message); }
  });
}

function start(user = null) {
  initStore({ demo: DEMO, user });
  if (isLocked()) { lockScreen(); return; }
  onChange(t => { if (t === '_status' && status.state !== 'syncing' && isLocked()) { persistNow(); location.reload(); } });
  renderShell();
  wireRefresh();
  syncOnOpen().then(() => { bookSubs(); setTimeout(() => { refreshF1().then(refreshSubs).catch(e => console.warn('Kalender', e)); }, 3000); });
  // Übrige Bereiche im Hintergrund laden, wenn die Startseite steht: Wechsel gehen dann ohne Warten
  setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { preloadModules(); loadVoice().catch(() => {}); if (!DEMO) import('./lib/push.js').then(p => p.keepAlive()).catch(() => {}); }), 1200);
}

async function boot() {
  if (DEMO) return start();
  if (!isConfigured()) return renderSetup();
  // Mit gespeichertem Login sofort starten (Daten liegen lokal), ohne auf das Netz zu warten.
  // Ist der Login abgelaufen, meldet Supabase gleich SIGNED_OUT und es erscheint die Anmeldung.
  const user = savedUser();
  if (user != null) start(user || null); else renderLogin();
  (await sb()).auth.onAuthStateChange(async ev => {
    if (ev !== 'SIGNED_OUT') return;
    // Nur beim bewussten Abmelden die lokalen Daten löschen. Läuft bloß der Login ab, bleiben sie (samt noch nicht
    // hochgeladener Änderungen) und sind nach dem Anmelden wieder da.
    if (ls.get('dash:logout')) { ls.del('dash:logout'); clearStore(); await import('./lib/news.js').then(n => n.clearNews()).catch(() => {}); indexedDB.deleteDatabase('dash-wardrobe'); /* Fotos vom früheren Kleiderschrank */ }
    location.hash = ''; location.reload();
  });
}
boot();

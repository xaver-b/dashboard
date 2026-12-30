import './app.css';
import { $, $$, esc, ls, today, compactMQ } from './lib/util.js';
import { toast, closeAllSheets, confirmBox } from './lib/ui.js';
import './lib/install.js';
import { refreshF1 } from './lib/calendar.js';
import { refreshSubs } from './lib/cal-subs.js';
import { bookSubs } from './lib/fin-subs.js';
import { sb, isConfigured, getConfig, savedUser } from './lib/supabase.js';
import { initStore, sync, syncOnOpen, onChange, status, clearStore, isLocked, pendingCount, persistNow } from './lib/store.js';
import { applyTheme } from './lib/theme.js';
import { openThemes } from './lib/theme-ui.js';
import { ICONS, navOrder, navGroups } from './lib/nav.js';
import { navHTML, toggleGroup, openNavEdit } from './lib/nav-ui.js';
import { openArea } from './lib/areas-ui.js';
import { MODULES, customModule, preloadModules } from './modules/index.js';

applyTheme();
ls.del('dash:widget:endpoint'); // Rest vom früheren Widget
const app = $('#app');
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');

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
  // Windows/iPad: Leiste links mit allen Bereichen. iPhone: Liste (modules/more.js), die Knöpfe (.bar) liegen unten.
  const act = (id, icon, label) => `<button id="${id}">${icon}<span>${label}</span></button>`;
  app.innerHTML = `<div class="shell">
    <aside class="side">
      <a class="brand" href="#/heute" aria-label="Dashboard, zu Home"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="5" width="6" height="6" rx="1.6" opacity=".35"/><rect x="13" y="5" width="6" height="6" rx="1.6"/><rect x="5" y="13" width="6" height="6" rx="1.6" opacity=".35"/><rect x="13" y="13" width="6" height="6" rx="1.6" opacity=".35"/></svg></span><b>Dashboard</b></a>
      <nav class="nav" aria-label="Bereiche"></nav>
      <div class="bar"><a class="home" href="#/mehr" data-m="mehr">${ICONS.home}<span>Home</span></a>${act('themes', ICONS.palette, 'Themen')}${act('sync', ICONS.sync, 'Abgleich')}<a href="#/einstellungen" data-m="einstellungen">${ICONS.einstellungen}<span>Einstellungen</span></a></div>
    </aside>
    <header class="topbar"><a class="tb-back" href="#/mehr" aria-label="Zurück zur Übersicht">${ICONS.back}</a><h1 id="title"></h1><div id="acts"></div></header>
    <main class="content" id="view"></main>
  </div>`;
  let navNow = '';
  const slide = new ResizeObserver(() => movePill(true)); // beim Auf- und Zuklappen geht die Markierung genau mit
  const paintNav = () => { const h = navHTML(); if (navNow === h) return; navNow = h; const n = $('.nav'), y = n.scrollTop; n.innerHTML = h; n.scrollTop = y; slide.disconnect(); $$('.ng-b').forEach(b => slide.observe(b)); mark(); };
  $('.nav').onclick = e => {
    const h = e.target.closest('.ng-h'); if (h) { toggleGroup(h.parentElement); navNow = navHTML(); movePill(); }
    else if (e.target.closest('.ng-n')) openArea();
    else if (e.target.closest('.ng-o')) openNavEdit();
  };
  paintNav();
  new ResizeObserver(() => movePill()).observe($('.nav'));
  $('#themes').onclick = openThemes;
  $('.tb-back').onclick = goHome;
  $('.home').onclick = e => { goHome(e); if (currentId === 'mehr') window.scrollTo({ top: 0, behavior: reduceMQ.matches ? 'auto' : 'smooth' }); };
  $('#sync').onclick = () => {
    document.activeElement?.blur?.(); // solange ein Feld aktiv ist, wird nichts heruntergeladen
    sync().then(() => toast(status.state === 'ok' ? 'Synchronisiert' : status.error || (status.state === 'offline' ? 'Offline – wird später hochgeladen' : 'Wird gleich synchronisiert')));
  };
  let warned = false;
  onChange(t => {
    if (t === 'docs') paintNav();
    if (t !== '_status') return;
    paintSync();
    if (status.full && !warned) { warned = true; toast('Der Speicher auf diesem Gerät ist voll. Bitte online bleiben, bis alles synchron ist.'); }
    if (!status.full) warned = false;
  });
  paintSync();
  window.addEventListener('hashchange', route);
  compactMQ.addEventListener?.('change', route);
  route();
}
const SYNC_TXT = { syncing: 'Lädt…', offline: 'Offline', error: 'Fehler' };
function paintSync() {
  const b = $('#sync'); if (!b) return;
  b.className = 'sync ' + status.state; b.querySelector('span').textContent = SYNC_TXT[status.state] || 'Abgleich';
  const last = status.last ? 'Zuletzt: ' + new Date(status.last).toLocaleString('de-DE') : 'Noch nicht synchronisiert';
  b.title = (status.error ? status.error + ' – ' : '') + last + ' (Klick: jetzt synchronisieren)';
}
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const compact = compactMQ.matches;
  // iPhone und PC haben je eine eigene Startseite: „mehr“ und „heute“
  const home = compact ? 'mehr' : 'heute';
  return { id: !path || path === 'mehr' || path === 'heute' ? home : path, params: new URLSearchParams(qs || '') };
}
// ---------- Router mit Seitenwechsel-Animation ----------
// route() = prepare (altes Modul weg, Blätter zu, Navigation markieren) + swap (Titel, neues Modul).
// Danach wird die neue Seite sanft eingeblendet (siehe styles/motion.css).
let currentId = null, navToken = 0;
const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)'), coarseMQ = matchMedia('(pointer: coarse)');
const mark = () => { $$('[data-m]').forEach(a => { const on = a.dataset.m === currentId; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }); movePill(); };
/** Die Markierung in der Leiste (PC, iPad) gleitet zum neuen Bereich. Erst wenn sie sitzt, ersetzt sie den Hintergrund des Eintrags. */
function movePill(now = false) {
  const nav = $('.nav'), a = nav?.querySelector('a.on'), p = nav?.querySelector('.nav-pill'); if (!p) return;
  nav.querySelectorAll('.ng').forEach(g => g.classList.toggle('has', g.contains(a))); // zugeklappt zeigt dann der Name, wo man ist
  if (!a || !a.offsetHeight || a.closest('.shut')) { p.style.opacity = 0; return; }
  const first = now || p.style.opacity !== '1'; if (first) p.style.transition = 'none'; // nicht von irgendwoher hereinfliegen
  p.style.height = a.offsetHeight + 'px'; p.style.transform = `translateY(${a.offsetTop}px)`; p.style.opacity = 1;
  if (first) { void p.offsetWidth; p.style.transition = ''; }
}
/* ---------- Verlauf ----------
   Jeder Eintrag im Browser-Verlauf bekommt eine Nummer (i) und die Seite davor (from). So ist klar, ob es zurück ging,
   und jede Seite steht danach wieder dort, wo man sie verlassen hat. */
history.scrollRestoration = 'manual';
const scrolls = {}; let pos = 0, tapped = false, native = false;
window.addEventListener('popstate', e => { native = !!e.hasUAVisualTransition; });
function track(from) {
  const st = history.state;
  if (st) { if (st.i != null) pos = st.i; return from !== null; } // Eintrag gab es schon: vor oder zurück
  if (from !== null) pos++;
  history.replaceState({ i: pos, from }, ''); delete scrolls[pos];
  return false;
}
/** Pfeil und Home: Kam man von der Startseite, dann wirklich zurück, statt den Verlauf immer länger zu machen */
function goHome(e) {
  if (currentId === 'mehr') return;
  if (history.state?.from === 'mehr') { e.preventDefault(); tapped = true; history.back(); }
}
let listY = 0; // wo man auf der Handy-Startseite war
function route() {
  // ---- prepare ----
  const { id, params } = parseHash();
  const mod = MODULES.find(m => m.id === id) || customModule(id) || MODULES[0];
  const prevId = currentId;
  if (prevId) scrolls[pos] = window.scrollY;
  const back = track(prevId), byFinger = back && !tapped && (native || coarseMQ.matches); tapped = native = false;
  const sheetOpen = !!document.querySelector('.sheet-bg'); // vor dem Schließen prüfen
  if (typeof current === 'function') { try { current(); } catch (e) { console.error(e); } }
  current = null;
  closeAllSheets();
  if (prevId === 'mehr' && mod.id !== 'mehr') listY = window.scrollY;
  currentId = mod.id; mark();
  document.documentElement.classList.toggle('is-list', mod.id === 'mehr');
  const token = ++navToken;
  // ---- swap ----
  const swap = () => {
    if (token !== navToken) return; // von einem schnelleren Wechsel überholt
    $('#title').textContent = mod.head || mod.title; $('#acts').replaceChildren();
    document.title = mod.title + ' · Dashboard';
    // Jede Seite bekommt einen frischen, leeren Container. Sonst bleiben die Klick-Handler der vorherigen Seiten
    // am alten Element hängen und reagieren mit (z. B. doppeltes Abhaken, falscher Seiteninhalt).
    const prev = $('#view'), view = prev.cloneNode(false); prev.replaceWith(view); view.className = 'content mod-' + mod.id;
    window.scrollTo(0, 0);
    try { current = mod.mount(view, { params, acts: $('#acts'), setTitle: t => { $('#title').textContent = t; } }); }
    catch (e) { console.error(e); view.innerHTML = `<div class="card"><b>Fehler im Modul</b><p class="muted">${esc(e.message)}</p></div>`; }
    const y = back ? scrolls[pos] : mod.id === 'mehr' ? listY : 0;
    if (y) { window.scrollTo(0, y); if (Math.abs(window.scrollY - y) > 2) requestAnimationFrame(() => { if (token === navToken) window.scrollTo(0, y); }); }
  };
  // ---- animieren oder direkt ----
  // Bewusst ohne View-Transition-API: die friert die Seite ein und fotografiert sie (ruckelt auf schwächeren PCs).
  // Stattdessen: neue Seite sofort einsetzen und nur mit opacity/transform einblenden (läuft auf der Grafikkarte).
  swap();
  // Beim Wischen schiebt das Gerät die Seite selbst. Eine zweite Animation danach sähe wie ein Wackeln aus.
  if (prevId === null || prevId === mod.id || byFinger || sheetOpen || reduceMQ.matches || document.hidden) return;
  const view = $('#view'), title = $('#title');
  const O = compactMQ.matches ? ['mehr', ...navOrder(), 'einstellungen'] : ['heute', ...navGroups().flatMap(g => g.ids), 'einstellungen'], dir = O.indexOf(mod.id) >= O.indexOf(prevId) ? 'fwd' : 'back';
  for (const n of [view, title]) { n.classList.remove('pg-in', 'fwd', 'back'); void n.offsetWidth; n.classList.add('pg-in', dir); }
  // Nur auf die eigene Animation hören, nicht auf die von Diagrammen oder Knöpfen in der Seite
  const done = e => { if (e.target !== view) return; view.removeEventListener('animationend', done); view.classList.remove('pg-in', 'fwd', 'back'); };
  view.addEventListener('animationend', done);
}

// ---------- Nach längerer Pause auffrischen ----------
// Die installierte App bleibt oft tagelang offen. Ohne das stünde morgens noch „Heute“ von gestern mit altem Wetter da.
function wireRefresh() {
  let day = today(), seenAt = Date.now();
  const check = () => {
    if (document.hidden) return;
    const away = Date.now() - seenAt; seenAt = Date.now();
    const newDay = day !== today();
    if (!newDay && !(away > 15 * 60e3 && ['heute', 'mehr'].includes(currentId))) return;
    if (!['mehr', 'heute', 'kalender', 'todos', 'stundenplan', 'habits', 'fitness'].includes(currentId)) { day = today(); return; }
    const el = document.activeElement;
    if (document.querySelector('.sheet-bg, .hm-editing, .mh-g.sorting, .ft-setup') || /INPUT|TEXTAREA|SELECT/.test(el?.tagName)) return; // nicht mitten in einer Eingabe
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
  ls.del('dash:news'); ls.del('dash:news:wifi'); // Reste der früheren News
  syncOnOpen().then(() => { bookSubs(); setTimeout(() => { refreshF1().then(refreshSubs).catch(e => console.warn('Kalender', e)); }, 3000); });
  // Fotos aus „Entwicklung“, die noch nicht hochgeladen sind
  const faces = () => { if (!DEMO && ls.get('dash:face:wait')) import('./lib/face.js').then(f => f.flushFaces()).catch(e => console.warn('Foto', e)); };
  setTimeout(faces, 5000); window.addEventListener('online', faces);
  // Übrige Bereiche im Hintergrund laden, wenn die Startseite steht: Wechsel gehen dann ohne Warten
  setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { preloadModules(); if (!DEMO) import('./lib/push.js').then(p => p.keepAlive()).catch(() => {}); }), 1200);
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
    if (ls.get('dash:logout')) { ls.del('dash:logout'); clearStore(); indexedDB.deleteDatabase('dash-wardrobe'); /* Fotos vom früheren Kleiderschrank */ indexedDB.deleteDatabase('dash-face'); }
    location.hash = ''; location.reload();
  });
}
boot();

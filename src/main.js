import './app.css';
import { $, $$, esc, ls } from './lib/util.js';
import { toast, closeAllSheets } from './lib/ui.js';
import { openVoice } from './lib/voice.js';
import { sb, isConfigured, getConfig } from './lib/supabase.js';
import { initStore, sync, onChange, status, clearStore } from './lib/store.js';
import { applyTheme } from './lib/theme.js';
import { MODULES, TABBAR } from './modules/index.js';

applyTheme();
const app = $('#app');
const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');

// ---------- Service Worker (offline + Windows-Widget) ----------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Update geladen – beim nächsten Öffnen aktiv'); });
    });
  }).catch(() => {});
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
    const { error } = await sb().auth.signInWithPassword({ email: $('#l-mail').value.trim(), password: $('#l-pw').value });
    btn.disabled = false;
    if (error) { err.textContent = error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch.' : error.message; err.classList.remove('hidden'); return; }
    start();
  };
}

// ---------- App-Hülle ----------
let current = null;
function renderShell() {
  const nav = MODULES.filter(m => !m.hidden);
  app.innerHTML = `<div class="shell">
    <nav class="sidebar" aria-label="Module"><div class="brand"><img src="./icon-192.png" alt="">Dashboard</div>
      ${nav.map(m => `<a href="#/${m.id}" data-m="${m.id}"><span class="ic">${m.icon}</span>${esc(m.title)}</a>`).join('')}
      <div class="grow"></div><a href="#/einstellungen" data-m="einstellungen"><span class="ic">⚙️</span>Einstellungen</a></nav>
    <div class="page"><header class="topbar"><h1 id="title"></h1><button class="talk" id="talk" title="Sprechen oder schreiben (Taste /)" aria-label="Sprechen"><span>🎙️</span><b>Sag was</b></button><button class="sync" id="sync" title="Jetzt synchronisieren"><i></i><span></span></button></header>
      <main class="content" id="view"></main></div>
    <nav class="tabbar" aria-label="Navigation">${TABBAR.map(id => { const m = MODULES.find(x => x.id === id); return `<a href="#/${m.id}" data-m="${m.id}"><span class="ic">${m.icon}</span>${esc(m.short || m.title)}</a>`; }).join('')}</nav>
  </div>`;
  $('#talk').onclick = () => openVoice({ auto: true });
  document.addEventListener('keydown', e => { if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) { e.preventDefault(); openVoice(); } });
  $('#sync').onclick = () => sync().then(() => toast(status.state === 'ok' ? 'Synchronisiert' : status.error || 'Offline – wird später hochgeladen'));
  onChange(t => { if (t === '_status') paintSync(); });
  paintSync();
  window.addEventListener('hashchange', route);
  route();
}
const SYNC_TXT = { idle: '', syncing: 'Sync…', ok: 'Synchron', pending: 'Ausstehend', offline: 'Offline', error: 'Sync-Fehler', local: 'Demo' };
function paintSync() {
  const b = $('#sync'); if (!b) return;
  b.className = 'sync ' + status.state; b.querySelector('span').textContent = SYNC_TXT[status.state] || '';
  b.title = status.error || (status.last ? 'Zuletzt: ' + new Date(status.last).toLocaleString('de-DE') : '');
}
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  return { id: path || 'heute', params: new URLSearchParams(qs || '') };
}
function route() {
  const { id, params } = parseHash();
  const mod = MODULES.find(m => m.id === id) || MODULES[0];
  if (typeof current === 'function') { try { current(); } catch (e) { console.error(e); } }
  current = null;
  closeAllSheets();
  $$('[data-m]').forEach(a => a.classList.toggle('on', a.dataset.m === mod.id || (a.dataset.m === 'mehr' && a.closest('.tabbar') && !TABBAR.includes(mod.id))));
  $('#title').textContent = mod.title;
  document.title = mod.title + ' · Dashboard';
  const view = $('#view'); view.innerHTML = ''; view.className = 'content mod-' + mod.id;
  window.scrollTo(0, 0);
  if (params.get && params.get('sag')) setTimeout(() => openVoice({ auto: true }), 300);
  try { current = mod.mount(view, { params, setTitle: t => { $('#title').textContent = t; } }); }
  catch (e) { console.error(e); view.innerHTML = `<div class="card"><b>Fehler im Modul</b><p class="muted">${esc(e.message)}</p></div>`; }
}

async function start() {
  initStore({ demo: DEMO });
  renderShell();
  sync();
}

async function boot() {
  if (DEMO) return start();
  if (!isConfigured()) return renderSetup();
  let session = null;
  try { session = (await sb().auth.getSession()).data.session; } catch {}
  // Offline: mit dem gespeicherten Login trotzdem starten (Daten liegen lokal)
  if (session || (!navigator.onLine && localStorage.getItem('dash:auth'))) start(); else renderLogin();
  sb().auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') { clearStore(); location.hash = ''; location.reload(); } });
}
boot();

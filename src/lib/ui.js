import { $, esc } from './util.js';

let toastTimer;
const openSheets = new Set();
// Klick-Sperre direkt nach Öffnen/Schließen eines Blatts: verhindert, dass der 2. Klick eines Doppelklicks durchrutscht.
let clickGuardUntil = 0;
const guardClicks = () => { clickGuardUntil = performance.now() + 350; };
document.addEventListener('click', e => {
  if (performance.now() < clickGuardUntil && e.isTrusted) { e.stopPropagation(); e.preventDefault(); }
}, true);
/** Schließt alle offenen Blätter (z. B. beim Wechsel des Moduls) */
export function closeAllSheets() { [...openSheets].forEach(c => c()); }
export function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/** Öffnet ein Blatt (unten auf dem Handy, mittig am PC). Gibt {el, close} zurück. */
export function sheet(title, html, { onClose, wide = false } = {}) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="grab"></div>
    <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-x aria-label="Schließen">✕</button></div>
    <div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(bg);
  guardClicks();
  document.body.classList.add('noscroll');
  const close = () => {
    if (!openSheets.delete(close)) return;
    bg.remove();
    guardClicks();
    if (!document.querySelector('.sheet-bg')) document.body.classList.remove('noscroll');
    document.removeEventListener('keydown', key);
    onClose && onClose();
  };
  openSheets.add(close);
  const key = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-x]')) close(); });
  // „✕“ schon beim Loslassen schließen: Bei offener Tastatur verschiebt sich das Layout zwischen Loslassen und Klick, der Klick ginge sonst ins Leere.
  bg.addEventListener('pointerup', e => { if (e.target.closest('[data-x]')) close(); });
  setTimeout(() => { const f = bg.querySelector('[autofocus]'); f && f.focus(); }, 60);
  return { el: bg.querySelector('.sheet-body'), close };
}

export function confirmBox(title, text, ok = 'Löschen', danger = true) {
  return new Promise(res => {
    const s = sheet(title, `<p class="muted">${esc(text)}</p><div class="btn-row"><button class="btn ghost" data-no>Abbrechen</button><button class="btn ${danger ? 'danger' : ''}" data-yes>${esc(ok)}</button></div>`, { onClose: () => res(false) });
    s.el.querySelector('[data-no]').onclick = () => s.close();
    s.el.querySelector('[data-yes]').onclick = () => { res(true); s.close(); };
  });
}

export const empty = (title, text = '') => `<div class="empty"><b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}</div>`;

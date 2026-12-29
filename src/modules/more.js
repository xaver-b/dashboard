// Startseite auf dem Handy: alle Bereiche als Liste wie in einem Messenger. Die Reihenfolge gilt auch für die Leiste am PC und iPad.
import { esc, today, fmtDate } from '../lib/util.js';
import { onChange, putDoc, whenIdle } from '../lib/store.js';
import { ICONS, NAV_LABELS, navOrder } from '../lib/nav.js';
import { overview } from '../lib/overview.js';
import * as news from '../lib/news.js';

export default {
  id: 'mehr', title: 'Dashboard', short: 'Mehr', icon: '☰', hidden: true,
  mount(root) {
    let sorting = false, drag = null, press = null, swallow = false;
    const row = id => { const i = overview(id); return `<a class="cl-row" href="#/${id}" data-id="${id}"><span class="cl-av av-${id}">${ICONS[id]}</span>
      <span class="cl-main"><b>${esc(NAV_LABELS[id])}</b><span>${esc(i.text)}</span></span>${i.n ? `<span class="cl-n num" aria-label="${i.n} offen">${i.n}</span>` : ''}
      ${sorting ? `<span class="cl-grip" tabindex="0" role="button" aria-label="${esc(NAV_LABELS[id])} verschieben (Pfeiltasten)"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 9h14M5 15h14"/></svg></span>` : ''}</a>`; };
    function paint() {
      if (drag) return;
      root.innerHTML = `<div class="cl-top"><span>${sorting ? 'Am Griff ziehen' : esc(fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'long' }))}</span><button class="link" data-sort>${sorting ? 'Fertig' : 'Ordnen'}</button></div>
        <div class="cl${sorting ? ' sorting' : ''}">${navOrder().map(row).join('')}</div>`;
    }
    const rows = () => [...root.querySelectorAll('.cl-row')];
    const store = () => putDoc('nav_order', rows().map(r => r.dataset.id));
    const setSort = on => { sorting = on; paint(); if (on) navigator.vibrate?.(8); };
    root.addEventListener('click', e => {
      if (swallow) { swallow = false; e.preventDefault(); return; }
      if (e.target.closest('[data-sort]')) return setSort(!sorting);
      if (sorting && e.target.closest('.cl-row')) e.preventDefault();
    });
    root.addEventListener('contextmenu', e => { if (e.target.closest('.cl')) e.preventDefault(); });
    root.addEventListener('pointerdown', e => {
      swallow = false; const r = e.target.closest('.cl-row'); if (!r || e.button > 0) return;
      if (!sorting) { press = { x: e.clientX, y: e.clientY, t: setTimeout(() => { press = null; swallow = true; setSort(true); }, 500) }; return; }
      if (!e.target.closest('.cl-grip')) return;
      e.preventDefault(); drag = { r, y: e.clientY, pid: e.pointerId, moved: false }; r.setPointerCapture(e.pointerId); r.classList.add('drag');
    });
    root.addEventListener('pointermove', e => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { clearTimeout(press.t); press = null; }
      if (!drag || e.pointerId !== drag.pid) return;
      const { r } = drag, h = r.offsetHeight; let d = e.clientY - drag.y;
      const swap = (n, before, sign) => { drag.moved = true; before ? n.before(r) : n.after(r); drag.y += sign * h; d -= sign * h; n.animate?.([{ transform: `translateY(${sign * h}px)` }, { transform: 'none' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180, easing: 'ease-out' }); };
      while (d > h / 2 && r.nextElementSibling) swap(r.nextElementSibling, false, 1);
      while (d < -h / 2 && r.previousElementSibling) swap(r.previousElementSibling, true, -1);
      r.style.transform = `translateY(${d}px)`;
    });
    const end = () => { if (press) { clearTimeout(press.t); press = null; } if (!drag) return; const { r, moved } = drag; drag = null; r.classList.remove('drag'); r.style.transform = ''; if (moved) store(); };
    for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, end);
    root.addEventListener('keydown', e => {
      const r = e.target.closest?.('.cl-grip')?.closest('.cl-row'), up = e.key === 'ArrowUp'; if (!r || (!up && e.key !== 'ArrowDown')) return;
      e.preventDefault(); const n = up ? r.previousElementSibling : r.nextElementSibling; if (!n) return;
      up ? n.before(r) : n.after(r); const id = r.dataset.id; store(); root.querySelector(`[data-id="${id}"] .cl-grip`)?.focus();
    });
    let queued = false;
    const soon = () => { if (queued) return; queued = true; setTimeout(() => whenIdle('list', () => { queued = false; if (root.isConnected) paint(); }), 0); };
    const off = onChange(t => { if (t !== '_status') soon(); }), offN = news.onNews(soon), tick = setInterval(soon, 60000);
    paint();
    return () => { off(); offN(); clearInterval(tick); end(); };
  }
};

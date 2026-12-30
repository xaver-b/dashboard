// Seite eines eigenen Bereichs: Textfelder, Listen, Tabellen und Links (Aufbau der Daten: lib/areas.js)
import { esc, uid } from '../lib/util.js';
import { put, onChange, whenIdle } from '../lib/store.js';
import { toast, confirmBox, empty } from '../lib/ui.js';
import { area, DOC, TYPES, cleanUrl, hostOf } from '../lib/areas.js';
import { openArea } from '../lib/areas-ui.js';
import './eigene.css';

const PEN = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM13.5 7.5l3 3"/></svg>';
const X = (attr, label) => `<button class="xb-x" ${attr} aria-label="${esc(label)}">✕</button>`;
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };

const VIEW = {
  text: b => `<textarea class="xb-t" data-f="text" aria-label="${esc(b.title || TYPES.text)}" placeholder="Schreib einfach los">${esc(b.text || '')}</textarea>`,
  list: b => {
    const row = i => `<div class="xb-i${i.done ? ' done' : ''}" data-i="${esc(i.id)}"><button class="tick ${i.done ? 'on' : ''}" data-tick aria-label="${esc(i.t)} ${i.done ? 'wieder öffnen' : 'abhaken'}">✓</button><textarea rows="1" data-f="t" data-line aria-label="Eintrag">${esc(i.t)}</textarea>${X('data-rm', i.t + ' löschen')}</div>`;
    const I = b.items || [], done = I.filter(i => i.done);
    return `${I.filter(i => !i.done).map(row).join('')}<form class="xb-n" data-add><input name="t" maxlength="500" placeholder="Neuer Eintrag" aria-label="Neuer Eintrag" autocomplete="off"><button class="btn" aria-label="Hinzufügen">+</button></form>
      ${done.map(row).join('')}${done.length ? `<div class="xb-l"><button class="link" data-uncheck>Alle Haken entfernen</button><button class="link" data-clear>Abgehakte löschen</button></div>` : ''}`;
  },
  table: b => `<div class="xb-w"><table><thead><tr>${b.cols.map((c, n) => `<th data-c="${esc(c.id)}"><div><input data-f="name" value="${esc(c.name)}" maxlength="60" placeholder="Spalte ${n + 1}" aria-label="Name von Spalte ${n + 1}">${b.cols.length > 1 ? X('data-rmcol', `Spalte ${c.name || n + 1} löschen`) : ''}</div></th>`).join('')}<th></th></tr></thead>
    <tbody>${b.rows.map((r, n) => `<tr data-r="${esc(r.id)}">${b.cols.map((c, k) => `<td data-c="${esc(c.id)}"><textarea rows="1" data-f="cell" data-line aria-label="${esc(c.name || 'Spalte ' + (k + 1))}, Zeile ${n + 1}">${esc(r.c?.[c.id] || '')}</textarea></td>`).join('')}<td class="xb-rx">${X('data-rmrow', `Zeile ${n + 1} löschen`)}</td></tr>`).join('')}</tbody></table></div>
    <div class="xb-l"><button class="link" data-row>+ Zeile</button>${b.cols.length < 12 ? '<button class="link" data-col>+ Spalte</button>' : ''}</div>`,
  links: b => `${(b.items || []).map(i => { const u = cleanUrl(i.url); return `<div class="xb-i" data-i="${esc(i.id)}"><a href="${esc(u || '#')}" target="_blank" rel="noopener noreferrer"><b>${esc(i.t || hostOf(i.url))}</b>${i.t ? `<small>${esc(hostOf(i.url))}</small>` : ''}</a>${X('data-rm', (i.t || hostOf(i.url)) + ' löschen')}</div>`; }).join('')}
    <form class="xb-n xb-ln" data-addlink><input name="u" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="Link einfügen" aria-label="Link" autocomplete="off"><input name="t" maxlength="120" placeholder="Name (freiwillig)" aria-label="Name des Links" autocomplete="off"><button class="btn" aria-label="Hinzufügen">+</button></form>`,
};
const norm = b => (b.type === 'table' ? { ...b, cols: Array.isArray(b.cols) ? b.cols : [], rows: Array.isArray(b.rows) ? b.rows : [] } : b);
const cardOf = b => `<div class="card xb xb-${b.type}" data-b="${esc(b.id)}">${b.title ? `<div class="card-h"><h2>${esc(b.title)}</h2></div>` : ''}${VIEW[b.type](norm(b))}</div>`;

export default {
  id: 'eigene', title: 'Eigener Bereich',
  mount(root, { area: id, acts, setTitle }) {
    let shown = new Map(), timer = 0, mute = false;
    const wait = new Map(); // Felder, in denen seit dem letzten Speichern getippt wurde
    /** Nur den einen Baustein ändern, immer am neuesten Stand */
    function change(bid, fn, quiet = false) {
      const a = area(id); if (!a) return;
      const { id: _i, ...data } = a, blocks = a.blocks.map(b => { if (b.id !== bid) return b; const c = structuredClone(norm(b)); fn(c); return c; });
      mute = quiet; put('docs', DOC(id), { ...data, blocks }); mute = false;
      if (quiet) { const b = blocks.find(x => x.id === bid); if (b) shown.set(bid, cardOf(b)); } // steht so schon da
    }
    function flush() {
      clearTimeout(timer); timer = 0; const W = [...wait]; wait.clear();
      for (const [el, w] of W) change(w.b, b => {
        if (w.f === 'text') b.text = el.value;
        else if (w.f === 't') { const i = b.items.find(x => x.id === w.i); if (i) i.t = el.value; }
        else if (w.f === 'name') { const c = b.cols.find(x => x.id === w.c); if (c) c.name = el.value; }
        else if (w.f === 'cell') { const r = b.rows.find(x => x.id === w.r); if (r) r.c = { ...r.c, [w.c]: el.value }; }
      }, true);
    }
    function paint() {
      flush(); const a = area(id);
      if (!a) { shown.clear(); root.innerHTML = `<div class="card">${empty('Diesen Bereich gibt es nicht mehr', 'Er wurde gelöscht.')}</div>`; acts.replaceChildren(); return; }
      setTitle(a.name); document.title = a.name + ' · Dashboard';
      const want = new Map(a.blocks.map(b => [b.id, cardOf(b)]));
      if (!root.querySelector('.xb') || [...want.keys()].join() !== [...shown.keys()].join()) {
        root.innerHTML = `<div class="xbs">${[...want.values()].join('')}</div>`; root.querySelectorAll('textarea').forEach(grow);
      } else for (const [k, html] of want) if (shown.get(k) !== html) {
        const el = [...root.querySelectorAll('.xb')].find(x => x.dataset.b === k), left = el.querySelector('.xb-w')?.scrollLeft; el.outerHTML = html;
        const n = [...root.querySelectorAll('.xb')].find(x => x.dataset.b === k); n.querySelectorAll('textarea').forEach(grow); if (left) n.querySelector('.xb-w').scrollLeft = left;
      }
      shown = want;
    }
    acts.innerHTML = `<button class="icon-btn" title="Bereich ändern" aria-label="Bereich ändern">${PEN}</button>`;
    acts.firstElementChild.onclick = () => { flush(); openArea(id); };
    const at = el => ({ b: el.closest('.xb')?.dataset.b, i: el.closest('[data-i]')?.dataset.i, c: el.closest('[data-c]')?.dataset.c, r: el.closest('[data-r]')?.dataset.r });
    const focusIn = (bid, sel) => [...root.querySelectorAll('.xb')].find(x => x.dataset.b === bid)?.querySelector(sel)?.focus();

    root.addEventListener('input', e => {
      const f = e.target.dataset.f; if (!f) return;
      if (e.target.matches('textarea')) grow(e.target);
      wait.set(e.target, { ...at(e.target), f }); clearTimeout(timer); timer = setTimeout(flush, 700);
    });
    root.addEventListener('focusout', () => { if (wait.size) flush(); });
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches('[data-line]')) { e.preventDefault(); e.target.blur(); } });
    root.addEventListener('submit', e => {
      e.preventDefault(); const f = e.target, { b } = at(f); flush();
      if (f.hasAttribute('data-add')) { const t = f.t.value.trim(); if (!t) return; change(b, x => { (x.items ||= []).push({ id: uid(), t, done: false }); }); focusIn(b, '.xb-n input'); return; }
      const url = cleanUrl(f.u.value); if (!url) return toast('Das ist kein gültiger Link');
      change(b, x => { (x.items ||= []).push({ id: uid(), t: f.t.value.trim(), url }); });
    });
    root.addEventListener('click', async e => {
      const k = e.target.closest('button'); if (!k) return; const w = at(k), has = n => k.hasAttribute(n); flush();
      const a = area(id), b = a?.blocks.find(x => x.id === w.b); if (!b) return;
      if (has('data-tick')) change(w.b, x => { const i = x.items.find(y => y.id === w.i); if (i) i.done = !i.done; });
      else if (has('data-rm')) change(w.b, x => { x.items = x.items.filter(y => y.id !== w.i); });
      else if (has('data-uncheck')) change(w.b, x => { x.items.forEach(i => { i.done = false; }); });
      else if (has('data-clear')) { const n = b.items.filter(i => i.done).length; if (await confirmBox('Abgehakte löschen?', n === 1 ? '1 Eintrag wird gelöscht.' : `${n} Einträge werden gelöscht.`)) change(w.b, x => { x.items = x.items.filter(i => !i.done); }); }
      else if (has('data-row')) { change(w.b, x => { x.rows.push({ id: uid(), c: {} }); }); focusIn(w.b, 'tbody tr:last-child textarea'); }
      else if (has('data-col')) { change(w.b, x => { x.cols.push({ id: uid(), name: '' }); }); focusIn(w.b, 'th:nth-last-child(2) input'); }
      else if (has('data-rmrow')) { const r = b.rows.find(x => x.id === w.r); if (!Object.values(r?.c || {}).some(Boolean) || await confirmBox('Zeile löschen?', 'Der Inhalt der Zeile wird gelöscht.')) change(w.b, x => { x.rows = x.rows.filter(y => y.id !== w.r); }); }
      else if (has('data-rmcol')) { const c = b.cols.find(x => x.id === w.c); if (!(c?.name || b.rows.some(r => r.c?.[w.c])) || await confirmBox('Spalte löschen?', 'Alles, was in der Spalte steht, wird gelöscht.')) change(w.b, x => { x.cols = x.cols.filter(y => y.id !== w.c); for (const r of x.rows) if (r.c) delete r.c[w.c]; }); }
    });
    const onHide = () => { if (document.hidden) flush(); }; document.addEventListener('visibilitychange', onHide);
    const onSize = () => root.querySelectorAll('textarea').forEach(grow); window.addEventListener('resize', onSize);
    const off = onChange((t, src) => { if (t === 'docs' && !mute) src === 'remote' ? whenIdle('area', () => root.isConnected && paint()) : paint(); });
    paint();
    return () => { flush(); off(); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('resize', onSize); };
  }
};

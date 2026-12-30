// Leiste am PC und iPad: Gruppen auf- und zuklappen, ordnen und benennen
import { esc, uid, ls } from './util.js';
import { putDoc } from './store.js';
import { sheet } from './ui.js';
import { ICONS, navLabel, navIcon, navGroups, cleanName } from './nav.js';

const SHUT = 'dash:nav:shut';
const shut = () => { const s = ls.get(SHUT, []); return Array.isArray(s) ? s : []; };
const CHEV = '<svg class="ng-c" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
const GRIP = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 9h14M5 15h14"/></svg>';
const link = (id, icon, label) => `<a href="#/${id}" data-m="${id}">${icon}<span>${esc(label)}</span></a>`;

export function navHTML() {
  const S = shut();
  return `<span class="nav-pill" aria-hidden="true"></span>${link('heute', ICONS.home, 'Home')}${navGroups().map(g => { const zu = S.includes(g.id); return `<section class="ng${zu ? ' shut' : ''}" data-g="${esc(g.id)}">
    <button class="ng-h" aria-expanded="${!zu}" title="${esc(g.name)}"><span>${esc(g.name)}</span>${CHEV}</button><div class="ng-b"><div>${g.ids.map(id => link(id, navIcon(id), navLabel(id))).join('')}</div></div></section>`; }).join('')}
    <button class="ng-o" title="Leiste ordnen und Gruppen benennen">Ordnen</button><button class="ng-o ng-n" title="Eigenen Bereich anlegen">+ Bereich</button>`;
}
export function toggleGroup(el) {
  const id = el.dataset.g, zu = el.classList.toggle('shut'), S = shut().filter(x => x !== id);
  el.querySelector('.ng-h').setAttribute('aria-expanded', !zu); ls.set(SHUT, zu ? [...S, id] : S);
}

/** Blatt zum Ordnen: Namen antippen und ändern, Bereiche am Griff verschieben, auch in eine andere Gruppe */
export function openNavEdit() {
  const head = g => `<div class="no-g" data-g="${esc(g.id)}"><input value="${esc(g.name)}" maxlength="24" aria-label="Name der Gruppe"><button class="icon-btn" data-up title="Gruppe nach oben" aria-label="Gruppe nach oben">↑</button><button class="icon-btn" data-del title="Gruppe auflösen" aria-label="Gruppe auflösen, die Bereiche bleiben">✕</button></div>`;
  const row = id => `<div class="no-i" data-id="${id}"><span class="no-ic">${navIcon(id)}</span><span>${esc(navLabel(id))}</span><button class="no-grip" aria-label="${esc(navLabel(id))} verschieben (Pfeiltasten)">${GRIP}</button></div>`;
  let timer = 0;
  const s = sheet('Leiste ordnen', `<p class="small" style="margin:0 0 10px">Tippe auf einen Namen, um ihn zu ändern. Am Griff verschiebst du Bereiche, auch in eine andere Gruppe.</p>
    <div class="no">${navGroups().map(g => head(g) + g.ids.map(row).join('')).join('')}</div><div class="btn-row"><button class="btn ghost" data-add>+ Gruppe</button><button class="btn" data-x>Fertig</button></div>`, { onClose: () => { if (timer) save(); } });
  const box = s.el.querySelector('.no');
  function save() {
    clearTimeout(timer); timer = 0; const G = [];
    for (const n of box.children) n.dataset.g ? G.push({ id: n.dataset.g, name: cleanName(n.querySelector('input').value), ids: [] }) : G.at(-1).ids.push(n.dataset.id);
    putDoc('nav_groups', G);
  }
  const limits = () => { const H = [...box.querySelectorAll('.no-g')]; H.forEach((h, i) => { h.querySelector('[data-up]').disabled = !i; h.querySelector('[data-del]').disabled = H.length < 2; }); };
  const members = h => { const out = []; for (let n = h.nextElementSibling; n && !n.dataset.g; n = n.nextElementSibling) out.push(n); return out; };
  limits();
  box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(save, 500); });
  s.el.addEventListener('click', e => {
    const b = e.target.closest('button'), h = b?.closest('.no-g'); if (!b) return;
    if (b.hasAttribute('data-add')) { box.insertAdjacentHTML('beforeend', head({ id: 'g_' + uid(), name: 'Neue Gruppe' })); const i = box.lastElementChild.querySelector('input'); i.focus(); i.select(); }
    else if (h && b.hasAttribute('data-up')) { const all = [...box.querySelectorAll('.no-g')], prev = all[all.indexOf(h) - 1]; if (!prev) return; prev.before(h, ...members(h)); }
    else if (h && b.hasAttribute('data-del')) {
      const all = [...box.querySelectorAll('.no-g')], i = all.indexOf(h); if (all.length < 2) return;
      if (!i) all[1].after(...members(h)); // die oberste Gruppe: ihre Bereiche kommen in die nächste
      h.remove();
    } else return;
    limits(); save();
  });
  /* Ziehen am Griff */
  let drag = null; const first = n => !n.previousElementSibling; // über den obersten Gruppennamen hinaus geht nichts
  box.addEventListener('pointerdown', e => {
    if (!e.target.closest('.no-grip') || e.button > 0) return;
    e.preventDefault(); const r = e.target.closest('.no-i'); drag = { r, y: e.clientY, pid: e.pointerId, moved: false }; r.setPointerCapture(e.pointerId); r.classList.add('drag');
  });
  box.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    const { r } = drag; let d = e.clientY - drag.y, n;
    while ((n = r.nextElementSibling) && d > n.offsetHeight / 2) { const h = n.offsetHeight; n.after(r); drag.y += h; d -= h; drag.moved = true; }
    while ((n = r.previousElementSibling) && !first(n) && d < -n.offsetHeight / 2) { const h = n.offsetHeight; n.before(r); drag.y -= h; d += h; drag.moved = true; }
    r.style.transform = `translateY(${d}px)`;
  });
  const end = () => { if (!drag) return; const { r, moved } = drag; drag = null; r.classList.remove('drag'); r.style.transform = ''; if (moved) save(); };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('input')) return e.target.blur();
    const r = e.target.closest('.no-grip')?.closest('.no-i'), up = e.key === 'ArrowUp'; if (!r || (!up && e.key !== 'ArrowDown')) return;
    e.preventDefault(); const n = up ? r.previousElementSibling : r.nextElementSibling; if (!n || (up && first(n))) return;
    up ? n.before(r) : n.after(r); r.querySelector('.no-grip').focus(); save();
  });
}

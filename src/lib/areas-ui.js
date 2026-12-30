// Fenster zum Anlegen und Ändern eines eigenen Bereichs
import { esc } from './util.js';
import { put, putDoc, remove } from './store.js';
import { sheet, toast, confirmBox } from './ui.js';
import { AREA_ICONS, TYPES, DOC, area, newAreaId, newBlock, isFilled } from './areas.js';
import { navGroups } from './nav.js';

export function openArea(id = null) {
  const old = id && area(id); if (id && !old) return;
  let icon = AREA_ICONS[old?.icon] ? old.icon : 'stern', blocks = (old?.blocks || []).map(b => ({ ...b }));
  const G = navGroups(), mine = G.find(g => g.ids.includes(id))?.id || G[0].id;
  const s = sheet(old ? 'Bereich ändern' : 'Eigener Bereich', `<form id="xa">
    <label class="f" style="margin-top:0"><span>Name</span><input name="name" required maxlength="30" value="${esc(old?.name || '')}" placeholder="z. B. Geschenkideen" ${old ? '' : 'autofocus'}></label>
    <div class="f"><label><span>Symbol</span></label><div class="xa-ic" role="group" aria-label="Symbol">${Object.entries(AREA_ICONS).map(([k, [n, svg]]) => `<button type="button" data-ic="${k}" aria-label="${n}" title="${n}" aria-pressed="${k === icon}">${svg}</button>`).join('')}</div></div>
    ${G.length > 1 ? `<label class="f"><span>Gruppe am PC und iPad</span><select name="group">${G.map(g => `<option value="${esc(g.id)}" ${g.id === mine ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>` : ''}
    <div class="f"><label><span>Was kommt hinein? Du kannst mehreres mischen.</span></label><div class="xa-add">${Object.entries(TYPES).map(([k, n]) => `<button type="button" class="btn ghost small" data-type="${k}">+ ${n}</button>`).join('')}</div></div>
    <div class="xa-b"></div>
    <div class="btn-row">${old ? '<button type="button" class="btn ghost" data-kill>Bereich löschen</button>' : ''}<button class="btn">${old ? 'Speichern' : 'Anlegen'}</button></div></form>`);
  const f = s.el.querySelector('#xa'), box = s.el.querySelector('.xa-b');
  const paint = () => { box.innerHTML = blocks.map((b, i) => `<div class="xa-r"><input data-t="${i}" value="${esc(b.title || '')}" maxlength="60" placeholder="${TYPES[b.type]}" aria-label="Überschrift für ${TYPES[b.type]}"><button type="button" class="icon-btn" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Nach oben">↑</button><button type="button" class="icon-btn" data-del="${i}" aria-label="${TYPES[b.type]} entfernen">✕</button></div>`).join(''); };
  paint();
  box.addEventListener('input', e => { blocks[+e.target.dataset.t].title = e.target.value; });
  f.addEventListener('click', async e => {
    const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
    if (d.ic) { icon = d.ic; f.querySelectorAll('[data-ic]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
    else if (d.type) { blocks.push(newBlock(d.type)); paint(); }
    else if (d.up) { const i = +d.up; [blocks[i - 1], blocks[i]] = [blocks[i], blocks[i - 1]]; paint(); }
    else if (d.del) { blocks.splice(+d.del, 1); paint(); }
    else if (b.hasAttribute('data-kill')) {
      if (!(await confirmBox('Bereich löschen?', `„${old.name}“ wird mit allem, was darin steht, auf allen Geräten gelöscht.`))) return;
      s.close(); location.hash = '#/heute'; remove('docs', DOC(id)); toast('Gelöscht');
    }
  });
  f.onsubmit = async e => {
    e.preventDefault(); const name = f.name.value.trim();
    if (!name) return toast('Gib dem Bereich einen Namen');
    if (!blocks.length) return toast('Wähl aus, was hineinkommt');
    const now = id && area(id), gone = (now?.blocks || []).filter(b => !blocks.some(x => x.id === b.id) && isFilled(b));
    if (gone.length && !(await confirmBox('Inhalt löschen?', `${gone.map(b => `„${b.title || TYPES[b.type]}“`).join(' und ')} ${gone.length > 1 ? 'werden' : 'wird'} mit Inhalt gelöscht.`))) return;
    const aid = id || newAreaId(), { id: _i, ...rest } = now || { created: new Date().toISOString() };
    put('docs', DOC(aid), { ...rest, name, icon, blocks: blocks.map(b => ({ ...(now?.blocks.find(x => x.id === b.id) || b), title: (b.title || '').trim() })) });
    const to = f.group?.value, cur = navGroups();
    if (to && !cur.find(g => g.id === to)?.ids.includes(aid)) putDoc('nav_groups', cur.map(g => ({ ...g, ids: g.id === to ? [...g.ids, aid] : g.ids.filter(x => x !== aid) })));
    s.close(); if (id) toast('Gespeichert'); else location.hash = '#/' + aid;
  };
}

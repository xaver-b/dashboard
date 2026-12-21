// Zukunft: Vision Board (Foto pro Jahr, z. B. aus Canva), Bucketlist und Wünsche.
// Alles liegt als einzelne Einträge in der Tabelle "docs" (Schlüssel zk_board_<Jahr>, zk_b_<id>, zk_w_<id>) und wird wie der Rest synchronisiert.
import { esc, uid, ls } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { list, put, remove, get, onChange } from '../lib/store.js';
import './zukunft.css';

const BOARD = y => 'zk_board_' + y;
const TABS = [['board', 'Vision Board'], ['bucket', 'Bucketlist'], ['wishes', 'Wünsche']];
const MAX_CHARS = 650000; // ca. 480 KB pro Foto, damit Handy-Speicher und Sync leicht bleiben

const startYear = () => { const d = new Date(); return d.getMonth() >= 10 ? d.getFullYear() + 1 : d.getFullYear(); };
const safeUrl = u => { try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const euro = n => Number(n).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const items = prefix => list('docs').filter(d => d.id.startsWith(prefix));

function loadImg(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), i = new Image();
    i.onload = () => { URL.revokeObjectURL(u); res(i); };
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Das Foto konnte nicht gelesen werden.')); };
    i.src = u;
  });
}
/** Foto verkleinern und als JPEG-Text (Data-URL) zurückgeben. */
async function shrink(file) {
  const im = await loadImg(file);
  let max = 1800, q = 0.84, out = '';
  for (let k = 0; k < 7; k++) {
    const sc = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * sc)); c.height = Math.max(1, Math.round(im.naturalHeight * sc));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    out = c.toDataURL('image/jpeg', q);
    if (out.length <= MAX_CHARS) break;
    max *= 0.82; q = Math.max(0.6, q - 0.05);
  }
  return out;
}

function editBucket(id) {
  const t = id ? get('docs', id) : { title: '', note: '', year: '', done: false };
  if (!t) return;
  const s = sheet(id ? 'Bucketlist-Punkt' : 'Neuer Punkt', `<form id="zf">
    <label class="f"><span>Was möchtest du erleben?</span><input name="title" required maxlength="200" value="${esc(t.title)}" autofocus></label>
    <label class="f"><span>Bis wann? (Jahr, optional)</span><input name="year" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="z. B. 2027" value="${esc(t.year || '')}"></label>
    <label class="f"><span>Notizen</span><textarea name="note" style="min-height:70px">${esc(t.note || '')}</textarea></label>
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-del>Löschen</button>' : ''}<button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#zf');
  f.onsubmit = e => {
    e.preventDefault();
    put('docs', id || 'zk_b_' + uid(), { ...t, title: f.title.value.trim(), year: f.year.value.trim(), note: f.note.value.trim(), created: t.created || new Date().toISOString() });
    s.close(); toast('Gespeichert');
  };
  const del = s.el.querySelector('[data-del]');
  if (del) del.onclick = async () => { if (await confirmBox('Punkt löschen?', `„${t.title}“ wird gelöscht.`)) { remove('docs', id); s.close(); toast('Gelöscht'); } };
}

function editWish(id) {
  const t = id ? get('docs', id) : { title: '', price: '', link: '', note: '', done: false };
  if (!t) return;
  const s = sheet(id ? 'Wunsch' : 'Neuer Wunsch', `<form id="zf">
    <label class="f"><span>Was wünschst du dir?</span><input name="title" required maxlength="200" value="${esc(t.title)}" autofocus></label>
    <div class="row"><label class="f"><span>Preis in € (optional)</span><input name="price" inputmode="decimal" maxlength="9" value="${esc(t.price ?? '')}"></label>
    <label class="f"><span>Link (optional)</span><input name="link" type="text" maxlength="500" placeholder="https://…" value="${esc(t.link || '')}"></label></div>
    <label class="f"><span>Notizen</span><textarea name="note" style="min-height:70px">${esc(t.note || '')}</textarea></label>
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-del>Löschen</button>' : ''}<button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#zf');
  f.onsubmit = e => {
    e.preventDefault();
    const price = parseFloat(String(f.price.value).replace(',', '.'));
    put('docs', id || 'zk_w_' + uid(), { ...t, title: f.title.value.trim(), price: Number.isFinite(price) && price > 0 ? price : '', link: f.link.value.trim() ? safeUrl(f.link.value.trim()) : '', note: f.note.value.trim(), created: t.created || new Date().toISOString() });
    s.close(); toast('Gespeichert');
  };
  const del = s.el.querySelector('[data-del]');
  if (del) del.onclick = async () => { if (await confirmBox('Wunsch löschen?', `„${t.title}“ wird gelöscht.`)) { remove('docs', id); s.close(); toast('Gelöscht'); } };
}

function editMotto(year) {
  const b = get('docs', BOARD(year)) || {};
  const s = sheet(`Motto ${year}`, `<form id="zf"><label class="f"><span>Dein Motto oder Wort für ${year}</span><input name="m" maxlength="80" value="${esc(b.motto || '')}" placeholder="z. B. Mut" autofocus></label>
    <div class="btn-row"><button class="btn">Speichern</button></div></form>`);
  s.el.querySelector('#zf').onsubmit = e => { e.preventDefault(); put('docs', BOARD(year), { ...b, motto: e.target.m.value.trim() }); s.close(); };
}

export default {
  id: 'zukunft', title: 'Zukunft', short: 'Zukunft', icon: '✨',
  mount(root) {
    let tab = ls.get('zk:tab', 'board'); if (!TABS.some(([k]) => k === tab)) tab = 'board';
    let year = startYear();

    const tickRow = (d, sub) => `<div class="item ${d.done ? 'done' : ''}">
      <button class="tick ${d.done ? 'on' : ''}" data-tick="${esc(d.id)}" aria-label="${d.done ? 'Als offen markieren' : 'Erledigt'}">✓</button>
      <button class="main" data-edit="${esc(d.id)}" style="border:0;background:none;text-align:left;padding:0"><span class="t">${esc(d.title)}</span><span class="s">${sub}</span></button></div>`;

    function paintBoard() {
      const b = get('docs', BOARD(year)) || {};
      const years = items('zk_board_').filter(x => x.img).map(x => +x.id.slice(9));
      return `<div class="zk-year"><button class="icon-btn" data-y="-1" aria-label="Vorheriges Jahr">‹</button><b>${year}</b><button class="icon-btn" data-y="1" aria-label="Nächstes Jahr">›</button></div>
        ${b.img ? `<div class="card zk-board"><button class="zk-img" data-view aria-label="Vision Board groß anzeigen"><img src="${b.img}" alt="Vision Board ${year}"></button>
          <div class="zk-motto"><button class="btn ghost small" data-motto>${b.motto ? `Motto: ${esc(b.motto)}` : 'Motto festlegen'}</button>
          <label class="btn ghost small zk-up">Anderes Foto<input type="file" accept="image/*" hidden data-file></label>
          <button class="btn ghost small" data-rm>Entfernen</button></div></div>`
        : `<div class="card zk-drop"><div class="zk-plus">✨</div><b>Vision Board ${year}</b><p class="muted">Lade dein Board als Foto hoch, zum Beispiel aus Canva als Bild gespeichert.</p>
          <label class="btn zk-up">Foto auswählen<input type="file" accept="image/*" hidden data-file></label></div>`}
        ${years.filter(y => y !== year).length ? `<p class="small muted" style="text-align:center">Es gibt auch Boards für: ${years.filter(y => y !== year).sort().map(y => `<button class="linkish" data-y="${y - year}">${y}</button>`).join(', ')}</p>` : ''}`;
    }

    function paintBucket() {
      const all = items('zk_b_').sort((a, b) => (a.created || '') < (b.created || '') ? -1 : 1);
      const open = all.filter(d => !d.done), done = all.filter(d => d.done).sort((a, b) => (b.doneAt || '') < (a.doneAt || '') ? -1 : 1);
      const pct = all.length ? Math.round(done.length / all.length * 100) : 0;
      const sub = d => [d.year ? `<span class="chip">bis ${esc(d.year)}</span>` : '', d.note ? '<span>🗒️</span>' : ''].join('');
      return `<form id="quick" class="row" style="margin-bottom:12px"><input name="q" placeholder="Neuer Bucketlist-Punkt… (Enter)" maxlength="200" autocomplete="off"><button class="btn" style="flex:none">+</button></form>
        ${all.length ? `<div class="zk-prog"><span><b>${done.length}</b> von ${all.length} erlebt</span><div class="zk-bar"><i style="width:${pct}%"></i></div></div>` : ''}
        <div class="card"><div class="list">${open.map(d => tickRow(d, sub(d))).join('') || empty(all.length ? 'Alles erlebt 🎉' : 'Noch nichts auf der Liste', 'Was willst du unbedingt mal machen?')}</div></div>
        ${done.length ? `<div class="section-title">Erlebt · ${done.length}</div><div class="card"><div class="list">${done.map(d => tickRow(d, sub(d))).join('')}</div></div>` : ''}`;
    }

    function paintWishes() {
      const all = items('zk_w_').sort((a, b) => (a.created || '') < (b.created || '') ? -1 : 1);
      const open = all.filter(d => !d.done), done = all.filter(d => d.done);
      const sum = open.reduce((s, d) => s + (+d.price || 0), 0);
      const sub = d => [d.price ? `<span class="chip">${euro(d.price)}</span>` : '', d.link ? `<span class="chip">🔗 ${esc(host(d.link))}</span>` : '', d.note ? '<span>🗒️</span>' : ''].join('');
      return `<form id="quick" class="row" style="margin-bottom:12px"><input name="q" placeholder="Neuer Wunsch… (Enter)" maxlength="200" autocomplete="off"><button class="btn" style="flex:none">+</button></form>
        ${open.length ? `<div class="zk-prog"><span><b>${open.length}</b> offene Wünsche${sum ? ` · zusammen ${euro(sum)}` : ''}</span></div>` : ''}
        <div class="card"><div class="list">${open.map(d => tickRow(d, sub(d))).join('') || empty('Keine offenen Wünsche', 'Trag ein, was du dir wünschst.')}</div></div>
        ${done.length ? `<div class="section-title">Erfüllt · ${done.length}</div><div class="card"><div class="list">${done.map(d => tickRow(d, sub(d))).join('')}</div></div>` : ''}`;
    }

    function paint() {
      const body = tab === 'board' ? paintBoard() : tab === 'bucket' ? paintBucket() : paintWishes();
      root.innerHTML = `<div class="zk"><div class="seg zk-seg">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}</div>
        ${tab !== 'board' ? `<button class="fab" data-new aria-label="${tab === 'bucket' ? 'Neuer Punkt' : 'Neuer Wunsch'}">+</button>` : ''}`;
      const q = root.querySelector('#quick');
      if (q) q.onsubmit = e => {
        e.preventDefault(); const v = e.target.q.value.trim(); if (!v) return;
        const base = { title: v, note: '', done: false, created: new Date().toISOString() };
        if (tab === 'bucket') put('docs', 'zk_b_' + uid(), { ...base, year: '' });
        else put('docs', 'zk_w_' + uid(), { ...base, price: '', link: '' });
        setTimeout(() => root.querySelector('#quick input')?.focus(), 0);
      };
      const fi = root.querySelector('[data-file]');
      if (fi) fi.onchange = async () => {
        const file = fi.files && fi.files[0]; if (!file) return;
        try {
          toast('Foto wird verkleinert…');
          const img = await shrink(file);
          put('docs', BOARD(year), { ...(get('docs', BOARD(year)) || {}), img });
          toast('Vision Board gespeichert');
        } catch (err) { toast(err.message || 'Das Foto konnte nicht geladen werden.'); }
      };
    }

    root.addEventListener('click', async e => {
      const b = e.target.closest('button, label.btn'); if (!b || !root.contains(b)) return;
      const d = b.dataset;
      if (d.tab) { tab = d.tab; ls.set('zk:tab', tab); paint(); }
      else if (d.y) { year += +d.y; paint(); }
      else if (d.tick) {
        const t = get('docs', d.tick); if (!t) return;
        t.done = !t.done; t.doneAt = t.done ? new Date().toISOString() : null; put('docs', d.tick, t);
        if (t.done) toast(tab === 'bucket' ? 'Erlebt ✓' : 'Erfüllt ✓');
      }
      else if (d.edit) (d.edit.startsWith('zk_b_') ? editBucket : editWish)(d.edit);
      else if (b.hasAttribute('data-new')) (tab === 'bucket' ? editBucket : editWish)(null);
      else if (b.hasAttribute('data-motto')) editMotto(year);
      else if (b.hasAttribute('data-view')) {
        const bd = get('docs', BOARD(year)); if (!bd || !bd.img) return;
        sheet(`Vision Board ${year}`, `<img class="zk-full" src="${bd.img}" alt="Vision Board ${year}">`, { wide: true });
      }
      else if (b.hasAttribute('data-rm')) { if (await confirmBox('Foto entfernen?', `Das Vision Board ${year} wird gelöscht.`, 'Entfernen')) { remove('docs', BOARD(year)); toast('Entfernt'); } }
    });

    const off = onChange((t, src) => { if (t === 'docs' && src !== 'status') paint(); });
    paint();
    return () => off();
  }
};

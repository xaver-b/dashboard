// Zukunft: Vision Board (Foto pro Jahr, z. B. aus Canva), Traumlebenslauf (ein Textfeld, zk_cv), Bucketlist (Erlebnisse + Länder) und Entwicklung (entwicklung.js).
// Alles liegt als einzelne Einträge in der Tabelle "docs" (Schlüssel zk_board_<Jahr>, zk_b_<id>) und wird wie der Rest synchronisiert.
// Alte Wunsch-Einträge (zk_w_*) werden nicht mehr angezeigt, bleiben aber in der Datenbank erhalten.
import { esc, uid, ls, safeImg } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { list, put, remove, get, onChange } from '../lib/store.js';
import { mountEntwicklung } from './entwicklung.js';
import './zukunft.css';

const BOARD = y => 'zk_board_' + y;
const TABS = [['board', 'Vision Board'], ['cv', 'Lebenslauf'], ['bucket', 'Bucketlist'], ['face', 'Entwicklung']];
// Unterkategorien der Bucketlist: Einträge ohne cat gehören zu „Erlebnisse“
const SUBS = {
  erlebnisse: { name: 'Erlebnisse', one: 'Punkt', ph: 'Neuer Bucketlist-Punkt… (Enter)', ask: 'Was möchtest du erleben?', done: 'erlebt', doneT: 'Erlebt', emptyT: 'Noch nichts auf der Liste', emptyS: 'Was willst du unbedingt mal machen?', allT: 'Alles erlebt 🎉' },
  laender: { name: 'Länder', one: 'Land', ph: 'Neues Land… (Enter)', ask: 'Welches Land?', done: 'bereist', doneT: 'Bereist', emptyT: 'Noch keine Länder', emptyS: 'Wohin willst du unbedingt mal reisen?', allT: 'Alle Länder bereist 🎉' }
};
const MAX_CHARS = 650000; // ca. 480 KB pro Foto, damit Handy-Speicher und Sync leicht bleiben

const startYear = () => { const d = new Date(); return d.getMonth() >= 10 ? d.getFullYear() + 1 : d.getFullYear(); };
const subOf = d => (d.cat === 'laender' ? 'laender' : 'erlebnisse');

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

function editBucket(id, cat = 'erlebnisse') {
  const t = id ? get('docs', id) : { title: '', note: '', year: '', done: false, cat };
  if (!t) return;
  const S = SUBS[subOf(t)];
  const s = sheet(id ? S.one : `Neues ${S.one === 'Land' ? 'Land' : 'Bucketlist-Ziel'}`, `<form id="zf">
    <label class="f"><span>${esc(S.ask)}</span><input name="title" required maxlength="200" value="${esc(t.title)}" autofocus></label>
    <label class="f"><span>Bis wann? (Jahr, optional)</span><input name="year" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="z. B. 2027" value="${esc(t.year || '')}"></label>
    <label class="f"><span>Notizen</span><textarea name="note" style="min-height:70px">${esc(t.note || '')}</textarea></label>
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-del>Löschen</button>' : ''}<button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#zf');
  f.onsubmit = e => {
    e.preventDefault();
    if (!f.title.value.trim()) return toast('Trag einen Titel ein');
    put('docs', id || 'zk_b_' + uid(), { ...t, cat: subOf(t), title: f.title.value.trim(), year: f.year.value.trim(), note: f.note.value.trim(), created: t.created || new Date().toISOString() });
    s.close(); toast('Gespeichert');
  };
  const del = s.el.querySelector('[data-del]');
  if (del) del.onclick = async () => { if (await confirmBox(`${S.one} löschen?`, `„${t.title}“ wird gelöscht.`)) { remove('docs', id); s.close(); toast('Gelöscht'); } };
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
    let sub = ls.get('zk:sub', 'erlebnisse'); if (!SUBS[sub]) sub = 'erlebnisse';
    let year = startYear(), offFace = null, cvTimer = 0;

    const tickRow = (d, subline) => `<div class="item ${d.done ? 'done' : ''}">
      <button class="tick ${d.done ? 'on' : ''}" data-tick="${esc(d.id)}" aria-label="${d.done ? 'Als offen markieren' : 'Erledigt'}">✓</button>
      <button class="main" data-edit="${esc(d.id)}" style="border:0;background:none;text-align:left;padding:0"><span class="t">${esc(d.title)}</span><span class="s">${subline}</span></button></div>`;

    function paintBoard() {
      const b = get('docs', BOARD(year)) || {};
      const years = items('zk_board_').filter(x => x.img).map(x => +x.id.slice(9));
      return `<div class="zk-year"><button class="icon-btn" data-y="-1" aria-label="Vorheriges Jahr">‹</button><b>${year}</b><button class="icon-btn" data-y="1" aria-label="Nächstes Jahr">›</button></div>
        ${b.img ? `<div class="card zk-board"><button class="zk-img" data-view aria-label="Vision Board groß anzeigen"><img src="${safeImg(b.img)}" alt="Vision Board ${year}"></button>
          <div class="zk-motto"><button class="btn ghost small" data-motto>${b.motto ? `Motto: ${esc(b.motto)}` : 'Motto festlegen'}</button>
          <label class="btn ghost small zk-up">Anderes Foto<input type="file" accept="image/*" hidden data-file></label>
          <button class="btn ghost small" data-rm>Entfernen</button></div></div>`
        : `<div class="card zk-drop"><div class="zk-plus">✨</div><b>Vision Board ${year}</b><p class="muted">Lade dein Board als Foto hoch, zum Beispiel aus Canva als Bild gespeichert.</p>
          <label class="btn zk-up">Foto auswählen<input type="file" accept="image/*" hidden data-file></label></div>`}
        ${years.filter(y => y !== year).length ? `<p class="small muted" style="text-align:center">Es gibt auch Boards für: ${years.filter(y => y !== year).sort().map(y => `<button class="linkish" data-y="${y - year}">${y}</button>`).join(', ')}</p>` : ''}`;
    }

    function paintBucket() {
      const S = SUBS[sub];
      const all = items('zk_b_').filter(d => subOf(d) === sub).sort((a, b) => (a.created || '') < (b.created || '') ? -1 : 1);
      const open = all.filter(d => !d.done), done = all.filter(d => d.done).sort((a, b) => (b.doneAt || '') < (a.doneAt || '') ? -1 : 1);
      const pct = all.length ? Math.round(done.length / all.length * 100) : 0;
      const line = d => [d.year ? `<span class="chip">bis ${esc(d.year)}</span>` : '', d.note ? '<span>🗒️</span>' : ''].join('');
      return `<div class="seg zk-sub">${Object.entries(SUBS).map(([k, v]) => `<button data-sub="${k}" class="${sub === k ? 'on' : ''}">${v.name}</button>`).join('')}</div>
        <form id="quick" class="row" style="margin-bottom:12px"><input name="q" placeholder="${esc(S.ph)}" maxlength="200" autocomplete="off"><button class="btn" style="flex:none">+</button></form>
        ${all.length ? `<div class="zk-prog"><span><b>${done.length}</b> von ${all.length} ${S.done}</span><div class="zk-bar"><i style="width:${pct}%"></i></div></div>` : ''}
        <div class="card"><div class="list">${open.map(d => tickRow(d, line(d))).join('') || empty(all.length ? S.allT : S.emptyT, S.emptyS)}</div></div>
        ${done.length ? `<div class="section-title">${S.doneT} · ${done.length}</div><div class="card"><div class="list">${done.map(d => tickRow(d, line(d))).join('')}</div></div>` : ''}`;
    }

    /* ---------- Traumlebenslauf: speichert beim Tippen von selbst ---------- */
    const cvText = () => get('docs', 'zk_cv')?.text || '';
    const cvState = t => { const s = root.querySelector('#cv-s'); if (s) s.textContent = t; };
    function saveCv() {
      if (!cvTimer) return;
      clearTimeout(cvTimer); cvTimer = 0;
      const a = root.querySelector('#cv-t'); if (!a) return;
      if (a.value !== cvText()) put('docs', 'zk_cv', { ...(get('docs', 'zk_cv') || {}), text: a.value });
      cvState('gespeichert');
    }
    const paintCv = () => `<div class="card"><div class="card-h"><h2>Mein Traumlebenslauf</h2><span class="small" id="cv-s" role="status"></span></div>
      <textarea id="cv-t" class="zk-cv" aria-label="Mein Traumlebenslauf" placeholder="Wie sähe dein Leben aus, wenn alles klappt?">${esc(cvText())}</textarea></div>`;
    function wireCv() {
      const a = root.querySelector('#cv-t'), grow = () => { if (a.scrollHeight > a.clientHeight) a.style.height = a.scrollHeight + 'px'; };
      grow();
      a.oninput = () => { grow(); cvState(''); clearTimeout(cvTimer); cvTimer = setTimeout(saveCv, 700); };
      a.onblur = saveCv;
    }
    const onHide = () => { if (document.hidden) saveCv(); };
    document.addEventListener('visibilitychange', onHide);

    function paint() {
      const a = root.querySelector('#cv-t');
      if (tab === 'cv' && a && (cvTimer || document.activeElement === a || a.value === cvText())) return; // nicht mitten beim Schreiben neu aufbauen
      if (tab === 'face' && offFace) return; // zeichnet sich selbst neu
      offFace?.(); offFace = null;
      const body = tab === 'board' ? paintBoard() : tab === 'cv' ? paintCv() : tab === 'face' ? '<div class="ew"></div>' : paintBucket();
      root.innerHTML = `<div class="zk"><div class="seg zk-seg">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}</div>
        ${tab === 'bucket' ? `<button class="fab" data-new aria-label="Neues ${esc(SUBS[sub].one)}">+</button>` : ''}`;
      if (tab === 'cv') return wireCv();
      if (tab === 'face') { offFace = mountEntwicklung(root.querySelector('.ew')); return; }
      const q = root.querySelector('#quick');
      if (q) q.onsubmit = e => {
        e.preventDefault(); const v = e.target.q.value.trim(); if (!v) return;
        put('docs', 'zk_b_' + uid(), { title: v, note: '', year: '', cat: sub, done: false, created: new Date().toISOString() });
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
      if (d.tab) { saveCv(); tab = d.tab; ls.set('zk:tab', tab); paint(); }
      else if (d.sub) { sub = d.sub; ls.set('zk:sub', sub); paint(); }
      else if (d.y) { year += +d.y; paint(); }
      else if (d.tick) {
        const t = get('docs', d.tick); if (!t) return;
        t.done = !t.done; t.doneAt = t.done ? new Date().toISOString() : null; put('docs', d.tick, t);
        if (t.done) toast(subOf(t) === 'laender' ? 'Bereist ✓' : 'Erlebt ✓');
      }
      else if (d.edit) editBucket(d.edit);
      else if (b.hasAttribute('data-new')) editBucket(null, sub);
      else if (b.hasAttribute('data-motto')) editMotto(year);
      else if (b.hasAttribute('data-view')) {
        const bd = get('docs', BOARD(year)); if (!bd || !bd.img) return;
        sheet(`Vision Board ${year}`, `<img class="zk-full" src="${safeImg(bd.img)}" alt="Vision Board ${year}">`, { wide: true });
      }
      else if (b.hasAttribute('data-rm')) { if (await confirmBox('Foto entfernen?', `Das Vision Board ${year} wird gelöscht.`, 'Entfernen')) { remove('docs', BOARD(year)); toast('Entfernt'); } }
    });

    const off = onChange((t, src) => { if (t === 'docs' && src !== 'status') paint(); });
    paint();
    return () => { saveCv(); document.removeEventListener('visibilitychange', onHide); off(); offFace?.(); };
  }
};

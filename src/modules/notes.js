import { esc, uid, debounce } from '../lib/util.js';
import { toast, confirmBox, empty } from '../lib/ui.js';
import { list, put, remove, get, onChange } from '../lib/store.js';
import { md } from '../lib/markdown.js';
import './notes.css';

const titleOf = n => (n.title || '').trim() || (n.body || '').split('\n').find(l => l.trim())?.replace(/^#+\s*/, '').slice(0, 80) || 'Neue Notiz';
const when = s => { if (!s) return ''; const d = new Date(s); return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); };

export default {
  id: 'notizen', title: 'Notizen', icon: '📝',
  mount(root, { params }) {
    let sel = params.get('id') || null, q = '', mode = 'edit', dirty = false;
    const sorted = () => list('notes').filter(n => !q || (n.title + ' ' + n.body).toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => (b.pinned - a.pinned) || ((b.edited || '') < (a.edited || '') ? -1 : 1));
    function listHTML() {
      const ns = sorted();
      return `<div class="nt-search"><input type="search" id="nt-q" placeholder="Suchen" value="${esc(q)}"></div>
        <div class="list">${ns.map(n => `<button class="item nt-item ${n.id === sel ? 'sel' : ''}" data-open="${esc(n.id)}"><span class="main"><span class="t">${n.pinned ? '📌 ' : ''}${esc(titleOf(n))}</span><span class="s">${esc(when(n.edited))} · ${esc((n.body || '').replace(/[#*_>`\-\[\]]/g, '').slice(0, 70))}</span></span></button>`).join('') || empty(q ? 'Nichts gefunden' : 'Noch keine Notizen', q ? '' : 'Tippe auf +.')}</div>`;
    }
    function editorHTML(n) {
      if (!n) return `<div class="nt-none">${empty('Keine Notiz ausgewählt', 'Wähle links eine Notiz oder leg eine neue an.')}</div>`;
      return `<div class="nt-ed"><div class="nt-bar"><button class="icon-btn nt-back" data-back aria-label="Zurück">‹</button>
          <div class="seg"><button data-mode="edit" class="${mode === 'edit' ? 'on' : ''}">Bearbeiten</button><button data-mode="view" class="${mode === 'view' ? 'on' : ''}">Vorschau</button></div>
          <span style="flex:1"></span><button class="icon-btn" data-pin title="Anheften">${n.pinned ? '📌' : '📍'}</button><button class="icon-btn" data-del title="Löschen">🗑️</button></div>
        <input class="nt-title" id="nt-t" placeholder="Titel" value="${esc(n.title || '')}" maxlength="200">
        ${mode === 'edit' ? `<textarea class="nt-body" id="nt-b" placeholder="Schreib los … Markdown geht: # Überschrift, **fett**, - Liste, [ ] Aufgabe">${esc(n.body || '')}</textarea>`
          : `<div class="md nt-view">${md(n.body) || '<p class="muted">Leer</p>'}</div>`}
        <p class="small">Zuletzt geändert: ${esc(when(n.edited))}</p></div>`;
    }
    function paint() {
      const n = sel ? get('notes', sel) : null;
      if (sel && !n) sel = null;
      root.innerHTML = `<div class="nt ${sel ? 'has-sel' : ''}"><aside class="nt-list card">${listHTML()}</aside><section class="nt-main card">${editorHTML(n)}</section></div><button class="fab nt-fab" data-new aria-label="Neue Notiz">+</button>`;
      root.querySelectorAll('.nt-view input[type=checkbox]').forEach(i => { i.disabled = false; });
      const qi = root.querySelector('#nt-q');
      qi.oninput = () => { q = qi.value; root.querySelector('.nt-list').innerHTML = listHTML(); const i2 = root.querySelector('#nt-q'); i2.oninput = qi.oninput; i2.focus(); i2.setSelectionRange(q.length, q.length); };
      const t = root.querySelector('#nt-t'), b = root.querySelector('#nt-b');
      if (t) t.oninput = () => { dirty = true; saveSoon(); };
      if (b) b.oninput = () => { dirty = true; saveSoon(); };
    }
    const saveNow = () => {
      if (!dirty || !sel) return; dirty = false;
      const n = get('notes', sel); if (!n) return;
      const t = root.querySelector('#nt-t'), b = root.querySelector('#nt-b');
      put('notes', sel, { ...n, title: t ? t.value : n.title, body: b ? b.value : n.body, edited: new Date().toISOString() });
    };
    const saveSoon = debounce(saveNow, 600);
    function open(id) { saveNow(); sel = id; mode = 'edit'; paint(); }
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.open) open(b.dataset.open);
      else if (b.hasAttribute('data-new')) { saveNow(); const id = uid(); put('notes', id, { title: '', body: '', pinned: false, edited: new Date().toISOString() }); sel = id; mode = 'edit'; paint(); root.querySelector('#nt-t')?.focus(); }
      else if (b.hasAttribute('data-back')) { saveNow(); sel = null; paint(); }
      else if (b.dataset.mode) { saveNow(); mode = b.dataset.mode; paint(); }
      else if (b.hasAttribute('data-pin')) { saveNow(); const n = get('notes', sel); put('notes', sel, { ...n, pinned: !n.pinned }); }
      else if (b.hasAttribute('data-del')) {
        const n = get('notes', sel);
        if (await confirmBox('Notiz löschen?', `„${titleOf(n)}“ wird gelöscht.`)) { remove('notes', sel); sel = null; paint(); toast('Gelöscht'); }
      }
    });
    // Aufgaben-Kästchen in der Vorschau anklickbar machen
    root.addEventListener('change', e => {
      if (!e.target.matches('.nt-view input[type=checkbox]')) return;
      const n = get('notes', sel); const idx = [...root.querySelectorAll('.nt-view input[type=checkbox]')].indexOf(e.target);
      let k = -1; const body = n.body.replace(/^(\s*[-*+] \[)( |x|X)(\])/gm, (m, a, c, z) => (++k === idx ? a + (c === ' ' ? 'x' : ' ') + z : m));
      put('notes', sel, { ...n, body, edited: new Date().toISOString() });
    });
    const off = onChange((t, src) => { if (t === 'notes' && (src === 'remote' || !root.querySelector('#nt-b:focus,#nt-t:focus'))) { if (!dirty) paint(); } });
    paint();
    return () => { saveNow(); off(); };
  }
};

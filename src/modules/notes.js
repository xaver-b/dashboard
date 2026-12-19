import { esc, uid, debounce, ls } from '../lib/util.js';
import { toast, confirmBox, empty, sheet } from '../lib/ui.js';
import { list, put, remove, get, onChange, getDoc, putDoc } from '../lib/store.js';
import { legacyNoteHTML } from '../lib/markdown.js';
import { mountEditor } from './notes/editor.js';
import './notes.css';

const titleOf = n => (n.title || '').trim() || (n.body || '').split('\n').find(l => l.trim())?.replace(/^#+\s*/, '').slice(0, 80) || 'Neue Notiz';
const when = s => { if (!s) return ''; const d = new Date(s); return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); };
const FK = 'note_folders';
const getFolders = () => { const f = getDoc(FK, []); return Array.isArray(f) ? f : []; };
const setFolders = f => putDoc(FK, f);
const byOrder = (a, b) => ((a.order ?? 0) - (b.order ?? 0)) || String(a.name).localeCompare(String(b.name), 'de');

/** Eingabe-Blatt für Ordnernamen; liefert den Namen oder null. */
function askName(title, value = '', ok = 'Speichern') {
  return new Promise(res => {
    let done = false;
    const s = sheet(title, `<form><input type="text" id="nt-fn" maxlength="60" placeholder="Name" value="${esc(value)}" autofocus autocomplete="off"><div class="btn-row"><button type="button" class="btn ghost" data-no>Abbrechen</button><button class="btn" type="submit">${esc(ok)}</button></div></form>`, { onClose: () => { if (!done) res(null); } });
    s.el.querySelector('[data-no]').onclick = () => s.close();
    s.el.querySelector('form').onsubmit = e => { e.preventDefault(); const v = s.el.querySelector('#nt-fn').value.trim(); if (!v) return; done = true; res(v); s.close(); };
  });
}

export default {
  id: 'notizen', title: 'Notizen', icon: '📝',
  mount(root, { params }) {
    let sel = params.get('id') || null, q = '', dirty = false, folder = 'all', cview = sel ? 'note' : 'folders', editor = null, mounted = null;
    const collapsed = new Set(ls.get('nt:collapsed', []));
    root.innerHTML = `<div class="nt" data-view="${cview}">
      <aside class="nt-folders card"><div class="nt-fh"><b>Ordner</b><button class="icon-btn" data-newfolder title="Neuer Ordner" aria-label="Neuer Ordner">+</button></div><div class="nt-tree"></div></aside>
      <aside class="nt-list card"><div class="nt-lh"><button class="icon-btn nt-back" data-backf aria-label="Zurück zu Ordnern">‹</button><b class="nt-lt"></b><span style="flex:1"></span><button class="icon-btn" data-new title="Neue Notiz" aria-label="Neue Notiz">+</button></div>
        <div class="nt-search"><input type="search" id="nt-q" placeholder="Alle Notizen durchsuchen" value=""></div><div class="nt-items"></div></aside>
      <section class="nt-main card"></section></div>`;
    const wrap = root.querySelector('.nt'), tree = root.querySelector('.nt-tree'), items = root.querySelector('.nt-items'), main = root.querySelector('.nt-main');
    const setView = v => { cview = v; wrap.dataset.view = v; };

    // ----- Ordner -----
    const kids = (fs, p) => fs.filter(f => (f.parent || null) === p).sort(byOrder);
    const path = id => { const fs = getFolders(), out = []; let f = fs.find(x => x.id === id); while (f) { out.unshift(f.name); f = fs.find(x => x.id === f.parent); } return out.join(' / '); };
    function paintFolders() {
      const fs = getFolders(), ns = list('notes'), cnt = id => ns.filter(n => (n.folder || null) === id).length;
      if (folder !== 'all' && !fs.some(f => f.id === folder)) folder = 'all';
      const row = (f, d) => {
        const ch = kids(fs, f.id), open = !collapsed.has(f.id);
        return `<div class="nt-frow ${folder === f.id ? 'sel' : ''}" style="--d:${d}"><button class="nt-chev ${ch.length ? (open ? 'open' : '') : 'none'}" data-tog="${esc(f.id)}" aria-label="${open ? 'Zuklappen' : 'Aufklappen'}" ${ch.length ? '' : 'tabindex="-1" aria-hidden="true"'}>›</button>
          <button class="nt-fname" data-pick="${esc(f.id)}"><span class="nm">${esc(f.name)}</span><span class="nt-cnt">${cnt(f.id)}</span></button>
          <button class="nt-more" data-fmenu="${esc(f.id)}" aria-label="Ordner-Optionen">⋯</button></div>${open ? ch.map(c => row(c, d + 1)).join('') : ''}`;
      };
      tree.innerHTML = `<div class="nt-frow ${folder === 'all' ? 'sel' : ''}" style="--d:0"><span class="nt-chev none"></span><button class="nt-fname" data-pick="all"><span class="nm">Alle Notizen</span><span class="nt-cnt">${ns.length}</span></button></div>`
        + kids(fs, null).map(f => row(f, 0)).join('');
    }
    async function folderMenu(id) {
      const f = getFolders().find(x => x.id === id); if (!f) return;
      const s = sheet(f.name, `<div class="nt-menu"><button class="btn ghost block" data-a="sub">Unterordner anlegen</button><button class="btn ghost block" data-a="ren">Umbenennen</button><button class="btn danger block" data-a="del">Ordner löschen</button></div>`);
      s.el.addEventListener('click', async e => {
        const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; s.close();
        if (a === 'sub') { const n = await askName('Neuer Unterordner', '', 'Anlegen'); if (n) { const fs = getFolders(); const nid = uid(); setFolders([...fs, { id: nid, name: n, parent: id, order: Date.now() }]); collapsed.delete(id); ls.set('nt:collapsed', [...collapsed]); } }
        else if (a === 'ren') { const n = await askName('Ordner umbenennen', f.name); if (n) setFolders(getFolders().map(x => x.id === id ? { ...x, name: n } : x)); }
        else if (a === 'del') {
          const nn = list('notes').filter(n => n.folder === id).length;
          if (await confirmBox('Ordner löschen?', `„${f.name}“ wird gelöscht. ${nn ? `Die ${nn} Notiz${nn === 1 ? '' : 'en'} darin ${nn === 1 ? 'wandert' : 'wandern'} in den übergeordneten Ordner` : 'Unterordner wandern in den übergeordneten Ordner'}.`)) {
            saveNow(); const par = f.parent || null;
            list('notes').filter(n => n.folder === id).forEach(n => put('notes', n.id, { ...n, folder: par }));
            setFolders(getFolders().filter(x => x.id !== id).map(x => x.parent === id ? { ...x, parent: par } : x));
            if (folder === id) folder = par || 'all';
            toast('Ordner gelöscht');
          }
        }
      });
    }

    // ----- Liste -----
    const inFolder = n => folder === 'all' || (n.folder || null) === folder;
    function paintList() {
      const fs = getFolders();
      root.querySelector('.nt-lt').textContent = q ? 'Suche' : folder === 'all' ? 'Alle Notizen' : (fs.find(f => f.id === folder)?.name || 'Notizen');
      const ql = q.trim().toLowerCase();
      const ns = list('notes').filter(n => ql ? ((n.title || '') + ' ' + (n.body || '')).toLowerCase().includes(ql) : inFolder(n))
        .sort((a, b) => (!!b.pinned - !!a.pinned) || ((b.edited || '') < (a.edited || '') ? -1 : (b.edited || '') > (a.edited || '') ? 1 : 0));
      items.innerHTML = `<div class="list">${ns.map(n => `<button class="item nt-item ${n.id === sel ? 'sel' : ''}" data-open="${esc(n.id)}"><span class="main"><span class="t">${n.pinned ? '📌 ' : ''}${esc(titleOf(n))}</span><span class="s">${esc(when(n.edited))} · ${esc((n.body || '').replace(/\s+/g, ' ').slice(0, 70))}</span>${(ql || folder === 'all') && n.folder && fs.some(f => f.id === n.folder) ? `<span class="nt-where">${esc(path(n.folder))}</span>` : ''}</span></button>`).join('') || empty(ql ? 'Nichts gefunden' : 'Noch keine Notizen', ql ? '' : 'Tippe auf +.')}</div>`;
    }

    // ----- Notiz / Editor -----
    function destroyEditor() { if (editor) { editor.destroy(); editor = null; } mounted = null; }
    function paintMain() {
      destroyEditor();
      const n = sel ? get('notes', sel) : null;
      if (sel && !n) sel = null;
      if (!n) { main.innerHTML = `<div class="nt-bar nt-bar0"><button class="icon-btn nt-back" data-backl aria-label="Zurück">‹</button></div><div class="nt-none">${empty('Keine Notiz ausgewählt', 'Wähle eine Notiz oder leg eine neue an.')}</div>`; return; }
      main.innerHTML = `<div class="nt-ed"><div class="nt-bar"><button class="icon-btn nt-back" data-backl aria-label="Zurück">‹</button><span style="flex:1"></span>
          <button class="icon-btn" data-move title="In Ordner verschieben" aria-label="In Ordner verschieben">📁</button><button class="icon-btn" data-pin title="Anheften" aria-label="Anheften">${n.pinned ? '📌' : '📍'}</button><button class="icon-btn" data-del title="Löschen" aria-label="Löschen">🗑️</button></div>
        <input class="nt-title" id="nt-t" placeholder="Titel" value="${esc(n.title || '')}" maxlength="200">
        <div class="nt-edhost"></div><p class="small nt-when">${n.folder ? esc(path(n.folder)) + ' · ' : ''}Zuletzt geändert: ${esc(when(n.edited))}</p></div>`;
      const html = n.html != null ? n.html : legacyNoteHTML(n.body);
      editor = mountEditor(main.querySelector('.nt-edhost'), html, { onInput: () => { dirty = true; saveSoon(); } });
      mounted = sel;
      const t = main.querySelector('#nt-t');
      t.oninput = () => { dirty = true; saveSoon(); };
      t.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); editor.focus(); } };
    }
    function paintAll() { paintFolders(); paintList(); paintMain(); }
    const saveNow = () => {
      if (!dirty || !sel || !editor || mounted !== sel) return; dirty = false;
      const n = get('notes', sel); if (!n) return;
      const t = main.querySelector('#nt-t');
      put('notes', sel, { ...n, title: t ? t.value : n.title, html: editor.getHTML(), body: editor.getText(), edited: new Date().toISOString() });
    };
    const saveSoon = debounce(saveNow, 600);
    function open(id) { saveNow(); sel = id; setView('note'); paintList(); paintMain(); }
    async function moveSheet() {
      const n = get('notes', sel); if (!n) return; const fs = getFolders();
      const flat = (p, d) => kids(fs, p).flatMap(f => [{ f, d }, ...flat(f.id, d + 1)]);
      const s = sheet('In Ordner verschieben', `<div class="nt-menu"><button class="btn ${!n.folder ? '' : 'ghost'} block" data-mv="">Kein Ordner</button>${flat(null, 0).map(({ f, d }) => `<button class="btn ${n.folder === f.id ? '' : 'ghost'} block" style="justify-content:flex-start;padding-left:${18 + d * 18}px" data-mv="${esc(f.id)}">${esc(f.name)}</button>`).join('')}</div>`);
      s.el.addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (!b) return; saveNow(); const cur = get('notes', sel); put('notes', sel, { ...cur, folder: b.dataset.mv || null }); s.close(); toast('Verschoben'); const w = main.querySelector('.nt-when'); if (w) w.textContent = (b.dataset.mv ? path(b.dataset.mv) + ' · ' : '') + w.textContent.replace(/^.* · (?=Zuletzt)/, ''); });
    }

    // ----- Ereignisse -----
    const qi = root.querySelector('#nt-q');
    qi.oninput = () => { q = qi.value; if (q && cview === 'folders') setView('list'); paintList(); };
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      const d = b.dataset;
      if (d.open) open(d.open);
      else if (d.pick) { folder = d.pick; q = ''; qi.value = ''; setView('list'); paintFolders(); paintList(); }
      else if (d.tog) { collapsed.has(d.tog) ? collapsed.delete(d.tog) : collapsed.add(d.tog); ls.set('nt:collapsed', [...collapsed]); paintFolders(); }
      else if (d.fmenu) folderMenu(d.fmenu);
      else if (b.hasAttribute('data-newfolder')) { const n = await askName('Neuer Ordner', '', 'Anlegen'); if (n) { setFolders([...getFolders(), { id: uid(), name: n, parent: null, order: Date.now() }]); } }
      else if (b.hasAttribute('data-new')) {
        saveNow(); const id = uid();
        put('notes', id, { title: '', body: '', html: '<p><br></p>', folder: folder === 'all' ? null : folder, pinned: false, edited: new Date().toISOString() });
        sel = id; setView('note'); paintFolders(); paintList(); paintMain(); main.querySelector('#nt-t')?.focus();
      }
      else if (b.hasAttribute('data-backf')) { setView('folders'); }
      else if (b.hasAttribute('data-backl')) { saveNow(); sel = null; setView('list'); paintList(); paintMain(); }
      else if (b.hasAttribute('data-move')) moveSheet();
      else if (b.hasAttribute('data-pin')) { saveNow(); const n = get('notes', sel); put('notes', sel, { ...n, pinned: !n.pinned }); b.textContent = n.pinned ? '📍' : '📌'; }
      else if (b.hasAttribute('data-del')) {
        const n = get('notes', sel);
        if (await confirmBox('Notiz löschen?', `„${titleOf(n)}“ wird gelöscht.`)) { dirty = false; remove('notes', sel); sel = null; setView('list'); paintFolders(); paintList(); paintMain(); toast('Gelöscht'); }
      }
    });
    const leave = () => { saveNow(); };
    const onVis = () => { if (document.visibilityState === 'hidden') leave(); };
    document.addEventListener('visibilitychange', onVis); window.addEventListener('pagehide', leave);
    const off = onChange((t, src) => {
      if (t === 'docs') { paintFolders(); paintList(); return; }
      if (t !== 'notes') return;
      paintFolders(); paintList();
      if (src === 'remote' && !dirty && !(editor && editor.isFocused()) && !main.querySelector('#nt-t:focus')) paintMain();
    });
    paintAll();
    return () => { saveNow(); off(); destroyEditor(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', leave); };
  }
};

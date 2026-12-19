// Block-Editor (contenteditable) im Stil von Notion: Slash-Menü, Markdown-Kürzel, Tabellen, Checklisten, Diktieren.
import { esc } from '../../lib/util.js';
import { toast } from '../../lib/ui.js';
import { cleanNoteHTML } from '../../lib/markdown.js';

const BLOCKS = [
  { id: 'p', icon: 'Aa', label: 'Text', hint: 'Normaler Absatz', alias: 'text absatz' },
  { id: 'h1', icon: 'H1', label: 'Überschrift 1', hint: 'Große Überschrift', alias: 'h1 ueberschrift titel' },
  { id: 'h2', icon: 'H2', label: 'Überschrift 2', hint: 'Mittlere Überschrift', alias: 'h2 ueberschrift' },
  { id: 'h3', icon: 'H3', label: 'Überschrift 3', hint: 'Kleine Überschrift', alias: 'h3 ueberschrift' },
  { id: 'ul', icon: '•', label: 'Aufzählung', hint: 'Einfache Liste', alias: 'liste aufzaehlung bullet' },
  { id: 'ol', icon: '1.', label: 'Nummerierte Liste', hint: 'Liste mit Zahlen', alias: 'liste nummer zahlen' },
  { id: 'todo', icon: '☑', label: 'Checkliste', hint: 'Aufgaben zum Abhaken', alias: 'check todo aufgabe' },
  { id: 'table', icon: '▦', label: 'Tabelle', hint: '3×3, erweiterbar', alias: 'tabelle table' },
  { id: 'quote', icon: '❝', label: 'Zitat', hint: 'Hervorgehobener Text', alias: 'zitat quote' },
  { id: 'hr', icon: '―', label: 'Trennlinie', hint: 'Horizontale Linie', alias: 'trenner linie hr' },
  { id: 'code', icon: '</>', label: 'Code-Block', hint: 'Fester Zeichenabstand', alias: 'code' },
  { id: 'details', icon: '▸', label: 'Aufklappbarer Abschnitt', hint: 'Mit Titel zum Auf-/Zuklappen', alias: 'aufklappen toggle details' }
];
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const BLOCK_TAGS = /^(P|DIV|H1|H2|H3|BLOCKQUOTE)$/;

export function mountEditor(host, html, { onInput } = {}) {
  host.innerHTML = `<div class="nt-tools" role="toolbar" aria-label="Formatierung">
      <button data-cmd="bold" title="Fett (Strg+B)" aria-label="Fett"><b>B</b></button>
      <button data-cmd="italic" title="Kursiv (Strg+I)" aria-label="Kursiv"><i>I</i></button>
      <button data-cmd="underline" title="Unterstrichen (Strg+U)" aria-label="Unterstrichen"><u>U</u></button>
      <button data-cmd="strikeThrough" title="Durchgestrichen" aria-label="Durchgestrichen"><s>S</s></button>
      <button data-cmd="mark" title="Markieren" aria-label="Markieren"><mark>M</mark></button>
      <button data-cmd="link" title="Link" aria-label="Link">🔗</button>
      <button data-cmd="slash" title="Block einfügen" aria-label="Block einfügen">＋</button>
      <span class="nt-sp"></span>
      <button data-cmd="mic" class="nt-mic" title="Diktieren" aria-label="Diktieren"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
    </div>
    <div class="nt-tools nt-tools2" hidden>
      <button data-t="row+">+ Zeile</button><button data-t="col+">+ Spalte</button><button data-t="row-">− Zeile</button><button data-t="col-">− Spalte</button><button data-t="del">Tabelle löschen</button>
    </div>
    <form class="nt-linkbar" hidden><input type="text" inputmode="url" placeholder="https://…" aria-label="Link-Adresse"><button class="btn small" type="submit">Setzen</button><button class="btn small ghost" type="button" data-unlink>Entfernen</button></form>
    <div class="nt-interim" hidden></div>
    <div class="nt-ed-body" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="true" aria-label="Notiz" data-ph="Schreib los … tippe / für Blöcke"></div>`;
  const ed = host.querySelector('.nt-ed-body'), tools = host.querySelector('.nt-tools'), tools2 = host.querySelector('.nt-tools2');
  const linkBar = host.querySelector('.nt-linkbar'), interim = host.querySelector('.nt-interim'), micBtn = host.querySelector('.nt-mic');
  ed.innerHTML = cleanNoteHTML(html) || '<p><br></p>';
  ensureTail();
  syncEmpty();

  const S = () => window.getSelection();
  const inEd = n => n && ed.contains(n) && n !== ed;
  const elOf = n => (n && n.nodeType === 3 ? n.parentElement : n);
  let lastRange = null;
  const changed = () => { syncEmpty(); onInput && onInput(); };
  function syncEmpty() { ed.classList.toggle('empty', !ed.textContent.trim() && !ed.querySelector('hr,table,input,details,pre')); }
  function ensureTail() {
    if (!ed.children.length || !/^(P|H1|H2|H3|DIV)$/.test(ed.lastElementChild.tagName)) { const p = document.createElement('p'); p.innerHTML = '<br>'; ed.appendChild(p); }
  }
  function wrapStray() {
    [...ed.childNodes].forEach(n => { if (n.nodeType === 3 && n.data.length) { const p = document.createElement('p'); n.replaceWith(p); p.appendChild(n); const s = S(); if (s.anchorNode === n) { const r = document.createRange(); r.setStart(n, s.anchorOffset); r.collapse(true); s.removeAllRanges(); s.addRange(r); } } });
  }
  function caretIn(node, atEnd = false) {
    const r = document.createRange(); r.selectNodeContents(node); r.collapse(!atEnd);
    const s = S(); s.removeAllRanges(); s.addRange(r); lastRange = r.cloneRange();
  }
  function topBlock() {
    const s = S(); if (!s.rangeCount) return null; let n = elOf(s.anchorNode);
    if (!inEd(n)) return null;
    while (n.parentElement !== ed) n = n.parentElement;
    return n;
  }

  // ---------- Block-Befehle ----------
  const mk = (tag, html = '<br>') => { const e = document.createElement(tag); e.innerHTML = html || '<br>'; return e; };
  function applyBlock(cmd) {
    const top = topBlock(); if (!top) return;
    const a = elOf(S().anchorNode), li = a.closest('li');
    let content = '', anchor = top;
    if (/^(UL|OL)$/.test(top.tagName) && li && top.contains(li)) {
      const c = li.cloneNode(true); c.querySelectorAll('input').forEach(i => i.remove());
      content = c.innerHTML;
      const after = []; for (let n = li.nextElementSibling; n; n = n.nextElementSibling) after.push(n);
      if (after.length) { const rest = document.createElement(top.tagName); rest.className = top.className; after.forEach(n => rest.appendChild(n)); top.after(rest); }
      li.remove();
    } else if (top.tagName === 'PRE') content = esc(top.textContent);
    else if (BLOCK_TAGS.test(top.tagName)) content = top.innerHTML;
    else return;
    const empty = !content.replace(/<br\s*\/?>|&nbsp;|\s/g, '');
    const els = []; let focus;
    const before = () => { if (!empty) els.push(mk('p', content)); };
    switch (cmd) {
      case 'h1': case 'h2': case 'h3': case 'p': case 'quote': {
        const e = mk(cmd === 'quote' ? 'blockquote' : cmd, content); els.push(e); focus = e; break;
      }
      case 'ul': case 'ol': { const l = mk(cmd, ''); l.innerHTML = `<li>${content || '<br>'}</li>`; els.push(l); focus = l.firstChild; break; }
      case 'todo': { const l = mk('ul', ''); l.className = 'nt-todo'; l.innerHTML = `<li><input type="checkbox"><span>${content || '<br>'}</span></li>`; els.push(l); focus = l.querySelector('span'); break; }
      case 'code': { const p = mk('pre', ''); p.innerHTML = `<code>${empty ? '<br>' : content.replace(/<br\s*\/?>/g, '\n')}</code>`; els.push(p); focus = p.firstChild; break; }
      case 'hr': { before(); els.push(mk('hr', '')); const p = mk('p'); els.push(p); focus = p; break; }
      case 'table': {
        before(); const t = document.createElement('table');
        t.innerHTML = '<tbody>' + [0, 1, 2].map(r => '<tr>' + [0, 1, 2].map(() => (r ? '<td><br></td>' : '<th><br></th>')).join('') + '</tr>').join('') + '</tbody>';
        els.push(t); const p = mk('p'); els.push(p); focus = t.querySelector('th'); break;
      }
      case 'details': { const d = document.createElement('details'); d.open = true; d.innerHTML = `<summary>${content || '<br>'}</summary><p><br></p>`; els.push(d); focus = d.querySelector('summary'); break; }
      default: return;
    }
    anchor.after(...els);
    if (!/^(UL|OL)$/.test(anchor.tagName) || !anchor.children.length) anchor.remove();
    ensureTail();
    caretIn(focus);
    changed();
  }

  // ---------- Slash-Menü ----------
  const menu = document.createElement('div'); menu.className = 'nt-slash'; menu.hidden = true; menu.setAttribute('role', 'listbox');
  document.body.appendChild(menu);
  let slash = null, items = [], mi = 0;
  const slashClose = () => { menu.hidden = true; slash = null; };
  function slashCheck() {
    const s = S(); if (!s.rangeCount || !s.isCollapsed) return slashClose();
    const r = s.getRangeAt(0), nd = r.startContainer;
    if (nd.nodeType !== 3 || !inEd(nd) || nd.parentElement.closest('td,th,summary,pre')) return slashClose();
    const m = /(?:^|\s)\/([^\s/]{0,14})$/.exec(nd.data.slice(0, r.startOffset));
    if (!m) return slashClose();
    const qy = m[1].toLowerCase();
    items = BLOCKS.filter(b => !qy || (b.label + ' ' + b.alias).toLowerCase().includes(qy));
    if (!items.length) return slashClose();
    slash = { node: nd, end: r.startOffset, start: r.startOffset - m[1].length - 1 };
    mi = 0; renderMenu(r);
  }
  function renderMenu(r) {
    menu.innerHTML = items.map((b, i) => `<button type="button" role="option" class="${i === mi ? 'on' : ''}" data-b="${b.id}"><span class="ic">${esc(b.icon)}</span><span class="tx"><b>${esc(b.label)}</b><small>${esc(b.hint)}</small></span></button>`).join('');
    menu.hidden = false;
    if (r) {
      let rect = r.getClientRects()[0] || r.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height && !rect.top)) rect = elOf(r.startContainer).getBoundingClientRect();
      const mh = Math.min(menu.scrollHeight, 280), vh = window.innerHeight;
      const below = rect.bottom + 6 + mh <= vh - 8;
      menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.style.top = (below ? rect.bottom + 6 : Math.max(8, rect.top - mh - 6)) + 'px';
    }
    menu.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
  function slashRun(id) {
    if (!slash) return;
    const { node, start, end } = slash; slashClose();
    node.deleteData(start, end - start);
    const r = document.createRange(); r.setStart(node, start); r.collapse(true); S().removeAllRanges(); S().addRange(r);
    applyBlock(id);
    ed.focus();
  }
  menu.addEventListener('mousedown', e => e.preventDefault());
  menu.addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b) slashRun(b.dataset.b); });

  // ---------- Markdown-Kürzel ----------
  function mdShortcut() {
    const top = topBlock(); if (!top || !/^(P|DIV)$/.test(top.tagName)) return false;
    const t = top.textContent.replace(/\u00a0/g, ' ');
    let cmd = null;
    if (t === '# ') cmd = 'h1'; else if (t === '## ') cmd = 'h2'; else if (t === '### ') cmd = 'h3';
    else if (t === '- ' || t === '* ') cmd = 'ul'; else if (/^\d+\. $/.test(t)) cmd = 'ol';
    else if (t === '[] ' || t === '[ ] ') cmd = 'todo'; else if (t === '> ') cmd = 'quote'; else if (t === '```') cmd = 'code';
    if (!cmd) return false;
    top.innerHTML = '<br>'; caretIn(top); applyBlock(cmd); return true;
  }

  // ---------- Tabelle ----------
  const cellOf = () => { const n = elOf(S().anchorNode); return inEd(n) ? n.closest('td,th') : null; };
  function tableCmd(c) {
    const cell = cellOf(); if (!cell) return;
    const tbl = cell.closest('table'), row = cell.parentElement, rows = [...tbl.rows], ci = [...row.cells].indexOf(cell);
    if (c === 'row+') { const r = tbl.insertRow(row.rowIndex + 1); [...row.cells].forEach(() => { const x = document.createElement('td'); x.innerHTML = '<br>'; r.appendChild(x); }); caretIn(r.cells[0]); }
    else if (c === 'col+') { rows.forEach(r => { const x = document.createElement(r.rowIndex === 0 ? 'th' : 'td'); x.innerHTML = '<br>'; r.cells[ci].after(x); }); caretIn(row.cells[ci + 1]); }
    else if (c === 'row-') { if (rows.length <= 1) tbl.remove(); else { const tgt = rows[row.rowIndex + 1] || rows[row.rowIndex - 1]; row.remove(); caretIn(tgt.cells[Math.min(ci, tgt.cells.length - 1)]); if (row.rowIndex === 0 || rows[0] === row) [...tgt.parentElement.rows[0].cells].forEach(td => { if (td.tagName === 'TD') { const h = document.createElement('th'); h.innerHTML = td.innerHTML; td.replaceWith(h); } }); } }
    else if (c === 'col-') { if (row.cells.length <= 1) tbl.remove(); else { rows.forEach(r => r.cells[ci]?.remove()); caretIn(row.cells[Math.min(ci, row.cells.length - 1)]); } }
    else if (c === 'del') { tbl.remove(); }
    ensureTail(); toolState(); changed();
  }
  tools2.addEventListener('mousedown', e => e.preventDefault());
  tools2.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { tableCmd(b.dataset.t); ed.focus(); } });

  // ---------- Formatierung ----------
  function markCmd() {
    const s = S(); if (!s.rangeCount || !inEd(s.anchorNode)) return;
    const m = elOf(s.anchorNode).closest('mark');
    if (m) { const sp = [...m.childNodes]; m.replaceWith(...sp); }
    else if (!s.isCollapsed) { const d = document.createElement('div'); d.appendChild(s.getRangeAt(0).cloneContents()); document.execCommand('insertHTML', false, '<mark>' + d.innerHTML + '</mark>'); }
    changed();
  }
  const normUrl = u => { u = u.trim(); if (!u) return ''; if (/^(https?:|mailto:|tel:)/i.test(u)) return u; if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return ''; return 'https://' + u; };
  let linkRange = null;
  function linkOpen() {
    const s = S(); if (!s.rangeCount || !inEd(s.anchorNode)) { ed.focus(); return; }
    linkRange = s.getRangeAt(0).cloneRange();
    const a = elOf(s.anchorNode).closest('a');
    linkBar.hidden = false; const inp = linkBar.querySelector('input'); inp.value = a ? a.getAttribute('href') : ''; inp.focus();
  }
  function linkApply(url) {
    linkBar.hidden = true; ed.focus();
    if (linkRange) { S().removeAllRanges(); S().addRange(linkRange); }
    if (url === null) document.execCommand('unlink');
    else { const u = normUrl(url); if (!u) { toast('Ungültiger Link'); return; }
      if (S().isCollapsed) document.execCommand('insertHTML', false, `<a href="${esc(u)}">${esc(u)}</a>`); else document.execCommand('createLink', false, u); }
    changed();
  }
  linkBar.addEventListener('submit', e => { e.preventDefault(); linkApply(linkBar.querySelector('input').value); });
  linkBar.querySelector('[data-unlink]').onclick = () => linkApply(null);
  linkBar.addEventListener('keydown', e => { if (e.key === 'Escape') { linkBar.hidden = true; ed.focus(); } });

  tools.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  tools.addEventListener('click', e => {
    const b = e.target.closest('[data-cmd]'); if (!b) return; const c = b.dataset.cmd;
    if (c === 'mic') return toggleMic();
    if (!inEd(S().anchorNode) && lastRange) { ed.focus(); S().removeAllRanges(); S().addRange(lastRange); }
    if (c === 'mark') markCmd();
    else if (c === 'link') linkOpen();
    else if (c === 'slash') { ed.focus(); document.execCommand('insertText', false, '/'); slashCheck(); }
    else { ed.focus(); document.execCommand(c); changed(); }
    toolState();
  });
  function toolState() {
    if (document.activeElement !== ed && !ed.contains(document.activeElement)) return;
    const s = S(); if (!s.rangeCount || !inEd(s.anchorNode)) return;
    lastRange = s.getRangeAt(0).cloneRange();
    tools.querySelectorAll('[data-cmd]').forEach(b => {
      const c = b.dataset.cmd; let on = false;
      try { if (c === 'mark') on = !!elOf(s.anchorNode).closest('mark'); else if (c === 'link') on = !!elOf(s.anchorNode).closest('a'); else if (!/^(mic|slash)$/.test(c)) on = document.queryCommandState(c); } catch {}
      b.classList.toggle('on', on);
    });
    tools2.hidden = !cellOf();
  }
  const onSel = () => { if (host.isConnected) toolState(); };
  document.addEventListener('selectionchange', onSel);

  // ---------- Ereignisse im Editor ----------
  ed.addEventListener('focus', () => { try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch {} });
  ed.addEventListener('input', e => {
    wrapStray();
    if (e.inputType === 'insertText' && mdShortcut()) { slashClose(); return; }
    if (e.inputType === 'insertText') { const t = topBlock(); if (t && /^(P|DIV)$/.test(t.tagName) && t.textContent === '```') { mdShortcut(); return; } }
    if (!ed.children.length) { ed.innerHTML = '<p><br></p>'; caretIn(ed.firstChild); }
    changed(); slashCheck();
  });
  ed.addEventListener('click', e => {
    const sm = e.target.closest('summary');
    if (sm && ed.contains(sm)) { if (e.clientX - sm.getBoundingClientRect().left > 26) e.preventDefault(); }
    const cb = e.target.closest('input[type=checkbox]');
    if (cb && ed.contains(cb)) { if (cb.checked) cb.setAttribute('checked', ''); else cb.removeAttribute('checked'); changed(); }
    slashClose();
  });
  ed.addEventListener('blur', () => setTimeout(() => { if (!menu.matches(':hover')) slashClose(); }, 150));
  ed.addEventListener('paste', e => {
    e.preventDefault();
    const t = (e.clipboardData || window.clipboardData)?.getData('text/plain') || '';
    if (t) document.execCommand('insertText', false, t);
  });
  ed.addEventListener('drop', e => {
    e.preventDefault();
    const t = e.dataTransfer?.getData('text/plain') || '';
    if (t) { const r = document.caretRangeFromPoint?.(e.clientX, e.clientY); if (r && inEd(r.startContainer)) { S().removeAllRanges(); S().addRange(r); } document.execCommand('insertText', false, t); }
  });
  ed.addEventListener('keydown', e => {
    if (slash && !menu.hidden) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mi = (mi + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; renderMenu(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); slashRun(items[mi].id); return; }
      if (e.key === 'Escape') { e.preventDefault(); slashClose(); return; }
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); linkOpen(); return; }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'x') { e.preventDefault(); document.execCommand('strikeThrough'); changed(); return; }
    const cell = cellOf();
    if (e.key === 'Tab' && cell) {
      e.preventDefault();
      const cells = [...cell.closest('table').querySelectorAll('th,td')], i = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
      if (i >= cells.length) { tableCmd('row+'); } else if (i >= 0) caretIn(cells[i]);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !mod) {
      const s = S(), top = topBlock(); if (!top) return;
      const a = elOf(s.anchorNode), li = a.closest('li');
      if (li && li.parentElement.classList.contains('nt-todo')) {
        e.preventDefault();
        const sp = li.querySelector('span');
        if (!li.textContent.trim()) { // leerer Punkt: Liste verlassen
          const ul = li.parentElement, after = []; for (let n = li.nextElementSibling; n; n = n.nextElementSibling) after.push(n);
          if (after.length) { const rest = document.createElement('ul'); rest.className = 'nt-todo'; after.forEach(n => rest.appendChild(n)); ul.after(rest); }
          const p = mk('p'); ul.after(p); li.remove(); if (!ul.children.length) ul.remove(); caretIn(p);
        } else {
          const r = document.createRange(); r.setStart(s.anchorNode, s.anchorOffset); r.setEnd(sp, sp.childNodes.length);
          const rest = r.extractContents(), nl = document.createElement('li'), ns = document.createElement('span');
          nl.innerHTML = '<input type="checkbox">'; ns.appendChild(rest); if (!ns.textContent) ns.innerHTML = '<br>'; nl.appendChild(ns); li.after(nl);
          if (!sp.textContent) sp.innerHTML = '<br>'; caretIn(ns);
        }
        changed(); return;
      }
      if (top.tagName === 'PRE' && mod) return;
      if (/^(P|DIV)$/.test(top.tagName)) {
        const t = top.textContent.trim();
        if (t === '---') { e.preventDefault(); top.innerHTML = '<br>'; caretIn(top); applyBlock('hr'); return; }
        if (t === '```') { e.preventDefault(); top.innerHTML = '<br>'; caretIn(top); applyBlock('code'); return; }
      }
      if (top.tagName === 'PRE') { // zweimal Enter am Ende: Code-Block verlassen
        const txt = top.textContent;
        if (/\n$/.test(txt) && s.isCollapsed) { e.preventDefault(); const c = top.querySelector('code') || top; c.textContent = txt.replace(/\n+$/, ''); const p = mk('p'); top.after(p); caretIn(p); changed(); }
        else if (s.isCollapsed) { e.preventDefault(); document.execCommand('insertText', false, '\n'); }
      }
    }
    if (e.key === 'Backspace' && s_isEmptyTodo()) { e.preventDefault(); applyBlock('p'); }
  });
  function s_isEmptyTodo() {
    const s = S(); if (!s.isCollapsed) return false; const li = elOf(s.anchorNode)?.closest('li');
    return !!(li && li.parentElement.classList.contains('nt-todo') && !li.textContent && inEd(li));
  }

  // ---------- Diktieren ----------
  let rec = null, wantRec = false, restarts = 0;
  const showInterim = t => { interim.hidden = !t && !wantRec; interim.textContent = t || (wantRec ? 'Ich höre zu …' : ''); };
  function insertFinal(text) {
    if (!text) return;
    ed.focus();
    if (!inEd(S().anchorNode) || !S().rangeCount) { if (lastRange) { S().removeAllRanges(); S().addRange(lastRange); } else caretIn(ed.lastElementChild, true); }
    const prev = (() => { const s = S(); const n = s.anchorNode; return n && n.nodeType === 3 ? n.data.slice(0, s.anchorOffset).slice(-1) : ''; })();
    document.execCommand('insertText', false, (prev && !/\s/.test(prev) ? ' ' : '') + text.trim() + ' ');
    changed(); toolState();
  }
  function stopMic() {
    wantRec = false; micBtn.classList.remove('rec'); micBtn.setAttribute('aria-pressed', 'false'); showInterim('');
    if (rec) { try { rec.onend = null; rec.stop(); } catch {} rec = null; }
  }
  function startMic() {
    if (!SR) { toast('Diktieren wird hier nicht unterstützt. Nutze das Mikrofon auf deiner Tastatur.'); return; }
    if (!inEd(S().anchorNode) && !lastRange) caretIn(ed.lastElementChild, true);
    rec = new SR(); rec.lang = 'de-DE'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = ev => {
      let fin = '', tmp = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) { const r = ev.results[i]; if (r.isFinal) fin += r[0].transcript; else tmp += r[0].transcript; }
      restarts = 0; if (fin) insertFinal(fin); showInterim(tmp);
    };
    rec.onerror = ev => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;
      const blocked = ev.error === 'not-allowed' || ev.error === 'service-not-allowed';
      stopMic();
      toast(blocked ? 'Mikrofon blockiert. Erlaube den Zugriff oder nutze das Mikrofon auf deiner Tastatur.' : 'Diktieren hat nicht geklappt. Nutze das Mikrofon auf deiner Tastatur.');
    };
    rec.onend = () => { // Chrome beendet bei Stille: neu starten, solange gewollt
      if (wantRec && restarts++ < 6) { try { rec.start(); } catch { stopMic(); } } else stopMic();
    };
    try { rec.start(); wantRec = true; micBtn.classList.add('rec'); micBtn.setAttribute('aria-pressed', 'true'); showInterim(''); }
    catch { stopMic(); toast('Mikrofon konnte nicht gestartet werden. Nutze das Mikrofon auf deiner Tastatur.'); }
  }
  function toggleMic() { if (wantRec) stopMic(); else startMic(); }

  return {
    getHTML: () => { ensureTail(); return cleanNoteHTML(ed.innerHTML); },
    getText: () => (ed.innerText || '').replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim(),
    focus: () => ed.focus(),
    isFocused: () => ed.contains(document.activeElement),
    destroy() { stopMic(); slashClose(); menu.remove(); document.removeEventListener('selectionchange', onSel); }
  };
}

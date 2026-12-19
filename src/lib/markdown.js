import { marked } from 'marked';
import DOMPurify from 'dompurify';
marked.setOptions({ gfm: true, breaks: true });
export const md = text => DOMPurify.sanitize(marked.parse(String(text || '')));

// --- Notiz-Editor: nur Tags, die der Editor selbst erzeugt ---
const NOTE_TAGS = ['p', 'div', 'br', 'span', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'mark', 'a', 'h1', 'h2', 'h3',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr', 'details', 'summary', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'input'];
const NOTE_ATTR = ['href', 'target', 'rel', 'type', 'checked', 'open', 'class', 'colspan', 'rowspan'];

/** Bereinigt Editor-HTML (Paste, Speichern, Laden). Gibt einen HTML-String zurück. */
export function cleanNoteHTML(html) {
  const frag = DOMPurify.sanitize(String(html || ''), { ALLOWED_TAGS: NOTE_TAGS, ALLOWED_ATTR: NOTE_ATTR, ALLOW_DATA_ATTR: false, RETURN_DOM_FRAGMENT: true });
  frag.querySelectorAll('input').forEach(i => { if ((i.getAttribute('type') || '').toLowerCase() !== 'checkbox') i.remove(); else { i.removeAttribute('disabled'); i.setAttribute('type', 'checkbox'); } });
  frag.querySelectorAll('a').forEach(a => { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); });
  frag.querySelectorAll('[class]').forEach(el => { const keep = el.classList.contains('nt-todo') && el.tagName === 'UL'; el.removeAttribute('class'); if (keep) el.className = 'nt-todo'; });
  const box = document.createElement('div');
  box.appendChild(frag);
  return box.innerHTML;
}

/** Alte Notiz (nur Markdown in body) -> Editor-HTML; Aufgabenlisten werden zu Checklisten. */
export function legacyNoteHTML(body) {
  const box = document.createElement('div');
  box.innerHTML = cleanNoteHTML(marked.parse(String(body || '')));
  box.querySelectorAll('ul').forEach(ul => {
    const lis = [...ul.children].filter(l => l.tagName === 'LI');
    if (!lis.length || !lis.every(l => l.querySelector(':scope > input[type=checkbox]'))) return;
    ul.className = 'nt-todo';
    lis.forEach(l => {
      const cb = l.querySelector(':scope > input[type=checkbox]'); const sp = document.createElement('span');
      [...l.childNodes].forEach(c => { if (c !== cb) sp.appendChild(c); });
      if (!sp.textContent.trim() && !sp.children.length) sp.innerHTML = '<br>'; else sp.innerHTML = sp.innerHTML.replace(/^\s+/, '');
      l.appendChild(sp);
    });
  });
  return box.innerHTML;
}

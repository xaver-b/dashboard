import { esc, uid, today, relDay, parseDate, addDays, isoDate, daysBetween } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { list, put, remove, get, onChange } from '../lib/store.js';
import { dictate, micButton } from '../lib/dictate.js';
import { subjectList, subjectColor } from '../lib/subjects.js';
import { openFocus, onFocus, focusLeft } from '../lib/focus.js';
import { REPEAT, repeatShort, nextTodo } from '../lib/repeat.js';

export const KINDS = { todo: 'Aufgabe', ha: 'Hausaufgabe' };

export function todoRow(t) {
  const od = t.due && !t.done && t.due < today();
  return `<div class="item ${t.done ? 'done' : ''}">
    <button class="tick ${t.done ? 'on' : ''}" data-tick="${esc(t.id)}" aria-label="${t.done ? 'Als offen markieren' : 'Erledigt'}">✓</button>
    <button class="main" data-edit="${esc(t.id)}" style="border:0;background:none;text-align:left;padding:0">
      <span class="t">${esc(t.title)}</span>
      <span class="s">${t.kind === 'ha' ? '<span class="chip accent">HA</span>' : ''}${t.subject ? `<span class="chip"><i class="dot" style="background:${subjectColor(t.subject)}"></i>${esc(t.subject)}</span>` : ''}${t.due ? `<span class="${od ? 'chip bad' : 'chip'}">${od ? 'überfällig · ' : ''}${esc(relDay(t.due))}${t.time ? ' ' + esc(t.time) : ''}</span>` : ''}${REPEAT[t.rep] ? `<span class="chip">↻ ${repeatShort[t.rep]}</span>` : ''}${t.notes ? '<span>🗒️</span>' : ''}</span>
    </button></div>`;
}
export function toggleTodo(id) {
  const t = get('todos', id); if (!t) return;
  t.done = !t.done; t.doneAt = t.done ? new Date().toISOString() : null;
  let msg = 'Erledigt ✓';
  if (t.done && REPEAT[t.rep]) {
    const n = nextTodo(t, today(), x => get('todos', x), new Date().toISOString());
    if (n) { t.next = n.id; if (n.data) { put('todos', n.id, n.data); msg += ` Nächstes Mal: ${relDay(n.data.due)}`; } }
  } else if (!t.done && t.next) { // versehentlich abgehakt: das nächste wieder wegnehmen
    const n = get('todos', t.next); if (n && !n.done) { remove('todos', t.next); t.next = null; }
  }
  put('todos', id, t);
  if (t.done) toast(msg);
}

export function editTodo(id, preset = {}) {
  const t = id ? get('todos', id) : { title: '', kind: 'todo', subject: '', due: '', notes: '', done: false, ...preset };
  if (!t) return;
  let mic = null;
  const s = sheet(id ? 'To-do bearbeiten' : 'Neues To-do', `<form id="tf">
    <div class="seg" style="margin-bottom:4px">${Object.entries(KINDS).map(([k, n]) => `<button type="button" data-k="${k}" class="${t.kind === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="f"><label for="tf-t"><span>Was ist zu tun?</span></label><span class="dict-in"><input id="tf-t" name="title" required maxlength="300" value="${esc(t.title)}" autofocus>${micButton}</span></div>
    <label class="f"><span>Fach</span><input name="subject" list="subj-dl" value="${esc(t.subject || '')}" placeholder="optional"></label>
    <div class="row"><label class="f"><span>Fällig am</span><input type="date" name="due" value="${esc(t.due || '')}"></label>
    <label class="f"><span>Uhrzeit</span><input type="time" name="time" value="${esc(t.time || '')}"></label></div>
    <div class="row tight" style="margin-top:8px;flex-wrap:wrap">${[['Heute', 0], ['Morgen', 1], ['In 1 Woche', 7]].map(([n, d]) => `<button type="button" class="btn ghost small" data-due="${d}">${n}</button>`).join('')}<button type="button" class="btn ghost small" data-due="">Kein Datum</button></div>
    <label class="f"><span>Wiederholen</span><select name="rep"><option value="">Nie</option>${Object.entries(REPEAT).map(([k, n]) => `<option value="${k}" ${t.rep === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <p class="small" data-rep style="margin:6px 2px 0">Sobald du es abhakst, kommt das nächste von selbst.</p>
    <p class="small" style="margin:8px 2px 0">Mit Uhrzeit bekommst du dann eine Mitteilung (einschalten unter Einstellungen → Mitteilungen).</p>
    <label class="f"><span>Notizen</span><textarea name="notes" style="min-height:70px">${esc(t.notes || '')}</textarea></label>
    ${subjectList('subj-dl')}
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-del>Löschen</button>' : ''}<button class="btn">Speichern</button></div></form>`, { onClose: () => mic?.stop() });
  const f = s.el.querySelector('#tf');
  mic = dictate(s.el.querySelector('.dict'), f.title);
  let kind = t.kind || 'todo';
  const repHint = s.el.querySelector('[data-rep]'), showRep = () => { repHint.hidden = !f.rep.value; if (f.rep.value && !f.due.value) f.due.value = today(); };
  f.rep.onchange = showRep; f.due.onchange = () => { if (!f.due.value) f.rep.value = ''; showRep(); }; repHint.hidden = !f.rep.value;
  s.el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; s.el.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); });
  s.el.querySelectorAll('[data-due]').forEach(b => b.onclick = () => { f.due.value = b.dataset.due === '' ? '' : isoDate(addDays(new Date(), +b.dataset.due)); if (!f.due.value) f.time.value = f.rep.value = ''; showRep(); });
  f.onsubmit = e => {
    e.preventDefault();
    if (!f.title.value.trim()) return toast('Trag einen Titel ein');
    const nid = id || uid();
    const due = f.due.value || (f.time.value || f.rep.value ? today() : null), rep = f.rep.value || null;
    put('todos', nid, { ...t, rep, repDay: rep ? (t.rep && t.due === due && t.repDay) || +due.slice(8) : null, title: f.title.value.trim(), kind, subject: f.subject.value.trim(), due, time: f.time.value || null, notes: f.notes.value.trim(), created: t.created || new Date().toISOString() });
    s.close(); toast('Gespeichert');
  };
  const del = s.el.querySelector('[data-del]');
  if (del) del.onclick = async () => { if (await confirmBox('To-do löschen?', `„${t.title}“ wird gelöscht.${REPEAT[t.rep] && !t.done ? ' Damit endet auch die Wiederholung.' : ''}`)) { remove('todos', id); s.close(); toast('Gelöscht'); } };
}

export function groupOpen(items) {
  const td = today(), end = isoDate(addDays(new Date(), 7 - ((new Date().getDay() + 6) % 7)));
  const g = { 'Überfällig': [], 'Heute': [], 'Morgen': [], 'Diese Woche': [], 'Später': [], 'Ohne Datum': [] };
  for (const t of items) {
    if (!t.due) g['Ohne Datum'].push(t);
    else if (t.due < td) g['Überfällig'].push(t);
    else if (t.due === td) g['Heute'].push(t);
    else if (daysBetween(td, t.due) === 1) g['Morgen'].push(t);
    else if (t.due < end) g['Diese Woche'].push(t);
    else g['Später'].push(t);
  }
  return g;
}
export const sortTodos = a => a.sort((x, y) => (x.due || '9999') < (y.due || '9999') ? -1 : (x.due || '9999') > (y.due || '9999') ? 1 : (x.created || '') < (y.created || '') ? -1 : 1);

export default {
  id: 'todos', title: 'To-dos & Hausaufgaben', head: 'To-dos', short: 'To-dos', icon: '✅',
  mount(root, { params, acts }) {
    const focusBtn = () => { const t = focusLeft(), b = acts.querySelector('.td-fo'); if (b && b.dataset.t === (t || '')) return; acts.innerHTML = `<button class="td-fo" data-t="${t || ''}" aria-label="Fokus-Timer${t ? ` läuft, noch ${t}` : ''}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.8h5"/></svg><span class="num">${t || 'Fokus'}</span></button>`; };
    acts.onclick = e => { if (e.target.closest('.td-fo')) openFocus(); }; const offFocus = onFocus(focusBtn); focusBtn();
    let filter = 'offen', subj = '', mic = null, later = false;
    function paint() {
      if (mic?.active()) { later = true; return; } // nicht mitten im Diktat neu zeichnen
      later = false; const typed = root.querySelector('#quick input')?.value || '';
      const all = list('todos');
      const subs = [...new Set(all.map(t => t.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
      let items = all.filter(t => !subj || t.subject === subj);
      let body = '';
      if (filter === 'offen') {
        const g = groupOpen(sortTodos(items.filter(t => !t.done)));
        body = Object.entries(g).filter(([, v]) => v.length).map(([k, v]) => `<section><div class="section-title">${k} · ${v.length}</div><div class="card"><div class="list">${v.map(todoRow).join('')}</div></div></section>`).join('').replace(/^(.+)$/s, '<div class="td-cols">$1</div>') || `<div class="card td-1">${empty('Alles erledigt 🎉', 'Tippe auf +, um etwas Neues einzutragen.')}</div>`;
      } else if (filter === 'ha') {
        const v = sortTodos(items.filter(t => !t.done && t.kind === 'ha'));
        body = `<div class="card td-1"><div class="list">${v.map(todoRow).join('') || empty('Keine offenen Hausaufgaben')}</div></div>`;
      } else {
        const v = items.filter(t => t.done).sort((a, b) => (b.doneAt || '') < (a.doneAt || '') ? -1 : 1).slice(0, 200);
        body = `<div class="card td-1"><div class="list">${v.map(todoRow).join('') || empty('Noch nichts erledigt')}</div></div>${v.length ? '<div class="btn-row"><button class="btn ghost" data-clear>Erledigte älter als 30 Tage löschen</button></div>' : ''}`;
      }
      root.innerHTML = `<div class="td">
        <form id="quick" class="row" style="margin-bottom:12px"><span class="dict-in"><input name="q" placeholder="Schnell hinzufügen…" aria-label="Schnell hinzufügen" maxlength="300" autocomplete="off" value="${esc(typed)}">${micButton}</span><button class="btn" style="flex:none">+</button></form>
        <div class="row tight" style="flex-wrap:wrap;gap:8px"><div class="seg">${[['offen', 'Offen'], ['ha', 'Hausaufgaben'], ['erledigt', 'Erledigt']].map(([k, n]) => `<button data-f="${k}" class="${filter === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        ${subs.length ? `<select id="subj" style="width:auto;padding:7px 10px"><option value="">Alle Fächer</option>${subs.map(s => `<option ${s === subj ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}</div>
        ${body}</div><button class="fab" data-new aria-label="Neues To-do">+</button>`;
      const quick = root.querySelector('#quick'); mic = dictate(quick.querySelector('.dict'), quick.q, () => { if (later) paint(); });
      quick.onsubmit = e => {
        e.preventDefault(); const v = quick.q.value.trim(); if (!v) return;
        quick.q.value = ''; later = false; mic.stop();
        put('todos', uid(), { title: v, kind: 'todo', subject: subj || '', due: null, notes: '', done: false, created: new Date().toISOString() });
        setTimeout(() => root.querySelector('#quick input')?.focus(), 0);
      };
      const sel = root.querySelector('#subj'); if (sel) sel.onchange = () => { subj = sel.value; paint(); };
    }
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.f) { mic.stop(); filter = b.dataset.f; paint(); }
      else if (b.dataset.tick) toggleTodo(b.dataset.tick);
      else if (b.dataset.edit) editTodo(b.dataset.edit);
      else if (b.hasAttribute('data-new')) editTodo(null, { subject: subj });
      else if (b.hasAttribute('data-clear')) {
        const old = list('todos').filter(t => t.done && t.doneAt && daysBetween(t.doneAt.slice(0, 10), today()) > 30);
        if (!old.length) return toast('Nichts zu löschen');
        if (await confirmBox('Aufräumen?', `${old.length} erledigte To-dos löschen?`)) { old.forEach(t => remove('todos', t.id)); toast('Gelöscht'); }
      }
    });
    const off = onChange(t => { if (t === 'todos') paint(); });
    paint();
    if (params.get('neu')) setTimeout(() => editTodo(null), 200);
    void parseDate;
    return () => { later = false; mic.stop(); off(); offFocus(); acts.onclick = null; };
  }
};

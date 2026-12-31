// Suche über alles (Lupe auf der Startseite). Sucht nur in dem, was schon auf dem Gerät liegt.
import { esc, today, isoDate, addDays, fmtDate, relDay } from './util.js';
import { sheet } from './ui.js';
import { list, get, getDoc } from './store.js';
import { eventsBetween, examTitle } from './calendar.js';
import { navIcon, navLabel, navOrder, ICONS } from './nav.js';
import { area } from './areas.js';
import { openFocus } from './focus.js';
import { editTodo } from '../modules/todos.js';
import { editExam } from '../modules/schedule.js';
import { search, snippet } from './search-core.js';

export const LENS = '<svg viewBox="0 0 24 24" width="21" height="21" style="fill:none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.4 4.4"/></svg>';
const hash = h => () => { location.hash = h; }, noTags = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
/** Alles Durchsuchbare: { title, text, kind, icon, date?, go } */
function collect() {
  const E = [], add = (icon, kind, title, text, go, o = {}) => { if (title || text) E.push({ icon, kind, title: title || String(text).slice(0, 60), text, go, ...o }); };
  for (const id of navOrder()) if (id !== 'heute') add(id, area(id) ? 'Eigener Bereich' : 'Bereich', navLabel(id), id === 'habits' ? 'Habits Tagebuch' : id === 'stundenplan' ? 'Klausuren Vertretungen Unterricht' : '', hash('#/' + id), { area: true });
  add('einstellungen', 'Bereich', 'Einstellungen', 'Backup Mitteilungen Thema Farben Verschlüsselung', hash('#/einstellungen'), { area: true });
  add('todos', 'Lernen', 'Fokus-Timer', 'Lernen Konzentration Uhr', () => openFocus(), { area: true });
  for (const t of list('todos')) add('todos', t.kind === 'ha' ? 'Hausaufgabe' : 'To-do', t.title, [t.subject, t.notes].filter(Boolean).join(' · '), () => editTodo(t.id), { date: t.due || '', done: t.done });
  for (const x of list('exams')) add('stundenplan', x.kind || 'Schultermin', examTitle(x), [x.topic, x.room].filter(Boolean).join(' · '), () => editExam(x.id), { date: x.date });
  // Eine Serie steht nur einmal da: mit dem nächsten Mal, sonst mit dem letzten
  const td = today(), once = new Map();
  for (const e of eventsBetween(isoDate(addDays(new Date(), -365)), isoDate(addDays(new Date(), 365)))) {
    if (e.exam) continue; const day = e.allDay ? String(e.start).slice(0, 10) : isoDate(new Date(e.start)), k = e.sub ? `${e.calendar}|${e.title}` : e.docId || `${e.title}|${e.calendar}`, old = once.get(k);
    if (!old || old.day < td) once.set(k, { e, day });
  }
  for (const { e, day } of once.values()) add('kalender', 'Termin', e.title, [e.location, e.notes].filter(Boolean).join(' · '), hash(`#/kalender?v=tag&d=${day}`), { date: day });
  for (const n of list('notes')) add('notizen', 'Notiz', (n.title || '').trim(), n.html ? noTags(n.html) : n.body || '', hash('#/notizen?id=' + n.id));
  for (const j of list('journal')) add('habits', 'Journal', fmtDate(j.id, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), [j.free, j.text, j.answer, j.answer2].filter(Boolean).join(' · '), hash('#/habits?d=' + j.id), { date: j.id });
  for (const h of list('habits')) if (!h.archived) add('habits', 'Habit', h.name, '', hash('#/habits'));
  const subs = new Map(); for (const l of list('lessons')) if (l.subject) subs.set(l.subject, [...(subs.get(l.subject) || []), l.teacher, l.room].filter(Boolean));
  for (const [s, x] of subs) add('stundenplan', 'Fach', s, [...new Set(x)].join(', '), hash('#/stundenplan'));
  for (const d of list('docs')) {
    if (d.id.startsWith('zk_b_')) add('zukunft', 'Bucketlist', d.title, d.note || '', hash('#/zukunft'), { done: d.done });
    else if (d.id.startsWith('zk_x_')) {
      const id = d.id.slice(3), a = area(id); if (!a) continue;
      for (const b of a.blocks) {
        const go = hash('#/' + id), rows = b.type === 'table' ? (b.rows || []).map(r => Object.values(r.c || {}).filter(Boolean).join(' · ')) : [];
        if (b.type === 'text') add(id, a.name, b.title || '', b.text || '', go);
        for (const i of b.items || []) add(id, a.name, i.text || i.name || i.title || i.url || '', i.url || b.title || '', go, { done: i.done });
        for (const r of rows) add(id, a.name, r, b.title || '', go);
      }
    }
  }
  add('zukunft', 'Zukunft', 'Traumlebenslauf', get('docs', 'zk_cv')?.text || '', hash('#/zukunft'));
  for (const t of getDoc('finanzen')?.tx || []) if (t.note) add('finanzen', 'Buchung', t.note, '', hash('#/finanzen'), { date: t.date });
  return E;
}
export function openSearch() {
  const s = sheet('Suche', `<input type="search" class="sr-q" placeholder="Notizen, To-dos, Termine …" aria-label="Alles durchsuchen" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" autofocus><div class="sr-r list" aria-live="polite"></div>`);
  s.el.parentElement.classList.add('sr-sheet');
  const q = s.el.querySelector('.sr-q'), R = s.el.querySelector('.sr-r'), all = collect(); let hits = [];
  const row = (x, i) => {
    const t = x.title.toLowerCase().includes(q.value.trim().toLowerCase()) ? '' : snippet(x.text, q.value), when = x.date ? (x.kind === 'Journal' ? '' : relDay(x.date)) : '';
    return `<button class="item sr-i${x.done ? ' done' : ''}" data-i="${i}"><span class="sr-ic">${navIcon(x.icon) || ICONS.einstellungen}</span><span class="main"><span class="t">${esc(x.title)}</span><span class="s">${esc([x.kind, when].filter(Boolean).join(', '))}</span>${t ? `<span class="s sr-t">${esc(t)}</span>` : ''}</span></button>`;
  };
  const paint = () => { hits = search(q.value, all, today()); R.innerHTML = hits.map(row).join('') || (q.value.trim() ? '<p class="muted sr-n">Nichts gefunden. Versuch es mit einem anderen oder kürzeren Wort.</p>' : ''); };
  const go = i => { const x = hits[i]; if (!x) return; s.close(); x.go(); };
  q.oninput = paint; q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (hits.length) go(0); else q.blur(); } };
  R.onclick = e => { const b = e.target.closest('[data-i]'); if (b) go(+b.dataset.i); };
  setTimeout(() => q.focus(), 0);
}

import { esc, isoDate, today, parseDate, addDays, startOfWeek, wdIndex, WD, MONTHS, fmtTime, fmtDate, ls, pad } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { loadEvents, eventsOn, invalidateEvents, cachedCalendars, colorVars, LESSON_VARS, LESSON_DOT, examTitle, examColor } from '../lib/calendar.js';
import { ensureHolidays, onHolidaysChange, isSchoolFree } from '../lib/holidays.js';
import { pendingExamDeletes } from '../lib/examcal.js';
import { periodTimes, lessonsOn } from './schedule.js';
import { toggleTodo, editTodo } from './todos.js';
import { subjectColor } from '../lib/subjects.js';
import { callFunction } from '../lib/supabase.js';
import { list, onChange, getDoc, putDoc } from '../lib/store.js';
import { calendarEvents as subEvents } from '../lib/vertretung.js';
import { fitnessEvents } from '../lib/fitness-data.js';
import './calendar.css';

export default {
  id: 'kalender', title: 'Kalender', icon: '📅',
  mount(root, { params }) {
    const st = { view: params.get('v') || ls.get('dash:cal:view', 'woche'), day: params.get('d') || today(), events: [], calendars: cachedCalendars(), error: null, loading: false };
    let alive = true;

    function range() {
      const d = parseDate(st.day);
      if (st.view === 'tag') return [st.day, st.day];
      if (st.view === 'woche') { const s = startOfWeek(d); return [isoDate(s), isoDate(addDays(s, 6))]; }
      const first = new Date(d.getFullYear(), d.getMonth(), 1), s = startOfWeek(first);
      return [isoDate(s), isoDate(addDays(s, 41))];
    }
    let turn = 0;
    function fetch() {
      const [a, b] = range(), my = ++turn;
      st.loading = true;
      let sync = true;
      loadEvents(a, b, r => { if (!alive || my !== turn) return; st.events = r.events || []; st.calendars = r.calendars || st.calendars; st.error = r.error || null; st.loading = !!r.fromCache && !r.error; if (!sync) paint(); });
      sync = false; paint(); // gespeicherte Termine sind hier schon da: einmal zeichnen statt zweimal
    }
    const calColor = href => (st.calendars.find(c => c.href === href) || {}).color || 'var(--accent)';
    const showLessons = () => getDoc('cal_show_lessons', true) !== false;
    const examsAsEvents = () => list('exams').filter(e => e.date).map(e => ({ id: 'exam-' + e.id, exam: true, title: examTitle(e), color: examColor(e), start: e.date, end: isoDate(addDays(parseDate(e.date), 1)), allDay: true, location: e.room || '', notes: e.topic || '' }));
    const allEvents = () => { const ex = new Set([...list('exams').map(e => e.calHref).filter(Boolean), ...pendingExamDeletes()]); return [...st.events.filter(e => !ex.has(e.href)), ...examsAsEvents()]; };
    const evTime = e => e.allDay ? 'ganztägig' : `${fmtTime(e.start)}–${fmtTime(e.end)}`;
    const evColor = e => e.color || calColor(e.calendar);
    const isPast = e => { if (e.kind === 'todo') return false; const en = e.allDay ? parseDate(e.end || e.start) : new Date(e.end || e.start); return en < new Date(); };
    const sty = e => e.kind === 'lesson' ? LESSON_VARS : colorVars(evColor(e));
    const atTime = (day, hm) => { const [y, m, d] = day.split('-').map(Number), [h, mi] = String(hm).split(':').map(Number); return new Date(y, m - 1, d, h, mi || 0); };

    /* Stundenplan als virtuelle Termine (nur Anzeige, nichts wird in iCloud geschrieben) */
    function lessonsFor(day) {
      const wd = wdIndex(parseDate(day)); if (wd > 4 || isSchoolFree(day)) return [];
      const T = periodTimes();
      const all = lessonsOn(wd).map(l => {
        const a = T[l.period - 1], b = T[l.period - 1 + (l.len || 1) - 1] || a; if (!a) return null;
        return { id: `lesson-${day}-${l.period}`, kind: 'lesson', title: (l.subject || 'Unterricht') + (l.room ? ` (${l.room})` : ''), start: atTime(day, a[0]).toISOString(), end: atTime(day, b[1]).toISOString(), allDay: false, location: '', notes: l.teacher || '' };
      }).filter(Boolean);
      if (showLessons() || !all.length) return all;
      // Haken aus: ein Block „Schule“ von der ersten bis zur letzten Stunde
      const s0 = all.reduce((m, x) => x.start < m ? x.start : m, all[0].start), e0 = all.reduce((m, x) => x.end > m ? x.end : m, all[0].end);
      return [{ id: `school-${day}`, kind: 'lesson', title: 'Schule', start: s0, end: e0, allDay: false, location: '', notes: '' }];
    }
    const todosOn = day => list('todos').filter(t => t.due === day && !t.done).map(t => ({ id: 'todo-' + t.id, todoId: t.id, kind: 'todo', title: t.title, subject: t.subject, ha: t.kind === 'ha', color: t.subject ? subjectColor(t.subject) : 'var(--ink-3)', start: day, end: isoDate(addDays(parseDate(day), 1)), allDay: true }));
    const isSchoolTitle = e => e.calendar && (st.calendars.find(c => c.href === e.calendar)?.name || '').match(/schule/i) && String(e.title || '').trim().toLowerCase() === 'schule';
    /** Alles, was an einem Tag im Kalender steht: ganztägig zuerst (Termine, To-dos), dann nach Uhrzeit */
    function dayItems(day) {
      const les = lessonsFor(day);
      const ev = eventsOn(allEvents(), day).filter(e => !isSchoolTitle(e));
      const ad = [...ev.filter(e => e.allDay), ...todosOn(day)];
      const timed = [...ev.filter(e => !e.allDay), ...les, ...subEvents(day, periodTimes, atTime), ...fitnessEvents(day, atTime)].sort((a, b) => new Date(a.start) - new Date(b.start));
      return [...ad, ...timed];
    }
    const todoItem = (e, cls = '') => `<span class="td-item ${cls}" style="--c:${e.color}"><button class="tk" data-tick="${esc(e.todoId)}" aria-label="Erledigt"></button><button class="tt" data-todo="${esc(e.todoId)}">${esc(e.title)}</button>${e.ha ? '<span class="tm">HA</span>' : e.subject ? `<span class="tm">${esc(e.subject)}</span>` : ''}</span>`;
    const evAttr = e => e.kind === 'lesson' ? `data-lesson="1"` : e.kind === 'vertretung' ? `data-sub="1"` : e.kind === 'fitness' ? `data-fit="${e.day}"` : `data-ev="${esc(e.id)}"`;
    const chip = e => e.kind === 'todo' ? todoItem(e) : `<button class="ev ${isPast(e) ? 'past' : ''}" ${evAttr(e)} style="${sty(e)}"><span class="ev-t">${esc(e.title)}</span><span class="ev-tm num">${e.allDay ? 'ganztägig' : fmtTime(e.start)}</span></button>`;

    function title() {
      const d = parseDate(st.day);
      if (st.view === 'tag') return fmtDate(st.day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      if (st.view === 'woche') { const s = startOfWeek(d), e = addDays(s, 6); return `${s.getDate()}. ${s.getMonth() !== e.getMonth() ? MONTHS[s.getMonth()].slice(0, 3) + ' ' : ''}– ${e.getDate()}. ${MONTHS[e.getMonth()]} ${e.getFullYear()}`; }
      return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    }

    function dayView() {
      const evs = dayItems(st.day), ad = evs.filter(e => e.allDay), timed = evs.filter(e => !e.allDay);
      const H0 = 6, H1 = 24, PX = 48, base = parseDate(st.day);
      const bl = timed.map(e => {
        const s = new Date(e.start), en = new Date(e.end);
        const top = Math.max(0, (s - base) / 36e5 - H0), bot = Math.min(H1 - H0, (en - base) / 36e5 - H0);
        return { e, top, bot: Math.max(bot, top + 22 / PX), col: 0, n: 1 };
      }).sort((a, b) => a.top - b.top);
      // überlappende Blöcke nebeneinander statt übereinander
      let cols = [], cluster = [], clEnd = -1;
      const flush = () => { cluster.forEach(b => { b.n = cols.length; }); cols = []; cluster = []; };
      for (const b of bl) {
        if (cluster.length && b.top >= clEnd) { flush(); clEnd = -1; }
        let i = cols.findIndex(x => x <= b.top + 1e-6); if (i < 0) { i = cols.length; cols.push(0); }
        cols[i] = b.bot; b.col = i; cluster.push(b); clEnd = Math.max(clEnd, b.bot);
      }
      flush();
      const blocks = bl.map(({ e, top, bot, col, n }) => {
        const pos = n > 1 ? `left:calc(6px + (100% - 10px) * ${col} / ${n});right:auto;width:calc((100% - 10px) / ${n} - 2px);` : '';
        return `<button class="tblock ${isPast(e) ? 'past' : ''} ${(bot - top) * PX < 44 || n > 2 ? 'short' : ''}" ${evAttr(e)} style="top:${top * PX}px;height:${Math.max(22, (bot - top) * PX - 2)}px;${pos}${sty(e)}"><b>${esc(e.title)}</b><span class="num">${evTime(e)}${e.location ? ' · ' + esc(e.location) : ''}</span></button>`;
      }).join('');
      const nowLine = st.day === today() ? (() => { const n = new Date(), h = n.getHours() + n.getMinutes() / 60 - H0; return h >= 0 ? `<div class="now" style="top:${h * PX}px"><span class="num">${pad(n.getHours())}:${pad(n.getMinutes())}</span></div>` : ''; })() : '';
      return `${ad.length ?`<div class="allday">${ad.map(chip).join('')}</div>` : ''}
        <div class="timeline" style="height:${(H1 - H0) * PX}px">${Array.from({ length: H1 - H0 }, (_, i) => `<div class="hour" style="top:${i * PX}px"><span class="num">${pad(H0 + i)}:00</span></div><div class="half" style="top:${(i + .5) * PX}px"></div>`).join('')}${blocks}${nowLine}</div>
        ${!evs.length ? empty('Keine Termine an diesem Tag') : ''}`;
    }
    function weekView() {
      const s = startOfWeek(parseDate(st.day));
      return `<div class="week">${Array.from({ length: 7 }, (_, i) => {
        const d = isoDate(addDays(s, i)), evs = dayItems(d);
        return `<div class="wday ${d === today() ? 'today' : ''}"><button class="wday-h" data-day="${d}"><span>${WD[i]}</span> <b class="num">${parseDate(d).getDate()}</b></button>
          <div class="wday-evs">${evs.length ?evs.map(e => e.kind === 'todo' ? todoItem(e, 'wev-td') : `<button class="wev ${isPast(e) ? 'past' : ''}" ${evAttr(e)} style="${sty(e)}"><span class="tt">${esc(e.title)}</span><span class="tm num">${e.allDay ? 'ganztägig' : e.kind === 'lesson' ? `${fmtTime(e.start)}–${fmtTime(e.end)}` : fmtTime(e.start)}</span></button>`).join('') : '<span class="none">–</span>'}</div></div>`;
      }).join('')}</div>`;
    }
    function monthView() {
      const [a] = range(), m = parseDate(st.day).getMonth();
      return `<div class="month"><div class="mhead">${WD.map(w => `<span>${w}</span>`).join('')}</div><div class="mgrid">${Array.from({ length: 42 }, (_, i) => {
        const dd = addDays(parseDate(a), i), d = isoDate(dd), all = dayItems(d);
        // Im Monat Unterricht zu einer Zeile „Schule“ zusammenfassen
        const les = all.filter(e => e.kind === 'lesson'), rest = all.filter(e => e.kind !== 'lesson');
        const on = les.length ? [...rest.filter(e => e.allDay), { kind: 'lesson', title: 'Schule', start: les[0].start, end: les.at(-1).end, allDay: false }, ...rest.filter(e => !e.allDay)] : rest;
        return `<button class="mcell ${dd.getMonth() !== m ? 'out' : ''} ${d === today() ? 'today' : ''}" data-day="${d}"><span class="dn num">${dd.getDate()}</span>
          <span class="mevs">${on.slice(0, 3).map(e => e.kind === 'todo' ? `<i class="mtd" style="--c:${e.color}"><u class="tk"></u>${esc(e.title)}</i>` : `<i class="${isPast(e) ? 'past' : ''}" style="${sty(e)}">${esc(e.title)}</i>`).join('')}${on.length > 3 ? `<em>+${on.length - 3}</em>` : ''}</span>
          <span class="dots">${on.slice(0, 4).map(e => `<i style="background:${e.kind === 'todo' || e.kind === 'lesson' ? LESSON_DOT : evColor(e)}"></i>`).join('')}</span></button>`;
      }).join('')}</div></div>`;
    }

    function paint() {
      if (!alive) return;
      root.innerHTML = `<div class="cal">
        <div class="cal-bar">
          <div class="seg">${[['tag', 'Tag'], ['woche', 'Woche'], ['monat', 'Monat']].map(([k, n]) => `<button data-view="${k}" class="${st.view === k ? 'on' : ''}">${n}</button>`).join('')}</div>
          <label class="cal-les"><input type="checkbox" data-lessons ${showLessons() ? 'checked' : ''}> Stundenplan anzeigen</label>
          <div class="cal-nav"><button class="icon-btn" data-nav="-1" aria-label="Zurück">‹</button><button class="btn ghost small" data-nav="0">Heute</button><button class="icon-btn" data-nav="1" aria-label="Weiter">›</button></div>
        </div>
        <h2 class="cal-title">${esc(title())} ${st.loading ? '<span class="small">· lädt…</span>' : ''}</h2>
        ${st.error ? `<div class="card warnbox"><b>Kalender nicht erreichbar</b><div class="small">${esc(st.error)}</div></div>` : ''}
        <div class="cal-body">${st.view === 'tag' ? dayView() : st.view === 'woche' ? weekView() : monthView()}</div>
      </div><button class="fab" data-new aria-label="Neuer Termin">+</button>`;
    }

    function openEvent(id) {
      const e = allEvents().find(x => x.id === id); if (!e) return;
      const cal = st.calendars.find(c => c.href === e.calendar);
      const when = e.allDay ? fmtDate(e.start, { weekday: 'long', day: 'numeric', month: 'long' }) + (e.end && fmtDate(e.end) !== fmtDate(isoDate(addDays(parseDate(e.start), 1))) ? ' – ' + fmtDate(isoDate(addDays(parseDate(e.end), -1))) : '') : `${fmtDate(isoDate(new Date(e.start)), { weekday: 'long', day: 'numeric', month: 'long' })}, ${evTime(e)}`;
      const s = sheet(e.title, `<div class="list">
        <div class="item"><span>🕒</span><div class="main"><span class="t">${esc(when)}</span></div></div>
        ${e.location ? `<div class="item"><span>📍</span><div class="main"><span class="t">${esc(e.location)}</span></div></div>` : ''}
        ${cal ? `<div class="item"><span style="color:${esc(cal.color || 'var(--accent)')}">●</span><div class="main"><span class="t">${esc(cal.name)}</span></div></div>` : ''}
        ${e.exam ? `<div class="item"><span>📝</span><div class="main"><span class="t">Aus „Stundenplan & Klausuren“</span></div></div>` : ''}
        ${e.notes ? `<div class="item"><span>🗒️</span><div class="main"><span class="t" style="white-space:pre-wrap;font-weight:400">${esc(e.notes)}</span></div></div>` : ''}
      </div>${e.href ? `<div class="btn-row"><button class="btn ghost" data-del>Termin löschen</button></div>` : ''}`);
      const del = s.el.querySelector('[data-del]');
      if (del) del.onclick = async () => {
        if (!(await confirmBox('Termin löschen?', `„${e.title}“ wird auch aus deinem Apple-Kalender gelöscht.`))) return;
        try { await callFunction('caldav', { action: 'delete', href: e.href }); s.close(); toast('Termin gelöscht'); invalidateEvents(); fetch(); }
        catch (err) { toast('Fehler: ' + err.message); }
      };
    }

    function openNew() {
      const cals = st.calendars.filter(c => c.href !== 'birthdays');
      if (!cals.length) { toast(st.error ? 'Kalender nicht erreichbar' : 'Kalender werden noch geladen…'); return; }
      const last = ls.get('dash:cal:lastcal', cals[0].href);
      const now = new Date(), h = Math.min(22, now.getHours() + 1);
      const s = sheet('Neuer Termin', `<form id="nf">
        <label class="f"><span>Titel</span><input name="title" required autofocus maxlength="200"></label>
        <label class="f"><span>Kalender</span><select name="cal">${cals.map(c => `<option value="${esc(c.href)}" ${c.href === last ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="check" style="margin-top:14px"><input type="checkbox" name="allDay"> Ganztägig</label>
        <div class="row"><label class="f"><span>Datum</span><input type="date" name="date" value="${st.day}" required></label><label class="f" data-ad><span>Bis (Datum)</span><input type="date" name="date2" value="${st.day}"></label></div>
        <div class="row" data-tm><label class="f"><span>Beginn</span><input type="time" name="t1" value="${pad(h)}:00"></label><label class="f"><span>Ende</span><input type="time" name="t2" value="${pad(Math.min(23, h + 1))}:00"></label></div>
        <label class="f"><span>Ort</span><input name="location" maxlength="200" placeholder="optional"></label>
        <label class="f"><span>Notizen</span><textarea name="notes" style="min-height:70px" placeholder="optional"></textarea></label>
        <p class="err hidden" id="nf-err"></p>
        <div class="btn-row"><button class="btn" id="nf-go">In Apple-Kalender speichern</button></div></form>`);
      const f = s.el.querySelector('#nf'), adBox = f.querySelector('[data-ad]'), tmBox = f.querySelector('[data-tm]');
      const sync = () => { const ad = f.allDay.checked; adBox.style.display = ad ? '' : 'none'; tmBox.style.display = ad ? 'none' : ''; };
      f.allDay.onchange = sync; sync();
      f.date.onchange = () => { if (f.date2.value < f.date.value) f.date2.value = f.date.value; };
      f.onsubmit = async ev => {
        ev.preventDefault();
        const err = s.el.querySelector('#nf-err'), btn = s.el.querySelector('#nf-go');
        const ad = f.allDay.checked;
        let start, end;
        if (ad) { start = f.date.value; end = isoDate(addDays(parseDate(f.date2.value >= f.date.value ? f.date2.value : f.date.value), 1)); }
        else {
          const [y, m, d] = f.date.value.split('-').map(Number), [h1, m1] = f.t1.value.split(':').map(Number), [h2, m2] = (f.t2.value || f.t1.value).split(':').map(Number);
          const s1 = new Date(y, m - 1, d, h1, m1), s2 = new Date(y, m - 1, d, h2, m2);
          if (s2 <= s1) s2.setDate(s2.getDate() + 1);
          start = s1.toISOString(); end = s2.toISOString();
        }
        btn.disabled = true; err.classList.add('hidden');
        try {
          await callFunction('caldav', { action: 'create', event: { calendar: f.cal.value, title: f.title.value.trim(), start, end, allDay: ad, location: f.location.value.trim(), notes: f.notes.value.trim() } });
          ls.set('dash:cal:lastcal', f.cal.value);
          s.close(); toast('Termin gespeichert'); invalidateEvents(); st.day = f.date.value; fetch();
        } catch (e) { err.textContent = navigator.onLine ? e.message : 'Offline – neue Termine gehen nur mit Internet.'; err.classList.remove('hidden'); btn.disabled = false; }
      };
    }

    const ac = new AbortController(), sig = { signal: ac.signal };
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tick) { toggleTodo(b.dataset.tick); return; }
      if (b.dataset.todo) { editTodo(b.dataset.todo); return; }
      if (b.dataset.lesson) { location.hash = '#/stundenplan'; return; }
      if (b.dataset.sub) { location.hash = '#/stundenplan?tab=vertretungen'; return; }
      if (b.dataset.fit) { location.hash = '#/fitness?d=' + b.dataset.fit; return; }
      if (b.dataset.view) { st.view = b.dataset.view; ls.set('dash:cal:view', st.view); fetch(); }
      else if (b.dataset.nav != null) {
        const n = +b.dataset.nav, d = parseDate(st.day);
        if (!n) st.day = today();
        else if (st.view === 'tag') st.day = isoDate(addDays(d, n));
        else if (st.view === 'woche') st.day = isoDate(addDays(d, 7 * n));
        else st.day = isoDate(new Date(d.getFullYear(), d.getMonth() + n, 1));
        fetch();
      }
      else if (b.dataset.day) { st.day = b.dataset.day; st.view = 'tag'; fetch(); }
      else if (b.dataset.ev) openEvent(b.dataset.ev);
      else if (b.hasAttribute('data-new')) openNew();
    }, sig);
    root.addEventListener('change', e => { if (e.target.matches('[data-lessons]')) { putDoc('cal_show_lessons', e.target.checked); paint(); } }, sig);
    const off = onChange(t => { if (['exams', 'todos', 'lessons', 'docs'].includes(t)) paint(); });
    const offHol = onHolidaysChange(paint);
    ensureHolidays();
    fetch();
    if (params.get('neu')) setTimeout(openNew, 400);
    return () => { alive = false; ac.abort(); off(); offHol(); };
  }
};

import { esc, isoDate, today, parseDate, addDays, startOfWeek, WD, MONTHS, fmtTime, fmtDate, ls, pad } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { loadEvents, eventsOn, invalidateEvents, cachedCalendars } from '../lib/calendar.js';
import { callFunction } from '../lib/supabase.js';
import { list, onChange } from '../lib/store.js';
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
    function fetch() {
      const [a, b] = range();
      st.loading = true; paint();
      loadEvents(a, b, r => { if (!alive) return; st.events = r.events || []; st.calendars = r.calendars || st.calendars; st.error = r.error || null; st.loading = !!r.fromCache && !r.error; paint(); });
    }
    const calColor = href => (st.calendars.find(c => c.href === href) || {}).color || 'var(--accent)';
    const examsAsEvents = () => list('exams').filter(e => e.date).map(e => ({ id: 'exam-' + e.id, exam: true, title: `${e.kind || 'Klausur'}: ${e.subject}`, start: e.date, end: isoDate(addDays(parseDate(e.date), 1)), allDay: true, location: e.room || '', notes: e.topic || '' }));
    const allEvents = () => [...st.events, ...examsAsEvents()];
    const evTime = e => e.allDay ? 'ganztägig' : `${fmtTime(e.start)}–${fmtTime(e.end)}`;
    const evColor = e => e.exam ? 'var(--bad)' : calColor(e.calendar);
    const isPast = e => { const en = e.allDay ? parseDate(e.end || e.start) : new Date(e.end || e.start); return en < new Date(); };
    const chip = e => `<button class="ev ${e.exam ? 'exam' : ''} ${isPast(e) ? 'past' : ''}" data-ev="${esc(e.id)}" style="--c:${evColor(e)}"><i class="cdot"></i><span class="ev-t">${esc(e.title)}</span><span class="ev-tm num">${e.allDay ? 'ganztägig' : fmtTime(e.start)}</span></button>`;

    function title() {
      const d = parseDate(st.day);
      if (st.view === 'tag') return fmtDate(st.day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      if (st.view === 'woche') { const s = startOfWeek(d), e = addDays(s, 6); return `${s.getDate()}. ${s.getMonth() !== e.getMonth() ? MONTHS[s.getMonth()].slice(0, 3) + ' ' : ''}– ${e.getDate()}. ${MONTHS[e.getMonth()]} ${e.getFullYear()}`; }
      return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    }

    function dayView() {
      const evs = eventsOn(allEvents(), st.day), ad = evs.filter(e => e.allDay), timed = evs.filter(e => !e.allDay);
      const H0 = 6, H1 = 24, PX = 48;
      const blocks = timed.map(e => {
        const s = new Date(e.start), en = new Date(e.end), base = parseDate(st.day);
        const top = Math.max(0, (s - base) / 36e5 - H0), bot = Math.min(H1 - H0, (en - base) / 36e5 - H0);
        return `<button class="tblock ${isPast(e) ? 'past' : ''} ${(bot - top) * PX < 44 ? 'short' : ''}" data-ev="${esc(e.id)}" style="top:${top * PX}px;height:${Math.max(22, (bot - top) * PX - 2)}px;--c:${evColor(e)}"><b><i class="cdot"></i>${esc(e.title)}</b><span class="num">${evTime(e)}${e.location ? ' · ' + esc(e.location) : ''}</span></button>`;
      }).join('');
      const nowLine = st.day === today() ? (() => { const n = new Date(), h = n.getHours() + n.getMinutes() / 60 - H0; return h >= 0 ? `<div class="now" style="top:${h * PX}px"><span class="num">${pad(n.getHours())}:${pad(n.getMinutes())}</span></div>` : ''; })() : '';
      return `${ad.length ? `<div class="allday">${ad.map(chip).join('')}</div>` : ''}
        <div class="timeline" style="height:${(H1 - H0) * PX}px">${Array.from({ length: H1 - H0 }, (_, i) => `<div class="hour" style="top:${i * PX}px"><span class="num">${pad(H0 + i)}:00</span></div><div class="half" style="top:${(i + .5) * PX}px"></div>`).join('')}${blocks}${nowLine}</div>
        ${!evs.length ? empty('Keine Termine an diesem Tag') : ''}`;
    }
    function weekView() {
      const s = startOfWeek(parseDate(st.day));
      return `<div class="week">${Array.from({ length: 7 }, (_, i) => {
        const d = isoDate(addDays(s, i)), evs = eventsOn(allEvents(), d);
        return `<div class="wday ${d === today() ? 'today' : ''}"><button class="wday-h" data-day="${d}"><span>${WD[i]}</span> <b class="num">${parseDate(d).getDate()}</b></button>
          <div class="wday-evs">${evs.length ? evs.map(e => `<button class="wev ${isPast(e) ? 'past' : ''}" data-ev="${esc(e.id)}" style="--c:${evColor(e)}"><span class="tt"><i class="cdot"></i>${esc(e.title)}</span><span class="tm num">${e.allDay ? 'ganztägig' : fmtTime(e.start)}</span></button>`).join('') : '<span class="none">–</span>'}</div></div>`;
      }).join('')}</div>`;
    }
    function monthView() {
      const [a] = range(), m = parseDate(st.day).getMonth(), evs = allEvents();
      return `<div class="month"><div class="mhead">${WD.map(w => `<span>${w}</span>`).join('')}</div><div class="mgrid">${Array.from({ length: 42 }, (_, i) => {
        const dd = addDays(parseDate(a), i), d = isoDate(dd), on = eventsOn(evs, d);
        return `<button class="mcell ${dd.getMonth() !== m ? 'out' : ''} ${d === today() ? 'today' : ''}" data-day="${d}"><span class="dn num">${dd.getDate()}</span>
          <span class="mevs">${on.slice(0, 3).map(e => `<i class="${isPast(e) ? 'past' : ''}" style="--c:${evColor(e)}"><u class="cdot"></u>${esc(e.title)}</i>`).join('')}${on.length > 3 ? `<em>+${on.length - 3}</em>` : ''}</span>
          <span class="dots">${on.slice(0, 4).map(e => '<i></i>').join('')}</span></button>`;
      }).join('')}</div></div>`;
    }

    function paint() {
      if (!alive) return;
      root.innerHTML = `<div class="cal">
        <div class="cal-bar">
          <div class="seg">${[['tag', 'Tag'], ['woche', 'Woche'], ['monat', 'Monat']].map(([k, n]) => `<button data-view="${k}" class="${st.view === k ? 'on' : ''}">${n}</button>`).join('')}</div>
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
        ${cal ? `<div class="item"><span style="color:${cal.color || 'var(--accent)'}">●</span><div class="main"><span class="t">${esc(cal.name)}</span></div></div>` : ''}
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

    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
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
    });
    const off = onChange(t => { if (t === 'exams') paint(); });
    fetch();
    if (params.get('neu')) setTimeout(openNew, 400);
    return () => { alive = false; off(); };
  }
};

import { esc, today, isoDate, addDays, fmtTime, fmtDate, wdIndex, daysBetween, WD } from '../lib/util.js';
import { empty, toast } from '../lib/ui.js';
import { list, getDoc, onChange } from '../lib/store.js';
import { loadEvents, eventsOn } from '../lib/calendar.js';
import { loadWeather, getPlace, setPlace, searchPlace, locate, wmo } from '../lib/weather.js';
import { publishWidgetData } from '../lib/summary.js';
import { subjectColor } from '../lib/subjects.js';
import { todoRow, toggleTodo, editTodo, sortTodos } from './todos.js';
import { upcomingExams, editExam, lessonsOn, periodTimes } from './schedule.js';
import { habitsActive, habitRow, toggleHabit, isDone, questionFor } from './habits.js';
import { finBalance } from './finanzen.js';
import './home.css';

const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Gute Nacht'; };
const eur = v => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).format(v);
const atTime = (day, hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); const d = new Date(day + 'T00:00:00'); d.setHours(h || 0, m || 0, 0, 0); return d; };
const examIn = n => n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`;

// Einstiegs-Animation nur beim allerersten Aufbau der Seite (nicht bei jedem Daten-Update)
let introDone = false;

export default {
  id: 'heute', title: 'Heute', icon: '🏠',
  mount(root) {
    let events = [], calColors = {}, evErr = null, evLoading = true, weather = null, wErr = null, alive = true;
    let introStart = 0, introTimer = 0;
    const td = today(), tomorrow = isoDate(addDays(new Date(), 1));

    /* ---------- Kopf: Begrüßung + Wetter-Pille ---------- */
    function weatherPill() {
      const p = getPlace();
      if (!p) return '';
      if (!weather) return `<span class="hm-wpill muted">${wErr ? 'Wetter nicht verfügbar' : 'Wetter lädt…'}</span>`;
      const c = weather.current, [ic, tx] = wmo(c.weather_code, !c.is_day);
      return `<span class="hm-wpill" title="${esc(p.name)}"><span class="hm-wpill-ic">${ic}</span><b class="num">${Math.round(c.temperature_2m)}°</b><span class="hm-wpill-tx">${esc(tx)}</span></span>`;
    }
    function head() {
      return `<div class="hm-head"><p class="hm-greet"><span>${greet()}</span><span class="hm-date"> · ${esc(fmtDate(td, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></p>${weatherPill()}</div>`;
    }

    /* ---------- Kennzahlen (nur groß) ---------- */
    function kpis() {
      const open = list('todos').filter(t => !t.done && t.due);
      const due = open.filter(t => t.due <= td).length, over = open.filter(t => t.due < td).length, tm = open.filter(t => t.due === tomorrow).length;
      const ex = upcomingExams()[0], n = ex ? daysBetween(td, ex.date) : null;
      const abi = getDoc('abi_summary'), bal = finBalance(getDoc('finanzen'));
      const abiNote = abi?.note != null ? String(abi.note.toFixed ? abi.note.toFixed(1) : abi.note).replace('.', ',') : null;
      const tile = (i, href, label, value, cap, extra = '') => `<a class="hm-kpi${extra}" href="${href}" style="--i:${i}"><span class="hm-kpi-l">${label}</span><b class="hm-kpi-v num">${value}</b><span class="hm-kpi-c">${cap}</span></a>`;
      return `<section class="hm-kpis rich-only" aria-label="Überblick">
        ${tile(1, '#/todos', 'Heute fällig', due, `${over ? `<span class="hm-badge">${over} überfällig</span>` : ''}<span>${tm ? `morgen ${tm} weitere` : due ? 'offene To-dos' : 'alles erledigt'}</span>`, ' hero')}
        ${ex ? tile(2, '#/stundenplan?tab=klausuren', 'Nächste Klausur', n === 0 ? 'Heute' : n === 1 ? 'Morgen' : `${n}<small> Tage</small>`, `${esc(ex.subject || ex.kind || 'Klausur')} · ${esc(fmtDate(ex.date))}`)
          : `<button class="hm-kpi" data-newexam style="--i:2"><span class="hm-kpi-l">Nächste Klausur</span><b class="hm-kpi-v">–</b><span class="hm-kpi-c">Klausur eintragen</span></button>`}
        ${tile(3, '#/abi', 'Abi-Schnitt', abiNote ?? '–', abi?.punkte != null ? `${abi.punkte} Punkte` : 'noch keine Noten')}
        ${tile(4, '#/finanzen', 'Kontostand', bal != null ? esc(eur(bal)) : '–', bal != null ? 'Bank und bar' : 'nicht eingerichtet')}
      </section>`;
    }

    /* ---------- Timeline: Termine + Unterricht heute (nur groß) ---------- */
    function timelineItems() {
      const items = eventsOn(events, td).map(e => ({
        allDay: !!e.allDay, s: e.allDay ? null : new Date(e.start), e: e.allDay ? null : new Date(e.end),
        title: e.title, sub: e.location || '', color: e.color || calColors[e.calendar] || '', href: `#/kalender?v=tag&d=${td}`
      }));
      const wd = wdIndex(new Date()), T = periodTimes();
      if (wd < 5) for (const l of lessonsOn(wd)) {
        const a = T[l.period - 1], b = T[l.period - 1 + (l.len || 1) - 1] || a;
        if (!a) continue;
        items.push({ allDay: false, s: atTime(td, a[0]), e: atTime(td, b[1]), title: l.subject || 'Unterricht', sub: [`${l.period}. Stunde`, l.room].filter(Boolean).join(' · '), color: subjectColor(l.subject), href: '#/stundenplan' });
      }
      return items.sort((x, y) => (y.allDay - x.allDay) || (x.s - y.s));
    }
    function timelineCard() {
      const items = timelineItems(), now = new Date(), timed = items.filter(x => !x.allDay);
      const inRange = timed.length && now >= timed[0].s && now <= Math.max(...timed.map(x => +x.e));
      let nowDone = !inRange;
      const nowLine = `<div class="hm-now-line" aria-label="Jetzt"><span class="hm-now-dot"></span><span class="num">${fmtTime(now)}</span><i></i></div>`;
      const rows = items.map(x => {
        let pre = '';
        if (!nowDone && !x.allDay && x.s > now) { pre = nowLine; nowDone = true; }
        const st = x.allDay ? '' : x.e <= now ? ' past' : x.s <= now ? ' current' : '';
        return `${pre}<a class="hm-tl-row${st}" href="${x.href}"><span class="hm-tl-time num">${x.allDay ? 'ganztägig' : `${fmtTime(x.s)}<i>${fmtTime(x.e)}</i>`}</span>
          <span class="hm-pill">${x.color ? `<i class="hm-dot" style="background:${esc(x.color)}"></i>` : ''}<span class="t">${esc(x.title)}</span>${x.sub ? `<span class="s">${esc(x.sub)}</span>` : ''}</span></a>`;
      }).join('') + (nowDone ? '' : nowLine);
      return `<div class="card hm-timeline rich-only" style="--i:5"><div class="card-h"><h2>Heute</h2><a href="#/kalender?v=tag&d=${td}">Kalender</a></div>
        ${evErr && !events.length ? `<p class="small">${esc(evErr)}</p>` : ''}
        <div class="hm-tl">${items.length ? rows : evLoading && !events.length ? '<p class="small">Lädt…</p>' : empty('Heute keine Termine und kein Unterricht')}</div></div>`;
    }

    /* ---------- Termine heute (nur iPhone) ---------- */
    function eventsCompact() {
      const now = Date.now(), tdE = eventsOn(events, td), rest = tdE.filter(e => e.allDay || Date.parse(e.end) > now);
      const row = e => `<a class="item" href="#/kalender?v=tag&d=${td}"><span class="hm-time num">${e.allDay ? 'ganztägig' : fmtTime(e.start)}</span><span class="main"><span class="t">${esc(e.title)}</span>${e.location ? `<span class="s">${esc(e.location)}</span>` : ''}</span></a>`;
      return `<div class="card hm-events compact-only"><div class="card-h"><h2>Termine heute</h2><a href="#/kalender">Kalender</a></div>
        ${evErr && !events.length ? `<p class="small">${esc(evErr)}</p>` : ''}
        <div class="list">${rest.slice(0, 3).map(row).join('') || (evLoading && !events.length ? '<p class="small">Lädt…</p>' : empty(tdE.length ? 'Für heute ist nichts mehr geplant' : 'Heute keine Termine'))}</div></div>`;
    }
    function examLineCompact() {
      const e = upcomingExams()[0];
      if (!e) return `<button class="hm-line compact-only" data-newexam><span class="muted">Nächste Klausur</span><span>Keine eingetragen</span></button>`;
      return `<a class="hm-line compact-only" href="#/stundenplan?tab=klausuren"><span class="muted">Nächste Klausur</span><span><b>${esc(e.subject || e.kind || 'Klausur')}</b> ${examIn(daysBetween(td, e.date))}</span></a>`;
    }

    /* ---------- Rechte Spalte ---------- */
    function todosCard() {
      const open = sortTodos(list('todos').filter(t => !t.done && t.due && t.due <= tomorrow));
      const noDate = list('todos').filter(t => !t.done && !t.due).length;
      return `<div class="card hm-todos" style="--i:6"><div class="card-h"><h2>Fällige To-dos</h2><a href="#/todos">Alle</a></div>
        <div class="list">${open.slice(0, 8).map(todoRow).join('') || empty('Nichts fällig', noDate ? `${noDate} offene ohne Datum` : '')}</div>
        <div class="btn-row"><button class="btn ghost" data-newtodo>+ To-do</button></div></div>`;
    }
    function habitsCard() {
      const H = habitsActive(), done = H.filter(h => isDone(h.id, td)).length, j = list('journal').find(x => x.id === td);
      const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6));
      const bars = days.map((d, i) => {
        const day = isoDate(d), c = H.filter(h => isDone(h.id, day)).length, pct = H.length ? Math.round(c / H.length * 100) : 0;
        return `<div class="hm-bar${i === 6 ? ' on' : ''}" title="${esc(fmtDate(day))}: ${c} / ${H.length}"><span><i style="height:${Math.max(pct, 4)}%"></i></span><em>${WD[wdIndex(d)]}</em></div>`;
      }).join('');
      return `<div class="card hm-habits rich-only" style="--i:7"><div class="card-h"><h2>Habits</h2><span class="small num">${done} / ${H.length} heute</span></div>
        ${H.length ? `<div class="hm-bars" aria-hidden="true">${bars}</div>` : ''}
        <div class="list">${H.map(h => habitRow(h, td)).join('') || empty('Noch keine Habits', '')}</div>
        <a class="item" href="#/habits"><span class="hb-em">📔</span><span class="main"><span class="t">${j && (j.rating || j.text || j.answer) ? `Tagebuch${j.rating ? ' · ' + j.rating + '/10' : ''}` : 'Tagebuch schreiben'}</span><span class="s">${esc(questionFor(td))}</span></span><span>›</span></a></div>`;
    }
    function tomorrowCard() {
      const tmE = eventsOn(events, tomorrow);
      if (!tmE.length) return '';
      return `<div class="card hm-tomorrow rich-only" style="--i:8"><div class="card-h"><h2>Morgen</h2><a href="#/kalender?v=tag&d=${tomorrow}">Ansehen</a></div>
        <div class="list">${tmE.slice(0, 4).map(e => `<a class="item" href="#/kalender?v=tag&d=${tomorrow}"><span class="hm-time num">${e.allDay ? 'ganztägig' : fmtTime(e.start)}</span><span class="main"><span class="t">${esc(e.title)}</span></span></a>`).join('')}</div></div>`;
    }
    function weatherCard() {
      const p = getPlace();
      // Ohne Ort auch auf dem iPhone zeigen, damit man ihn einrichten kann
      if (!p) return `<div class="card hm-weather" style="--i:9"><div class="card-h"><h2>Wetter</h2></div><p class="muted">Für welchen Ort soll ich das Wetter zeigen?</p>
        <div class="row"><input id="w-q" placeholder="Ort suchen, z. B. München"><button class="btn" style="flex:none" data-wsearch>Suchen</button></div>
        <div id="w-res" class="list"></div><div class="btn-row"><button class="btn ghost" data-wloc>Meinen Standort verwenden</button></div></div>`;
      if (!weather) return `<div class="card hm-weather rich-only" style="--i:9"><div class="card-h"><h2>Wetter</h2><span class="small">${esc(p.name)}</span></div><p class="muted">${wErr ? esc(wErr) : 'Lädt…'}</p></div>`;
      const c = weather.current, [ic, tx] = wmo(c.weather_code, !c.is_day), d = weather.daily;
      // aktuelle Stunde am Ort (aus Gerätezeit + Zeitzonen-Versatz des Ortes)
      const placeNow = new Date(Date.now() + (weather.utc_offset_seconds || 0) * 1000).toISOString().slice(0, 13);
      const nowH = Math.max(0, weather.hourly.time.findIndex(t => t.slice(0, 13) >= placeNow));
      const hours = weather.hourly.time.slice(nowH, nowH + 12).map((t, i) => { const k = nowH + i, pp = weather.hourly.precipitation_probability[k]; return `<div class="hm-h"><span>${t.slice(11, 13)}</span><b>${wmo(weather.hourly.weather_code[k], !weather.hourly.is_day[k])[0]}</b><span class="num">${Math.round(weather.hourly.temperature_2m[k])}°</span><em>${pp >= 20 ? pp + '%' : ''}</em></div>`; }).join('');
      return `<div class="card hm-weather rich-only" style="--i:9"><div class="card-h"><h2>Wetter</h2><button class="link" data-wchange>${esc(p.name)} ändern</button></div>
        <div class="hm-wnow"><span class="hm-ic">${ic}</span><div><div class="hm-temp num">${Math.round(c.temperature_2m)}°</div><div class="small">${esc(tx)} · gefühlt ${Math.round(c.apparent_temperature)}°</div></div>
        <div class="hm-wmeta small num">${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}°<br>Regen ${d.precipitation_probability_max[0] ?? 0}%<br>Wind ${Math.round(c.wind_speed_10m)} km/h</div></div>
        <div class="hm-hours">${hours}</div>
        <div class="hm-days">${d.time.slice(1, 5).map((t, i) => `<div><span>${esc(fmtDate(t, { weekday: 'short' }))}</span><b>${wmo(d.weather_code[i + 1])[0]}</b><span class="num">${Math.round(d.temperature_2m_max[i + 1])}° <i>${Math.round(d.temperature_2m_min[i + 1])}°</i></span></div>`).join('')}</div></div>`;
    }

    function paint() {
      if (!alive) return;
      const intro = !introDone;
      if (intro && !introStart) {
        introStart = performance.now();
        introTimer = setTimeout(() => { introDone = true; root.querySelector('.hm')?.classList.remove('hm-intro'); }, 900);
      }
      // Neu-Aufbau während der Animation: negative Verzögerung, damit sie nicht von vorn beginnt
      const el = intro ? Math.round(performance.now() - introStart) : 0;
      root.innerHTML = `<div class="hm${intro ? ' hm-intro' : ''}" style="--el:${el}ms">
        <div style="--i:0">${head()}</div>
        ${kpis()}
        <div class="hm-cols">
          <div class="hm-main">${timelineCard()}${eventsCompact()}</div>
          <div class="hm-side">${todosCard()}${examLineCompact()}${habitsCard()}${tomorrowCard()}${weatherCard()}</div>
        </div></div>`;
    }
    async function wSearch() {
      const q = root.querySelector('#w-q')?.value.trim(); if (!q) return;
      try {
        const r = await searchPlace(q);
        root.querySelector('#w-res').innerHTML = r.map((p, i) => `<button class="item" data-wpick="${i}"><span class="main"><span class="t">${esc(p.name)}</span><span class="s">${esc(p.region)}</span></span></button>`).join('') || empty('Nichts gefunden');
        root.querySelectorAll('[data-wpick]').forEach(b => b.onclick = () => { setPlace(r[+b.dataset.wpick]); getWeather(); });
      } catch { toast('Suche nicht möglich (offline?)'); }
    }
    async function getWeather() {
      const p = getPlace(); if (!p) { paint(); return; }
      try { weather = await loadWeather(p); wErr = null; } catch (e) { wErr = e.message; }
      paint();
    }
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tick) toggleTodo(b.dataset.tick);
      else if (b.dataset.edit) editTodo(b.dataset.edit);
      else if (b.dataset.habit) toggleHabit(b.dataset.habit, b.dataset.hday);
      else if (b.dataset.exam) editExam(b.dataset.exam);
      else if (b.hasAttribute('data-newtodo')) editTodo(null, { due: td });
      else if (b.hasAttribute('data-newexam')) editExam(null);
      else if (b.hasAttribute('data-wsearch')) wSearch();
      else if (b.hasAttribute('data-wloc')) { try { setPlace(await locate()); getWeather(); } catch (err) { toast(err.message); } }
      else if (b.hasAttribute('data-wchange')) { setPlace(null); weather = null; paint(); }
    });
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'w-q') wSearch(); });

    paint();
    getWeather();
    loadEvents(td, isoDate(addDays(new Date(), 7)), r => {
      if (!alive) return;
      events = r.events || []; evErr = r.error || null; evLoading = !!r.fromCache;
      calColors = Object.fromEntries((r.calendars || []).map(c => [c.href, c.color]));
      paint(); publishWidgetData(events);
    });
    const off = onChange(t => { if (t !== '_status' && !root.querySelector('#w-q:focus')) { paint(); publishWidgetData(events); } });
    // „Jetzt“-Linie und vergangene Einträge jede Minute nachziehen
    const tick = setInterval(() => { if (!root.querySelector('input:focus')) paint(); }, 60000);
    return () => { alive = false; off(); clearInterval(tick); clearTimeout(introTimer); if (introStart) introDone = true; };
  }
};

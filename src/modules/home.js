import { esc, today, isoDate, addDays, fmtTime, fmtDate, wdIndex, daysBetween } from '../lib/util.js';
import { empty, toast } from '../lib/ui.js';
import { list, getDoc, onChange } from '../lib/store.js';
import { loadEvents, eventsOn } from '../lib/calendar.js';
import { loadWeather, getPlace, setPlace, searchPlace, locate, wmo } from '../lib/weather.js';
import { publishWidgetData } from '../lib/summary.js';
import { todoRow, toggleTodo, editTodo, sortTodos } from './todos.js';
import { upcomingExams, examLine, editExam, lessonsOn, periodTimes } from './schedule.js';
import { habitsActive, habitRow, toggleHabit, isDone, questionFor } from './habits.js';
import { finBalance } from './finanzen.js';
import './home.css';

const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Gute Nacht'; };
const eur = v => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(v);

export default {
  id: 'heute', title: 'Heute', icon: '🏠',
  mount(root) {
    let events = [], evErr = null, evLoading = true, weather = null, wErr = null, alive = true;
    const td = today(), tomorrow = isoDate(addDays(new Date(), 1));

    function weatherCard() {
      const p = getPlace();
      if (!p) return `<div class="card hm-weather"><div class="card-h"><h2>Wetter</h2></div><p class="muted">Für welchen Ort soll ich das Wetter zeigen?</p>
        <div class="row"><input id="w-q" placeholder="Ort suchen, z. B. München"><button class="btn" style="flex:none" data-wsearch>Suchen</button></div>
        <div id="w-res" class="list"></div><div class="btn-row"><button class="btn ghost" data-wloc>📍 Meinen Standort verwenden</button></div></div>`;
      if (!weather) return `<div class="card hm-weather"><div class="card-h"><h2>Wetter · ${esc(p.name)}</h2></div><p class="muted">${wErr ? esc(wErr) : 'Lädt…'}</p></div>`;
      const c = weather.current, [ic, tx] = wmo(c.weather_code, !c.is_day), d = weather.daily;
      // aktuelle Stunde am Ort (aus Gerätezeit + Zeitzonen-Versatz des Ortes)
      const placeNow = new Date(Date.now() + (weather.utc_offset_seconds || 0) * 1000).toISOString().slice(0, 13);
      const nowH = weather.hourly.time.findIndex(t => t.slice(0, 13) >= placeNow);
      const hours = weather.hourly.time.slice(Math.max(0, nowH), Math.max(0, nowH) + 12).map((t, i) => { const k = Math.max(0, nowH) + i; return `<div class="hm-h"><span>${t.slice(11, 13)}</span><b>${wmo(weather.hourly.weather_code[k], !weather.hourly.is_day[k])[0]}</b><span>${Math.round(weather.hourly.temperature_2m[k])}°</span>${weather.hourly.precipitation_probability[k] >= 20 ? `<em>${weather.hourly.precipitation_probability[k]}%</em>` : '<em></em>'}</div>`; }).join('');
      return `<div class="card hm-weather"><div class="card-h"><h2>Wetter · ${esc(p.name)}</h2><button class="link" data-wchange>Ort ändern</button></div>
        <div class="hm-now"><span class="hm-ic">${ic}</span><div><div class="hm-temp">${Math.round(c.temperature_2m)}°</div><div class="muted">${esc(tx)} · gefühlt ${Math.round(c.apparent_temperature)}°</div>
        <div class="small">Heute ${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}° · Regen ${d.precipitation_probability_max[0] ?? 0}% · Wind ${Math.round(c.wind_speed_10m)} km/h</div></div></div>
        <div class="hm-hours">${hours}</div>
        <div class="hm-days">${d.time.slice(1, 5).map((t, i) => `<div><span>${esc(fmtDate(t, { weekday: 'short' }))}</span><b>${wmo(d.weather_code[i + 1])[0]}</b><span>${Math.round(d.temperature_2m_max[i + 1])}° <i>${Math.round(d.temperature_2m_min[i + 1])}°</i></span></div>`).join('')}</div></div>`;
    }
    function eventsCard() {
      const tdE = eventsOn(events, td), tmE = eventsOn(events, tomorrow);
      const row = e => `<a class="item" href="#/kalender?v=tag&d=${td}"><span class="hm-time">${e.allDay ? 'ganztägig' : fmtTime(e.start)}</span><span class="main"><span class="t">${esc(e.title)}</span>${e.location ? `<span class="s">📍 ${esc(e.location)}</span>` : ''}</span></a>`;
      const now = Date.now(), restToday = tdE.filter(e => e.allDay || Date.parse(e.end) > now);
      return `<div class="card"><div class="card-h"><h2>Termine heute</h2><a href="#/kalender">Kalender</a></div>
        ${evErr && !events.length ? `<p class="small">⚠️ ${esc(evErr)}</p>` : ''}
        <div class="list">${restToday.map(row).join('') || (evLoading && !events.length ? '<p class="small">Lädt…</p>' : empty(tdE.length ? 'Für heute ist nichts mehr geplant' : 'Heute keine Termine'))}</div>
        ${tmE.length ? `<div class="section-title" style="margin-top:12px">Morgen</div><div class="list">${tmE.slice(0, 4).map(row).join('')}</div>` : ''}</div>`;
    }
    function todosCard() {
      const open = sortTodos(list('todos').filter(t => !t.done && t.due && t.due <= tomorrow));
      const noDate = list('todos').filter(t => !t.done && !t.due).length;
      return `<div class="card"><div class="card-h"><h2>Fällige To-dos</h2><a href="#/todos">Alle</a></div>
        <div class="list">${open.slice(0, 8).map(todoRow).join('') || empty('Nichts fällig 🎉', noDate ? `${noDate} offene ohne Datum` : '')}</div>
        <div class="btn-row"><button class="btn ghost" data-newtodo>+ To-do</button></div></div>`;
    }
    function examCard() {
      const up = upcomingExams();
      if (!up.length) return `<div class="card"><div class="card-h"><h2>Nächste Klausur</h2><a href="#/stundenplan?tab=klausuren">Klausuren</a></div>${empty('Keine Klausur eingetragen')}<div class="btn-row"><button class="btn ghost" data-newexam>+ Klausur</button></div></div>`;
      const e = up[0], n = daysBetween(td, e.date);
      return `<div class="card hm-exam"><div class="card-h"><h2>Nächste Klausur</h2><a href="#/stundenplan?tab=klausuren">Alle</a></div>
        <div class="hm-count"><b>${n === 0 ? 'Heute' : n === 1 ? 'Morgen' : n}</b>${n > 1 ? '<span>Tage</span>' : ''}</div>
        <div class="list">${examLine(e)}${up.slice(1, 3).map(examLine).join('')}</div></div>`;
    }
    function habitsCard() {
      const H = habitsActive(), done = H.filter(h => isDone(h.id, td)).length, j = list('journal').find(x => x.id === td);
      return `<div class="card"><div class="card-h"><h2>Habits heute</h2><span class="small">${done} / ${H.length}</span></div>
        ${H.length ? `<div class="hm-prog"><i style="width:${H.length ? done / H.length * 100 : 0}%"></i></div>` : ''}
        <div class="list">${H.map(h => habitRow(h, td)).join('') || empty('Noch keine Habits', '')}</div>
        <a class="item" href="#/habits"><span class="hb-em">📔</span><span class="main"><span class="t">${j && (j.rating || j.text || j.answer) ? `Tagebuch${j.rating ? ' · ' + j.rating + '/10' : ''}` : 'Tagebuch schreiben'}</span><span class="s">${esc(questionFor(td))}</span></span><span>›</span></a></div>`;
    }
    function scheduleCard() {
      const wd = wdIndex(new Date()), ls_ = wd < 5 ? lessonsOn(wd) : [], T = periodTimes();
      if (!ls_.length) return '';
      return `<div class="card"><div class="card-h"><h2>Stundenplan heute</h2><a href="#/stundenplan">Plan</a></div><div class="hm-lessons">${ls_.map(l => `<span class="chip"><b>${l.period}.</b> ${esc(l.subject)}${l.room ? ' · ' + esc(l.room) : ''}</span>`).join('')}</div>
        <p class="small" style="margin-top:8px">${T[ls_[0].period - 1]?.[0] || ''} – ${T[ls_[ls_.length - 1].period - 1 + (ls_[ls_.length - 1].len || 1) - 1]?.[1] || ''}</p></div>`;
    }
    function statsCard() {
      const abi = getDoc('abi_summary'), fin = getDoc('finanzen'), bal = finBalance(fin);
      if (!abi && bal == null) return '';
      return `<div class="card hm-stats">${abi ? `<a href="#/abi"><span class="small">Abi-Schnitt</span><b>${abi.note != null ? String(abi.note.toFixed ? abi.note.toFixed(1) : abi.note).replace('.', ',') : '–'}</b><span class="small">${abi.punkte != null ? abi.punkte + ' Punkte' : ''}${abi.schnittPunkte != null ? ' · Ø ' + String(abi.schnittPunkte).replace('.', ',') + ' P' : ''}</span></a>` : ''}
        ${bal != null ? `<a href="#/finanzen"><span class="small">Kontostand</span><b class="num">${esc(eur(bal))}</b><span class="small">Bank + Bar</span></a>` : ''}</div>`;
    }
    function paint() {
      if (!alive) return;
      root.innerHTML = `<div class="hm-hello"><h2>${greet()}!</h2><p class="muted">${esc(fmtDate(td, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p></div>
        <div class="hm-grid">${eventsCard()}${todosCard()}${examCard()}${habitsCard()}${weatherCard()}${scheduleCard()}${statsCard()}</div>`;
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
    loadEvents(td, isoDate(addDays(new Date(), 7)), r => { if (!alive) return; events = r.events || []; evErr = r.error || null; evLoading = !!r.fromCache; paint(); publishWidgetData(events); });
    const off = onChange(t => { if (t !== '_status' && !root.querySelector('#w-q:focus')) { paint(); publishWidgetData(events); } });
    return () => { alive = false; off(); };
  }
};

import { esc, today, isoDate, addDays, fmtTime, fmtDate, wdIndex, daysBetween, WD, compactMQ, safeImg } from '../lib/util.js';
import { empty, toast } from '../lib/ui.js';
import { list, get, getDoc, putDoc, onChange, whenIdle } from '../lib/store.js';
import { eventsBetween, allCalendars, eventsOn, colorVars, LESSON_VARS, examCat, examColor, examTitle } from '../lib/calendar.js';
import { isSchoolFree, ensureHolidays, onHolidaysChange } from '../lib/holidays.js';
import { loadWeather, peekWeather, getPlace, setPlace, searchPlace, locate, wmo } from '../lib/weather.js';
import { todoRow, toggleTodo, editTodo, sortTodos } from './todos.js';
import { upcomingExams, editExam, lessonsOn, periodTimes } from './schedule.js';
import { vData, myCodes, entries as vEntries, kindOf, KIND, hours as vHours } from '../lib/vertretung.js';
import { habitsActive, habitRow, toggleHabit, isDone, journalQ, hasJournal } from './habits.js';
import { MASK, balanceHidden, toggleBalance, eyeIcon, eyeLabel } from '../lib/balance-eye.js';
import { finBalance } from '../lib/finance.js';
import { fitState } from '../lib/fitness-data.js';
import { nextTraining, daySlot, weekInfo } from '../lib/fitness.js';
import * as news from '../lib/news.js';
import './news.css';
import { MODULES } from './index.js';
import { ICONS, NAV_LABELS } from '../lib/nav.js';
import './zukunft.css'; // Fortschrittsbalken in den Widgets
import './home.css';

const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Gute Nacht'; };
/** Jede Ziffer einzeln, damit Loft sie als Klappzahlen zeigen kann (.z = führende Null, nur dort sichtbar) */
const digits = n => `${n < 10 ? '<span class="fd z" aria-hidden="true">0</span>' : ''}${[...String(n)].map(c => `<span class="fd">${c}</span>`).join('')}`;
const eur = v => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 }).format(v);
const atTime = (day, hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); const d = new Date(day + 'T00:00:00'); d.setHours(h || 0, m || 0, 0, 0); return d; };
const examIn = n => n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`;

// Einstiegs-Animation nur beim allerersten Aufbau der Seite (nicht bei jedem Daten-Update)
let introDone = false;

/* ---------- Widgets: Reihenfolge und Sichtbarkeit (pro Gerätetyp, wird synchronisiert) ---------- */
export const WIDGETS = {
  kpis: { name: 'Kennzahlen', size: 'l' },
  timeline: { name: 'Zeitleiste heute', size: 'm' },
  events: { name: 'Termine heute' },
  todos: { name: 'Fällige To-dos' },
  exam: { name: 'Nächste Klausur' },
  vertretung: { name: 'Vertretungen heute' },
  habits: { name: 'Habits & Journal' },
  tomorrow: { name: 'Morgen' },
  weather: { name: 'Wetter' },
  zukunft: { name: 'Zukunft' },
  fitness: { name: 'Fitness' },
  news: { name: 'News' },
  module: { name: 'Alle Bereiche (Kacheln)', size: 'l' },
};
const DEFAULTS = {
  rich: { order: ['kpis', 'vertretung', 'timeline', 'todos', 'habits', 'fitness', 'zukunft', 'tomorrow', 'news', 'weather'], hidden: ['events', 'exam'] },
  compact: { order: ['events', 'vertretung', 'todos', 'exam', 'fitness', 'zukunft', 'news', 'weather'], hidden: ['kpis', 'timeline', 'habits', 'tomorrow', 'module'] },
};
const mode = () => compactMQ.matches ? 'compact' : 'rich';
function getLayout(m) {
  const saved = (getDoc('home_layout') || {})[m] || DEFAULTS[m];
  const ids = Object.keys(WIDGETS);
  const order = (saved.order || []).filter(id => ids.includes(id));
  const hidden = ids.filter(id => !order.includes(id));
  return { order, hidden, sizes: saved.sizes || {} };
}
const SIZES = { s: ['Klein', 1], m: ['Mittel', 2], l: ['Groß', 'full'] };
const sizeOf = (L, id) => (SIZES[L.sizes[id]] ? L.sizes[id] : WIDGETS[id].size || 's');
function saveLayout(m, order, sizes = getLayout(m).sizes) {
  const all = { ...(getDoc('home_layout') || {}) };
  all[m] = { order, hidden: Object.keys(WIDGETS).filter(id => !order.includes(id)), sizes };
  putDoc('home_layout', all);
}
// Neue Widgets landen einmalig am Ende eines bereits gespeicherten Layouts (danach entscheidet der Nutzer)
function addNewWidgets() {
  const all = getDoc('home_layout'); if (!all) return;
  const seen = all.seen || [];
  const NEW = [['zukunft', ['rich', 'compact']], ['fitness', ['rich', 'compact']], ['news', ['rich', 'compact']]].filter(([id]) => !seen.includes(id));
  if (!NEW.length) return;
  const next = { ...all, seen: [...seen, ...NEW.map(([id]) => id)] };
  for (const [id, modes] of NEW) for (const m of modes) if (all[m] && !(next[m].order || []).includes(id)) next[m] = { ...next[m], order: [...(next[m].order || []), id] };
  putDoc('home_layout', next);
}
function resetLayout(m) {
  const all = { ...(getDoc('home_layout') || {}) }; delete all[m];
  putDoc('home_layout', all);
}

export default {
  id: 'heute', title: 'Heute', icon: '🏠',
  mount(root) {
    let events = [], calColors = {}, calNames = {}, weather = peekWeather(getPlace()), wErr = null, alive = true;
    let introStart = 0, introTimer = 0, editing = false, dragging = null;
    const td = today(), tomorrow = isoDate(addDays(new Date(), 1));
    addNewWidgets();

    /* ---------- Kopf: Begrüßung + Wetter-Pille ---------- */
    function weatherPill() {
      const p = getPlace();
      if (!p) return '';
      if (!weather) return `<span class="hm-wpill muted">${wErr ? 'Wetter nicht verfügbar' : 'Wetter lädt…'}</span>`;
      const c = weather.current, [ic, tx] = wmo(c.weather_code, !c.is_day);
      return `<span class="hm-wpill" title="${esc(p.name)}"><span class="hm-wpill-ic">${ic}</span><b class="num">${Math.round(c.temperature_2m)}°</b><span class="hm-wpill-tx">${esc(tx)}</span></span>`;
    }
    const DOTS = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
    function head() {
      if (editing) return `<div class="hm-head hm-edit-bar"><div><p class="hm-greet"><span>Startseite anpassen</span></p><p class="small">${mode() === 'rich' ? 'Ziehen zum Verschieben, unten rechts die Größe ändern, − zum Entfernen' : 'Ziehen zum Verschieben, − zum Entfernen'}</p></div>
        <div class="hm-edit-acts"><button class="btn ghost small" data-wreset>Zurücksetzen</button><button class="btn small" data-wdone>Fertig</button></div></div>`;
      return `<div class="hm-head"><p class="hm-greet"><span>${greet()}</span><span class="hm-date"> · ${esc(fmtDate(td, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></p>
        <div class="hm-head-r">${mode() === 'rich' ? weatherPill() : ''}<button class="icon-btn hm-more" data-wedit aria-label="Startseite anpassen" title="Startseite anpassen">${DOTS}</button></div></div>`;
    }

    /* ---------- Kennzahlen (nur groß) ---------- */
    function kpis() {
      const open = list('todos').filter(t => !t.done && t.due);
      const due = open.filter(t => t.due <= td).length, over = open.filter(t => t.due < td).length, tm = open.filter(t => t.due === tomorrow).length;
      const ex = upcomingExams().find(e => examCat(e) !== 'termin'), n = ex ? daysBetween(td, ex.date) : null;
      const abi = getDoc('abi_summary'), bal = finBalance(getDoc('finanzen'));
      const abiNote = Number.isFinite(abi?.note) ? abi.note.toFixed(1).replace('.', ',') : null;
      const tile = (i, href, label, value, cap, extra = '') => `<a class="hm-kpi${extra}" href="${href}"><span class="hm-kpi-l">${label}</span><b class="hm-kpi-v num">${value}</b><span class="hm-kpi-c">${cap}</span></a>`;
      return `<section class="hm-kpis" aria-label="Überblick">
        ${tile(1, '#/todos', 'Heute fällig', digits(due), `${over ? `<span class="hm-badge">${over} überfällig</span>` : ''}<span>${tm ? `morgen ${tm} weitere` : due ? 'offene To-dos' : 'alles erledigt'}</span>`, ' hero')}
        ${ex ? tile(2, '#/stundenplan?tab=klausuren', 'Nächste Klausur', n === 0 ? 'Heute' : n === 1 ? 'Morgen' : `${n}<small> Tage</small>`, `${esc(ex.subject || ex.kind || 'Klausur')} · ${esc(fmtDate(ex.date))}`, ' exam')
          : `<button class="hm-kpi" data-newexam><span class="hm-kpi-l">Nächste Klausur</span><b class="hm-kpi-v">–</b><span class="hm-kpi-c">Klausur eintragen</span></button>`}
        ${tile(3, '#/abi', 'Abi-Schnitt', abiNote ?? '–', abi?.punkte != null ? `${esc(abi.punkte)} Punkte` : 'noch keine Noten')}
        <div class="hm-kpi-w">${tile(4, '#/finanzen', 'Kontostand', bal == null ? '–' : balanceHidden() ? MASK : esc(eur(bal)), bal != null ? 'alle Konten zusammen' : 'nicht eingerichtet')}${bal != null ? `<button class="hm-eye" data-eye aria-label="${eyeLabel()}" title="${eyeLabel()}">${eyeIcon()}</button>` : ''}</div>
      </section>`;
    }

    /* ---------- Timeline: Termine + Unterricht heute (nur groß) ---------- */
    function timelineItems() {
      const isSchool = e => (calNames[e.calendar] || '').match(/schule/i) && String(e.title || '').trim().toLowerCase() === 'schule';
      const exams = list('exams').filter(e => e.date === td);
      const items = eventsOn(events, td).filter(e => !e.exam && !isSchool(e)).map(e => ({
        allDay: !!e.allDay, s: e.allDay ? null : new Date(e.start), e: e.allDay ? null : new Date(e.end),
        title: e.title, sub: e.location || '', color: e.color || calColors[e.calendar] || '', href: `#/kalender?v=tag&d=${td}`
      }));
      for (const x of exams) {
        const s = x.time ? new Date(`${td}T${x.time}:00`) : null;
        items.push({ allDay: !s, s, e: s ? new Date(+s + 90 * 60e3) : null, title: examTitle(x), sub: x.room || '', color: examColor(x), href: '#/stundenplan?tab=klausuren' });
      }
      const wd = wdIndex(new Date()), T = periodTimes();
      if (wd < 5 && !isSchoolFree(td)) for (const l of lessonsOn(wd)) {
        const a = T[l.period - 1], b = T[l.period - 1 + (l.len || 1) - 1] || a;
        if (!a) continue;
        items.push({ allDay: false, s: atTime(td, a[0]), e: atTime(td, b[1]), title: l.subject || 'Unterricht', sub: [`${l.period}. Stunde`, l.room].filter(Boolean).join(' · '), grey: true, href: '#/stundenplan' });
      }
      return items.sort((x, y) => (y.allDay - x.allDay) || (x.s - y.s));
    }
    /* Radioskala mit Zeiger auf die aktuelle Uhrzeit (nur im Thema Loft zu sehen) */
    function dial(items) {
      const timed = items.filter(x => !x.allDay), h = d => (d - atTime(td, '00:00')) / 36e5, now = h(new Date());
      const a = Math.max(0, Math.floor(Math.min(8, ...timed.map(x => h(x.s))))), b = Math.min(24, Math.max(a + 6, Math.ceil(Math.max(18, ...timed.map(x => h(x.e)))))), x = v => ((Math.min(b, Math.max(a, v)) - a) / (b - a) * 100).toFixed(2) + '%';
      const ticks = Array.from({ length: b - a + 1 }, (_, i) => `<i class="tk${i % 2 ? '' : ' big'}" style="left:${x(a + i)}"></i>${i % 2 ? '' : `<em class="hr" style="left:${x(a + i)}">${a + i}</em>`}`).join('');
      return `<div class="hm-dial" aria-hidden="true">${ticks}${timed.map(t => `<i class="bl" style="left:${x(h(t.s))};width:calc(${x(h(t.e))} - ${x(h(t.s))})${t.color ? ';' + esc(colorVars(t.color)) : ''}"></i>`).join('')}${now >= a && now <= b ? `<i class="nw-n" style="left:${x(now)}"></i>` : ''}</div>`;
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
          <span class="hm-pill"${x.grey ? ` style="${LESSON_VARS}"` : x.color ? ` style="${esc(colorVars(x.color))}"` : ''}><span class="t">${esc(x.title)}</span>${x.sub ? `<span class="s">${esc(x.sub)}</span>` : ''}</span></a>`;
      }).join('') + (nowDone ? '' : nowLine);
      return `<div class="card hm-timeline"><div class="card-h"><h2>Heute</h2><a href="#/kalender?v=tag&d=${td}">Kalender</a></div>
        ${dial(items)}<div class="hm-tl">${items.length ? rows : empty('Heute keine Termine und kein Unterricht')}</div></div>`;
    }

    /* ---------- Termine heute (nur iPhone) ---------- */
    function eventsCompact() {
      const now = Date.now(), tdE = eventsOn(events, td), rest = tdE.filter(e => e.allDay || Date.parse(e.end) > now);
      const row = e => `<a class="item" href="#/kalender?v=tag&d=${td}"><span class="hm-time num">${e.allDay ? 'ganztägig' : fmtTime(e.start)}</span><span class="main"><span class="t">${esc(e.title)}</span>${e.location ? `<span class="s">${esc(e.location)}</span>` : ''}</span></a>`;
      return `<div class="card hm-events"><div class="card-h"><h2>Termine heute</h2><a href="#/kalender">Kalender</a></div>${dial(timelineItems())}
        <div class="list">${rest.slice(0, 3).map(row).join('') || empty(tdE.length ? 'Für heute ist nichts mehr geplant' : 'Heute keine Termine')}</div></div>`;
    }
    function vertretungCard() {
      const d = vData(), codes = myCodes();
      const es = vEntries({ day: td, onlyMine: !!codes.length }).filter(it => kindOf(it) !== 'info');
      const row = it => { const k = kindOf(it), c = KIND[k].color; return `<a class="item" href="#/stundenplan?tab=vertretungen"><span class="sp-num num">${it.hour ?? ''}</span><span class="main"><span class="t">${esc(it.uf || '–')}</span><span class="s"><span class="chip" style="background:color-mix(in srgb, ${c} 16%, transparent);color:color-mix(in srgb, ${c} 55%, var(--ink));font-weight:600">${KIND[k].name}</span>${it.room && it.room !== '-' ? `<span>Raum ${esc(it.room)}</span>` : ''}</span></span><span class="small num">${esc(vHours(it))}</span></a>`; };
      const body = !d ? empty('Noch keine Daten', 'Im Stundenplan unter „Vertretungen“ aktualisieren.')
        : !codes.length ? empty('Kurse auswählen', 'Im Stundenplan unter „Vertretungen“ bei „Meine Kurse“.')
        : es.length ? es.map(row).join('') : empty('Heute keine Vertretungen 🎉', '');
      return `<div class="card hm-vert"><div class="card-h"><h2>Vertretungen heute</h2><a href="#/stundenplan?tab=vertretungen">Alle</a></div><div class="list">${body}</div></div>`;
    }
    function zukunftCard() {
      const now = new Date(), year = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
      const board = get('docs', 'zk_board_' + year) || {};
      const all = list('docs').filter(d => d.id.startsWith('zk_b_'));
      const mine = c => all.filter(d => (d.cat === 'laender' ? 'laender' : 'erlebnisse') === c);
      const E = mine('erlebnisse'), L = mine('laender');
      const eDone = E.filter(d => d.done).length, lDone = L.filter(d => d.done).length;
      const open = E.filter(d => !d.done).sort((a, b) => (a.year || '9999') < (b.year || '9999') ? -1 : 1).slice(0, 2);
      const pct = all.length ? Math.round(all.filter(d => d.done).length / all.length * 100) : 0;
      const thumb = board.img ? `<img class="hm-zk-img" src="${safeImg(board.img)}" alt="">` : '<span class="hm-zk-img hm-zk-ph" aria-hidden="true">✨</span>';
      const stat = (n, of, w) => of ? `<span><b class="num">${n}</b> von ${of} ${w}</span>` : '';
      return `<a class="card hm-zk" href="#/zukunft"><div class="card-h"><h2>Zukunft</h2><span class="small muted">${year}</span></div>
        <div class="hm-zk-top">${thumb}<div class="hm-zk-info"><div class="hm-zk-motto">${board.motto ? esc(board.motto) : board.img ? `Vision Board ${year}` : 'Vision Board anlegen'}</div>
        <div class="small muted hm-zk-stats">${stat(eDone, E.length, 'erlebt') || ''}${stat(lDone, L.length, 'Ländern bereist') || ''}${all.length ? '' : '<span>Bucketlist ist noch leer</span>'}</div></div></div>
        ${all.length ? `<div class="zk-bar" style="margin:10px 0 2px"><i style="width:${pct}%"></i></div>` : ''}
        ${open.length ? `<div class="hm-zk-next">${open.map(d => `<span>○ ${esc(d.title)}${d.year ? ` <span class="muted">bis ${esc(d.year)}</span>` : ''}</span>`).join('')}</div>` : ''}</a>`;
    }
    function fitnessCard() {
      const s = fitState(), box = (sub, body) => `<a class="card hm-fit" href="#/fitness"><div class="card-h"><h2>Fitness</h2><span class="small muted">${sub}</span></div>${body}</a>`;
      const row = (t, sub) => `<div class="hm-fit-t">${esc(t)}</div><div class="small muted">${sub}</div>`;
      if (!s.versions.length) return box('', row('Trainingsplan einrichten', 'Dauert etwa zwei Minuten'));
      const day = daySlot(s, td), w = weekInfo(s, td), n = nextTraining(s), sport = day.sports.filter(x => !x.off);
      const when = d => d === td ? 'Heute' : d === tomorrow ? 'Morgen' : fmtDate(d, { weekday: 'long' });
      const body = day.sick ? row('Pause', 'Gute Besserung. Kein Training, bis du wieder fit bist.')
        : (sport.length ? `<div class="hm-fit-s">${sport.map(x => `Heute ${esc(x.time)} · ${esc(x.name)}`).join('<br>')}</div>` : '')
          + (n ? row(n.training.title, `${when(n.day)} um ${esc(n.training.time)} · ${n.training.dur} Min.`) : row('Kein Training geplant', 'Einstellungen ansehen'));
      return box(`${w.done} von ${w.target} diese Woche`, `${body}<div class="zk-bar" style="margin:12px 0 2px"><i style="width:${w.target ? Math.min(100, Math.round(w.done / w.target * 100)) : 0}%"></i></div>`);
    }
    function newsCard() {
      const list = news.topics();
      const body = !list.length ? empty(news.state.loading ? 'Lädt…' : 'Noch keine News geladen', news.state.error || (news.wifiOnly() ? 'Öffne „News“, wenn du im WLAN bist.' : ''))
        : `<div class="list">${list.slice(0, 4).map(x => `<a class="item" href="#/news"><span class="main"><span class="t">${esc(x.title)}</span></span></a>`).join('')}</div>`;
      return `<div class="card hm-news"><div class="card-h"><h2>Tagesschau</h2><a href="#/news">Alle</a></div>${body}</div>`;
    }
    function modulesCard() {
      const tiles = MODULES.filter(m => !['heute', 'mehr'].includes(m.id)).map(m =>
        `<a class="hm-mod" href="#/${m.id}"><span class="hm-mod-ic">${ICONS[m.id] || m.icon}</span><b>${esc(NAV_LABELS[m.id] || m.short || m.title)}</b></a>`).join('');
      return `<div class="hm-mods">${tiles}</div>`;
    }
    function examLineCompact() {
      const e = upcomingExams().find(x => examCat(x) !== 'termin');
      if (!e) return `<button class="hm-line" data-newexam><span class="muted">Nächste Klausur</span><span>Keine eingetragen</span></button>`;
      return `<a class="hm-line" href="#/stundenplan?tab=klausuren"><span class="muted">Nächste Klausur</span><span><b>${esc(e.subject || e.kind || 'Klausur')}</b> ${examIn(daysBetween(td, e.date))}</span></a>`;
    }

    /* ---------- Rechte Spalte ---------- */
    function todosCard() {
      const open = sortTodos(list('todos').filter(t => !t.done && t.due && t.due <= tomorrow));
      const noDate = list('todos').filter(t => !t.done && !t.due).length;
      return `<div class="card hm-todos"><div class="card-h"><h2>Fällige To-dos</h2><a href="#/todos">Alle</a></div>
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
      return `<div class="card hm-habits"><div class="card-h"><h2>Habits</h2><span class="small num">${done} / ${H.length} heute</span></div>
        ${H.length ? `<div class="hm-bars" aria-hidden="true">${bars}</div>` : ''}
        <div class="list">${H.map(h => habitRow(h, td)).join('') || empty('Noch keine Habits', '')}</div>
        <a class="item" href="#/habits"><span class="hb-em">📔</span><span class="main"><span class="t">${hasJournal(j) ? `Journal${j.rating ? ' · ' + esc(j.rating) + '/10' : ''}` : 'Journal schreiben'}</span><span class="s">${esc(journalQ(td, j || {}))}</span></span><span>›</span></a></div>`;
    }
    function tomorrowCard() {
      const tmE = eventsOn(events, tomorrow);
      if (!tmE.length) return '';
      return `<div class="card hm-tomorrow"><div class="card-h"><h2>Morgen</h2><a href="#/kalender?v=tag&d=${tomorrow}">Ansehen</a></div>
        <div class="list">${tmE.slice(0, 4).map(e => `<a class="item" href="#/kalender?v=tag&d=${tomorrow}"><span class="hm-time num">${e.allDay ? 'ganztägig' : fmtTime(e.start)}</span><span class="main"><span class="t">${esc(e.title)}</span></span></a>`).join('')}</div></div>`;
    }
    function weatherCard() {
      const p = getPlace();
      // Ohne Ort auch auf dem iPhone zeigen, damit man ihn einrichten kann
      if (!p) return `<div class="card hm-weather"><div class="card-h"><h2>Wetter</h2></div><p class="muted">Für welchen Ort soll ich das Wetter zeigen?</p>
        <div class="row"><input id="w-q" placeholder="Ort suchen, z. B. München"><button class="btn" style="flex:none" data-wsearch>Suchen</button></div>
        <div id="w-res" class="list"></div><div class="btn-row"><button class="btn ghost" data-wloc>Meinen Standort verwenden</button></div></div>`;
      if (!weather) return `<div class="card hm-weather"><div class="card-h"><h2>Wetter</h2><span class="small">${esc(p.name)}</span></div><p class="muted">${wErr ? esc(wErr) : 'Lädt…'}</p></div>`;
      const c = weather.current, [ic, tx] = wmo(c.weather_code, !c.is_day), d = weather.daily;
      // iPhone: nur eine ruhige Zeile
      if (mode() === 'compact') return `<div class="hm-line"><span class="muted">Wetter · ${esc(p.name)}</span><span>${ic} <b class="num">${Math.round(c.temperature_2m)}°</b> ${esc(tx)}</span></div>`;
      // aktuelle Stunde am Ort (aus Gerätezeit + Zeitzonen-Versatz des Ortes)
      const placeNow = new Date(Date.now() + (weather.utc_offset_seconds || 0) * 1000).toISOString().slice(0, 13);
      const nowH = Math.max(0, weather.hourly.time.findIndex(t => t.slice(0, 13) >= placeNow));
      const hours = weather.hourly.time.slice(nowH, nowH + 12).map((t, i) => { const k = nowH + i, pp = weather.hourly.precipitation_probability[k]; return `<div class="hm-h"><span>${t.slice(11, 13)}</span><b>${wmo(weather.hourly.weather_code[k], !weather.hourly.is_day[k])[0]}</b><span class="num">${Math.round(weather.hourly.temperature_2m[k])}°</span><em>${pp >= 20 ? pp + '%' : ''}</em></div>`; }).join('');
      return `<div class="card hm-weather"><div class="card-h"><h2>Wetter</h2><button class="link" data-wchange>${esc(p.name)} ändern</button></div>
        <div class="hm-wnow"><span class="hm-ic">${ic}</span><div><div class="hm-temp num">${Math.round(c.temperature_2m)}°</div><div class="small">${esc(tx)} · gefühlt ${Math.round(c.apparent_temperature)}°</div></div>
        <div class="hm-wmeta small num">${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}°<br>Regen ${d.precipitation_probability_max[0] ?? 0}%<br>Wind ${Math.round(c.wind_speed_10m)} km/h</div></div>
        <div class="hm-hours">${hours}</div>
        <div class="hm-days">${d.time.slice(1, 5).map((t, i) => `<div><span>${esc(fmtDate(t, { weekday: 'short' }))}</span><b>${wmo(d.weather_code[i + 1])[0]}</b><span class="num">${Math.round(d.temperature_2m_max[i + 1])}° <i>${Math.round(d.temperature_2m_min[i + 1])}°</i></span></div>`).join('')}</div></div>`;
    }

    // Mehrere Änderungen auf einmal (z. B. nach dem Sync) zeichnen die Startseite nur einmal neu
    let queued = false;
    function paintSoon() {
      if (queued) return; queued = true;
      setTimeout(() => { if (queued) whenIdle('home', () => { if (queued && !dragging) paint(); queued = false; }); }, 0);
    }
    function paint() {
      queued = false;
      if (!alive) return;
      const intro = !introDone;
      if (intro && !introStart) {
        introStart = performance.now();
        introTimer = setTimeout(() => { introDone = true; root.querySelector('.hm')?.classList.remove('hm-intro'); }, 900);
      }
      // Neu-Aufbau während der Animation: negative Verzögerung, damit sie nicht von vorn beginnt
      const el = intro ? Math.round(performance.now() - introStart) : 0;
      const m = mode(), L = getLayout(m);
      const blocks = L.order.map((id, k) => {
        let html = RENDER[id]();
        if (!html && editing) html = `<div class="card hm-ph"><div class="card-h"><h2>${esc(WIDGETS[id].name)}</h2></div><p class="small">Gerade nichts anzuzeigen</p></div>`;
        if (!html) return '';
        const ctl = editing ? `<button class="hm-w-rm" data-wrm="${id}" aria-label="${esc(WIDGETS[id].name)} entfernen">−</button>
          <button class="hm-w-grip" data-wgrip="${id}" aria-label="${esc(WIDGETS[id].name)} verschieben (Pfeiltasten)"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></button>${m === 'rich' ? `<button class="hm-w-size" data-wsize="${id}" aria-label="Größe von ${esc(WIDGETS[id].name)} ändern, jetzt ${SIZES[sizeOf(L, id)][0]}">${SIZES[sizeOf(L, id)][0]}</button>` : ''}` : '';
        return `<div class="hm-w" data-w="${id}" data-span="${SIZES[sizeOf(L, id)][1]}" style="--i:${k + 1}">${ctl}<div class="hm-w-in">${html}</div></div>`;
      }).join('');
      const tray = editing ? `<div class="hm-tray"><p class="section-title">Weitere Widgets</p><div class="hm-tray-list">${L.hidden.map(id => `<button class="chip" data-wadd="${id}">+ ${esc(WIDGETS[id].name)}</button>`).join('') || '<span class="small">Alle Widgets sind schon auf der Startseite.</span>'}</div></div>` : '';
      root.innerHTML = `<div class="hm${intro && !editing ? ' hm-intro' : ''}${editing ? ' hm-editing' : ''}" style="--el:${el}ms">
        <div style="--i:0">${head()}</div>
        <div class="hm-grid">${blocks || (editing ? '' : empty('Keine Widgets', 'Tippe oben auf ⋯, um welche hinzuzufügen'))}</div>${tray}</div>`;
      ro.disconnect(); pack(); root.querySelectorAll('.hm-grid > .hm-w').forEach(w => ro.observe(w));
    }
    const RENDER = { kpis, timeline: timelineCard, events: eventsCompact, todos: todosCard, exam: examLineCompact, vertretung: vertretungCard, zukunft: zukunftCard, fitness: fitnessCard, news: newsCard, module: modulesCard, habits: habitsCard, tomorrow: tomorrowCard, weather: weatherCard };

    /* ---------- Bearbeiten: lange drücken oder ⋯ ---------- */
    const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    function setEditing(on) { editing = on; paint(); if (on) navigator.vibrate?.(8); }
    // Am PC und iPad rücken die Widgets lückenlos zusammen, jedes so hoch wie sein Inhalt
    const ro = new ResizeObserver(() => pack());
    function pack() {
      const g = root.querySelector('.hm-grid'); if (!g) return;
      const rich = mode() === 'rich', ws = [...g.querySelectorAll(':scope > .hm-w')]; g.classList.toggle('pk', rich);
      const spans = ws.map(w => (rich ? `span ${Math.ceil((w.offsetHeight + 14) / 2)}` : ''));
      ws.forEach((w, i) => { if (w.style.gridRowEnd !== spans[i]) w.style.gridRowEnd = spans[i]; });
    }
    const domOrder = () => [...root.querySelectorAll('.hm-grid > .hm-w')].map(w => w.dataset.w);
    function moveBy(id, dir) {
      const order = getLayout(mode()).order, i = order.indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      saveLayout(mode(), order);
      requestAnimationFrame(() => root.querySelector(`[data-wgrip="${id}"]`)?.focus());
    }
    // Andere Widgets weich an ihren neuen Platz gleiten lassen (FLIP)
    function flip(mutate, skip) {
      const ws = [...root.querySelectorAll('.hm-grid > .hm-w')].filter(w => w !== skip);
      const before = new Map(ws.map(w => [w, w.getBoundingClientRect()]));
      mutate();
      if (reduce()) return;
      for (const w of ws) {
        const a = before.get(w), b = w.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
        if (!dx && !dy) continue;
        w.style.transition = 'none'; w.style.transform = `translate(${dx}px,${dy}px)`;
        requestAnimationFrame(() => { w.style.transition = 'transform 260ms var(--ease)'; w.style.transform = ''; });
      }
    }

    let press = null, swallowClick = false;
    root.addEventListener('pointerdown', e => {
      swallowClick = false; // gilt nur für den Klick zum langen Drücken, nicht für den nächsten
      const w = e.target.closest('.hm-w'); if (!w || e.button > 0) return;
      if (!editing) {
        // Langes Drücken (0,5 s) startet den Bearbeiten-Modus
        press = { x: e.clientX, y: e.clientY, t: setTimeout(() => { press = null; swallowClick = true; setEditing(true); }, 500) };
        return;
      }
      if (e.target.closest('.hm-w-rm, .hm-w-size')) return;
      // Mit dem Finger nur am Griff ziehen, damit man die Seite weiter scrollen kann
      if (e.pointerType !== 'mouse' && !e.target.closest('.hm-w-grip')) return;
      e.preventDefault();
      const r = w.getBoundingClientRect();
      dragging = { w, id: w.dataset.w, gx: e.clientX - r.left, gy: e.clientY - r.top, pid: e.pointerId, moved: false };
      w.setPointerCapture(e.pointerId);
      w.classList.add('drag');
    });
    root.addEventListener('pointermove', e => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { clearTimeout(press.t); press = null; }
      if (!dragging || e.pointerId !== dragging.pid) return;
      const { w } = dragging; dragging.moved = true;
      w.style.transform = 'none';
      const r = w.getBoundingClientRect();
      w.style.transform = `translate(${e.clientX - dragging.gx - r.left}px, ${e.clientY - dragging.gy - r.top}px) scale(1.02)`;
      w.style.pointerEvents = 'none';
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.hm-grid > .hm-w');
      w.style.pointerEvents = '';
      if (!over || over === w) return;
      const ws = [...root.querySelectorAll('.hm-grid > .hm-w')], from = ws.indexOf(w), to = ws.indexOf(over);
      flip(() => over.parentNode.insertBefore(w, from < to ? over.nextSibling : over), w);
      w.style.transform = 'none';
      const r2 = w.getBoundingClientRect();
      w.style.transform = `translate(${e.clientX - dragging.gx - r2.left}px, ${e.clientY - dragging.gy - r2.top}px) scale(1.02)`;
    });
    const endPress = () => { if (press) { clearTimeout(press.t); press = null; } };
    function endDrag(e) {
      endPress();
      if (!dragging || (e && e.pointerId !== dragging.pid)) return;
      const { w, moved } = dragging; dragging = null;
      w.classList.remove('drag'); w.style.transform = '';
      if (moved) saveLayout(mode(), domOrder());
    }
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', endDrag);
    root.addEventListener('contextmenu', e => { if (swallowClick || editing) e.preventDefault(); });
    root.addEventListener('scroll', endPress, { passive: true, capture: true });
    // Nach dem langen Drücken nicht auch noch den Link/Knopf auslösen; im Bearbeiten-Modus sind Inhalte gesperrt
    root.addEventListener('click', e => {
      if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (editing && e.target.closest('.hm-w-in')) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    root.addEventListener('keydown', e => {
      const g = e.target.closest?.('[data-wgrip]'); if (!g) return;
      const dir = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
      if (dir) { e.preventDefault(); moveBy(g.dataset.wgrip, dir); }
    });
    const onMode = () => { editing = false; paint(); };
    compactMQ.addEventListener?.('change', onMode);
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
      paintSoon();
    }
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-eye')) { toggleBalance(); paint(); }
      else if (b.hasAttribute('data-wedit')) setEditing(true);
      else if (b.hasAttribute('data-wdone')) setEditing(false);
      else if (b.hasAttribute('data-wreset')) { resetLayout(mode()); toast('Startseite zurückgesetzt'); }
      else if (b.dataset.wrm) { const id = b.dataset.wrm, w = b.closest('.hm-w'); const done = () => saveLayout(mode(), getLayout(mode()).order.filter(x => x !== id)); if (w && !reduce()) { w.classList.add('out'); setTimeout(done, 180); } else done(); }
      else if (b.dataset.wsize) { const m = mode(), L = getLayout(m), k = Object.keys(SIZES), id = b.dataset.wsize; saveLayout(m, L.order, { ...L.sizes, [id]: k[(k.indexOf(sizeOf(L, id)) + 1) % 3] }); root.querySelector(`[data-wsize="${id}"]`)?.focus(); }
      else if (b.dataset.wadd) saveLayout(mode(), [...getLayout(mode()).order, b.dataset.wadd]);
      else if (b.dataset.tick) toggleTodo(b.dataset.tick);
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

    const offHol = onHolidaysChange(paintSoon);
    function loadEv() {
      events = eventsBetween(td, isoDate(addDays(new Date(), 7)));
      const cals = allCalendars();
      calColors = Object.fromEntries(cals.map(c => [c.href, c.color])); calNames = Object.fromEntries(cals.map(c => [c.href, c.name]));
    }
    loadEv();
    paint();
    getWeather();
    ensureHolidays();
    // Eigene Änderungen (Antippen) sofort zeigen, Änderungen vom Server gesammelt
    const off = onChange((t, src) => { if (t === 'docs' || t === 'exams') loadEv(); if (t !== '_status' && !dragging && !root.querySelector('#w-q:focus')) { src === 'remote' ? paintSoon() : paint(); } });
    // Nur laden, wenn das Widget auch zu sehen ist (spart Daten)
    const offNews = news.onNews(() => { if (getLayout(mode()).order.includes('news') && !root.querySelector('#w-q:focus')) paintSoon(); });
    if (getLayout(mode()).order.includes('news')) news.refresh({ auto: true });
    // „Jetzt“-Linie und vergangene Einträge jede Minute nachziehen
    const tick = setInterval(() => { if (!dragging && !root.querySelector('input:focus')) whenIdle('home', paint); }, 60000);
    return () => { alive = false; ro.disconnect(); off(); offHol(); offNews(); clearInterval(tick); clearTimeout(introTimer); endPress(); compactMQ.removeEventListener?.('change', onMode); if (introStart) introDone = true; };
  }
};

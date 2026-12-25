import { esc, uid, today, relDay, fmtDate, daysBetween, WD, WD_LONG, wdIndex, pad, ls } from '../lib/util.js';
import { vData, myCodes, setMyCodes, entries, isMine, kindOf, hours, refreshVertretung, KIND } from '../lib/vertretung.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { list, put, remove, get, getDoc, putDoc, onChange } from '../lib/store.js';
import { subjectList, subjectColor } from '../lib/subjects.js';
import { EXAM_CATS, KLAUSUR_KINDS, TEST_KINDS, examCat, examColor, examTitle } from '../lib/calendar.js';
import { studyLine, studySheet, removeOpenStudy, openStudyCount } from './study.js';
import './schedule.css';

export { examCat, examColor, examTitle, EXAM_CATS };

export const EXAM_KINDS = [...KLAUSUR_KINDS, ...TEST_KINDS];
const DEFAULT_TIMES = [['08:00', '08:45'], ['08:45', '09:30'], ['09:50', '10:35'], ['10:35', '11:20'], ['11:35', '12:20'], ['12:20', '13:05'], ['13:15', '14:00'], ['14:00', '14:45'], ['14:45', '15:30'], ['15:30', '16:15'], ['16:15', '17:00']];
const okTime = t => (/^\d{1,2}:\d\d$/.test(t) ? t : '');
export const periodTimes = () => { const T = getDoc('schedule_times'); return Array.isArray(T) ? T.map(t => [okTime(t?.[0]), okTime(t?.[1])]) : DEFAULT_TIMES; };

export const upcomingExams = () => list('exams').filter(e => e.date && e.date >= today()).sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1);
export const lessonsOn = day => list('lessons').filter(l => +l.day === day).sort((a, b) => a.period - b.period);
export function examLine(e) {
  const n = daysBetween(today(), e.date);
  return `<button class="item exam-row" data-exam="${esc(e.id)}"><span class="exam-dot" style="background:${examColor(e)}"></span><span class="main"><span class="t">${esc(examTitle(e))}</span>
    <span class="s">${esc(fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'long' }))}${e.time ? ' · ' + esc(e.time) : ''}${e.topic ? ' · ' + esc(e.topic) : ''}</span></span>
    ${e.date >= today() ? `<span class="chip exam-cd num ${n <= 3 ? 'bad' : n <= 7 ? 'warn' : ''}">${n === 0 ? 'heute' : n === 1 ? 'morgen' : 'in ' + n + ' T.'}</span>` : e.grade != null && e.grade !== '' ? `<span class="chip exam-cd num good">${esc(e.grade)}</span>` : ''}</button>`;
}

export function editExam(id, preset = {}) {
  const e = id ? get('exams', id) : { kind: 'Schulaufgabe', subject: '', title: '', date: today(), time: '', room: '', topic: '', grade: '', ...preset };
  if (!e) return;
  let cat = examCat(e);
  const kindsFor = c => c === 'test' ? TEST_KINDS : KLAUSUR_KINDS;
  const s = sheet(id ? (cat === 'termin' ? 'Schultermin bearbeiten' : 'Eintrag bearbeiten') : 'Neuer Eintrag', `<form id="ef">
    <div class="seg ex-cats" style="width:100%">${Object.entries(EXAM_CATS).map(([k, c]) => `<button type="button" data-cat="${k}" style="flex:1" class="${k === cat ? 'on' : ''}">${c.name}</button>`).join('')}</div>
    <div class="row" data-r-kind><label class="f"><span>Art</span><select name="kind"></select></label>
    <label class="f"><span>Fach</span><input name="subject" list="ex-dl" value="${esc(e.subject)}" autofocus></label></div>
    <label class="f" data-r-title><span>Titel</span><input name="title" maxlength="200" placeholder="z. B. Notenschluss, Wandertag" value="${esc(e.title || '')}"></label>
    <div class="row"><label class="f"><span>Datum</span><input type="date" name="date" required value="${esc(e.date)}"></label><label class="f"><span>Uhrzeit</span><input type="time" name="time" value="${esc(e.time || '')}"></label></div>
    <label class="f"><span data-l-topic>Thema / Stoff</span><textarea name="topic" style="min-height:70px">${esc(e.topic || '')}</textarea></label>
    <div class="row"><label class="f"><span>Ort / Raum</span><input name="room" value="${esc(e.room || '')}"></label><label class="f" data-r-grade><span>Note (danach)</span><input name="grade" inputmode="numeric" value="${esc(e.grade ?? '')}" placeholder="z. B. 11"></label></div>
    <button class="btn ghost block" data-r-plan data-go-plan style="margin-top:12px">${e.plan ? 'Speichern und Lernplan ansehen' : 'Speichern und Lernplan erstellen'}</button>
    ${subjectList('ex-dl')}
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-del>Löschen</button>' : ''}<button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#ef');
  const show = (sel, on) => { const x = f.querySelector(sel); if (x) x.style.display = on ? '' : 'none'; };
  const apply = () => {
    const t = cat === 'termin';
    show('[data-r-kind]', !t); show('[data-r-title]', t); show('[data-r-grade]', !t); show('[data-r-plan]', !t && f.date.value > today());
    f.subject.required = !t; f.title.required = t;
    f.querySelector('[data-l-topic]').textContent = t ? 'Notiz' : 'Thema / Stoff';
    if (!t) { const ks = kindsFor(cat), cur = f.kind.value || e.kind; f.kind.innerHTML = ks.map(k => `<option ${k === (ks.includes(cur) ? cur : ks[0]) ? 'selected' : ''}>${k}</option>`).join(''); }
    f.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
  };
  f.querySelectorAll('[data-cat]').forEach(b => { b.onclick = () => { cat = b.dataset.cat; apply(); }; });
  f.kind.value = e.kind; apply(); f.date.addEventListener('change', apply);
  f.onsubmit = ev => {
    ev.preventDefault();
    const nid = id || uid(), t = cat === 'termin';
    if (!(t ? f.title : f.subject).value.trim()) return toast(t ? 'Trag einen Titel ein' : 'Trag ein Fach ein');
    const base = id ? get('exams', id) : {};
    put('exams', nid, { ...base, cat, kind: t ? '' : f.kind.value, subject: t ? '' : f.subject.value.trim(), title: t ? f.title.value.trim() : '', date: f.date.value, time: f.time.value, room: f.room.value.trim(), topic: f.topic.value.trim(), grade: t ? '' : f.grade.value.trim() });
    s.close();
    // Prüfung verschoben: Der Lernplan passt nicht mehr, also gleich neu verteilen
    const moved = !t && base.plan && base.date !== f.date.value && f.date.value > today();
    if (!t && (ev.submitter?.hasAttribute('data-go-plan') || moved)) { if (moved) toast('Neues Datum: Verteil deinen Lernplan neu'); studySheet(nid); } else toast('Gespeichert');
  };
  const d = s.el.querySelector('[data-del]');
  if (d) d.onclick = async () => {
    const n = openStudyCount(id);
    if (await confirmBox('Eintrag löschen?', `${examTitle(e)} wird gelöscht${n ? `, samt den offenen Hausaufgaben aus dem Lernplan (${n})` : ''}.`)) { removeOpenStudy(id); remove('exams', id); s.close(); }
  };
}

function editLesson(id, preset = {}) {
  const l = id ? get('lessons', id) : { day: 0, period: 1, subject: '', room: '', teacher: '', ...preset };
  if (!l) return;
  const T = periodTimes();
  const s = sheet(id ? 'Stunde bearbeiten' : 'Neue Stunde', `<form id="lf">
    <label class="f"><span>Fach</span><input name="subject" list="ls-dl" required value="${esc(l.subject)}" autofocus></label>
    <div class="row"><label class="f"><span>Tag</span><select name="day">${WD_LONG.slice(0, 5).map((d, i) => `<option value="${i}" ${+l.day === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
    <label class="f"><span>Stunde</span><select name="period">${T.map((t, i) => `<option value="${i + 1}" ${+l.period === i + 1 ? 'selected' : ''}>${i + 1}. (${t[0]})</option>`).join('')}</select></label>
    <label class="f"><span>Dauer</span><select name="len">${[1, 2, 3].map(n => `<option value="${n}" ${(l.len || 1) === n ? 'selected' : ''}>${n} Std.</option>`).join('')}</select></label></div>
    <div class="row"><label class="f"><span>Raum</span><input name="room" value="${esc(l.room || '')}"></label><label class="f"><span>Lehrkraft</span><input name="teacher" value="${esc(l.teacher || '')}"></label></div>
    ${subjectList('ls-dl')}
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-del>Löschen</button>' : ''}<button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#lf');
  f.onsubmit = ev => {
    ev.preventDefault();
    if (!f.subject.value.trim()) return toast('Trag ein Fach ein');
    put('lessons', id || uid(), { subject: f.subject.value.trim(), day: +f.day.value, period: +f.period.value, len: +f.len.value, room: f.room.value.trim(), teacher: f.teacher.value.trim() });
    s.close();
  };
  const d = s.el.querySelector('[data-del]');
  if (d) d.onclick = () => { remove('lessons', id); s.close(); };
}

function editTimes() {
  const T = periodTimes();
  const s = sheet('Unterrichtszeiten', `<p class="small">Beginn und Ende jeder Stunde. Leere Zeilen werden entfernt.</p><form id="tt">
    ${Array.from({ length: 12 }, (_, i) => `<div class="row" style="margin-top:6px"><span style="flex:none;width:28px" class="muted">${i + 1}.</span><input type="time" name="a${i}" value="${(T[i] || [])[0] || ''}"><input type="time" name="b${i}" value="${(T[i] || [])[1] || ''}"></div>`).join('')}
    <div class="btn-row"><button type="button" class="btn ghost" data-reset>Standard</button><button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#tt');
  f.onsubmit = e => {
    e.preventDefault();
    const out = []; for (let i = 0; i < 12; i++) { const a = f['a' + i].value, b = f['b' + i].value; if (a && b) out.push([a, b]); }
    putDoc('schedule_times', out.length ? out : DEFAULT_TIMES); s.close();
  };
  s.el.querySelector('[data-reset]').onclick = () => { putDoc('schedule_times', DEFAULT_TIMES); s.close(); };
}

const nowPeriod = () => { const d = new Date(), hm = pad(d.getHours()) + ':' + pad(d.getMinutes()); return periodTimes().findIndex(([a, b]) => hm >= a && hm < b) + 1; };

export default {
  id: 'stundenplan', title: 'Stundenplan & Klausuren', head: 'Stundenplan', short: 'Plan', icon: '🗓️',
  mount(root, { params }) {
    let tab = params.get('tab') || 'plan';
    let day = Math.min(4, wdIndex(new Date()));
    let flt = 'alle';
    let vAll = ls.get('vp:all', false), vBusy = false, vErr = '';
    const chipFor = k => `<span class="chip" style="background:color-mix(in srgb, ${KIND[k].color} 16%, transparent);color:color-mix(in srgb, ${KIND[k].color} 55%, var(--ink));font-weight:600">${KIND[k].name}</span>`;
    function vertHTML() {
      const d = vData(), codes = myCodes(), all = entries();
      const shown = codes.length && !vAll ? all.filter(it => isMine(it, codes)) : all;
      const stand = d && d.fetched ? new Date(d.fetched).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      const head = `<div class="row tight vp-head"><span class="small">${d ? 'Stand: ' + esc(stand) + ' · morgens automatisch' : 'Noch nicht geladen'}</span><span class="row tight"><button class="btn ghost small" data-vkurse>Meine Kurse${codes.length ? ' (' + codes.length + ')' : ''}</button><button class="btn small" data-vrefresh ${vBusy ? 'disabled' : ''}>${vBusy ? 'Lädt…' : 'Aktualisieren'}</button></span></div>`;
      const err = vErr ? `<div class="card"><p class="small" style="color:var(--bad, #d94f3d)">${esc(vErr)}</p></div>` : '';
      const seg = codes.length ? `<div class="seg" style="margin-bottom:12px"><button data-vmode="mine" class="${!vAll ? 'on' : ''}">Meine Kurse</button><button data-vmode="all" class="${vAll ? 'on' : ''}">Alle</button></div>` : '';
      const hint = d && !codes.length ? `<div class="card"><p class="small">Wähle oben bei <b>Meine Kurse</b> deine Kurse aus. Dann siehst du nur noch, was dich betrifft, und es erscheint im Kalender.</p></div>` : '';
      const byDay = {}; shown.forEach(it => (byDay[it.date] ||= []).push(it));
      const row = it => { const k = kindOf(it), who = it.vertr && it.vertr !== '-' ? it.vertr : '', det = [it.text, it.reason].filter((x, i, a) => x && a.indexOf(x) === i && !(k === 'entfall' && /^entf[aä]llt?$/i.test(x))).join(' · ');
        return `<div class="item"><span class="sp-num num">${it.hour ?? ''}</span><span class="main"><span class="t">${esc(it.uf || '–')}${it.vuf && it.vuf !== '-' && it.vuf !== it.uf ? ' → ' + esc(it.vuf) : ''}</span>
          <span class="s">${chipFor(k)}${it.abs ? `<span>${esc(it.abs.replace(/\s*\(.*\)/, ''))}</span>` : ''}${who ? `<span>→ ${esc(who.replace(/\s*\(.*\)/, ''))}</span>` : ''}${it.room && it.room !== '-' ? `<span>Raum ${esc(it.room)}</span>` : ''}${det ? `<span>${esc(det)}</span>` : ''}</span></span><span class="small num">${esc(hours(it))}</span></div>`; };
      const days = Object.keys(byDay).sort().map(day => `<div class="section-title">${esc(relDay(day))} · ${esc(fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</div><div class="card"><div class="list">${byDay[day].map(row).join('')}</div></div>`).join('');
      const mit = d && d.mitteilungen && d.mitteilungen.length ? `<div class="section-title">Mitteilungen</div><div class="card">${d.mitteilungen.map(m => `<p class="small" style="margin:4px 0">${esc(m)}</p>`).join('')}</div>` : '';
      const none = !d ? empty('Noch keine Daten', 'Tippe auf „Aktualisieren“. Zuerst muss einmalig der Portal-Login auf dem Server hinterlegt sein.') : codes.length && !vAll ? empty('Keine Vertretungen für deine Kurse 🎉', 'Heute und in den nächsten Tagen fällt nichts aus.') : empty('Keine Vertretungen', '');
      return `${head}${err}${hint}${seg}${days || `<div class="card">${none}</div>`}${mit}`;
    }
    function kurseSheet() {
      const d = vData(), mine = new Set(myCodes());
      const all = [...new Set([...(d && d.codes || []), ...mine])].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
      const s = sheet('Meine Kurse', `<form id="kf"><p class="small">Setz einen Haken bei deinen Kursen. Dann siehst du nur diese Vertretungen, und sie stehen im Kalender. Die Liste füllt sich mit jedem Abruf. Fehlt einer, trag ihn unten ein.</p>
        <div class="vk-grid">${all.map(c => `<label class="vk"><input type="checkbox" name="c" value="${esc(c)}" ${mine.has(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('') || '<p class="small">Noch keine Kurse bekannt.</p>'}</div>
        <label class="f"><span>Kurs hinzufügen (z. B. 1M2, mehrere mit Komma)</span><input name="extra" maxlength="80" autocomplete="off"></label>
        <div class="btn-row"><button class="btn">Speichern</button></div></form>`);
      s.el.querySelector('#kf').onsubmit = e => {
        e.preventDefault(); const f = e.target;
        const picked = [...f.querySelectorAll('input[name=c]:checked')].map(x => x.value), extra = f.extra.value.split(/[\s,;]+/).filter(Boolean);
        setMyCodes([...picked, ...extra]); s.close(); toast('Kurse gespeichert');
      };
    }
    async function vRefresh() {
      vBusy = true; vErr = ''; paint();
      try { await refreshVertretung(); toast('Vertretungsplan aktualisiert'); } catch (e) { vErr = e.message || 'Aktualisieren fehlgeschlagen'; }
      vBusy = false; paint();
    }
    function planHTML() {
      const T = periodTimes(), L = list('lessons'), wd = wdIndex(new Date()), np = nowPeriod();
      const maxP = Math.max(6, ...L.map(l => +l.period + (l.len || 1) - 1));
      const cell = (d, p) => {
        const l = L.find(x => +x.day === d && p >= +x.period && p < +x.period + (x.len || 1));
        if (!l) return `<button class="sp-cell empty" data-add="${d}:${p}" aria-label="Stunde hinzufügen"></button>`;
        if (p !== +l.period) return '';
        const isNow = d === wd && np >= +l.period && np < +l.period + (l.len || 1);
        return `<button class="sp-cell ${isNow ? 'now' : ''}" data-lesson="${esc(l.id)}" style="--c:${subjectColor(l.subject)};grid-row:span ${l.len || 1}"><b><i class="sp-dot"></i>${esc(l.subject)}</b><span>${esc([l.room, l.teacher].filter(Boolean).join(' · '))}</span></button>`;
      };
      const grid = `<div class="sp-grid" style="grid-template-rows:auto repeat(${maxP},minmax(54px,auto))"><div></div>${WD.slice(0, 5).map((w, i) => `<div class="sp-h ${i === wd ? 'today' : ''}">${w}</div>`).join('')}
        ${Array.from({ length: maxP }, (_, k) => { const p = k + 1, t = T[k] || ['', '']; return `<div class="sp-t ${wd < 5 && p === np ? 'now' : ''}"><b>${p}</b><span class="num">${t[0]}</span></div>` + [0, 1, 2, 3, 4].map(d => cell(d, p)).join(''); }).join('')}</div>`;
      const dayL = lessonsOn(day);
      const mobile = `<div class="sp-mobile"><div class="seg" style="width:100%">${WD.slice(0, 5).map((w, i) => `<button data-day="${i}" class="${i === day ? 'on' : ''}" style="flex:1">${w}</button>`).join('')}</div>
        <div class="card" style="margin-top:10px"><div class="list">${dayL.length ? dayL.map(l => { const t = T[l.period - 1] || ['', ''], te = T[l.period - 1 + (l.len || 1) - 1] || t; return `<button class="item ${day === wd && np >= l.period && np < l.period + (l.len || 1) ? 'now' : ''}" data-lesson="${esc(l.id)}"><span class="sp-num num">${esc(l.period)}</span><span class="main"><span class="t"><i class="sp-dot" style="--c:${subjectColor(l.subject)}"></i>${esc(l.subject)}</span><span class="s">${t[0]}–${te[1]}${l.room ? ' · ' + esc(l.room) : ''}${l.teacher ? ' · ' + esc(l.teacher) : ''}</span></span></button>`; }).join('') : empty('Keine Stunden eingetragen')}</div>
        <div class="btn-row"><button class="btn ghost" data-add="${day}:${(dayL.length ? Math.max(...dayL.map(l => l.period + (l.len || 1))) : 1)}">+ Stunde am ${WD_LONG[day]}</button></div></div></div>`;
      return `<div class="row tight" style="justify-content:flex-end;margin-bottom:8px"><button class="btn ghost small" data-times>Zeiten ändern</button></div>${mobile}<div class="sp-desk card">${grid}</div>`;
    }
    function examsHTML() {
      const ok = e => flt === 'alle' || examCat(e) === flt;
      const up = upcomingExams().filter(ok), past = list('exams').filter(e => e.date && e.date < today() && ok(e)).sort((a, b) => a.date < b.date ? 1 : -1);
      const pills = `<div class="seg ex-flt" style="margin-bottom:12px">${[['alle', 'Alle'], ...Object.entries(EXAM_CATS).map(([k, c]) => [k, c.plural])].map(([k, n]) => `<button data-flt="${k}" class="${flt === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
      const none = flt === 'alle' ? ['Nichts eingetragen', 'Tippe auf +, um eine Klausur, einen Test oder Schultermin einzutragen.'] : [`Keine ${EXAM_CATS[flt].plural} anstehend`, 'Tippe auf +, um etwas einzutragen.'];
      return `${pills}<div class="card"><div class="card-h"><h2>Anstehend</h2><span class="small">${up.length}</span></div><div class="list">${up.map(e => `<div class="lp-wrap">${examLine(e)}${studyLine(e)}</div>`).join('') || empty(none[0], none[1])}</div></div>
        ${past.length ? `<details class="card"><summary style="cursor:pointer;font-weight:700">Vergangene (${past.length})</summary><div class="list" style="margin-top:8px">${past.map(examLine).join('')}</div></details>` : ''}`;
    }
    function paint() {
      root.innerHTML = `<div style="max-width:1100px;margin:0 auto"><div class="seg" style="margin-bottom:14px">${[['plan', 'Stundenplan'], ['klausuren', 'Klausuren & Termine'], ['vertretungen', 'Vertretungen']].map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        ${tab === 'plan' ? planHTML() : tab === 'vertretungen' ? vertHTML() : examsHTML()}</div>${tab === 'vertretungen' ? '' : '<button class="fab" data-new aria-label="Neu">+</button>'}`;
      // Der gewählte Reiter soll auf dem Handy ganz zu sehen sein
      for (const on of root.querySelectorAll('.seg > .on')) { const s = on.parentElement; s.scrollLeft = on.offsetLeft - s.offsetLeft - (s.clientWidth - on.offsetWidth) / 2; }
    }
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-vrefresh')) { if (!vBusy) vRefresh(); }
      else if (b.hasAttribute('data-vkurse')) kurseSheet();
      else if (b.dataset.vmode) { vAll = b.dataset.vmode === 'all'; ls.set('vp:all', vAll); paint(); }
      else if (b.dataset.flt) { flt = b.dataset.flt; paint(); }
      else if (b.dataset.tab) { tab = b.dataset.tab; paint(); }
      else if (b.dataset.day) { day = +b.dataset.day; paint(); }
      else if (b.dataset.lesson) editLesson(b.dataset.lesson);
      else if (b.dataset.add) { const [d, p] = b.dataset.add.split(':').map(Number); editLesson(null, { day: d, period: Math.min(p, periodTimes().length) }); }
      else if (b.dataset.study) studySheet(b.dataset.study);
      else if (b.dataset.exam) editExam(b.dataset.exam);
      else if (b.hasAttribute('data-times')) editTimes();
      else if (b.hasAttribute('data-new')) tab === 'plan' ? editLesson(null, { day }) : editExam(null, flt !== 'alle' ? { cat: flt, kind: flt === 'test' ? 'Test' : 'Schulaufgabe' } : {});
    });
    const off = onChange(t => { if (['lessons', 'exams', 'docs'].includes(t) || (t === 'todos' && tab === 'klausuren')) paint(); });
    paint();
    if (params.get('neu')) setTimeout(() => editExam(null), 200);
    return off;
  }
};

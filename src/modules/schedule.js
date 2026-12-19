import { esc, uid, today, relDay, fmtDate, daysBetween, WD, WD_LONG, wdIndex, pad } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { list, put, remove, get, getDoc, putDoc, onChange } from '../lib/store.js';
import { subjectList, subjectColor } from '../lib/subjects.js';
import { syncExam, unsyncExam, syncPendingExams } from '../lib/examcal.js';
import './schedule.css';

export const EXAM_KINDS = ['Schulaufgabe', 'Klausur', 'Kurzarbeit', 'Test', 'Ex', 'Referat', 'Abiturprüfung'];
const DEFAULT_TIMES = [['08:00', '08:45'], ['08:45', '09:30'], ['09:50', '10:35'], ['10:35', '11:20'], ['11:35', '12:20'], ['12:20', '13:05'], ['13:15', '14:00'], ['14:00', '14:45'], ['14:45', '15:30'], ['15:30', '16:15'], ['16:15', '17:00']];
export const periodTimes = () => (getDoc('schedule_times') || DEFAULT_TIMES);

export const upcomingExams = () => list('exams').filter(e => e.date && e.date >= today()).sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1);
export const lessonsOn = day => list('lessons').filter(l => +l.day === day).sort((a, b) => a.period - b.period);
export function examLine(e) {
  const n = daysBetween(today(), e.date);
  return `<button class="item exam-row" data-exam="${esc(e.id)}"><span class="exam-dot" style="background:${subjectColor(e.subject)}"></span><span class="main"><span class="t">${esc(e.kind || 'Klausur')} ${esc(e.subject)}</span>
    <span class="s">${esc(fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'long' }))}${e.time ? ' · ' + esc(e.time) : ''}${e.topic ? ' · ' + esc(e.topic) : ''}</span></span>
    ${e.date >= today() ? `<span class="chip exam-cd num ${n <= 3 ? 'bad' : n <= 7 ? 'warn' : ''}">${n === 0 ? 'heute' : n === 1 ? 'morgen' : 'in ' + n + ' T.'}</span>` : e.grade != null && e.grade !== '' ? `<span class="chip exam-cd num good">${esc(e.grade)}</span>` : ''}</button>`;
}

export function editExam(id) {
  const e = id ? get('exams', id) : { kind: 'Schulaufgabe', subject: '', date: today(), time: '', room: '', topic: '', grade: '' };
  if (!e) return;
  const s = sheet(id ? 'Klausur bearbeiten' : 'Neue Klausur', `<form id="ef">
    <div class="row"><label class="f"><span>Art</span><select name="kind">${EXAM_KINDS.map(k => `<option ${k === e.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <label class="f"><span>Fach</span><input name="subject" list="ex-dl" required value="${esc(e.subject)}" autofocus></label></div>
    <div class="row"><label class="f"><span>Datum</span><input type="date" name="date" required value="${esc(e.date)}"></label><label class="f"><span>Uhrzeit</span><input type="time" name="time" value="${esc(e.time || '')}"></label></div>
    <label class="f"><span>Thema / Stoff</span><textarea name="topic" style="min-height:70px">${esc(e.topic || '')}</textarea></label>
    <div class="row"><label class="f"><span>Raum</span><input name="room" value="${esc(e.room || '')}"></label><label class="f"><span>Note (danach)</span><input name="grade" inputmode="numeric" value="${esc(e.grade ?? '')}" placeholder="z. B. 11"></label></div>
    ${subjectList('ex-dl')}
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-del>Löschen</button>' : ''}<button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#ef');
  f.onsubmit = ev => {
    ev.preventDefault();
    const nid = id || uid();
    put('exams', nid, { ...(id ? get('exams', id) : {}), kind: f.kind.value, subject: f.subject.value.trim(), date: f.date.value, time: f.time.value, room: f.room.value.trim(), topic: f.topic.value.trim(), grade: f.grade.value.trim() });
    s.close(); toast('Gespeichert');
    syncExam(nid);
  };
  const d = s.el.querySelector('[data-del]');
  if (d) d.onclick = async () => { if (await confirmBox('Klausur löschen?', `${e.kind} ${e.subject} wird gelöscht.`)) { const old = get('exams', id); remove('exams', id); s.close(); unsyncExam(old); } };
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
  id: 'stundenplan', title: 'Stundenplan & Klausuren', short: 'Plan', icon: '🗓️',
  mount(root, { params }) {
    syncPendingExams();
    let tab = params.get('tab') || 'plan';
    let day = Math.min(4, wdIndex(new Date()));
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
        <div class="card" style="margin-top:10px"><div class="list">${dayL.length ? dayL.map(l => { const t = T[l.period - 1] || ['', ''], te = T[l.period - 1 + (l.len || 1) - 1] || t; return `<button class="item ${day === wd && np >= l.period && np < l.period + (l.len || 1) ? 'now' : ''}" data-lesson="${esc(l.id)}"><span class="sp-num num">${l.period}</span><span class="main"><span class="t"><i class="sp-dot" style="--c:${subjectColor(l.subject)}"></i>${esc(l.subject)}</span><span class="s">${t[0]}–${te[1]}${l.room ? ' · ' + esc(l.room) : ''}${l.teacher ? ' · ' + esc(l.teacher) : ''}</span></span></button>`; }).join('') : empty('Keine Stunden eingetragen')}</div>
        <div class="btn-row"><button class="btn ghost" data-add="${day}:${(dayL.length ? Math.max(...dayL.map(l => l.period + (l.len || 1))) : 1)}">+ Stunde am ${WD_LONG[day]}</button></div></div></div>`;
      return `<div class="row tight" style="justify-content:flex-end;margin-bottom:8px"><button class="btn ghost small" data-times>Zeiten ändern</button></div>${mobile}<div class="sp-desk card">${grid}</div>`;
    }
    function examsHTML() {
      const up = upcomingExams(), past = list('exams').filter(e => e.date && e.date < today()).sort((a, b) => a.date < b.date ? 1 : -1);
      return `<div class="card"><div class="card-h"><h2>Anstehend</h2><span class="small">${up.length}</span></div><div class="list">${up.map(examLine).join('') || empty('Keine Klausuren eingetragen', 'Tippe auf +, um eine einzutragen.')}</div></div>
        ${past.length ? `<details class="card"><summary style="cursor:pointer;font-weight:700">Vergangene (${past.length})</summary><div class="list" style="margin-top:8px">${past.map(examLine).join('')}</div></details>` : ''}`;
    }
    function paint() {
      root.innerHTML = `<div style="max-width:1100px;margin:0 auto"><div class="seg" style="margin-bottom:14px">${[['plan', 'Stundenplan'], ['klausuren', 'Klausuren']].map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        ${tab === 'plan' ? planHTML() : examsHTML()}</div><button class="fab" data-new aria-label="Neu">+</button>`;
    }
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tab) { tab = b.dataset.tab; paint(); }
      else if (b.dataset.day) { day = +b.dataset.day; paint(); }
      else if (b.dataset.lesson) editLesson(b.dataset.lesson);
      else if (b.dataset.add) { const [d, p] = b.dataset.add.split(':').map(Number); editLesson(null, { day: d, period: Math.min(p, periodTimes().length) }); }
      else if (b.dataset.exam) editExam(b.dataset.exam);
      else if (b.hasAttribute('data-times')) editTimes();
      else if (b.hasAttribute('data-new')) tab === 'plan' ? editLesson(null, { day }) : editExam(null);
    });
    const off = onChange(t => { if (['lessons', 'exams', 'docs'].includes(t)) paint(); });
    paint();
    if (params.get('neu')) setTimeout(() => editExam(null), 200);
    return off;
  }
};

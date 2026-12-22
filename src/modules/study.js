// Lernplan zu einer Prüfung: Themen eintragen, Vorschau ansehen, Hausaufgaben anlegen. Rechenregeln: lib/study.js
import { esc, uid, today, fmtDate, daysBetween, relDay, WD } from '../lib/util.js';
import { sheet, toast, confirmBox } from '../lib/ui.js';
import { list, get, put, remove } from '../lib/store.js';
import { examCat, examTitle } from '../lib/calendar.js';
import { fitState } from '../lib/fitness-data.js';
import { daySlot } from '../lib/fitness.js';
import { studyPlan, splitThemes, itemTitle, shift, WEIGHTS, MINUTES, PART } from '../lib/study.js';

export const studyTodos = id => list('todos').filter(t => t.study?.exam === id);
const openTodos = id => studyTodos(id).filter(t => !t.done);
export const removeOpenStudy = id => { const o = openTodos(id); o.forEach(t => remove('todos', t.id)); return o.length; };
export const openStudyCount = id => openTodos(id).length;
const hasSport = day => { try { return daySlot(fitState(), day).sports.some(s => !s.off); } catch { return false; } };
const dur = m => m < 60 ? `${m} Min.` : `${String(Math.round(m / 6) / 10).replace('.', ',')} Std.`;

/** Zeile unter einer anstehenden Prüfung */
export function studyLine(e) {
  if (examCat(e) === 'termin' || e.date <= today()) return '';
  const all = studyTodos(e.id), done = all.filter(t => t.done).length, late = all.filter(t => !t.done && t.due < today()).length;
  const text = !all.length ? 'Lernplan erstellen' : done === all.length ? 'Lernplan geschafft' : `Lernplan: ${done} von ${all.length} erledigt`;
  return `<button class="lp-line" data-study="${esc(e.id)}"><span>${text}</span>${late ? `<span class="chip warn">${late} verpasst, neu verteilen</span>` : ''}<span aria-hidden="true">›</span></button>`;
}

export function studySheet(id) {
  const e = get('exams', id); if (!e) return;
  const td = today(), n = daysBetween(td, e.date);
  if (n < 1) return toast('Der Lernplan geht nur für Prüfungen ab morgen');
  const old = e.plan, mine = studyTodos(id), doneToday = mine.some(t => t.done && t.due === td);
  // Beim Neuverteilen: Was schon gelernt ist, kommt nur noch zum Wiederholen dran
  const learnt = new Set(), pending = new Set();
  for (const t of mine) if (t.study.part === 'neu') for (const x of t.study.ts || []) (t.done ? learnt : pending).add(x);
  const known = t => learnt.has(t) && !pending.has(t);
  const start = doneToday && n > 1 ? shift(td, 1) : td;
  const st = {
    w: Object.fromEntries((old?.themes || []).map(x => [x.t, x.w])), min: old?.min || 45, days: old?.days || [0, 1, 2, 3, 4, 5, 6],
    from: old?.from > start ? old.from : !old && n > 14 ? shift(e.date, -14) : start, sport: old?.sport ?? true, time: old?.time || ''
  };
  if (st.from >= e.date) st.from = start;
  const s = sheet(`Lernplan ${e.subject || examTitle(e)}`, `<form class="lp">
    <p class="muted">Prüfung am ${esc(fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${n === 1 ? 'das ist morgen' : `noch ${n} Tage`}.</p>
    <label class="f"><span>Was kommt dran? Ein Thema pro Zeile</span><textarea name="themes" rows="5" placeholder="Ableitungen&#10;Kurvendiskussion&#10;Integrale">${esc(old ? old.themes.map(x => x.t).join('\n') : splitThemes(e.topic).join('\n'))}</textarea></label>
    <div data-w></div>
    <div class="f"><span>Wie lange pro Tag?</span><div class="lp-chips">${MINUTES.map(m => `<button type="button" class="chip" data-min="${m}">${m} Min.</button>`).join('')}</div></div>
    <div class="f"><span>An welchen Tagen?</span><div class="lp-chips">${WD.map((w, i) => `<button type="button" class="chip" data-wd="${i}">${w}</button>`).join('')}</div></div>
    <div class="row"><label class="f"><span>Ab wann?</span><input type="date" name="from" min="${td}" max="${shift(e.date, -1)}" value="${st.from}"></label>
      <label class="f"><span>Uhrzeit (freiwillig)</span><input type="time" name="time" value="${esc(st.time)}"></label></div>
    <p class="small">Mit Uhrzeit bekommst du an jedem Lerntag eine Mitteilung.</p>
    <label class="check lp-sport" data-sportrow><input type="checkbox" name="sport" ${st.sport ? 'checked' : ''}> An Tagen mit Sport nur halb so lange</label>
    <div data-pre></div>
    <div class="btn-row">${old ? '<button type="button" class="btn ghost" data-off>Plan löschen</button>' : ''}<button class="btn">${old ? 'Neu verteilen' : 'Hausaufgaben erstellen'}</button></div></form>`, { wide: true });
  const f = s.el.querySelector('form'), W = f.querySelector('[data-w]'), P = f.querySelector('[data-pre]');
  let plan = [], names = [];
  const paintW = () => {
    names = splitThemes(f.themes.value);
    W.innerHTML = names.length ? `<div class="f"><span>Wie gut kannst du das schon?</span>${names.map((t, i) => `<div class="lp-t"><b>${esc(t)}</b><div class="seg">${Object.entries(WEIGHTS).map(([k, l]) => `<button type="button" data-th="${i}" data-v="${k}" class="${(st.w[t] || 2) === +k ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}</div>` : '';
  };
  const calc = () => {
    f.querySelectorAll('[data-min]').forEach(b => b.classList.toggle('on', +b.dataset.min === st.min));
    f.querySelectorAll('[data-wd]').forEach(b => b.classList.toggle('on', st.days.includes(+b.dataset.wd)));
    let sport = false; for (let d = td; d < e.date && !sport; d = shift(d, 1)) sport = hasSport(d);
    f.querySelector('[data-sportrow]').style.display = sport ? '' : 'none';
    const from = f.from.value && f.from.value > start ? f.from.value : start;
    plan = studyPlan({ themes: names.map(t => ({ t, w: Math.max(1, (st.w[t] || 2) - (learnt.has(t) && !known(t) ? 1 : 0)), known: known(t) })), from, exam: e.date, min: st.min, days: st.days, half: d => f.sport.checked && hasSport(d) });
    const sum = plan.reduce((a, d) => a + d.items.reduce((x, i) => x + i.min, 0), 0);
    P.innerHTML = plan.length ? `<div class="lp-pre"><b>${plan.length} ${plan.length === 1 ? 'Lerntag' : 'Lerntage'}, zusammen ${dur(sum)}</b>${plan.map(d => `<div><span class="lp-d">${esc(fmtDate(d.date))}</span><span>${d.items.map(i => `${esc(itemTitle(i))} <small>${i.min} Min.</small>`).join('<br>')}</span></div>`).join('')}</div>`
      : `<p class="small lp-none">${names.length ? 'So bleibt kein Lerntag übrig. Nimm mehr Wochentage oder fang früher an.' : 'Sobald du Themen einträgst, siehst du hier deinen Plan.'}</p>`;
  };
  f.themes.oninput = () => { paintW(); calc(); };
  f.from.onchange = f.sport.onchange = calc;
  f.onclick = async ev => {
    const b = ev.target.closest('button'); if (!b) return; const x = b.dataset;
    if (x.th) { st.w[names[+x.th]] = +x.v; paintW(); calc(); }
    else if (x.min) { st.min = +x.min; calc(); }
    else if (x.wd) { const d = +x.wd; st.days = st.days.includes(d) ? st.days.filter(y => y !== d) : [...st.days, d].sort(); calc(); }
    else if ('off' in x && await confirmBox('Lernplan löschen?', `Noch offene Hausaufgaben aus diesem Plan (${openStudyCount(id)}) werden gelöscht. Erledigte bleiben.`)) {
      removeOpenStudy(id); const { plan: _p, ...rest } = get('exams', id) || {}; if (rest.date) put('exams', id, rest); s.close(); toast('Lernplan gelöscht');
    }
  };
  f.onsubmit = ev => {
    ev.preventDefault();
    if (!names.length) { toast('Trag mindestens ein Thema ein'); return f.themes.focus(); }
    if (!plan.length) return toast('So bleibt kein Lerntag übrig');
    const cur = get('exams', id); if (!cur) return s.close();
    removeOpenStudy(id);
    const now = Date.now(), pre = cur.subject || examTitle(cur); let k = 0;
    for (const d of plan) d.items.forEach((it, i) => put('todos', uid(), {
      title: `${pre}: ${itemTitle(it)} (${it.min} Min.)`.slice(0, 300), kind: 'ha', subject: cur.subject || '', due: d.date, time: i === 0 && f.time.value ? f.time.value : null,
      notes: PART[it.part][1] + (it.part === 'alles' ? '\n\n' + it.ts.map(t => '• ' + t).join('\n') : ''), done: false, created: new Date(now + k++).toISOString(), study: { exam: id, part: it.part, ts: it.ts }
    }));
    put('exams', id, { ...cur, topic: cur.topic || names.join('\n'), plan: { themes: names.map(t => ({ t, w: st.w[t] || 2 })), min: st.min, days: st.days, from: f.from.value || start, sport: f.sport.checked, time: f.time.value } });
    s.close(); toast(`${k} ${k === 1 ? 'Hausaufgabe' : 'Hausaufgaben'} angelegt, los geht es ${relDay(plan[0].date)}`);
  };
  paintW(); calc();
}

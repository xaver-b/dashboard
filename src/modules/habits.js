import { esc, uid, today, isoDate, addDays, parseDate, fmtDate, dayOfYear, debounce, daysBetween } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { list, put, remove, get, onChange, getDoc, putDoc } from '../lib/store.js';
import './habits.css';

export const QUESTIONS = [
  'Wofür bist du heute dankbar?', 'Was hat dich heute zum Lachen gebracht?', 'Was hast du heute gelernt?', 'Worauf bist du heute stolz?',
  'Was würdest du heute anders machen?', 'Wer hat dir heute geholfen – oder wem hast du geholfen?', 'Was war der schönste Moment heute?',
  'Was hat dich heute Energie gekostet?', 'Was gibt dir gerade Energie?', 'Was willst du morgen auf jeden Fall schaffen?',
  'Welche Sorge kannst du heute loslassen?', 'Was hast du heute zum ersten Mal gemacht?', 'Mit wem würdest du gern mehr Zeit verbringen?',
  'Was hat dich heute überrascht?', 'Welches Lied passt zu deinem Tag?', 'Was war heute schwierig, und wie bist du damit umgegangen?',
  'Wofür hast du heute zu wenig Zeit gehabt?', 'Was hat dich heute motiviert?', 'Welche kleine Sache hat deinen Tag besser gemacht?',
  'Was möchtest du in einem Jahr über diese Woche denken?', 'Welche Gewohnheit tut dir gerade gut?', 'Was hast du heute für deinen Körper getan?',
  'Was hast du heute für deinen Kopf getan?', 'Worüber hast du heute viel nachgedacht?', 'Was war heute leichter als gedacht?',
  'Wem solltest du mal wieder schreiben?', 'Was ist dein Ziel für diese Woche?', 'Was hat dich heute genervt – und warum?',
  'Wann warst du heute richtig konzentriert?', 'Was würde dein Tag-in-einem-Satz sein?', 'Was hättest du heute gern mehr gemacht?',
  'Welche Entscheidung von heute war gut?', 'Wo warst du heute mutig?', 'Was nimmst du dir für morgen vor?', 'Was hat dich heute ruhig gemacht?',
  'Was war heute los?', 'Was war heute dein bester Gedanke?', 'Wie hast du heute jemandem eine Freude gemacht?', 'Was möchtest du nicht vergessen?'
];
export const questionFor = day => QUESTIONS[dayOfYear(parseDate(day)) % QUESTIONS.length];
export const LOS = 'Was war heute los?';
/* Die zwei Tagebuch-Fragen eines Tages: gespeicherte Wahl, sonst zuletzt genutzter Standard, sonst Tagesfrage + "Was war heute los?" */
export function journalQs(day, j = get('journal', day) || {}) {
  const def = getDoc('journal_questions');
  const d1 = Array.isArray(def) && def[0] ? def[0] : questionFor(day);
  const d2 = Array.isArray(def) && def[1] ? def[1] : LOS;
  const q1 = j.question || d1;
  let q2 = j.question2 || (j.text ? LOS : d2);
  if (q2 === q1) q2 = [LOS, ...QUESTIONS].find(x => x !== q1);
  return [q1, q2];
}
export const habitsActive = () => list('habits').filter(h => !h.archived).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export const isDone = (hid, day) => !!get('habit_logs', hid + '|' + day)?.done;
export function toggleHabit(hid, day = today()) {
  const id = hid + '|' + day;
  if (isDone(hid, day)) remove('habit_logs', id); else put('habit_logs', id, { habit: hid, date: day, done: true });
}
export function streak(hid) {
  let n = 0, d = new Date();
  if (!isDone(hid, isoDate(d))) d = addDays(d, -1);
  while (isDone(hid, isoDate(d)) && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}
export function habitRow(h, day = today()) {
  const on = isDone(h.id, day), s = streak(h.id);
  return `<div class="item"><button class="tick ${on ? 'on' : ''}" data-habit="${esc(h.id)}" data-hday="${day}" aria-label="${esc(h.name)} ${on ? 'nicht erledigt' : 'erledigt'}">✓</button>
    <span class="hb-em">${esc(h.emoji || '✅')}</span><span class="main"><span class="t">${esc(h.name)}</span></span>${s ? `<span class="chip ${s >= 7 ? 'good' : ''}">🔥 ${s}</span>` : ''}</div>`;
}

/* ---- Verlauf: Habits (Balken) + Schlaf (Linie) in 30-Tage-Zyklen ---- */
const CYCLE_LEN = 30, SLEEP_MAX = 12;
const cycleAnchor = () => getDoc('habits_cycle_start') || '2026-12-19';
const currentCycle = () => Math.max(0, Math.floor(daysBetween(cycleAnchor(), today()) / CYCLE_LEN));
const fmtShort = d => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`;
const fmtH = n => String(Math.round(n * 10) / 10).replace('.', ',');
function chartHTML(cyc, sel) {
  const anchor = parseDate(cycleAnchor()), t = today(), cur = currentCycle();
  const H = habitsActive(), ids = new Set(H.map(h => h.id)), nH = Math.max(H.length, 1);
  const counts = {};
  for (const l of list('habit_logs')) if (l.done && ids.has(l.habit)) counts[l.date] = (counts[l.date] || 0) + 1;
  const start = addDays(anchor, cyc * CYCLE_LEN), days = Array.from({ length: CYCLE_LEN }, (_, i) => isoDate(addDays(start, i)));
  const W = 640, Ht = 260, L = 34, R = 34, T = 16, B = 28, pw = W - L - R, ph = Ht - T - B, sw = pw / CYCLE_LEN;
  const hy = v => T + ph - (v / nH) * ph, sy = v => T + ph - (Math.min(v, SLEEP_MAX) / SLEEP_MAX) * ph, cx = i => L + sw * (i + .5);
  let bars = '', pts = [], hs = 0, hn = 0, ss = 0, sn = 0, hit = '', xl = '';
  days.forEach((d, i) => {
    const future = d > t, c = counts[d] || 0, sl = get('journal', d)?.sleep, hasS = typeof sl === 'number' && !isNaN(sl);
    if (!future) { hn++; hs += c; }
    if (d === sel) bars += `<rect class="hc-sel" x="${(L + sw * i).toFixed(1)}" y="${T}" width="${sw.toFixed(1)}" height="${ph}"/>`;
    if (d === t) bars += `<rect class="hc-today" x="${(L + sw * i).toFixed(1)}" y="${T}" width="${sw.toFixed(1)}" height="${ph}"/>`;
    if (!future && c) bars += `<rect class="hc-bar ${d === t ? 'today' : ''}" x="${(L + sw * i + sw * .18).toFixed(1)}" y="${hy(c).toFixed(1)}" width="${(sw * .64).toFixed(1)}" height="${(T + ph - hy(c)).toFixed(1)}" rx="2"/>`;
    if (!future && hasS) { sn++; ss += sl; pts.push([cx(i), sy(sl)]); }
    const tip = `${fmtDate(d)}: ${future ? 'noch offen' : `${c} / ${H.length} Habits${hasS ? ', Schlaf ' + fmtH(sl) + ' h' : ''}`}`;
    hit += `<rect class="hc-hit" data-cd="${d}" data-future="${future ? 1 : 0}" data-tip="${esc(tip)}" x="${(L + sw * i).toFixed(1)}" y="${T}" width="${sw.toFixed(1)}" height="${ph}"><title>${esc(tip)}</title></rect>`;
    if (i % 5 === 0 || i === CYCLE_LEN - 1 || d === t) xl += `<text class="hc-tx" x="${cx(i).toFixed(1)}" y="${Ht - 10}" text-anchor="middle">${parseDate(d).getDate()}</text>`;
  });
  let grid = '', yl = '';
  for (let k = 0; k <= 4; k++) {
    const y = T + ph - (k / 4) * ph;
    grid += `<line class="hc-grid" x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    yl += `<text class="hc-ty sl" x="${W - R + 6}" y="${(y + 3.5).toFixed(1)}">${SLEEP_MAX * k / 4}</text>`;
  }
  const step = Math.max(1, Math.ceil(nH / 5)), ticks = [];
  for (let v = 0; v <= nH; v += step) ticks.push(v);
  if (nH - ticks[ticks.length - 1] >= step / 2) ticks.push(nH); else ticks[ticks.length - 1] = nH;
  for (const v of ticks) yl += `<text class="hc-ty" x="${L - 6}" y="${(hy(v) + 3.5).toFixed(1)}" text-anchor="end">${v}</text>`;
  const line = pts.length > 1 ? `<polyline class="hc-line" points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}"/>` : '';
  const dots = pts.map(p => `<circle class="hc-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.4"/>`).join('');
  const end = addDays(start, CYCLE_LEN - 1);
  return `<div class="card"><div class="card-h"><h2>Verlauf</h2>
      <div class="hc-nav"><button class="icon-btn" data-cyc="-1" aria-label="Voriger Zyklus" ${cyc <= 0 ? 'disabled' : ''}>‹</button>
      <button class="icon-btn" data-cyc="1" aria-label="Nächster Zyklus" ${cyc >= cur ? 'disabled' : ''}>›</button></div></div>
    <div class="hc-head"><b>Zyklus ${cyc + 1} · ${fmtShort(start)}–${fmtShort(end)}</b>
      <span class="small">Ø Habits/Tag <b class="num">${hn ? fmtH(hs / hn) : '–'}</b> · Ø Schlaf <b class="num">${sn ? fmtH(ss / sn) + ' h' : '–'}</b></span></div>
    <div class="hc-legend small"><span><i class="hc-sw bar"></i>Habits</span><span><i class="hc-sw sl"></i>Schlaf</span></div>
    <svg class="hc-svg" viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Habits pro Tag und Schlafstunden">${grid}${bars}${line}${dots}${yl}${xl}${hit}</svg>
    <div class="small hc-info" id="hc-info">Tag antippen: Details und Wechsel zu diesem Tag</div></div>`;
}

function editHabit(id) {
  const h = id ? get('habits', id) : { name: '', emoji: '✅', archived: false };
  const s = sheet(id ? 'Habit bearbeiten' : 'Neuer Habit', `<form id="hf">
    <div class="row"><label class="f" style="flex:0 0 80px"><span>Symbol</span><input name="emoji" value="${esc(h.emoji || '✅')}" maxlength="4" style="text-align:center;font-size:20px"></label>
    <label class="f"><span>Name</span><input name="name" required maxlength="80" value="${esc(h.name)}" placeholder="z. B. 8 Gläser Wasser" autofocus></label></div>
    <div class="row tight" style="flex-wrap:wrap;margin-top:10px">${['💧', '📚', '🏃', '🧘', '😴', '🦷', '🥗', '📵', '🎸', '✍️', '🚶', '💪'].map(e => `<button type="button" class="btn ghost small" data-em="${e}">${e}</button>`).join('')}</div>
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-arch>Archivieren</button>' : ''}<button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#hf');
  s.el.querySelectorAll('[data-em]').forEach(b => b.onclick = () => { f.emoji.value = b.dataset.em; });
  f.onsubmit = e => { e.preventDefault(); if (!f.name.value.trim()) return toast('Trag einen Namen ein'); put('habits', id || uid(), { ...h, name: f.name.value.trim(), emoji: f.emoji.value.trim() || '✅', order: h.order ?? Date.now() }); s.close(); };
  const a = s.el.querySelector('[data-arch]');
  if (a) a.onclick = async () => { if (await confirmBox('Archivieren?', `„${h.name}“ wird ausgeblendet. Die bisherigen Haken bleiben gespeichert.`, 'Archivieren', false)) { put('habits', id, { ...h, archived: true }); s.close(); } };
}

export default {
  id: 'habits', title: 'Habits & Tagebuch', short: 'Habits', icon: '🌱',
  mount(root, { params }) {
    let day = params.get('d') || today();
    let typing = false;
    let cyc = currentCycle();
    function journalHTML() {
      const j = get('journal', day) || {};
      const [q1, q2] = journalQs(day, j), a2 = j.answer2 ?? (j.question2 ? '' : j.text) ?? '';
      const sel = (id, cur, other) => `<select id="${id}" class="jr-q" aria-label="Frage wählen">${(QUESTIONS.includes(cur) ? QUESTIONS : [cur, ...QUESTIONS]).filter(x => x === cur || x !== other).map(x => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
      return `<div class="card"><div class="card-h"><h2>Tagebuch</h2><span class="small" id="jr-saved"></span></div>
        <div class="small" style="margin-bottom:6px">Wie war dein Tag? (1–10)</div>
        <div class="rating">${Array.from({ length: 10 }, (_, i) => `<button data-rate="${i + 1}" class="${j.rating === i + 1 ? 'on' : ''}" style="--h:${(i) * 12}">${i + 1}</button>`).join('')}</div>
        <div class="jr-box">${sel('jr-q1', q1, q2)}<textarea id="jr-a" style="min-height:70px" placeholder="Deine Antwort" aria-label="Antwort 1">${esc(j.answer || '')}</textarea></div>
        <div class="jr-box">${sel('jr-q2', q2, q1)}<textarea id="jr-t" style="min-height:70px" placeholder="Deine Antwort" aria-label="Antwort 2">${esc(a2)}</textarea></div></div>`;
    }
    function historyHTML() {
      const days = Array.from({ length: 30 }, (_, i) => isoDate(addDays(new Date(), i - 29)));
            const H = habitsActive(), d14 = days.slice(-14);
      return `<div class="card"><div class="card-h"><h2>Letzte 14 Tage</h2></div>
        ${H.length ? `<div class="hb-grid" style="grid-template-columns:minmax(80px,1fr) repeat(14,minmax(14px,22px))"><span></span>${d14.map(d => `<span class="hb-d">${parseDate(d).getDate()}</span>`).join('')}
        ${H.map(h => `<span class="hb-n">${esc(h.emoji || '')} ${esc(h.name)}</span>${d14.map(d => `<i class="${isDone(h.id, d) ? 'on' : ''}"></i>`).join('')}`).join('')}</div>` : ''}</div>`;
    }
    function paint() {
      const H = habitsActive(), done = H.filter(h => isDone(h.id, day)).length;
      root.innerHTML = `<div style="max-width:1100px;margin:0 auto">
        <div class="row tight" style="gap:8px;margin-bottom:12px"><button class="icon-btn" data-dd="-1" aria-label="Vortag">‹</button>
          <b style="flex:1;text-align:center">${day === today() ? 'Heute, ' : ''}${esc(fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</b>
          <button class="icon-btn" data-dd="1" aria-label="Nächster Tag" ${day >= today() ? 'disabled' : ''}>›</button></div>
        <div class="grid two"><div class="card"><div class="card-h"><h2>Habits</h2><span class="small hb-count num">${done} / ${H.length}</span></div>
          <div class="list">${H.map(h => habitRow(h, day)).join('') || empty('Noch keine Habits', 'Leg unten deinen ersten an.')}</div>
          <div class="btn-row"><button class="btn ghost" data-newh>+ Habit</button>${H.length ? '<button class="btn ghost" data-manage>Bearbeiten</button>' : ''}</div>
          <label class="f hb-sleep"><span>Schlaf (Stunden)</span><input id="hb-sleep" type="text" inputmode="decimal" placeholder="z. B. 7,5" value="${typeof (get('journal', day) || {}).sleep === 'number' ? fmtH(get('journal', day).sleep) : ''}"></label></div>
          ${journalHTML()}</div>
        <div style="margin-top:12px">${chartHTML(cyc, day)}</div>
        <div style="margin-top:12px">${historyHTML()}</div></div>`;
      const a = root.querySelector('#jr-a'), t = root.querySelector('#jr-t');
      const onType = () => { typing = true; saveSoon(); };
      a.oninput = onType; t.oninput = onType;
      root.querySelectorAll('.jr-q').forEach(q => q.onchange = () => { saveJournal(); paint(); });
      const sl = root.querySelector('#hb-sleep');
      const saveSleep = () => {
        const raw = sl.value.trim().replace(',', '.'), { sleep: old, ...rest } = get('journal', day) || {};
        const n = raw === '' ? null : Number(raw);
        if (n !== null && isNaN(n)) { sl.value = typeof old === 'number' ? fmtH(old) : ''; return; }
        const v = n === null ? null : Math.min(16, Math.max(0, Math.round(n * 2) / 2));
        if (v === null && typeof old !== 'number') return;
        if (v === old) { sl.value = fmtH(v); return; }
        put('journal', day, v === null ? { ...rest, date: day } : { ...rest, date: day, sleep: v });
      };
      sl.onchange = saveSleep; sl.onkeydown = e => { if (e.key === 'Enter') sl.blur(); };
    }
    const saveJournal = () => {
      const a = root.querySelector('#jr-a'), t = root.querySelector('#jr-t'), q1 = root.querySelector('#jr-q1'), q2 = root.querySelector('#jr-q2'); if (!a) return;
      const j = get('journal', day) || {}, old = getDoc('journal_questions');
      put('journal', day, { ...j, date: day, question: q1.value, answer: a.value, question2: q2.value, answer2: t.value });
      if (!Array.isArray(old) || old[0] !== q1.value || old[1] !== q2.value) putDoc('journal_questions', [q1.value, q2.value]);
      typing = false; const s = root.querySelector('#jr-saved'); if (s) s.textContent = 'gespeichert';
    };
    const saveSoon = debounce(saveJournal, 700);
    const showTip = e => { const r = e.target.closest?.('[data-cd]'), i = root.querySelector('#hc-info'); if (r && i) i.textContent = r.dataset.tip; };
    root.addEventListener('mouseover', showTip);
    root.addEventListener('click', e => {
      const r = e.target.closest?.('[data-cd]'); if (!r) return;
      if (r.dataset.future === '1' || r.dataset.cd === day) { showTip(e); return; }
      if (typing) saveJournal(); day = r.dataset.cd; paint();
      const i = root.querySelector('#hc-info'), n = root.querySelector(`[data-cd="${day}"]`); if (i && n) i.textContent = n.dataset.tip;
    });
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.habit) { if (typing) saveJournal(); toggleHabit(b.dataset.habit, b.dataset.hday); }
      else if (b.dataset.cyc) { const n = cyc + +b.dataset.cyc; if (n >= 0 && n <= currentCycle()) { cyc = n; paint(); } }
      else if (b.dataset.rate) { if (typing) saveJournal(); const j = get('journal', day) || {}; const r = +b.dataset.rate; put('journal', day, { ...j, date: day, rating: j.rating === r ? null : r }); }
      else if (b.dataset.dd) { if (typing) saveJournal(); const n = isoDate(addDays(parseDate(day), +b.dataset.dd)); if (n <= today()) { day = n; paint(); } }
      else if (b.hasAttribute('data-newh')) editHabit(null);
      else if (b.hasAttribute('data-manage')) {
        const s = sheet('Habits bearbeiten', `<div class="list">${habitsActive().map((h, i, arr) => `<div class="item"><span class="hb-em">${esc(h.emoji)}</span><span class="main"><span class="t">${esc(h.name)}</span></span>
          <button class="icon-btn" data-up="${esc(h.id)}" ${i ? '' : 'disabled'} aria-label="Nach oben">↑</button><button class="icon-btn" data-down="${esc(h.id)}" ${i < arr.length - 1 ? '' : 'disabled'} aria-label="Nach unten">↓</button><button class="icon-btn" data-eh="${esc(h.id)}" aria-label="Bearbeiten">✎</button></div>`).join('')}</div>`);
        s.el.addEventListener('click', ev => {
          const x = ev.target.closest('button'); if (!x) return;
          if (x.dataset.eh) { s.close(); editHabit(x.dataset.eh); return; }
          const id = x.dataset.up || x.dataset.down; if (!id) return;
          const arr = habitsActive(), i = arr.findIndex(h => h.id === id), j = i + (x.dataset.up ? -1 : 1);
          if (j < 0 || j >= arr.length) return;
          [arr[i], arr[j]] = [arr[j], arr[i]]; arr.forEach((h, k) => put('habits', h.id, { ...h, order: k }));
          s.close(); root.querySelector('[data-manage]')?.click();
        });
      }
    });
    const off = onChange((t, src) => { if (['habits', 'habit_logs'].includes(t) || (t === 'journal' && (!typing || src === 'remote'))) { if (!typing) paint(); } });
    // Seite wird verlassen oder neu geladen: nicht auf die Tipp-Pause warten
    const leave = () => { if (typing) saveJournal(); }, onVis = () => { if (document.visibilityState === 'hidden') leave(); };
    document.addEventListener('visibilitychange', onVis); window.addEventListener('pagehide', leave);
    paint();
    return () => { leave(); off(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', leave); };
  }
};

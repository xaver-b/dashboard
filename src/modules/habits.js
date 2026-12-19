import { esc, uid, today, isoDate, addDays, parseDate, fmtDate, dayOfYear, debounce } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { list, put, remove, get, onChange } from '../lib/store.js';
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
  'Was war heute dein bester Gedanke?', 'Wie hast du heute jemandem eine Freude gemacht?', 'Was möchtest du nicht vergessen?'
];
export const questionFor = day => QUESTIONS[dayOfYear(parseDate(day)) % QUESTIONS.length];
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

function editHabit(id) {
  const h = id ? get('habits', id) : { name: '', emoji: '✅', archived: false };
  const s = sheet(id ? 'Habit bearbeiten' : 'Neuer Habit', `<form id="hf">
    <div class="row"><label class="f" style="flex:0 0 80px"><span>Symbol</span><input name="emoji" value="${esc(h.emoji || '✅')}" maxlength="4" style="text-align:center;font-size:20px"></label>
    <label class="f"><span>Name</span><input name="name" required maxlength="80" value="${esc(h.name)}" placeholder="z. B. 8 Gläser Wasser" autofocus></label></div>
    <div class="row tight" style="flex-wrap:wrap;margin-top:10px">${['💧', '📚', '🏃', '🧘', '😴', '🦷', '🥗', '📵', '🎸', '✍️', '🚶', '💪'].map(e => `<button type="button" class="btn ghost small" data-em="${e}">${e}</button>`).join('')}</div>
    <div class="btn-row">${id ? '<button type="button" class="btn ghost" data-arch>Archivieren</button>' : ''}<button class="btn">Speichern</button></div></form>`);
  const f = s.el.querySelector('#hf');
  s.el.querySelectorAll('[data-em]').forEach(b => b.onclick = () => { f.emoji.value = b.dataset.em; });
  f.onsubmit = e => { e.preventDefault(); put('habits', id || uid(), { ...h, name: f.name.value.trim(), emoji: f.emoji.value.trim() || '✅', order: h.order ?? Date.now() }); s.close(); };
  const a = s.el.querySelector('[data-arch]');
  if (a) a.onclick = async () => { if (await confirmBox('Archivieren?', `„${h.name}“ wird ausgeblendet. Die bisherigen Haken bleiben gespeichert.`, 'Archivieren', false)) { put('habits', id, { ...h, archived: true }); s.close(); } };
}

export default {
  id: 'habits', title: 'Habits & Tagebuch', short: 'Habits', icon: '🌱',
  mount(root, { params }) {
    let day = params.get('d') || today();
    let typing = false;
    function journalHTML() {
      const j = get('journal', day) || {};
      const q = j.question || questionFor(day);
      return `<div class="card"><div class="card-h"><h2>Tagebuch</h2><span class="small" id="jr-saved"></span></div>
        <div class="small" style="margin-bottom:6px">Wie war dein Tag? (1–10)</div>
        <div class="rating">${Array.from({ length: 10 }, (_, i) => `<button data-rate="${i + 1}" class="${j.rating === i + 1 ? 'on' : ''}" style="--h:${(i) * 12}">${i + 1}</button>`).join('')}</div>
        <label class="f"><span>❓ ${esc(q)}</span><textarea id="jr-a" style="min-height:70px" placeholder="Deine Antwort">${esc(j.answer || '')}</textarea></label>
        <label class="f"><span>Was war heute los?</span><textarea id="jr-t" placeholder="Ein paar Sätze reichen">${esc(j.text || '')}</textarea></label></div>`;
    }
    function historyHTML() {
      const days = Array.from({ length: 30 }, (_, i) => isoDate(addDays(new Date(), i - 29)));
      const bars = days.map((d, i) => { const r = get('journal', d)?.rating; return `<button class="hb-bar ${d === day ? 'sel' : ''}" data-goto="${d}" title="${esc(fmtDate(d))}${r ? ': ' + r : ''}" style="left:${(i / 30) * 100}%;height:${r ? r * 10 : 3}%;--h:${r ? (r - 1) * 12 : 0};${r ? '' : 'opacity:.25'}"></button>`; }).join('');
      const H = habitsActive(), d14 = days.slice(-14);
      return `<div class="card"><div class="card-h"><h2>Letzte 30 Tage</h2></div><div class="hb-chart">${bars}</div>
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
          <div class="btn-row"><button class="btn ghost" data-newh>+ Habit</button>${H.length ? '<button class="btn ghost" data-manage>Bearbeiten</button>' : ''}</div></div>
          ${journalHTML()}</div>
        <div style="margin-top:12px">${historyHTML()}</div></div>`;
      const a = root.querySelector('#jr-a'), t = root.querySelector('#jr-t');
      const onType = () => { typing = true; saveSoon(); };
      a.oninput = onType; t.oninput = onType;
    }
    const saveJournal = () => {
      const a = root.querySelector('#jr-a'), t = root.querySelector('#jr-t'); if (!a) return;
      const j = get('journal', day) || {};
      put('journal', day, { ...j, date: day, question: j.question || questionFor(day), answer: a.value, text: t.value });
      typing = false; const s = root.querySelector('#jr-saved'); if (s) s.textContent = 'gespeichert';
    };
    const saveSoon = debounce(saveJournal, 700);
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.habit) toggleHabit(b.dataset.habit, b.dataset.hday);
      else if (b.dataset.rate) { if (typing) saveJournal(); const j = get('journal', day) || {}; const r = +b.dataset.rate; put('journal', day, { ...j, date: day, question: j.question || questionFor(day), rating: j.rating === r ? null : r }); }
      else if (b.dataset.dd) { if (typing) saveJournal(); const n = isoDate(addDays(parseDate(day), +b.dataset.dd)); if (n <= today()) { day = n; paint(); } }
      else if (b.dataset.goto) { if (typing) saveJournal(); day = b.dataset.goto; paint(); }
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
    paint();
    void toast;
    return () => { if (typing) saveJournal(); off(); };
  }
};

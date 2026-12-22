// Fitness: Trainingsplan für zu Hause. Ansichten „Heute“ (Training abhaken), „Woche“ (Übersicht, Gewicht) und „Einstellungen“.
// Planlogik: lib/fitness.js (rein regelbasiert), Daten: lib/fitness-data.js, Eingabe-Blätter: fitness-setup.js
import { esc, ls, today, fmtDate, WD } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { onChange } from '../lib/store.js';
import { FEEDBACK, dayPlan, daySlot, dayStatus, nextTraining, weekInfo, targetText, loadText, loadsFor, versionFor, sickPeriods, mondayOf, shiftDay } from '../lib/fitness.js';
import { fitState, saveLog, removeLog, saveWeight, removeWeight, endSick, removeSick } from '../lib/fitness-data.js';
import { setupView, onceSheet, occurrenceSheet, sickSheet, num } from './fitness-setup.js';
import './zukunft.css'; // Fortschrittsbalken
import './fitness.css';

const TABS = [['heute', 'Heute'], ['woche', 'Woche'], ['plan', 'Einstellungen']];
const STATUS = { fertig: ['Geschafft', 'good'], angefangen: ['Angefangen', 'warn'], verpasst: ['Verpasst', ''], heute: ['Heute', 'accent'], geplant: ['Geplant', ''], krank: ['Pause', 'warn'] };
const longDay = day => fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' });

/** Gewichtsverlauf als kleine Kurve (Abstände nach Datum) */
function weightChart(all) {
  const pts = all.slice(-30); if (pts.length < 2) return '';
  const W = 320, H = 110, P = 10, t = d => Date.parse(d + 'T12:00'), t0 = t(pts[0].date), t1 = t(pts[pts.length - 1].date);
  const lo = Math.min(...pts.map(p => p.kg)), hi = Math.max(...pts.map(p => p.kg)), span = Math.max(hi - lo, 1), mid = (hi + lo) / 2;
  const xy = pts.map(p => [P + (t(p.date) - t0) / (t1 - t0 || 1) * (W - 2 * P), H / 2 - (p.kg - mid) / span * (H - 2 * P)].map(n => n.toFixed(1)));
  return `<svg class="ft-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gewicht von ${num(pts[0].kg)} auf ${num(pts[pts.length - 1].kg)} kg"><polyline points="${xy.map(p => p.join(',')).join(' ')}"/>${xy.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join('')}</svg>
    <div class="ft-axis small num"><span>${esc(fmtDate(pts[0].date, { day: 'numeric', month: 'short' }))}</span><span>${num(lo)} bis ${num(hi)} kg</span><span>${esc(fmtDate(pts[pts.length - 1].date, { day: 'numeric', month: 'short' }))}</span></div>`;
}

export default {
  id: 'fitness', title: 'Fitness', short: 'Fitness', icon: '💪',
  mount(root, { params }) {
    const pd = params.get('d');
    let tab = pd ? 'heute' : ls.get('dash:fit:tab', 'heute'), day = /^\d{4}-\d\d-\d\d$/.test(pd || '') && pd !== today() ? pd : null, week = null, setup = null;
    if (!['heute', 'woche'].includes(tab)) tab = 'heute';
    const cur = () => day || today();
    const canEdit = d => d <= today() && d >= shiftDay(today(), -6);
    const thisWeekOn = d => d >= mondayOf(today());

    /* ---------- Heute ---------- */
    const quick = sick => `<div class="ft-quick">
      <button data-once="done"><span aria-hidden="true">✓</span>Ich habe schon Sport gemacht</button>
      <button data-once="plan"><span aria-hidden="true">+</span>Ich mache anderen Sport</button>
      ${sick ? '<button data-fit class="on"><span aria-hidden="true">☀</span>Ich bin wieder fit</button>' : '<button data-sick><span aria-hidden="true">☂</span>Mir geht es nicht gut</button>'}</div>`;
    const sportCard = (s, d) => `<div class="card ft-sport ${s.off ? 'off' : ''}"><div><b>${esc(s.name)}</b><span class="small">${s.off ? (s.sick ? 'Fällt aus, du machst Pause' : 'Fällt aus') : `${esc(s.time)} Uhr · ${esc(s.dur)} Min.`}</span></div>
      ${s.sick || !thisWeekOn(d) ? '' : `<button class="btn ghost small" data-sport="${esc(s.id)}" data-day="${d}">${s.once ? 'Bearbeiten' : s.off ? 'Findet doch statt' : 'Fällt aus'}</button>`}</div>`;
    const done = t => t.items.reduce((a, i) => a + i.done.filter(Boolean).length, 0);
    const all = t => t.items.reduce((a, i) => a + i.done.length, 0);

    function exercise(it, i, edit, prof) {
      const L = it.load ? loadsFor(it.load, prof) : [], k = L.indexOf(it.kg), move = edit && L.length > 1;
      const btn = (n, sign, label) => `<button class="icon-btn" data-kg="${i}" data-to="${L[n] ?? ''}" ${L[n] == null ? 'disabled' : ''} aria-label="${label}">${sign}</button>`;
      return `<div class="ft-ex ${it.done.every(Boolean) ? 'done' : ''}"><div class="ft-ex-h"><b>${esc(it.name)}</b><span class="ft-target num">${esc(targetText(it))}</span></div>
        ${it.load ? `<div class="ft-load">${move ? btn(k - 1, '−', 'Weniger Gewicht') : ''}<span class="num">${esc(loadText(it.load, it.kg))}${it.per ? ' ' + esc(it.per) : ''}</span>${move ? btn(k + 1, '+', 'Mehr Gewicht') : ''}</div>` : ''}
        <p class="small">${esc(it.hint)}${it.tempo ? ` <b>Tempo: ${esc(it.tempo)}</b>` : ''}${it.sets > 1 ? ` Pause: ${it.rest} Sek.` : ''}</p>
        ${it.why ? `<p class="ft-why ${esc(it.dir)}">${it.dir === 'up' ? '↑' : it.dir === 'down' ? '↓' : '='} ${esc(it.why)}</p>` : ''}
        <div class="ft-sets">${it.done.map((x, n) => `<button class="ft-set num ${x ? 'on' : ''}" data-set="${i}:${n}" ${edit ? '' : 'disabled'} aria-pressed="${x}" aria-label="${esc(it.name)}, Satz ${n + 1}">${x ? '✓' : n + 1}</button>`).join('')}</div></div>`;
    }
    function trainingCard(t, d) {
      const n = done(t), m = all(t), fertig = t.status === 'fertig', edit = canEdit(d) && !fertig, prof = versionFor(fitState().versions, d < today() ? d : today())?.profile || {};
      const li = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
      return `<div class="card ft-train"><div class="ft-hero"><div><span class="small">${esc(t.time)} Uhr · etwa ${t.est} Min.</span><h2>${esc(t.title)}</h2></div><b class="num ft-count">${n}<small> / ${m}</small></b></div>
        <div class="zk-bar"><i style="width:${m ? n / m * 100 : 0}%"></i></div>
        ${fertig ? `<p class="ft-done"><b>Training geschafft</b>${t.feedback ? ` · ${esc(FEEDBACK[t.feedback] || '')}` : ''}${canEdit(d) ? ' <button class="link" data-reopen>Ändern</button>' : ''}</p>` : ''}
        ${(t.notes || []).length && !fertig ? `<div class="ft-notes">${t.notes.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}
        ${(t.warm || []).length ? `<details ${fertig || n ? '' : 'open'}><summary>Aufwärmen, 5 Minuten</summary>${li(t.warm)}</details>` : ''}
        <div class="ft-exs">${t.items.map((it, i) => exercise(it, i, edit, prof)).join('') || empty('Keine passende Übung gefunden', 'Prüf dein Equipment und deine Beschwerden in den Einstellungen.')}</div>
        ${(t.cool || []).length ? `<details><summary>Zum Schluss, 3 Minuten</summary>${li(t.cool)}</details>` : ''}
        ${edit ? '<button class="btn block" data-finish>Training abschließen</button>' : d > today() ? '<p class="small">Vorschau. Abhaken geht erst an diesem Tag.</p>' : ''}
        <p class="small ft-safe">Hör 1 bis 2 Wiederholungen auf, bevor nichts mehr geht. Bei Schmerzen, Schwindel oder Atemnot sofort aufhören.</p></div>`;
    }
    function paintDay() {
      const s = fitState(), d = cur(), p = dayPlan(s, d), n = nextTraining(s), st = dayStatus(s, d), sickNow = daySlot(s, today()).sick;
      const nextLine = n ? `<button class="btn ghost" data-go="${n.day}">Nächstes: ${esc(n.training.title)}, ${esc(n.day === today() ? 'heute' : fmtDate(n.day, { weekday: 'long' }))}</button>` : '';
      const none = p.sick ? ['Pause', 'Ruh dich aus. Danach geht es sanft wieder los, und du musst nichts nachholen.'] : p.sports.some(x => !x.off) ? ['Heute reicht dein Sport', 'Kein zusätzliches Training an diesem Tag.'] : ['Pausentag', 'Pausen gehören dazu. Deine Muskeln erholen sich.'];
      return `${day ? `<div class="ft-dayhead"><button class="btn ghost small" data-go="">‹ Heute</button><b>${esc(longDay(d))}</b>${STATUS[st] ? `<span class="chip ${STATUS[st][1]}">${STATUS[st][0]}</span>` : ''}</div>` : quick(sickNow)}
        ${p.sports.map(x => sportCard(x, d)).join('')}
        ${p.training ? trainingCard(p.training, d) : `<div class="card ft-rest"><h2>${none[0]}</h2><p class="muted">${none[1]}</p>${p.sick ? '' : nextLine}</div>`}`;
    }

    /* ---------- Woche ---------- */
    function paintWeek() {
      const s = fitState(), mon = week || mondayOf(today()), info = weekInfo(s, mon), w = s.weights;
      const rows = Array.from({ length: 7 }, (_, i) => {
        const d = shiftDay(mon, i), x = daySlot(s, d), st = dayStatus(s, d), [label, cls] = STATUS[st] || ['', ''];
        const lines = [...x.sports.map(q => `<span class="${q.off ? 'ft-off' : ''}">${esc(q.name)}${q.off ? ' (fällt aus)' : ` · ${esc(q.time)}`}</span>`), x.training ? `<span>${esc(x.training.title)} · ${esc(x.training.time)}</span>` : x.sick ? '<span>Pause, nicht fit</span>' : ''].filter(Boolean);
        const sp = thisWeekOn(d) ? x.sports.filter(q => !q.sick).map(q => `<button class="btn ghost small" data-sport="${esc(q.id)}" data-day="${d}">${esc(q.name)} ändern</button>`).join('') : '';
        return `<div class="ft-day ${d === today() ? 'today' : ''}"><button class="ft-day-m" data-go="${d}"><span class="ft-wd"><b>${WD[i]}</b><span class="num">${+d.slice(8)}.</span></span><span class="ft-day-t">${lines.join('') || '<span class="muted">Frei</span>'}</span>${label ? `<span class="chip ${cls}">${label}</span>` : ''}</button>
          ${sp || x.sick ? `<div class="ft-day-a">${sp}${x.sick ? `<button class="btn ghost small" data-unsick="${d}">Pause entfernen</button>` : ''}</div>` : ''}</div>`;
      }).join('');
      return `<div class="ft-weeknav"><button class="icon-btn" data-week="-7" aria-label="Vorherige Woche">‹</button><b>${esc(fmtDate(mon, { day: 'numeric', month: 'short' }))} bis ${esc(fmtDate(shiftDay(mon, 6), { day: 'numeric', month: 'short' }))}</b><button class="icon-btn" data-week="7" aria-label="Nächste Woche">›</button></div>
        <div class="ft-cols"><div class="card"><div class="card-h"><h2>Wochenplan</h2><span class="small num">${info.done} von ${info.target} geschafft</span></div>
          ${info.hints.map(h => `<div class="ft-notes"><p>${esc(h)}</p></div>`).join('')}<div>${rows}</div>
          <div class="btn-row"><button class="btn ghost" data-once="done">Sport nachtragen</button><button class="btn ghost" data-once="plan">Sport planen</button></div></div>
        <div class="card"><div class="card-h"><h2>Gewicht</h2>${w.length ? `<b class="num">${num(w[w.length - 1].kg)} kg</b>` : ''}</div>
          <form class="row" data-weight><input name="kg" inputmode="decimal" maxlength="5" placeholder="Heute in kg" aria-label="Gewicht heute in Kilogramm" autocomplete="off"><button class="btn" style="flex:none">Eintragen</button></form>
          ${weightChart(w) || '<p class="small">Ab zwei Einträgen siehst du hier deinen Verlauf.</p>'}
          <div class="list">${w.slice(-4).reverse().map(x => `<div class="item"><span class="main"><span class="t num">${num(x.kg)} kg</span><span class="s">${esc(fmtDate(x.date))}</span></span><button class="icon-btn" data-delw="${x.date}" aria-label="Eintrag löschen">✕</button></div>`).join('')}</div>
          <p class="small">Wiege dich höchstens einmal pro Woche. Kleine Schwankungen sind normal. Der Plan reagiert erst auf einen Trend über mehrere Wochen.</p></div></div>`;
    }

    function paint() {
      const ready = fitState().versions.length > 0;
      if (!ready || tab === 'plan') {
        root.innerHTML = `<div class="ft">${ready ? tabs() : '<p class="muted ft-intro">Ein paar Fragen, dann steht dein Trainingsplan für zu Hause. Du kannst später alles ändern.</p>'}<div data-setup></div></div>`;
        setup = setupView(root.querySelector('[data-setup]'), { done: () => { setup = null; tab = 'heute'; day = null; paint(); window.scrollTo(0, 0); } });
        return;
      }
      setup = null;
      root.innerHTML = `<div class="ft">${tabs()}${tab === 'woche' ? paintWeek() : paintDay()}</div>`;
      const f = root.querySelector('[data-weight]');
      if (f) f.onsubmit = e => {
        e.preventDefault(); const kg = parseFloat(f.kg.value.replace(',', '.'));
        if (!(kg >= 25 && kg <= 300)) return toast('Bitte ein Gewicht in kg eingeben');
        saveWeight(Math.round(kg * 10) / 10); toast('Gewicht eingetragen');
      };
    }
    const tabs = () => `<div class="seg ft-seg">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;

    /** Training des Tages als bearbeitbare Kopie; beim ersten Abhaken wird der Plan als Momentaufnahme gespeichert */
    function editLog(d, fn) {
      const t = dayPlan(fitState(), d).training; if (!t || !canEdit(d)) return;
      const log = structuredClone({ status: 'offen', ...t }); fn(log);
      if (log.status !== 'fertig' && !log.touched && !done(log)) removeLog(d); else saveLog(d, log);
    }
    function finish(d) {
      const t = dayPlan(fitState(), d).training; if (!t) return;
      if (!done(t)) return toast('Hake zuerst mindestens einen Satz ab');
      const open = all(t) - done(t);
      const s = sheet('Wie war das Training?', `${open ? `<p class="muted">${open} ${open === 1 ? 'Satz ist' : 'Sätze sind'} noch offen. Das ist okay, der Plan passt sich an.</p>` : ''}
        <label class="check"><input type="checkbox" data-pain> Mir hat dabei etwas wehgetan</label>
        <div class="btn-row">${Object.entries(FEEDBACK).map(([k, l]) => `<button class="btn ghost" data-fb="${k}">${l}</button>`).join('')}</div>`);
      s.el.onclick = e => {
        const b = e.target.closest('[data-fb]'); if (!b) return;
        const pain = s.el.querySelector('[data-pain]').checked; s.close();
        editLog(d, log => { log.status = 'fertig'; log.feedback = b.dataset.fb; log.pain = pain; });
        toast(pain ? 'Gespeichert. Schone die Stelle, und geh zum Arzt, wenn es nicht besser wird' : 'Stark! Training gespeichert');
      };
    }

    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b || !root.contains(b) || b.closest('[data-setup]')) return;
      const x = b.dataset, d = cur(), s = fitState();
      if (x.tab) {
        if (tab === 'plan' && setup && setup.touched() && x.tab !== 'plan' && !(await confirmBox('Ohne Speichern verlassen?', 'Deine Änderungen an den Einstellungen gehen verloren.', 'Verlassen'))) return;
        tab = x.tab; day = null; week = null; if (tab !== 'plan') ls.set('dash:fit:tab', tab); paint();
      }
      else if (x.go != null) { day = x.go && x.go !== today() ? x.go : null; tab = 'heute'; paint(); window.scrollTo(0, 0); }
      else if (x.week) { week = shiftDay(week || mondayOf(today()), +x.week); paint(); }
      else if (x.set) { const [i, n] = x.set.split(':').map(Number); editLog(d, log => { log.items[i].done[n] = !log.items[i].done[n]; }); root.querySelector(`[data-set="${x.set}"]`)?.focus({ preventScroll: true }); }
      else if (x.kg) editLog(d, log => { log.items[+x.kg].kg = +x.to; log.touched = true; });
      else if (b.hasAttribute('data-finish')) finish(d);
      else if (b.hasAttribute('data-reopen')) editLog(d, log => { log.status = 'offen'; log.touched = true; });
      else if (x.once) onceSheet(x.once === 'done');
      else if (x.sport) { const sp = daySlot(s, x.day).sports.find(q => q.id === x.sport); if (sp) sp.once ? onceSheet(sp.date < today() || !!sp.done, sp) : occurrenceSheet(sp, x.day); }
      else if (b.hasAttribute('data-sick')) sickSheet();
      else if (b.hasAttribute('data-fit')) { endSick(); toast('Schön! Der Plan fängt sanft wieder an'); }
      else if (x.unsick) { if (await confirmBox('Pause entfernen?', 'Die ganze Pause wird gelöscht, als hättest du sie nie eingetragen.', 'Entfernen')) sickPeriods(fitState()).filter(p => p.from <= x.unsick && (!p.to || p.to >= x.unsick)).forEach(p => removeSick(p.id)); }
      else if (x.delw) { if (await confirmBox('Gewicht löschen?', `Der Eintrag vom ${fmtDate(x.delw)} wird gelöscht.`)) removeWeight(x.delw); }
    });

    // Während der Einrichtung nicht neu zeichnen, sonst gehen Eingaben verloren
    const off = onChange((t, src) => { if (t === 'docs' && src !== 'status' && !(setup && (src === 'local' || setup.touched()))) paint(); });
    paint();
    return () => off();
  }
};

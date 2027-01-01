// Fitness: Trainingsplan für zu Hause. Ansichten „Heute“ (Training abhaken), „Woche“ (Übersicht), „Veränderungen“ (Gewicht und Bestwerte) und Einstellungen.
// Planlogik: lib/fitness.js (rein regelbasiert), Daten: lib/fitness-data.js, Eingabe-Blätter: fitness-setup.js
import { esc, ls, today, fmtDate, WD } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { onChange } from '../lib/store.js';
import { FEEDBACK, dayPlan, daySlot, dayStatus, nextTraining, weekInfo, targetText, loadText, loadsFor, versionFor, sickPeriods, mondayOf, shiftDay, diffDays, standing, skipOn, swapsFor, swapItem, pastOf, recordsOf, newBests } from '../lib/fitness.js';
import { ICONS } from '../lib/nav.js';
import { fitState, saveLog, removeLog, saveWeight, removeWeight, saveBest, removeBest, saveVersion, currentVersion, endSick, removeSick, setSkip } from '../lib/fitness-data.js';
import { setupView, onceSheet, occurrenceSheet, sickSheet, num, bestFields, readBest } from './fitness-setup.js';
import { timerOn, setTimer, startRest, stopTimer, leaveTimer } from './fitness-timer.js';
import { openPlayer, closePlayer, recordText, unitsHTML, rateHTML, effectOf } from './fitness-player.js';
import './zukunft.css'; // Fortschrittsbalken
import './fitness.css';

const TABS = [['heute', 'Heute'], ['woche', 'Woche'], ['werte', 'Veränderungen'], ['plan', ICONS.einstellungen]];
const STATUS = { fertig: ['Geschafft', 'good'], angefangen: ['Angefangen', 'warn'], verpasst: ['Verpasst', ''], heute: ['Heute', 'accent'], geplant: ['Geplant', ''], krank: ['Pause', 'warn'], zeit: ['Keine Zeit', ''] };
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const Q = { sick: svg('<path d="M10 4.5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 9v8"/>'), fit: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'), time: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'), other: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17M6 6c3.5 3.5 3.5 8.5 0 12M18 6c-3.5 3.5-3.5 8.5 0 12"/>') };
const longDay = day => fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' });

/** Was unter „Veränderungen“ eingetragen wird: Feld, Titel, Einheit, erlaubter Bereich */
const VALUES = [['kg', 'Gewicht', 'kg', 25, 300], ['pull', 'Klimmzüge am Stück', '', 0, 60], ['push', 'Liegestütze am Stück', '', 0, 200]];
/** Verlauf als kleine Kurve (Abstände nach Datum); all = [{ date, v }] */
function chart(all, name, unit) {
  const pts = all.slice(-30); if (pts.length < 2) return '';
  const W = 320, H = 110, P = 10, t = d => Date.parse(d + 'T12:00'), t0 = t(pts[0].date), t1 = t(pts[pts.length - 1].date);
  const lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v)), u = unit ? ' ' + unit : '', span = Math.max(hi - lo, 1), mid = (hi + lo) / 2;
  const xy = pts.map(p => [P + (t(p.date) - t0) / (t1 - t0 || 1) * (W - 2 * P), H / 2 - (p.v - mid) / span * (H - 2 * P)].map(n => n.toFixed(1)));
  return `<svg class="ft-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${name}: von ${num(pts[0].v)} auf ${num(pts[pts.length - 1].v)}${u}"><polyline points="${xy.map(p => p.join(',')).join(' ')}"/>${xy.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join('')}</svg>
    <div class="ft-axis small num"><span>${esc(fmtDate(pts[0].date, { day: 'numeric', month: 'short' }))}</span><span>${num(lo)} bis ${num(hi)}${u}</span><span>${esc(fmtDate(pts[pts.length - 1].date, { day: 'numeric', month: 'short' }))}</span></div>`;
}

export default {
  id: 'fitness', title: 'Fitness', short: 'Fitness', icon: '💪',
  mount(root, { params }) {
    const pd = params.get('d');
    let tab = pd ? 'heute' : ls.get('dash:fit:tab', 'heute'), day = /^\d{4}-\d\d-\d\d$/.test(pd || '') && pd !== today() ? pd : null, week = null, setup = null;
    if (!['heute', 'woche', 'werte'].includes(tab)) tab = 'heute';
    const cur = () => day || today();
    const canEdit = d => d <= today() && d >= shiftDay(today(), -6);
    const thisWeekOn = d => d >= mondayOf(today());

    /* ---------- Heute ---------- */
    /** Was heute anders war: krank, keine Zeit, etwas anderes gemacht */
    const quick = (p, st, skip) => {
      const plan = p.training || p.sports.some(x => !x.off), b = (attr, icon, text, on) => `<button ${attr}${on ? ' class="on"' : ''}>${icon}${text}</button>`;
      return `<div class="ft-quick">${p.sick ? b('data-fit', Q.fit, 'Ich bin wieder fit', true) : st === 'fertig' ? '' : b('data-sick', Q.sick, 'Ich war heute krank')}${p.sick || st === 'fertig' || !(plan || skip) ? '' : b('data-skip', Q.time, skip ? 'Ich habe doch Zeit' : 'Ich hatte heute keine Zeit', skip)}${b('data-once="done"', Q.other, 'Ich habe was anderes gemacht')}</div>`;
    };
    const sportCard = (s, d) => `<div class="card ft-sport ${s.off ? 'off' : ''}"><div><b>${esc(s.name)}</b><span class="small">${s.off ? (s.sick ? 'Fällt aus, du machst Pause' : 'Fällt aus') : `${esc(s.time)} Uhr · ${esc(s.dur)} Min.`}</span></div>
      ${s.sick || !thisWeekOn(d) ? '' : `<button class="btn ghost small" data-sport="${esc(s.id)}" data-day="${d}">${s.once ? 'Bearbeiten' : s.off ? 'Findet doch statt' : 'Fällt aus'}</button>`}</div>`;
    const done = t => t.items.reduce((a, i) => a + i.done.filter(Boolean).length, 0);
    const all = t => t.items.reduce((a, i) => a + i.done.length, 0);

    const open = new Set(); // aufgeklappte Übungen
    function exercise(it, i, d, edit, prof, live) {
      const L = it.load ? loadsFor(it.load, prof) : [], k = L.indexOf(it.kg), move = edit && L.length > 1, n = it.done.filter(Boolean).length, full = n === it.done.length, on = open.has(i);
      const btn = (n, sign, label) => `<button class="icon-btn" data-kg="${i}" data-to="${L[n] ?? ''}" ${L[n] == null ? 'disabled' : ''} aria-label="${label}">${sign}</button>`;
      const past = on ? pastOf(fitState(), d, it.id) : null;
      return `<div class="ft-ex ${full ? 'done' : ''}"><button class="ft-ex-h" data-open="${i}" aria-expanded="${on}"><span class="ft-ex-c num">${full ? '✓' : n ? `${n}/${it.done.length}` : i + 1}</span><b>${esc(it.name)}</b><span class="ft-target num">${esc(targetText(it))}</span></button>
        <div class="ft-sets">${it.done.map((x, n) => `<button class="ft-set num ${x ? 'on' : ''}" data-set="${i}:${n}" ${edit ? '' : 'disabled'} aria-pressed="${x}" aria-label="${esc(it.name)}, Satz ${n + 1}">${x ? it.got?.[n] ?? '✓' : n + 1}</button>`).join('')}</div>
        ${on ? `<div class="ft-ex-b">${it.load ? `<div class="ft-load">${move ? btn(k - 1, '−', 'Weniger Gewicht') : ''}<span class="num">${esc(loadText(it.load, it.kg))}${it.per ? ' ' + esc(it.per) : ''}</span>${move ? btn(k + 1, '+', 'Mehr Gewicht') : ''}</div>` : ''}
        <p class="small">${esc(it.hint)}${it.tempo ? ` <b>Tempo: ${esc(it.tempo)}</b>` : ''}</p>
        ${past.last ? `<p class="small num">Letztes Mal ${past.last.sets.join(', ')}${past.top.reps > past.last.reps ? `, Rekord ${past.top.reps}` : ''}</p>` : ''}
        ${it.why ? `<p class="ft-why ${esc(it.dir)}">${it.dir === 'up' ? '↑ ' : it.dir === 'down' ? '↓ ' : it.dir === 'hold' ? '= ' : ''}${esc(it.why)}</p>` : ''}
        ${edit && live && !n ? `<button class="btn ghost small ft-hold" data-swap="${i}">Übung tauschen</button>` : ''}</div>` : ''}</div>`;
    }
    function trainingCard(t, d) {
      const n = done(t), m = all(t), fertig = t.status === 'fertig', edit = canEdit(d) && !fertig, now = edit && d === today(), s = fitState(), prof = versionFor(s.versions, d < today() ? d : today())?.profile || {}, rec = fertig ? recordsOf(s, d, t) : [];
      const li = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
      return `<div class="card ft-train"><div class="ft-hero"><div><span class="small">${esc(t.time)} Uhr · etwa ${t.est} Min.</span><h2>${esc(t.title)}${t.short ? ', kurz' : ''}</h2></div>${n || fertig ? `<b class="num ft-count">${n}<small> / ${m}</small></b>` : ''}</div>
        ${n ? `<div class="zk-bar"><i style="width:${m ? n / m * 100 : 0}%"></i></div>` : ''}
        ${fertig ? `<p class="ft-done"><b>Training geschafft</b>${t.feedback ? ` · ${esc(FEEDBACK[t.feedback] || '')}` : ''}${canEdit(d) && t.feedback ? ' <button class="link" data-rate>Ändern</button>' : ''}</p>${unitsHTML(d)}${canEdit(d) && !t.feedback ? '<button class="btn block" data-rate>Training bewerten</button>' : ''}` : ''}
        ${rec.length ? `<div class="ft-notes"><p><b>Neuer Rekord</b></p>${rec.map(r => `<p class="num">${esc(recordText(r))}</p>`).join('')}</div>` : ''}
        ${now && t.items.length ? `<button class="btn block ft-start" data-start>${n ? 'Weiter trainieren' : 'Training starten'}</button>${n ? '' : `<button class="btn ghost block ft-short" data-short>${t.short ? 'Doch das ganze Training' : 'Nur 15 Minuten Zeit'}</button>`}` : ''}
        ${(t.notes || []).length && !fertig ? `<div class="ft-notes">${t.notes.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}
        <div class="ft-exs">${t.items.map((it, i) => exercise(it, i, d, edit, prof, d === today())).join('') || empty('Keine passende Übung gefunden', 'Prüf dein Equipment und deine Beschwerden in den Einstellungen.')}</div>
        ${edit && n ? '<button class="btn ghost block" data-finish>Training abschließen</button>' : d > today() ? '<p class="small">Vorschau. Abhaken geht erst an diesem Tag.</p>' : ''}
        ${(t.warm || []).length && !fertig ? `<details><summary>Aufwärmen und Ausklang</summary>${li([...t.warm, ...(t.cool || [])])}<p class="small ft-safe">Hör 1 bis 2 Wiederholungen auf, bevor nichts mehr geht. Bei Schmerzen, Schwindel oder Atemnot sofort aufhören.</p>${now ? `<button class="link ft-timer-sw" data-timer>Pausen-Uhr ist ${timerOn() ? 'an' : 'aus'}</button>` : ''}</details>` : ''}</div>`;
    }
    function paintDay() {
      const s = fitState(), d = cur(), p = dayPlan(s, d), n = nextTraining(s), st = dayStatus(s, d), skip = !p.sick && !!skipOn(s, d);
      const nextLine = n ? `<button class="btn ghost" data-go="${n.day}">Nächstes: ${esc(n.training.title)}, ${esc(n.day === today() ? 'heute' : fmtDate(n.day, { weekday: 'long' }))}</button>` : '';
      const none = skip && !p.training ? ['Heute keine Zeit', 'Kein Problem. Das Training rückt auf einen anderen Tag, wenn es diese Woche noch passt.'] : p.sick ? ['Pause', 'Ruh dich aus. Danach geht es sanft wieder los, und du musst nichts nachholen.'] : p.sports.some(x => !x.off) ? ['Heute reicht dein Sport', 'Kein zusätzliches Training an diesem Tag.'] : ['Pausentag', 'Pausen gehören dazu. Deine Muskeln erholen sich.'];
      return `${day ? `<div class="ft-dayhead"><button class="btn ghost small" data-go="">‹ Heute</button><b>${esc(longDay(d))}</b>${STATUS[st] ? `<span class="chip ${STATUS[st][1]}">${STATUS[st][0]}</span>` : ''}</div>` : quick(p, st, skip)}
        ${day || currentVersion().profile.gk ? '' : `<form class="card ft-new" data-best novalidate><h2>Neuer Plan nach deinem Können</h2><p class="muted">Trag ein, was du gerade am Stück schaffst. Daraus entsteht dein Ganzkörper-Plan mit Calisthenics und Handstand.</p>${bestFields()}<button class="btn block">Plan erstellen</button></form>`}
        ${p.sports.map(x => sportCard(x, d)).join('')}
        ${p.training ? trainingCard(p.training, d) : `<div class="card ft-rest"><h2>${none[0]}</h2><p class="muted">${none[1]}</p>${p.sick ? '' : nextLine}</div>`}`;
    }

    /* ---------- Woche ---------- */
    function paintWeek() {
      const s = fitState(), mon = week || mondayOf(today()), info = weekInfo(s, mon);
      const rows = Array.from({ length: 7 }, (_, i) => {
        const d = shiftDay(mon, i), x = daySlot(s, d), st = dayStatus(s, d), [label, cls] = STATUS[st] || ['', ''];
        const lines = [...x.sports.map(q => `<span class="${q.off ? 'ft-off' : ''}">${esc(q.name)}${q.off ? ' (fällt aus)' : ` · ${esc(q.time)}`}</span>`), x.training ? `<span>${esc(x.training.title)} · ${esc(x.training.time)}</span>` : x.sick ? '<span>Pause, nicht fit</span>' : ''].filter(Boolean);
        const sp = thisWeekOn(d) ? x.sports.filter(q => !q.sick).map(q => `<button class="btn ghost small" data-sport="${esc(q.id)}" data-day="${d}">${esc(q.name)} ändern</button>`).join('') : '';
        return `<div class="ft-day ${d === today() ? 'today' : ''}"><button class="ft-day-m" data-go="${d}"><span class="ft-wd"><b>${WD[i]}</b><span class="num">${+d.slice(8)}.</span></span><span class="ft-day-t">${lines.join('') || '<span class="muted">Frei</span>'}</span>${label ? `<span class="chip ${cls}">${label}</span>` : ''}</button>
          ${sp || x.sick ? `<div class="ft-day-a">${sp}${x.sick ? `<button class="btn ghost small" data-unsick="${d}">Pause entfernen</button>` : ''}</div>` : ''}</div>`;
      }).join('');
      return `<div class="ft-weeknav"><button class="icon-btn" data-week="-7" aria-label="Vorherige Woche">‹</button><b>${esc(fmtDate(mon, { day: 'numeric', month: 'short' }))} bis ${esc(fmtDate(shiftDay(mon, 6), { day: 'numeric', month: 'short' }))}</b><button class="icon-btn" data-week="7" aria-label="Nächste Woche">›</button></div>
        <div class="card"><div class="card-h"><h2>Wochenplan</h2></div>${unitsHTML(mon)}
          ${info.hints.map(h => `<div class="ft-notes"><p>${esc(h)}</p></div>`).join('')}<div>${rows}</div>
          <div class="btn-row"><button class="btn ghost" data-once="done">Sport nachtragen</button><button class="btn ghost" data-once="plan">Sport planen</button></div></div>`;
    }

    /* ---------- Veränderungen ---------- */
    const history = (s, k) => (k === 'kg' ? s.weights : s.tests).filter(x => x[k] != null).map(x => ({ date: x.date, v: x[k] }));
    function paintValues() {
      const s = fitState(), st = standing(s), lastDay = [...s.weights, ...s.tests].map(x => x.date).sort().pop(), ago = lastDay ? diffDays(lastDay, today()) : null;
      const when = ago == null ? 'Einmal pro Woche reicht.' : ago === 0 ? 'Heute schon eingetragen. Nächste Woche wieder.' : `Zuletzt vor ${ago} ${ago === 1 ? 'Tag' : 'Tagen'}. ${ago >= 7 ? 'Zeit für neue Werte.' : 'Einmal pro Woche reicht.'}`;
      const now = v => String(Math.max(0, Math.floor(v + 1e-6)));
      const card = ([k, name, unit]) => {
        const h = history(s, k), cur = h[h.length - 1], diff = h.length > 1 ? Math.round((cur.v - h[0].v) * 10) / 10 : 0, u = unit ? ' ' + unit : '';
        return `<div class="card"><div class="card-h"><h2>${name}</h2>${cur ? `<b class="num ft-val">${num(cur.v)}${u}</b>` : ''}</div>
          ${h.length > 1 ? `<p class="small">${diff ? `${diff > 0 ? '+' : '−'}${num(Math.abs(diff))}${u}` : 'Unverändert'} seit ${esc(fmtDate(h[0].date, { day: 'numeric', month: 'long' }))}</p>${chart(h, name, unit)}` : `<p class="small">${h.length ? 'Ab dem zweiten Eintrag siehst du hier deinen Verlauf.' : 'Noch nichts eingetragen.'}</p>`}
          ${h.length ? `<details class="ft-hist"><summary>Einträge</summary><div class="list">${h.slice(-12).reverse().map(x => `<div class="item"><span class="main"><span class="t num">${num(x.v)}${u}</span><span class="s">${esc(fmtDate(x.date))}</span></span><button class="icon-btn" data-del="${k}" data-date="${x.date}" aria-label="Eintrag löschen">✕</button></div>`).join('')}</div></details>` : ''}</div>`;
      };
      return `<form class="card" data-values novalidate><div class="card-h"><h2>Heute eintragen</h2></div><p class="small">${when} Du musst nicht alles ausfüllen.</p>
          <div class="ft-3">${VALUES.map(([k, name, unit]) => `<label class="ft-field"><span class="ft-label">${name.replace(' am Stück', '')}${unit ? ` (${unit})` : ''}</span><input name="${k}" inputmode="${k === 'kg' ? 'decimal' : 'numeric'}" maxlength="5" autocomplete="off"></label>`).join('')}</div>
          <button class="btn block">Eintragen</button><p class="small">Liegestütze und Klimmzüge ausgeruht und sauber testen, so viele wie am Stück gehen. Der Plan rechnet ab dann mit den neuen Werten.</p></form>
        ${st ? `<div class="card"><div class="card-h"><h2>Nächste Steigerung</h2><span class="small num">${st.open} von ${st.need}</span></div><div class="zk-bar"><i style="width:${st.open / st.need * 100}%"></i></div>
          <p>${st.open ? `Noch ${st.need - st.open} ${st.need - st.open === 1 ? 'Krafttraining' : 'Krafttrainings'}, dann wird es ein bisschen schwerer.` : `Nach ${st.need} Krafttrainings wird es ein bisschen schwerer.`}</p>
          <p class="small">Volleyball, Basketball und ausgelassene Trainings zählen dafür nicht. Die Trainings müssen innerhalb von zwei Wochen liegen. Dein Plan rechnet gerade mit etwa ${now(st.push.now)} Liegestützen und ${now(st.pull.now)} Klimmzügen am Stück.</p></div>` : ''}
        <div class="ft-vals">${VALUES.map(card).join('')}</div>`;
    }

    function paint() {
      const ready = fitState().versions.length > 0;
      if (!ready || tab === 'plan') {
        root.innerHTML = `<div class="ft">${ready ? tabs() : '<p class="muted ft-intro">Ein paar Fragen, dann steht dein Trainingsplan für zu Hause. Du kannst später alles ändern.</p>'}<div data-setup></div></div>`;
        setup = setupView(root.querySelector('[data-setup]'), { done: () => { setup = null; tab = 'heute'; day = null; paint(); window.scrollTo(0, 0); } });
        return;
      }
      setup = null;
      root.innerHTML = `<div class="ft">${tabs()}${tab === 'woche' ? paintWeek() : tab === 'werte' ? paintValues() : paintDay()}</div>`;
      const f = root.querySelector('[data-values]'), nb = root.querySelector('[data-best]');
      if (f) f.onsubmit = e => {
        e.preventDefault(); const o = {};
        for (const [k, name, , min, max] of VALUES) {
          const t = f.elements[k].value.trim(); if (!t) continue;
          const n = Number(t.replace(',', '.')); if (!(n >= min && n <= max)) return toast(`${name}: Bitte eine Zahl von ${min} bis ${max} eingeben`);
          o[k] = k === 'kg' ? Math.round(n * 10) / 10 : Math.round(n);
        }
        const { kg, ...best } = o; if (!Object.keys(o).length) return toast('Trag mindestens einen Wert ein');
        if (kg != null) saveWeight(kg);
        if (Object.keys(best).length) saveBest(best);
        toast('Eingetragen');
      };
      if (nb) nb.onsubmit = e => {
        e.preventDefault(); const r = readBest(nb.elements.push.value, nb.elements.pull.value); if (r.error) return toast(r.error);
        const v = currentVersion(); saveBest(r); saveVersion({ ...v.profile, gk: true }, v.sports); toast('Dein neuer Plan ist fertig');
      };
    }
    const tabs = () => `<div class="seg ft-seg">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}"${k === 'plan' ? ' aria-label="Einstellungen"' : ''}>${n}</button>`).join('')}</div>`;

    /** Training des Tages als bearbeitbare Kopie; beim ersten Abhaken wird der Plan als Momentaufnahme gespeichert */
    function editLog(d, fn) {
      const t = dayPlan(fitState(), d).training; if (!t || !canEdit(d)) return;
      const log = structuredClone({ status: 'offen', ...t }); fn(log);
      if (log.status !== 'fertig' && !log.touched && !done(log)) removeLog(d); else saveLog(d, log);
    }
    /** Satz abhaken; danach läuft die Pause, solange noch etwas offen ist */
    function tick(d, i, n) {
      let on = false;
      editLog(d, log => { on = log.items[i].done[n] = !log.items[i].done[n]; if (log.items[i].got) log.items[i].got[n] = null; });
      if (on && !dayPlan(fitState(), d).training.items.some(x => x.done.includes(false))) return finish(d); // letzter Satz: fertig
      if (d !== today() || !timerOn()) return;
      const t = dayPlan(fitState(), d).training, it = t?.items[i];
      if (!on || !it || done(t) === all(t)) return stopTimer();
      const left = x => !x.done.every(Boolean), pair = t.items.find(x => x.name === it.pair && left(x)), next = pair || (left(it) ? it : t.items.slice(i + 1).find(left) || t.items.find(left));
      startRest(it.rest || 60, next?.name);
    }
    /** Training abschließen: zählt sofort als Einheit der Woche, die Bewertung kommt danach */
    function finish(d) {
      const t = dayPlan(fitState(), d).training; if (!t) return;
      if (!done(t)) return toast('Hake zuerst mindestens einen Satz ab');
      if (markDone(d)) toast('Stark! Dein Bestwert ist jetzt höher');
      rateSheet(d);
    }
    function markDone(d) {
      const s = fitState(), t = dayPlan(s, d).training; if (!t) return;
      const best = newBests(s, d, t);
      editLog(d, log => { log.status = 'fertig'; }); stopTimer();
      if (!Object.keys(best).length) return false;
      saveBest(best, d); return true; // mehr am Stück als der eingetragene Bestwert
    }
    function rate(d, feedback) {
      editLog(d, log => { log.feedback = feedback; });
      const t = dayPlan(fitState(), d).training, now = effectOf(feedback, t);
      toast(t.pain ? 'Gespeichert. Schone die Stelle, und geh zum Arzt, wenn es nicht besser wird' : feedback === 'passt' ? 'Gespeichert. Es geht weiter wie geplant' : `Gespeichert. Dein Training ${now}`);
    }
    function rateSheet(d) {
      const T = () => dayPlan(fitState(), d).training, t = T(); if (!t) return; const open = all(t) - done(t);
      const s = sheet('Wie war das Training?', `${open ? `<p class="muted">${open} ${open === 1 ? 'Satz ist' : 'Sätze sind'} noch offen. Das ist okay, der Plan passt sich an.</p>` : ''}${unitsHTML(d)}<div data-r>${rateHTML(t)}</div><button class="link ft-sets-edit" data-reopen>Sätze ändern</button>`);
      s.el.addEventListener('change', e => { if (!e.target.matches('[data-pain]')) return; editLog(d, log => { log.pain = e.target.checked; }); s.el.querySelector('[data-r]').innerHTML = rateHTML(T()); s.el.querySelector('[data-pain]').focus(); });
      s.el.addEventListener('click', e => {
        const b = e.target.closest('[data-p="fb"],[data-reopen]'); if (!b) return; s.close();
        if (b.dataset.v) rate(d, b.dataset.v); else editLog(d, log => { log.status = 'offen'; log.touched = true; });
      });
    }
    /** Übung tauschen: für heute, auf Wunsch auch für immer */
    function swapSheet(d, i, after) {
      const t = dayPlan(fitState(), d).training, old = t?.items[i]; if (!old) return;
      const L = swapsFor(fitState(), d, t, i);
      const sh = sheet('Übung tauschen', L.length ? `<p class="muted">Statt „${esc(old.name)}“:</p><label class="check ft-check"><input type="checkbox" data-never> „${esc(old.name)}“ nicht mehr vorschlagen</label><div class="list">${L.map((x, k) => `<button class="item" data-k="${k}"><span class="main"><span class="t">${esc(x.name)}</span><span class="s">${esc(targetText(x))}${x.load ? ', ' + esc(loadText(x.load, x.kg)) : ''}</span></span></button>`).join('')}</div>` : `<p class="muted">Für „${esc(old.name)}“ gibt es mit deinem Equipment gerade keine andere passende Übung. Du kannst sie überspringen.</p>`);
      sh.el.onclick = e => {
        const b = e.target.closest('[data-k]'); if (!b) return; const never = sh.el.querySelector('[data-never]').checked; sh.close();
        editLog(d, log => { swapItem(log, i, structuredClone(L[+b.dataset.k])); log.touched = true; });
        if (never) { const v = currentVersion(); saveVersion({ ...v.profile, no: [...new Set([...(v.profile.no || []), old.id])], fav: (v.profile.fav || []).filter(x => x !== old.id) }, v.sports); }
        toast('Getauscht'); after?.();
      };
    }

    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b || !root.contains(b) || b.closest('[data-setup]')) return;
      const x = b.dataset, d = cur(), s = fitState();
      if (x.tab) {
        if (tab === 'plan' && setup && setup.touched() && x.tab !== 'plan' && !(await confirmBox('Ohne Speichern verlassen?', 'Deine Änderungen an den Einstellungen gehen verloren.', 'Verlassen'))) return;
        tab = x.tab; day = null; open.clear(); week = null; if (tab !== 'plan') ls.set('dash:fit:tab', tab); paint();
      }
      else if (x.go != null) { open.clear(); day = x.go && x.go !== today() ? x.go : null; tab = 'heute'; paint(); window.scrollTo(0, 0); }
      else if (x.week) { week = shiftDay(week || mondayOf(today()), +x.week); paint(); }
      else if (x.set) { const [i, n] = x.set.split(':').map(Number); tick(d, i, n); root.querySelector(`[data-set="${x.set}"]`)?.focus({ preventScroll: true }); }
      else if (x.open) { const i = +x.open; open.has(i) ? open.delete(i) : open.add(i); paint(); root.querySelector(`[data-open="${i}"]`)?.focus({ preventScroll: true }); }
      else if (b.hasAttribute('data-start')) openPlayer({ day: d, edit: fn => editLog(d, fn), finish: () => markDone(d), rate: f => rate(d, f), swap: (i, after) => swapSheet(d, i, after) });
      else if (b.hasAttribute('data-short')) { const t = dayPlan(s, d).training; if (!t) return; open.clear(); if (t.short) removeLog(d); else { removeLog(d); saveLog(d, { status: 'offen', ...dayPlan(fitState(), d, { short: true }).training, touched: true }); } }
      else if (x.swap) swapSheet(d, +x.swap);
      else if (b.hasAttribute('data-skip')) { const on = !skipOn(s, d); setSkip(d, on); const n = nextTraining(fitState()); toast(!on ? 'Der Plan ist angepasst' : n ? `Nächstes Training: ${n.day === shiftDay(d, 1) ? 'morgen' : fmtDate(n.day, { weekday: 'long' })}` : 'Der Plan ist angepasst'); }
      else if (b.hasAttribute('data-timer')) { setTimer(!timerOn()); paint(); }
      else if (x.kg) editLog(d, log => { log.items[+x.kg].kg = +x.to; log.touched = true; });
      else if (b.hasAttribute('data-finish')) finish(d);
      else if (b.hasAttribute('data-rate')) rateSheet(d);
      else if (x.once) onceSheet(x.once === 'done');
      else if (x.sport) { const sp = daySlot(s, x.day).sports.find(q => q.id === x.sport); if (sp) sp.once ? onceSheet(sp.date < today() || !!sp.done, sp) : occurrenceSheet(sp, x.day); }
      else if (b.hasAttribute('data-sick')) sickSheet();
      else if (b.hasAttribute('data-fit')) { endSick(); toast('Schön! Der Plan fängt sanft wieder an'); }
      else if (x.unsick) { if (await confirmBox('Pause entfernen?', 'Die ganze Pause wird gelöscht, als hättest du sie nie eingetragen.', 'Entfernen')) sickPeriods(fitState()).filter(p => p.from <= x.unsick && (!p.to || p.to >= x.unsick)).forEach(p => removeSick(p.id)); }
      else if (x.del) { if (await confirmBox('Eintrag löschen?', `Der Eintrag vom ${fmtDate(x.date)} wird gelöscht.`)) x.del === 'kg' ? removeWeight(x.date) : removeBest(x.date, x.del); }
    });

    // Während der Einrichtung nicht neu zeichnen, sonst gehen Eingaben verloren
    const off = onChange((t, src) => { if (t === 'docs' && src !== 'status' && !(setup && (src === 'local' || setup.touched()))) paint(); });
    paint();
    return () => { closePlayer(); off(); leaveTimer(); };
  }
};

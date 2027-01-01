// Training Schritt für Schritt: immer nur eine Übung, groß, mit einem Knopf. Die Pause läuft von selbst.
import { esc } from '../lib/util.js';
import { onChange } from '../lib/store.js';
import { FEEDBACK, EFFECT, weekInfo, dayPlan, targetText, loadText, loadsFor, versionFor, pastOf, recordsOf, setSec } from '../lib/fitness.js';
import { fitState } from '../lib/fitness-data.js';
import { timerOn, startRest, startHold, stopTimer, setView, stayAwake, changeRest } from './fitness-timer.js';
import '../styles/player.css';

const UNIT = { wdh: 'Wiederholungen', sec: 'Sekunden', min: 'Minuten' };
let shut = null;
export const closePlayer = () => shut?.();
export const recordText = r => `${r.name}: ${r.reps}${r.unit === 'sec' ? ' Sek.' : r.unit === 'min' ? ' Min.' : ''}${r.kg ? ` mit ${loadText(r.load, r.kg)}` : ''} (vorher ${r.was.reps}${r.was.kg && r.was.kg !== r.kg ? ` mit ${loadText(r.load, r.was.kg)}` : ''})`;

/** Einheiten der Woche als Punkte mit Text */
export function unitsHTML(day) {
  const { done, target } = weekInfo(fitState(), day), n = Math.max(done, target);
  return `<p class="ft-units"><span aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${i < done ? ' class="on"' : ''}></i>`).join('')}</span><b class="num">${done > target ? `${done} ${done === 1 ? 'Einheit' : 'Einheiten'}` : `${done} von ${target} Einheiten`}</b> in dieser Woche</p>`;
}
/** Was die Bewertung bewirkt; mit Schmerzen und nach der Kurzversion wird nichts schwerer */
export const effectOf = (k, t) => (t.pain || t.short) && (k === 'leicht' || k === 'passt') ? EFFECT.mittel : EFFECT[k];
/** Bewertung: vier Knöpfe und die Frage nach Schmerzen */
export const rateHTML = t => `<label class="check fp-pain"><input type="checkbox" data-pain ${t.pain ? 'checked' : ''}> Mir hat dabei etwas wehgetan</label>
  <div class="fp-fb">${Object.entries(FEEDBACK).map(([k, l]) => `<button class="btn ${t.feedback === k ? '' : 'ghost'}" data-p="fb" data-v="${k}"><b>${l}</b><span>${effectOf(k, t)}</span></button>`).join('')}</div>`;

/** edit(fn) ändert das Training, finish() speichert es als fertig (true = neuer Bestwert), rate(bewertung) trägt die Bewertung ein, swap(i, danach) öffnet das Tauschen */
export function openPlayer({ day, edit, finish, rate, swap }) {
  closePlayer();
  const T = () => dayPlan(fitState(), day).training, left = x => !x.done.every(Boolean), skipped = new Set();
  const start = T(); if (!start) return;
  const began = start.items.some(i => i.done.some(Boolean));
  let at = Math.max(0, start.items.findIndex(left)), phase = start.items.some(left) ? (began || !start.warm?.length ? 'set' : 'warm') : 'end', reps = null, last = null, clock = null, busy = false, best = false;
  const el = document.createElement('div'); el.className = 'fp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Training');
  document.body.appendChild(el); document.body.classList.add('noscroll'); stayAwake(true);

  /** Welche Übung kommt nach i? Erst der Partner im Wechsel, dann dieselbe, dann die nächste offene. -1 = alles fertig */
  function after(t, i) {
    const open = (x, k) => left(x) && !skipped.has(k), it = t.items[i], pair = t.items.findIndex((x, k) => x.name === it.pair && open(x, k));
    if (pair >= 0) return pair; if (open(it, i)) return i;
    const later = t.items.findIndex((x, k) => k > i && open(x, k)); return later >= 0 ? later : t.items.findIndex(open);
  }
  const go = (i, p = 'set') => { stopTimer(); clock = null; reps = null; if (i < 0) phase = 'end'; else { at = i; phase = p; } paint(); };
  const list = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const what = it => `${it.reps} ${it.unit === 'wdh' ? 'Wdh.' : it.unit === 'sec' ? 'Sek.' : 'Min.'}${it.uni ? ' je Seite' : ''}${it.load ? ', ' + loadText(it.load, it.kg) : ''}`;

  /** Ablauf unter der Uhr: was schon geschafft ist, was gerade läuft und wann der Rest ungefähr drankommt */
  function planHTML(t) {
    const sim = { items: t.items.map(x => ({ ...x, done: [...x.done] })) }, starts = new Map(), now = phase === 'warm' ? -1 : at;
    let sec = phase === 'warm' ? (t.short ? 120 : 300) : phase === 'rest' ? t.items[last?.i ?? at].rest || 60 : 0;
    for (let i = at, n = 0; i >= 0 && n < 200; n++) { const x = sim.items[i], k = x.done.indexOf(false); if (k < 0) break; if (!starts.has(i)) starts.set(i, sec); sec += setSec(x); x.done[k] = true; i = after(sim, i); }
    const min = s => `in ${Math.max(1, Math.round(s / 60))} Min.`, amount = x => `${x.reps} ${x.unit === 'wdh' ? 'Wdh.' : x.unit === 'sec' ? 'Sek.' : 'Min.'}`;
    const row = (cls, mark, name, sub, time) => `<li class="${cls}"${cls === 'now' ? ' aria-current="step"' : ''}><i aria-hidden="true">${mark}</i><div><b>${esc(name)}</b><span>${esc(sub)}</span></div><em class="num">${time}</em></li>`;
    const rows = t.items.map((x, i) => {
      const n = x.done.filter(Boolean).length, m = x.done.length, sets = m === 1 ? '1 Satz' : `${m} Sätze`;
      if (n === m) return row('ok', '✓', x.name, `${sets} geschafft`, '');
      if (i === now) return row('now', i + 1, x.name, `Satz ${n + 1} von ${m}, ${amount(x)}`, phase === 'rest' ? 'Gleich' : 'Jetzt');
      if (skipped.has(i)) return row('skip', '–', x.name, 'Übersprungen', '');
      return row('', i + 1, x.name, n ? `${n} von ${m} Sätzen geschafft` : `${sets}, ${amount(x)}`, starts.has(i) ? min(starts.get(i)) : '');
    });
    if (t.warm?.length) rows.unshift(row(phase === 'warm' ? 'now' : 'ok', phase === 'warm' ? '•' : '✓', 'Aufwärmen', t.short ? 'Etwa 2 Minuten' : 'Etwa 5 Minuten', phase === 'warm' ? 'Jetzt' : ''));
    if (t.cool?.length) rows.push(row('', '•', 'Ausklang', 'Dehnen und ruhig atmen', min(sec)));
    return `<section class="fp-plan" aria-label="Ablauf"><div class="fp-plan-h"><h3>Ablauf</h3><span class="num">noch etwa ${Math.max(1, Math.round(sec / 60))} Min.</span></div><ol tabindex="0">${rows.join('')}</ol></section>`;
  }

  const VIEW = {
    warm: t => ({ mid: `<h2>Aufwärmen</h2><p class="fp-s">${t.short ? 'Etwa 2 Minuten' : 'Etwa 5 Minuten'}</p>${list(t.warm)}`, foot: '<button class="btn fp-go" data-p="los">Los geht’s</button>' }),
    set: t => {
      const it = t.items[at], n = it.done.indexOf(false), s = fitState(), past = pastOf(s, day, it.id), L = it.load ? loadsFor(it.load, versionFor(s.versions, day)?.profile || {}) : [], k = L.indexOf(it.kg), w = it.unit === 'wdh', r = reps ?? it.reps;
      const kg = (to, sign, label) => L.length > 1 ? `<button class="icon-btn" data-p="kg" data-v="${to ?? ''}" ${to == null ? 'disabled' : ''} aria-label="${label}">${sign}</button>` : '';
      return { mid: `<p class="fp-s">Satz ${n + 1} von ${it.done.length}</p><h2>${esc(it.name)}</h2>
          ${clock ? `<div class="fp-big num" role="timer">${clock.left}</div><p class="fp-s">${esc(clock.label)}</p>` : `<div class="fp-n">${w ? `<button class="icon-btn" data-p="less" aria-label="Weniger geschafft" ${r ? '' : 'disabled'}>−</button>` : ''}<div class="fp-big num">${r}</div>${w ? '<button class="icon-btn" data-p="more" aria-label="Mehr geschafft">+</button>' : ''}</div>
          <p class="fp-s">${UNIT[it.unit]}${it.uni ? ' je Seite' : ''}${w && r !== it.reps ? `, geplant ${it.reps}` : ''}</p>`}
          ${it.load ? `<div class="fp-kg">${kg(L[k - 1], '−', 'Weniger Gewicht')}<b class="num">${esc(loadText(it.load, it.kg))}${it.per ? ' ' + esc(it.per) : ''}</b>${kg(L[k + 1], '+', 'Mehr Gewicht')}</div>` : ''}
          <p class="fp-h">${esc(it.hint)}${it.tempo ? ` <b>${esc(it.tempo)}</b>` : ''}</p>
          ${past.last ? `<p class="fp-l num">Letztes Mal ${past.last.sets.join(', ')}${past.top.reps > past.last.reps || past.top.kg > past.last.kg ? ` · Rekord ${past.top.reps}${past.top.kg !== it.kg && past.top.kg ? ' mit ' + esc(loadText(it.load, past.top.kg)) : ''}` : ''}</p>` : ''}`,
        foot: clock ? '<button class="btn ghost fp-go" data-p="halt">Abbrechen</button>' : `<button class="btn fp-go" data-p="${w ? 'ok' : 'hold'}">${w ? 'Satz geschafft' : `${it.reps} ${it.unit === 'sec' ? 'Sekunden' : 'Minuten'} starten`}</button>
          <div class="fp-a">${w ? '' : '<button class="link" data-p="ok">Ohne Uhr geschafft</button>'}${it.done.some(Boolean) ? '' : '<button class="link" data-p="swap">Tauschen</button>'}<button class="link" data-p="skip">Überspringen</button></div>` };
    },
    rest: t => { const it = t.items[at]; return { mid: `<p class="fp-s">Pause</p><div class="fp-big num" role="timer">${clock?.left ?? ''}</div><div class="fp-bar"><i style="width:${(clock?.share ?? 1) * 100}%"></i></div><div class="fp-pm"><button class="btn ghost" data-p="minus" ${clock && !clock.less ? 'disabled' : ''} aria-label="15 Sekunden weniger Pause">−15 Sek.</button><button class="btn ghost" data-p="plus" aria-label="15 Sekunden mehr Pause">+15 Sek.</button></div><p class="fp-s">Danach</p><h3>${esc(it.name)}</h3><p class="fp-h num">${esc(what(it))}</p>`,
      foot: `<button class="btn fp-go" data-p="weiter">Weiter</button><div class="fp-a"><button class="link" data-p="undo">Letzten Satz ändern</button></div>` }; },
    end: t => {
      const open = t.items.reduce((a, i) => a + i.done.filter(x => !x).length, 0), any = t.items.some(i => i.done.some(Boolean)), rec = recordsOf(fitState(), day, t);
      if (!any) return { mid: '<h2>Noch nichts geschafft</h2><p class="fp-h">Du hast alle Übungen übersprungen.</p>', foot: '<button class="btn fp-go" data-p="offen">Zurück zu den Übungen</button>' };
      return { mid: `<h2>${open ? 'Fast alles geschafft' : 'Geschafft!'}</h2>${open ? `<p class="fp-h">${open} ${open === 1 ? 'Satz ist' : 'Sätze sind'} noch offen. Das ist okay, der Plan passt sich an.</p>` : ''}
          ${rec.length ? `<div class="fp-rec"><b>Neuer Rekord</b>${rec.map(r => `<span class="num">${esc(recordText(r))}</span>`).join('')}</div>` : ''}
          ${best ? '<p class="fp-h">Stark, dein Bestwert ist jetzt höher.</p>' : ''}${unitsHTML(day)}${t.cool?.length ? `<p class="fp-s">Zum Schluss</p>${list(t.cool)}` : ''}`,
        foot: `<h3 class="fp-q">Wie war das Training?</h3>${rateHTML(t)}${open ? '<div class="fp-a"><button class="link" data-p="offen">Zurück zu den offenen Sätzen</button></div>' : ''}` };
    }
  };
  function paint() {
    let t = T(); if (!t || t.status === 'fertig' && phase !== 'end') return close();
    if (phase === 'set' && !left(t.items[at] || { done: [true] })) { const n = t.items.findIndex((x, k) => left(x) && !skipped.has(k)); if (n < 0) phase = 'end'; else at = n; }
    if (phase === 'end' && t.status !== 'fertig' && t.items.some(i => i.done.some(Boolean))) { busy = true; best = finish() || best; busy = false; t = T(); } // durch = fertig, auch ohne Bewertung
    const n = t.items.reduce((a, i) => a + i.done.filter(Boolean).length, 0), m = t.items.reduce((a, i) => a + i.done.length, 0), v = VIEW[phase](t), f = el.contains(document.activeElement) ? document.activeElement.dataset.p : null;
    el.innerHTML = `<div class="fp-top"><button class="icon-btn" data-p="zu" aria-label="Training verlassen">✕</button><div class="fp-bar"><i style="width:${m ? n / m * 100 : 0}%"></i></div><span class="num">${n} / ${m}</span></div><div class="fp-mid fp-${phase}"><div>${v.mid}</div></div>${phase === 'end' ? '' : planHTML(t)}<div class="fp-foot">${v.foot}</div>`;
    const ol = el.querySelector('.fp-plan ol'), cur = ol?.querySelector('.now'); if (cur) { const before = cur.previousElementSibling?.offsetHeight || 0; ol.scrollTop = cur.offsetTop - (before + cur.offsetHeight <= ol.clientHeight ? before : 0); } // das Letzte davor bleibt sichtbar, wenn Platz ist
    (f && el.querySelector(`[data-p="${f}"]:not(:disabled)`) || el.querySelector('.fp-go'))?.focus({ preventScroll: true });
  }
  /** Nur die Zahl austauschen, sonst ginge jede Sekunde ein Tipp verloren */
  setView(c => {
    const fresh = !clock; clock = c; if (fresh) return paint();
    const b = el.querySelector('.fp-mid .fp-big'); if (!b) return; if (b.textContent !== c.left) b.textContent = c.left;
    const i = el.querySelector('.fp-mid .fp-bar i'); if (i) i.style.width = c.share * 100 + '%';
    const m = el.querySelector('[data-p=minus]'); if (m) m.disabled = !c.less;
    if (phase === 'set') { const l = b.nextElementSibling; if (l.textContent !== c.label) l.textContent = c.label; }
  });
  function ok() {
    const i = at, t = T(), it = t.items[i], n = it.done.indexOf(false), r = reps ?? it.reps; if (n < 0) return;
    busy = true; edit(log => { const x = log.items[i]; x.done[n] = true; if (r !== x.reps || x.got) { x.got ||= Array(x.done.length).fill(null); x.got[n] = r === x.reps ? null : r; } }); busy = false;
    last = { i, n }; const j = after(T(), i);
    if (j < 0 || !timerOn()) return go(j);
    stopTimer(); clock = null; reps = null; at = j; phase = 'rest'; startRest(it.rest || 60, '', () => go(at));
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return; const a = b.dataset.p, t = T(), it = t?.items[at]; if (!t) return close();
    if (a === 'zu') close();
    else if (a === 'los') go(at);
    else if (a === 'less' || a === 'more') { reps = Math.max(0, Math.min(200, (reps ?? it.reps) + (a === 'more' ? 1 : -1))); paint(); }
    else if (a === 'kg') { busy = true; edit(log => { log.items[at].kg = +b.dataset.v; log.touched = true; }); busy = false; paint(); }
    else if (a === 'ok') ok();
    else if (a === 'hold') { clock = null; startHold(it.unit === 'min' ? it.reps * 60 : it.reps, it.uni, () => { clock = null; ok(); }); }
    else if (a === 'halt') go(at);
    else if (a === 'plus' || a === 'minus') changeRest(a === 'plus' ? 15 : -15);
    else if (a === 'weiter') go(at);
    else if (a === 'undo' && last) { const { i, n } = last; busy = true; edit(log => { log.items[i].done[n] = false; if (log.items[i].got) log.items[i].got[n] = null; log.touched = true; }); busy = false; go(i); }
    else if (a === 'skip') { skipped.add(at); go(after(t, at)); }
    else if (a === 'swap') swap(at, () => { reps = null; paint(); });
    else if (a === 'offen') { skipped.clear(); if (t.status === 'fertig') { busy = true; edit(log => { log.status = 'offen'; log.touched = true; }); busy = false; } go(t.items.findIndex(left)); }
    else if (a === 'fb') { close(); rate(b.dataset.v); }
  });
  el.addEventListener('change', e => { if (e.target.matches('[data-pain]')) { busy = true; edit(log => { log.pain = e.target.checked; }); busy = false; paint(); el.querySelector('[data-pain]')?.focus({ preventScroll: true }); } });
  const key = e => { if (e.key === 'Escape' && !document.querySelector('.sheet-bg')) close(); };
  const seen = () => { if (!document.hidden) stayAwake(true); };
  document.addEventListener('keydown', key); document.addEventListener('visibilitychange', seen);
  const off = onChange((t, src) => { if (t === 'docs' && src === 'remote' && !busy) paint(); });
  function close() {
    if (!shut) return; shut = null; off(); setView(null); stopTimer(); stayAwake(false); el.remove();
    document.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', seen);
    if (!document.querySelector('.sheet-bg')) document.body.classList.remove('noscroll');
  }
  shut = close; paint();
}

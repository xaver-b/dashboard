// Fokus-Timer zum Lernen: Dauer wählen, eine Sache machen, danach kurze Pause. Rechnet mit der echten Uhrzeit,
// läuft also auch weiter, wenn man die Seite wechselt oder die App neu lädt. Der Stand liegt nur auf diesem Gerät.
import { esc, ls, today } from './util.js';
import { toast, sheet } from './ui.js';
import { list, get } from './store.js';
import { sound, wakeSound, stayAwake } from '../modules/fitness-timer.js';
import { toggleTodo } from '../modules/todos.js';
import '../styles/player.css';

const K = 'dash:focus', LOG = 'dash:focus:log', TIMES = [15, 25, 45, 60];
let shut = null, tick = 0; const subs = new Set();
/** { kind: 'fokus' | 'pause', min, todo, end } läuft, { …, left } angehalten, null = aus */
const state = () => ls.get(K, null), save = s => { s ? ls.set(K, s) : ls.del(K); watch(); subs.forEach(f => f()); };
const left = s => Math.max(0, s.left ?? s.end - Date.now()), clock = ms => { const x = Math.ceil(ms / 1000); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
const log = () => { const l = ls.get(LOG, null); return l?.day === today() ? l : { day: today(), n: 0, min: 0 }; };
const rest = min => (min >= 45 ? 10 : 5);
export const focusLeft = () => { const s = state(); return s && s.kind === 'fokus' ? clock(left(s)) : null; };
export const onFocus = f => { subs.add(f); return () => subs.delete(f); };

function watch() { clearInterval(tick); tick = 0; const s = state(); if (s && s.left == null) tick = setInterval(step, 250); }
function step() {
  const s = state(); if (!s) return watch();
  if (s.left == null && Date.now() >= s.end) {
    const late = Date.now() - s.end > 60e3; // App war zu oder das Gerät gesperrt: nicht nachträglich klingeln
    if (!late) { sound(880); sound(1175, .16, .35); sound(1568, .5, .5); navigator.vibrate?.([120, 80, 200]); }
    if (s.kind === 'fokus') { const l = log(); ls.set(LOG, { ...l, n: l.n + 1, min: l.min + s.min }); }
    const done = s.kind === 'fokus' ? { min: s.min, todo: s.todo } : null; save(null);
    if (shut) shut.finished(done); else toast(done ? `${s.min} Minuten geschafft. Mach kurz Pause` : 'Pause vorbei');
    return;
  }
  subs.forEach(f => f(true));
}
watch();

export function openFocus(todo = '') {
  shut?.(); const s0 = state(); let view = s0 ? 'run' : 'pick', min = ls.get('dash:focus:min', 25), pick = todo, last = null;
  const el = document.createElement('div'); el.className = 'fp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Fokus-Timer');
  document.body.appendChild(el); document.body.classList.add('noscroll');
  const open = () => list('todos').filter(t => !t.done).sort((a, b) => (b.kind === 'ha') - (a.kind === 'ha') || ((a.due || '9') < (b.due || '9') ? -1 : 1));
  const name = id => { const t = id && get('todos', id); return t ? t.title : ''; };
  const VIEW = {
    pick: () => { const l = log(), T = open(); if (pick && !get('todos', pick)) pick = ''; return {
      mid: `<h2>Fokus</h2><p class="fp-h">Leg alles andere weg und mach nur eine Sache.</p><div class="fo-t" role="group" aria-label="Dauer">${TIMES.map(m => `<button data-min="${m}" class="${m === min ? 'on' : ''}" aria-pressed="${m === min}"><b class="num">${m}</b>Min.</button>`).join('')}</div>
        ${T.length ? `<button class="fo-w" data-p="was"><span>${pick ? esc(name(pick)) : 'Woran? (freiwillig)'}</span><span aria-hidden="true">›</span></button>` : ''}${l.n ? `<p class="fp-l num">Heute schon ${l.min} Minuten</p>` : ''}`,
      foot: '<button class="btn fp-go" data-p="los">Los</button>' }; },
    run: () => { const s = state(), p = s.kind === 'pause'; return {
      mid: `<p class="fp-s">${p ? 'Pause' : s.left != null ? 'Angehalten' : 'Fokus'}</p><div class="fp-big fo-big num" role="timer">${clock(left(s))}</div><div class="fp-bar fo-bar"><i></i></div>${!p && name(s.todo) ? `<h3>${esc(name(s.todo))}</h3>` : p ? '<p class="fp-h">Steh kurz auf, trink was, schau aus dem Fenster.</p>' : ''}`,
      foot: p ? '<button class="btn fp-go" data-p="ende">Pause beenden</button>' : `<button class="btn fp-go" data-p="halt">${s.left != null ? 'Weiter' : 'Anhalten'}</button><div class="fp-a"><button class="link" data-p="ende">Abbrechen</button></div>` }; },
    done: () => { const t = last.todo && get('todos', last.todo), l = log(); return {
      mid: `<h2>${last.min} Minuten geschafft</h2>${l.n > 1 ? `<p class="fp-s num">Heute zusammen ${l.min} Minuten</p>` : ''}${t && !t.done ? `<p class="fp-h">Bist du mit „${esc(t.title)}“ fertig?</p><button class="btn ghost" data-p="fertig">Abhaken</button>` : ''}`,
      foot: `<button class="btn fp-go" data-p="pause">${rest(last.min)} Minuten Pause</button><div class="fp-a"><button class="link" data-p="neu">Gleich weiter</button></div>` }; }
  };
  const bar = s => { const i = el.querySelector('.fo-bar i'); if (i) i.style.width = left(s) / (s.min * 600) + '%'; };
  function paint() {
    if (view === 'run' && !state()) view = 'pick';
    const v = VIEW[view](), f = document.activeElement?.closest?.('.fp') ? document.activeElement.dataset : null;
    el.innerHTML = `<div class="fp-top"><button class="icon-btn" data-p="zu" aria-label="Schließen">✕</button></div><div class="fp-mid"><div>${v.mid}</div></div><div class="fp-foot">${v.foot}</div>`;
    if (view === 'run') bar(state()); stayAwake(view === 'run' && state()?.left == null);
    (f?.min && el.querySelector(`[data-min="${f.min}"]`) || f?.p && el.querySelector(`[data-p="${f.p}"]`) || el.querySelector('.fp-go'))?.focus({ preventScroll: true });
  }
  const begin = (kind, m, t) => { wakeSound(); save({ kind, min: m, todo: t || '', end: Date.now() + m * 60e3 }); view = 'run'; paint(); };
  function what() {
    const s = sheet('Woran arbeitest du?', `<div class="list"><button class="item" data-id=""><span class="main"><span class="t">Nichts Bestimmtes</span></span></button>${open().slice(0, 60).map(t => `<button class="item" data-id="${esc(t.id)}"><span class="main"><span class="t">${esc(t.title)}</span>${t.subject ? `<span class="s">${esc(t.subject)}</span>` : ''}</span></button>`).join('')}</div>`);
    s.el.onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; pick = b.dataset.id; s.close(); paint(); };
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.p, s = state();
    if (b.dataset.min) { min = +b.dataset.min; ls.set('dash:focus:min', min); paint(); }
    else if (a === 'zu') close();
    else if (a === 'was') what();
    else if (a === 'los') begin('fokus', min, pick);
    else if (a === 'halt' && s) { wakeSound(); const { end, left: l, ...o } = s; save(l != null ? { ...o, end: Date.now() + l } : { ...o, left: left(s) }); paint(); }
    else if (a === 'ende') { save(null); view = 'pick'; paint(); }
    else if (a === 'fertig') { if (!get('todos', last.todo)?.done) toggleTodo(last.todo); pick = ''; paint(); }
    else if (a === 'pause') begin('pause', rest(last.min));
    else if (a === 'neu') { view = 'pick'; paint(); }
  });
  const live = () => { const s = state(); if (view !== 'run' || !s) return; const n = el.querySelector('.fo-big'), t = clock(left(s)); if (n && n.textContent !== t) n.textContent = t; bar(s); };
  const key = e => { if (e.key === 'Escape' && !document.querySelector('.sheet-bg')) close(); }, seen = () => { if (!document.hidden) { step(); if (shut && view === 'run' && state()?.left == null) stayAwake(true); } }, nav = () => close();
  function close() {
    if (!shut) return; shut = null; subs.delete(live); stayAwake(false); el.remove();
    document.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', seen); window.removeEventListener('hashchange', nav);
    if (!document.querySelector('.sheet-bg')) document.body.classList.remove('noscroll');
  }
  shut = close; shut.finished = d => { last = d; view = d ? 'done' : 'pick'; paint(); };
  subs.add(live); document.addEventListener('keydown', key); document.addEventListener('visibilitychange', seen); window.addEventListener('hashchange', nav); paint();
}

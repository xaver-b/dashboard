// Pausen- und Haltezeit-Uhr im Training. Rechnet mit der echten Uhrzeit, stimmt also auch nach einem App-Wechsel.
import { ls } from '../lib/util.js';

export const timerOn = () => ls.get('dash:fit:timer', true) !== false;
export const setTimer = on => { ls.set('dash:fit:timer', on); if (!on) stopTimer(); };
const clock = s => s < 60 ? String(s) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
let run = null, el = null, view = null, stay = false, tick = 0, audio = null, lock = null;

export function sound(freq, at = 0, len = .12) {
  try {
    const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = freq; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
  } catch {}
}
/** Muss beim Antippen laufen, sonst erlaubt das iPhone keinen Ton */
export function wakeSound() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // Musik läuft weiter
    audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.()?.catch?.(() => {});
  } catch {}
  keepOn();
}
/** Die Trainingsansicht zeigt die Uhr selbst groß an: fn({ label, left, share, kind, less }) */
export const setView = fn => { view = fn; };
/** Bildschirm auch zwischen den Pausen anlassen, solange trainiert wird */
export function stayAwake(on) { stay = on; if (on) keepOn(); else if (!run) { lock?.release?.().catch?.(() => {}); lock = null; } }
/** Bildschirm anlassen, solange die Uhr läuft */
async function keepOn() {
  if (lock || !navigator.wakeLock) return;
  try { const l = lock = await navigator.wakeLock.request('screen'); l.addEventListener('release', () => { if (lock === l) lock = null; }); if (!run && !stay) l.release(); } catch { lock = null; }
}
const onVis = () => { if (!document.hidden && run) { keepOn(); step(); } };

function begin(phases, kind, onDone) {
  stopTimer(); wakeSound();
  run = { phases, i: 0, end: Date.now() + phases[0].sec * 1000, kind, onDone, beep: null };
  document.addEventListener('visibilitychange', onVis); tick = setInterval(step, 200);
  if (view) return step();
  el = document.createElement('div'); el.className = 'ft-timer'; el.setAttribute('role', 'timer');
  el.innerHTML = `<div class="ft-timer-t"><span></span><b class="num"></b></div>${kind === 'rest' ? '<button class="btn ghost small" data-rest="-15" aria-label="15 Sekunden weniger Pause">−15</button><button class="btn ghost small" data-rest="15" aria-label="15 Sekunden mehr Pause">+15</button>' : ''}<button class="btn small" data-stop>${kind === 'rest' ? 'Weiter' : 'Abbrechen'}</button><i></i>`;
  el.onclick = e => { if (e.target.closest('[data-stop]')) stopTimer(); else { const b = e.target.closest('[data-rest]'); if (b) changeRest(+b.dataset.rest); } };
  document.body.appendChild(el); step();
}
function step() {
  if (!run) return;
  while (Date.now() >= run.end) {
    if (run.i === run.phases.length - 1) {
      const done = run.onDone; sound(880); sound(1175, .16, .35); navigator.vibrate?.([120, 80, 200]);
      stopTimer(); done?.(); return;
    }
    run.end += run.phases[++run.i].sec * 1000; run.beep = null; sound(880, 0, .3); navigator.vibrate?.(120);
  }
  const p = run.phases[run.i], left = Math.ceil((run.end - Date.now()) / 1000);
  if (left <= 3 && run.beep !== left) { run.beep = left; sound(600, 0, .08); }
  if (view) return view({ label: p.label, left: clock(left), share: Math.max(0, Math.min(1, (run.end - Date.now()) / p.sec / 1000)), kind: run.kind, less: canLess() });
  el.querySelector('span').textContent = p.label; el.querySelector('b').textContent = clock(left);
  const m = el.querySelector('[data-rest="-15"]'); if (m) m.disabled = !canLess();
  el.querySelector('i').style.width = Math.max(0, Math.min(100, (run.end - Date.now()) / p.sec / 10)) + '%';
}
export function stopTimer() {
  clearInterval(tick); el?.remove(); el = null; run = null;
  document.removeEventListener('visibilitychange', onVis); if (!stay) { lock?.release?.().catch?.(() => {}); lock = null; }
}
/** Kürzer geht nur, solange mehr als 15 Sekunden übrig sind; sonst reicht „Weiter“ */
const canLess = () => !!run && run.end - Date.now() > 15000;
/** Laufende Pause um sec Sekunden länger oder (negativ) kürzer machen */
export function changeRest(sec) {
  if (run?.kind !== 'rest' || sec < 0 && !canLess()) return;
  run.end += sec * 1000; run.phases[run.i].sec += sec; run.beep = null; step();
}
/** Beim Verlassen von Fitness: Pause läuft sichtbar weiter, eine Halteübung wird abgebrochen */
export const leaveTimer = () => { if (run?.kind === 'hold') stopTimer(); };
export const startRest = (sec, next, onDone) => { if (sec > 0) begin([{ label: next ? `Pause, dann ${next}` : 'Pause', sec }], 'rest', onDone); };
export const startHold = (sec, both, onDone) => begin([{ label: 'Geh in Position', sec: 5 }, { label: both ? 'Erste Seite' : 'Halten', sec }, ...(both ? [{ label: 'Seite wechseln', sec: 5 }, { label: 'Zweite Seite', sec }] : [])], 'hold', onDone);

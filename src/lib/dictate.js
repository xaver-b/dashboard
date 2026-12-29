// Diktieren in ein Textfeld: schreibt nur mit, was man sagt. Startet nur über den Mikrofon-Knopf daneben.
import { toast } from './ui.js';
import { ICONS } from './nav.js';
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const micButton = `<button type="button" class="dict" aria-label="Diktieren" title="Diktieren" aria-pressed="false">${ICONS.mic}</button>`;
/** Verbindet Knopf und Feld. onEnd läuft, wenn das Diktat vorbei ist */
export function dictate(btn, input, onEnd = () => {}) {
  let rec = null;
  const mark = on => { btn.classList.toggle('rec', on); btn.setAttribute('aria-pressed', on); };
  const stop = () => { if (!rec) return; const r = rec; rec = null; r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch {} mark(false); onEnd(); };
  btn.onclick = () => {
    if (rec) return stop();
    if (!SR) { input.focus(); return toast('Diktieren geht hier nicht. Nutze das Mikrofon auf deiner Tastatur.'); }
    const before = input.value.trim() ? input.value.trim() + ' ' : '', max = input.maxLength > 0 ? input.maxLength : Infinity;
    rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = false;
    rec.onresult = e => { input.value = (before + [...e.results].map(r => r[0].transcript).join('').trim()).slice(0, max); };
    rec.onerror = e => { const err = e.error; stop(); if (err !== 'no-speech' && err !== 'aborted') toast(/not-allowed/.test(err) ? 'Mikrofon blockiert. Erlaube den Zugriff oder nutze das Mikrofon auf deiner Tastatur.' : 'Diktieren hat nicht geklappt. Nutze das Mikrofon auf deiner Tastatur.'); };
    rec.onend = stop;
    try { rec.start(); mark(true); } catch { stop(); toast('Mikrofon konnte nicht gestartet werden. Nutze das Mikrofon auf deiner Tastatur.'); }
  };
  return { stop, active: () => !!rec };
}

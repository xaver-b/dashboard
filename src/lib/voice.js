// Spracheingabe: sprechen oder tippen → To-do, Hausaufgabe, Klausur, Notiz, Termin – oder eine Frage beantworten.
import { parseCommand, answerQuery } from '../../supabase/functions/_shared/parse.js';
import { esc, uid, today, ls, fmtTime } from './util.js';
import { sheet, toast } from './ui.js';
import { list, put } from './store.js';
import { subjects } from './subjects.js';
import { callFunction } from './supabase.js';
import { loadEvents, eventsOn, cachedCalendars, invalidateEvents } from './calendar.js';

const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
const ICON = { todo: '✅', exam: '📝', note: '🗒️', event: '📅', query: '💬' };
const KIND = { todo: 'To-do', exam: 'Klausur', note: 'Notiz', event: 'Termin', query: 'Frage' };
const EXAMPLES = ['Mathe Hausaufgabe Seite 42 bis morgen', 'Bio Ex am Dienstag', 'Termin Freitag um 15 Uhr Zahnarzt', 'Notiz: Geschenkidee für Lisa', 'Was steht heute an?'];

/** Vorlesen (nur wenn mit dem Mikrofon gesprochen wurde) */
function speak(text) {
  try {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch { /* egal */ }
}

/** Führt einen erkannten Befehl aus. Gibt die Antwort als Text zurück. */
export async function runCommand(cmd) {
  const d = cmd.data;
  if (cmd.type === 'todo') put('todos', uid(), d);
  else if (cmd.type === 'exam') put('exams', uid(), d);
  else if (cmd.type === 'note') put('notes', uid(), { title: d.title, body: d.body, pinned: false, edited: new Date().toISOString() });
  else if (cmd.type === 'event') {
    if (!navigator.onLine) throw new Error('Offline – Termine gehen nur mit Internet.');
    let cals = cachedCalendars().filter(c => c.href !== 'birthdays');
    if (!cals.length) { cals = (await callFunction('caldav', { action: 'calendars' })).calendars || []; ls.set('dash:cal:list', cals); }
    const last = ls.get('dash:cal:lastcal', ''), cal = cals.find(c => c.href === last) || cals[0];
    if (!cal) throw new Error('Kein iCloud-Kalender gefunden');
    let start, end;
    if (d.allDay) { start = d.date; const e = new Date(d.date + 'T12:00:00'); e.setDate(e.getDate() + 1); end = e.toISOString().slice(0, 10); }
    else { const s = new Date(`${d.date}T${d.time}:00`); start = s.toISOString(); end = new Date(+s + 36e5).toISOString(); }
    await callFunction('caldav', { action: 'create', event: { calendar: cal.href, title: d.title, start, end, allDay: d.allDay, location: d.location || '', notes: '' } });
    invalidateEvents();
  } else if (cmd.type === 'query') {
    const events = await new Promise(res => {
      let done = false; const finish = v => { if (!done) { done = true; res(v); } };
      loadEvents(d.date, d.date, r => { if (!r.fromCache || !navigator.onLine) finish(r.events || []); });
      setTimeout(() => finish([]), 6000);
    });
    return answerQuery(d, {
      today: today(), todos: list('todos'), exams: list('exams'),
      events: eventsOn(events, d.date).map(e => ({ time: e.allDay ? '' : fmtTime(e.start), title: e.title }))
    });
  }
  return cmd.reply;
}

/** Öffnet das Eingabefeld. auto = gleich das Mikrofon starten */
export function openVoice({ auto = false } = {}) {
  const s = sheet('Sag es dem Dashboard', `
    <div class="vc">
      <div class="vc-in"><textarea id="vc-t" rows="2" placeholder="Sprich oder schreib, z. B. „${esc(EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)])}“"></textarea>
        <button class="vc-mic" id="vc-mic" type="button" aria-label="Mikrofon">🎙️</button></div>
      <div class="vc-hint small muted" id="vc-hint">${Rec ? 'Tippe aufs Mikrofon und sprich.' : 'Tipp: Nutze das Mikrofon auf deiner Tastatur (iPhone: unten rechts 🎙️).'}</div>
      <div class="vc-prev hidden" id="vc-prev"></div>
      <div class="vc-ans hidden" id="vc-ans"></div>
      <button class="btn primary" id="vc-go" disabled>Eintragen</button>
      <div class="vc-ex">${EXAMPLES.map(x => `<button class="chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    </div>`);
  const el = s.el, ta = el.querySelector('#vc-t'), go = el.querySelector('#vc-go'), prev = el.querySelector('#vc-prev'), ans = el.querySelector('#vc-ans'), mic = el.querySelector('#vc-mic'), hint = el.querySelector('#vc-hint');
  let cmd = null, spoken = false, rec = null;

  function preview() {
    cmd = parseCommand(ta.value, { today: today(), subjects: subjects() });
    ans.classList.add('hidden');
    if (!cmd) { prev.classList.add('hidden'); go.disabled = true; return; }
    prev.classList.remove('hidden');
    prev.innerHTML = `<span class="vc-ic">${ICON[cmd.type]}</span><div><div class="small muted">${KIND[cmd.type]}</div><div>${esc(cmd.type === 'query' ? 'Ich schaue nach…' : cmd.reply.replace(/ eingetragen\.| gespeichert/, ''))}</div></div>`;
    go.disabled = false; go.textContent = cmd.type === 'query' ? 'Fragen' : 'Eintragen';
  }
  async function submit() {
    if (!cmd) return;
    go.disabled = true;
    try {
      const reply = await runCommand(cmd);
      if (spoken) speak(reply);
      if (cmd.type === 'query') { ans.textContent = reply; ans.classList.remove('hidden'); go.disabled = false; return; }
      toast(reply); s.close();
    } catch (e) { ans.textContent = '⚠️ ' + e.message; ans.classList.remove('hidden'); go.disabled = false; }
  }
  function listen() {
    if (!Rec) { ta.focus(); return; }
    if (rec) { rec.stop(); return; }
    rec = new Rec(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = false;
    const before = ta.value ? ta.value.trim() + ' ' : '';
    rec.onresult = e => { ta.value = before + [...e.results].map(r => r[0].transcript).join(''); preview(); };
    rec.onerror = e => { hint.textContent = e.error === 'not-allowed' ? 'Mikrofon ist blockiert – erlaube es in den Browser-Einstellungen oder nutze das Tastatur-Mikrofon.' : 'Ich habe nichts verstanden, versuch es nochmal.'; };
    rec.onend = () => { rec = null; mic.classList.remove('on'); hint.textContent = 'Fertig? Dann tippe auf „Eintragen“.'; if (cmd && cmd.type === 'query') submit(); };
    spoken = true; mic.classList.add('on'); hint.textContent = 'Ich höre zu…';
    try { rec.start(); } catch { rec = null; mic.classList.remove('on'); }
  }
  ta.addEventListener('input', preview);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
  go.onclick = submit;
  mic.onclick = listen;
  el.querySelector('.vc-ex').onclick = e => { const b = e.target.closest('[data-ex]'); if (b) { ta.value = b.dataset.ex; preview(); ta.focus(); } };
  if (auto && Rec) listen(); else setTimeout(() => ta.focus(), 50);
}

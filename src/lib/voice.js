// Spracheingabe: sprechen oder tippen → To-do, Hausaufgabe, Klausur, Notiz, Termin – oder eine Frage beantworten.
import { parseCommand, answerQuery } from '../../supabase/functions/_shared/parse.js';
import { esc, uid, today, ls, fmtTime } from './util.js';
import { sheet, toast } from './ui.js';
import { list, put } from './store.js';
import { subjects } from './subjects.js';
import { callFunction } from './supabase.js';
import { loadEvents, eventsOn, cachedCalendars, invalidateEvents, EXAM_CATS, KLAUSUR_KINDS, TEST_KINDS, examCat } from './calendar.js';
import { syncExam } from './examcal.js';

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
  else if (cmd.type === 'exam') { const id = uid(); put('exams', id, d); syncExam(id); }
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

// ---------- Dialog: sprechen → vorausgefülltes Formular → prüfen → Speichern ----------
const TYPES = [['todo', 'To-do'], ['exam', 'Klausur'], ['event', 'Termin'], ['note', 'Notiz']];
const kindsFor = c => c === 'test' ? TEST_KINDS : KLAUSUR_KINDS;

/** Erkannten Befehl in einen gemeinsamen Entwurf übersetzen (damit beim Typ-Wechsel nichts verloren geht) */
function toDraft(cmd) {
  const d = cmd.data, o = {};
  if (cmd.type === 'todo') Object.assign(o, { title: d.title, subject: d.subject, date: d.due || '', todoKind: d.kind });
  else if (cmd.type === 'exam') Object.assign(o, { subject: d.subject, title: d.subject, date: d.date, time: d.time, topic: d.topic, examKind: d.kind, examCat: examCat({ cat: d.cat, kind: d.kind }) });
  else if (cmd.type === 'event') Object.assign(o, { title: d.title, date: d.date, time: d.time, location: d.location });
  else if (cmd.type === 'note') Object.assign(o, { title: d.title, body: d.body });
  for (const k of Object.keys(o)) if (o[k] == null) o[k] = '';
  return o;
}
const addHour = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

function fieldsHtml(type, v) {
  const inp = (name, label, attrs = '') => `<label class="f"><span>${label}</span><input name="${name}" value="${esc(v[name] || '')}" ${attrs}></label>`;
  if (type === 'todo') return `
    <div class="seg vc-sub">${[['todo', 'Aufgabe'], ['ha', 'Hausaufgabe']].map(([k, n]) => `<button type="button" data-tk="${k}" class="${(v.todoKind || 'todo') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${inp('title', 'Was ist zu tun?', 'maxlength="300"')}
    <div class="row">${inp('subject', 'Fach', 'list="vc-dl" placeholder="optional"')}${inp('date', 'Fällig am', 'type="date"')}</div>`;
  if (type === 'exam') {
    const c = v.examCat || 'klausur', ks = kindsFor(c);
    return `
    <label class="f"><span>Kategorie</span><select name="examCat">${Object.entries(EXAM_CATS).map(([k, x]) => `<option value="${k}" ${k === c ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
    ${c === 'termin' ? inp('title', 'Titel', 'maxlength="200" placeholder="z. B. Notenschluss"') : `<div class="row"><label class="f"><span>Art</span><select name="examKind">${ks.map(k => `<option ${k === (ks.includes(v.examKind) ? v.examKind : ks[0]) ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    ${inp('subject', 'Fach', 'list="vc-dl"')}</div>`}
    <div class="row">${inp('date', 'Datum', 'type="date"')}${inp('time', 'Uhrzeit', 'type="time"')}</div>
    ${inp('topic', c === 'termin' ? 'Notiz' : 'Thema / Stoff', 'placeholder="optional"')}`;
  }
  if (type === 'event') {
    const cals = cachedCalendars().filter(c => c.href !== 'birthdays');
    const last = ls.get('dash:cal:lastcal', '');
    return `${inp('title', 'Titel', 'maxlength="300"')}
    ${inp('date', 'Datum', 'type="date"')}
    <div class="row">${inp('time', 'Von', 'type="time"')}${inp('end', 'Bis', 'type="time"')}</div>
    <div class="small muted vc-note">Ohne Uhrzeit wird der Termin ganztägig.</div>
    <div class="row">${inp('location', 'Ort', 'placeholder="optional"')}
    ${cals.length ? `<label class="f"><span>Kalender</span><select name="cal">${cals.map(c => `<option value="${esc(c.href)}" ${c.href === last ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}</div>`;
  }
  return `${inp('title', 'Titel', 'maxlength="200"')}
    <label class="f"><span>Text</span><textarea name="body" style="min-height:80px">${esc(v.body || '')}</textarea></label>`;
}

async function saveDraft(type, v) {
  const need = (cond, msg) => { if (!cond) throw new Error(msg); };
  if (type === 'todo') {
    need(v.title?.trim(), 'Schreib noch, was zu tun ist.');
    put('todos', uid(), { title: v.title.trim(), kind: v.todoKind || 'todo', subject: (v.subject || '').trim(), due: v.date || null, notes: '', done: false, created: new Date().toISOString() });
    return (v.todoKind === 'ha' ? 'Hausaufgabe' : 'To-do') + ' gespeichert';
  }
  if (type === 'exam') {
    const cat = v.examCat || 'klausur', t = cat === 'termin';
    if (t) need((v.title || '').trim(), 'Gib dem Schultermin einen Titel.'); else need((v.subject || '').trim(), 'Welches Fach?');
    need(v.date, 'Trag noch das Datum ein.');
    const eid = uid(), ks = kindsFor(cat), kind = t ? '' : ks.includes(v.examKind) ? v.examKind : ks[0];
    put('exams', eid, { cat, kind, subject: t ? '' : v.subject.trim(), title: t ? v.title.trim() : '', date: v.date, time: v.time || '', room: '', topic: (v.topic || '').trim(), grade: '' });
    syncExam(eid);
    return (t ? v.title.trim() : kind) + ' gespeichert (auch im Kalender)';
  }
  if (type === 'note') {
    need((v.title || v.body || '').trim(), 'Die Notiz ist noch leer.');
    put('notes', uid(), { title: (v.title || '').trim(), body: v.body || '', pinned: false, edited: new Date().toISOString() });
    return 'Notiz gespeichert';
  }
  need(v.title?.trim(), 'Gib dem Termin einen Titel.'); need(v.date, 'Trag noch das Datum ein.');
  if (!navigator.onLine) throw new Error('Offline – Termine gehen nur mit Internet.');
  let cals = cachedCalendars().filter(c => c.href !== 'birthdays');
  if (!cals.length) { cals = ((await callFunction('caldav', { action: 'calendars' })).calendars || []); ls.set('dash:cal:list', cals); }
  const cal = cals.find(c => c.href === v.cal) || cals.find(c => c.href === ls.get('dash:cal:lastcal', '')) || cals[0];
  if (!cal) throw new Error('Kein iCloud-Kalender gefunden');
  let start, end;
  const allDay = !v.time;
  if (allDay) { start = v.date; const e = new Date(v.date + 'T12:00:00'); e.setDate(e.getDate() + 1); end = e.toISOString().slice(0, 10); }
  else {
    const s = new Date(`${v.date}T${v.time}:00`); start = s.toISOString();
    let e = v.end ? new Date(`${v.date}T${v.end}:00`) : new Date(+s + 36e5); if (e <= s) e = new Date(+s + 36e5);
    end = e.toISOString();
  }
  await callFunction('caldav', { action: 'create', event: { calendar: cal.href, title: v.title.trim(), start, end, allDay, location: (v.location || '').trim(), notes: '' } });
  ls.set('dash:cal:lastcal', cal.href);
  invalidateEvents();
  return 'Termin gespeichert';
}

/** Öffnet das Eingabefeld. auto = gleich das Mikrofon starten */
export function openVoice({ auto = false } = {}) {
  const s = sheet('Sag es dem Dashboard', `
    <div class="vc">
      <div class="vc-in"><textarea id="vc-t" rows="2" placeholder="Sprich oder schreib, z. B. „${esc(EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)])}“"></textarea>
        <button class="vc-mic" id="vc-mic" type="button" aria-label="Mikrofon">🎙️</button></div>
      <div class="vc-hint small muted" id="vc-hint">${Rec ? 'Tippe aufs Mikrofon und sprich. Danach kannst du alles prüfen und ändern.' : 'Tipp: Nutze das Mikrofon auf deiner Tastatur (iPhone: unten rechts 🎙️).'}</div>
      <form class="vc-form hidden" id="vc-form" autocomplete="off">
        <div class="seg vc-types" role="tablist">${TYPES.map(([k, n]) => `<button type="button" role="tab" data-type="${k}">${n}</button>`).join('')}</div>
        <div id="vc-fields"></div>
        <datalist id="vc-dl">${subjects().map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      </form>
      <div class="vc-ans hidden" id="vc-ans"></div>
      <button class="btn primary" id="vc-go" type="button" disabled>Speichern</button>
      <div class="vc-ex">${EXAMPLES.map(x => `<button class="chip" type="button" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    </div>`);
  const el = s.el, $1 = q => el.querySelector(q);
  const ta = $1('#vc-t'), go = $1('#vc-go'), form = $1('#vc-form'), fields = $1('#vc-fields'), ans = $1('#vc-ans'), mic = $1('#vc-mic'), hint = $1('#vc-hint'), ex = $1('.vc-ex');
  let cmd = null, spoken = false, rec = null;
  let type = null, typeLocked = false;      // Typ von Hand gewählt → bleibt
  let draft = {};                            // aktuelle Werte im Formular
  const touched = new Set();                 // von Hand geänderte Felder → nicht mehr überschreiben

  function renderFields() {
    el.querySelectorAll('[data-type]').forEach(b => { const on = b.dataset.type === type; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    if (type === 'event' && draft.time && !touched.has('end')) draft.end = addHour(draft.time);
    fields.innerHTML = fieldsHtml(type, draft);
  }
  function show(on) {
    form.classList.toggle('hidden', !on); ex.classList.toggle('hidden', on);
    go.disabled = !on;
  }
  function preview() {
    cmd = parseCommand(ta.value, { today: today(), subjects: subjects() });
    ans.classList.add('hidden');
    if (!cmd) { if (!typeLocked) show(false); return; }
    if (cmd.type === 'query') { show(false); go.disabled = false; go.textContent = 'Fragen'; return; }
    const fresh = toDraft(cmd);
    for (const [k, val] of Object.entries(fresh)) if (!touched.has(k)) draft[k] = val;
    if (!typeLocked) type = cmd.type;
    go.textContent = 'Speichern';
    if (!rec) hint.textContent = 'Passt alles? Sonst Art antippen oder Felder ändern, dann „Speichern“.';
    show(true); renderFields();
  }
  function pickType(t) {
    // Felder mitnehmen: Titel ↔ Fach, Datum, Uhrzeit bleiben
    if (t === 'exam' && !draft.subject && draft.title) draft.subject = draft.title;
    if (t !== 'exam' && !draft.title && draft.subject) draft.title = draft.subject;
    if (t === 'note' && !draft.body) draft.body = ta.value.trim();
    type = t; typeLocked = true;
    if (cmd?.type === 'query') cmd = null;
    go.textContent = 'Speichern';
    show(true); renderFields();
    fields.querySelector('input, textarea')?.focus();
  }
  async function submit() {
    if (cmd?.type === 'query' && form.classList.contains('hidden')) {
      go.disabled = true;
      try { const reply = await runCommand(cmd); if (spoken) speak(reply); ans.textContent = reply; ans.classList.remove('hidden'); }
      catch (e) { ans.textContent = '⚠️ ' + e.message; ans.classList.remove('hidden'); }
      go.disabled = false; return;
    }
    if (!type) return;
    go.disabled = true; const label = go.textContent; go.textContent = 'Speichere…';
    try {
      const msg = await saveDraft(type, draft);
      if (spoken) speak(msg);
      toast(msg + ' ✓'); s.close();
    } catch (e) { ans.textContent = '⚠️ ' + e.message; ans.classList.remove('hidden'); go.disabled = false; go.textContent = label; }
  }
  function listen() {
    if (!Rec) { ta.focus(); return; }
    if (rec) { rec.stop(); return; }
    rec = new Rec(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = false;
    const before = ta.value ? ta.value.trim() + ' ' : '';
    rec.onresult = e => { ta.value = before + [...e.results].map(r => r[0].transcript).join(''); preview(); };
    rec.onerror = e => { hint.textContent = e.error === 'not-allowed' ? 'Mikrofon ist blockiert – erlaube es in den Browser-Einstellungen oder nutze das Tastatur-Mikrofon.' : 'Ich habe nichts verstanden, versuch es nochmal.'; };
    rec.onend = () => {
      rec = null; mic.classList.remove('on');
      if (cmd && cmd.type === 'query') { hint.textContent = ''; submit(); }
      else hint.textContent = cmd ? 'Passt alles? Sonst Art antippen oder Felder ändern, dann „Speichern“.' : 'Ich habe nichts verstanden, versuch es nochmal.';
    };
    spoken = true; mic.classList.add('on'); hint.textContent = 'Ich höre zu…';
    try { rec.start(); } catch { rec = null; mic.classList.remove('on'); }
  }

  ta.addEventListener('input', preview);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
  form.addEventListener('input', e => {
    const f = e.target; if (!f.name) return;
    draft[f.name] = f.value; touched.add(f.name);
    if (f.name === 'time' && type === 'event' && !touched.has('end')) { draft.end = addHour(f.value); const endEl = form.querySelector('[name=end]'); if (endEl) endEl.value = draft.end; }
  });
  form.addEventListener('change', e => {
    if (e.target.name === 'cal') draft.cal = e.target.value;
    if (e.target.name === 'examCat') { draft.examCat = e.target.value; touched.add('examCat'); if (e.target.value === 'termin' && !draft.title && draft.subject) draft.title = draft.subject; renderFields(); }
  });
  form.addEventListener('submit', e => { e.preventDefault(); submit(); });
  form.addEventListener('click', e => {
    const tb = e.target.closest('[data-type]'); if (tb) return pickType(tb.dataset.type);
    const kb = e.target.closest('[data-tk]');
    if (kb) { draft.todoKind = kb.dataset.tk; touched.add('todoKind'); form.querySelectorAll('[data-tk]').forEach(x => x.classList.toggle('on', x === kb)); }
  });
  go.onclick = submit;
  mic.onclick = listen;
  ex.onclick = e => { const b = e.target.closest('[data-ex]'); if (b) { ta.value = b.dataset.ex; preview(); ta.focus(); } };
  if (auto && Rec) listen(); else setTimeout(() => ta.focus(), 50);
}

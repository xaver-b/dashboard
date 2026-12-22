// Formular für Termine und Geburtstage (neu und ändern)
import { esc, today, isoDate, addDays, parseDate, fmtTime, ls, pad, MONTHS } from './util.js';
import { sheet, toast, confirmBox } from './ui.js';
import { ownCalendars, getEvent, saveEvent, saveBirthday, deleteEntry, makeEvent } from './calendar.js';
import { baseRule, untilOf, makeRule } from './cal-core.js';

const REPEAT = [['', 'Nie'], ['FREQ=DAILY', 'Jeden Tag'], ['FREQ=WEEKLY', 'Jede Woche'], ['FREQ=WEEKLY;INTERVAL=2', 'Alle zwei Wochen'], ['FREQ=MONTHLY', 'Jeden Monat'], ['FREQ=YEARLY', 'Jedes Jahr']];

/** id = gespeicherter Eintrag (ev_… oder bd_…) oder null für neu. onSaved bekommt den Tag. */
export function openEntry(id, { day = today(), onSaved = () => {} } = {}) {
  const old = id ? getEvent(id) : null; if (id && !old) return;
  let kind = id?.startsWith('bd_') ? 'bday' : 'event';
  const s = sheet(!id ? 'Neuer Eintrag' : kind === 'bday' ? 'Geburtstag ändern' : 'Termin ändern', `${id ? '' : '<div class="seg" style="margin-bottom:4px"><button type="button" data-kind="event" class="on">Termin</button><button type="button" data-kind="bday">Geburtstag</button></div>'}<div id="nf-box"></div>`);
  const box = s.el.querySelector('#nf-box');
  const draw = () => { s.el.querySelectorAll('[data-kind]').forEach(b => b.classList.toggle('on', b.dataset.kind === kind)); (kind === 'bday' ? bday : event)(); };
  s.el.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => { kind = b.dataset.kind; draw(); }; });
  const fail = (f, msg) => { const e = f.querySelector('.err'); e.textContent = msg; e.classList.remove('hidden'); };
  const wireDelete = (f, what) => { const d = f.querySelector('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox('Löschen?', what)) { deleteEntry(id); s.close(); toast('Gelöscht'); onSaved(null); } }; };

  function event() {
    const e = old || {}, cals = ownCalendars(), last = e.cal || ls.get('dash:cal:lastcal', ''), h = Math.min(22, new Date().getHours() + 1);
    const d1 = old ? (e.allDay ? e.start : isoDate(new Date(e.start))) : day, d2 = old && e.allDay ? isoDate(addDays(parseDate(e.end), -1)) : d1;
    const rule = baseRule(e.rrule), known = REPEAT.some(([k]) => k === rule);
    box.innerHTML = `<form>
      <label class="f"><span>Titel</span><input name="title" required ${id ? '' : 'autofocus'} maxlength="200" value="${esc(e.title || '')}"></label>
      <label class="f"><span>Kalender</span><select name="cal">${cals.map(c => `<option value="${esc(c.id)}" ${c.id === last ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="check" style="margin-top:14px"><input type="checkbox" name="allDay" ${e.allDay ? 'checked' : ''}> Ganztägig</label>
      <div class="row"><label class="f"><span>Datum</span><input type="date" name="date" value="${d1}" required></label><label class="f" data-ad><span>Bis (Datum)</span><input type="date" name="date2" value="${d2}"></label></div>
      <div class="row" data-tm><label class="f"><span>Beginn</span><input type="time" name="t1" value="${old && !e.allDay ? fmtTime(e.start) : pad(h) + ':00'}"></label><label class="f"><span>Ende</span><input type="time" name="t2" value="${old && !e.allDay ? fmtTime(e.end) : pad(h + 1) + ':00'}"></label></div>
      <div class="row"><label class="f"><span>Wiederholen</span><select name="rep">${known ? '' : `<option value="${esc(rule)}" selected>Wie bisher</option>`}${REPEAT.map(([k, n]) => `<option value="${k}" ${k === rule ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="f" data-un><span>Wiederholen bis</span><input type="date" name="until" value="${untilOf(e.rrule)}"></label></div>
      <p class="small" data-un style="margin:4px 0 0">Ohne Datum läuft die Serie weiter.${e.rrule ? ' Änderungen gelten für alle Termine der Serie.' : ''}</p>
      <label class="f"><span>Ort</span><input name="location" maxlength="200" placeholder="optional" value="${esc(e.location || '')}"></label>
      <label class="f"><span>Notizen</span><textarea name="notes" style="min-height:70px" placeholder="optional">${esc(e.notes || '')}</textarea></label>
      <p class="err hidden"></p><div class="btn-row"><button class="btn">Speichern</button></div></form>`;
    const f = box.querySelector('form'), show = (q, on) => f.querySelectorAll(q).forEach(x => { x.style.display = on ? '' : 'none'; });
    const sync = () => { show('[data-ad]', f.allDay.checked); show('[data-tm]', !f.allDay.checked); show('[data-un]', !!f.rep.value); };
    f.allDay.onchange = f.rep.onchange = sync; sync();
    f.date.onchange = () => { if (f.date2.value < f.date.value) f.date2.value = f.date.value; };
    f.onsubmit = ev => {
      ev.preventDefault();
      if (!f.title.value.trim()) return fail(f, 'Gib dem Termin einen Titel.');
      const ad = f.allDay.checked; if (!ad && !f.t1.value) return fail(f, 'Trag eine Uhrzeit ein oder wähle „Ganztägig“.');
      if (f.rep.value && f.until.value && f.until.value < f.date.value) return fail(f, 'Das Ende der Wiederholung liegt vor dem ersten Termin.');
      const data = makeEvent({ title: f.title.value, cal: f.cal.value, date: f.date.value, date2: ad ? f.date2.value : '', time: ad ? '' : f.t1.value, end: f.t2.value, location: f.location.value, notes: f.notes.value });
      // Geht ein Termin über mehrere Tage (z. B. übernommen), bleibt beim Ändern seine Länge erhalten, solange die Uhrzeiten gleich bleiben
      if (old && !ad && !e.allDay && f.t1.value === fmtTime(e.start) && f.t2.value === fmtTime(e.end)) data.end = new Date(Date.parse(data.start) + (Date.parse(e.end) - Date.parse(e.start))).toISOString();
      if (f.rep.value) { data.rrule = makeRule(f.rep.value, f.until.value, ad); if (e.ex) data.ex = e.ex; }
      saveEvent(id, data); ls.set('dash:cal:lastcal', data.cal);
      s.close(); toast('Termin gespeichert'); onSaved(f.date.value);
    };
  }
  function bday() {
    const b = id ? old : {}, now = parseDate(day), dd = b.day || now.getDate(), mm = b.month || now.getMonth() + 1;
    box.innerHTML = `<form>
      <label class="f"><span>Name</span><input name="name" required ${id ? '' : 'autofocus'} maxlength="100" value="${esc(b.name || '')}"></label>
      <div class="row"><label class="f"><span>Tag</span><select name="d">${Array.from({ length: 31 }, (_, i) => `<option ${i + 1 === dd ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <label class="f"><span>Monat</span><select name="m">${MONTHS.map((n, i) => `<option value="${i + 1}" ${i + 1 === mm ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="f"><span>Geburtsjahr</span><input name="y" inputmode="numeric" maxlength="4" placeholder="optional" value="${b.year || ''}"></label></div>
      <p class="small" style="margin:4px 0 0">Mit Geburtsjahr zeigt der Kalender auch das Alter an.</p>
      <p class="err hidden"></p><div class="btn-row"><button class="btn">Speichern</button>${id ? '<button type="button" class="btn ghost" data-del>Löschen</button>' : ''}</div></form>`;
    const f = box.querySelector('form'); wireDelete(f, `Der Geburtstag von ${b.name} wird gelöscht.`);
    f.onsubmit = ev => {
      ev.preventDefault();
      const y = f.y.value.trim(), d = +f.d.value, m = +f.m.value;
      if (!f.name.value.trim()) return fail(f, 'Trag einen Namen ein.');
      if (d > new Date(Date.UTC(2000, m, 0)).getUTCDate()) return fail(f, `Den ${d}. ${MONTHS[m - 1]} gibt es nicht.`);
      if (y && (!/^\d{4}$/.test(y) || +y < 1900 || +y > new Date().getFullYear())) return fail(f, 'Das Geburtsjahr braucht vier Ziffern, zum Beispiel 2008.');
      saveBirthday(id, { name: f.name.value.trim(), day: d, month: m, year: y ? +y : null });
      s.close(); toast('Geburtstag gespeichert'); onSaved(null);
    };
  }
  draw();
}

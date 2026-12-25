import test from 'node:test';
import assert from 'node:assert/strict';
import { seriesDays, expandEvents, birthdayEvents, f1Events, parseF1, parseIcs, toIcs, makeRule, untilOf, baseRule, examEvent, eventsFromDocs, zonedToUtc, slimSub, layoutBars } from './cal-core.js';
import * as core from './cal-core.js';

const ics = (...l) => ['BEGIN:VCALENDAR', ...l, 'END:VCALENDAR'].join('\r\n');
test('Serien: Wochentage, Monatsende, n-ter Wochentag, Anzahl, Ende', () => {
  assert.deepEqual(seriesDays('2027-01-04', 'FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4', '2028-01-01'), ['2027-01-04', '2027-01-06', '2027-01-11', '2027-01-13']);
  assert.deepEqual(seriesDays('2027-01-04', 'FREQ=WEEKLY;INTERVAL=2', '2027-02-02'), ['2027-01-04', '2027-01-18', '2027-02-01']);
  assert.deepEqual(seriesDays('2027-01-31', 'FREQ=MONTHLY', '2027-05-31'), ['2027-01-31', '2027-03-31', '2027-05-31']);
  assert.deepEqual(seriesDays('2027-01-05', 'FREQ=MONTHLY;BYDAY=1TU', '2027-03-31'), ['2027-01-05', '2027-02-02', '2027-03-02']);
  assert.deepEqual(seriesDays('2027-01-29', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', '2027-03-31'), ['2027-01-29', '2027-02-26', '2027-03-31']);
  assert.deepEqual(seriesDays('2024-02-29', 'FREQ=YEARLY', '2032-12-31'), ['2024-02-29', '2028-02-29', '2032-02-29']);
  assert.deepEqual(seriesDays('2027-01-01', 'FREQ=DAILY;UNTIL=20270103', '2028-01-01'), ['2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(untilOf(makeRule('FREQ=WEEKLY', '2027-06-30', false)), '2027-06-30'); assert.equal(baseRule('FREQ=WEEKLY;WKST=MO;UNTIL=20270101'), 'FREQ=WEEKLY');
});
test('Uhrzeit bleibt über die Zeitumstellung gleich, ausgelassene Tage fehlen', () => {
  const e = { id: 'ev_1', title: 'Training', start: '2027-03-22T17:00:00.000Z', end: '2027-03-22T18:30:00.000Z', rrule: 'FREQ=WEEKLY', ex: ['2027-04-05'] };
  assert.deepEqual(expandEvents([e], '2027-03-20', '2027-04-12').map(x => x.start), ['2027-03-22T17:00:00.000Z', '2027-03-29T16:00:00.000Z', '2027-04-12T16:00:00.000Z']);
});
test('Mehrtägige Termine, die in den Zeitraum hineinragen', () => {
  const trip = { id: 'ev_a', title: 'Urlaub', allDay: true, start: '2027-07-01', end: '2027-07-10' }, night = { id: 'ev_b', title: 'Party', start: '2027-07-04T20:00:00Z', end: '2027-07-05T01:00:00Z' };
  assert.deepEqual(expandEvents([trip, night], '2027-07-05', '2027-07-05').map(x => x.title), ['Urlaub', 'Party']);
  assert.equal(expandEvents([trip], '2027-07-10', '2027-07-12').length, 0); assert.equal(expandEvents([night], '2027-07-06', '2027-07-06').length, 0);
});
test('Geburtstage: Alter, unbekanntes Jahr, 29. Februar, Jahreswechsel', () => {
  const b = [{ id: 'bd_1', name: 'Oma', day: 1, month: 1, year: 1950 }, { id: 'bd_2', name: 'Ben', day: 29, month: 2, year: null }];
  assert.deepEqual(birthdayEvents(b, '2026-12-28', '2027-03-01').map(x => [x.title, x.start]), [['🎂 Oma (wird 77)', '2027-01-01'], ['🎂 Ben', '2027-02-28']]);
});
test('Formel 1: Auswahl, deutsche Namen, Absagen', () => {
  const r = parseF1({ races: [{ name: 'Austrian', location: 'Spielberg', sessions: { fp1: '2027-07-09T11:30:00Z', qualifying: '2027-07-10T14:00:00Z', gp: '2027-07-11T13:00:00Z' } }, { name: 'X', canceled: true, sessions: { gp: '2027-07-11T13:00:00Z' } }] });
  assert.equal(r.length, 1); const ev = s => f1Events({ 2027: r }, s, '2027-07-01', '2027-07-31').map(x => x.title);
  assert.deepEqual(ev('race'), ['🏎️ Rennen Österreich']); assert.equal(ev('main').length, 2); assert.equal(ev('all').length, 3); assert.equal(ev('off').length, 0);
  assert.equal(parseF1({ races: [] }), null); assert.equal(parseF1(null), null);
});
test('Aus Apple lesen: Serie mit verschobenem und gelöschtem Termin, Erinnerung stört nicht', () => {
  const got = parseIcs(ics('BEGIN:VEVENT', 'UID:A/1', 'DTSTART;TZID=Europe/Berlin:20270104T180000', 'DTEND;TZID=Europe/Berlin:20270104T190000', 'RRULE:FREQ=WEEKLY;COUNT=4', 'EXDATE;TZID=Europe/Berlin:20270111T180000', 'SUMMARY:Gitarre\\, Mus', ' ik', 'BEGIN:VALARM', 'SUMMARY:nein', 'END:VALARM', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:A/1', 'RECURRENCE-ID;TZID=Europe/Berlin:20270118T180000', 'DTSTART;TZID=Europe/Berlin:20270119T200000', 'DTEND;TZID=Europe/Berlin:20270119T210000', 'SUMMARY:Gitarre', 'END:VEVENT'), 'privat');
  assert.deepEqual(got.map(x => x.id), ['ev_A-1', 'ev_A-1_2027-01-18']); assert.equal(got[0].data.title, 'Gitarre, Musik');
  assert.deepEqual(expandEvents(got.map(x => ({ id: x.id, ...x.data })), '2027-01-01', '2027-02-28').map(x => x.day), ['2027-01-04', '2027-01-25', '2027-01-19']);
});
test('Export und wieder einlesen ergibt dieselben Termine', () => {
  const events = [{ id: 'ev_1', title: 'Zahnarzt; Dr. Ü, 2. Stock '.repeat(4).trim(), cal: 'privat', allDay: false, start: '2027-03-01T14:00:00.000Z', end: '2027-03-01T15:00:00.000Z', location: 'Ort', notes: 'Zeile 1\nC:\\neu' },
    { id: 'ev_2', title: 'Kurs', cal: 'privat', allDay: false, start: '2027-03-22T17:00:00.000Z', end: '2027-03-22T18:00:00.000Z', location: '', notes: '', rrule: makeRule('FREQ=WEEKLY', '2027-05-01', false), ex: ['2027-04-05'] },
    { id: 'ev_3', title: 'Reise', cal: 'privat', allDay: true, start: '2027-08-01', end: '2027-08-05', location: '', notes: '' }];
  const text = toIcs({ events, birthdays: [{ id: 'bd_1', name: 'Mia', day: 29, month: 2, year: 2008 }], cals: [{ id: 'privat', name: 'Privat' }] });
  assert.ok(text.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75));
  const back = parseIcs(text, 'privat'); assert.deepEqual(back.slice(0, 3).map(x => x.data), events.map(({ id, ...d }) => d));
  assert.deepEqual(expandEvents([{ id: 'b', ...back[3].data }], '2027-01-01', '2028-12-31').map(x => x.start), ['2027-02-28', '2028-02-29']);
});
test('Klausur als Eintrag, Zeitzone, Auswahl aus den Einstellungen', () => {
  assert.equal(examEvent({ id: '1', date: '2027-07-01', time: '08:00' }, 'Klausur').start, '2027-07-01T06:00:00.000Z'); assert.equal(examEvent({ id: '1', date: '2027-12-31' }, 'x').end, '2028-01-01');
  assert.equal(zonedToUtc(2027, 1, 1, 0, 0), Date.UTC(2026, 11, 31, 23));
  const docs = [{ id: 'bd_1', name: 'A', day: 2, month: 1, year: null }, { id: 'ev_1', title: 'T', allDay: true, start: '2027-01-01', end: '2027-01-02' }, { id: 'kl_i_1' }, { id: 'cal_prefs', value: { bday: false } }];
  assert.deepEqual(eventsFromDocs(docs, '2027-01-01', '2027-01-05').map(x => x.title), ['T']);
});
test('Kalender per Link: Altes fliegt raus, Termine erscheinen unter ihrem Kalender', () => {
  const ev = (title, start, end, rrule) => ({ id: 'x', data: { title, cal: '', allDay: true, start, end, location: '', notes: 'n'.repeat(900), ...(rrule ? { rrule } : {}) } });
  const events = slimSub([ev('Neu', '2027-02-01', '2027-02-02'), ev('Alt', '2025-01-01', '2025-01-02'), ev('Serie', '2020-01-06', '2020-01-07', 'FREQ=WEEKLY'), ev('Vorbei', '2020-01-06', '2020-01-07', 'FREQ=WEEKLY;UNTIL=20210101')], '2027-01-01');
  assert.deepEqual(events.map(e => e.title), ['Serie', 'Neu']); assert.equal(events[0].notes.length, 300); assert.ok(!('cal' in events[0]));
  const got = eventsFromDocs([{ id: 'sub_9', name: 'Verein' }, { id: 'subd_9', events }, { id: 'subd_weg', events }], '2027-02-01', '2027-02-01');
  assert.deepEqual(got.map(e => [e.title, e.calendar, e.sub]), [['Serie', 'sub_9', true], ['Neu', 'sub_9', true]]);
});

test('Balken: mehrtägige Termine bekommen eigene Zeilen, Mitternacht zählt nicht', () => {
  const days = ['2027-03-15', '2027-03-16', '2027-03-17', '2027-03-18', '2027-03-19', '2027-03-20', '2027-03-21'];
  const ad = (title, start, end) => ({ title, allDay: true, start, end }), tm = (title, start, end) => ({ title, allDay: false, start, end });
  const r = layoutBars([ad('Trip', '2027-03-16', '2027-03-19'), ad('Ein Tag', '2027-03-16', '2027-03-17'), tm('Party', '2027-03-19T21:00:00Z', '2027-03-20T02:00:00Z'), tm('Lager', '2027-03-18T09:00:00Z', '2027-03-23T09:00:00Z'), ad('Davor', '2027-03-10', '2027-03-17'), ad('Weg', '2027-03-22', '2027-03-25')], days);
  assert.deepEqual(r.map(b => [b.e.title, b.a, b.b, b.lane, b.from, b.to]), [['Davor', 0, 1, 0, false, true], ['Trip', 1, 3, 1, true, true], ['Lager', 3, 6, 0, true, false]]);
});

test('Tagesansicht: Uhrzeit bleibt Uhrzeit, auch an Tagen mit Zeitumstellung', () => {
  for (const day of ['2027-03-28', '2027-10-31', '2027-04-04']) {
    const [y, m, d] = day.split('-').map(Number), at = (h, min = 0, plus = 0) => new Date(y, m - 1, d + plus, h, min);
    assert.equal(core.dayHour(at(8), day), 8); assert.equal(core.dayHour(at(17, 30), day), 17.5); assert.equal(core.dayHour(at(23, 30, -1), day), 0); assert.equal(core.dayHour(at(0, 30, 1), day), 24);
  }
});
test('Serie aus einem Link in anderer Zeitzone: Wochentag wandert über Mitternacht mit', () => {
  const ics = (start, rule) => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:u\r\nSUMMARY:x\r\nDTSTART${start}\r\nRRULE:${rule}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  const days = (start, rule) => { const [e] = core.parseIcs(ics(start, rule), 'privat'); return core.expandEvents([{ id: e.id, ...e.data }], '2027-01-01', '2027-01-20').map(x => x.day); };
  assert.deepEqual(days(':20270104T233000Z', 'FREQ=WEEKLY;BYDAY=MO'), ['2027-01-05', '2027-01-12', '2027-01-19']);
  assert.deepEqual(days(';TZID=America/New_York:20270104T200000', 'FREQ=WEEKLY;BYDAY=MO,SU'), ['2027-01-05', '2027-01-11', '2027-01-12', '2027-01-18', '2027-01-19']);
  assert.deepEqual(days(':20270104T100000Z', 'FREQ=WEEKLY;BYDAY=MO'), ['2027-01-04', '2027-01-11', '2027-01-18']);
});
test('Klausur mit kaputter Uhrzeit wird ganztägig statt alles anzuhalten', () => {
  assert.equal(core.examEvent({ id: 'a', date: '2027-01-05', time: 'kaputt' }, 'x').allDay, true); assert.equal(core.examEvent({ id: 'a', date: '2027-01-05', time: '08:00' }, 'x').allDay, false);
});

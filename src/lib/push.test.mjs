// Ausführen: node --test src/lib/push.test.mjs   (alle Daten sind erfunden)
import test from 'node:test';
import assert from 'node:assert/strict';
import { encrypt, b64u, unb64u, newVapid, vapidHeader, allowedEndpoint, sendPush } from '../../supabase/functions/_shared/webpush.js';
import { dueNow, morningMsgs, eveningMsg, isSchoolDay, planLines } from '../../supabase/functions/_shared/push-plan.js';

const TUE = '2026-03-03', at = (h, m = 0) => ({ day: TUE, min: h * 60 + m });
const PROFILE = { age: 30, height: 170, goals: ['fit'], level: 1, perWeek: 6, days: [0, 1, 2, 3, 4, 5, 6], time: '17:00', dur: 45, eq: [], eqd: {} };
const FIT = [{ id: 'fit_v_2026-03-02', profile: PROFILE, sports: [{ id: 'v', name: 'Volleyball', days: [1], time: '19:30', dur: 90, load: 2, counts: true }] }];
const LESSONS = [{ day: 1, period: 1, len: 2, subject: 'Mathe' }, { day: 1, period: 3, len: 1, subject: 'Englisch' }, { day: 2, period: 2, len: 1, subject: 'Physik' }];
const TIMES = [['08:00', '08:45'], ['08:45', '09:30'], ['09:30', '10:15']];
const it = (o) => ({ date: TUE, hour: 1, hourEnd: null, uf: '1m1', abs: 'Muster, A (MUS)', vertr: '', vuf: '', room: '', text: '', reason: '', ...o });
const data = (o = {}) => ({ nowMs: Date.parse('2026-03-03T06:00:00Z'), fetched: '2026-03-03T05:59:50Z', lessons: LESSONS, times: TIMES, free: [], codes: ['1M1', '1e1'], items: [], fit: [], todos: [], exams: [], events: [], weather: null, ...o });
const types = o => dueNow(o).map(x => x.type === 'msg' ? x.msg.title : x.type);

test('Verschlüsselung: Beispiel aus RFC 8291 kommt genau heraus', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', raw = unb64u(pub);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64u(raw.slice(1, 33)), y: b64u(raw.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg = { name: 'ECDH', namedCurve: 'P-256' };
  const keys = { privateKey: await crypto.subtle.importKey('jwk', jwk, alg, false, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', raw, alg, true, []) };
  const out = await encrypt('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', { keys, salt: unb64u('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(b64u(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('Absender-Ausweis: gültig unterschrieben, richtiger Empfänger', async () => {
  const v = JSON.parse(JSON.stringify(await newVapid())), h = await vapidHeader('https://web.push.apple.com/abc', v, 'https://example.org/');
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h), [a, b, c] = jwt.split('.');
  const key = await crypto.subtle.importKey('raw', unb64u(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(c), new TextEncoder().encode(a + '.' + b)));
  const p = JSON.parse(new TextDecoder().decode(unb64u(b))); assert.equal(p.aud, 'https://web.push.apple.com'); assert.ok(p.exp - Date.now() / 1000 < 86400);
});
test('Sendet nur an echte Push-Dienste und erkennt abgemeldete Geräte', async () => {
  assert.ok(allowedEndpoint('https://web.push.apple.com/x')); assert.ok(!allowedEndpoint('https://apple.com.evil.de/x')); assert.ok(!allowedEndpoint('http://web.push.apple.com/x')); assert.ok(!allowedEndpoint('https://xpush.apple.com/x'));
  const v = await newVapid(), sub = { endpoint: 'https://web.push.apple.com/x', p256dh: v.publicKey, auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, st = s => sendPush(sub, { title: 'x' }, v, { f: async () => new Response('', { status: s }) });
  assert.equal(await st(201), 'ok'); assert.equal(await st(410), 'weg'); assert.equal(await st(500), 'fehler');
});
test('7 und 18 Uhr: pünktlich, bis 30 Minuten später nachgeholt, abschaltbar', () => {
  assert.deepEqual(types({ now: at(6, 59) }), []); assert.deepEqual(types({ now: at(7) }), ['morning']); assert.deepEqual(types({ now: at(7, 29) }), ['morning']); assert.deepEqual(types({ now: at(7, 30) }), []);
  assert.deepEqual(types({ now: at(18) }), ['evening', 'news100']); assert.deepEqual(types({ now: at(18), prefs: { evening: false } }), ['news100']);
});
test('To-do: nur zur eigenen Uhrzeit, nicht ohne Uhrzeit oder erledigt', () => {
  const t = { id: 'a', title: 'Referat', due: TUE, time: '16:20' };
  assert.deepEqual(types({ now: at(16, 19), todos: [t] }), []); assert.deepEqual(types({ now: at(16, 20), todos: [t] }), ['Referat']);
  assert.deepEqual(types({ now: at(16, 20), todos: [{ ...t, time: null }, { ...t, done: true }, { ...t, due: '2026-03-04' }] }), []);
});
test('Sport: 15 Minuten vorher, nicht bei Ausfall oder Krankheit', () => {
  assert.deepEqual(types({ now: at(19, 14), fit: FIT }), []); assert.deepEqual(types({ now: at(19, 15), fit: FIT }), ['Volleyball um 19:30 Uhr']); assert.deepEqual(types({ now: at(19, 30), fit: FIT }), []);
  assert.deepEqual(types({ now: at(19, 0), fit: FIT, prefs: { lead: 30 } }), ['Volleyball um 19:30 Uhr']);
  assert.deepEqual(types({ now: at(19, 15), fit: [...FIT, { id: 'fit_c_off', sportId: 'v', date: TUE, hist: [{ at: TUE, off: true }] }] }).filter(x => /Volley/.test(x)), []);
  assert.deepEqual(types({ now: at(19, 15), fit: [...FIT, { id: 'fit_c_s', sick: true, hist: [{ at: TUE, from: TUE, to: null }] }] }), []);
});
test('Training aus dem Plan: vor Beginn, aber nicht mehr nach dem Start', () => {
  const fit = [{ id: 'fit_v_2026-03-02', profile: PROFILE, sports: [] }];
  assert.match(types({ now: at(16, 50), fit })[0], /^Training: .+ um 17:00 Uhr$/);
  assert.deepEqual(types({ now: at(16, 50), fit: [...fit, { id: 'fit_log_' + TUE, status: 'offen', kind: 'GK', title: 'x', time: '17:00', dur: 45 }] }), []);
});
test('Vertretungsplan: nur eigene Kurse, Entfall zuerst, Hinweise weg', () => {
  const items = [it({ hour: 3, uf: '1e1', vertr: 'Beispiel, B (BEI)', room: '12' }), it({ hour: 1, hourEnd: 2, text: 'Entfall' }), it({ uf: '1b2', text: 'Entfall' }), it({ hour: 2, text: 'Sondereinsatz Klausur' })];
  assert.deepEqual(planLines(TUE, data({ items })), ['1.–2. Std. Mathe (1m1) entfällt', '3. Std. Englisch (1e1): Vertretung Beispiel, B, Raum 12']);
});
test('18 Uhr: für morgen, nicht vor freien Tagen, ehrlich bei altem Stand', () => {
  assert.match(eveningMsg('2026-03-02', data({ items: [it({ text: 'Entfall' })] })).body, /entfällt/);
  assert.equal(eveningMsg('2026-03-02', data()).body, 'Für deine Kurse ist nichts eingetragen.');
  assert.equal(eveningMsg('2026-03-02', data({ free: [{ from: TUE, to: TUE }] })), null); assert.equal(eveningMsg('2026-03-06', data()), null);
  assert.match(eveningMsg('2026-03-02', data({ fetched: '2026-03-02T05:00:00Z' })).body, /Achtung, Stand: Montag/); assert.match(eveningMsg('2026-03-02', data({ fetched: null })).body, /konnte nicht geladen/);
  assert.ok(isSchoolDay(TUE, data())); assert.ok(!isSchoolDay('2026-03-05', data()), 'Tag ohne Stunden');
});
test('7 Uhr: Überblick mit allem, eigener Vertretungsplan nur bei Änderungen', () => {
  const full = data({ items: [it({ text: 'Entfall' })], fit: FIT, weather: { code: 61, min: 1.6, max: 6.4, rain: 60 }, exams: [{ date: TUE, kind: 'Klausur', subject: 'Mathe', time: '10:00', calHref: 'h1' }],
    events: [{ title: 'Klausur Mathe', href: 'h1', allDay: false, start: '2026-03-03T09:00:00Z' }, { title: 'Zahnarzt', href: 'h2', allDay: false, start: '2026-03-03T13:00:00Z' }, { title: '🎂 Oma', href: '', allDay: true, start: TUE, end: '2026-03-04' }],
    todos: [{ title: 'Buch', due: TUE, time: '16:00' }, { title: 'Alt', due: '2026-03-01' }] });
  const [plan, day] = morningMsgs(TUE, full);
  assert.match(plan.body, /entfällt/); assert.equal(day.title, 'Dein Tag: Dienstag, 3. März');
  assert.deepEqual(day.body.split('\n'), ['🌦️ Leichter Regen, 2 bis 6 Grad, Regen 60 %', 'Schule 08:00 bis 10:15 · 1 Änderung im Plan', 'Klausur Mathe um 10:00', '🎂 Oma, 14:00 Zahnarzt', '19:30 Volleyball', 'Fällig: Buch (16:00)', '1 To-do überfällig']);
  const quiet = morningMsgs(TUE, data()); assert.equal(quiet.length, 1); assert.equal(quiet[0].body, 'Schule 08:00 bis 10:15 · keine Vertretungen');
  assert.equal(morningMsgs('2026-03-07', data())[0].body, 'Heute steht nichts an.');
});

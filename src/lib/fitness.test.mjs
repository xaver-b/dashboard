// Ausführen: node --test src/lib/fitness.test.mjs   (alle Personendaten sind erfunden)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EX } from './fitness-exercises.js';
import { dayPlan, daySlot, dayStatus, nextTraining, progress, context, versionFor, loadsFor, injuriesOf, weightTrend, weekInfo, sportsOn, shiftDay, weekday, estimateMin } from './fitness.js';

const MON = '2026-03-02'; // ein Montag
const D = n => shiftDay(MON, n);
const BASE = { age: 30, height: 170, sex: '', goals: ['fit'], level: 1, perWeek: 3, days: [0, 1, 2, 3, 4, 5, 6], time: '17:00', dur: 45, inj: [], injText: '', eq: [], eqd: {} };
const VOLLEY = { id: 'v', name: 'Volleyball', days: [5], time: '14:00', dur: 120, load: 2, counts: true };
const HOME = { ...BASE, goals: ['muskeln', 'ausdauer', 'fit'], eq: ['kb', 'klimm', 'band', 'matte'], eqd: { kb: [15], kbPair: true, band: [1, 2, 3] } };
const mk = (profile = {}, sports = [], extra = {}) => ({ versions: [{ from: MON, profile: { ...BASE, ...profile }, sports }], changes: [], logs: {}, weights: [{ date: MON, kg: 65 }], today: MON, ...extra });
const fresh = s => ({ ...s, _weeks: undefined });
const trainDays = (s, from = 0) => Array.from({ length: 7 }, (_, i) => from + i).filter(i => daySlot(s, D(i)).training);
const byId = id => EX.find(e => e.id === id);
/** Training eines Tages abschließen */
function finish(s, day, feedback = 'passt', ratio = 1) {
  const st = fresh({ ...s, today: day }), t = dayPlan(st, day).training;
  const items = t.items.map(i => ({ ...i, done: i.done.map((_, k) => k < Math.round(i.sets * ratio)) }));
  return fresh({ ...st, logs: { ...s.logs, [day]: { ...t, items, status: 'fertig', feedback } } });
}
const eqOk = (it, p) => { const e = byId(it.id), have = new Set([...p.eq, ...(p.eqd.khPair !== false && p.eq.includes('kh') ? ['kh2'] : []), ...(p.eqd.kbPair ? ['kb2'] : []), ...(p.eqd.rack ? ['rack'] : [])]);
  return [...(e.eq || []), ...((e.steps && e.steps[it.step].eq) || [])].every(k => have.has(k)); };

test('Gesamtzahl pro Woche: 3 ohne Sport, 2 + Volleyball', () => {
  assert.equal(trainDays(mk()).length, 3);
  const s = mk({}, [VOLLEY]), t = trainDays(s);
  assert.equal(t.length, 2);
  assert.ok(!t.includes(5), 'kein Training am Volleyball-Tag');
  assert.ok(!t.includes(4) && !t.includes(6), 'Tage direkt davor/danach frei');
  assert.equal(trainDays(s, 7).length, 2, 'auch in der nächsten Woche');
});

test('Zählt nicht als Training: 3 Trainings, aber nicht am selben Tag', () => {
  const t = trainDays(mk({}, [{ ...VOLLEY, counts: false }]));
  assert.equal(t.length, 3); assert.ok(!t.includes(5));
});

test('Volleyball fällt aus: 3 Trainings, nur in dieser Woche, und wieder zurück', () => {
  const off = { id: 'x', sportId: 'v', date: D(5), hist: [{ at: MON, off: true }] };
  const s = mk({}, [VOLLEY], { changes: [off] });
  assert.equal(trainDays(s).length, 3);
  assert.ok(sportsOn(s, D(5))[0].off);
  assert.equal(trainDays(s, 7).length, 2);
  assert.equal(trainDays(mk({}, [VOLLEY], { changes: [{ ...off, hist: [{ at: MON, off: false }] }] })).length, 2);
});

test('Ausfall mitten in der Woche: Erledigtes zählt, Rest wird ab heute verteilt, Vergangenheit bleibt', () => {
  let s = finish(mk({}, [VOLLEY]), D(0));
  const before = [0, 1].map(i => dayStatus({ ...fresh(s), today: D(2) }, D(i)));
  s = fresh({ ...s, today: D(2), changes: [{ id: 'x', sportId: 'v', date: D(5), hist: [{ at: D(2), off: true }] }] });
  assert.deepEqual([0, 1].map(i => dayStatus(s, D(i))), before);
  const t = trainDays(s);
  assert.equal(t.length, 3); assert.ok(t.every(i => i === 0 || i >= 2));
  assert.equal(weekInfo(s, D(2)).hints.length, 0);
});

test('Ausfall am Samstag erst sonntags eingetragen: höchstens ein Training, mit Hinweis', () => {
  let s = finish(mk({}, [VOLLEY]), D(0));
  s = fresh({ ...s, today: D(6), changes: [{ id: 'x', sportId: 'v', date: D(5), hist: [{ at: D(6), off: true }] }] });
  assert.ok(daySlot(s, D(6)).training);
  assert.equal(dayStatus(s, D(5)), 'frei');
  assert.equal(weekInfo(s, D(6)).hints.length, 1);
});

test('Einmaliger Termin ersetzt ein Training; gelöscht kommt es zurück', () => {
  const once = { id: 'e', hist: [{ at: MON, data: { name: 'Fußball', date: D(1), time: '18:00', dur: 90, load: 2, counts: true } }] };
  const s = mk({}, [VOLLEY], { changes: [once] }), t = trainDays(s);
  assert.equal(t.length, 1); assert.ok(!t.includes(1));
  assert.equal(sportsOn(s, D(1))[0].name, 'Fußball'); assert.equal(sportsOn(s, D(8)).length, 0);
  assert.equal(trainDays(mk({}, [VOLLEY], { changes: [{ ...once, hist: [{ at: MON, gone: true }] }] })).length, 2);
});

test('Verpasste Trainings werden nicht gestapelt', () => {
  const s = mk({}, [VOLLEY], { today: D(4) }), t = [4, 5, 6].filter(i => daySlot(s, D(i)).training);
  assert.ok(t.length <= 1); assert.equal(weekInfo(s, D(4)).hints.length, 1);
  const w = mk({}, [], { today: D(5) });
  assert.equal([5, 6].filter(i => daySlot(w, D(i)).training).length, 1);
});

test('Läuft alles nach Plan, verschiebt sich der Rest der Woche nicht', () => {
  for (const perWeek of [2, 3, 4, 5, 6]) for (const sports of [[], [VOLLEY]]) {
    let s = mk({ perWeek }, sports); const plan = trainDays(s), kinds = plan.map(i => daySlot(s, D(i)).training.title);
    for (let i = 0; i < 7; i++) {
      s = fresh({ ...s, today: D(i) });
      assert.deepEqual(trainDays(s), plan, `${perWeek}x, Tag ${i}`);
      assert.deepEqual(plan.map(j => daySlot(s, D(j)).training.title), kinds);
      if (plan.includes(i)) s = finish(s, D(i));
    }
  }
});

test('Pausentage: nie mehr als erlaubt, Anfänger höchstens 5 Belastungstage', () => {
  for (const level of [0, 2]) for (const perWeek of [4, 5, 6]) {
    const n = trainDays(mk({ level, perWeek }, [VOLLEY])).length + 1;
    assert.ok(n <= Math.min(perWeek, level ? 6 : 5));
  }
  assert.equal(trainDays(mk({ perWeek: 3, days: [0, 1] })).length, 2);
  assert.equal(trainDays(mk({ perWeek: 3, days: [] })).length, 0);
});

test('Nur vorhandenes Equipment und vorhandene Gewichte, Zeit passt ungefähr', () => {
  const sets = [{ eq: [], eqd: {} }, { eq: ['kh', 'bank'], eqd: { kh: [4, 8], khPair: false } }, { eq: ['lh', 'sch', 'bank'], eqd: { lhBar: 10, plates: { 5: 2, 2.5: 4 } } }, { eq: ['kabel', 'seil', 'rad'], eqd: {} }, HOME];
  for (const e of sets) for (const level of [0, 1, 2]) for (const dur of [20, 30, 45, 60]) for (const perWeek of [3, 4, 6]) {
    const p = { ...e, level, dur, perWeek }, s = mk(p), full = { ...BASE, ...p };
    for (const i of trainDays(s)) {
      const t = dayPlan(s, D(i)).training;
      assert.ok(t.items.length >= 3, `${e.eq} ${dur}`);
      assert.ok(estimateMin(t.items) <= dur * 1.2 + 1, `${t.title} ${dur}: ${estimateMin(t.items)}`);
      assert.equal(new Set(t.items.map(x => x.key)).size, t.items.length);
      for (const it of t.items) {
        assert.ok(eqOk(it, full), it.name);
        assert.ok(it.name && it.reps > 0 && it.sets > 0 && it.done.length === it.sets);
        if (it.load) { assert.ok(loadsFor(it.load, full).includes(it.kg)); if (it.unit === 'wdh') assert.ok(it.reps >= 8, 'keine Maximalkraft'); }
      }
    }
  }
});

test('Langhantel: nur Paare gleicher Scheiben', () => {
  assert.deepEqual(loadsFor('lh', { eq: ['lh', 'sch'], eqd: { lhBar: 10, plates: { 5: 2, 2.5: 3 } } }), [10, 15, 20, 25]);
});

test('Verletzungen schließen Übungen aus (Klick und Freitext)', () => {
  assert.deepEqual([...injuriesOf({ inj: ['knie'], injText: 'Schulter links, Asthma' }).areas].sort(), ['knie', 'schulter']);
  assert.deepEqual(injuriesOf({ injText: 'Asthma' }).unknown, ['Asthma']);
  assert.equal(injuriesOf({ injText: 'keine' }).unknown.length, 0);
  for (const area of ['knie', 'schulter', 'ruecken', 'handgelenk', 'ellenbogen', 'huefte', 'knoechel', 'nacken']) for (const e of [HOME, { eq: [], eqd: {} }]) {
    const s = mk({ ...e, inj: [area], perWeek: 5, level: 2 });
    for (const i of trainDays(s)) for (const it of dayPlan(s, D(i)).training.items) assert.ok(!byId(it.id).st.includes(area), `${area}: ${it.name}`);
  }
});

const ctx = p => { const s = mk(p); return context(s, versionFor(s.versions, MON), MON); };
const entry = o => ({ step: 0, kg: 8, reps: 10, sets: 3, done: [true, true, true], ...o });

test('Progression und Reduktion', () => {
  const c = ctx({ eq: ['kh'], eqd: { kh: [4, 8, 10] } }), ex = byId('kh_goblet'), F = (o, feedback = 'passt', more = {}) => progress(ex, entry(o), { feedback, ...more }, c);
  assert.equal(F({}).reps, 11); assert.equal(F({}, 'leicht').reps, 12); assert.equal(F({}, 'schwer').reps, 10);
  assert.deepEqual([F({ reps: 15 }).kg, F({ reps: 15 }).reps], [10, 10]);
  assert.equal(F({ kg: 4, reps: 15 }).kg, 4, 'großer Sprung: erst mehr Wiederholungen');
  assert.equal(F({ reps: 14, done: [true, false, false] }, 'schwer').reps, 12);
  assert.equal(F({ done: [true, false, false] }, 'schwer').kg, 4);
  assert.equal(F({}, 'leicht', { pain: true }).dir, 'hold');
  assert.equal(F({}, 'passt', { gap: 30 }).dir, 'down');
  assert.equal(F({ kg: 12 }).kg, 10, 'Gewicht gibt es nicht mehr');
  assert.ok(F({}).why);
});

test('Feste Last 2 × 15 kg: Wiederholungen, Sätze, Tempo, schwerere Varianten, Halten, Pausen', () => {
  const c = ctx(HOME), ex = byId('kb_squat'), seen = new Set(); let e = entry({ kg: 15 });
  for (let i = 0; i < 200; i++) {
    const n = progress(ex, e, { feedback: 'passt' }, c);
    assert.equal(n.kg, 15); assert.ok(n.why); seen.add(`${n.step}/${n.tier}`);
    e = entry(n);
    if (n.why.startsWith('Stark')) break;
  }
  assert.deepEqual([...seen], ['0/0', '0/1', '0/2', '1/0', '1/1', '1/2', '2/0', '2/1', '2/2', '2/3', '2/4']);
  const back = progress(ex, entry({ kg: 15, reps: 10, tier: 2, done: [true, false, false] }), { feedback: 'schwer' }, c);
  assert.equal(back.tier, 1);
});

test('Typisches Setup über 12 Wochen: Kettlebells, Klimmzug und Band kommen dran, es geht voran', () => {
  for (const level of [0, 1, 2]) {
    let s = mk({ ...HOME, level }, [VOLLEY]); const used = new Set(), whys = new Set(); let first, lastT;
    for (let d = 0; d < 84; d++) {
      s = fresh({ ...s, today: D(d) });
      if (weekday(D(d)) === 5) assert.equal(daySlot(s, D(d)).training, null);
      if (!daySlot(s, D(d)).training) continue;
      s = finish(s, D(d)); lastT = s.logs[D(d)]; first ||= lastT;
      assert.ok(estimateMin(lastT.items) <= 55, `${estimateMin(lastT.items)} Min.`);
      for (const it of lastT.items) { used.add(it.load || it.id); whys.add(it.dir); if (it.load === 'kb') assert.equal(it.kg, 15); }
    }
    assert.equal(Object.keys(s.logs).length, 24, '2 Trainings pro Woche + Volleyball');
    for (const k of ['kb', 'pull', 'band']) assert.ok(used.has(k), `${k} fehlt (Stufe ${level})`);
    assert.ok(whys.has('up'));
    assert.ok(first.items.some(i => i.p === 'cardio'), 'Ausdauer-Abschluss');
  }
});

test('Einstellungen ändern nichts rückwirkend', () => {
  let s = finish(mk(), D(0)); const today = D(4);
  s = fresh({ ...s, today }); const old = [0, 1, 2, 3].map(i => JSON.stringify(dayPlan(s, D(i))));
  const n = fresh({ ...s, versions: [...s.versions, { from: today, profile: { ...BASE, perWeek: 6, goals: ['muskeln'], eq: ['kh'], eqd: { kh: [5] } }, sports: [{ ...VOLLEY, days: [0, 2] }] }] });
  assert.deepEqual([0, 1, 2, 3].map(i => JSON.stringify(dayPlan(n, D(i)))), old);
});

test('Gewichtstrend passt Ausdauer an; niedriges Gewicht schaltet Abnehmen ab', () => {
  const w = (a, step) => [0, 7, 14, 21].map((n, i) => ({ date: shiftDay(MON, n - 21), kg: a + step * i }));
  assert.equal(weightTrend([{ date: MON, kg: 60 }], MON), null);
  const cx = (goals, weights, o = {}) => { const s = mk({ goals, ...o }, [], { weights }); return context(s, versionFor(s.versions, MON), MON); };
  assert.equal(cx(['abnehmen'], w(80, 0.1)).cardio, 5);
  assert.equal(cx(['abnehmen'], w(80, -0.4)).cardio, 0);
  assert.equal(cx(['abnehmen'], w(80, -1.5)).cardio, -5);
  assert.equal(cx(['zunehmen'], w(65, 0)).vol, 1);
  assert.deepEqual(cx(['abnehmen'], [{ date: MON, kg: 45 }], { age: 16 }).goals, ['fit']);
});

test('Nächstes Training und zwei schwere Trainings', () => {
  let s = mk(); assert.equal(nextTraining(s).day, D(trainDays(s)[0]));
  for (let d = 0; d < 4; d++) { s = fresh({ ...s, today: D(d) }); if (daySlot(s, D(d)).training) s = finish(s, D(d), 'schwer'); }
  const n = nextTraining(s); assert.ok(n.day > D(2));
  assert.ok(dayPlan(s, n.day).training.notes.some(x => x.includes('zwei Trainings')));
});

const sick = (from, to, at = from, more = []) => ({ id: 's', sick: true, hist: [{ at, from, to }, ...more] });
const once = (id, date, at, name = 'Basketball') => ({ id, hist: [{ at, data: { name, date, time: '18:00', dur: 60, load: 2, counts: true } }] });

test('Schon Sport gemacht: heute oder nachträglich, zählt zur Woche', () => {
  const heute = mk({}, [], { today: D(0), changes: [once('a', D(0), D(0))] });
  assert.equal(daySlot(heute, D(0)).training, null); assert.equal(trainDays(heute).length, 2);
  let s = mk({}, [], { today: D(2) }); const old = dayStatus(s, D(0));
  s = fresh({ ...s, changes: [once('a', D(1), D(2))] });
  assert.equal(dayStatus(s, D(0)), old); assert.equal(dayStatus(s, D(1)), 'sport');
  assert.equal(weekInfo(s, D(2)).done, 1);
  assert.ok([2, 3, 4, 5, 6].filter(i => daySlot(s, D(i)).training).length <= 2);
});

test('Anderer Sport statt Volleyball: Anzahl bleibt gleich', () => {
  const s = mk({}, [VOLLEY], { changes: [{ id: 'x', sportId: 'v', date: D(5), hist: [{ at: MON, off: true }] }, once('b', D(5), MON)] });
  assert.equal(trainDays(s).length, 2); assert.deepEqual(sportsOn(s, D(5)).filter(x => !x.off).map(x => x.name), ['Basketball']);
});

test('Krank: kein Training, kein Volleyball, nichts nachholen, sanfter Wiedereinstieg', () => {
  let s = mk({}, [VOLLEY], { changes: [sick(D(0), D(2))] });
  for (const i of [0, 1, 2]) { assert.equal(dayStatus(s, D(i)), 'krank'); assert.equal(daySlot(s, D(i)).training, null); }
  const t = trainDays(s); assert.ok(t.length + 1 <= 2, 'Ziel sinkt anteilig'); assert.equal(weekInfo(s, MON).target, 2);
  assert.ok(weekInfo(s, MON).hints[0].includes('nichts nachholen'));
  s = fresh({ ...s, today: D(3) }); const n = nextTraining(s), g = dayPlan(s, n.day).training;
  assert.ok(g.notes[0].includes('sanft')); assert.ok(g.items.every(i => i.cut || i.p === 'mob'));
  for (let k = 0; k < 2; k++) s = finish(s, nextTraining(s).day, 'leicht');
  s = fresh({ ...s, today: shiftDay(s.today, 1) });
  assert.ok(!dayPlan(s, nextTraining(s).day).training.notes.some(x => x.includes('sanft')), 'danach wieder normal');
});

test('Krank bis auf Weiteres, wieder fit, und rückgängig', () => {
  const offen = mk({}, [VOLLEY], { changes: [sick(D(1), null)], today: D(1) });
  assert.equal(nextTraining(offen), null); assert.ok(sportsOn(offen, D(5))[0].off); assert.equal(trainDays(offen, 14).length, 0);
  const fit = mk({}, [VOLLEY], { changes: [sick(D(1), null, D(1), [{ at: D(4), from: D(1), to: D(3) }])], today: D(4) });
  assert.equal(dayStatus(fit, D(3)), 'krank'); assert.ok(nextTraining(fit)); assert.ok(!sportsOn(fit, D(5))[0].off);
  assert.ok([4, 5, 6].filter(i => daySlot(fit, D(i)).training).length <= 1);
  const weg = mk({}, [VOLLEY], { changes: [{ id: 's', sick: true, hist: [{ at: MON, gone: true }] }] });
  assert.deepEqual(trainDays(weg), trainDays(mk({}, [VOLLEY])));
});

test('Geplanter Sport fällt bei Krankheit aus, vorher gemachter zählt', () => {
  const s = mk({}, [], { today: D(2), changes: [sick(D(2), D(3)), once('p', D(3), D(1)), once('g', D(2), D(2))] });
  assert.ok(sportsOn(s, D(3))[0].off); assert.ok(!sportsOn(s, D(2))[0].off);
});

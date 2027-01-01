// Ausführen: node --test src/lib/fitness.test.mjs   (alle Personendaten sind erfunden)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EX } from './fitness-exercises.js';
import { MORE_EX, MORE_LADDER } from './fitness-library.js';
import { SKILL_EX, NO_GLUTES, LADDER, prescribe } from './fitness-skills.js';
import { dayPlan, daySlot, dayStatus, nextTraining, progress, context, versionFor, loadsFor, injuriesOf, weightTrend, weekInfo, sportsOn, shiftDay, weekday, estimateMin, standing, fullSets, swapsFor, swapItem, pastOf, recordsOf, newBests, exerciseList, muscleById, focusOf, MUSCLES } from './fitness.js';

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

/* ---------- Ganzkörper-Plan nach Können (profile.gk) ---------- */
const gk = (push, pull, p = {}, sports = [VOLLEY], extra = {}) => mk({ ...HOME, gk: true, age: 18, ...p }, sports, { tests: [{ date: MON, push, pull }], ...extra });
const ANY = id => [...SKILL_EX, ...EX, ...Object.values(LADDER).flat()].find(e => e.id === id);
/** Wochen durchspielen; plan(d, s) -> 'passt' | 'leicht' | 'schwer' | null (ausgelassen) */
function play(s, days, plan = () => 'passt', ratio = 1) {
  for (let d = 0; d < days; d++) { s = fresh({ ...s, today: D(d) }); const f = daySlot(s, D(d)).training && plan(d, s); if (f) s = finish(s, D(d), f, ratio); }
  return fresh({ ...s, today: D(days) });
}

test('Immer Ganzkörper, mit Pausentag dazwischen, Handstand als letzte Übung', () => {
  for (const perWeek of [2, 3, 4, 5, 6]) for (const sports of [[], [VOLLEY]]) {
    const s = gk(20, 5, { perWeek }, sports), t = trainDays(s);
    assert.equal(t.length, Math.min(perWeek - sports.length, 4), perWeek + ' pro Woche');
    t.forEach((d, i) => { assert.ok(!i || d - t[i - 1] > 1); const x = dayPlan(s, D(d)).training; assert.equal(x.kind, 'GK'); assert.equal(x.items.at(-1).id, 'g_hs'); assert.ok(x.gk); });
  }
});
test('Können bestimmt die Übungen: 0, 5 und 12 Klimmzüge, 3 bis 70 Liegestütze', () => {
  const main = (push, pull) => { const t = dayPlan(gk(push, pull), D(trainDays(gk(push, pull))[0])).training; return t.items.slice(0, 2); };
  assert.equal(main(20, 0)[0].id, 's_pneg'); assert.equal(main(20, 5)[0].id, 's_pull'); assert.ok(main(20, 12)[0].id !== 's_pull');
  for (const push of [0, 1, 3, 6, 10, 20, 35, 50, 70, 120]) for (const pull of [0, 1, 2, 4, 8, 15, 25]) for (const type of ['S', 'M', 'V']) for (const [k, m] of [['push', push], ['pull', pull]]) {
    const q = prescribe(k, type, m, () => true); assert.ok(q || k === 'pull', k + type + m); if (!q) continue;
    assert.ok(q.reps >= 1 && q.reps <= Math.max(1, q.a + q.f * m), 'nie mehr als das Maximum: ' + k + type + m); assert.ok(q.sets >= 3 && q.sets <= 5);
  }
});
test('Keine Po-Übungen, nur vorhandenes Equipment, keine verletzte Stelle, Zeit passt', () => {
  for (const e of [HOME, { eq: [], eqd: {} }, { eq: ['kh', 'dips'], eqd: { kh: [6, 10] } }]) for (const dur of [20, 30, 45, 60]) for (const [push, pull] of [[2, 0], [20, 5], [60, 18]]) for (const inj of [[], ['schulter'], ['knie'], ['ruecken'], ['handgelenk'], ['huefte']]) {
    const p = { ...e, dur, inj }, s = gk(push, pull, p, []);
    for (const d of trainDays(s)) {
      const t = dayPlan(s, D(d)).training; assert.ok(t.items.length >= 3, `${e.eq} ${dur} ${inj}: ${t.items.length}`); assert.ok(t.est <= dur * 1.25 + 2, `${dur}: ${t.est}`);
      assert.equal(new Set(t.items.map(x => x.key)).size, t.items.length);
      for (const it of t.items) {
        const x = ANY(it.id); assert.ok(!NO_GLUTES.has(it.id), it.name); assert.ok(!x.st.some(a => inj.includes(a)), inj + ' ' + it.name);
        for (const k of [...(x.eq || []), ...((x.steps && x.steps[it.step].eq) || [])]) assert.ok(e.eq.includes(k.replace('2', '')), it.name);
      }
    }
  }
});
test('Schwerer nur nach 3 gemachten Krafttrainings; Sport und Auslassen zählen nicht', () => {
  const s0 = gk(20, 5, {}, []);
  assert.equal(standing(play(s0, 7)).stage, 1, 'eine volle Woche'); assert.equal(standing(play(s0, 28)).stage, 4, 'jede Woche ein bisschen');
  assert.ok(standing(play(s0, 28)).push.now > 25 && standing(play(s0, 28)).pull.now < 8, 'realistisch');
  assert.equal(standing(play(s0, 14, () => null)).stage, 0, 'nichts gemacht');
  const ball = play(gk(20, 5, {}, [VOLLEY, { ...VOLLEY, id: 'b', name: 'Basketball', days: [1, 3] }]), 28); assert.equal(standing(ball).stage, 0); assert.equal(standing(ball).push.now, 20);
  assert.equal(standing(play(s0, 28, d => (d % 14 < 1 ? 'passt' : null))).stage, 0, 'nur ab und zu');
  assert.equal(standing(play(s0, 7, () => 'schwer')).stage, 0, 'alles schwer: noch einmal gleich'); assert.equal(standing(play(s0, 7, () => 'leicht')).stage, 2);
  assert.equal(standing(play(s0, 7, () => 'passt', 0.4)).stage, 0, 'abgebrochen');
  const two = play(gk(20, 5), 28); assert.ok(standing(two).stage >= 2, 'mit Volleyball: 2 pro Woche geht auch voran');
});
test('Innerhalb einer Stufe bleibt alles gleich, danach mehr', () => {
  const s0 = gk(20, 5, {}, []), at = n => { const s = play(s0, n * 7), d = Array.from({ length: 7 }, (_, i) => n * 7 + i).find(i => daySlot(s, D(i)).training); return dayPlan(s, D(d)).training; };
  const vol = (t, id) => { const i = t.items.find(x => x.id === id); return i.sets * i.reps; }, a = at(0), b = at(1), c = at(4);
  assert.equal(a.title, b.title); assert.ok(b.items.some(x => x.dir === 'up')); assert.ok(vol(c, 's_pull') > vol(a, 's_pull'));
  let s = play(s0, 1); s = fresh({ ...s, today: D(2) }); assert.ok(dayPlan(s, D(2)).training.items.every(i => i.dir !== 'up'));
});
test('Neuer Bestwert, lange Pause, Krankheit; Vergangenes bleibt', () => {
  let s = play(gk(20, 5, {}, []), 21); const old = [0, 1, 2, 3, 4].map(i => JSON.stringify(dayPlan(s, D(i))));
  s = fresh({ ...s, tests: [...s.tests, { date: D(21), push: 33 }] });
  assert.equal(standing(s).push.now, 33); assert.ok(standing(s).pull.now > 5, 'Klimmzüge laufen weiter'); assert.deepEqual([0, 1, 2, 3, 4].map(i => JSON.stringify(dayPlan(s, D(i)))), old);
  assert.ok(standing(fresh({ ...s, today: D(60) })).push.now < 33, 'nach Pause leichter');
  const ill = fresh({ ...s, today: D(28), changes: [{ id: 's', sick: true, hist: [{ at: D(21), from: D(21), to: D(27) }] }] }), t = dayPlan(ill, nextTraining(ill).day).training;
  assert.ok(t.notes[0].includes('sanft')); assert.ok(t.items.every(i => i.sets <= 2));
});
test('Handstand baut sich auf, Handstand-Liegestütze erst danach', () => {
  const s = gk(50, 12, { dur: 60 }, []); for (const d of trainDays(s)) assert.ok(!dayPlan(s, D(d)).training.items.some(i => ANY(i.id).hs));
  const step = n => { const x = play(gk(20, 5, {}, []), n); return Math.max(...Object.values(x.logs).map(l => l.items.at(-1).step)); }; assert.equal(step(7), 1); assert.ok(step(112) >= 3);
});

/* ---------- Keine Zeit, Kurzversion, echte Wiederholungen, Tauschen ---------- */
const GKP = { ...HOME, gk: true, days: [0, 1, 2, 3, 4, 5, 6] }, gkState = (extra = {}, sports = []) => mk(GKP, sports, { tests: [{ date: MON, push: 22, pull: 6 }], ...extra });
const skip = (day, on = true) => ({ id: 'fit_c_skip_' + day, skip: true, date: day, hist: [{ at: day, on, sports: [] }] });
test('Keine Zeit: heute frei, das Training rückt weiter, zurücknehmen geht', () => {
  const s = gkState(), first = D(trainDays(s)[0]), at = fresh({ ...s, today: first }), no = fresh({ ...at, changes: [skip(first)] });
  assert.equal(daySlot(no, first).training, null); assert.equal(dayStatus(no, first), 'zeit');
  assert.ok(nextTraining(no).day > first); assert.equal(sportsOn(no, first).length, 0);
  assert.equal(trainDays(no).length, 3, 'am Montag passt alles noch in die Woche');
  const back = fresh({ ...at, changes: [skip(first, false)] }); assert.ok(daySlot(back, first).training);
  const later = fresh({ ...no, today: shiftDay(first, 3) }); assert.equal(dayStatus(later, first), 'zeit');
  const sun = fresh({ ...s, today: D(6), changes: [skip(D(6))] }); assert.equal(daySlot(sun, D(6)).training, null); assert.ok(nextTraining(sun).day > D(6));
});
test('Keine Zeit: Angefangenes ist weg, Fertiges bleibt', () => {
  const s = gkState(), d = D(trainDays(s)[0]), t = dayPlan(fresh({ ...s, today: d }), d).training;
  const st = status => fresh({ ...s, today: d, changes: [skip(d)], logs: { [d]: { ...t, status } } });
  assert.equal(daySlot(st('offen'), d).training, null); assert.equal(dayStatus(st('fertig'), d), 'fertig');
});
test('Kurzversion: höchstens 15 Minuten, zählt zur Woche, macht nicht schwerer', () => {
  for (const [push, pull] of [[3, 0], [10, 2], [22, 6], [45, 14]]) for (const n of [0, 1, 2]) for (const gk of [true, false]) {
    const s = mk({ ...GKP, gk }, [], { tests: [{ date: MON, push, pull }] }), day = D(trainDays(s)[n]), t = dayPlan(s, day, { short: true }).training;
    assert.ok(t.short && t.est <= 16 && t.items.length >= 2 && t.items.length <= 4, `${push}/${pull} ${n} ${gk}: ${t.est} Min., ${t.items.length} Übungen`);
    assert.ok(t.items.every(i => i.done.length === i.sets && i.sets >= 1));
  }
  let a = gkState(), b = a;
  for (const n of [0, 2, 4]) { const d = D(n), t = dayPlan(fresh({ ...a, today: d }), d, { short: true }).training; const l = { ...(t || dayPlan(a, D(0), { short: true }).training), status: 'fertig', feedback: 'passt', gk: true }; l.items = l.items.map(i => ({ ...i, done: i.done.map(() => true) })); a = fresh({ ...a, logs: { ...a.logs, [d]: l } }); b = fresh({ ...b, logs: { ...b.logs, [d]: { ...l, short: undefined } } }); }
  assert.equal(standing(fresh({ ...a, today: D(5) })).stage, 0); assert.equal(standing(fresh({ ...b, today: D(5) })).stage, 1);
  assert.equal(weekInfo(fresh({ ...a, today: D(5) }), D(5)).done, 3);
});
test('Weniger geschafft als verlangt gilt nicht als ganzer Satz', () => {
  assert.equal(fullSets({ reps: 8, done: [true, true, false], got: [8, 6, null] }), 1); assert.equal(fullSets({ reps: 8, done: [true, true] }), 2);
  const ex = byId('kb_row') || EX.find(e => e.load === 'kb'), c = context(mk(HOME), versionFor(mk(HOME).versions, MON), MON), e = { reps: 10, sets: 3, kg: 15, done: [true, true, true] };
  assert.notEqual(progress(ex, { ...e, got: [8, 8, 7] }, { feedback: 'passt' }, c).dir, 'up');
  assert.doesNotMatch(progress(ex, { ...e, got: [8, 8, 7] }, { feedback: 'passt' }, c).why, /ausgelassen/);
  assert.equal(progress(ex, { ...e, got: [null, null, null] }, { feedback: 'passt' }, c).dir, 'up');
});
test('Tauschen: nur passende Übungen, keine doppelt, Sätze bleiben; Gesperrtes kommt nicht mehr', () => {
  const s = gkState();
  for (const n of trainDays(s)) { const t = dayPlan(s, D(n)).training;
    t.items.forEach((old, i) => { const L = swapsFor(s, D(n), t, i), ids = L.map(x => x.id);
      assert.equal(new Set(ids).size, ids.length); assert.ok(ids.every(id => !t.items.some(x => x.id === id)), old.name);
      assert.ok(L.every(x => x.p === old.p && x.sets === old.sets && x.done.length === old.sets && x.reps > 0 && x.name)); });
  }
  const day = D(trainDays(s)[0]), t = structuredClone(dayPlan(s, day).training), L = swapsFor(s, day, t, 0); assert.ok(L.length > 0);
  const gone = t.items[0].id, partner = t.items[1].name; swapItem(t, 0, L[0]); assert.equal(t.items[0].pair, partner); assert.equal(t.items[1].pair, L[0].name);
  assert.ok(swapsFor(s, day, t, 0).some(x => x.id === gone), 'zurücktauschen geht');
  const no = mk({ ...GKP, no: [gone] }, [], { tests: s.tests });
  for (const n of trainDays(no)) assert.ok(dayPlan(no, D(n)).training.items.every(x => x.id !== gone));
});
test('Letztes Mal, Rekorde und neue Bestwerte', () => {
  const it = (o = {}) => ({ id: 's_pull', name: 'Klimmzüge', reps: 4, sets: 2, done: [true, true], unit: 'wdh', ...o });
  const s = gkState({ today: D(4), logs: { [D(0)]: { status: 'fertig', items: [it()] }, [D(2)]: { status: 'fertig', items: [it({ got: [4, 3] })] } } });
  assert.deepEqual(pastOf(s, D(4), 's_pull').last.sets, [4, 3]); assert.equal(pastOf(s, D(4), 's_pull').top.reps, 4);
  assert.equal(recordsOf(s, D(4), { items: [it({ got: [5, 4] })] })[0].reps, 5); assert.equal(recordsOf(s, D(4), { items: [it()] }).length, 0);
  assert.equal(recordsOf(s, D(4), { items: [it({ id: 'neu' })] }).length, 0, 'beim ersten Mal kein Rekord');
  assert.deepEqual(newBests(s, D(4), { items: [it({ got: [7, 5] })] }), { pull: 7 }); assert.deepEqual(newBests(s, D(4), { items: [it({ got: [6, 5] })] }), {});
});

/* ---------- Bewertung am Ende: leicht, perfekt, mittel, schwer ---------- */
test('Bewertung wirkt schon beim nächsten Training: leicht mehr, schwer weniger, perfekt und mittel wie geplant', () => {
  for (const [push, pull] of [[3, 0], [12, 2], [22, 6], [45, 14]]) {
    const s0 = gkState({ tests: [{ date: MON, push, pull }] }), next = f => { const s = finish(s0, D(trainDays(s0)[0]), f); return dayPlan(s, nextTraining(fresh({ ...s, today: D(trainDays(s0)[0] + 1) })).day).training; };
    const [l, p, m, h] = ['leicht', 'passt', 'mittel', 'schwer'].map(next), sum = t => t.items.reduce((a, i) => a + i.reps * i.sets, 0);
    for (const t of [l, m, h]) assert.deepEqual(t.items.map(i => [i.id, i.sets]), p.items.map(i => [i.id, i.sets]), 'gleiche Übungen und Sätze');
    assert.ok(sum(l) > sum(p) && sum(p) > sum(h) && sum(m) <= sum(p), `${push}/${pull}: ${[l, p, m, h].map(sum)}`);
    assert.ok(l.notes.some(x => /leicht/.test(x)) && h.notes.some(x => /schwer/.test(x)) && !m.notes.some(x => /mittel|leicht|schwer/.test(x)));
    l.items.forEach((i, k) => assert.ok(i.reps - p.items[k].reps <= (i.unit === 'sec' ? 10 : 2) && i.reps >= p.items[k].reps, i.name)); h.items.forEach((i, k) => assert.ok(i.reps >= 1 && i.reps <= p.items[k].reps, i.name));
  }
});
test('Bewertung: schaukelt sich nicht auf, auch nicht über viele Wochen', () => {
  const s0 = gkState(), vol = s => dayPlan(s, nextTraining(s).day).training.items.reduce((a, i) => a + i.reps * i.sets, 0), start = vol(s0);
  const all = f => play(s0, 42, () => f), L = all('leicht'), P = all('passt'), M = all('mittel'), H = all('schwer');
  assert.ok(standing(L).stage > standing(P).stage && standing(P).stage > standing(M).stage); assert.equal(standing(M).stage, 0, 'mittel hält den Stand');
  assert.ok(vol(H) < start && vol(H) > start * 0.3, 'schwer: leichter, aber nie nichts');
  for (const s of [L, P, M, H]) for (const t of Object.values(s.logs)) for (const i of t.items) assert.ok(i.reps >= 1 && i.sets >= 1 && i.reps <= 90 && Number.isInteger(i.reps), `${i.name}: ${i.reps}`);
  const back = play(fresh({ ...H, today: D(42) }), 0); let b = back; for (let d = 42; d < 70; d++) { b = fresh({ ...b, today: D(d) }); if (daySlot(b, D(d)).training) b = finish(b, D(d), 'passt'); }
  assert.ok(vol(fresh({ ...b, today: D(70) })) > vol(H), 'danach geht es wieder aufwärts');
});
test('Bewertung: mittel zählt nicht zur nächsten Steigerung; ohne Bewertung wie perfekt; Kurzversion macht nichts schwerer', () => {
  const s0 = gk(20, 5, {}, []); let n = 0;
  assert.equal(standing(play(s0, 7, () => (n++ ? 'passt' : 'mittel'))).open, 2); assert.equal(standing(play(s0, 7, () => 'mittel')).open, 0);
  const first = D(trainDays(s0)[0]), strip = (s, o) => fresh({ ...s, logs: { [first]: { ...s.logs[first], ...o } } }), plan = s => JSON.stringify(dayPlan(fresh({ ...s, today: D(trainDays(s0)[0] + 2) }), D(trainDays(s0)[0] + 2)));
  const p = finish(s0, first, 'passt'); assert.equal(plan(strip(p, { feedback: undefined })), plan(p));
  const e = finish(s0, first, 'leicht'); assert.equal(plan(strip(e, { short: true })), plan(strip(p, { short: true }))); assert.equal(plan(strip(e, { pain: true })), plan(strip(p, { pain: true })));
  assert.equal(weekInfo(fresh({ ...strip(p, { feedback: undefined }), today: first }), first).done, 1, 'zählt auch ohne Bewertung als Einheit');
});
test('Bewertung bei gleicher Übung: schwer weniger, mittel gleich', () => {
  const c = context(mk(HOME), versionFor(mk(HOME).versions, MON), MON), ex = EX.find(e => e.load === 'kb'), e = { reps: 11, sets: 3, kg: 15, done: [true, true, true] }, F = f => progress(ex, e, { feedback: f }, c);
  assert.equal(F('schwer').reps, 10); assert.equal(F('schwer').dir, 'down'); assert.equal(F('mittel').reps, 11); assert.ok(F('passt').reps === 12 && F('leicht').reps > 12);
});

/* ---------- Muskelgruppen-Regler und ausgewählte Übungen ---------- */
const sets = (s, from = 0) => { const c = {}; for (const d of trainDays(s, from)) for (const it of dayPlan(s, D(d)).training.items) { const m = muscleById(it.id); c[m] = (c[m] || 0) + it.sets; } return c; };
const KITS = [HOME, { eq: [], eqd: {} }, { eq: ['kh', 'dips', 'klimm'], eqd: { kh: [4, 8, 12] } }];
test('Übungsliste: über 200, eindeutig, vollständig, ohne Po-Übungen, Hinweise stimmen', () => {
  const s = gk(22, 6), all = exerciseList(s, s.versions[0].profile); assert.ok(all.length > 200, all.length); assert.ok(all.filter(x => !x.why).length > 100);
  assert.equal(new Set(all.map(x => x.id)).size, all.length); assert.equal(new Set(all.map(x => x.name)).size, all.length);
  const keys = ['kh', 'kb', 'lh', 'sch', 'bank', 'klimm', 'dips', 'band', 'seil', 'kabel', 'kh2', 'kb2', 'rack'], joints = ['knie', 'schulter', 'ruecken', 'handgelenk', 'ellenbogen', 'huefte', 'knoechel', 'nacken'];
  for (const x of [...MORE_EX, ...Object.values(MORE_LADDER).flat()]) {
    assert.match(x.id, /^x_/); assert.ok((x.eq || []).every(k => keys.includes(k)), x.id); assert.ok(x.st.every(k => joints.includes(k)), x.id); assert.ok(muscleById(x.id), x.id);
    for (const v of x.steps || [x]) { assert.ok(v.n && v.h, x.id); assert.ok(!/\bPo\b|Hüftheben|Kreuzheben|Ausfallschritt|Gesäß/.test(v.n + v.h), v.n); } if (x.load && x.load !== 'band') assert.ok(x.f > 0, x.id);
  }
  const why = id => all.find(x => x.id === id).why; assert.equal(why('s_push'), ''); assert.match(why('x_clap'), /28 Liegestützen/); assert.match(why('kh_curl'), /Dir fehlt: Kurzhanteln/);
  assert.match(exerciseList(s, { ...s.versions[0].profile, inj: ['knie'] }).find(x => x.id === 'x_narrow').why, /Knie/);
});
test('Regler: alle gleich ändert nichts, mehr gibt mehr, aus lässt weg, Zeit und Equipment passen', () => {
  for (const kit of KITS) for (const dur of [20, 30, 45, 60]) for (const [push, pull] of [[3, 0], [22, 6], [60, 18]]) {
    const at = (focus, x = {}) => gk(push, pull, { ...kit, dur, focus, ...x }, []), plain = sets(at({}));
    assert.deepEqual(sets(at(Object.fromEntries(Object.keys(MUSCLES).map(k => [k, 4])))), plain); assert.deepEqual(sets(at(Object.fromEntries(Object.keys(MUSCLES).map(k => [k, 0])))), plain);
    for (const g of Object.keys(MUSCLES)) {
      const v = [0, 1, 2, 3, 4].map(n => sets(at({ [g]: n }))[g] || 0), t = `${kit.eq} ${dur} ${push} ${g}: ${v}`;
      assert.equal(v[0], 0, t); assert.ok(v[1] <= v[2], t); assert.ok(v[3] >= v[2] - 1 && v[3] > 0, t); assert.ok(v[4] >= v[3] - 1 && v[4] > v[2], t); assert.ok(v[4] <= 36, t);
    }
  }
  let seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n;
  for (let i = 0; i < 150; i++) {
    const kit = KITS[rnd(3)], dur = [20, 30, 45, 60][rnd(4)], inj = [[], ['knie'], ['schulter'], ['handgelenk']][rnd(4)], focus = Object.fromEntries(Object.keys(MUSCLES).map(k => [k, rnd(5)])), p = { ...kit, dur, inj, focus }, s0 = gk(5 + rnd(50), rnd(15), p, []), s = { ...s0 };
    p.fav = exerciseList(s, s.versions[0].profile).filter(() => !rnd(12)).map(x => x.id); s.versions[0].profile.fav = p.fav;
    for (const d of trainDays(s)) for (const o of [undefined, { short: true }]) {
      const t = dayPlan(s, D(d), o).training, m = JSON.stringify({ dur, inj, focus, eq: kit.eq }); assert.ok(t.est <= (o ? 17 : dur * 1.25 + 2), t.est + m); assert.equal(new Set(t.items.map(x => x.key)).size, t.items.length);
      for (const it of t.items) { const x = [...MORE_EX, ...Object.values(MORE_LADDER).flat()].find(e => e.id === it.id) || ANY(it.id); assert.ok(it.sets >= 1 && it.sets <= 6 && it.done.length === it.sets && it.reps >= 1, it.name);
        assert.ok(!x.st.some(a => inj.includes(a)), it.name); for (const k of x.eq || []) assert.ok(kit.eq.includes(k.replace('2', '')), it.name); if (focusOf(p)) assert.notEqual(focus[muscleById(it.id)], 0, it.name + m); }
    }
  }
});
test('Ausgewählte Übungen kommen alle dran und wechseln sich ab; zu schwere warten; Gesperrtes nie', () => {
  const fav = ['x_wide', 'x_dia', 'x_tempo', 'x_close', 'x_bdface', 'x_kbhalf', 'x_bdham', 'x_sissy', 'x_nordic', 'x_calfbent', 'x_vsit', 'x_russ', 'x_lean', 'x_fast', 'x_clap', 'kh_curl'], s = play(gk(22, 6, { fav, no: ['g_hang'] }, []), 42), ids = Object.values(s.logs).flatMap(l => l.items.map(i => i.id));
  for (const id of fav.slice(0, 14)) assert.ok(ids.filter(x => x === id).length >= 2, id); assert.ok(!ids.includes('kh_curl')); assert.ok(!ids.includes('g_hang'));
  assert.ok(Object.values(s.logs).every(l => l.items.at(-1).id === 'g_hs'), 'Handstand bleibt am Schluss');
  const a = gk(22, 6, { fav: ['x_wide', 'x_tempo', 'x_pause'] }, []), days = trainDays(a).map(d => dayPlan(a, D(d)).training.items.find(i => i.p === 'push').id); assert.equal(new Set(days).size, 3, 'auch in der Vorschau verschieden: ' + days);
  const run = play(a, 7), real = Object.values(run.logs).map(l => l.items.find(i => i.p === 'push').id); assert.deepEqual(real, days, 'Vorschau trifft zu');
  assert.ok(play(gk(22, 6, { fav }, []), 42).logs, 'kein Absturz'); assert.ok(standing(play(gk(22, 6, { fav }, []), 28)).stage >= 3, 'Steigerung läuft weiter');
});
test('Tauschen bietet auch die neuen Übungen an, ausgewählte zuerst', () => {
  const s = gk(22, 6, { fav: ['x_vsit'] }, []), d = D(trainDays(s)[0]), t = dayPlan(s, d).training, i = t.items.findIndex(x => x.p === 'core' && x.id !== 'x_vsit'), L = swapsFor(s, d, t, i >= 0 ? i : t.items.findIndex(x => x.p === 'core'));
  assert.ok(L.length > 15, L.length); assert.ok(L.some(x => x.id.startsWith('x_')));
});

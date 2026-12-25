import test from 'node:test';
import assert from 'node:assert/strict';
import { studyPlan, splitThemes, itemTitle, shift } from './study.js';

const T = (...w) => w.map((x, i) => ({ t: 'T' + (i + 1), w: x }));
const flat = p => p.flatMap(d => d.items.map(i => ({ ...i, date: d.date })));
const base = { from: '2027-01-04', exam: '2027-01-15', min: 60 };

test('Themen aus dem Textfeld', () => {
  assert.deepEqual(splitThemes('- Ableitungen\nIntegrale, Kurven; ableitungen\n\n1,5 Volt'), ['Ableitungen', 'Integrale', 'Kurven', '1,5 Volt']);
});
test('Jedes Thema wird gelernt, Schweres länger, am Schluss alles', () => {
  const p = studyPlan({ ...base, themes: T(1, 2, 3) }), f = flat(p);
  const min = t => f.filter(x => x.part === 'neu' && x.ts[0] === t).reduce((a, x) => a + x.min, 0);
  assert.ok(min('T1') > 0 && min('T1') < min('T2') && min('T2') < min('T3'), [min('T1'), min('T2'), min('T3')].join());
  assert.equal(p.length, 11); assert.equal(p.at(-1).date, '2027-01-14'); assert.equal(p.at(-1).items[0].part, 'alles');
  for (const d of p) assert.equal(d.items.reduce((a, x) => a + x.min, 0), 60);
});
test('Wiederholt wird erst, wenn das Thema fertig gelernt ist, mit Abstand', () => {
  for (const min of [30, 60, 90]) {
    const f = flat(studyPlan({ ...base, min, themes: T(2, 2, 2) }));
    for (const t of ['T1', 'T2', 'T3']) {
      const learnt = f.filter(x => x.part === 'neu' && x.ts[0] === t).at(-1).date, rev = f.find(x => x.part === 'wdh' && x.ts[0] === t);
      if (rev) assert.ok(rev.date > learnt, `${min} ${t}`);
    }
    assert.ok(f.some(x => x.part === 'wdh'));
  }
});
test('Mehr Themen als Blöcke: zusammengefasst, keins fehlt', () => {
  for (const n of [2, 5, 9, 20]) for (const exam of ['2027-01-05', '2027-01-06', '2027-01-08']) {
    const p = studyPlan({ ...base, exam, min: 30, themes: T(...Array.from({ length: n }, (_, i) => i % 3 + 1)) });
    assert.equal(new Set(flat(p).filter(x => x.part === 'neu').flatMap(x => x.ts)).size, n, `${n} bis ${exam}`);
    assert.ok(flat(p).every(x => x.ts.length));
  }
});
test('Wochentage und kurze Tage', () => {
  const p = studyPlan({ ...base, themes: T(2, 2), days: [0, 1, 2, 3], half: d => d === '2027-01-05' });
  assert.ok(!p.some(d => ['2027-01-08', '2027-01-09', '2027-01-10'].includes(d.date)));
  assert.equal(p.find(d => d.date === '2027-01-05').items.reduce((a, x) => a + x.min, 0), 30);
});
test('Schon Gelerntes wird nur noch wiederholt', () => {
  const f = flat(studyPlan({ ...base, themes: [{ t: 'A', w: 2, known: true }, { t: 'B', w: 2 }] }));
  assert.ok(!f.some(x => x.part === 'neu' && x.ts[0] === 'A')); assert.ok(f.some(x => x.part === 'wdh' && x.ts[0] === 'A'));
  assert.ok(flat(studyPlan({ ...base, themes: [{ t: 'A', w: 2, known: true }] })).every(x => x.part !== 'neu'));
});
test('Kein Lerntag, keine Themen, langer Zeitraum', () => {
  assert.deepEqual(studyPlan({ ...base, from: base.exam, themes: T(1) }), []);
  assert.deepEqual(studyPlan({ ...base, themes: [] }), []);
  const p = studyPlan({ ...base, exam: '2027-03-01', min: 120, themes: T(3) });
  assert.equal(p.length, 56); assert.ok(flat(p).filter(x => x.part === 'neu').reduce((a, x) => a + x.min, 0) <= 180);
  assert.equal(shift('2027-03-27', 2), '2027-03-29');
  assert.equal(itemTitle({ ts: ['A', 'B'], part: 'neu' }), 'A + B lernen');
});

test('Neu verteilen: Bekanntes nimmt neuen Themen nie den Platz weg', () => {
  for (let neu = 1; neu <= 6; neu++) for (let alt = 1; alt <= 5; alt++) for (let days = 2; days <= 12; days++) for (const min of [20, 30, 60, 90]) {
    const themes = [...Array.from({ length: alt }, (_, i) => ({ t: 'alt' + i, w: 1 + i % 3, known: true })), ...Array.from({ length: neu }, (_, i) => ({ t: 'neu' + i, w: 1 + i % 3 }))];
    const p = studyPlan({ from: '2027-01-04', exam: shift('2027-01-04', days), min, themes }), learnt = new Set(flat(p).filter(x => x.part === 'neu').flatMap(x => x.ts));
    for (let i = 0; i < neu; i++) assert.ok(learnt.has('neu' + i), `${neu} neu, ${alt} alt, ${days} Tage, ${min} Min: neu${i} fehlt`);
  }
});
test('Prüfung weit weg: der Plan endet am Tag davor, nicht mittendrin', () => {
  const p = studyPlan({ from: '2027-01-01', exam: '2027-07-01', min: 30, themes: T(2, 2) });
  assert.equal(p.at(-1).date, '2027-06-30'); assert.equal(p.at(-1).items[0].part, 'alles'); assert.ok(p.length <= 120);
});

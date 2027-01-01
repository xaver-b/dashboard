// Fitness: Ganzkörper-Plan nach echtem Können (profile.gk). Reine Daten und Rechenregeln, kein DOM, keine KI.
// Grundlage sind die eingetragenen Bestwerte (Liegestütze und Klimmzüge am Stück). Daraus entstehen Variante, Wiederholungen und Sätze.
// Schwerer wird es nur über die „Stufe“: Sie steigt, wenn genug Krafttrainings wirklich gemacht wurden (siehe strength).

import { MORE_LADDER } from './fitness-library.js';

/* ---------- Übungen für Beine, Rumpf und Calisthenics (Felder wie in fitness-exercises.js) ---------- */
// Bewusst ohne Po-Übungen: Beine über die Vorderseite (Fersen erhöht, Oberkörper aufrecht), Rückseite über das Kniebeugen im Liegen.
export const SKILL_EX = [
  { id: 'g_kbq', p: 'knie', fam: 'beuge', eq: ['kb'], load: 'kb', f: 0.22, st: ['knie', 'huefte'], start: [0, 1, 1], steps: [
    { n: 'Kniebeuge mit Kettlebell, Fersen erhöht', h: 'Fersen auf ein flaches Brett oder Buch, Kettlebell vor der Brust, Oberkörper aufrecht.' },
    { n: 'Kniebeuge mit zwei Kettlebells, Fersen erhöht', eq: ['kb2'], h: 'Beide auf Schulterhöhe, Knie weit nach vorne, Oberkörper aufrecht.' },
    { n: 'Kniebeuge in Schrittstellung mit Kettlebell', lv: 1, r: [8, 14], uni: true, h: 'Oberkörper aufrecht, das vordere Knie schiebt nach vorne.' }] },
  { id: 'g_khq', n: 'Kniebeuge mit Kurzhantel, Fersen erhöht', p: 'knie', fam: 'beuge', eq: ['kh'], load: 'kh', f: 0.2, st: ['knie', 'huefte'], h: 'Fersen auf ein flaches Brett oder Buch, Hantel vor der Brust, Oberkörper aufrecht.' },
  { id: 'g_schq', n: 'Kniebeuge mit Hantelscheibe, Fersen erhöht', p: 'knie', fam: 'beuge', eq: ['sch'], load: 'sch', f: 0.18, st: ['knie', 'huefte'], h: 'Fersen auf ein flaches Brett oder Buch, Scheibe vor der Brust.' },
  { id: 'g_pistol', p: 'knie', fam: 'einbein', st: ['knie', 'huefte', 'knoechel'], start: [0, 1, 2], steps: [
    { n: 'Kniebeuge mit erhöhten Fersen', r: [12, 20], h: 'Fersen auf ein flaches Brett oder Buch, 3 Sekunden runter.' },
    { n: 'Kniebeuge in Schrittstellung', r: [8, 15], uni: true, h: 'Oberkörper aufrecht, das vordere Knie schiebt nach vorne.' },
    { n: 'Einbeinige Kniebeuge zum Stuhl', lv: 1, r: [5, 12], uni: true, h: 'Auf einem Bein langsam auf den Stuhl setzen und wieder hoch.' },
    { n: 'Einbeinige Kniebeuge (Pistol)', lv: 2, r: [3, 8], uni: true, h: 'Freies Bein nach vorne, am Türrahmen leicht festhalten ist erlaubt.' }] },
  { id: 'g_wand', p: 'knie', fam: 'wand', u: 'sec', st: ['knie'], start: [0, 0, 0], steps: [
    { n: 'Wandsitz', r: [30, 75], h: 'Rücken an der Wand, Knie im rechten Winkel, Hände nicht abstützen.' }, { n: 'Wandsitz auf einem Bein', lv: 1, r: [15, 40], uni: true, h: 'Ein Fuß schwebt knapp über dem Boden.' }] },
  { id: 'g_jump', n: 'Strecksprünge', p: 'knie', fam: 'sprung', r: [6, 12], jump: true, lv: 1, st: ['knie', 'knoechel', 'huefte', 'ruecken'], h: 'So hoch wie möglich, leise landen. Hilft auch beim Volleyball und Basketball.' },
  { id: 'g_curl', p: 'huefte', fam: 'beuger', st: ['knie', 'ruecken', 'huefte'], start: [0, 1, 1], steps: [
    { n: 'Beinbeuger mit Socken: nur rausrutschen', r: [6, 12], h: 'Rückenlage auf glattem Boden, Fersen langsam wegrutschen lassen, dann neu ansetzen.' },
    { n: 'Beinbeuger mit Socken', r: [6, 14], h: 'Fersen wegrutschen lassen und wieder heranziehen. Trainiert die Beinrückseite.' },
    { n: 'Beinbeuger mit Socken auf einem Bein', lv: 2, r: [4, 10], uni: true, h: 'Mit einem Bein raus, mit beiden zurück.' }] },
  { id: 'g_calf', p: 'waden', fam: 'waden', st: ['knoechel'], start: [0, 1, 1], steps: [
    { n: 'Wadenheben auf der Stufe', r: [12, 25], h: 'Fersen tief absenken, oben 1 Sekunde halten.' }, { n: 'Wadenheben auf einem Bein', r: [8, 20], uni: true, h: 'Auf einer Stufe, eine Hand am Geländer, oben 1 Sekunde halten.' }] },
  // Bauch und Rumpf
  { id: 'g_hang', p: 'core', fam: 'unten', eq: ['klimm'], st: ['schulter', 'ellenbogen', 'handgelenk', 'huefte'], start: [0, 0, 1], steps: [
    { n: 'Knieheben im Hang', r: [6, 15], h: 'Ohne Schwung, Knie zur Brust, Becken einrollen.' }, { n: 'Beinheben im Hang', lv: 1, r: [5, 12], h: 'Beine gestreckt bis zur Waagrechten, langsam ablassen.' },
    { n: 'Füße zur Stange', lv: 2, r: [3, 10], h: 'Beine gestreckt bis zur Stange, langsam ablassen.' }] },
  { id: 'g_leg', p: 'core', fam: 'unten', st: ['ruecken', 'huefte'], start: [0, 1, 1], steps: [
    { n: 'Beinheben im Liegen, Knie gebeugt', r: [10, 18], h: 'Unterer Rücken bleibt am Boden.' }, { n: 'Beinheben im Liegen', r: [8, 18], h: 'Beine gestreckt, nur so tief, wie der Rücken am Boden bleibt.' },
    { n: 'Beinheben mit Kerze', lv: 1, r: [6, 14], h: 'Oben das Becken senkrecht hochschieben, langsam ablassen.' }] },
  { id: 'g_hollow', p: 'core', fam: 'hollow', st: ['ruecken', 'nacken'], start: [0, 1, 1], steps: [
    { n: 'Hohlkörper halten, Knie angezogen', u: 'sec', r: [15, 40], h: 'Rückenlage, unterer Rücken fest am Boden, Schultern leicht angehoben.' },
    { n: 'Hohlkörper halten', u: 'sec', r: [15, 45], h: 'Arme und Beine gestreckt, unterer Rücken fest am Boden.' }, { n: 'Hohlkörper-Schaukel', lv: 1, r: [10, 25], h: 'Ganzer Körper bleibt fest wie eine Schale, klein schaukeln.' }] },
  { id: 'g_lsit', p: 'core', fam: 'lsitz', u: 'sec', st: ['handgelenk', 'schulter', 'ellenbogen', 'huefte'], start: [0, 0, 1], steps: [
    { n: 'L-Sitz angehockt', r: [8, 20], h: 'Zwischen zwei stabilen Stuhlflächen oder auf den Boden stützen, Knie angezogen, Schultern nach unten drücken.' },
    { n: 'L-Sitz mit einem Bein gestreckt', lv: 1, r: [8, 20], h: 'Nach der Hälfte das Bein wechseln.' }, { n: 'L-Sitz', lv: 1, r: [6, 25], h: 'Beide Beine gestreckt und waagrecht, Schultern unten.' }] },
  { id: 'g_side', p: 'core', fam: 'seite', u: 'sec', uni: true, st: ['schulter', 'ellenbogen', 'ruecken'], start: [0, 0, 1], steps: [
    { n: 'Seitstütz', r: [20, 45], h: 'Körper gerade, Hüfte hoch.' }, { n: 'Seitstütz mit gehobenem Bein', lv: 1, r: [15, 40], h: 'Oberes Bein gestreckt anheben, Hüfte hoch.' }] },
  { id: 'g_plank', p: 'core', fam: 'stuetz', u: 'sec', st: ['schulter', 'ruecken', 'ellenbogen'], start: [0, 0, 1], steps: [
    { n: 'Unterarmstütz mit voller Spannung', r: [20, 60], h: 'Ellenbogen Richtung Füße ziehen, Bauch maximal anspannen.' }, { n: 'Langer Unterarmstütz', lv: 1, r: [15, 45], h: 'Ellenbogen weiter vor den Schultern, Rücken bleibt gerade.' }] },
  // Calisthenics-Können: Handstand ist immer die letzte Übung
  { id: 'g_hs', p: 'skill', fam: 'handstand', u: 'sec', st: ['schulter', 'handgelenk', 'ellenbogen', 'nacken'], start: [0, 1, 2], steps: [
    { n: 'Handstand lernen: Stütz mit Füßen auf dem Stuhl', r: [15, 30], h: 'Hüfte über die Schultern, Arme gestreckt, Boden wegdrücken.' },
    { n: 'Handstand lernen: an der Wand hochlaufen', r: [15, 30], h: 'Bauch zur Wand, nur so hoch, wie du sicher wieder herunterläufst.' },
    { n: 'Handstand mit dem Bauch zur Wand', r: [20, 45], h: 'Hände nah an die Wand, Körper lang, Bauch fest, Schultern zu den Ohren schieben.' },
    { n: 'Handstand an der Wand, Füße abwechselnd lösen', lv: 1, r: [15, 40], h: 'Einen Fuß lösen, dann den anderen. Mit den Fingern ausgleichen.' },
    { n: 'Freier Handstand: hochschwingen und halten', lv: 1, r: [20, 60], h: 'Mehrere Versuche in dieser Zeit. Kippst du über, dreh dich seitlich heraus.' }] },
  { id: 'g_crow', p: 'skill', fam: 'kraehe', u: 'sec', st: ['schulter', 'handgelenk', 'ellenbogen', 'nacken'], start: [0, 0, 1], steps: [
    { n: 'Krähe', r: [10, 30], h: 'In der Hocke Knie auf die Oberarme, langsam nach vorne lehnen. Kissen davor legen.' }, { n: 'Planche angehockt', lv: 2, r: [5, 15], h: 'Arme gestreckt, Knie an die Brust, Füße lösen.' }] },
  { id: 'g_lever', p: 'skill', fam: 'waage', eq: ['klimm'], mp: 8, u: 'sec', r: [5, 15], st: ['schulter', 'ellenbogen', 'handgelenk', 'ruecken'], h: 'An der Stange, Arme gestreckt, Knie an die Brust, Rücken waagrecht.', n: 'Front Lever angehockt' }
];
/** Übungen aus der allgemeinen Liste, die der Ganzkörper-Plan nicht nimmt: Po-Übungen und alles, was hier besser gelöst ist */
export const NO_GLUTES = new Set(['bw_abd', 'bd_bridge', 'bw_bridge', 'lh_rdl', 'kh_rdl', 'kb_dl', 'kh_lunge', 'kb_lunge', 'bw_lunge', 'kb_squat', 'kh_goblet', 'sch_squat', 'bw_squat', 'bw_calf', 'plank', 'side', 'bw_tight']);

/* ---------- Liegestütze, Klimmzüge, Überkopfdrücken: Varianten von leicht nach schwer ---------- */
// geschätztes Maximum der Variante = a + f × Bestwert. min/max = ab/bis zu welchem Bestwert, hs = erst wenn der Handstand an der Wand sitzt, t = an welchen Tagen (S schwer, M mittel, V viel)
const ARM = ['schulter', 'ellenbogen', 'handgelenk'], UP = [...ARM, 'nacken'];
export const LADDER = {
  push: [
    { id: 's_table', n: 'Liegestütze am stabilen Tisch', a: 8, f: 1.5, max: 6, t: 'MV', st: ARM, h: 'Hände erhöht, Körper bleibt gerade.' },
    { id: 's_knee', n: 'Liegestütze auf den Knien', a: 5, f: 1.4, max: 6, t: 'SV', st: [...ARM, 'knie'], h: 'Bauch fest, Brust bis kurz über den Boden.' },
    { id: 's_neg', n: 'Liegestütze langsam ablassen', a: 3, f: 1, max: 4, t: 'SM', st: ARM, h: '4 Sekunden runter, auf den Knien wieder hoch.' },
    { id: 's_push', n: 'Liegestütze', a: 0, f: 1, min: 4, t: 'SMV', st: ARM, h: 'Körper gerade wie ein Brett, Ellenbogen etwa 45 Grad.' },
    { id: 's_feet', n: 'Liegestütze mit Füßen erhöht', a: 0, f: 0.7, min: 12, t: 'SMV', st: ARM, h: 'Füße auf einem stabilen Stuhl oder Sofa, Bauch fest.' },
    { id: 's_close', n: 'Enge Liegestütze', a: 0, f: 0.65, min: 12, t: 'SV', st: ARM, h: 'Hände unter der Brust, Ellenbogen nah am Körper.' },
    { id: 's_explo', n: 'Explosive Liegestütze', a: 0, f: 0.45, min: 22, t: 'M', st: ARM, h: 'So kräftig drücken, dass die Hände kurz abheben. Weich landen.' },
    { id: 's_lean', n: 'Liegestütze mit Vorlage', a: 0, f: 0.42, min: 25, t: 'SM', st: ARM, h: 'Hände auf Bauchhöhe, Schultern weit vor die Hände. Vorstufe zur Planche.' },
    { id: 's_archer', n: 'Bogenschützen-Liegestütze', a: 0, f: 0.27, min: 28, t: 'S', uni: true, st: ARM, h: 'Hände weit, zu einer Seite absenken, der andere Arm bleibt fast gestreckt.' },
    { id: 's_one', n: 'Einarmige Liegestütze, Hand erhöht', a: 0, f: 0.18, min: 55, t: 'S', uni: true, st: ARM, h: 'Hand auf einer stabilen Bank, Füße breit, Hüfte gerade.' }],
  pull: [
    { id: 's_scap', n: 'Im Hang die Schulterblätter nach unten ziehen', a: 8, f: 1, max: 1, t: 'V', st: ARM, h: 'Arme bleiben gestreckt, nur die Schultern bewegen sich.' },
    { id: 's_pneg', n: 'Klimmzüge langsam ablassen', a: 4, f: 1, max: 2, t: 'SM', st: ARM, h: 'Mit einem Stuhl nach oben, dann 4 bis 5 Sekunden ablassen.' },
    { id: 's_pband', n: 'Klimmzüge mit Band als Hilfe', a: 3, f: 1.6, max: 5, t: 'MV', eq: ['band'], st: ARM, h: 'Band fest um die Stange, einen Fuß oder ein Knie hinein. Vorher prüfen, ob es sicher sitzt.' },
    { id: 's_pull', n: 'Klimmzüge', a: 0, f: 1, min: 1, t: 'SM', st: ARM, h: 'Ganz aushängen, ohne Schwung, Kinn über die Stange.' },
    { id: 's_chin', n: 'Klimmzüge im Untergriff', a: 0, f: 1.1, min: 1.5, t: 'V', st: ARM, h: 'Handflächen zu dir. Trainiert den Bizeps stark mit.' },
    { id: 's_wide', n: 'Breite Klimmzüge', a: 0, f: 0.8, min: 6, t: 'MV', st: ARM, h: 'Hände etwas weiter als schulterbreit, Brust Richtung Stange.' },
    { id: 's_lpull', n: 'Klimmzüge im L-Sitz', a: 0, f: 0.6, min: 7, t: 'S', st: [...ARM, 'huefte'], h: 'Beine waagrecht nach vorne, trainiert den Bauch mit.' },
    { id: 's_hpull', n: 'Explosive Klimmzüge zur Brust', a: 0, f: 0.45, min: 10, t: 'SM', st: ARM, h: 'So kräftig ziehen, dass die Stange zur Brust kommt. Vorstufe zum Muscle-up.' },
    { id: 's_parch', n: 'Bogenschützen-Klimmzüge', a: 0, f: 0.32, min: 13, t: 'S', uni: true, st: ARM, h: 'Breit greifen, zu einer Hand ziehen, der andere Arm bleibt fast gestreckt.' }],
  kopf: [
    { id: 's_pike', n: 'Liegestütze mit Hüfte oben', a: 0, f: 0.5, min: 8, t: 'SMV', st: UP, h: 'Körper wie ein umgedrehtes V, Kopf vor die Hände absenken.' },
    { id: 's_pikef', n: 'Liegestütze mit Hüfte oben, Füße erhöht', a: 0, f: 0.34, min: 20, t: 'SMV', st: UP, h: 'Füße auf einen stabilen Stuhl, Rücken möglichst senkrecht.' },
    { id: 's_hsneg', n: 'Handstand-Liegestütze langsam ablassen', a: 0, f: 0.16, min: 35, hs: true, t: 'SM', st: UP, h: 'An der Wand, Kissen unter den Kopf, 4 Sekunden ablassen, dann absteigen.' },
    { id: 's_hspu', n: 'Handstand-Liegestütze an der Wand', a: 0, f: 0.14, min: 45, hs: true, t: 'S', st: UP, h: 'Kissen unter den Kopf, kontrolliert ablassen und hochdrücken.' }],
  dips: [{ id: 's_dips', n: 'Dips', a: 0, f: 0.5, min: 12, t: 'SMV', eq: ['dips'], st: ARM, h: 'Nur so tief, dass es in der Schulter angenehm bleibt.' }]
};
const LIGHT = { S: { lo: 5, hi: 9, pct: 0.75, sets: 4, rest: 90 }, M: { lo: 8, hi: 12, pct: 0.7, sets: 3, rest: 75 }, V: { lo: 12, hi: 20, pct: 0.6, sets: 3, rest: 60 } };
const HARD = { S: { lo: 3, hi: 6, pct: 0.75, sets: 4, rest: 90 }, M: { lo: 4, hi: 8, pct: 0.65, sets: 3, rest: 90 }, V: { lo: 6, hi: 12, pct: 0.55, sets: 4, rest: 75 } };
export const DAY_TYPE = { S: 'schwer', M: 'mittel', V: 'viele Wiederholungen' };

/** Vorgabe für heute aus dem (hochgerechneten) Bestwert. ok(x) prüft Equipment, Verletzungen und schon benutzte Übungen; more = auch die Übungen zum Auswählen. */
export function prescribe(kind, type, best, ok, more) {
  const T = (kind === 'push' ? LIGHT : HARD)[type];
  const list = (more ? [...LADDER[kind], ...MORE_LADDER[kind]] : LADDER[kind]).filter(x => x.t.includes(type) && best >= (x.min ?? 0) && best < (x.max ?? Infinity) && ok(x)).map(x => ({ x, v: T.pct * (x.a + x.f * best) }));
  if (!list.length) return null;
  const miss = v => v < T.lo ? T.lo - v : v > T.hi ? v - T.hi : 0;
  const win = list.reduce((a, b) => (miss(b.v) <= miss(a.v) ? b : a)); // bei Gleichstand die schwerere Variante
  const reps = Math.min(T.hi, Math.max(1, Math.floor(win.v + 1e-6))), plus = win.v < T.hi && win.v - Math.floor(win.v + 1e-6) >= 0.5;
  return { ...win.x, reps, sets: Math.max(reps <= 2 ? 5 : 0, T.sets + (plus ? 1 : 0)), rest: T.rest };
}

/* ---------- Trainingstage: Wichtigstes zuerst, der Rest füllt die Zeit. Handstand kommt immer am Ende dazu. ---------- */
export const FULL = [
  'pull:S push:M knie:0 core:0 zugH:0 waden:0 kopf:M core:1 huefte:0 arme:0',
  'push:S pull:M knie:1 huefte:0 core:2 kopf:M zugH:1 core:3 waden:0 skill:1 arme:1',
  'pull:V push:V knie:2 core:0 dips:M huefte:0 waden:0 core:4 zugH:0 skill:0 kopf:V'
];
export const needFor = perWeek => ((+perWeek || 3) >= 4 ? 4 : 3);

/** Bestwert an einem Tag: letzter Eintrag bis dahin, { n, date } */
export function bestOn(tests, key, day) {
  let r = null;
  for (const t of tests || []) if (t[key] != null && t.date <= day && (!r || t.date > r.date)) r = { n: +t[key], date: t.date };
  return r;
}
const GAIN = { push: m => Math.min(2.5, Math.max(1, m * 0.075)), pull: m => Math.min(0.6, Math.max(0.34, m * 0.08)) };
const WINDOW = 14, BREAK = 18; // Tage: so eng müssen die Trainings liegen; ab dieser Lücke geht es zurück

/**
 * Trainingsstand vor einem Tag. logs = fertige Trainings davor (älteste zuerst), diff = Tage zwischen zwei Daten.
 * Stufe +1, sobald `need` Krafttrainings innerhalb von zwei Wochen ordentlich gemacht sind (+2, wenn alle leicht waren).
 * Mit „mittel“ bewertete Trainings halten den Stand. Sport wie Volleyball, ausgelassene oder abgebrochene Trainings zählen nicht. Lange Pause oder zweimal gescheitert: Stufe -1.
 */
export function strength(tests, logs, day, need, diff, fallback) {
  let stage = 0, run = [], fails = 0, prev = null; const at = [];
  const pause = d => { const g = prev ? diff(prev, d) : 0; if (g >= BREAK) { stage -= Math.min(3, Math.floor(g / BREAK)); run = []; fails = 0; } };
  for (const l of logs) {
    if (!l.gk) continue;
    pause(l.date); prev = l.date;
    if (l.short) continue; // Kurzversion: hält den Stand, macht den Plan aber nicht schwerer
    const sets = (l.items || []).flatMap(i => i.done || []), ratio = sets.length ? sets.filter(Boolean).length / sets.length : 0;
    run = run.filter(r => diff(r.date, l.date) < WINDOW);
    if (ratio >= 0.75 && !l.pain) { if (l.feedback !== 'mittel') run.push(l); fails = 0; }
    else if (l.feedback === 'schwer' && ++fails >= 2) { stage--; fails = 0; run = []; }
    if (run.length >= need) {
      const n = f => run.filter(r => r.feedback === f).length;
      if (n('schwer') * 2 < run.length) stage += n('leicht') === run.length ? 2 : 1; // überwiegend schwer: noch einmal gleich
      run = [];
    }
    at.push([l.date, stage]);
  }
  pause(day);
  const before = d => { let s = 0; for (const [x, v] of at) if (x < d) s = v; return s; };
  const open = run.filter(r => diff(r.date, day) < WINDOW).length, out = { stage, need, open };
  for (const k of ['push', 'pull']) {
    const b = bestOn(tests, k, day) || { n: fallback[k], date: '' }; let m = b.n;
    const up = stage - (b.date ? before(b.date) : 0);
    for (let i = 0; i < up; i++) m += GAIN[k](m);
    for (let i = 0; i > up; i--) m -= Math.min(m * 0.1, m);
    out[k] = { best: b.n, date: b.date, now: m };
  }
  return out;
}
export const levelOf = (push, pull) => (push >= 30 && pull >= 8 ? 2 : push >= 10 || pull >= 1 ? 1 : 0);

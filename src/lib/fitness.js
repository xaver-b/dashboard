// Fitness: reine Planlogik (kein DOM, kein Speicher, keine KI), damit sie sich mit `node --test` prüfen lässt.
// Alles ist deterministisch: gleicher Zustand -> gleicher Plan. Zustand (gebaut in fitness-data.js):
//   versions: [{ from, profile, sports }]  Einstellungen, gültig ab diesem Tag (Änderung = neue Version ab heute)
//   changes:  [{ id, sportId?, date?, sick?, skip?, hist: [{ at, … }] }]  Ausfälle einzelner Termine (off), einmalige Termine (data / gone), „keine Zeit“ (skip; on),
//             Krankheits-Pausen (sick; from, to oder to = null für „bis ich wieder fit bin“)
//   logs:     { 'JJJJ-MM-TT': Training }  Momentaufnahme eines begonnenen/fertigen Trainings
//   weights:  [{ date, kg }]    tests: [{ date, push?, pull? }] Bestwerte am Stück    today: 'JJJJ-MM-TT'
// profile.gk = immer Ganzkörper, gesteuert durch die Bestwerte (fitness-skills.js). Ältere Einstellungen ohne gk rechnen wie früher.
// profile.focus = Regler { brust: 0 bis 4 } (2 = normal, fehlt dann), profile.fav = ausgewählte Übungen, profile.no = nie vorschlagen.
// Jeder vergangene Tag wird nur mit dem Wissen von damals berechnet (from/at <= Tag), darum ändert sich nichts rückwirkend.
import { EX, WARM, COOL } from './fitness-exercises.js';
import { MORE_EX, MORE_LADDER } from './fitness-library.js';
import { SKILL_EX, NO_GLUTES, LADDER, FULL, DAY_TYPE, prescribe, strength, needFor, bestOn, levelOf } from './fitness-skills.js';

export const GOALS = { muskeln: 'Muskeln aufbauen', abnehmen: 'Abnehmen', zunehmen: 'Zunehmen', ausdauer: 'Ausdauer', fit: 'Fit bleiben' };
export const EQUIP = {
  kh: 'Kurzhanteln', kb: 'Kettlebell', lh: 'Langhantel', sch: 'Hantelscheiben', bank: 'Bank', klimm: 'Klimmzugstange', dips: 'Dip-Station',
  band: 'Bänder', matte: 'Matte', seil: 'Springseil', kabel: 'Kabelzug / Multistation', laufband: 'Laufband', rad: 'Fahrrad / Heimtrainer'
};
export const BANDS = { 1: 'leicht', 2: 'mittel', 3: 'stark' };
export const INJURIES = { knie: 'Knie', schulter: 'Schulter', ruecken: 'Rücken', handgelenk: 'Handgelenk', ellenbogen: 'Ellenbogen', huefte: 'Hüfte', knoechel: 'Fuß / Knöchel', nacken: 'Nacken' };
export const INTENSITY = { 1: 'locker', 2: 'normal', 3: 'anstrengend' };
/** Bewertung am Ende: Name und was der Plan daraus macht („passt“ hieß früher auch auf dem Knopf so) */
export const FEEDBACK = { leicht: 'Leicht', passt: 'Perfekt', mittel: 'Mittel', schwer: 'Schwer' };
export const EFFECT = { leicht: 'wird schwerer', passt: 'weiter wie geplant', mittel: 'bleibt gleich', schwer: 'wird leichter' };
export const DEFAULT_PROFILE = { age: null, ageAt: '', height: null, sex: '', goals: ['fit'], level: 0, perWeek: 3, days: [0, 1, 2, 3, 4, 5, 6], time: '17:00', dur: 30, inj: [], injText: '', eq: [], eqd: {} };
const PAUSE_DAYS = 18; // ab dieser Lücke wird eine Übung etwas leichter wieder aufgenommen

/* ---------- Datum (ohne util.js, weil das den Browser braucht) ---------- */
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const shiftDay = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const weekday = s => (parse(s).getDay() + 6) % 7; // Montag = 0
export const mondayOf = s => shiftDay(s, -weekday(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uniqNum = a => [...new Set((a || []).map(Number).filter(n => n > 0 && n < 1000))].sort((x, y) => x - y);

/** Zustand für die Planlogik aus den gespeicherten Dokumenten (fit_v_…, fit_c_…, fit_log_…, fit_w_…) */
export function stateFrom(docs, today) {
  const s = { versions: [], changes: [], logs: {}, weights: [], tests: [], today };
  for (const d of docs) {
    if (!d.id.startsWith('fit_')) continue;
    if (d.id.startsWith('fit_v_')) s.versions.push({ from: d.id.slice(6), profile: d.profile || {}, sports: d.sports || [] });
    else if (d.id.startsWith('fit_c_')) s.changes.push(d);
    else if (d.id.startsWith('fit_log_')) s.logs[d.id.slice(8)] = d;
    else if (d.id.startsWith('fit_w_') && d.kg > 0) s.weights.push({ date: d.id.slice(6), kg: +d.kg });
    else if (d.id.startsWith('fit_m_')) s.tests.push({ date: d.id.slice(6), ...(d.push != null ? { push: +d.push } : {}), ...(d.pull != null ? { pull: +d.pull } : {}) });
  }
  for (const l of [s.weights, s.tests]) l.sort((a, b) => (a.date < b.date ? -1 : 1));
  return s;
}

/* ---------- Einstellungen auswerten ---------- */
export function versionFor(versions, day) {
  let best = null;
  for (const v of versions || []) if (v.from <= day && (!best || v.from > best.from)) best = v;
  return best && { from: best.from, profile: { ...DEFAULT_PROFILE, ...best.profile }, sports: best.sports || [] };
}
/** Alter an einem Tag; das eingetragene Alter zählt mit den Jahren weiter. */
export function ageOn(p, day) {
  if (!p.age) return null;
  return p.age + (p.ageAt && p.ageAt < day ? Math.floor(diffDays(p.ageAt, day) / 365.25) : 0);
}
export function weightOn(weights, day) {
  let best = null;
  for (const w of weights || []) if (w.date <= day && (!best || w.date > best.date)) best = w;
  return best ? best.kg : null;
}

const INJ_WORDS = [['knie', /knie|meniskus|kreuzband/], ['schulter', /schulter/], ['ruecken', /r(ü|ue)cken|bandscheibe|kreuz(?!band)|wirbel/], ['handgelenk', /hand|finger/],
  ['ellenbogen', /ell(en)?bogen|tennisarm/], ['huefte', /h(ü|ue)ft|leiste/], ['knoechel', /kn(ö|oe)chel|sprunggelenk|fu(ß|ss)|ferse|achilles|b(ä|ae)nderriss|zeh/], ['nacken', /nacken|hals|hws/]];
/** Angeklickte Stellen + Freitext. unknown = Textteile, die keiner Körperstelle zuzuordnen sind. */
export function injuriesOf(p) {
  const areas = new Set(p.inj || []), unknown = [];
  for (const part of String(p.injText || '').split(/[,;\n]|\bund\b/)) {
    const t = part.trim().toLowerCase(); if (!t || /^(-|nein|nichts|keine?)\.?$/.test(t)) continue;
    const hit = INJ_WORDS.filter(([, re]) => re.test(t));
    if (hit.length) hit.forEach(([a]) => areas.add(a)); else unknown.push(part.trim());
  }
  return { areas, unknown };
}

/** Welche Gewichte lassen sich mit dem Equipment wirklich einstellen? (aufsteigend) */
export function loadsFor(type, p) {
  const has = k => (p.eq || []).includes(k), d = p.eqd || {};
  if (type === 'kh' || type === 'kb') return has(type) ? uniqNum(d[type]) : [];
  if (type === 'sch') return has('sch') ? uniqNum(Object.keys(d.plates || {}).filter(k => d.plates[k] > 0)) : [];
  if (type === 'band') return has('band') ? uniqNum(d.band && d.band.length ? d.band : [1]) : [];
  if (type === 'kabel') {
    if (!has('kabel')) return [];
    const k = { min: 5, max: 50, step: 5, ...d.kabel }, out = [];
    for (let v = +k.min; v <= +k.max + 1e-9 && out.length < 200 && +k.step > 0; v += +k.step) out.push(v);
    return uniqNum(out);
  }
  if (type === 'lh') {
    if (!has('lh')) return [];
    let sums = new Set([0]);
    if (has('sch')) for (const [size, count] of Object.entries(d.plates || {})) { // Scheiben nur paarweise, links und rechts gleich
      const next = new Set(sums);
      for (const s of sums) for (let n = 1; n <= Math.min(6, Math.floor(count / 2)); n++) next.add(Math.round((s + 2 * n * size) * 100) / 100);
      sums = next;
    }
    return uniqNum([...sums].map(s => s + (+d.lhBar || 20)));
  }
  return [];
}
function equipSet(p) {
  const s = new Set((p.eq || []).filter(k => k in EQUIP)), d = p.eqd || {};
  if (s.has('kh') && d.khPair !== false) s.add('kh2');
  if (s.has('kb') && d.kbPair) s.add('kb2');
  if (s.has('lh') && d.rack) s.add('rack');
  return s;
}

/* ---------- Gewichtstrend ---------- */
/** kg pro Woche aus den letzten 28 Tagen (Ausgleichsgerade); null = zu wenig Daten. */
export function weightTrend(weights, day) {
  const from = shiftDay(day, -28), pts = (weights || []).filter(w => w.date <= day && w.date >= from).map(w => [diffDays(from, w.date), w.kg]);
  if (pts.length < 3) return null;
  const xs = pts.map(p => p[0]); if (Math.max(...xs) - Math.min(...xs) < 10) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / pts.length, my = pts.reduce((a, b) => a + b[1], 0) / pts.length;
  return 7 * pts.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / pts.reduce((a, [x]) => a + (x - mx) ** 2, 0);
}
const lowBmi = age => age == null || age >= 18 ? 18.5 : ({ 17: 18, 16: 17.5, 15: 17, 14: 16.5, 13: 16 }[age] || 15.5);
const isCardioGoal = g => g.includes('ausdauer') || g.includes('abnehmen');
const isPowerGoal = g => g.includes('muskeln') || g.includes('zunehmen');

/** Bestwerte an einem Tag; fehlt einer, wird vorsichtig geschätzt */
function bests(state, p, day) {
  const l = clamp(+p.level || 0, 0, 2), g = (k, d) => { const b = bestOn(state.tests, k, day); return b ? b.n : d[l]; };
  return { push: g('push', [3, 12, 25]), pull: g('pull', [0, 1, 5]) };
}
/** Persönliche Rahmenwerte für einen Tag: wirksame Ziele, Anpassungen durch den Gewichtstrend, Hinweise. */
export function context(state, v, day) {
  const p = v.profile, age = ageOn(p, day), minor = age != null && age < 18, kg = weightOn(state.weights, day), notes = [];
  let goals = (p.goals || []).filter(g => GOALS[g]); if (!goals.length) goals = ['fit'];
  if (goals.includes('zunehmen')) goals = goals.filter(g => g !== 'abnehmen');
  const bmi = kg && p.height ? kg / (p.height / 100) ** 2 : null;
  if (goals.includes('abnehmen') && bmi && bmi < lowBmi(age)) {
    goals = goals.filter(g => g !== 'abnehmen'); if (!goals.length) goals = ['fit'];
    notes.push('Dein Gewicht ist im Verhältnis zu deiner Größe eher niedrig. Der Plan ist deshalb auf Fitbleiben statt Abnehmen eingestellt. Sprich am besten mit einer Ärztin oder einem Arzt, wenn du abnehmen möchtest.');
  }
  const tr = weightTrend(state.weights, day), pct = tr != null && kg ? tr / kg * 100 : null;
  let cardio = 0, vol = 0;
  if (pct != null) {
    if (pct < (minor ? -0.7 : -1)) { cardio = -5; notes.push('Dein Gewicht sinkt gerade schnell. Darum gibt es weniger Ausdauer. Iss genug, und wenn es so weitergeht, sprich mit jemandem darüber (Eltern, Arzt).'); }
    else if (goals.includes('abnehmen')) { if (pct > -0.1) { cardio = 5; notes.push('Dein Gewicht ist zuletzt nicht gesunken. Darum gibt es etwas mehr Ausdauer.'); } }
    else if (goals.includes('zunehmen') && pct < 0.1) { cardio = -5; vol = 1; notes.push('Dein Gewicht ist zuletzt nicht gestiegen. Darum gibt es etwas mehr Kraft und weniger Ausdauer.'); }
    else if (goals.includes('muskeln') && pct < -0.4) { cardio = -5; notes.push('Dein Gewicht sinkt etwas. Für den Muskelaufbau gibt es darum weniger Ausdauer.'); }
  }
  const { areas, unknown } = injuriesOf(p);
  if (unknown.length) notes.push(`„${unknown.join(', ')}“ kann der Plan keiner Körperstelle zuordnen. Sprünge sind darum aus. Lass alles weg, was dir nicht guttut, und frag im Zweifel vorher einen Arzt.`);
  return { p, day, age, minor, kg, goals, cardio, vol, notes, areas, noJump: unknown.length > 0 || (bmi != null && bmi >= 30), eq: equipSet(p), level: p.gk ? levelOf(bests(state, p, day).push, bests(state, p, day).pull) : clamp(+p.level || 0, 0, 2) };
}

/* ---------- Sporttermine eines Tages (mit Ausfällen und einmaligen Terminen) ---------- */
const asOf = (ch, known) => { let r = null; for (const h of ch.hist || []) if (h.at <= known && (!r || h.at >= r.at)) r = h; return r; };
/** Krankheits-Pausen, soweit am Tag `known` bekannt: [{ id, from, to }] (to = null: offen) */
export const sickPeriods = (state, known = state.today) => (state.changes || []).filter(c => c.sick).map(c => ({ id: c.id, h: asOf(c, known) }))
  .filter(x => x.h && !x.h.gone && (!x.h.to || x.h.to >= x.h.from)).map(x => ({ id: x.id, from: x.h.from, to: x.h.to || null })).sort((a, b) => (a.from < b.from ? -1 : 1));
export const sickOn = (state, day, known = state.today) => sickPeriods(state, known).find(x => x.from <= day && (!x.to || day <= x.to)) || null;
/** „Ich hatte keine Zeit“ an einem Tag: { sports: ausgefallene Termine } oder null. Das Training rückt auf einen anderen Tag der Woche, wenn es noch passt. */
export const skipOn = (state, day, known = state.today) => { const c = (state.changes || []).find(x => x.skip && x.date === day), h = c && asOf(c, known); return h && h.on ? h : null; };
/** Alle Sporttermine eines Tages, soweit am Tag `known` bekannt. Ausgefallene haben off: true. */
export function sportsOn(state, day, known = state.today) {
  const v = versionFor(state.versions, day < known ? day : known), out = [], wd = weekday(day), sick = !!sickOn(state, day, known);
  if (v) for (const s of v.sports) if ((s.days || []).includes(wd)) {
    const ch = (state.changes || []).find(x => x.sportId === s.id && x.date === day), h = ch && asOf(ch, known);
    out.push({ ...s, off: sick || !!(h && h.off), sick });
  }
  for (const ch of state.changes || []) if (!ch.sportId && !ch.sick && !ch.skip) {
    const h = asOf(ch, known);
    if (h && !h.gone && h.data && h.data.date === day) {
      const off = sick && h.at < day; // vorher geplant und dann krank: fällt aus; nachher eingetragen: hat stattgefunden
      out.push({ ...h.data, id: ch.id, once: true, off, sick: off });
    }
  }
  return out.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
}
const counts = s => s.counts !== false;
const isHard = s => (+s.load || 2) > 1;

/* ---------- Woche: welche Tage, welche Trainingsart ---------- */
const CONFLICT = { GK: ['GK', 'OK', 'UK'], OK: ['GK', 'OK'], UK: ['GK', 'UK'], AUS: [], MOB: [] };
const KIND_NAME = { GK: 'Ganzkörper', OK: 'Oberkörper', UK: 'Beine und Rumpf', AUS: 'Ausdauer', MOB: 'Rumpf und Beweglichkeit' };
const TEMPLATES = {
  kraft: { 1: ['GK'], 2: ['GK', 'GK'], 3: ['GK', 'GK', 'GK'], 4: ['OK', 'UK', 'OK', 'UK'], 5: ['OK', 'UK', 'MOB', 'OK', 'UK'], 6: ['OK', 'UK', 'MOB', 'OK', 'UK', 'AUS'] },
  ausdauer: { 1: ['GK'], 2: ['GK', 'GK'], 3: ['GK', 'AUS', 'GK'], 4: ['GK', 'AUS', 'GK', 'AUS'], 5: ['GK', 'AUS', 'GK', 'AUS', 'MOB'], 6: ['OK', 'AUS', 'UK', 'MOB', 'GK', 'AUS'] },
  fit: { 1: ['GK'], 2: ['GK', 'GK'], 3: ['GK', 'AUS', 'GK'], 4: ['GK', 'AUS', 'GK', 'MOB'], 5: ['OK', 'UK', 'AUS', 'GK', 'MOB'], 6: ['OK', 'UK', 'AUS', 'OK', 'UK', 'MOB'] },
  // Ausweichplan, wenn Trainingstage direkt nebeneinander liegen
  split: { 1: ['GK'], 2: ['OK', 'UK'], 3: ['OK', 'UK', 'AUS'], 4: ['OK', 'UK', 'OK', 'UK'], 5: ['OK', 'UK', 'MOB', 'OK', 'UK'], 6: ['OK', 'UK', 'MOB', 'OK', 'UK', 'MOB'] }
};
const templateOf = g => isPowerGoal(g) && !isCardioGoal(g) ? 'kraft' : isCardioGoal(g) && !isPowerGoal(g) ? 'ausdauer' : 'fit';

function permutations(a, len = a.length) {
  if (!len) return [[]];
  const out = [];
  a.forEach((x, i) => { if (a.indexOf(x) === i) for (const r of permutations([...a.slice(0, i), ...a.slice(i + 1)], len - 1)) out.push([x, ...r]); });
  return out;
}
/** Wochenziel; Krankheitstage senken es anteilig, damit danach nichts nachgeholt werden muss. */
function weekTarget(state, mon, known, N) {
  let sick = 0; for (let i = 0; i < 7; i++) if (sickOn(state, shiftDay(mon, i), known)) sick++;
  return sick ? Math.min(N, Math.round(N * (7 - sick) / 7)) : N;
}
const mostWithGap = days => { let n = 0, last = -9; for (const d of days) if (d - last > 1) { n++; last = d; } return n; };

/**
 * Plan einer Woche. „N-mal pro Woche“ zählt alles zusammen: fertige Trainings, Sporttermine (die zählen) und neue Trainings.
 * start = erster Tag, der noch verplant werden darf; known = Wissensstand. Passt nicht alles, gibt es weniger statt gestapelter Trainings.
 */
function planWeek(state, mon, start, known) {
  const memo = state._weeks || (state._weeks = new Map()), key = `${mon}|${start}|${known}`;
  if (memo.has(key)) return memo.get(key);
  const v = versionFor(state.versions, known);
  if (!v) { memo.set(key, null); return null; }
  const p = v.profile, goals = context(state, v, known).goals, N = clamp(+p.perWeek || 3, 1, 6), logs = state.logs || {};
  const W = Array.from({ length: 7 }, (_, i) => {
    const day = shiftDay(mon, i), sports = sportsOn(state, day, known).filter(s => !s.off), sick = !!sickOn(state, day, known), skip = !!skipOn(state, day, known), log = day <= known ? logs[day] : null;
    const fixed = log && (log.status === 'fertig' || day === start && !sick && !skip) ? log : null; // heute begonnenes Training bleibt stehen
    return { i, day, sports, sick, skip, fixed, sport: Math.max(0, ...sports.map(s => +s.load || 2)), hard: sports.some(isHard) };
  });
  const fixed = W.filter(d => d.fixed), sportN = W.reduce((a, d) => a + d.sports.filter(counts).length, 0);
  const goal = weekTarget(state, mon, known, N), rest = Math.max(0, goal - fixed.length - sportN);
  const usable = W.filter(d => (p.days || []).includes(d.i) && !d.sports.length);
  const free = usable.filter(d => d.day >= start && !d.fixed && !d.sick && !d.skip).map(d => d.i);

  // Regeln gegen Stapeln
  const maxRun = N <= 4 ? 2 : N === 5 ? 3 : 6, maxLoad = p.gk || +p.level ? 6 : 5;
  // Ganzkörper braucht einen Tag Pause dazwischen, auch bei vielen Einheiten
  const pairOk = p.gk ? mostWithGap(usable.map(d => d.i)) < Math.min(3, N - sportN) : N >= 4 || mostWithGap(usable.map(d => d.i)) < N - sportN; // Folgetage nur, wenn es sonst grundsätzlich nicht geht
  const before = n => { const day = shiftDay(mon, -n), l = logs[day]; return { train: !!(l && l.status === 'fertig' && day < known), hard: sportsOn(state, day, known).some(s => !s.off && isHard(s)) }; };
  const prev = [1, 2, 3, 4, 5, 6].map(before);
  const trainAt = (i, pick) => i < 0 ? (prev[-i - 1] || {}).train : i < 7 && (!!W[i].fixed || pick.includes(i));
  const loadAt = (i, pick) => i < 0 ? !!prev[-i - 1] && (prev[-i - 1].train || prev[-i - 1].hard) : i < 7 && (W[i].hard || trainAt(i, pick));
  const allowed = pick => {
    if (W.filter(d => loadAt(d.i, pick)).length > maxLoad) return false;
    return pick.every(d => {
      if (!pairOk && (trainAt(d - 1, pick) || trainAt(d + 1, pick))) return false;
      let run = 1; for (let i = d - 1; loadAt(i, pick); i--) run++; for (let i = d + 1; loadAt(i, pick); i++) run++;
      return run <= maxRun;
    });
  };
  const dayCost = pick => {
    const all = W.filter(d => d.fixed || d.sports.some(counts) || pick.includes(d.i)).map(d => d.i); let c = 0;
    all.forEach((d, i) => { c += (((all[(i + 1) % all.length] - d + 7) % 7 || 7) - 7 / all.length) ** 2 * 0.3; });
    for (const d of all) if (trainAt(d, pick)) { if (trainAt((d + 1) % 7, pick)) c += 6; c += W[(d + 1) % 7].sport + W[(d + 6) % 7].sport; }
    return c;
  };
  let pick = [];
  for (let n = Math.min(rest, free.length); n > 0; n--) {
    let best = null, cost = Infinity;
    for (let mask = 1; mask < 1 << free.length; mask++) {
      const t = free.filter((_, i) => mask >> i & 1); if (t.length !== n || !allowed(t)) continue;
      const c = dayCost(t); if (c < cost - 1e-9) { cost = c; best = t; }
    }
    if (best) { pick = best; break; }
  }

  // Trainingsarten: gleiche Muskeln nicht an Folgetagen, Beine möglichst nicht direkt vor/nach Sport
  const days = Array(7).fill(null), size = clamp(fixed.length + pick.length, 1, 6);
  if (pick.length) {
    let win = null, winCost = Infinity;
    (p.gk ? ['gk'] : [templateOf(goals), 'split']).forEach((tpl, t) => {
      const pool = p.gk ? Array(size).fill('GK') : [...TEMPLATES[tpl][size]]; let base = t * 3;
      for (const d of fixed) { const i = pool.indexOf(d.fixed.kind); if (i >= 0) pool.splice(i, 1); else base += 4; }
      for (const kinds of permutations(pool, Math.min(pick.length, pool.length))) {
        const at = {}; fixed.forEach(d => { at[d.i] = d.fixed.kind; }); pick.forEach((d, i) => { at[d] = kinds[i] || 'MOB'; });
        let c = base;
        for (const d of Object.keys(at).map(Number)) {
          const k = at[d], nx = at[(d + 1) % 7];
          if (nx) c += (CONFLICT[k] || []).includes(nx) ? 8 : k === 'AUS' && nx === 'AUS' ? 2 : 0;
          c += (W[(d + 1) % 7].sport + W[(d + 6) % 7].sport) * ({ UK: 1.5, AUS: 0.6, GK: 0.5 }[k] || 0);
        }
        if (c < winCost - 1e-9) { winCost = c; win = at; }
      }
    });
    const seen = {}, all = Object.values(win);
    for (const d of fixed) seen[d.fixed.kind] = (seen[d.fixed.kind] || 0) + 1;
    for (const d of pick) {
      const kind = win[d], variant = seen[kind] || 0; seen[kind] = variant + 1;
      days[d] = { kind, variant, title: KIND_NAME[kind] + (all.filter(k => k === kind).length > 1 ? ' ' + 'ABCDEF'[variant] : '') };
    }
  }
  const total = fixed.length + sportN + pick.length, hints = [];
  if (goal < N) hints.push('Wegen deiner Pause gibt es diese Woche weniger Einheiten. Du musst nichts nachholen.');
  else if (total < N) hints.push(start > mon || v.from > mon
    ? `Diese Woche passen noch ${total} von ${N} Einheiten. Lieber ein Pausentag mehr als alles auf einmal.`
    : `Mit deinen Tagen passen ${total} von ${N} Einheiten in die Woche, damit genug Pausen bleiben.`);
  else if (sportN && !pick.length && !fixed.length) hints.push('Deine Sporttermine reichen diese Woche schon für dein Ziel.');
  const res = { days, hints, total, target: goal };
  memo.set(key, res);
  return res;
}
function planFor(state, day) {
  const mon = mondayOf(day), t = state.today;
  if (day < t) return planWeek(state, mon, day, day);            // Vergangenheit: Plan, wie er an dem Tag war
  return planWeek(state, mon, mon <= t ? t : mon, t);            // ab heute: Rest der Woche neu verteilt
}

/* ---------- Übungen auswählen ---------- */
const okArea = (x, areas) => !(x.st || []).some(a => areas.has(a));
function startLoad(ex, loads, c) {
  const f = [0.7, 1, 1.3][c.level] * (c.age == null ? 0.85 : c.age < 16 ? 0.7 : c.age < 18 ? 0.85 : c.age >= 60 ? 0.7 : 1) * (c.p.sex === 'w' ? 0.75 : 1);
  const target = ex.load === 'band' ? 1 : (c.kg || 60) * ex.f * f;
  const kg = [...loads].reverse().find(x => x <= target) ?? loads[0];
  return { kg, heavy: ex.load !== 'band' && kg > target * 1.7, tiny: ex.load !== 'band' && loads[loads.length - 1] < target * 0.4 };
}
const GK_POOL = [...SKILL_EX, ...EX.filter(x => !NO_GLUTES.has(x.id))], MORE = new Set(MORE_EX.map(x => x.id));
const poolOf = (p, more) => !p.gk ? EX : more ? [...GK_POOL, ...MORE_EX] : GK_POOL;

/* ---------- Muskelgruppen: Regler und Übungsliste ---------- */
export const MUSCLES = { brust: 'Brust', ruecken: 'Rücken', schulter: 'Schultern', bizeps: 'Bizeps', trizeps: 'Trizeps', bauch: 'Bauch', beine: 'Beine', waden: 'Waden' };
export const FOCUS = ['Aus', 'Wenig', 'Normal', 'Mehr', 'Viel'];
const BY_P = { knie: 'beine', huefte: 'beine', waden: 'waden', core: 'bauch', druckH: 'brust', push: 'brust', dips: 'brust', zugH: 'ruecken', zugV: 'ruecken', pull: 'ruecken', druckV: 'schulter', kopf: 'schulter', skill: 'koennen', intervall: 'ausdauer' };
const muscleOf = x => x.m || (x.p === 'arme' ? (x.fam === 'tri' ? 'trizeps' : 'bizeps') : BY_P[x.p]);
/** Alle auswählbaren Übungen. ladder = Vorgabe kommt aus dem Bestwert. Ohne das, was im Ganzkörper-Plan doppelt wäre, und ohne Dehnen und Ausdauer am Stück. */
const TWICE = new Set(['bw_push', 'pull', 'dips', 'bw_pike', 'kb_swing']);
const CATALOG = new Map([...['push', 'pull', 'kopf', 'dips'].flatMap(k => [...LADDER[k], ...MORE_LADDER[k]].map(x => ({ ...x, p: k, ladder: true }))),
  ...poolOf({ gk: true }, true).filter(x => !TWICE.has(x.id) && x.p !== 'mob' && x.p !== 'cardio')].map(x => [x.id, { x, m: muscleOf(x) }]));
const M_BY_ID = new Map([...SKILL_EX, ...EX].map(x => [x.id, muscleOf(x)]));
export const muscleById = id => CATALOG.get(id)?.m || M_BY_ID.get(id) || '';
/** Regler-Stellungen; null = alles gleich, der Plan bleibt wie ohne Regler */
export function focusOf(p) {
  const w = Object.fromEntries(Object.keys(MUSCLES).map(k => [k, clamp(Math.round(p.focus?.[k] ?? 2), 0, 4)]));
  return new Set(Object.values(w)).size > 1 ? w : null;
}
/** Liste für die Einstellungen: [{ id, name, hint, steps, m, eq, why }], why = warum sie gerade nicht geht ('' = geht) */
export function exerciseList(state, profile, day = state.today) {
  const c = context(state, { profile: { ...DEFAULT_PROFILE, ...profile, gk: true }, sports: [] }, day), st = standing(state, day), b = bests(state, c.p, day), best = { push: st ? st.push.now : b.push, pull: st ? st.pull.now : b.pull };
  const LONG = { kh2: 'zwei Kurzhanteln', kb2: 'zwei Kettlebells', rack: 'Ablage' }, need = x => [...new Set([...(x.eq || []), ...(x.steps?.[0].eq || [])])].filter((k, _, a) => !a.includes(k + '2')), nameOf = k => LONG[k] || EQUIP[k];
  return [...CATALOG.values()].map(({ x, m }) => {
    const lack = need(x).filter(k => !c.eq.has(k)), hurt = (x.st || []).find(a => c.areas.has(a)), n = x.p === 'pull' ? best.pull : best.push, unit = x.p === 'pull' ? 'Klimmzügen' : 'Liegestützen';
    let why = lack.length || x.ladder && x.p === 'pull' && !c.eq.has('klimm') ? `Dir fehlt: ${(lack.length ? lack : ['klimm']).map(nameOf).join(', ')}` : hurt ? `Belastet: ${INJURIES[hurt]}` : '';
    if (!why && x.ladder) why = n < (x.min ?? 0) ? `Ab etwa ${Math.ceil(x.min)} ${unit} am Stück` : n >= (x.max ?? Infinity) ? 'Für dich schon zu leicht' : x.hs && !handstandOk(state, day) ? 'Erst, wenn der Handstand an der Wand sitzt' : '';
    else if (!why) why = (x.lv || 0) > c.level ? 'Noch zu schwer' : (x.mp || 0) > best.pull ? `Ab etwa ${x.mp} Klimmzügen am Stück` : x.load && startLoad(x, loadsFor(x.load, c.p), c).heavy ? 'Deine Gewichte sind dafür zu schwer' : '';
    return { id: x.id, name: x.n || x.steps[0].n, hint: x.h || x.steps?.[0].h || '', steps: (x.steps || []).map(s => s.n), m, eq: need(x).map(nameOf), why };
  });
}
const handstandOk = (state, day) => (doneBefore(state, day).flatMap(l => l.items || []).find(e => e.id === 'g_hs')?.step || 0) >= 3;
export const exerciseName = id => { const x = CATALOG.get(id)?.x || [...SKILL_EX, ...EX].find(e => e.id === id); return x ? x.n || x.steps?.[0].n || id : id; };
/** Übungen, die man nicht mehr vorgeschlagen haben will (profile.no) */
const banned = (p, id) => (p.no || []).includes(id);
/** only = genau diese Übung, m = nur diese Muskelgruppe, more = auch die Übungen zum Auswählen */
function pickExercise(pattern, variant, c, used, known, indoor, { only, m, more } = {}) {
  const pool = poolOf(c.p, more || only);
  const base = pool.filter(x => x.p === pattern && (only ? x.id === only : !banned(c.p, x.id)) && (!m || muscleOf(x) === m) && (x.mp || 0) <= (c.pull || 0) && !used.has(x.id) && (x.lv || 0) <= c.level && okArea(x, c.areas) && !(x.jump && c.noJump) && !(x.out && indoor)
    && (x.eq || []).every(k => c.eq.has(k)) && !(x.load === 'lh' && c.age != null && c.age < 14));
  const fits = strict => base.filter(x => {
    if (!x.load) return true;
    const L = loadsFor(x.load, c.p); if (!L.length) return false;
    if (known(x.id)) return true;
    const s = startLoad(x, L, c); return !s.heavy && !(strict && s.tiny);
  });
  let list = fits(true); if (!list.length) list = fits(false);
  if (!list.length) return null;
  const fams = [...new Set(list.map(x => x.fam || pattern))], fam = fams[variant % fams.length];
  return list.find(x => (x.fam || pattern) === fam);
}

/* ---------- Steigern / Reduzieren ---------- */
const INC = { wdh: 1, sec: 5, min: 1 }, MANY = { wdh: 'Wiederholungen', sec: 'Sekunden', min: 'Minuten' }, ONE = { wdh: 'Wiederholung', sec: 'Sekunde', min: 'Minute' };
export const loadText = (load, kg) => load === 'band' ? `Band ${BANDS[kg] || kg}` : `${String(kg).replace('.', ',')} kg`;
// Stufen, wenn es kein höheres Gewicht (mehr) gibt: mehr Sätze -> langsamer -> halten -> kürzere Pausen
const TIERS = { 1: 'ein Satz mehr', 2: 'langsamer ablassen (3 Sekunden)', 3: 'zusätzlich am schwersten Punkt 2 Sekunden halten', 4: 'kürzere Pausen' };
const tiersOf = u => u === 'wdh' ? [0, 1, 2, 3, 4] : u === 'sec' ? [0, 1, 4] : [0];
const stepOf = (ex, i) => ex.steps ? ex.steps[i] : ex;
const stepOk = (ex, i, c, plus = 1) => { const s = ex.steps[i]; return !!s && (s.lv || 0) <= c.level + plus && (s.eq || []).every(k => c.eq.has(k)); };
function rangeOf(ex, step, c, hiMin) {
  const s = stepOf(ex, step), u = s.u || ex.u || 'wdh', power = isPowerGoal(c.goals), cardio = isCardioGoal(c.goals);
  let r = s.r || ex.r || (cardio && !power ? [12, 18] : power && !cardio && !c.minor ? [8, 12] : [10, 15]);
  if (u === 'min' && hiMin) r = [Math.min(r[0], hiMin), Math.min(r[1], hiMin)];
  return { lo: r[0], hi: r[1], u };
}
/** Ganz geschaffte Sätze: abgehakt und nicht weniger Wiederholungen als vorgegeben. got[i] = eingetragene Zahl, sonst null */
export const fullSets = e => (e.done || []).filter((d, i) => d && (e.got?.[i] == null || e.got[i] >= e.reps)).length;
/** Nächste Vorgabe aus dem letzten fertigen Training (entry) und der Rückmeldung. */
export function progress(ex, entry, { feedback, pain, gentle, gap = 0 }, c, hiMin) {
  const loads = ex.load ? loadsFor(ex.load, c.p) : null, near = kg => [...loads].reverse().find(x => x <= kg) ?? loads[0];
  let step = clamp(entry.step || 0, 0, (ex.steps || [0]).length - 1), kg = loads ? near(entry.kg ?? 0) : null, bonus = entry.bonus || 0, tier = entry.tier || 0;
  while (step > 0 && !stepOk(ex, step, c)) step--;
  const { lo, hi, u } = rangeOf(ex, step, c, hiMin), inc = INC[u], T = tiersOf(u);
  if (!T.includes(tier)) tier = 0;
  const next = loads ? loads.find(x => x > kg) : null;
  // Großer Sprung zur nächsten Gewichtsstufe oder gar keine mehr: erst mehr Wiederholungen
  const wide = u === 'wdh' && loads && (!next || ex.load === 'band' || next / kg > 1.25), lim = wide ? Math.min(Math.max(hi, 20), hi + 4) : hi;
  let reps = clamp((entry.reps || lo) - (entry.adj || 0), lo, lim);
  const done = entry.done || [], total = done.length || entry.sets || 1, ok = fullSets(entry), ratio = ok / total;
  if (ok === total && feedback !== 'schwer' && feedback !== 'mittel' && done.every((_, i) => entry.got?.[i] >= entry.reps + 2 * inc)) feedback = 'leicht'; // deutlich mehr geschafft als verlangt
  const out = (dir, why) => ({ step, kg, reps, bonus, tier, dir, why });
  const mid = r => Math.max(r.lo, Math.round((r.lo + r.hi) / 2 / INC[r.u]) * INC[r.u]);
  const down = why => {
    if (reps > lo) { reps = Math.max(lo, reps - 2 * inc); return out('down', `${why}: weniger ${MANY[u]}.`); }
    if (tier) { tier = T[T.indexOf(tier) - 1]; reps = mid({ lo, hi, u }); return out('down', `${why}: eine Stufe leichter.`); }
    const prev = loads ? [...loads].reverse().find(x => x < kg) : null;
    if (prev) { kg = prev; reps = mid({ lo, hi, u }); return out('down', `${why}: weniger Gewicht (${loadText(ex.load, kg)}).`); }
    if (step > 0) { step--; reps = mid(rangeOf(ex, step, c, hiMin)); return out('down', `${why}: leichtere Variante.`); }
    if (u === 'min') return out('hold', `${why}: ganz locker angehen.`);
    bonus = -1; return out('down', `${why}: ein Satz weniger.`);
  };
  if (gap >= PAUSE_DAYS) return down('Länger nicht gemacht');
  if (!done.some(Boolean) && feedback !== 'schwer') return out('hold', 'Bleibt gleich, weil du die Übung letztes Mal ausgelassen hast.');
  if (ratio < 1 && (feedback === 'schwer' || ratio < 0.5)) return down(`Letztes Mal ${ok} von ${total} Sätzen geschafft`);
  if (pain) return out('hold', 'Bleibt gleich, weil dir letztes Mal etwas wehgetan hat.');
  if (gentle) return out('hold', 'Bleibt gleich, weil du gerade erst wieder fit bist.');
  if (ratio < 1) return out('hold', `Bleibt gleich, bis du alle Sätze schaffst (${ok} von ${total}).`);
  if (feedback === 'schwer') {
    if (reps > lo) { reps = Math.max(lo, reps - inc); return out('down', 'Etwas weniger, weil es letztes Mal schwer war.'); }
    return out('hold', 'Bleibt gleich, weil es letztes Mal schwer war.');
  }
  if (feedback === 'mittel') return out('hold', 'Bleibt gleich, weil es letztes Mal mittel war.');
  const good = feedback === 'leicht' ? 'letztes Mal war es leicht' : 'letztes Mal alles geschafft';
  if (bonus < 0) { bonus = 0; return out('up', `Wieder ein Satz mehr, ${good}.`); }
  if (reps < lim) { const old = reps; reps = Math.min(lim, reps + inc * (feedback === 'leicht' ? 2 : 1)); return out('up', `+${reps - old} ${(reps - old === 1 ? ONE : MANY)[u]}, ${good}.`); }
  if (next) { const old = kg; kg = next; reps = lo; tier = 0; return out('up', `Mehr Gewicht: ${loadText(ex.load, old)} → ${loadText(ex.load, kg)}, ${good}.`); }
  const more = ex.steps && stepOk(ex, step + 1, c), t = T[T.indexOf(tier) + 1];
  if (more && (!loads || tier >= 2 || t == null)) { step++; tier = 0; reps = rangeOf(ex, step, c, hiMin).lo; return out('up', `Schwerere Variante, ${good}.`); }
  if (t != null) { tier = t; reps = lo; return out('up', `${loads ? 'Mehr Gewicht hast du nicht, darum' : 'Jetzt'} ${TIERS[t]}, ${good}.`); }
  return out('hold', 'Stark, du bist hier am oberen Ende. So bleibt es.');
}

/* ---------- Ein Training zusammenstellen ---------- */
const SLOTS = {
  GK: ['knie:0 druckH:0 zugH:0 huefte:0 core:0 druckV:0 waden:0 arme:0', 'zugV:0 huefte:1 druckV:0 knie:1 core:1 druckH:1 arme:0', 'knie:0 zugH:1 druckH:0 core:2 huefte:0 arme:1'],
  OK: ['druckH:0 zugH:0 druckV:0 zugV:0 arme:0 core:0', 'zugV:0 druckH:1 zugH:1 druckV:1 arme:1 core:1'],
  UK: ['knie:0 huefte:0 knie:1 core:0 waden:0 core:1', 'huefte:1 knie:1 huefte:0 core:1 waden:0 core:2'],
  AUS: ['cardio:0 intervall:0 core:0 intervall:1 core:1 intervall:2', 'cardio:0 intervall:1 core:1 intervall:2 core:2 intervall:0'],
  MOB: ['core:0 core:1 mob:0 mob:1 mob:2 mob:3 mob:4 mob:5 mob:6', 'core:1 core:2 mob:2 mob:3 mob:4 mob:5 mob:6 mob:0']
};
const LEGS = ['knie', 'huefte', 'waden', 'cardio', 'intervall'];
const REST = { skill: 45, mob: 15, intervall: 30, core: 40, cardio: 60 };
const WARM_SEC = 300, COOL_SEC = 180;
/** Geschätzte Dauer eines Satzes mit Pause, in Sekunden */
export function setSec(it) {
  const work = it.unit === 'min' ? it.reps * 60 : it.unit === 'sec' ? it.reps : it.reps * (it.tier >= 2 ? 5 : 3);
  return work * (it.uni ? 2 : 1) + it.rest;
}
const itemSec = it => it.sets * setSec(it);
export const estimateMin = (items, extra = WARM_SEC + COOL_SEC) => Math.round((extra + items.reduce((a, i) => a + itemSec(i), 0)) / 60);

/** Fertige Trainings vor dem Tag, neueste zuerst */
const doneBefore = (state, day) => Object.keys(state.logs || {}).filter(d => d < day && state.logs[d].status === 'fertig').sort().reverse().map(d => ({ ...state.logs[d], date: d }));

/**
 * Plätze eines Trainingstages nach Reglern und ausgewählten Übungen ordnen: [{ pat, variant, i, w, m, any }], Wichtigstes zuerst.
 * i = Platz in der üblichen Reihenfolge (negativ = nur, wenn eine ausgewählte Übung passt), w = Regler, m = feste Muskelgruppe, any = jede ausgewählte Übung dieser Gruppe passt
 */
const MOST_SETS = { brust: 8, ruecken: 12, beine: 10, bauch: 10 };
const EXTRA = { brust: 'push:V', ruecken: 'zugH:1', schulter: 'kopf:V', bizeps: 'arme:0', trizeps: 'arme:1', bauch: 'core:2', beine: 'knie:1', waden: 'waden:1' };
const SERVES = { push: ['push', 'dips', 'druckH'], dips: ['push', 'dips', 'druckH'], pull: ['pull', 'zugV'], kopf: ['kopf', 'druckV'] };
/** Passt die ausgewählte Übung auf diesen Platz? */
const serves = (f, x) => x.m || x.any ? f.m === (x.m || x.any) : (SERVES[x.pat] || [x.pat]).includes(f.x.p);
function weigh(plain, W, favs, age) {
  const w = m => W && W[m] != null ? W[m] : 2, arm = v => v === '1' ? 'trizeps' : 'bizeps';
  let L = plain.map(([pat, variant], i) => { const m = pat === 'arme' ? arm(variant) : BY_P[pat]; return { pat, variant, i, g: m, w: w(m), ...(W && pat === 'arme' ? { m } : {}) }; }).filter(x => x.w > 0);
  if (W) for (const g of Object.keys(MUSCLES)) {
    const own = L.filter(x => x.g === g);
    if (W[g] === 1) { L = L.filter(x => x.g !== g || x === own[0]); if (own[0]) own[0].any = g; } // wenig: höchstens eine Übung
    const [pat, variant] = EXTRA[g].split(':');
    for (let n = own.length; n < W[g] - 2; n++) L.push({ pat, variant, i: own.length ? own[own.length - 1].i + 0.5 : 5.5, g, w: W[g], ...(pat === 'arme' ? { m: g } : {}) });
  }
  // Ausgewählte Übungen, für die es heute keinen Platz gäbe
  const has = f => L.some(x => serves(f, x));
  for (const f of favs) if (w(f.m) > 0 && !has(f)) L.push({ pat: f.x.p, variant: f.x.ladder ? 'M' : '0', i: -6.5, g: f.m, w: w(f.m), ...(f.m in MUSCLES ? { m: f.m } : {}) });
  const mine = x => Math.max(0, ...favs.filter(f => serves(f, x)).map(f => 4 + age(f))); // wer lange nicht dran war, rückt vor
  const first = x => x.w > 2 && L.find(y => y.g === x.g) === x; // mehr und viel: mindestens eine Übung kommt sicher dran
  return L.map(x => ({ ...x, score: Math.min(Math.abs(x.i) - (x.w > 2 ? (x.w - 2) * 3 : 0) - mine(x), first(x) ? 1.5 : 99) })).sort((a, b) => a.score - b.score || Math.abs(a.i) - Math.abs(b.i));
}

/** o.short = Kurzversion mit 15 Minuten, o.swap = { items, i }: liefert statt des Trainings die Übungen, gegen die man items[i] tauschen kann */
function buildTraining(state, c, slot, o = {}) {
  const { day, p } = c, logs = doneBefore(state, day), known = day < state.today ? day : state.today, notes = [...c.notes];
  const dur = o.short ? 15 : clamp(+p.dur || 30, 15, 120), extra = o.short ? 180 : WARM_SEC + COOL_SEC, budget = dur * 60 * 1.05;
  const last = key => { for (const l of logs) { const e = (l.items || []).find(x => x.key === key); if (e) return { e, l }; } return null; };
  // Sport gestern/morgen: Beine schonen, keine Sprünge
  const near = [[-1, 'Gestern war'], [1, 'Morgen ist']].map(([o, w]) => { const s = sportsOn(state, shiftDay(day, o), known).find(x => !x.off && isHard(x)); return s && `${w} ${s.name}`; }).filter(Boolean);
  const legKind = slot.kind !== 'OK' && slot.kind !== 'MOB';
  if (near.length && legKind) notes.push(`${near.join(', ')}. Darum heute weniger für die Beine und keine Sprünge.`);
  let less = 0;
  if (logs.length > 1 && logs[0].feedback === 'schwer' && logs[1].feedback === 'schwer') { less = 1; notes.push('Die letzten zwei Trainings waren schwer. Darum heute überall weniger Sätze.'); }
  else if (logs[0] && logs[0].date === shiftDay(day, -1) && (CONFLICT[slot.kind] || []).includes(logs[0].kind)) { less = 1; notes.push('Du hast gestern schon ähnliche Muskeln trainiert. Darum heute weniger Sätze.'); }
  // Sanfter Wiedereinstieg nach einer Krankheits-Pause: 1 bis 3 leichtere Trainings, je nach Länge
  const ill = sickPeriods(state, known).filter(x => x.to && x.to < day).pop(), illDays = ill ? diffDays(ill.from, ill.to) + 1 : 0;
  const gentle = illDays > 0 && diffDays(ill.to, day) <= 28 && logs.filter(l => l.date > ill.to).length < (illDays <= 2 ? 1 : illDays < 7 ? 2 : 3);
  if (gentle) { less = 1; notes.unshift('Du hattest eine Pause, weil es dir nicht gut ging. Darum fängst du sanft wieder an: weniger Sätze, keine Sprünge. Trainiere erst, wenn du dich wieder ganz gesund fühlst.'); }
  if (logs[0] && logs[0].pain) notes.push('Letztes Mal hat dir etwas wehgetan. Es wird nichts gesteigert. Tut es noch weh, mach Pause und trag die Stelle in den Einstellungen ein.');

  // Bewertung vom letzten Training: gilt gleich für das nächste, auch wenn andere Übungen dran sind. Die Kurzversion macht nichts schwerer.
  const was = logs[0], fresh = was && !less && !o.short && diffDays(was.date, known) <= 10;
  const nudge = fresh && was.feedback === 'leicht' && !was.short && !was.pain ? 1 : fresh && was.feedback === 'schwer' ? -1 : 0;
  if (nudge) notes.push(nudge > 0 ? 'Dein letztes Training war leicht. Darum ist es heute etwas schwerer.' : 'Dein letztes Training war schwer. Darum ist es heute etwas leichter.');
  const memo = new Map(), keep = (it, L, max = Infinity) => { memo.set(it, [L, max]); return it; };
  /** Schwer, aber alles geschafft: erst einmal gleich lassen, weniger wird es am Ende über nudged */
  const rated = L => nudge < 0 && L.l === was && fullSets(L.e) === (L.e.done || []).length ? 'mittel' : L.l.feedback;
  const nudged = it => { // erst ganz am Ende, damit die Zahl der Sätze gleich bleibt
    const [L, max] = memo.get(it) || []; if (!nudge || L && L.l === was && (nudge < 0 ? it.dir === 'down' : !S)) return it; // diese Übung ist schon über ihre eigene Steigerung angepasst
    const by = nudge * (it.unit === 'sec' ? (it.reps >= 15 ? 5 : 2) : 1), reps = it.reps + by;
    if (reps < (it.unit === 'min' ? 5 : 1) || reps > max) return it;
    return { ...it, reps, adj: it.adj + by, ...(it.dir === 'down' || it.dir === 'up' && nudge > 0 ? {} : { dir: nudge > 0 ? 'up' : 'down', why: `Ein bisschen ${nudge > 0 ? 'mehr' : 'weniger'} als geplant, weil dein letztes Training ${nudge > 0 ? 'leicht' : 'schwer'} war.` }) };
  };

  // Ganzkörper nach Können: Stand aus Bestwerten und wirklich gemachten Krafttrainings
  const S = p.gk ? strength(state.tests, [...logs].reverse(), day, needFor(p.perWeek), diffDays, bests(state, p, day)) : null;
  if (S && S.push.date && diffDays(S.push.date < S.pull.date ? S.push.date : S.pull.date, day) >= 28) notes.push('Dein letzter Test ist über 4 Wochen her. Trag unter „Veränderungen“ neue Bestwerte ein, dann passt der Plan wieder genau.');
  const cc = { ...c, pull: S ? S.pull.now : 0, noJump: c.noJump || near.length > 0 || gentle, cardio: gentle ? Math.min(c.cardio, -5) : c.cardio }, used = new Set(), items = [];
  const make = (pattern, variant, { fin = false, hiMin, only, m, more } = {}) => {
    const keyOf = id => fin ? id + ':fin' : id;
    const ex = pickExercise(pattern, variant, cc, used, id => last(keyOf(id)), fin, { only, m, more }); if (!ex) return null;
    used.add(ex.id);
    const L = last(keyOf(ex.id)); let st;
    if (L) {
      const how = { feedback: rated(L), pain: L.l.pain, gentle, gap: diffDays(L.l.date, known) };
      st = progress(ex, L.e, how, cc, hiMin);
      if (S && st.dir === 'up' && S.stage <= (L.e.stage ?? -99)) st = { ...progress(ex, L.e, { ...how, gentle: true }, cc, hiMin), dir: '', why: '' }; // schwerer erst mit der nächsten Stufe
    }
    else {
      let step = ex.steps ? (ex.start || [0, 0, 0])[c.level] : 0; while (step > 0 && !stepOk(ex, step, cc, 0)) step--;
      st = { step, kg: ex.load ? startLoad(ex, loadsFor(ex.load, p), c).kg : null, reps: Math.max(rangeOf(ex, step, cc, hiMin).lo, pattern === 'cardio' && !fin ? Math.round(rangeOf(ex, step, cc, hiMin).hi * 0.6) : 0), bonus: 0, tier: 0, dir: '', why: '' };
    }
    const V = stepOf(ex, st.step), { u } = rangeOf(ex, st.step, cc, hiMin), reps = u === 'min' ? Math.max(5, st.reps + cc.cardio) : st.reps;
    const legCut = near.length > 0 && LEGS.includes(pattern), cut = !!less || legCut || st.bonus < 0;
    const sets = pattern === 'cardio' || pattern === 'mob' ? 1 : cut ? 1 + (st.tier ? 1 : 0) : 2 + (st.tier ? 1 : 0);
    const eq = [...(ex.eq || []), ...(V.eq || [])], per = eq.includes('kh2') ? 'je Hantel' : eq.includes('kb2') ? 'je Kettlebell' : ex.load === 'lh' ? 'mit Stange' : '';
    const tempo = u !== 'wdh' ? '' : st.tier >= 3 ? '3 Sekunden ablassen, 2 Sekunden halten.' : st.tier === 2 ? '3 Sekunden ablassen.' : '';
    return keep({ key: keyOf(ex.id), id: ex.id, p: pattern, name: V.n || ex.n, hint: V.h || ex.h || '', tempo, sets, reps, unit: u, uni: !!(V.uni ?? ex.uni), kg: st.kg, load: ex.load || '', per,
      ...(S ? { stage: S.stage } : {}), step: st.step, tier: st.tier, bonus: st.bonus, adj: reps - st.reps, rest: Math.round((REST[pattern] ?? 60) * (st.tier >= 4 ? 0.65 : 1)), dir: st.dir, why: st.why, cut }, L);
  };
  /** Liegestütze, Klimmzüge, Überkopf, Dips: Vorgabe direkt aus dem Bestwert */
  const makeMax = (kind, type, only, back = true) => {
    const base = kind === 'pull' ? S.pull : S.push, q = kind === 'pull' && !c.eq.has('klimm') ? null
      : prescribe(kind, c.age != null && c.age < 16 && type === 'S' ? 'M' : type, base.now * (gentle ? 0.8 : 1), x => !used.has(x.id) && (only ? x.id === only : !banned(p, x.id)) && okArea(x, c.areas) && (!x.hs || (last('g_hs')?.e.step || 0) >= 3) && (x.eq || []).every(k => c.eq.has(k)), !!only);
    if (!q && (only || !back)) return null;
    if (!q) return kind === 'dips' ? null : make({ push: 'druckH', pull: 'zugV', kopf: 'druckV' }[kind], 0);
    used.add(q.id);
    const L = last(q.id), name = kind === 'pull' ? 'Klimmzüge' : 'Liegestütze'; let { reps, sets } = q, dir = '', why = base.date ? `Berechnet aus deinem Bestwert: ${base.best} ${name} am Stück.` : '';
    if (L && L.l.date >= base.date) {
      const n = (L.e.done || []).length || 1, ok = fullSets(L.e), hard = rated(L) === 'schwer', so = rated(L) === 'mittel', had = L.e.reps - (L.e.adj || 0); why = '';
      if ((L.e.done || []).some(Boolean) && ok < n && (hard || ok / n < 0.5)) { const r = Math.min(reps, Math.max(1, Math.floor(had * 0.85))); if (r >= had) sets = Math.max(2, L.e.sets - 1); reps = r; dir = 'down'; why = `Letztes Mal ${ok} von ${n} Sätzen geschafft: etwas weniger.`; }
      else if (hard && ok === n && !L.l.pain) { if (had > 1) reps = Math.min(reps, had - 1); else sets = Math.min(sets, Math.max(2, L.e.sets - 1)); dir = 'down'; why = 'Etwas weniger, weil es letztes Mal schwer war.'; }
      else if (ok < n || hard || so || L.l.pain) { if (reps >= had) { reps = had; sets = Math.min(sets, Math.max(2, L.e.sets)); } dir = 'hold'; why = L.l.pain ? 'Bleibt gleich, weil dir letztes Mal etwas wehgetan hat.' : hard ? 'Bleibt gleich, weil es letztes Mal schwer war.' : ok === n ? 'Bleibt gleich, weil es letztes Mal mittel war.' : 'Bleibt gleich, bis du alle Sätze schaffst.'; }
      else { reps = Math.min(reps, had + (kind === 'push' ? 2 : 1)); if (S.stage > (L.e.stage ?? -99) && reps * sets > had * L.e.sets) { dir = 'up'; why = 'Etwas mehr als letztes Mal, weil du deine Krafttrainings gemacht hast.'; } }
    }
    if (less || o.short) sets = Math.min(sets, 2);
    return keep({ key: q.id, id: q.id, p: kind, name: q.n, hint: q.h, tempo: '', sets, reps, unit: 'wdh', uni: !!q.uni, kg: null, load: '', per: '', stage: S.stage, step: 0, tier: 0, bonus: 0, adj: 0, rest: q.rest, dir, why, cut: !!less, fix: true }, L, 0.9 * (q.a + q.f * base.now));
  };
  if (o.swap) {
    const cur = o.swap.items, old = cur[o.swap.i], out = [], add = it => { if (it) out.push({ ...nudged(it), p: old.p, sets: old.sets, done: Array(old.sets).fill(false) }); };
    for (const it of cur) used.add(it.id);
    const type = (FULL[slot.variant % FULL.length].split(' ').map(x => x.split(':')).find(x => x[0] === old.p) || [])[1];
    if (S && LADDER[old.p]) for (const x of [...LADDER[old.p], ...MORE_LADDER[old.p]]) { let it = null; for (const t of [type, 'M', 'V', 'S']) if (!it && DAY_TYPE[t]) it = makeMax(old.p, t, x.id); add(it); }
    const pat = { push: 'druckH', dips: 'druckH', pull: 'zugV', kopf: 'druckV' }[old.p] || old.p, fin = /:fin$/.test(old.key);
    for (const x of poolOf(p, true)) if (x.p === pat) add(make(pat, 0, { only: x.id, fin, ...(old.unit === 'min' ? { hiMin: old.reps } : {}) }));
    const like = it => (p.fav || []).includes(it.id) ? 0 : MORE.has(it.id) || /^x_/.test(it.id) ? 2 : 1;
    return out.sort((a, b) => like(a) - like(b)); // ausgewählte zuerst
  }
  const total = () => extra + items.reduce((a, i) => a + itemSec(i), 0);

  // Ausdauer-Abschluss bei passendem Ziel
  let finisher = null;
  if (['GK', 'OK', 'UK'].includes(slot.kind) && isCardioGoal(c.goals) && cc.cardio >= 0 && dur >= (S ? 60 : 30)) finisher = make('cardio', 0, { fin: true, hiMin: dur >= 45 ? 8 : 5 });
  const hand = S && !o.short ? make('skill', 0) : null; if (hand) hand.sets = hand.cut || dur < 30 ? 2 : 3;
  const room = budget - (finisher ? itemSec(finisher) : 0) - (hand ? itemSec(hand) : 0), plain = (S ? FULL[slot.variant % FULL.length].split(' ') : SLOTS[slot.kind][slot.variant % SLOTS[slot.kind].length].split(' ')).map(s => s.split(':'));
  // Ausgewählte Übungen: pro Platz die, die am längsten nicht dran war. Tage im Voraus sind so gerechnet, als liefe alles nach Plan.
  const favs = S ? (p.fav || []).map(id => CATALOG.get(id)).filter(f => f && !banned(p, f.x.id)) : [], W = S ? focusOf(p) : null, w = m => W && W[m] != null ? W[m] : 2;
  const seen = new Map(favs.map(f => [f, logs.find(l => (l.items || []).some(e => e.id === f.x.id))?.date || '']));
  let ahead = 0; if (favs.length) for (let d = state.today, i = 0; d < day && i < 14; d = shiftDay(d, 1), i++) if (state.logs?.[d]?.status !== 'fertig' && daySlot(state, d).training) ahead++;
  const mine = (pat, type, m, any) => {
    const L = favs.filter(f => !used.has(f.x.id) && w(f.m) > 0 && serves(f, { pat, m, any })).sort((a, b) => (seen.get(a) < seen.get(b) ? -1 : seen.get(a) > seen.get(b) ? 1 : 0));
    for (let i = 0; i < L.length; i++) {
      const { x } = L[(i + ahead) % L.length]; let it = null;
      if (x.ladder) { for (const t of [type, 'M', 'V', 'S']) if (!it && DAY_TYPE[t]) it = makeMax(x.p, t, x.id); } else it = make(x.p, 0, { only: x.id });
      if (it) return it;
    }
    return null;
  };
  /** Mehr und Viel: so viele Sätze dieser Muskelgruppe passen heute noch, damit es nicht zu viel wird */
  const spare = (it, mu) => Math.ceil((MOST_SETS[muscleById(it.id)] || 7) * (mu === 3 ? 0.7 : 1)) - items.reduce((a, x) => a + (x !== it && muscleById(x.id) === muscleById(it.id) ? x.sets : 0), 0);
  const list = S && (W || favs.length) ? weigh(plain, W, favs, f => Math.min(6, logs.filter(l => l.date > seen.get(f)).length)) : plain.map(([pat, variant], i) => ({ pat, variant, i, w: 2 })), place = new Map();
  const most = o.short ? 4 : !S ? 99 : dur < 40 ? 5 : dur < 55 ? 7 : 10; // lieber weniger Übungen mit genug Sätzen
  for (const { pat, variant, i: at, w: much, m, any } of list) {
    if (items.length >= most) break;
    const it = (favs.length && mine(pat, variant, m, any)) || (at < 0 ? null : m ? make(pat, 0, { m }) || (much > 2 ? make(pat, 0, { m, more: true }) : null) : DAY_TYPE[variant] ? makeMax(pat, variant) : make(pat, +variant, pat === 'cardio' ? { hiMin: clamp(Math.round((dur - 8) * 0.6), 5, 30) } : {})); if (!it) continue;
    place.set(it, { at: Math.abs(at), much });
    if (much > 2 && !it.cut && !o.short) { it.sets = Math.min(it.sets + 1, 5, spare(it, much)); if (it.sets < 2) { used.delete(it.id); continue; } } else if (much < 2 && it.fix) it.sets = Math.max(2, it.sets - 1);
    while (it.fix && it.sets > 2 && total() + itemSec(it) > room) it.sets--;
    if (S && !it.fix && total() + itemSec(it) > room) { if (items.length >= 5) continue; it.sets = 1; }
    else if (total() + itemSec(it) > room) {
      if (items.length >= 3 || pat === 'mob') continue;
      it.sets = 1;
    }
    items.push(it);
  }
  const much = it => place.get(it)?.much ?? 2;
  if (W || favs.length) items.sort((a, b) => place.get(a).at - place.get(b).at); // wieder in der üblichen Reihenfolge
  // Rest der Zeit: zusätzliche Sätze (3, Fortgeschrittene 4; eine Stufe „Satz mehr“ kommt oben drauf)
  const force = items.filter(i => i.p !== 'cardio' && i.p !== 'mob' && !i.fix).sort((a, b) => much(b) - much(a));
  for (let round = o.short ? 2 : 0; round < 2; round++) for (const it of force) {
    if (it.cut || it.sets >= (c.level === 2 ? 4 : 3) + (it.tier ? 1 : 0) + much(it) - 2 || much(it) > 2 && it.sets >= spare(it, much(it))) continue;
    if (total() + setSec(it) <= room) it.sets++;
  }
  if (c.vol && !o.short) for (const it of force.filter(i => i.p !== 'core' && !i.cut).slice(0, 2)) it.sets = Math.min(5, it.sets + 1);
  if (finisher) items.push(finisher);
  if (hand) items.push(hand);
  if (S && items[1] && items[0].fix && items[1].fix) { items[0].pair = items[1].name; items[1].pair = items[0].name; } // abwechselnd: spart Pausen
  items.forEach((it, i) => { items[i] = { ...nudged(it), done: Array(it.sets).fill(false) }; });
  const names = (src, n) => src.filter(x => okArea(x, c.areas)).slice(0, n).map(x => x.n);
  const warm = names(WARM, o.short ? 1 : S ? 3 : 4), first = items.find(i => i.load && i.load !== 'band' && i.unit === 'wdh');
  if (S) { if (!c.areas.has('handgelenk')) warm.push('1 Minute Handgelenke kreisen und vorsichtig dehnen'); if (items[0] && items[0].fix) warm.push(`2 bis 3 lockere Wiederholungen „${items[0].name}“ oder eine leichtere Form davon`); }
  else if (first) warm.push(loadsFor(first.load, p)[0] < first.kg ? `Ein leichter Satz „${first.name}“ zum Eingewöhnen` : `„${first.name}“ ein paar Mal ohne Gewicht zum Eingewöhnen`);
  return { kind: slot.kind, variant: slot.variant, title: slot.title, ...(S ? { gk: true } : {}), time: p.time || '17:00', dur, est: estimateMin(items, extra), ...(o.short ? { short: true } : {}), warm, cool: names(COOL, o.short ? 1 : 4), items, notes };
}

/** Trainingsstand für die Anzeige: { stage, need, open, push, pull }, null ohne Ganzkörper-Plan */
export function standing(state, day = state.today) {
  const v = versionFor(state.versions, day); if (!v || !v.profile.gk) return null;
  const next = shiftDay(day, 1); // das heutige Training zählt schon mit
  return strength((state.tests || []).filter(t => t.date <= day), doneBefore(state, next).reverse(), next, needFor(v.profile.perWeek), diffDays, bests(state, v.profile, day));
}

/* ---------- Tagesansicht ---------- */
/** Nur Termin-Daten eines Tages (für Kalender/Woche, ohne Übungen). */
export function daySlot(state, day) {
  const sports = sportsOn(state, day), sick = !!sickOn(state, day), log = (state.logs || {})[day];
  if (log && (log.status === 'fertig' || !sick && !skipOn(state, day))) return { day, sports, sick, training: { kind: log.kind, variant: log.variant, title: log.title, time: log.time, dur: log.dur, log: true } };
  const plan = planFor(state, day), slot = plan && plan.days[weekday(day)];
  if (!slot || sick || skipOn(state, day) || sports.some(s => !s.off)) return { day, sports, sick, training: null }; // nachträglich eingetragener Sport ersetzt ein verpasstes Training
  const p = versionFor(state.versions, day < state.today ? day : state.today).profile;
  return { day, sports, sick, training: { ...slot, time: p.time || '17:00', dur: clamp(+p.dur || 30, 15, 120) } };
}
/** Vollständiger Plan eines Tages. Begonnene/fertige Trainings kommen immer aus der Momentaufnahme. */
export function dayPlan(state, day, o) {
  const s = daySlot(state, day), log = (state.logs || {})[day];
  if (!s.training) return s;
  if (log) return { ...s, training: { ...log, log: true } };
  const v = versionFor(state.versions, day < state.today ? day : state.today);
  return { ...s, training: buildTraining(state, context(state, v, day), s.training, o) };
}
/** Womit lässt sich Übung i des Trainings t an diesem Tag tauschen? */
export function swapsFor(state, day, t, i) {
  const v = versionFor(state.versions, day < state.today ? day : state.today);
  return v && t.items[i] ? buildTraining(state, context(state, v, day), t, { short: t.short, swap: { items: t.items, i } }) : [];
}
export function swapItem(log, i, it) {
  const old = log.items[i]; if (old.pair) { it.pair = old.pair; const o = log.items.find(x => x.name === old.pair && x.pair === old.name); if (o) o.pair = it.name; }
  log.items[i] = it;
}
/** Frühere Leistung bei einer Übung: last = Sätze vom letzten Mal, top = Bestes bisher (erst Gewicht, dann Wiederholungen) */
const repsDone = e => (e.done || []).map((d, i) => d ? e.got?.[i] ?? e.reps : null).filter(x => x != null);
const better = (a, b) => (a.kg || 0) !== (b.kg || 0) ? (a.kg || 0) > (b.kg || 0) : a.reps > b.reps;
export function pastOf(state, day, id) {
  let last = null, top = null;
  for (const l of doneBefore(state, day)) for (const e of l.items || []) if (e.id === id) {
    const sets = repsDone(e); if (!sets.length) continue;
    const x = { date: l.date, kg: e.kg, sets, reps: Math.max(...sets) }; last ||= x; if (!top || better(x, top)) top = x;
  }
  return { last, top };
}
/** Übungen, bei denen das Training besser war als alles davor: [{ name, kg, reps, unit, was }] */
export const recordsOf = (state, day, log) => (log.items || []).flatMap(e => {
  const sets = repsDone(e), top = sets.length && pastOf(state, day, e.id).top; if (!top) return [];
  const now = { kg: e.kg, reps: Math.max(...sets) }; return better(now, top) ? [{ name: e.name, load: e.load, unit: e.unit, ...now, was: top }] : [];
});
/** Mehr normale Liegestütze oder Klimmzüge am Stück geschafft als der eingetragene Bestwert: { push?, pull? } */
export function newBests(state, day, log) {
  const out = {};
  for (const k of ['push', 'pull']) {
    const plain = LADDER[k].filter(x => !x.a && x.f === 1).map(x => x.id), b = bestOn(state.tests, k, day);
    for (const e of log.items || []) if (plain.includes(e.id)) for (const [i, d] of (e.done || []).entries()) if (d && e.got?.[i] > Math.max(b ? b.n : 0, out[k] || 0)) out[k] = e.got[i];
  }
  return out;
}
/** krank | zeit (keine Zeit) | fertig | angefangen | verpasst | heute | geplant | sport | frei */
export function dayStatus(state, day) {
  const s = daySlot(state, day), log = (state.logs || {})[day];
  if (log && log.status === 'fertig') return 'fertig';
  if (s.sick) return 'krank';
  if (skipOn(state, day)) return 'zeit';
  if (log) return 'angefangen';
  if (s.training) return day < state.today ? 'verpasst' : day === state.today ? 'heute' : 'geplant';
  return s.sports.some(x => !x.off) ? 'sport' : 'frei';
}
/** Nächstes noch nicht erledigtes Training ab heute (14 Tage Vorschau). */
export function nextTraining(state, from = state.today) {
  for (let i = 0; i < 14; i++) {
    const day = shiftDay(from, i); if (dayStatus(state, day) === 'fertig') continue;
    const s = daySlot(state, day); if (s.training) return s;
  }
  return null;
}
/** Zähler und Hinweise einer Woche: done = schon gemacht (Trainings + zählender Sport bis heute), target = Ziel pro Woche. */
export function weekInfo(state, day) {
  const mon = mondayOf(day), sun = shiftDay(mon, 6), v = versionFor(state.versions, sun < state.today ? sun : state.today);
  let done = 0;
  for (let i = 0; i < 7; i++) {
    const d = shiftDay(mon, i), l = (state.logs || {})[d]; if (d > state.today) break;
    if (l && l.status === 'fertig') done++;
    done += sportsOn(state, d).filter(s => !s.off && counts(s) && (d < state.today || s.done)).length;
  }
  const plan = sun >= state.today && v ? planFor(state, mon > state.today ? mon : state.today) : null;
  return { done, target: v ? weekTarget(state, mon, state.today, clamp(+v.profile.perWeek || 3, 1, 6)) : 0, hints: plan ? plan.hints : [] };
}
export function targetText(it) {
  const amount = it.unit === 'min' ? `${it.reps} Min.` : `${it.sets} × ${it.reps} ${it.unit === 'sec' ? 'Sek.' : 'Wdh.'}`;
  return amount + (it.uni ? ' je Seite' : '');
}

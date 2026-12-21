// Fitness: Lesen und Schreiben der Daten (Tabelle "docs") und Aufbereitung für Kalender/Startseite. Planlogik: fitness.js
//   fit_v_<Tag>    Einstellungen + feste Sporttermine, gültig ab diesem Tag
//   fit_c_<id>     Ausfall eines Termins, einmaliger Sport oder Krankheits-Pause (mit Verlauf "hist", nie rückwirkend)
//   fit_log_<Tag>  begonnenes oder fertiges Training (Momentaufnahme)      fit_w_<Tag>  Gewicht
import { list, get, put, remove, onChange } from './store.js';
import { today, uid } from './util.js';
import { daySlot, versionFor, sickOn, shiftDay } from './fitness.js';

let cache = null;
onChange(t => { if (t === 'docs') cache = null; });
/** Aktueller Zustand für die Planlogik (bis zur nächsten Änderung zwischengespeichert) */
export function fitState() {
  const t = today(); if (cache && cache.today === t) return cache;
  const s = { versions: [], changes: [], logs: {}, weights: [], today: t };
  for (const d of list('docs')) {
    if (!d.id.startsWith('fit_')) continue;
    if (d.id.startsWith('fit_v_')) s.versions.push({ from: d.id.slice(6), profile: d.profile || {}, sports: d.sports || [] });
    else if (d.id.startsWith('fit_c_')) s.changes.push(d);
    else if (d.id.startsWith('fit_log_')) s.logs[d.id.slice(8)] = d;
    else if (d.id.startsWith('fit_w_') && d.kg > 0) s.weights.push({ date: d.id.slice(6), kg: +d.kg });
  }
  s.weights.sort((a, b) => (a.date < b.date ? -1 : 1));
  return cache = s;
}
export const currentVersion = () => versionFor(fitState().versions, today());

export const saveVersion = (profile, sports) => put('docs', 'fit_v_' + today(), { profile, sports });
export const saveWeight = (kg, day = today()) => put('docs', 'fit_w_' + day, { kg });
export const removeWeight = day => remove('docs', 'fit_w_' + day);
export const saveLog = (day, log) => { const { log: _l, ...clean } = log; put('docs', 'fit_log_' + day, clean); };
export const removeLog = day => remove('docs', 'fit_log_' + day);

/** Änderung an den Verlauf hängen (am selben Tag ersetzt sie die vorherige) */
function change(id, base, entry) {
  const d = get('docs', id) || base, at = today();
  put('docs', id, { ...d, hist: [...(d.hist || []).filter(h => h.at !== at), { at, ...entry }] });
}
/** Festen Termin an einem Tag ausfallen lassen (off) oder wieder stattfinden lassen */
export const setSportOff = (sportId, date, off) => change(`fit_c_off_${date}_${sportId}`, { sportId, date }, { off });
export const saveOnce = (id, data) => change(id || 'fit_c_' + uid(), {}, { data });
export const removeOnce = id => change(id, {}, { gone: true });
/** Pause wegen Krankheit ab heute; days = null: bis ich wieder fit bin */
export const startSick = days => change('fit_c_' + uid(), { sick: true }, { from: today(), to: days ? shiftDay(today(), days - 1) : null });
export function endSick() {
  for (let p; (p = sickOn(fitState(), today()));) change(p.id, {}, p.from < today() ? { from: p.from, to: shiftDay(today(), -1) } : { gone: true });
}
export const removeSick = id => change(id, {}, { gone: true });

const TRAIN = '#2f9e6e', SPORT = '#3b7fc4';
/** Trainings und Sporttermine eines Tages für den Dashboard-Kalender (nur Anzeige, nichts geht in iCloud) */
export function fitnessEvents(day, atTime) {
  const s = daySlot(fitState(), day);
  const ev = (id, title, color, time, dur) => { const a = atTime(day, time || '17:00'); return { id, kind: 'fitness', day, title, color, start: a.toISOString(), end: new Date(+a + (dur || 60) * 60e3).toISOString(), allDay: false, location: '', notes: '' }; };
  const out = s.sports.filter(x => !x.off).map(x => ev(`fit-${day}-${x.id}`, x.name, SPORT, x.time, x.dur));
  if (s.training) out.push(ev(`fit-${day}`, 'Training: ' + s.training.title, TRAIN, s.training.time, s.training.dur));
  return out;
}

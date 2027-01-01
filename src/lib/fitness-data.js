// Fitness: Lesen und Schreiben der Daten (Tabelle "docs") und Aufbereitung für Kalender/Startseite. Planlogik: fitness.js
//   fit_v_<Tag>    Einstellungen + feste Sporttermine, gültig ab diesem Tag
//   fit_c_<id>     Ausfall eines Termins, einmaliger Sport oder Krankheits-Pause („keine Zeit“ an einem Tag, mit Verlauf "hist", nie rückwirkend)
//   fit_log_<Tag>  begonnenes oder fertiges Training (Momentaufnahme)      fit_w_<Tag>  Gewicht
//   fit_m_<Tag>    Bestwerte am Stück { push, pull }
import { pickColor, FIT_COLORS } from './cal-colors.js';
import { list, get, put, remove, onChange } from './store.js';
import { today, uid } from './util.js';
import { stateFrom, daySlot, versionFor, sickOn, skipOn, sportsOn, shiftDay } from './fitness.js';

let cache = null;
onChange(t => { if (t === 'docs') cache = null; });
/** Aktueller Zustand für die Planlogik (bis zur nächsten Änderung zwischengespeichert) */
export function fitState() {
  const t = today(); if (cache && cache.today === t) return cache;
  return cache = stateFrom(list('docs'), t);
}
export const currentVersion = () => versionFor(fitState().versions, today());

export const saveVersion = (profile, sports) => put('docs', 'fit_v_' + today(), { profile, sports });
export const saveWeight = (kg, day = today()) => put('docs', 'fit_w_' + day, { kg });
/** Bestwerte eintragen; nicht genannte Werte desselben Tages bleiben */
export const saveBest = (o, day = today()) => { const { push, pull } = { ...get('docs', 'fit_m_' + day), ...o }; put('docs', 'fit_m_' + day, { ...(push != null ? { push } : {}), ...(pull != null ? { pull } : {}) }); };
export function removeBest(day, key) {
  const d = get('docs', 'fit_m_' + day), other = key === 'push' ? 'pull' : 'push';
  if (d && d[other] != null) put('docs', 'fit_m_' + day, { [other]: d[other] }); else remove('docs', 'fit_m_' + day);
}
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
/** „Ich hatte heute keine Zeit“: Training und feste Termine fallen aus. off = zurücknehmen */
export function setSkip(day, on) {
  const s = fitState(), was = skipOn(s, day), sports = on ? sportsOn(s, day).filter(x => !x.once && !x.off).map(x => x.id) : was?.sports || [];
  change('fit_c_skip_' + day, { skip: true, date: day }, { on, sports }); sports.forEach(id => setSportOff(id, day, on));
}
export const removeSick = id => change(id, {}, { gone: true });

/** Trainings und Sporttermine eines Tages für den Dashboard-Kalender (nur Anzeige) */
export function fitnessEvents(day, atTime) {
  const s = daySlot(fitState(), day);
  const ev = (id, title, color, time, dur) => { const a = atTime(day, time || '17:00'); return { id, kind: 'fitness', day, title, color, start: a.toISOString(), end: new Date(+a + (dur || 60) * 60e3).toISOString(), allDay: false, location: '', notes: '' }; };
  const out = s.sports.filter(x => !x.off).map(x => ev(`fit-${day}-${x.id}`, x.name, pickColor('fit_sport', FIT_COLORS.fit_sport), x.time, x.dur));
  if (s.training) out.push(ev(`fit-${day}`, `${fitState().logs[day]?.status === 'fertig' ? '✓ ' : ''}Training: ${s.training.title}`, pickColor('fit_training', FIT_COLORS.fit_training), s.training.time, s.training.dur));
  return out;
}

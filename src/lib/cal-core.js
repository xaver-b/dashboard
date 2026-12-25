// Eigener Kalender: reine Logik ohne Netz und Speicher, benutzt von der App und den Server-Funktionen (Tests: cal-core.test.mjs).
// Gespeichert wird in "docs":  ev_<id>  Termin   { title, cal, allDay, start, end, location, notes, rrule?, ex? }
//                              bd_<id>  Geburtstag { name, month, day, year|null }
//                              sub_<id> Kalender per Link { name, url, color }, seine Termine liegen in subd_<id> { events }
// start/end: bei ganztägigen Terminen 'JJJJ-MM-TT' (Ende exklusiv), sonst UTC-Zeit. ex = ausgelassene Tage einer Serie.
export const TZ = 'Europe/Berlin';
export const DEFAULT_CALS = [{ id: 'privat', name: 'Privat', color: '#3b82f6' }, { id: 'schule', name: 'Schule', color: '#f97316' }];
export const BDAY = { href: 'birthdays', name: 'Geburtstage', color: '#ffc53d' };
export const F1 = { href: 'f1', name: 'Formel 1', color: '#e8002d' };
export const FERIEN = { href: 'ferien', name: 'Ferien und Feiertage', color: '#bfe6ff' };
export const CAL_PREFS = { bday: true, ferien: true, f1: 'main' };

/* ---------- Tage und Zeitzone ---------- */
const DAY = 864e5, p2 = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${p2(m)}-${p2(d)}`;
const dayMs = s => Date.parse(s.slice(0, 10) + 'T00:00:00Z');
const msDay = ms => new Date(ms).toISOString().slice(0, 10);
export const plusDays = (day, n) => msDay(dayMs(day) + n * DAY);
const fmts = {};
function wall(ms, tz = TZ) {
  const f = fmts[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }), p = {};
  for (const x of f.formatToParts(ms)) p[x.type] = +x.value;
  return p;
}
/** Uhrzeit an einem Ort → UTC-Millisekunden (Sommerzeit wird beachtet) */
export function zonedToUtc(y, mo, d, h, mi, s = 0, tz = TZ) {
  const off = t => { const p = wall(t, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000; };
  const guess = Date.UTC(y, mo - 1, d, h, mi, s), o1 = off(guess), o2 = off(guess - o1);
  return guess - (o2 === o1 ? o1 : o2);
}
/** Datum (JJJJ-MM-TT) eines Zeitpunkts in deutscher Zeit */
export const localDate = (ms, tz = TZ) => { const p = wall(ms, tz); return ymd(p.year, p.month, p.day); };
const validTz = tz => { if (!tz) return TZ; try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return TZ; } };

/* ---------- Wiederholungen ---------- */
const WDS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const wd = ms => (new Date(ms).getUTCDay() + 6) % 7;
const ruleOf = s => Object.fromEntries(String(s || '').split(';').map(x => x.split('=')).filter(x => x[1]).map(([k, v]) => [k.toUpperCase(), v]));
export const untilOf = rrule => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)Z)?/.exec(ruleOf(rrule).UNTIL || ''); if (!m) return ''; return m[4] ? localDate(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : `${m[1]}-${m[2]}-${m[3]}`; };
/** Regel ohne Enddatum, z. B. 'FREQ=WEEKLY' */
export const baseRule = rrule => String(rrule || '').split(';').filter(x => x && !/^(UNTIL|WKST)=/i.test(x)).join(';');
export function makeRule(base, until, allDay) {
  if (!base || !until) return base || '';
  if (allDay) return `${base};UNTIL=${until.replace(/-/g, '')}`;
  const [y, m, d] = until.split('-').map(Number);
  return `${base};UNTIL=${icsUtc(zonedToUtc(y, m, d, 23, 59, 59))}`;
}
/** Tage eines Monats nach BYDAY / BYMONTHDAY / BYSETPOS */
function monthDays(y, m, r, def) {
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate(), first = wd(Date.UTC(y, m - 1, 1));
  let out = [];
  if (r.BYDAY) for (const b of r.BYDAY.split(',')) {
    const x = /^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/i.exec(b.trim()); if (!x) continue;
    const all = []; for (let d = 1 + (WDS.indexOf(x[2].toUpperCase()) - first + 7) % 7; d <= n; d += 7) all.push(d);
    if (!x[1]) out.push(...all); else { const d = +x[1] > 0 ? all[+x[1] - 1] : all[all.length + +x[1]]; if (d) out.push(d); }
  } else out = (r.BYMONTHDAY ? r.BYMONTHDAY.split(',').map(Number) : [def]).map(d => (d < 0 ? n + 1 + d : d)).filter(d => d >= 1 && d <= n);
  out = [...new Set(out)].sort((a, b) => a - b);
  if (r.BYSETPOS) out = r.BYSETPOS.split(',').map(Number).map(i => out[i > 0 ? i - 1 : out.length + i]).filter(Boolean);
  return out.map(d => Date.UTC(y, m - 1, d));
}
/** Alle Tage einer Serie ab dem ersten Termin bis einschließlich last */
export function seriesDays(startDay, rrule, last) {
  const r = ruleOf(rrule), step = Math.max(1, +r.INTERVAL || 1), count = +r.COUNT || Infinity, until = untilOf(rrule), end = dayMs(until && until < last ? until : last);
  const s = dayMs(startDay), [y, m, d] = startDay.split('-').map(Number), out = [];
  const byday = (r.BYDAY || '').split(',').map(x => WDS.indexOf(x.replace(/^[+-]?\d+/, '').toUpperCase())).filter(x => x >= 0);
  const months = r.BYMONTH ? r.BYMONTH.split(',').map(Number).sort((a, b) => a - b) : [m];
  let n = 0;
  for (let i = 0; i < 40000; i++) {
    let days, from;
    if (r.FREQ === 'DAILY') { from = s + i * step * DAY; days = byday.length && !byday.includes(wd(from)) ? [] : [from]; }
    else if (r.FREQ === 'WEEKLY') { from = s - wd(s) * DAY + i * step * 7 * DAY; days = (byday.length ? [...new Set(byday)].sort((a, b) => a - b) : [wd(s)]).map(x => from + x * DAY); }
    else if (r.FREQ === 'MONTHLY') { const t = m - 1 + i * step, yy = y + Math.floor(t / 12), mm = t % 12 + 1; from = Date.UTC(yy, mm - 1, 1); days = r.BYMONTH && !months.includes(mm) ? [] : monthDays(yy, mm, r, d); }
    else if (r.FREQ === 'YEARLY') { const yy = y + i * step; from = Date.UTC(yy, 0, 1); days = months.flatMap(mm => monthDays(yy, mm, r, d)); }
    else return [startDay];
    if (from > end) break;
    for (const x of days) { if (x < s) continue; if (x > end || ++n > count) return out; out.push(msDay(x)); }
  }
  return out;
}

/** Gespeicherte Termine für die Tage from bis to (inklusive) aufklappen */
export function expandEvents(rows, from, to) {
  const out = [];
  for (const e of rows) {
    if (!e.start || !e.end) continue;
    const sDay = e.allDay ? e.start : localDate(Date.parse(e.start));
    const len = e.allDay ? Math.max(1, Math.round((dayMs(e.end) - dayMs(e.start)) / DAY)) : Math.max(0, Date.parse(e.end) - Date.parse(e.start));
    const span = e.allDay ? len : Math.ceil(len / DAY) + 1; // so viele Tage kann ein Termin in den Zeitraum hineinragen
    const t = e.allDay || !e.rrule ? null : wall(Date.parse(e.start));
    for (const day of e.rrule ? seriesDays(sDay, e.rrule, to) : [sDay]) {
      if (plusDays(day, span) < from || day > to || e.ex?.includes(day)) continue;
      let start, end;
      if (e.allDay) { start = day; end = plusDays(day, len); if (end <= from) continue; }
      else {
        const [y, m, d] = day.split('-').map(Number), ms = t ? zonedToUtc(y, m, d, t.hour, t.minute, t.second) : Date.parse(e.start);
        start = new Date(ms).toISOString(); end = new Date(ms + len).toISOString();
        if (localDate(Math.max(ms, ms + len - 1)) < from) continue;
      }
      out.push({ id: `${e.id}|${day}`, docId: e.id, day, repeats: !!e.rrule, title: e.title || '(ohne Titel)', calendar: e.cal || 'privat', allDay: !!e.allDay, start, end, location: e.location || '', notes: e.notes || '' });
    }
  }
  return out;
}

/* ---------- Geburtstage ---------- */
const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export function birthdayEvents(rows, from, to) {
  const out = [];
  for (const b of rows) for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) {
    const day = ymd(y, b.month, b.month === 2 && b.day === 29 && !leap(y) ? 28 : b.day), age = b.year ? y - b.year : null;
    if (day < from || day > to || age < 0) continue;
    out.push({ id: `${b.id}|${y}`, docId: b.id, birthday: true, title: `🎂 ${b.name}${age ? ` (wird ${age})` : ''}`, calendar: BDAY.href, allDay: true, start: day, end: plusDays(day, 1), location: '', notes: '' });
  }
  return out;
}

/* ---------- Formel 1 ---------- */
const GP = { Bahrain: 'Bahrain', 'Saudi Arabian': 'Saudi-Arabien', Australian: 'Australien', Japanese: 'Japan', Chinese: 'China', Miami: 'Miami', Canadian: 'Kanada', Monaco: 'Monaco', Portuguese: 'Portugal', British: 'Großbritannien', Austrian: 'Österreich', Belgian: 'Belgien', Hungarian: 'Ungarn', Dutch: 'Niederlande', Italian: 'Italien', Spanish: 'Spanien', Azerbaijan: 'Aserbaidschan', Turkish: 'Türkei', Singapore: 'Singapur', 'United States': 'USA', Mexican: 'Mexiko', Brazilian: 'Brasilien', 'Las Vegas': 'Las Vegas', Qatar: 'Katar', 'Abu Dhabi': 'Abu Dhabi', German: 'Deutschland', French: 'Frankreich', 'Emilia Romagna': 'Emilia-Romagna', 'Emilia Romagna Grand Prix': 'Emilia-Romagna', Barcelona: 'Barcelona', Madrid: 'Madrid' };
const SES = { gp: ['Rennen', 120], qualifying: ['Qualifying', 60], sprint: ['Sprint', 60], sprintQualifying: ['Sprint-Qualifying', 45], fp1: ['1. Training', 60], fp2: ['2. Training', 60], fp3: ['3. Training', 60] };
const F1_SHOW = { race: ['gp'], main: ['gp', 'qualifying', 'sprint'], all: Object.keys(SES) };
/** Antwort der Quelle auf das Nötige kürzen. null, wenn nichts Brauchbares dabei ist */
export function parseF1(json) {
  const out = (json?.races || []).filter(r => r?.name && !r.canceled && !r.cancelled).map(r => ({
    n: String(r.name).slice(0, 60), l: String(r.location || '').slice(0, 60), ...(r.tbc ? { tbc: true } : {}),
    s: Object.fromEntries(Object.entries(r.sessions || {}).filter(([k, v]) => SES[k] && isFinite(Date.parse(v))))
  })).filter(r => r.s.gp);
  return out.length ? out : null;
}
export function f1Events(years, show, from, to) {
  const out = [], want = F1_SHOW[show]; if (!want) return out;
  for (const [y, races] of Object.entries(years || {})) races.forEach((r, i) => {
    for (const k of want) {
      const ms = Date.parse(r.s?.[k]); if (!isFinite(ms)) continue;
      const day = localDate(ms); if (day > to || localDate(ms + SES[k][1] * 6e4 - 1) < from) continue;
      out.push({ id: `f1-${y}-${i}-${k}`, f1: true, title: `🏎️ ${SES[k][0]} ${GP[r.n] || r.n}`, calendar: F1.href, allDay: false, start: new Date(ms).toISOString(), end: new Date(ms + SES[k][1] * 6e4).toISOString(), location: r.l || '', notes: r.tbc ? 'Uhrzeit noch nicht bestätigt' : '' });
    }
  });
  return out;
}

/** Stunde auf der Tagesleiste (8.5 = 8:30) nach der Uhr, nicht nach vergangener Zeit: stimmt auch bei Zeitumstellung. Tage davor/danach: 0 / 24 */
export function dayHour(d, day) {
  const x = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  return x < day ? 0 : x > day ? 24 : d.getHours() + d.getMinutes() / 60;
}

/** Klausur oder Schultermin als Kalendereintrag */
export function examEvent(e, title) {
  const base = { id: 'exam-' + e.id, exam: true, title, calendar: 'exam', location: e.room || '', notes: e.topic || '' };
  if (!/^\d{1,2}:\d\d/.test(e.time || '')) return { ...base, allDay: true, start: e.date, end: plusDays(e.date, 1) };
  const s = zonedToUtc(...e.date.split('-').map(Number), ...e.time.split(':').map(Number));
  return { ...base, allDay: false, start: new Date(s).toISOString(), end: new Date(s + 90 * 6e4).toISOString() };
}
/** Balken für mehrtägige Termine: verteilt sie auf Zeilen, sodass sich in diesen Tagen nichts überdeckt.
 *  Termine über Mitternacht (unter 20 Stunden) zählen nicht. a und b = erster und letzter Tag (Index), from/to = beginnt/endet der Termin wirklich dort */
export function layoutBars(events, days, tz = TZ) {
  const spans = events.map(e => {
    const s = Date.parse(e.start), en = Date.parse(e.end);
    const first = e.allDay ? e.start : localDate(s, tz), last = e.allDay ? plusDays(e.end, -1) : localDate(Math.max(en - 1, s), tz);
    return { e, first, last, multi: last > first && (e.allDay || en - s >= 72e6) };
  }).filter(x => x.multi && x.first <= days.at(-1) && x.last >= days[0]).sort((x, y) => (x.first < y.first ? -1 : x.first > y.first ? 1 : x.last > y.last ? -1 : x.last < y.last ? 1 : 0));
  const ends = [];
  return spans.map(({ e, first, last }) => {
    const a = Math.max(0, days.indexOf(first)), b = last > days.at(-1) ? days.length - 1 : days.indexOf(last);
    let lane = ends.findIndex(x => x < a); if (lane < 0) lane = ends.length; ends[lane] = b;
    return { e, a, b, lane, from: first >= days[0], to: last <= days.at(-1) };
  });
}

export const sortEvents = list => list.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : b.allDay - a.allDay));
/** Termine der per Link eingebundenen Kalender (nur lesen) */
export const subEvents = (docs, from, to) => docs.filter(d => d.id.startsWith('sub_')).flatMap(s =>
  expandEvents((docs.find(d => d.id === 'subd_' + s.id.slice(4))?.events || []).map((e, i) => ({ ...e, id: `${s.id}/${i}`, cal: s.id })), from, to).map(e => ({ ...e, sub: true })));
/** Was aus einem Kalender per Link gespeichert wird: ohne lange Texte und ohne längst Vergangenes */
export function slimSub(list, today, max = 1500) {
  const old = plusDays(today, -60);
  return list.map(x => x.data).filter(e => (e.rrule ? !untilOf(e.rrule) || untilOf(e.rrule) >= old : e.end.slice(0, 10) >= old)).sort((a, b) => (a.start < b.start ? -1 : 1)).slice(0, max)
    .map(({ cal: _c, ...e }) => ({ ...e, title: e.title.slice(0, 200), location: e.location.slice(0, 120), notes: e.notes.slice(0, 300) }));
}
/** Alles aus "docs" für einen Zeitraum: Termine, Geburtstage, Formel 1, Kalender per Link. docs = [{ id, ...data }] */
export function eventsFromDocs(docs, from, to) {
  const val = k => docs.find(d => d.id === k)?.value, p = { ...CAL_PREFS, ...val('cal_prefs') };
  return sortEvents([...expandEvents(docs.filter(d => d.id.startsWith('ev_')), from, to),
    ...(p.bday ? birthdayEvents(docs.filter(d => d.id.startsWith('bd_')), from, to) : []), ...f1Events(val('f1_data')?.years, p.f1, from, to), ...subEvents(docs, from, to)]);
}

/* ---------- Kalenderdatei lesen ---------- */
const icsUtc = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const unesc = s => s.replace(/\\([nN,;\\])/g, (_, c) => (/n/i.test(c) ? '\n' : c));
function props(block) {
  return block.split(/\r?\n/).filter(Boolean).map(line => {
    let i = 0, q = false; for (; i < line.length; i++) { if (line[i] === '"') q = !q; else if (line[i] === ':' && !q) break; }
    const [name, ...ps] = line.slice(0, i).split(';'), params = {};
    for (const p of ps) { const j = p.indexOf('='); if (j > 0) params[p.slice(0, j).toUpperCase()] = p.slice(j + 1).replace(/^"|"$/g, ''); }
    return { name: name.toUpperCase(), params, value: line.slice(i + 1) };
  });
}
function moment(p) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?$/.exec(p?.value.trim() || ''); if (!m) return null;
  if (!m[4] || p.params.VALUE === 'DATE') return { allDay: true, day: `${m[1]}-${m[2]}-${m[3]}` };
  const n = m.slice(1, 7).map(Number), ms = m[7] ? Date.UTC(n[0], n[1] - 1, n[2], n[3], n[4], n[5]) : zonedToUtc(...n, validTz(p.params.TZID));
  return { allDay: false, ms, day: localDate(ms) };
}
function duration(s) {
  const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s || '');
  return m ? (((+m[1] || 0) * 7 + (+m[2] || 0)) * 86400 + (+m[3] || 0) * 3600 + (+m[4] || 0) * 60 + (+m[5] || 0)) * 1000 : 0;
}
const safeId = s => s.replace(/[^\w@.-]+/g, '-').slice(0, 120);
/** Termine aus einer Kalenderdatei: [{ id, data }]. Einzeln verschobene Termine einer Serie werden eigene Termine. */
export function parseIcs(ics, cal) {
  const blocks = [...ics.replace(/\r?\n[ \t]/g, '').matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)].map(m => props(m[1].replace(/BEGIN:VALARM[\s\S]*?END:VALARM\r?\n?/g, '')));
  const get = (b, n) => b.find(p => p.name === n), uidOf = b => get(b, 'UID')?.value.trim() || '', moved = {}, out = [];
  for (const b of blocks) { const r = moment(get(b, 'RECURRENCE-ID')); if (r) (moved[uidOf(b)] ||= []).push(r.day); }
  for (const b of blocks) {
    if (get(b, 'STATUS')?.value === 'CANCELLED') continue;
    const s = moment(get(b, 'DTSTART')), e = moment(get(b, 'DTEND')); if (!s) continue;
    const dur = duration(get(b, 'DURATION')?.value), rid = moment(get(b, 'RECURRENCE-ID')), uid = uidOf(b) || `${s.day}-${get(b, 'SUMMARY')?.value || ''}`;
    const text = n => unesc(get(b, n)?.value || ''), rrule = rid ? '' : (get(b, 'RRULE')?.value || '').trim();
    const data = { title: text('SUMMARY') || '(ohne Titel)', cal, allDay: s.allDay, start: s.allDay ? s.day : new Date(s.ms).toISOString(), location: text('LOCATION'), notes: text('DESCRIPTION') };
    if (s.allDay) { const end = e ? e.day : plusDays(s.day, Math.max(1, Math.round(dur / DAY))); data.end = end > s.day ? end : plusDays(s.day, 1); }
    else data.end = new Date(Math.max(s.ms, e && !e.allDay ? e.ms : s.ms + dur)).toISOString();
    if (rrule) {
      // Steht der Termin dort an einem anderen Tag als hier (Zeitzone über Mitternacht), wandern die Wochentage mit
      const src = get(b, 'DTSTART').value.trim(), off = s.allDay ? 0 : Math.round((dayMs(s.day) - dayMs(`${src.slice(0, 4)}-${src.slice(4, 6)}-${src.slice(6, 8)}`)) / DAY);
      data.rrule = off && /FREQ=(WEEKLY|DAILY)/i.test(rrule) ? rrule.replace(/BYDAY=([^;]+)/i, (_, l) => 'BYDAY=' + l.split(',').map(x => WDS[(WDS.indexOf(x.trim().toUpperCase()) + off + 7) % 7] || x).join(',')) : rrule;
      const ex = [...(moved[uidOf(b)] || []), ...b.filter(p => p.name === 'EXDATE').flatMap(p => p.value.split(',').map(v => moment({ ...p, value: v })?.day)).filter(Boolean)];
      if (ex.length) data.ex = [...new Set(ex)];
    }
    out.push({ id: 'ev_' + safeId(uid) + (rid ? '_' + rid.day : ''), data });
  }
  return out;
}

/* ---------- Kalenderdatei schreiben (Apple, Google, Outlook) ---------- */
const icsText = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
function fold(line) {
  const enc = new TextEncoder(), parts = []; let cur = '', len = 0;
  for (const ch of line) { const l = enc.encode(ch).length; if (len + l > (parts.length ? 74 : 75)) { parts.push(cur); cur = ''; len = 0; } cur += ch; len += l; }
  return [...parts, cur].join('\r\n ');
}
const ZONE = ['BEGIN:VTIMEZONE', 'TZID:Europe/Berlin', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE'];
/** events/birthdays = gespeicherte Einträge mit id, exams = fertige Einträge aus examEvent, cals = [{ id, name }] */
export function toIcs({ events = [], birthdays = [], exams = [], cals = [], now = Date.now() }) {
  const d = s => s.slice(0, 10).replace(/-/g, ''), name = c => cals.find(x => x.id === c)?.name;
  const local = ms => { const p = wall(ms); return `${p.year}${p2(p.month)}${p2(p.day)}T${p2(p.hour)}${p2(p.minute)}${p2(p.second)}`; };
  const vevent = (uid, e, cat) => {
    const s = Date.parse(e.start), tz = e.rrule && !e.allDay;
    const at = (k, v) => (e.allDay ? `${k};VALUE=DATE:${d(v)}` : tz ? `${k};TZID=${TZ}:${local(Date.parse(v))}` : `${k}:${icsUtc(Date.parse(v))}`);
    const ex = (e.ex || []).map(day => (e.allDay ? `EXDATE;VALUE=DATE:${d(day)}` : `EXDATE;TZID=${TZ}:${d(day)}T${local(s).slice(9)}`));
    return ['BEGIN:VEVENT', `UID:${icsText(uid)}`, `DTSTAMP:${icsUtc(now)}`, at('DTSTART', e.start), at('DTEND', e.end), ...(e.rrule ? [`RRULE:${e.rrule}`, ...ex] : []), `SUMMARY:${icsText(e.title)}`,
      ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []), ...(e.notes ? [`DESCRIPTION:${icsText(e.notes)}`] : []), ...(cat ? [`CATEGORIES:${icsText(cat)}`] : []), 'END:VEVENT'];
  };
  const bday = b => {
    const y = b.year || 2000, start = ymd(y, b.month, b.month === 2 && b.day === 29 && !leap(y) ? 28 : b.day);
    return { title: `🎂 ${b.name}`, allDay: true, start, end: plusDays(start, 1), rrule: 'FREQ=YEARLY' + (b.month === 2 && b.day === 29 ? ';BYMONTH=2;BYMONTHDAY=-1' : ''), notes: b.year ? `Geboren ${b.year}` : '' };
  };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dashboard//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Dashboard', ...ZONE,
    ...events.flatMap(e => vevent(e.id, e, name(e.cal))), ...birthdays.flatMap(b => vevent(b.id, bday(b), BDAY.name)), ...exams.flatMap(e => vevent(e.id, e, 'Schule')), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

// Versteht kurze deutsche Sätze ("Mathe Hausaufgabe Seite 42 bis morgen") und macht daraus Einträge.
// Wird von der App (Mikrofon-Knopf) UND vom Server (Siri-Kurzbefehl) benutzt – ohne KI, ohne Kosten.

const WD = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
const WD_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const NUM = { ein: 1, eine: 1, einer: 1, einem: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12 };

/** Häufige Fächer mit Kurzformen (die eigenen Fächer aus dem Dashboard haben Vorrang) */
const SUBJECTS = [
  ['Mathematik', ['mathe', 'mathematik', 'mathematics']], ['Deutsch', ['deutsch']], ['Englisch', ['englisch', 'english']],
  ['Französisch', ['französisch', 'franze', 'franz']], ['Latein', ['latein']], ['Spanisch', ['spanisch']], ['Italienisch', ['italienisch']],
  ['Physik', ['physik']], ['Chemie', ['chemie', 'chem']], ['Biologie', ['biologie', 'bio']], ['Informatik', ['informatik', 'info']],
  ['Geschichte', ['geschichte', 'geschi']], ['Geographie', ['geographie', 'geografie', 'erdkunde', 'geo']],
  ['Wirtschaft und Recht', ['wirtschaft und recht', 'wirtschaft', 'wr']], ['Sozialkunde', ['sozialkunde', 'sozi', 'politik']],
  ['Religion', ['religion', 'reli']], ['Ethik', ['ethik']], ['Kunst', ['kunst']], ['Musik', ['musik']], ['Sport', ['sport']],
  ['Psychologie', ['psychologie', 'psycho']], ['Philosophie', ['philosophie', 'philo']]
];

const EXAMS = [
  ['Schulaufgabe', /\bschulaufgaben?\b|\bsa\b/], ['Abiturprüfung', /\babi(?:tur)?[- ]?prüfung\b/], ['Klausur', /\bklausur(?:en)?\b/],
  ['Kurzarbeit', /\bkurzarbeit\b|\bka\b/], ['Ex', /\bex\b|\bextemporale\b|\bstegreifaufgabe\b/], ['Test', /\btests?\b/], ['Referat', /\breferat\b|\bpräsentation\b/]
];

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const fromIso = s => new Date(s + 'T00:00:00Z');
const addDays = (s, n) => { const d = fromIso(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Ein Datum für Menschen: "morgen (Sa, 20.12.)" */
export function sayDate(date, todayIso) {
  if (!date) return '';
  const d = fromIso(date), diff = Math.round((d - fromIso(todayIso)) / 864e5);
  const short = `${WD_SHORT[d.getUTCDay()]}, ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
  if (diff === 0) return `heute (${short})`;
  if (diff === 1) return `morgen (${short})`;
  if (diff === 2) return `übermorgen (${short})`;
  return short;
}

/** "heute" / "morgen" / "am Fr, 25.12." */
export const onDate = (date, todayIso) => { const s = sayDate(date, todayIso); return /^(heute|morgen|übermorgen)/.test(s) ? s : 'am ' + s; };

/** Sucht ein Datum im Text. Gibt {date, match} zurück (match = gefundener Textteil). */
function findDate(t, todayIso) {
  const td = fromIso(todayIso), y = td.getUTCFullYear();
  let m;
  if ((m = t.match(/(?:^|\s)(übermorgen)\b/))) return { date: addDays(todayIso, 2), match: m[0] };
  if ((m = t.match(/\b(heute(?: abend| nachmittag| früh)?)\b/))) return { date: todayIso, match: m[0] };
  if ((m = t.match(/\b(morgen)\b/)) && !/\bmorgens\b/.test(m[0])) return { date: addDays(todayIso, 1), match: m[0] };
  if ((m = t.match(/\bin (\d+|[a-zäöü]+) (tag(?:en)?|woche(?:n)?)\b/))) {
    const n = /^\d+$/.test(m[1]) ? +m[1] : NUM[m[1]];
    if (n) return { date: addDays(todayIso, m[2].startsWith('woche') ? n * 7 : n), match: m[0] };
  }
  if ((m = t.match(/\bnächste(?:n)? woche\b/))) return { date: addDays(todayIso, ((8 - td.getUTCDay()) % 7) || 7), match: m[0] };
  // 14.1. / 14.01.2027 / 14.1.27
  if ((m = t.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?!\d)/))) {
    const d = +m[1], mo = +m[2];
    let yy = m[3] ? +m[3] : y; if (yy < 100) yy += 2000;
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      let date = `${yy}-${pad(mo)}-${pad(d)}`;
      if (!m[3] && date < todayIso) date = `${yy + 1}-${pad(mo)}-${pad(d)}`;
      return { date, match: m[0] };
    }
  }
  // 14. Januar / 14 Januar / am 3. März 2027
  if ((m = t.match(new RegExp(`\\b(\\d{1,2})\\.? (${MONTHS.join('|')})(?: (\\d{4}))?\\b`)))) {
    const mo = MONTHS.indexOf(m[2]) + 1;
    let yy = m[3] ? +m[3] : y, date = `${yy}-${pad(mo)}-${pad(+m[1])}`;
    if (!m[3] && date < todayIso) date = `${yy + 1}-${pad(mo)}-${pad(+m[1])}`;
    return { date, match: m[0] };
  }
  // (am / bis / nächsten / kommenden) Freitag
  if ((m = t.match(new RegExp(`\\b(?:(nächste[nmr]?|kommende[nmr]?|diese[nmr]?) )?(${WD.join('|')})\\b`)))) {
    const want = WD.indexOf(m[2]);
    let diff = (want - td.getUTCDay() + 7) % 7;
    if (diff === 0) diff = 7; // "Montag" an einem Montag = nächste Woche
    return { date: addDays(todayIso, diff), match: m[0] };
  }
  return null;
}

/** Sucht eine Uhrzeit ("um 15 Uhr", "15:30", "um halb 4"). */
function findTime(t) {
  let m;
  if ((m = t.match(/\b(?:um )?(\d{1,2})[:.](\d{2})(?: uhr)?\b/)) && +m[1] < 24 && +m[2] < 60) return { time: `${pad(+m[1])}:${m[2]}`, match: m[0] };
  if ((m = t.match(/\bum halb (\d{1,2}|[a-zäöü]+)\b/))) {
    let h = /^\d+$/.test(m[1]) ? +m[1] : NUM[m[1]];
    if (h) { h = h - 1; if (h < 7) h += 12; return { time: `${pad(h)}:30`, match: m[0] }; }
  }
  if ((m = t.match(/\b(?:um )?(\d{1,2}|[a-zäöü]+) uhr(?: (\d{1,2}))?\b/)) || (m = t.match(/\bum (\d{1,2})\b(?!\.)/))) {
    let h = /^\d+$/.test(m[1]) ? +m[1] : NUM[m[1]];
    if (h != null && h < 24) {
      if (h < 7 && !/früh|morgens/.test(t)) h += 12;
      return { time: `${pad(h)}:${pad(+(m[2] || 0))}`, match: m[0] };
    }
  }
  return null;
}

/** Erkennt ein Fach. known = Fächer aus dem Dashboard (z. B. "Mathematik", "Wirtschaft und Recht"). */
function findSubject(t, known = []) {
  const cands = [];
  for (const k of known) if (k) cands.push([k, k.toLowerCase()]);
  for (const [name, aliases] of SUBJECTS) {
    const own = known.find(k => { const l = k.toLowerCase(); return l === name.toLowerCase() || aliases.includes(l) || l.startsWith(aliases[0]); });
    for (const a of aliases) cands.push([own || name, a]);
  }
  cands.sort((a, b) => b[1].length - a[1].length); // längste Treffer zuerst ("wirtschaft und recht" vor "wirtschaft")
  for (const [name, alias] of cands) {
    const m = t.match(new RegExp(`(?:^|[^a-zäöüß])(${escRe(alias)})(?:[- ]?(?:hausaufgaben?|ha|aufgabe|schulaufgabe|klausur|test|ex|referat))?(?=$|[^a-zäöüß])`));
    if (m) return { subject: name, match: m[1] };
  }
  return null;
}

const FILLER = /^(?:hey |hallo |ok |okay )?(?:jarvis|dashboard|siri)?[,:]? ?(?:bitte )?(?:trag(?:e)? (?:mir )?(?:bitte )?(?:ein|ein:)|schreib(?:e)? (?:mir )?(?:auf|ein)|neue[rs]? |füg(?:e)? hinzu|erinnere mich(?: daran)?(?:,)?(?: dass)?|ich muss|ich hab(?:e)?|wir haben|ich schreibe|wir schreiben|denk(?:e)? dran(?:,)?)?\s*/;

function tidy(s) {
  return s.replace(/\s+([,.!?])/g, '$1').replace(/\b(?:bis|am|für|zum|zur|in|um|an|auf|bitte|eine?n?|die|der|das|noch|aufgabe|aufgaben)\s*$/g, '')
    .replace(/^(?:bis|am|für|zum|zur|in|um|an|auf|und|dass|,|:|-|eine?n?)\s+/g, '').replace(/\s{2,}/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '').trim();
}
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

/**
 * Hauptfunktion.
 * @param {string} input  z. B. "Mathe Hausaufgabe Seite 42 bis morgen"
 * @param {{today: string, subjects?: string[]}} ctx  today = YYYY-MM-DD
 * @returns {{type:'todo'|'exam'|'note'|'event'|'query', data:object, reply:string} | null}
 */
export function parseCommand(input, ctx) {
  const raw = String(input || '').trim().replace(/\s+/g, ' ');
  if (!raw) return null;
  const today = ctx.today;
  let t = raw.toLowerCase().replace(/[„“"]/g, '').replace(/\s*[.!]+$/, '');
  t = t.replace(FILLER, '').trim();
  // Originaltext (mit Groß-/Kleinschreibung) passend zum bereinigten Text
  const startIdx = raw.toLowerCase().replace(/[„“"]/g, '').indexOf(t.slice(0, 12));
  let orig = startIdx >= 0 ? raw.replace(/[„“"]/g, '').slice(startIdx).replace(/\s*[.!]+$/, '') : raw;
  const cut = (s, part) => { if (!part) return s; const re = new RegExp(`(?:(?:^|\\s)(?:bis|am|zum|ab|für|an|spätestens)\\s+)?${escRe(part)}`, 'i'); return s.replace(re, ' '); };

  // Fragen ("Was steht heute an?", "Was hab ich morgen?")
  if (/^(?:was|welche|wann|wie viele|hab(?:e)? ich|steht)\b/.test(t) && /\b(an|heute|morgen|termine?|hausaufgaben?|to-?dos?|klausuren?|schulaufgaben?|vor|plan)\b|\?$/.test(t)) {
    const d = findDate(t, today);
    return { type: 'query', data: { date: d ? d.date : today, about: /klausur|schulaufgabe|prüfung|test/.test(t) ? 'exams' : /hausaufgab|to-?do|aufgab/.test(t) ? 'todos' : 'all' }, reply: '' };
  }

  // Notiz
  let m = t.match(/^(?:notiz|notier(?:e)?|merk(?:e)? dir|merke|idee)[,:]?\s*(.*)$/);
  if (m) {
    const body = cap(orig.slice(orig.length - m[1].length).trim());
    const title = body.split(/[.!?\n]/)[0].slice(0, 60);
    return { type: 'note', data: { title, body }, reply: `Notiz gespeichert: „${title}“` };
  }

  const date = findDate(t, today);
  const time = findTime(t);
  const subj = findSubject(t, ctx.subjects || []);

  // Klausur / Schulaufgabe / Test / Ex / Referat
  const exam = EXAMS.find(([, re]) => re.test(t));
  if (exam && !/\bhausaufgab/.test(t)) {
    let rest = orig;
    for (const p of [date?.match, time?.match, subj?.match]) rest = cut(rest, p);
    rest = rest.replace(new RegExp(exam[1].source, 'gi'), ' ');
    let topic = '';
    const tm = rest.match(/(?:^|\s)(?:über|thema|zum thema|zu|stoff)[: ]+(.+)$/i);
    if (tm) { topic = tidy(tm[1]); rest = rest.slice(0, tm.index); }
    const data = { kind: exam[0], subject: subj?.subject || cap(tidy(rest)) || '', date: date?.date || '', time: time?.time || '', room: '', topic: cap(topic), grade: '' };
    const missing = !data.date ? ' Ein Datum fehlt noch – trag es in der App nach.' : '';
    return { type: 'exam', data, reply: `${data.kind}${data.subject ? ' ' + data.subject : ''}${data.date ? ' ' + onDate(data.date, today) : ''}${data.time ? ' um ' + data.time : ''} eingetragen.${missing}` };
  }

  // Termin (ausdrücklich "Termin …" oder mit Uhrzeit und ohne Hausaufgabe)
  const isHa = /\bhausaufgab|\bha\b/.test(t);
  if (/^(?:termin|kalender|event|treffen|verabredung)\b/.test(t) || (time && !isHa && !/\b(?:to-?do|aufgabe|erledigen)\b/.test(t))) {
    let rest = orig.replace(/^(?:termin|kalender|event)[,:]?\s*/i, '');
    for (const p of [date?.match, time?.match]) rest = cut(rest, p);
    let location = '';
    const lm = rest.match(/\b(?:in|im|bei|beim|at) ([A-ZÄÖÜ][\wäöüß.-]*(?: [A-ZÄÖÜ][\wäöüß.-]*)*)\s*$/);
    if (lm) { location = lm[1]; rest = rest.slice(0, lm.index); }
    const title = cap(tidy(rest)) || 'Termin';
    const data = { title, date: date?.date || today, time: time?.time || '', allDay: !time, location };
    return { type: 'event', data, reply: `Termin „${title}“ ${onDate(data.date, today)}${data.time ? ' um ' + data.time : ' (ganztägig)'} eingetragen.` };
  }

  // Standard: To-do / Hausaufgabe
  let rest = orig;
  for (const p of [date?.match, time?.match, subj?.match]) rest = cut(rest, p);
  rest = rest.replace(/\b(?:hausaufgaben?|ha|to-?do|aufgabe)\b[:,]?/gi, ' ').replace(/\bbis\s*$/i, ' ');
  const title = cap(tidy(rest)) || (isHa ? 'Hausaufgabe' : 'Aufgabe');
  const data = { title, kind: isHa || (subj && !/\b(?:to-?do)\b/.test(t)) ? 'ha' : 'todo', subject: subj?.subject || '', due: date?.date || null, notes: '', done: false, created: new Date().toISOString() };
  const what = data.kind === 'ha' ? 'Hausaufgabe' : 'To-do';
  return { type: 'todo', data, reply: `${what}${data.subject ? ' ' + data.subject : ''}: „${title}“${data.due ? ' bis ' + sayDate(data.due, today) : ''} eingetragen.` };
}

/**
 * Antwort auf eine Frage ("Was steht heute an?").
 * @param {{date:string, about:'all'|'todos'|'exams'}} q
 * @param {{today:string, todos:any[], exams:any[], events:{time:string,title:string}[]}} src
 *   events = Termine an q.date, schon mit Uhrzeit (HH:MM oder '' für ganztägig)
 */
export function answerQuery(q, src) {
  const { today } = src, day = q.date;
  const label = day === today ? 'Heute' : cap(onDate(day, today));
  const parts = [];
  const list = (arr, n = 4) => arr.slice(0, n).join(', ') + (arr.length > n ? ` und ${arr.length - n} weitere` : '');
  const open = (src.todos || []).filter(t => !t.done);
  const exams = (src.exams || []).filter(e => e.date && e.date >= today).sort((a, b) => a.date < b.date ? -1 : 1);
  if (q.about === 'exams') {
    if (!exams.length) return 'Du hast gerade keine Klausuren eingetragen.';
    return ('Als Nächstes: ' + list(exams.map(e => `${e.kind || 'Klausur'} ${e.subject} ${onDate(e.date, today)}`), 3) + '.').replace(/\.\./g, '.');
  }
  if (q.about === 'all') {
    const ev = src.events || [];
    parts.push(ev.length ? `${label} hast du ${ev.length === 1 ? 'einen Termin' : ev.length + ' Termine'}: ${list(ev.map(e => (e.time ? e.time + ' ' : '') + e.title))}.` : `${label} hast du keine Termine.`);
  }
  const due = open.filter(t => t.due && t.due <= day);
  const late = due.filter(t => t.due < today).length;
  if (due.length) parts.push(`Fällig ${day === today ? '' : 'bis dahin '}${due.length === 1 ? 'ist eine Aufgabe' : 'sind ' + due.length + ' Aufgaben'}: ${list(due.map(t => (t.subject ? t.subject + ' ' : '') + t.title))}${late ? ` (${late} davon überfällig)` : ''}.`);
  else if (q.about === 'todos') parts.push(open.length ? `Nichts fällig, aber ${open.length} offene Aufgaben ohne Termin.` : 'Keine offenen Aufgaben. Stark!');
  else parts.push('Keine Aufgaben fällig.');
  const ex = exams.filter(e => e.date >= day)[0];
  if (q.about === 'all' && ex) {
    const n = Math.round((fromIso(ex.date) - fromIso(today)) / 864e5);
    parts.push(`Nächste ${ex.kind || 'Klausur'}: ${ex.subject} ${onDate(ex.date, today)}${n > 2 ? ` (in ${n} Tagen)` : ''}.`);
  }
  return parts.join(' ').replace(/\.\./g, '.');
}

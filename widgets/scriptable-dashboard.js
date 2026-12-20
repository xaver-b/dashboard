// Dashboard-Widget für die iOS-App "Scriptable".
// Einrichtung: Skript in Scriptable einfügen, einmal in der App starten (Token eingeben),
// dann Widget hinzufügen -> Script wählen. Der Token steht nicht im Skript, sondern in der Keychain.

const API = 'https://byfpgweisrjnhxixupkk.supabase.co/functions/v1/summary';
const APP_URL = 'https://xaver-b.github.io/dashboard/';
const KEY = 'dashboard_widget_token';
const CACHE_FILE = 'dashboard-widget-cache.json';
const TZ = 'Europe/Berlin';

const C = {
  bg: Color.dynamic(new Color('#e9ebe6'), new Color('#0d0e0d')),
  fg: Color.dynamic(new Color('#111311'), new Color('#f2f3ef')),
  dim: Color.dynamic(new Color('#5c615b'), new Color('#a6aaa3')),
  pink: new Color('#e0337a')
};

// ---------- Token ----------
const getToken = () => (Keychain.contains(KEY) ? Keychain.get(KEY) : null);
async function askToken() {
  const a = new Alert();
  a.title = 'Widget-Token';
  a.message = 'Token aus den Supabase-Secrets (WIDGET_TOKEN) eingeben.';
  a.addSecureTextField('Token');
  a.addAction('Speichern');
  a.addCancelAction('Abbrechen');
  if ((await a.present()) === -1) return null;
  const t = (a.textFieldValue(0) || '').trim();
  if (!t) return null;
  Keychain.set(KEY, t);
  return t;
}

// ---------- Daten + Cache ----------
async function loadData(token) {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), CACHE_FILE);
  try {
    const r = new Request(API);
    r.headers = { Authorization: 'Bearer ' + token };
    r.timeoutInterval = 15;
    const d = await r.loadJSON();
    if (!d || d.error || !d.todos) throw new Error((d && d.error) || 'Ungültige Antwort');
    try { fm.writeString(path, JSON.stringify(Object.assign({ _t: Date.now() }, d))); } catch (e) { /* Cache optional */ }
    return { data: d, offline: false };
  } catch (e) {
    try {
      if (fm.fileExists(path)) { const c = JSON.parse(fm.readString(path)); return { data: c, offline: true, fetchedAt: c._t }; }
    } catch (e2) { /* ignorieren */ }
    return { data: null, offline: true, error: String(e && e.message || e) };
  }
}

// ---------- Formatierung ----------
const berlinDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const berlinTime = (d) => new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

function dayLabel(dateStr, today) {
  const n = dayDiff(today, dateStr);
  if (n === 0) return 'Heute';
  if (n === 1) return 'Morgen';
  const d = new Date(dateStr + 'T12:00:00Z');
  return WD[d.getUTCDay()] + ' ' + dateStr.slice(8, 10) + '.' + dateStr.slice(5, 7) + '.';
}
function eventWhen(e, today) {
  if (e.allDay) return dayLabel(String(e.start).slice(0, 10), today) + ' ganztägig';
  const s = new Date(e.start);
  return dayLabel(berlinDate(s), today) + ' ' + berlinTime(s);
}
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const inDaysText = (n) => (n <= 0 ? 'heute' : n === 1 ? 'morgen' : 'in ' + n + ' Tagen');
const examTitle = (x) => x.title || ((x.kind || 'Klausur') + ' ' + (x.subject || '')).trim();
const examLabel = (x) => examTitle(x) + ' ' + inDaysText(x.inDays);
const inDaysShort = (n) => (n <= 0 ? 'heute' : n === 1 ? 'morgen' : 'in ' + n + ' T');

function upcomingEvents(d) {
  return (d.events || []).filter((e) => !e.allDay ? Date.parse(e.end) > Date.now() : true);
}
function todoCountText(d) {
  const t = d.todos || {};
  const n = (t.dueToday || 0) + (t.overdue || 0);
  return n === 1 ? '1 fälliges To-do' : n + ' fällige To-dos';
}

// ---------- Widget-Bausteine ----------
function txt(parent, s, size, color, bold, lines) {
  const t = parent.addText(String(s));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color || C.fg;
  if (lines) t.lineLimit = lines;
  return t;
}

function buildSmall(w, d, today) {
  txt(w, 'Heute', 11, C.dim, true);
  const ev = upcomingEvents(d).find((e) => e.allDay ? String(e.start).slice(0, 10) <= today : berlinDate(new Date(e.start)) === today);
  w.addSpacer(3);
  if (ev) {
    txt(w, ev.allDay ? 'ganztägig' : berlinTime(new Date(ev.start)), 12, C.dim);
    txt(w, clip(ev.title, 40), 14, C.fg, true, 2);
  } else {
    txt(w, 'Kein Termin mehr', 13, C.fg, true, 1);
  }
  w.addSpacer(6);
  const od = (d.todos && d.todos.overdue) || 0;
  txt(w, todoCountText(d), 12, od ? C.pink : C.fg, false, 1);
  if (d.nextExam) {
    w.addSpacer(2);
    txt(w, clip(examLabel(d.nextExam), 30), 11, C.pink, true, 2);
  }
}

// ---------- Kreis-Widgets (Parameter) ----------
const KINDS = {
  schnitt: 'schnitt', noten: 'schnitt', abi: 'schnitt', notenschnitt: 'schnitt', durchschnitt: 'schnitt',
  schultermin: 'schultermin', termin: 'schultermin', klausur: 'schultermin', klausuren: 'schultermin', schultermine: 'schultermin',
  habits: 'habits', habit: 'habits', gewohnheiten: 'habits',
  todos: 'todos', 'to-dos': 'todos', 'to-do': 'todos', todo: 'todos', aufgaben: 'todos'
};
const KIND_URL = {
  schnitt: APP_URL + '#/abi', schultermin: APP_URL + '#/stundenplan?tab=klausuren',
  habits: APP_URL + '#/habits', todos: APP_URL + '#/todos'
};
const kindOf = (p) => KINDS[String(p == null ? '' : p).trim().toLowerCase()] || null;

const de1 = (n) => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// DrawContext kennt kein Color.dynamic -> aktuelle Darstellung abfragen. Ringfarben als Hex.
function ringColors() {
  const dark = Device.isUsingDarkAppearance();
  return {
    fg: new Color(dark ? '#f2f3ef' : '#111311'),
    dim: new Color(dark ? '#a6aaa3' : '#5c615b'),
    greenText: new Color(dark ? '#7fbf8e' : '#3f7a52'),
    pink: '#e0337a',
    green: dark ? '#7fbf8e' : '#3f7a52',
    blue: dark ? '#7fb0e0' : '#3a6ea5'
  };
}

function ringPath(frac, r, c) {
  const steps = Math.max(2, Math.ceil(frac * 120));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (frac * 2 * Math.PI * i) / steps;
    pts.push(new Point(c + r * Math.cos(a), c + r * Math.sin(a)));
  }
  const p = new Path();
  p.move(pts[0]);
  p.addLines(pts);
  return p;
}

// lines: [{ text, size, bold, color, h }] untereinander zentriert im Ring
function ringImage(frac, hex, lines) {
  const S = 200, LW = 18, R = S / 2 - LW / 2 - 2;
  const ctx = new DrawContext();
  ctx.size = new Size(S, S);
  ctx.respectScreenScale = true;
  ctx.opaque = false;
  ctx.setLineWidth(LW);
  ctx.setStrokeColor(new Color(hex, 0.25));
  ctx.addPath(ringPath(1, R, S / 2));
  ctx.strokePath();
  if (frac > 0.003) {
    ctx.setStrokeColor(new Color(hex));
    ctx.addPath(ringPath(clamp01(frac), R, S / 2));
    ctx.strokePath();
  }
  const total = lines.reduce((a, l) => a + l.h, 0);
  let y = (S - total) / 2;
  lines.forEach((l) => {
    ctx.setFont(l.bold ? Font.boldSystemFont(l.size) : Font.systemFont(l.size));
    ctx.setTextColor(l.color);
    ctx.setTextAlignedCenter();
    ctx.drawTextInRect(String(l.text), new Rect(36, y, S - 72, l.h));
    y += l.h;
  });
  return ctx.getImage();
}

function circleSpec(kind, d, today, compact) {
  const K = ringColors();
  if (kind === 'schnitt') {
    const g = d.grades;
    const note = g && typeof g.abiNote === 'number' ? g.abiNote : null;
    const sp = g && typeof g.schnittPunkte === 'number' ? g.schnittPunkte : null;
    if (note == null && sp == null) {
      return { color: K.blue, frac: 0, lines: [{ text: '–', size: 56, bold: true, color: K.fg, h: 64 }].concat(compact ? [] : [{ text: 'Noch keine Noten', size: 16, color: K.dim, h: 22 }]) };
    }
    const frac = sp != null ? sp / 15 : (6 - note) / 5;
    return { color: K.blue, frac, lines: [
      { text: note != null ? de1(note) : de1(sp) + ' P', size: note != null ? 56 : 46, bold: true, color: K.fg, h: 64 }
    ].concat(compact ? [] : [{ text: note != null ? 'Abi-Schnitt' : 'Ø Punkte', size: 18, color: K.dim, h: 24 }]) };
  }
  if (kind === 'schultermin') {
    const x = d.nextSchool || d.nextExam;
    if (!x) return { color: K.pink, frac: 0, lines: [{ text: 'Kein Schultermin', size: 20, bold: true, color: K.fg, h: 50 }] };
    const n = typeof x.inDays === 'number' ? x.inDays : dayDiff(today, x.date);
    const big = n <= 0 ? 'heute' : n === 1 ? 'morgen' : String(n);
    const wd = x.date ? WD[new Date(x.date + 'T12:00:00Z').getUTCDay()] + ' ' + String(x.date).slice(8, 10) + '.' + String(x.date).slice(5, 7) + '.' : '';
    const lines = [{ text: big, size: n <= 1 ? 36 : 52, bold: true, color: K.fg, h: 56 }];
    if (!compact) {
      lines.push({ text: clip(examTitle(x), 24), size: 16, bold: true, color: K.fg, h: 40 });
      if (wd) lines.push({ text: wd, size: 15, color: K.dim, h: 20 });
    }
    return { color: K.pink, frac: clamp01(1 - Math.max(0, n) / 30), lines };
  }
  const h = d.habits || { done: 0, total: 0 };
  const full = h.total > 0 && h.done >= h.total;
  return { color: full ? K.green : K.blue, frac: h.total ? clamp01(h.done / h.total) : 0, lines: [
    { text: h.done + '/' + h.total, size: 52, bold: true, color: K.fg, h: 60 }
  ].concat(compact ? [] : [{ text: (full ? '✓ ' : '') + 'Habits heute', size: 16, color: full ? K.greenText : K.dim, h: 22 }]) };
}

function buildCircle(w, d, kind, today, compact) {
  const sp = circleSpec(kind, d, today, compact);
  w.setPadding(compact ? 0 : 8, compact ? 0 : 8, compact ? 0 : 8, compact ? 0 : 8);
  const img = w.addImage(ringImage(sp.frac, sp.color, sp.lines));
  if (img && img.centerAlignImage) img.centerAlignImage();
}

function buildTodoList(w, d) {
  const t = d.todos || {};
  const items = (t.items || []).slice(0, 4);
  w.setPadding(10, 12, 10, 12);
  txt(w, 'To-dos · ' + (t.open || 0), 12, C.dim, true, 1);
  w.addSpacer(4);
  if (!items.length) {
    txt(w, 'Alles erledigt ✓', 14, C.fg, true, 2);
    return;
  }
  items.forEach((it) => {
    txt(w, (it.overdue ? '● ' : '· ') + clip(it.title, 20), 12, it.overdue ? C.pink : C.fg, !!it.overdue, 1);
    w.addSpacer(3);
  });
}

function buildEventsCol(col, d, today, max) {
  txt(col, 'Termine', 11, C.dim, true);
  col.addSpacer(3);
  const evs = upcomingEvents(d).slice(0, max);
  if (!evs.length) txt(col, d.calendarError ? 'Kalender nicht erreichbar' : 'Keine Termine', 12, C.dim);
  evs.forEach((e) => {
    txt(col, eventWhen(e, today), 10, C.dim, false, 1);
    txt(col, clip(e.title, 28), 12, C.fg, true, 1);
    col.addSpacer(3);
  });
}

function buildTodoCol(col, d, max) {
  txt(col, 'To-dos (' + ((d.todos && d.todos.open) || 0) + ')', 11, C.dim, true);
  col.addSpacer(3);
  const items = ((d.todos && d.todos.items) || []).slice(0, max);
  if (!items.length) txt(col, 'Alles erledigt', 12, C.dim);
  items.forEach((t) => {
    txt(col, (t.overdue ? '! ' : '• ') + clip(t.title, 26), 12, t.overdue ? C.pink : C.fg, false, 1);
    if (t.subject) txt(col, t.subject, 10, C.dim, false, 1);
    col.addSpacer(2);
  });
  if (d.nextExam) {
    col.addSpacer(2);
    txt(col, 'Nächster Schultermin', 9, C.dim, false, 1);
    txt(col, clip(examLabel(d.nextExam), 30), 11, C.pink, true, 1);
  }
}

function buildMedium(w, d, today, large) {
  const row = w.addStack();
  row.layoutHorizontally();
  const left = row.addStack(); left.layoutVertically(); left.size = new Size(large ? 150 : 140, 0);
  row.addSpacer(10);
  const right = row.addStack(); right.layoutVertically();
  buildEventsCol(left, d, today, large ? 5 : 3);
  buildTodoCol(right, d, large ? 6 : 3);
  if (large) {
    w.addSpacer(8);
    const h = d.habits || { done: 0, total: 0, items: [] };
    txt(w, 'Gewohnheiten ' + h.done + '/' + h.total, 11, C.dim, true);
    w.addSpacer(3);
    txt(w, (h.items || []).map((i) => (i.done ? '' : '○ ') + i.emoji).join('  ') || '–', 15, C.fg, false, 2);
  }
}

function buildLock(w, d, family) {
  const n = (d.todos && d.todos.open) || 0;
  const x = d.nextExam;
  if (family === 'accessoryInline') {
    txt(w, n + ' To-dos' + (x ? ' · ' + clip(examTitle(x), 12) + ' ' + inDaysShort(x.inDays) : ''), 12);
  } else if (family === 'accessoryCircular') {
    txt(w, String(n), 20, C.fg, true);
    txt(w, 'To-dos', 8, C.fg);
  } else {
    txt(w, n + ' To-dos' + (x ? ' · ' + clip(examTitle(x), 14) + ' ' + inDaysShort(x.inDays) : ''), 13, C.fg, true, 1);
    const ev = upcomingEvents(d)[0];
    txt(w, ev ? eventWhen(ev, d.date) + ' ' + clip(ev.title, 20) : 'Keine Termine', 11, C.fg, false, 1);
  }
}

function buildWidget(res, family, param) {
  const w = new ListWidget();
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  const lock = String(family).startsWith('accessory');
  const kind = kindOf(param);
  const isSmall = !lock && family !== 'medium' && family !== 'large' && family !== 'extraLarge';
  const special = !!kind && (isSmall || (family === 'accessoryCircular' && kind !== 'todos'));
  if (special) w.url = KIND_URL[kind];
  if (!lock) { w.backgroundColor = C.bg; w.setPadding(12, 14, 12, 14); }

  if (res.needsToken) {
    txt(w, 'Skript einmal in Scriptable öffnen', lock ? 11 : 13, C.fg, true, 3);
    return w;
  }
  if (!res.data) {
    txt(w, 'Keine Daten' + (res.error ? ': ' + clip(res.error, 40) : ''), lock ? 11 : 12, C.fg, false, 3);
    return w;
  }
  const d = res.data;
  const today = berlinDate(new Date());
  if (special && lock) buildCircle(w, d, kind, today, true);
  else if (special && kind === 'todos') buildTodoList(w, d);
  else if (special) buildCircle(w, d, kind, today, false);
  else if (lock) buildLock(w, d, family);
  else if (family === 'medium') buildMedium(w, d, today, false);
  else if (family === 'large' || family === 'extraLarge') buildMedium(w, d, today, true);
  else buildSmall(w, d, today);

  if (!lock && !special) {
    w.addSpacer();
    const note = (res.offline ? 'offline · ' : '') + 'Stand ' + berlinTime(res.fetchedAt ? new Date(res.fetchedAt) : new Date());
    txt(w, note, 9, res.offline ? C.pink : C.dim, false, 1);
  }
  return w;
}

// ---------- Start ----------
async function main() {
  let token = getToken();
  if (config.runsInWidget) {
    const family = config.widgetFamily || 'small';
    const res = token ? await loadData(token) : { needsToken: true };
    res.fetchedAt = res.fetchedAt || Date.now();
    Script.setWidget(buildWidget(res, family, args.widgetParameter));
    Script.complete();
    return;
  }
  // In der App: Menü
  if (!token) token = await askToken();
  if (!token) { Script.complete(); return; }
  const m = new Alert();
  m.title = 'Dashboard-Widget';
  ['Vorschau klein', 'Vorschau mittel', 'Vorschau groß', 'Vorschau Kreis: Schnitt', 'Vorschau Kreis: Schultermin', 'Vorschau Kreis: Habits', 'Vorschau Liste: To-dos', 'Token ändern', 'Dashboard öffnen'].forEach((s) => m.addAction(s));
  m.addCancelAction('Schließen');
  const i = await m.present();
  if (i === 7) { await askToken(); Script.complete(); return; }
  if (i === 8) { Safari.open(APP_URL); Script.complete(); return; }
  if (i < 0) { Script.complete(); return; }
  const res = await loadData(token);
  res.fetchedAt = res.fetchedAt || Date.now();
  const family = ['small', 'medium', 'large', 'small', 'small', 'small', 'small'][i];
  const param = [null, null, null, 'schnitt', 'schultermin', 'habits', 'todos'][i];
  const w = buildWidget(res, family, param);
  if (family === 'small') await w.presentSmall();
  else if (family === 'medium') await w.presentMedium();
  else await w.presentLarge();
  Script.complete();
}

await main();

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
const examLabel = (x) => (x.kind || 'Klausur') + ' ' + (x.subject || '') + ' ' + inDaysText(x.inDays);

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
    txt(w, (d.nextExam.kind || 'Klausur') + ' ' + inDaysText(d.nextExam.inDays), 11, C.pink, true, 1);
  }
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
    if (d.nextSchoolEvent) {
      w.addSpacer(6);
      txt(w, 'Schule: ' + clip(d.nextSchoolEvent.title, 30) + ' ' + inDaysText(d.nextSchoolEvent.inDays), 10, C.dim, false, 1);
    }
  }
}

function buildLock(w, d, family) {
  const n = (d.todos && d.todos.open) || 0;
  const x = d.nextExam;
  if (family === 'accessoryInline') {
    txt(w, n + ' To-dos' + (x ? ' · ' + clip(x.subject, 8) + ' in ' + x.inDays + ' T' : ''), 12);
  } else if (family === 'accessoryCircular') {
    txt(w, String(n), 20, C.fg, true);
    txt(w, 'To-dos', 8, C.fg);
  } else {
    txt(w, n + ' To-dos' + (x ? ' · ' + clip(x.subject, 10) + ' in ' + x.inDays + ' T' : ''), 13, C.fg, true, 1);
    const ev = upcomingEvents(d)[0];
    txt(w, ev ? eventWhen(ev, d.date) + ' ' + clip(ev.title, 20) : 'Keine Termine', 11, C.fg, false, 1);
  }
}

function buildWidget(res, family) {
  const w = new ListWidget();
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  const lock = String(family).startsWith('accessory');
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
  if (lock) buildLock(w, d, family);
  else if (family === 'medium') buildMedium(w, d, today, false);
  else if (family === 'large' || family === 'extraLarge') buildMedium(w, d, today, true);
  else buildSmall(w, d, today);

  if (!lock) {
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
    Script.setWidget(buildWidget(res, family));
    Script.complete();
    return;
  }
  // In der App: Menü
  if (!token) token = await askToken();
  if (!token) { Script.complete(); return; }
  const m = new Alert();
  m.title = 'Dashboard-Widget';
  ['Vorschau klein', 'Vorschau mittel', 'Vorschau groß', 'Token ändern', 'Dashboard öffnen'].forEach((s) => m.addAction(s));
  m.addCancelAction('Schließen');
  const i = await m.present();
  if (i === 3) { await askToken(); Script.complete(); return; }
  if (i === 4) { Safari.open(APP_URL); Script.complete(); return; }
  if (i < 0) { Script.complete(); return; }
  const res = await loadData(token);
  res.fetchedAt = res.fetchedAt || Date.now();
  const family = ['small', 'medium', 'large'][i];
  const w = buildWidget(res, family);
  if (family === 'small') await w.presentSmall();
  else if (family === 'medium') await w.presentMedium();
  else await w.presentLarge();
  Script.complete();
}

await main();

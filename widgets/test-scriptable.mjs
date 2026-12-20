// Testhilfe: führt scriptable-dashboard.js mit gemockten Scriptable-Globals aus.
// Aufruf: node widgets/test-scriptable.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'scriptable-dashboard.js'), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
const plus = (n) => new Date(Date.parse(today + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const sample = {
  date: today,
  events: [
    { title: 'Mathe Nachhilfe', start: new Date(Date.now() + 3600e3).toISOString(), end: new Date(Date.now() + 7200e3).toISOString(), allDay: false, location: null },
    { title: 'Geburtstag Oma', start: plus(1), end: plus(2), allDay: true, location: null },
    { title: 'Training', start: new Date(Date.now() + 26 * 3600e3).toISOString(), end: new Date(Date.now() + 27 * 3600e3).toISOString(), allDay: false, location: 'Halle' }
  ],
  calendarError: null,
  todos: { open: 5, overdue: 1, dueToday: 2, items: [
    { title: 'Mathe Hausaufgabe', subject: 'Mathe', due: today, overdue: false },
    { title: 'Referat Vorbereitung für Geschichte', subject: 'Geschichte', due: plus(-1), overdue: true },
    { title: 'Vokabeln', subject: 'Englisch', due: plus(2), overdue: false }
  ] },
  nextExam: { title: 'Notenschluss', subject: 'Notenschluss', kind: 'Klausur', cat: 'termin', date: plus(2), time: null, topic: null, inDays: 2 },
  habits: { done: 1, total: 3, items: [{ name: 'Lesen', emoji: '📖', done: true }, { name: 'Sport', emoji: '🏃', done: false }, { name: 'Wasser', emoji: '💧', done: false }] },
  grades: null, finance: null
};

let failed = 0;
async function run(family, { token = 'testtoken', fail = false, cache = null, param = null, data = sample } = {}) {
  const log = [];
  const mkText = () => ({ set font(v) {}, set textColor(v) {}, set lineLimit(v) {} });
  const mkStack = (name) => {
    const s = {
      addText: (t) => { log.push(`${name}: ${t}`); return mkText(); },
      addStack: () => mkStack(name + '>'),
      addImage: () => { log.push(`${name}: [Bild]`); return { centerAlignImage() {} }; },
      addSpacer() {}, layoutHorizontally() {}, layoutVertically() {}, setPadding() {}
    };
    return s;
  };
  class ListWidget { constructor() { Object.assign(this, mkStack('W')); } presentSmall() {} presentMedium() {} presentLarge() {} }
  class Color { constructor(h) { this.h = h; } static dynamic(a, b) { return a; } }
  class Size { constructor(w, h) { this.w = w; this.h = h; } }
  const store = { ...(cache ? { 'dashboard-widget-cache.json': cache } : {}) };
  class DrawContext {
    setLineWidth() {} setStrokeColor() {} addPath() {} strokePath() { log.push('  ring:strokePath'); }
    setFont() {} setTextColor() {} setTextAlignedCenter() {}
    drawTextInRect(t) { log.push('ctx: ' + t); } getImage() { return {}; }
  }
  class Path { constructor() { this.n = 0; } move() {} addLines(p) { this.n = p.length; if (!(p.length > 2)) throw new Error('Pfad zu kurz'); } }
  class Point { constructor(x, y) { if (!isFinite(x) || !isFinite(y)) throw new Error('NaN'); this.x = x; this.y = y; } }
  class Rect { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }
  const fm = {
    documentsDirectory: () => '/docs', joinPath: (a, b) => a + '/' + b,
    writeString: (p, s) => { store[p.split('/').pop()] = s; },
    fileExists: (p) => p.split('/').pop() in store, readString: (p) => store[p.split('/').pop()]
  };
  let widget = null, completed = false;
  const g = {
    ListWidget, Color, Size, DrawContext, Path, Point, Rect,
    Device: { isUsingDarkAppearance: () => false },
    args: { widgetParameter: param },
    Font: { boldSystemFont: (n) => n, systemFont: (n) => n },
    Request: class { async loadJSON() { if (fail) throw new Error('Netzwerk'); return data; } },
    Keychain: { contains: () => !!token, get: () => token, set() {} },
    Alert: class { addAction() {} addCancelAction() {} addSecureTextField() {} async present() { return -1; } textFieldValue() { return ''; } },
    FileManager: { local: () => fm },
    Safari: { open() {} },
    config: { runsInWidget: true, widgetFamily: family },
    Script: { setWidget: (w) => { widget = w; }, complete: () => { completed = true; } }
  };
  const names = Object.keys(g);
  try {
    await new AsyncFunction(...names, src)(...names.map((n) => g[n]));
    if (!widget || !completed) throw new Error('setWidget/complete nicht aufgerufen');
  } catch (e) { failed++; console.log(`FEHLER [${family}]`, e); return; }
  console.log(`--- ${family}${param ? ' [' + param + ']' : ''}${fail ? ' (offline)' : ''}${token ? '' : ' (ohne Token)'} ---`);
  // Textprotokoll liegt im Widget-Objekt nicht vor, daher über gesammeltes log
  return { log, store, widget };
}

// log pro Lauf ausgeben: mkStack schreibt in lokales log, daher Wrapper
const origRun = run;
async function runAndPrint(family, opts) {
  const origLog = console.log;
  const r = await origRun(family, opts);
  return r;
}
void runAndPrint;

for (const f of ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular']) {
  const r = await run(f);
  if (r) r.log.forEach((l) => console.log('  ' + l));
}
const online = await run('medium');
const cache = online?.store['dashboard-widget-cache.json'];
if (!cache) { failed++; console.log('FEHLER: Cache nicht geschrieben'); }
const off = await run('small', { fail: true, cache });
off?.log.forEach((l) => console.log('  ' + l));
if (off && !off.log.some((l) => l.includes('offline'))) { failed++; console.log('FEHLER: kein Offline-Hinweis'); }
const nt = await run('small', { token: null });
nt?.log.forEach((l) => console.log('  ' + l));
if (nt && !nt.log.some((l) => l.includes('einmal in Scriptable'))) { failed++; console.log('FEHLER: kein Token-Hinweis'); }

// Kreis-Widgets
const withG = { ...sample, grades: { abiNote: 2.1, punkte: 120, schnittPunkte: 11.3, vollstaendig: false }, nextSchool: { title: 'Mathe Klausur Analysis', date: plus(9), inDays: 9 },
  habits: { done: 7, total: 7, items: [] } };
const empty = { ...sample, grades: null, nextExam: null, nextSchool: null, habits: { done: 0, total: 0, items: [] }, todos: { open: 0, overdue: 0, dueToday: 0, items: [] } };
const ptxt = (r) => r.log.filter((l) => l.startsWith('ctx:') || l.startsWith('W:') || l.includes('Bild'));
const expect = (r, needle, label) => { if (!r || !r.log.some((l) => l.includes(needle))) { failed++; console.log('FEHLER: ' + label + ' erwartet "' + needle + '"'); } };
for (const [p, needle] of [['schnitt', '2,1'], ['Noten', '2,1'], ['SCHULTERMIN', '9'], ['habits', '7/7'], ['todos', 'Referat']]) {
  const r = await run('small', { param: p, data: withG });
  r?.log.forEach((l) => console.log('  ' + l)); expect(r, needle, p);
}
const pts = await run('small', { param: 'schnitt', data: { ...withG, grades: { abiNote: null, schnittPunkte: 11.3 } } });
pts?.log.forEach((l) => console.log('  ' + l)); expect(pts, '11,3 P', 'schnittPunkte');
for (const [p, needle] of [['schnitt', 'Noch keine Noten'], ['schultermin', 'Kein Schultermin'], ['habits', '0/0'], ['todos', 'Alles erledigt']]) {
  const r = await run('small', { param: p, data: empty });
  r?.log.forEach((l) => console.log('  ' + l)); expect(r, needle, p + ' leer');
}
const circ = await run('accessoryCircular', { param: 'habits', data: withG });
circ?.log.forEach((l) => console.log('  ' + l)); expect(circ, '7/7', 'accessoryCircular');
const unk = await run('small', { param: 'quatsch' });
expect(unk, 'Heute', 'unbekannter Parameter');
const med = await run('medium', { param: 'schnitt' });
expect(med, 'Termine', 'medium ignoriert Parameter');

if (failed) { console.log(failed + ' Fehler'); process.exit(1); }
console.log('OK');

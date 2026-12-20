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
  nextExam: { subject: 'Mathe', cat: 'klausur', kind: 'Schulaufgabe', date: plus(4), time: null, inDays: 4 },
  nextSchoolEvent: { title: 'Notenschluss', date: plus(9), time: null, inDays: 9 },
  habits: { done: 1, total: 3, items: [{ name: 'Lesen', emoji: '📖', done: true }, { name: 'Sport', emoji: '🏃', done: false }, { name: 'Wasser', emoji: '💧', done: false }] },
  grades: null, finance: null
};

let failed = 0;
async function run(family, { token = 'testtoken', fail = false, cache = null } = {}) {
  const log = [];
  const mkText = () => ({ set font(v) {}, set textColor(v) {}, set lineLimit(v) {} });
  const mkStack = (name) => {
    const s = {
      addText: (t) => { log.push(`${name}: ${t}`); return mkText(); },
      addStack: () => mkStack(name + '>'),
      addSpacer() {}, layoutHorizontally() {}, layoutVertically() {}, setPadding() {}
    };
    return s;
  };
  class ListWidget { constructor() { Object.assign(this, mkStack('W')); } presentSmall() {} presentMedium() {} presentLarge() {} }
  class Color { constructor(h) { this.h = h; } static dynamic(a, b) { return a; } }
  class Size { constructor(w, h) { this.w = w; this.h = h; } }
  const store = { ...(cache ? { 'dashboard-widget-cache.json': cache } : {}) };
  const fm = {
    documentsDirectory: () => '/docs', joinPath: (a, b) => a + '/' + b,
    writeString: (p, s) => { store[p.split('/').pop()] = s; },
    fileExists: (p) => p.split('/').pop() in store, readString: (p) => store[p.split('/').pop()]
  };
  let widget = null, completed = false;
  const g = {
    ListWidget, Color, Size,
    Font: { boldSystemFont: (n) => n, systemFont: (n) => n },
    Request: class { async loadJSON() { if (fail) throw new Error('Netzwerk'); return sample; } },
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
  console.log(`--- ${family}${fail ? ' (offline)' : ''}${token ? '' : ' (ohne Token)'} ---`);
  // Textprotokoll liegt im Widget-Objekt nicht vor, daher über gesammeltes log
  return { log, store };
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

if (failed) { console.log(failed + ' Fehler'); process.exit(1); }
console.log('OK');

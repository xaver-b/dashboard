// CalDAV-Client für iCloud (läuft nur auf dem Server, als Supabase Edge Function).
// Zugangsdaten kommen ausschließlich aus den Secrets ICLOUD_USERNAME und ICLOUD_APP_PASSWORD.

import { BIRTHDAY_CAL, birthdayEvents, birthdaysFromVcards, type Birthday } from './carddav.ts';

const ROOT = 'https://caldav.icloud.com/';
export const DEFAULT_TZ = Deno.env.get('TIMEZONE') || 'Europe/Berlin';

export interface Calendar { href: string; name: string; color: string | null; }
export interface CalEvent {
  id: string; uid: string; href: string; calendar: string; title: string;
  start: string; end: string; allDay: boolean; location: string; notes: string;
}

function authHeader(): string {
  const user = Deno.env.get('ICLOUD_USERNAME'), pw = Deno.env.get('ICLOUD_APP_PASSWORD');
  if (!user || !pw) throw new Error('ICLOUD_USERNAME oder ICLOUD_APP_PASSWORD fehlt (Supabase → Edge Functions → Secrets)');
  const bytes = new TextEncoder().encode(`${user}:${pw}`);
  let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b));
  return 'Basic ' + btoa(bin);
}

/** WebDAV-Anfrage; Weiterleitungen werden selbst verfolgt, damit der Login-Header erhalten bleibt. */
async function dav(method: string, url: string, body?: string, depth?: string, extra: Record<string, string> = {}): Promise<{ status: number; text: string; url: string }> {
  let u = url;
  for (let i = 0; i < 6; i++) {
    // Das Apple-Passwort geht nur an Apple, auch bei Weiterleitungen
    const to = new URL(u);
    if (to.protocol !== 'https:' || !/(^|\.)icloud\.com(\.cn)?$/i.test(to.hostname)) throw new Error('Unerwartete Adresse statt iCloud');
    const headers: Record<string, string> = { Authorization: authHeader(), ...extra };
    if (body && !headers['Content-Type']) headers['Content-Type'] = 'application/xml; charset=utf-8';
    if (depth != null) headers['Depth'] = depth;
    const res = await fetch(u, { method, headers, body, redirect: 'manual' });
    if ([301, 302, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      await res.body?.cancel();
      if (!loc) break;
      u = new URL(loc, u).toString();
      continue;
    }
    const text = await res.text();
    if (res.status === 401) throw new Error('iCloud hat den Login abgelehnt: Apple-ID oder app-spezifisches Passwort prüfen');
    return { status: res.status, text, url: u };
  }
  throw new Error('Zu viele Weiterleitungen von iCloud');
}

// ---------- Mini-XML-Helfer (Deno hat keinen DOMParser) ----------
const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');
const responses = (xml: string) => [...xml.matchAll(/<(?:[\w-]+:)?response\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?response>/gi)].map(m => m[1]);
function tag(xml: string, name: string): string | null {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>)`, 'i'));
  return m ? (m[1] ?? '') : null;
}
const hrefOf = (xml: string) => { const h = tag(xml, 'href'); return h ? decode(h.trim()) : null; };

// ---------- Kalender finden ----------
let homeCache: { home: string; at: number } | null = null;
async function calendarHome(): Promise<string> {
  if (homeCache && Date.now() - homeCache.at < 6 * 3600e3) return homeCache.home;
  const r1 = await dav('PROPFIND', ROOT, '<d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>', '0');
  const cup = tag(r1.text, 'current-user-principal');
  const principal = cup && hrefOf(cup);
  if (!principal) throw new Error('iCloud: Benutzer nicht gefunden (Status ' + r1.status + ')');
  const pUrl = new URL(principal, r1.url).toString();
  const r2 = await dav('PROPFIND', pUrl, '<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>', '0');
  const hs = tag(r2.text, 'calendar-home-set');
  const home = hs && hrefOf(hs);
  if (!home) throw new Error('iCloud: Kalender-Ordner nicht gefunden');
  homeCache = { home: new URL(home, r2.url).toString(), at: Date.now() };
  return homeCache.home;
}

export async function listCalendars(): Promise<Calendar[]> {
  const home = await calendarHome();
  const r = await dav('PROPFIND', home, `<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:ic="http://apple.com/ns/ical/">
    <d:prop><d:displayname/><d:resourcetype/><ic:calendar-color/><c:supported-calendar-component-set/></d:prop></d:propfind>`, '1');
  const out: Calendar[] = [];
  for (const block of responses(r.text)) {
    const rt = tag(block, 'resourcetype') || '';
    if (!/<(?:[\w-]+:)?calendar\b/i.test(rt)) continue;
    const comps = tag(block, 'supported-calendar-component-set');
    if (comps && !/VEVENT/i.test(comps)) continue; // nur Termine, keine Erinnerungen
    const href = hrefOf(block); if (!href) continue;
    const color = tag(block, 'calendar-color');
    out.push({ href: new URL(href, home).toString(), name: decode(tag(block, 'displayname') || 'Kalender').trim(), color: color ? decode(color).trim().slice(0, 7) : null });
  }
  return out;
}

// ---------- Zeitzonen ----------
function tzOffset(tz: string, utcMs: number): number {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(new Date(utcMs))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - utcMs;
}
function validTz(tz?: string | null): string {
  if (!tz) return DEFAULT_TZ;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return DEFAULT_TZ; }
}
/** Wanduhrzeit in einer Zeitzone → UTC-Millisekunden */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const o1 = tzOffset(tz, guess);
  let t = guess - o1;
  const o2 = tzOffset(tz, t);
  if (o2 !== o1) t = guess - o2;
  return t;
}
/** Heutiges Datum (YYYY-MM-DD) in der Zeitzone */
export function localDate(ms: number, tz = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

// ---------- iCalendar lesen ----------
interface Prop { name: string; params: Record<string, string>; value: string; }
function parseProps(block: string): Prop[] {
  return block.split(/\r?\n/).filter(Boolean).map(line => {
    let i = 0, inQ = false;
    for (; i < line.length; i++) { const c = line[i]; if (c === '"') inQ = !inQ; else if (c === ':' && !inQ) break; }
    const head = line.slice(0, i), value = line.slice(i + 1);
    const [name, ...ps] = head.split(';');
    const params: Record<string, string> = {};
    for (const p of ps) { const j = p.indexOf('='); if (j > 0) params[p.slice(0, j).toUpperCase()] = p.slice(j + 1).replace(/^"|"$/g, ''); }
    return { name: name.toUpperCase(), params, value };
  });
}
const unesc = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

interface Moment { allDay: boolean; y: number; mo: number; d: number; h: number; mi: number; s: number; tz: string | 'UTC'; }
function parseMoment(p: Prop | undefined): Moment | null {
  if (!p) return null;
  const v = p.value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const allDay = !m[4] || p.params.VALUE === 'DATE';
  return { allDay, y: +m[1], mo: +m[2], d: +m[3], h: +(m[4] || 0), mi: +(m[5] || 0), s: +(m[6] || 0), tz: m[7] ? 'UTC' : validTz(p.params.TZID) };
}
const momentMs = (m: Moment) => m.tz === 'UTC' ? Date.UTC(m.y, m.mo - 1, m.d, m.h, m.mi, m.s) : zonedToUtc(m.y, m.mo, m.d, m.h, m.mi, m.s, m.tz);
const ymd = (y: number, mo: number, d: number) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function parseDuration(s?: string): number {
  if (!s) return 0;
  const m = s.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const v = ((+(m[2] || 0) * 7 + +(m[3] || 0)) * 86400 + +(m[4] || 0) * 3600 + +(m[5] || 0) * 60 + +(m[6] || 0)) * 1000;
  return m[1] === '-' ? -v : v;
}

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** Einfache Wiederholungen aufklappen (falls iCloud nicht selbst aufklappt) */
function expandRule(start: Moment, rule: string, fromMs: number, toMs: number, exdates: Set<number>): Moment[] {
  const r: Record<string, string> = {};
  for (const part of rule.split(';')) { const [k, v] = part.split('='); if (k && v) r[k.toUpperCase()] = v; }
  const freq = r.FREQ, interval = Math.max(1, +(r.INTERVAL || 1)), count = r.COUNT ? +r.COUNT : Infinity;
  const untilM = r.UNTIL ? parseMoment({ name: 'UNTIL', params: {}, value: r.UNTIL }) : null;
  const until = untilM ? momentMs(untilM) + (untilM.allDay ? 86399e3 : 0) : Infinity;
  const byday = (r.BYDAY || '').split(',').map(x => DAYS.indexOf(x.replace(/^[+-]?\d+/, ''))).filter(x => x >= 0);
  const out: Moment[] = [];
  let n = 0;
  const base = new Date(Date.UTC(start.y, start.mo - 1, start.d));
  const emit = (dt: Date) => {
    const m: Moment = { ...start, y: dt.getUTCFullYear(), mo: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
    const ms = momentMs(m);
    if (ms < momentMs(start)) return true;
    if (ms > until || n >= count) return false;
    n++;
    if (ms >= fromMs - 86400e3 * 2 && ms <= toMs && !exdates.has(ms)) out.push(m);
    return ms <= toMs;
  };
  for (let i = 0; i < 2000; i++) {
    let goOn = true;
    if (freq === 'DAILY') goOn = emit(new Date(base.getTime() + i * interval * 864e5));
    else if (freq === 'WEEKLY') {
      const wk = new Date(base.getTime() + i * interval * 7 * 864e5);
      const monday = new Date(wk.getTime() - ((wk.getUTCDay() + 6) % 7) * 864e5);
      const days = byday.length ? byday : [base.getUTCDay()];
      for (const wd of [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))) {
        if (!emit(new Date(monday.getTime() + ((wd + 6) % 7) * 864e5))) { goOn = false; break; }
      }
    } else if (freq === 'MONTHLY') {
      const dt = new Date(Date.UTC(start.y, start.mo - 1 + i * interval, start.d));
      if (dt.getUTCDate() === start.d) goOn = emit(dt);
    } else if (freq === 'YEARLY') {
      const dt = new Date(Date.UTC(start.y + i * interval, start.mo - 1, start.d));
      if (dt.getUTCDate() === start.d) goOn = emit(dt);
    } else { emit(base); break; }
    if (!goOn) break;
  }
  return out;
}

function toEvent(props: Prop[], st: Moment, durMs: number, cal: string, href: string): CalEvent {
  const get = (n: string) => props.find(p => p.name === n);
  const uid = get('UID')?.value || crypto.randomUUID();
  const sMs = momentMs(st);
  let start: string, end: string;
  if (st.allDay) {
    start = ymd(st.y, st.mo, st.d);
    const e = new Date(Date.UTC(st.y, st.mo - 1, st.d) + Math.max(durMs, 864e5));
    end = ymd(e.getUTCFullYear(), e.getUTCMonth() + 1, e.getUTCDate()); // exklusiv
  } else {
    start = new Date(sMs).toISOString();
    end = new Date(sMs + Math.max(0, durMs)).toISOString();
  }
  return {
    id: uid + '|' + start, uid, href, calendar: cal, allDay: st.allDay, start, end,
    title: unesc(get('SUMMARY')?.value || '(ohne Titel)'),
    location: unesc(get('LOCATION')?.value || ''), notes: unesc(get('DESCRIPTION')?.value || '')
  };
}

export function eventsFromIcs(ics: string, cal: string, href: string, fromMs: number, toMs: number): CalEvent[] {
  const unfolded = ics.replace(/\r?\n[ \t]/g, '');
  const blocks = [...unfolded.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)].map(m => parseProps(m[1].replace(/BEGIN:VALARM[\s\S]*?END:VALARM\r?\n?/g, '')));
  const out: CalEvent[] = [];
  const overrides = new Set<number>();
  for (const props of blocks) { const rid = parseMoment(props.find(p => p.name === 'RECURRENCE-ID')); if (rid) overrides.add(momentMs(rid)); }
  for (const props of blocks) {
    if (props.find(p => p.name === 'STATUS')?.value === 'CANCELLED') continue;
    const st = parseMoment(props.find(p => p.name === 'DTSTART'));
    if (!st) continue;
    const en = parseMoment(props.find(p => p.name === 'DTEND'));
    const dur = en ? (st.allDay ? Date.UTC(en.y, en.mo - 1, en.d) - Date.UTC(st.y, st.mo - 1, st.d) : momentMs(en) - momentMs(st))
      : parseDuration(props.find(p => p.name === 'DURATION')?.value) || (st.allDay ? 864e5 : 0);
    const rrule = props.find(p => p.name === 'RRULE');
    const isOverride = props.some(p => p.name === 'RECURRENCE-ID');
    if (rrule && !isOverride) {
      const ex = new Set<number>(overrides);
      for (const p of props.filter(p => p.name === 'EXDATE')) for (const v of p.value.split(',')) { const m = parseMoment({ ...p, value: v }); if (m) ex.add(momentMs(m)); }
      for (const m of expandRule(st, rrule.value, fromMs, toMs, ex)) out.push(toEvent(props, m, dur, cal, href));
    } else {
      out.push(toEvent(props, st, dur, cal, href));
    }
  }
  return out;
}

const icalUtc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// ---------- Geburtstage über CardDAV (iClouds Geburtstagskalender gibt es per CalDAV nicht) ----------
const CARD_ROOT = 'https://contacts.icloud.com/';
const CARD_NS = 'urn:ietf:params:xml:ns:carddav';
let bdayCache: { list: Birthday[]; at: number } | null = null;

async function addressBooks(): Promise<string[]> {
  const r1 = await dav('PROPFIND', CARD_ROOT, '<d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>', '0');
  const cup = tag(r1.text, 'current-user-principal');
  const principal = cup && hrefOf(cup);
  if (!principal) throw new Error('iCloud-Kontakte: Benutzer nicht gefunden (Status ' + r1.status + ')');
  const pUrl = new URL(principal, r1.url).toString();
  const r2 = await dav('PROPFIND', pUrl, `<d:propfind xmlns:d="DAV:" xmlns:card="${CARD_NS}"><d:prop><card:addressbook-home-set/></d:prop></d:propfind>`, '0');
  const hs = tag(r2.text, 'addressbook-home-set');
  const homeHref = hs && hrefOf(hs);
  if (!homeHref) throw new Error('iCloud-Kontakte: Adressbuch-Ordner nicht gefunden');
  const home = new URL(homeHref, r2.url).toString();
  const r3 = await dav('PROPFIND', home, '<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>', '1');
  const books: string[] = [];
  for (const block of responses(r3.text)) {
    if (!/<(?:[\w-]+:)?addressbook\b/i.test(tag(block, 'resourcetype') || '')) continue;
    const href = hrefOf(block); if (href) books.push(new URL(href, r3.url).toString());
  }
  return books;
}

function cardsFrom(xml: string): Birthday[] {
  const out: Birthday[] = [];
  for (const block of responses(xml)) { const data = tag(block, 'address-data'); if (data) out.push(...birthdaysFromVcards(decode(data))); }
  return out;
}

async function birthdaysOfBook(book: string): Promise<Birthday[]> {
  const q = (filter: string) => `<card:addressbook-query xmlns:d="DAV:" xmlns:card="${CARD_NS}"><d:prop><d:getetag/><card:address-data/></d:prop>${filter}</card:addressbook-query>`;
  let r = await dav('REPORT', book, q('<card:filter><card:prop-filter name="BDAY"/></card:filter>'), '1');
  if (r.status === 207) return cardsFrom(r.text);
  r = await dav('REPORT', book, q(''), '1');
  if (r.status === 207) return cardsFrom(r.text);
  // Letzter Ausweg: alle Karten auflisten und per multiget holen
  const ls = await dav('PROPFIND', book, '<d:propfind xmlns:d="DAV:"><d:prop><d:getetag/></d:prop></d:propfind>', '1');
  const bookPath = new URL(book).pathname;
  const hrefs = responses(ls.text).map(hrefOf).filter((h): h is string => !!h && new URL(h, book).pathname !== bookPath);
  const out: Birthday[] = [];
  for (let i = 0; i < hrefs.length; i += 200) {
    const hx = hrefs.slice(i, i + 200).map(h => `<d:href>${h.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</d:href>`).join('');
    const m = await dav('REPORT', book, `<card:addressbook-multiget xmlns:d="DAV:" xmlns:card="${CARD_NS}"><d:prop><d:getetag/><card:address-data/></d:prop>${hx}</card:addressbook-multiget>`, '1');
    if (m.status === 207) out.push(...cardsFrom(m.text));
  }
  return out;
}

/** Alle Geburtstage aus den iCloud-Kontakten (6 Stunden zwischengespeichert). */
export async function listBirthdays(): Promise<Birthday[]> {
  if (bdayCache && Date.now() - bdayCache.at < 6 * 3600e3) return bdayCache.list;
  const books = await addressBooks();
  const all = (await Promise.all(books.map(b => birthdaysOfBook(b).catch(e => { console.error('Adressbuch', b, e); return [] as Birthday[]; })))).flat();
  const seen = new Set<string>();
  const list = all.filter(b => { const k = b.uid || b.name + b.month + b.day; if (seen.has(k)) return false; seen.add(k); return true; });
  bdayCache = { list, at: Date.now() };
  return list;
}

export async function listEvents(fromMs: number, toMs: number, only?: string[]): Promise<{ calendars: Calendar[]; events: CalEvent[]; failed: string[] }> {
  const wantBdays = !(only && only.length) || only.includes(BIRTHDAY_CAL.href);
  const bdayPromise: Promise<CalEvent[]> = wantBdays
    ? listBirthdays().then(l => birthdayEvents(l, fromMs, toMs)).catch(e => { console.error('Geburtstage', e); return []; })
    : Promise.resolve([]);
  const calendars = await listCalendars();
  const use = only && only.length ? calendars.filter(c => only.includes(c.href)) : calendars;
  const body = `<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop><d:getetag/><c:calendar-data><c:expand start="${icalUtc(fromMs)}" end="${icalUtc(toMs)}"/></c:calendar-data></d:prop>
  <c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${icalUtc(fromMs)}" end="${icalUtc(toMs)}"/></c:comp-filter></c:comp-filter></c:filter>
</c:calendar-query>`;
  const failed: string[] = []; // Kalender, die gerade nicht antworten: die App zeigt das an, statt Termine still wegzulassen
  const results = await Promise.all(use.map(async cal => {
    try {
      const r = await dav('REPORT', cal.href, body, '1');
      if (r.status !== 207) throw new Error('Status ' + r.status);
      const evs: CalEvent[] = [];
      for (const block of responses(r.text)) {
        const data = tag(block, 'calendar-data');
        const href = hrefOf(block) || '';
        if (data) evs.push(...eventsFromIcs(decode(data), cal.href, new URL(href, cal.href).toString(), fromMs, toMs));
      }
      return evs;
    } catch (e) { console.error('Kalender', cal.name, e); failed.push(cal.name); return []; }
  }));
  if (wantBdays) { results.push(await bdayPromise); calendars.push({ ...BIRTHDAY_CAL }); }
  const seen = new Set<string>();
  const events = results.flat().filter(e => {
    const s = e.allDay ? Date.parse(e.start + 'T00:00:00Z') : Date.parse(e.start);
    const en = e.allDay ? Date.parse(e.end + 'T00:00:00Z') : Date.parse(e.end);
    if (en < fromMs - 864e5 || s > toMs) return false;
    if (seen.has(e.id + e.calendar)) return false;
    seen.add(e.id + e.calendar); return true;
  }).sort((a, b) => (a.start < b.start ? -1 : 1));
  return { calendars, events, failed };
}

// ---------- Termin anlegen / löschen ----------
const icsText = (s: string) => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = []; let cur = '', len = 0;
  for (const ch of line) {
    const l = enc.encode(ch).length;
    if (len + l > (parts.length ? 74 : 75)) { parts.push(cur); cur = ''; len = 0; }
    cur += ch; len += l;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

export interface NewEvent { calendar: string; title: string; start: string; end: string; allDay: boolean; location?: string; notes?: string; }
function buildIcs(ev: NewEvent, uid: string): string {
  if (!ev.title || !ev.start || !ev.end || !ev.calendar) throw new Error('Titel, Beginn, Ende und Kalender sind nötig');
  const d = (s: string) => s.slice(0, 10).replace(/-/g, '');
  let dt: string[];
  if (ev.allDay) {
    let endD = ev.end.slice(0, 10);
    if (endD <= ev.start.slice(0, 10)) { const x = new Date(ev.start.slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); endD = x.toISOString().slice(0, 10); }
    dt = [`DTSTART;VALUE=DATE:${d(ev.start)}`, `DTEND;VALUE=DATE:${d(endD)}`];
  } else {
    const s = Date.parse(ev.start), e = Date.parse(ev.end);
    if (!isFinite(s) || !isFinite(e)) throw new Error('Ungültige Uhrzeit');
    dt = [`DTSTART:${icalUtc(s)}`, `DTEND:${icalUtc(Math.max(e, s))}`];
  }
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dashboard//DE', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${uid}`, `DTSTAMP:${icalUtc(Date.now())}`, ...dt, `SUMMARY:${icsText(ev.title)}`,
    ...(ev.location ? [`LOCATION:${icsText(ev.location)}`] : []), ...(ev.notes ? [`DESCRIPTION:${icsText(ev.notes)}`] : []),
    'END:VEVENT', 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}

export async function createEvent(ev: NewEvent): Promise<{ uid: string; href: string }> {
  if (ev.calendar === BIRTHDAY_CAL.href) throw new Error('Im Geburtstagskalender kann man keine Termine anlegen (Geburtstage kommen aus den Kontakten)');
  const cals = await listCalendars();
  const cal = cals.find(c => c.href === ev.calendar);
  if (!cal) throw new Error('Kalender nicht gefunden');
  const uid = crypto.randomUUID().toUpperCase();
  const body = buildIcs(ev, uid);
  const href = new URL(uid + '.ics', cal.href.endsWith('/') ? cal.href : cal.href + '/').toString();
  const r = await dav('PUT', href, body, undefined, { 'Content-Type': 'text/calendar; charset=utf-8', 'If-None-Match': '*' });
  if (r.status >= 300) throw new Error('iCloud hat den Termin abgelehnt (Status ' + r.status + ')');
  return { uid, href };
}

/** Bestehenden Termin (vom Dashboard angelegt) überschreiben. UID bleibt gleich. */
export async function updateEvent(href: string, ev: NewEvent): Promise<{ uid: string; href: string }> {
  await assertOwnHref(href);
  const m = new URL(href).pathname.match(/\/([^/]+)\.ics$/i);
  if (!m) throw new Error('Ungültiger Termin');
  const uid = decodeURIComponent(m[1]);
  const r = await dav('PUT', href, buildIcs(ev, uid), undefined, { 'Content-Type': 'text/calendar; charset=utf-8', 'If-Match': '*' });
  if (r.status === 404 || r.status === 412) throw Object.assign(new Error('Termin nicht gefunden'), { status: 404 });
  if (r.status >= 300) throw new Error('iCloud hat die Änderung abgelehnt (Status ' + r.status + ')');
  return { uid, href };
}

async function assertOwnHref(href: string) {
  if (!href || !/^https:\/\//i.test(href)) throw new Error('Dieser Termin kann nicht geändert werden (z. B. Geburtstag aus den Kontakten)');
  const home = await calendarHome();
  if (new URL(href).host !== new URL(home).host || !new URL(href).pathname.startsWith(new URL(home).pathname)) throw new Error('Ungültiger Termin');
}

export async function deleteEvent(href: string): Promise<void> {
  await assertOwnHref(href);
  const r = await dav('DELETE', href);
  if (r.status >= 300 && r.status !== 404) throw new Error('Löschen fehlgeschlagen (Status ' + r.status + ')');
}

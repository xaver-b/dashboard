// Liest den Apple-Kalender für die einmalige Übernahme in den eigenen Kalender. Hier wird nichts geändert oder gelöscht.
// Zugangsdaten kommen ausschließlich aus den Secrets ICLOUD_USERNAME und ICLOUD_APP_PASSWORD.

import { birthdaysFromVcards, type Birthday } from './carddav.ts';

const ROOT = 'https://caldav.icloud.com/';

export interface Calendar { href: string; name: string; color: string | null; }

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

async function listCalendars(): Promise<Calendar[]> {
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
async function listBirthdays(): Promise<Birthday[]> {
  if (bdayCache && Date.now() - bdayCache.at < 6 * 3600e3) return bdayCache.list;
  const books = await addressBooks();
  const all = (await Promise.all(books.map(b => birthdaysOfBook(b).catch(e => { console.error('Adressbuch', b, e); return [] as Birthday[]; })))).flat();
  const seen = new Set<string>();
  const list = all.filter(b => { const k = b.uid || b.name + b.month + b.day; if (seen.has(k)) return false; seen.add(k); return true; });
  bdayCache = { list, at: Date.now() };
  return list;
}

/** Alles einmal auslesen: jeden Termin als Kalendertext, dazu die Geburtstage aus den Kontakten */
export async function exportAll(): Promise<{ calendars: Calendar[]; items: { calendar: string; href: string; ics: string }[]; birthdays: Birthday[]; failed: string[] }> {
  const failed: string[] = [], calendars = await listCalendars();
  const body = '<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"/></c:comp-filter></c:filter></c:calendar-query>';
  const [birthdays, ...lists] = await Promise.all([
    listBirthdays().catch(e => { console.error('Geburtstage', e); failed.push('Geburtstage'); return [] as Birthday[]; }),
    ...calendars.map(async cal => {
      try {
        const r = await dav('REPORT', cal.href, body, '1');
        if (r.status !== 207) throw new Error('Status ' + r.status);
        return responses(r.text).flatMap(b => { const ics = tag(b, 'calendar-data'); return ics ? [{ calendar: cal.href, href: new URL(hrefOf(b) || '', cal.href).toString(), ics: decode(ics) }] : []; });
      } catch (e) { console.error('Kalender', cal.name, e); failed.push(cal.name); return []; }
    })
  ]);
  return { calendars, items: lists.flat(), birthdays, failed };
}

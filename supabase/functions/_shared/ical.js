// Kalender von einem Link holen. Nur öffentliche https-Adressen, begrenzte Größe und Zeit (Tests: src/lib/ical.test.mjs).
import { parseIcs, slimSub, localDate } from '../../../src/lib/cal-core.js';

const MAX = 5e6, fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
/** Keine internen Adressen: nur https, normaler Port, richtiger Name statt IP, keine Zugangsdaten */
export function publicUrl(s, base) {
  let u; try { u = new URL(s, base); } catch { throw fail('Das ist kein gültiger Link.'); }
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (u.protocol !== 'https:' || u.port || u.username || u.password || !/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/.test(h) || /(^|\.)(localhost|local|internal|intranet|lan|home|arpa)$/.test(h)) throw fail('Dieser Link ist nicht erlaubt. Er muss mit https:// beginnen und öffentlich erreichbar sein.');
  return u;
}
async function readText(res) {
  const rd = res.body.getReader(), parts = []; let n = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    n += value.length; if (n > MAX) { await rd.cancel(); throw fail('Dieser Kalender ist zu groß.'); }
    parts.push(value);
  }
  const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
  return new TextDecoder().decode(all);
}
export async function loadIcal(url, { f = fetch, now = Date.now() } = {}) {
  let u = publicUrl(url), res;
  const signal = AbortSignal.timeout(20000);
  for (let i = 0; ; i++) { // Weiterleitungen selbst verfolgen, damit jede Adresse geprüft wird
    try { res = await f(u.href, { redirect: 'manual', signal, headers: { accept: 'text/calendar, text/plain;q=0.8, */*;q=0.5', 'user-agent': 'Kalender-Abo/1.0' } }); }
    catch { throw fail('Der Kalender ist gerade nicht erreichbar.', 502); }
    if (![301, 302, 303, 307, 308].includes(res.status)) break;
    const to = res.headers.get('location'); await res.body?.cancel();
    if (!to || i >= 4) throw fail('Der Link leitet zu oft weiter.', 502);
    u = publicUrl(to, u);
  }
  if (!res.ok || !res.body) { await res.body?.cancel(); throw fail(`Der Kalender lässt sich nicht laden (Status ${res.status}). Ist der Link öffentlich?`, 502); }
  const text = await readText(res);
  if (!/BEGIN:VCALENDAR/.test(text)) throw fail('Unter diesem Link liegt kein Kalender. Du brauchst den iCal-Link, er endet meist auf .ics.');
  const name = (/^X-WR-CALNAME[^:\r\n]*:(.*)$/m.exec(text)?.[1] || '').replace(/\\([,;\\])/g, '$1').trim().slice(0, 60);
  return { name, events: slimSub(parseIcs(text, ''), localDate(now)) };
}

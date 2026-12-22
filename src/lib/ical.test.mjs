import test from 'node:test';
import assert from 'node:assert/strict';
import { publicUrl, loadIcal } from '../../supabase/functions/_shared/ical.js';

const ICS = 'BEGIN:VCALENDAR\r\nX-WR-CALNAME:FC Bayern\\, Spiele\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20270210T190000Z\r\nDTEND:20270210T210000Z\r\nSUMMARY:Heimspiel\r\nEND:VEVENT\r\nEND:VCALENDAR';
const now = Date.parse('2027-01-01T12:00:00Z');
test('Nur öffentliche https-Adressen', () => {
  assert.ok(publicUrl('https://example.org/a.ics'));
  for (const u of ['http://example.org/a', 'https://127.0.0.1/', 'https://169.254.169.254/x', 'https://[::1]/', 'https://localhost/', 'https://db.internal/', 'https://a:b@example.org/', 'https://example.org:8080/', 'https://2130706433/', 'file:///etc/passwd', 'quatsch']) assert.throws(() => publicUrl(u), u);
});
test('Lädt Kalender, folgt Weiterleitungen, aber nicht nach innen', async () => {
  const web = { 'https://a.de/k': () => new Response(null, { status: 302, headers: { location: '/neu.ics' } }), 'https://a.de/neu.ics': () => new Response(ICS), 'https://a.de/boese': () => new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/' } }), 'https://a.de/html': () => new Response('<html>'), 'https://a.de/weg': () => new Response('nein', { status: 404 }), 'https://a.de/gross': () => new Response('x'.repeat(5e6 + 1)) };
  const f = async u => web[u]();
  const r = await loadIcal('https://a.de/k', { f, now }); assert.equal(r.name, 'FC Bayern, Spiele'); assert.equal(r.events[0].title, 'Heimspiel');
  await assert.rejects(loadIcal('https://a.de/boese', { f, now }), /nicht erlaubt/); await assert.rejects(loadIcal('https://a.de/html', { f, now }), /kein Kalender/);
  await assert.rejects(loadIcal('https://a.de/weg', { f, now }), /404/); await assert.rejects(loadIcal('https://a.de/gross', { f, now }), /zu groß/);
});

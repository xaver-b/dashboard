// Ausführen: node --test src/lib/news.test.mjs   (alle Texte sind erfunden)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAudio, parseTopics, parseItems, splitTopics, loadNews, audioMsg, dayMsg, FEEDS } from '../../supabase/functions/_shared/news.js';
import { dueNow } from '../../supabase/functions/_shared/push-plan.js';

const DAY = '2026-03-03', at = (h, m = 0) => ({ day: DAY, min: h * 60 + m });
const ep = (url = 'https://tagesschau-podcast.ard-mcdn.de/a.mp3') => `<rss><item><title>x</title><pubDate>Tue, 03 Mar 2026 17:40:00 +0100</pubDate><enclosure url="${url}" type="audio/mpeg" length="2000000"/><itunes:duration>00:01:52</itunes:duration></item></rss>`;
const show = '<rss><item><pubDate>Tue, 03 Mar 2026 20:00:00 +0100</pubDate><description><![CDATA[Erstes Thema kostet 1,9 Millionen, das ist viel, Zweites "Thema, Mit Komma", 40 Jahre Drittes, Das Wetter\n\nHinweis:\nDer Beitrag darf, Aus Gründen, nicht gezeigt werden.]]></description></item></rss>';
const art = (link, title) => `<item><title>${title}</title><link>${link}</link><description>Kurz &amp; knapp</description><pubDate>Tue, 03 Mar 2026 12:00:00 +0100</pubDate></item>`;
const T = 'https://www.tagesschau.de';
const list = `<rss>${art(T + '/inland/a-100.html', 'A &lt;b&gt;')}${art(T + '/inland/a-100.html', 'doppelt')}${art(T + '/tagesthemen/video-1.html', 'Video')}${art(T + '/wirtschaft/video-2.html', 'Video')}${art('https://www.tagesschau.de.evil.example/inland/x.html', 'fremd')}${art('javascript:alert(1)', 'böse')}${art(T + '/wissen/b-100.html', 'B')}</rss>`;
const net = (o = {}) => async u => { const k = Object.keys(FEEDS).find(x => FEEDS[x] === u), v = { audio: ep(), topics: show, items: list, ...o }[k]; return v == null ? new Response('', { status: 500 }) : new Response(v); };

test('Folge: Adresse, Uhrzeit, Länge; fremde Adressen werden abgelehnt', () => {
  assert.deepEqual(parseAudio(ep()), { url: 'https://tagesschau-podcast.ard-mcdn.de/a.mp3', at: '2026-03-03T16:40:00.000Z', size: 2000000, dur: 112 });
  for (const u of ['http://tagesschau.de/a.mp3', 'https://eviltagesschau.de/a.mp3', 'javascript:alert(1)']) assert.equal(parseAudio(ep(u)), null);
  assert.equal(parseAudio('<rss></rss>'), null);
});
test('Themen: richtig getrennt, ohne Wetter und Hinweis', () => {
  assert.deepEqual(parseTopics(show), { day: DAY, list: ['Erstes Thema kostet 1,9 Millionen, das ist viel', 'Zweites "Thema, Mit Komma"', '40 Jahre Drittes'] });
  assert.deepEqual(splitTopics('„Anpassung, Krise“ ist Wort, Übung'), ['„Anpassung, Krise“ ist Wort', 'Übung']);
});
test('Schlagzeilen: nur echte Artikel der Tagesschau, keine doppelten', () => {
  const r = parseItems(list); assert.deepEqual(r.map(x => [x.title, x.ressort, x.text]), [['A', 'Inland', 'Kurz & knapp'], ['B', 'Wissen', 'Kurz & knapp']]);
});
test('Ein Feed fällt aus: der Rest kommt; alle aus: Fehler', async () => {
  const err = console.error; console.error = () => {};
  const n = await loadNews(net({ audio: null })); assert.equal(n.audio, null); assert.equal(n.items.length, 2);
  await assert.rejects(loadNews(net({ audio: null, topics: null, items: null })), /nicht erreichbar/); console.error = err;
});
test('Mitteilungen: Zeiten und Schalter', () => {
  const ty = (now, prefs) => dueNow({ now, prefs: { evening: false, ...prefs } }).map(x => x.type);
  assert.deepEqual(ty(at(17, 59)), []); assert.deepEqual(ty(at(18)), ['news100']); assert.deepEqual(ty(at(18), { news100: false }), []);
  assert.deepEqual(ty(at(21)), ['newsDay']); assert.deepEqual(ty(at(21), { newsDay: false }), []); assert.deepEqual(ty(at(21, 30)), []);
  assert.equal(dueNow({ now: at(21, 19) })[0].last, false); assert.equal(dueNow({ now: at(21, 20) })[0].last, true);
});
test('Mitteilungen: Inhalt, nichts Veraltetes', async () => {
  const n = await loadNews(net());
  assert.match(audioMsg(n, Date.parse('2026-03-03T17:00:00Z')).body, /17:40 Uhr/); assert.equal(audioMsg(n, Date.parse('2026-03-04T17:00:00Z')), null);
  assert.match(dayMsg(n, DAY).body, /^• Erstes Thema/);
  const old = { ...n, topics: { day: '2026-03-02', list: ['gestern', 'alt'] } };
  assert.equal(dayMsg(old, DAY), null); assert.equal(dayMsg(old, DAY, true).title, 'Schlagzeilen von heute'); assert.doesNotMatch(dayMsg(old, DAY, true).body, /gestern/);
});

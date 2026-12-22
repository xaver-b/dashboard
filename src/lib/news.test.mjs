// Ausführen: node --test src/lib/news.test.mjs   (alle Texte sind erfunden)
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTopics, parseArticles, matchTexts, splitTopics, loadNews, dayMsg, FEEDS } from '../../supabase/functions/_shared/news.js';
import { dueNow } from '../../supabase/functions/_shared/push-plan.js';

const DAY = '2026-03-03', at = (h, m = 0) => ({ day: DAY, min: h * 60 + m });
const show = '<rss><item><pubDate>Tue, 03 Mar 2026 20:00:00 +0100</pubDate><description><![CDATA[Erstes Thema kostet 1,9 Millionen, das ist viel, Zweites "Thema, Mit Komma", 40 Jahre Drittes, Das Wetter\n\nHinweis:\nDer Beitrag darf, Aus Gründen, nicht gezeigt werden.]]></description></item></rss>';
const art = (link, title) => `<item><title>${title}</title><link>${link}</link><description>Kurz &amp; knapp</description><pubDate>Tue, 03 Mar 2026 12:00:00 +0100</pubDate></item>`;
const T = 'https://www.tagesschau.de';
const list = `<rss>${art(T + '/inland/a-100.html', 'A &lt;b&gt;')}${art(T + '/inland/a-100.html', 'doppelt')}${art(T + '/tagesthemen/video-1.html', 'Video')}${art(T + '/wirtschaft/video-2.html', 'Video')}${art('https://www.tagesschau.de.evil.example/inland/x.html', 'fremd')}${art('javascript:alert(1)', 'böse')}${art(T + '/wissen/b-100.html', 'B')}</rss>`;
const net = (o = {}) => async u => { const v = u === FEEDS.topics ? ('topics' in o ? o.topics : show) : ('items' in o ? o.items : list); return v == null ? new Response('', { status: 500 }) : new Response(v); };

test('Themen: richtig getrennt, ohne Wetter und Hinweis', () => {
  assert.deepEqual(parseTopics(show), { day: DAY, at: '2026-03-03T19:00:00.000Z', list: ['Erstes Thema kostet 1,9 Millionen, das ist viel', 'Zweites "Thema, Mit Komma"', '40 Jahre Drittes'] });
  assert.deepEqual(splitTopics('„Anpassung, Krise“ ist Wort, Übung'), ['„Anpassung, Krise“ ist Wort', 'Übung']);
});
test('Artikel: nur echte der Tagesschau, keine Videos', () => {
  assert.deepEqual(parseArticles(list).map(x => [x.title, x.text]), [['A', 'Kurz & knapp'], ['doppelt', 'Kurz & knapp'], ['B', 'Kurz & knapp']]);
  const by = s => parseArticles('<rss>' + art(T + '/inland/a-100.html', 'A').replace('Kurz &amp; knapp', s) + '</rss>')[0].text;
  assert.equal(by('Es ist so. Von Max M. Muster und Eva Beispiel.'), 'Es ist so.'); assert.equal(by('Es geht los. Von Berlin aus fahren alle nach Hause.'), 'Es geht los. Von Berlin aus fahren alle nach Hause.');
});
const AT = '2026-03-03T19:00:00.000Z', a = (title, text, h = -3) => ({ title, text, link: T + '/inland/' + title.toLowerCase().replace(/[^a-z]+/g, '-') + '-100.html', at: new Date(Date.parse(AT) + h * 3600e3).toISOString() });
test('Texte: passender Artikel gefunden, im Zweifel lieber keiner', () => {
  const A = [a('Kosten für Pflegeheime deutlich gestiegen', 'Pflege wird teurer.'), a('Stadtrat streitet über neue Brücke', 'Die Brücke in Musterstadt ist umstritten.'), a('Debatte im Bundesrat: klares Ergebnis', 'Die Länder sind sich einig.'), a('Gedenken in Berlin', 'Zehn Jahre nach dem Anschlag wurde der Opfer gedacht.')];
  const m = (t, l = A) => matchTexts([t], l, AT)[0]?.text ?? null;
  assert.equal(m('Kosten für Platz im Pflegeheim weiter deutlich gestiegen'), 'Pflege wird teurer.');
  assert.equal(m('Ergebnisse des Spieltags der Fußball-Bundesliga'), null); assert.equal(m('Magdeburg gedenkt der Opfer des Weihnachtsmarkt-Anschlags'), null); assert.equal(m('Sportler des Jahres'), null);
  assert.equal(m('Kosten für Pflegeheime gestiegen', [a('Kosten für Pflegeheime gestiegen', 'zu alt', -50), a('Kosten für Pflegeheime gestiegen', 'zu neu', 9)]), null);
  assert.deepEqual(matchTexts(['Kosten Pflegeheime gestiegen', 'Kosten Pflegeheime deutlich gestiegen'], A, AT).map(Boolean), [true, false], 'kein Text doppelt'); assert.deepEqual(matchTexts(['Etwas'], [], AT), [null]);
});
test('Ausfälle: ohne Artikel fehlen nur Texte, ohne Themen gibt es einen Fehler', async () => {
  const err = console.error; console.error = () => {};
  const n = await loadNews(net({ items: null })); assert.equal(n.topics.list.length, 3); assert.deepEqual(n.topics.info, [null, null, null]);
  await assert.rejects(loadNews(net({ topics: null })), /nicht erreichbar/); assert.equal(await loadNews(net({ topics: null }), DAY), null); console.error = err;
});
test('Mitteilung: ab 20:30, wartet bis 22 Uhr, abschaltbar, nie von gestern', async () => {
  const ty = (now, prefs) => dueNow({ now, prefs: { evening: false, ...prefs } }).map(x => x.type);
  assert.deepEqual(ty(at(20, 29)), []); assert.deepEqual(ty(at(20, 30)), ['newsDay']); assert.deepEqual(ty(at(21, 59)), ['newsDay']); assert.deepEqual(ty(at(22)), []); assert.deepEqual(ty(at(20, 30), { newsDay: false }), []);
  assert.equal(await loadNews(net(), '2026-03-04'), null); assert.equal((await loadNews(net(), DAY)).topics.day, DAY);
});
test('Mitteilung: alle Themen, höchstens drei mit kurzem Text', () => {
  const long = 'Das ist der erste Satz mit genug Wörtern. Das ist der zweite.', m = dayMsg({ topics: { list: ['A', 'B', 'C', 'D', 'E'], info: [{ text: long }, null, { text: 'Wort '.repeat(60).trim() }, { text: 'Kurz.' }, { text: 'nicht dabei' }] } }), l = m.body.split('\n');
  assert.deepEqual([l[0], l[1], l[2], l[3], ...l.slice(5)], ['• A', 'Das ist der erste Satz mit genug Wörtern.', '• B', '• C', '• D', 'Kurz.', '• E']); assert.ok(l[4].length <= 152 && l[4].endsWith(' …')); assert.equal(l.length, 8);
});

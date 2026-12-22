// News aus den öffentlichen RSS-Feeds der Tagesschau (privat und nicht-kommerziell erlaubt: tagesschau.de/infoservices/rssfeeds).
// Keine KI: Alle Texte sind von der Redaktion, hier wird nur ausgewählt und gekürzt. Geprüft in src/lib/news.test.mjs.
const BASE = 'https://www.tagesschau.de';
export const FEEDS = {
  audio: BASE + '/multimedia/sendung/tagesschau_in_100_sekunden/podcast-ts100-audio-100~podcast.xml',
  topics: BASE + '/multimedia/sendung/tagesschau_20_uhr/podcast-ts2000-audio-100~podcast.xml',
  items: BASE + '/index~rss2.xml',
};
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const char = n => { try { return String.fromCodePoint(n); } catch { return ''; } };
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, c) => (c[0] !== '#' ? NAMED[c] ?? m : char(/^#x/i.test(c) ? parseInt(c.slice(2), 16) : +c.slice(1))));
const raw = (xml, tag) => { const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml); return !m ? '' : /^\s*<!\[CDATA\[/.test(m[1]) ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '') : decode(m[1]); };
const text = (xml, tag) => raw(xml, tag).replace(/<[^>]*>/g, ' ').replace(/[ \t]+/g, ' ').trim();
const line = (xml, tag) => text(xml, tag).replace(/\s+/g, ' ');
const itemsOf = xml => [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
const iso = s => { const t = Date.parse(s); return Number.isNaN(t) ? null : new Date(t).toISOString(); };
const berlinDay = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });
const berlinTime = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
const host = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.hostname : ''; } catch { return ''; } };
export const audioOk = u => /(^|\.)(ard-mcdn|tagesschau)\.de$/.test(host(u));

/** Neueste Folge „tagesschau in 100 Sekunden“ */
export function parseAudio(xml) {
  const it = itemsOf(xml)[0], enc = it && /<enclosure\s[^>]*>/.exec(it)?.[0]; if (!enc) return null;
  const attr = n => decode(new RegExp(`\\s${n}="([^"]*)"`).exec(enc)?.[1] || ''), url = attr('url'), at = iso(line(it, 'pubDate'));
  if (!audioOk(url) || !at) return null;
  return { url, at, size: +attr('length') || 0, dur: line(it, 'itunes:duration').split(':').reduce((s, n) => s * 60 + (+n || 0), 0) };
}
/** Themenliste in einzelne Themen teilen: am Komma, aber nicht in Anführungszeichen und nicht mitten im Satz */
export function splitTopics(s) {
  const out = []; let cur = '', quoted = false;
  const body = s.split(/\n\s*Hinweis(?:e)?:/)[0].replace(/\s+/g, ' ').trim();
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '"') quoted = !quoted; else if (c === '„') quoted = true; else if (c === '“' || c === '”') quoted = false;
    if (c === ',' && !quoted && /^ ["„»\p{Lu}\d]/u.test(body.slice(i + 1, i + 3))) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  return [...out, cur.trim()].filter(x => x && !/^(Das )?Wetter\.?$/i.test(x));
}
/** Themen der letzten 20-Uhr-Tagesschau */
export function parseTopics(xml) {
  for (const it of itemsOf(xml).slice(0, 3)) {
    const at = iso(line(it, 'pubDate')), list = splitTopics(text(it, 'description'));
    if (at && list.length > 1) return { day: berlinDay(at), list: list.slice(0, 15) };
  }
  return null;
}
const RESSORT = { inland: 'Inland', ausland: 'Ausland', wirtschaft: 'Wirtschaft', wissen: 'Wissen', investigativ: 'Investigativ', faktenfinder: 'Faktenfinder' };
/** Schlagzeilen: nur Artikel, keine Videos und Sendungsseiten */
export function parseItems(xml, max = 15) {
  const seen = new Set(), out = [];
  for (const it of itemsOf(xml)) {
    const link = line(it, 'link'), title = line(it, 'title'), at = iso(line(it, 'pubDate'));
    if (host(link) !== 'www.tagesschau.de' || !title || seen.has(link)) continue;
    const p = new URL(link).pathname.split('/'), ressort = RESSORT[p[1]];
    if (!ressort || /^(video|audio)-/.test(p.at(-1))) continue;
    seen.add(link);
    out.push({ title, text: line(it, 'description').slice(0, 400), link, at, ressort });
    if (out.length >= max) break;
  }
  return out;
}
/** Alles zusammen. Fällt ein Feed aus, kommt der Rest trotzdem; fallen alle aus, gibt es einen Fehler. */
export async function loadNews(f = fetch) {
  const one = async (k, parse) => {
    const r = await f(FEEDS[k], { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Tagesschau antwortet nicht (${r.status})`);
    return parse(await r.text());
  };
  const [a, t, i] = await Promise.allSettled([one('audio', parseAudio), one('topics', parseTopics), one('items', parseItems)]);
  for (const x of [a, t, i]) if (x.status === 'rejected') console.error('News', x.reason);
  if (a.status === 'rejected' && t.status === 'rejected' && i.status === 'rejected') throw new Error('Die Tagesschau ist gerade nicht erreichbar.');
  return { fetched: new Date().toISOString(), audio: a.value ?? null, topics: t.value ?? null, items: i.value ?? [] };
}

/* ---------- Mitteilungen ---------- */
/** 18 Uhr: neueste Folge. null = es gibt gerade keine frische */
export function audioMsg(news, nowMs) {
  const a = news.audio; if (!a || nowMs - Date.parse(a.at) > 6 * 3600e3) return null;
  return { title: 'Nachrichten in 100 Sekunden', body: `Neueste Folge von ${berlinTime(a.at)} Uhr. Antippen und anhören.`, url: '#/news', tag: 'news-100' };
}
/** 21 Uhr: Themen der heutigen Tagesschau. null = noch nicht da; mit last: dann die Schlagzeilen von heute */
export function dayMsg(news, day, last = false) {
  const ok = news.topics?.day === day, list = ok ? news.topics.list : last ? news.items.filter(x => x.at && berlinDay(x.at) === day).map(x => x.title) : [];
  if (!list.length) return null;
  const n = 5, rest = list.length - n;
  return { title: ok ? 'Das war heute wichtig' : 'Schlagzeilen von heute', body: list.slice(0, n).map(x => '• ' + x).join('\n') + (rest > 0 ? `\nund ${rest} ${rest === 1 ? 'weiteres' : 'weitere'}` : ''), url: '#/news', tag: 'news-tag' };
}

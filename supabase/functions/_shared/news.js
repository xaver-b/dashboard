// Themen der 20-Uhr-Tagesschau mit kurzem Text, aus den öffentlichen RSS-Feeds der Tagesschau (privat und nicht-kommerziell erlaubt: tagesschau.de/infoservices/rssfeeds).
// Keine KI: Alle Texte sind von der Redaktion, hier wird nur ausgewählt und gekürzt. Geprüft in src/lib/news.test.mjs.
const BASE = 'https://www.tagesschau.de';
export const FEEDS = {
  topics: BASE + '/multimedia/sendung/tagesschau_20_uhr/podcast-ts2000-audio-100~podcast.xml',
};
/** Hier stehen die Artikel, aus denen die kurzen Texte kommen */
export const ARTICLES = ['', '/inland', '/ausland', '/wirtschaft', '/wissen'].map(p => `${BASE}${p}/index~rss2.xml`);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const char = n => { try { return String.fromCodePoint(n); } catch { return ''; } };
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, c) => (c[0] !== '#' ? NAMED[c] ?? m : char(/^#x/i.test(c) ? parseInt(c.slice(2), 16) : +c.slice(1))));
const raw = (xml, tag) => { const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml); return !m ? '' : /^\s*<!\[CDATA\[/.test(m[1]) ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '') : decode(m[1]); };
const text = (xml, tag) => raw(xml, tag).replace(/<[^>]*>/g, ' ').replace(/[ \t]+/g, ' ').trim();
const line = (xml, tag) => text(xml, tag).replace(/\s+/g, ' ');
const itemsOf = xml => [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
const iso = s => { const t = Date.parse(s); return Number.isNaN(t) ? null : new Date(t).toISOString(); };
const berlinDay = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });
const host = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.hostname : ''; } catch { return ''; } };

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
    if (at && list.length > 1) return { day: berlinDay(at), at, list: list.slice(0, 15) };
  }
  return null;
}
const RESSORT = ['inland', 'ausland', 'wirtschaft', 'wissen', 'investigativ', 'faktenfinder'];
/** Artikel (keine Videos und Sendungsseiten) mit ihrem kurzen Text */
export function parseArticles(xml) {
  const out = [];
  for (const it of itemsOf(xml)) {
    const link = line(it, 'link'), title = line(it, 'title'), about = line(it, 'description').replace(/([.!?]) Von (\p{Lu}[\p{L}.-]*,? ?(und |von )?){2,8}$/u, '$1').slice(0, 400), at = iso(line(it, 'pubDate'));
    if (host(link) !== 'www.tagesschau.de' || !title || !about || !at) continue;
    const p = new URL(link).pathname.split('/');
    if (RESSORT.includes(p[1]) && !/^(video|audio)-/.test(p.at(-1))) out.push({ title, text: about, link, at });
  }
  return out;
}

/* ---------- Welcher Artikel gehört zu welchem Thema? ---------- */
// Verglichen werden die Wörter; seltene zählen mehr. Im Zweifel gibt es keinen Text, ein falscher wäre schlimmer.
const STOP = new Set('aber alle auch aufs beim dass dem den der des die das durch eine einem einen einer eines erneut fall fuer gegen haben hat ihre immer kann kein keine mehr mit nach neue neuen neuer neues noch nicht oder ohne seit sich sind soll sollen sowie ueber unter vom von vor war warum was weiter wegen wenn werden wie wieder will wird wollen zum zur zwischen nur jahr jahre jahres jahren tage prozent millionen milliarden euro deutsche deutschen deutscher deutschland laeuft plant'.split(' '));
const words = s => [...new Set((s.replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue').replace(/ß/g, 'ss').match(/[\p{L}\d]+/gu) || [])
  .filter(w => (w.length > 3 || /^[A-Z]{2,}$/.test(w)) && !/^\d+$/.test(w)).map(w => w.toLowerCase()).filter(w => !STOP.has(w)))];
function same(a, b) {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5) return false;
  if (a.includes(b) || b.includes(a)) return true; // Pflegeheim – Pflegeheime
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return i >= 5 && i >= Math.min(a.length, b.length) - 2; // Serbien – serbischer, aber nicht Bundesrat – Bundesliga
}
/** Zu jedem Thema { text, link } oder null. at = Beginn der Sendung */
export function matchTexts(topics, articles, at) {
  const t0 = Date.parse(at), seen = new Set();
  const A = articles.filter(a => { const d = Date.parse(a.at) - t0, neu = !seen.has(a.link); seen.add(a.link); return neu && d > -30 * 3600e3 && d < 4 * 3600e3; })
    .map(a => ({ a, head: words(a.title + ' ' + new URL(a.link).pathname.split('/').at(-1)), body: words(a.text) }));
  const has = (list, w) => list.some(x => same(w, x));
  const rare = w => 0.3 + Math.log((A.length + 1) / (1 + A.filter(x => has(x.head, w) || has(x.body, w)).length));
  const used = new Set();
  return topics.map(t => {
    const W = words(t).map(w => [w, rare(w)]), total = W.reduce((s, [, r]) => s + r, 0); let best = null;
    for (const x of A) {
      let score = 0, n = 0, inHead = 0;
      for (const [w, r] of W) if (has(x.head, w)) { score += r; n++; inHead++; } else if (has(x.body, w)) { score += r * 0.85; n++; }
      score /= total;
      const sure = (n >= 2 && score >= 0.55) || (n >= 3 && inHead >= 2 && score >= 0.33) || (n >= 4 && score >= 0.45);
      if (sure && !used.has(x.a.link) && (!best || score > best.score)) best = { score, a: x.a };
    }
    if (!best) return null;
    used.add(best.a.link); return { text: best.a.text, link: best.a.link };
  });
}

/** Themen der letzten Sendung mit Texten. onlyDay: gibt es für diesen Tag noch keine Themen, kommt null (ohne die Artikel zu laden).
 *  @param {typeof fetch} f @param {string | null} onlyDay */
export async function loadNews(f = fetch, onlyDay = null) {
  const get = async u => {
    const r = await f(u, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Tagesschau antwortet nicht (${r.status})`);
    return r.text();
  };
  let topics;
  try { topics = parseTopics(await get(FEEDS.topics)); } catch (e) { console.error('News', e); }
  if (onlyDay && topics?.day !== onlyDay) return null;
  if (!topics) throw new Error('Die Tagesschau ist gerade nicht erreichbar.');
  // Fällt hier etwas aus, fehlen nur Texte
  const got = await Promise.allSettled(ARTICLES.map(async u => parseArticles(await get(u))));
  for (const x of got) if (x.status === 'rejected') console.error('News', x.reason);
  const info = matchTexts(topics.list, got.flatMap(x => x.value || []), topics.at);
  return { fetched: new Date().toISOString(), topics: { ...topics, info }, audio: null, items: [] }; // audio und items: nur noch für ältere App-Versionen
}

/* ---------- Mitteilung nach der 20-Uhr-Tagesschau ---------- */
const cut = (s, max) => { const a = /^.{30,}?[.!?](?=\s|$)/.exec(s)?.[0] || s; return a.length <= max ? a : a.slice(0, max).replace(/\s+\S*$/, '') + ' …'; };
/** Alle Themen; die ersten drei, zu denen es einen Text gibt, mit einem kurzen Satz dazu */
export function dayMsg(news) {
  const { list, info = [] } = news.topics; let left = 3;
  const body = list.map((t, i) => '• ' + t + (info[i] && left-- > 0 ? '\n' + cut(info[i].text, 150) : '')).join('\n');
  return { title: 'Die Themen der Tagesschau', body, url: '#/news', tag: 'news-tag' };
}

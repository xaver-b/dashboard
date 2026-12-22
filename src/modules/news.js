import { esc, fmtDate } from '../lib/util.js';
import { empty } from '../lib/ui.js';
import * as news from '../lib/news.js';
import { listenRow, when } from './news-parts.js';

const safeLink = u => (/^https:\/\/www\.tagesschau\.de\//.test(u) ? u : 'https://www.tagesschau.de/');

export default {
  id: 'news', title: 'News', icon: '📰',
  mount(root) {
    function paint() {
      const n = news.getNews(), st = news.state, t = n?.topics;
      root.innerHTML = `<div class="nw">
        <div class="nw-top"><span class="small">${n ? `Stand: ${esc(when(n.fetched))}` : ''}</span><button class="btn ghost small" data-nload ${st.loading ? 'disabled' : ''}>${st.loading ? 'Lädt…' : 'Aktualisieren'}</button></div>
        ${st.error ? `<p class="err">${esc(st.error)}</p>` : ''}
        ${!n ? `<div class="card">${st.loading ? '<p class="muted">Lädt…</p>' : empty('Noch keine News geladen', news.wifiOnly() ? 'Du hast „Nur im WLAN“ eingeschaltet. Tippe auf „Aktualisieren“, wenn du im WLAN bist.' : 'Tippe auf „Aktualisieren“.')}</div>` : ''}
        <div class="card">${listenRow(n?.audio)}</div>
        ${t ? `<div class="card"><div class="card-h"><h2>Themen der Tagesschau</h2><span class="small">${esc(fmtDate(t.day))}</span></div><ul class="nw-topics">${t.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${n?.items?.length ? `<div class="card"><div class="card-h"><h2>Schlagzeilen</h2></div><div class="list">${n.items.map(x => `<a class="nw-item" href="${esc(safeLink(x.link))}" target="_blank" rel="noopener noreferrer"><b>${esc(x.title)}</b>${x.text ? `<span class="nw-text">${esc(x.text)}</span>` : ''}<span class="small">${esc(x.ressort)}${x.at ? ', ' + esc(when(x.at)) : ''}</span></a>`).join('')}</div></div>` : ''}
        <p class="small nw-src">Texte: tagesschau.de. <a href="#/einstellungen">Mobile Daten einstellen</a></p></div>`;
    }
    root.addEventListener('click', e => { if (e.target.closest('[data-nload]')) news.refresh(); });
    const off = news.onNews(paint);
    paint();
    news.refresh({ auto: true });
    return off;
  }
};

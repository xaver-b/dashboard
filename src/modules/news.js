import { esc, fmtDate, fmtTime, isoDate, relDay } from '../lib/util.js';
import { empty } from '../lib/ui.js';
import * as news from '../lib/news.js';
import './news.css';

const when = iso => { const d = new Date(iso), r = relDay(isoDate(d)); return `${r[0].toUpperCase()}${r.slice(1)}, ${fmtTime(d)} Uhr`; };
const safeLink = u => (/^https:\/\/www\.tagesschau\.de\//.test(u) ? u : 'https://www.tagesschau.de/');

export default {
  id: 'news', title: 'News', icon: '📰',
  mount(root) {
    function paint() {
      const n = news.getNews(), st = news.state, list = news.topics();
      root.innerHTML = `<div class="nw">
        <div class="nw-top"><span class="small">${n ? `Stand: ${esc(when(n.fetched))}` : ''}</span><button class="btn ghost small" data-nload ${st.loading ? 'disabled' : ''}>${st.loading ? 'Lädt…' : 'Aktualisieren'}</button></div>
        ${st.error ? `<p class="err">${esc(st.error)}</p>` : ''}
        ${!n ? `<div class="card">${st.loading ? '<p class="muted">Lädt…</p>' : empty('Noch keine News geladen', news.wifiOnly() ? 'Du hast „Nur im WLAN“ eingeschaltet. Tippe auf „Aktualisieren“, wenn du im WLAN bist.' : 'Tippe auf „Aktualisieren“.')}</div>` : ''}
        ${list.length ? `<div class="card"><div class="card-h"><h2>Themen der Tagesschau</h2><span class="small">${esc(fmtDate(n.topics.day))}</span></div>
          <div class="nw-list">${list.map(x => { const in_ = `<b>${esc(x.title)}</b>${x.text ? `<span class="nw-text">${esc(x.text)}</span>` : ''}`; return x.link ? `<a class="nw-item" href="${esc(safeLink(x.link))}" target="_blank" rel="noopener noreferrer">${in_}</a>` : `<div class="nw-item">${in_}</div>`; }).join('')}</div></div>` : ''}
        <p class="small nw-src">Texte: tagesschau.de. Antippen öffnet den ganzen Artikel, wenn es einen gibt. <a href="#/einstellungen">Mobile Daten einstellen</a></p></div>`;
    }
    root.addEventListener('click', e => { if (e.target.closest('[data-nload]')) news.refresh(); });
    const off = news.onNews(paint);
    paint();
    news.refresh({ auto: true });
    return off;
  }
};

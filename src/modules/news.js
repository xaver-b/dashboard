import { esc, fmtDate } from '../lib/util.js';
import { empty } from '../lib/ui.js';
import * as news from '../lib/news.js';
import { playerRow, when, mmss } from './news-player.js';

const safeLink = u => (/^https:\/\/www\.tagesschau\.de\//.test(u) ? u : 'https://www.tagesschau.de/');

export default {
  id: 'news', title: 'News', icon: '📰',
  mount(root) {
    const episodes = () => { const n = news.getNews()?.audio, s = news.getSaved(); return [n, s && s.url !== n?.url ? s : null].filter(Boolean); };
    let sliding = false;
    function paint() {
      const n = news.getNews(), eps = episodes(), st = news.state, t = n?.topics;
      root.innerHTML = `<div class="nw">
        <div class="nw-top"><span class="small">${n ? `Stand: ${esc(when(n.fetched))}` : ''}</span><button class="btn ghost small" data-nload ${st.loading ? 'disabled' : ''}>${st.loading ? 'Lädt…' : 'Aktualisieren'}</button></div>
        ${st.error ? `<p class="err">${esc(st.error)}</p>` : ''}
        ${!n && !eps.length ? `<div class="card">${st.loading ? '<p class="muted">Lädt…</p>' : empty('Noch keine News geladen', news.wifiOnly() ? 'Du hast „Nur im WLAN“ eingeschaltet. Tippe auf „Aktualisieren“, wenn du im WLAN bist.' : 'Tippe auf „Aktualisieren“.')}</div>` : ''}
        ${eps.length ? `<div class="card">${eps.map(e => `<div class="nw-ep">${playerRow(e, { full: true })}</div>`).join('')}</div>` : ''}
        ${t ? `<div class="card"><div class="card-h"><h2>Themen der Tagesschau</h2><span class="small">${esc(fmtDate(t.day))}</span></div><ul class="nw-topics">${t.list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${n?.items?.length ? `<div class="card"><div class="card-h"><h2>Schlagzeilen</h2></div><div class="list">${n.items.map(x => `<a class="nw-item" href="${esc(safeLink(x.link))}" target="_blank" rel="noopener noreferrer"><b>${esc(x.title)}</b>${x.text ? `<span class="nw-text">${esc(x.text)}</span>` : ''}<span class="small">${esc(x.ressort)}${x.at ? ', ' + esc(when(x.at)) : ''}</span></a>`).join('')}</div></div>` : ''}
        <p class="small nw-src">Texte und Ton: tagesschau.de. <a href="#/einstellungen">Mobile Daten einstellen</a></p></div>`;
    }
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const ep = u => episodes().find(x => x.url === u);
      if (b.hasAttribute('data-nload')) news.refresh();
      else if (b.dataset.nplay && ep(b.dataset.nplay)) news.toggle(ep(b.dataset.nplay));
      else if (b.dataset.nsave && ep(b.dataset.nsave)) news.save(ep(b.dataset.nsave));
    });
    root.addEventListener('input', e => { if (e.target.hasAttribute('data-nseek')) { sliding = true; root.querySelector('[data-npos]').textContent = mmss(+e.target.value); } });
    root.addEventListener('change', e => { if (e.target.hasAttribute('data-nseek')) { sliding = false; news.seek(+e.target.value); } });
    const off = news.onNews(k => {
      if (k !== 'pos') return paint();
      const s = root.querySelector('[data-nseek]'); if (!s || sliding) return;
      s.value = news.state.pos; root.querySelector('[data-npos]').textContent = mmss(news.state.pos);
    });
    paint();
    news.prepare().catch(() => {});
    news.refresh({ auto: true });
    return off;
  }
};

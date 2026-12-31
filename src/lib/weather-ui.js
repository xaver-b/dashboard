// Vorhersage für 5 Tage: öffnet sich beim Tippen aufs Wetter oben rechts
import { esc, today, fmtDate } from './util.js';
import { sheet } from './ui.js';
import { wmo } from './weather.js';
import { openPlace } from './place-ui.js';

export function weatherSheet(w, place, onPlace) {
  if (!w?.daily || !place) return openPlace(onPlace);
  const d = w.daily, R = Math.round, lo = Math.min(...d.temperature_2m_min), hi = Math.max(...d.temperature_2m_max), span = Math.max(1, hi - lo), x = v => ((v - lo) / span * 100).toFixed(1);
  const rows = d.time.slice(0, 5).map((t, i) => {
    const [ic, tx] = wmo(d.weather_code[i]), rain = d.precipitation_probability_max[i], a = d.temperature_2m_min[i], b = d.temperature_2m_max[i];
    return `<div class="wx-d"><b>${t === today() ? 'Heute' : esc(fmtDate(t, { weekday: 'short' }))}</b><span class="wx-i" role="img" aria-label="${esc(tx)}">${ic}</span><span class="wx-r num">${rain >= 10 ? `<span class="sr">Regen </span>${rain} %` : ''}</span><span class="num wx-lo">${R(a)}°</span><span class="wx-b" aria-hidden="true"><i style="left:${x(a)}%;right:${(100 - x(b)).toFixed(1)}%"></i></span><span class="num wx-hi">${R(b)}°</span></div>`;
  }).join('');
  const s = sheet(`Wetter in ${place.name}`.replace('in Mein Standort', 'an deinem Standort'), `<div class="wx">${rows}</div><div class="btn-row"><button class="btn ghost" data-place>Ort ändern</button></div>`);
  s.el.querySelector('[data-place]').onclick = () => { s.close(); openPlace(onPlace); };
}

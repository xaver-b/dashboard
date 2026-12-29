// Themen-Auswahl: in den Einstellungen und als Blatt über den Knopf „Themen“
import { esc } from './util.js';
import { sheet } from './ui.js';
import { ACCENTS } from './black.js';
import { THEMES, getThemePref, setThemePref, getAccent, setAccent, getLoft, setLoft, onTheme } from './theme.js';

const html = () => {
  const th = getThemePref(), color = getAccent(), own = !ACCENTS.some(([c]) => c === color);
  return `<div class="th-grid">${THEMES.map(([k, n]) => `<button class="th th-${k}" data-pref="${k}" aria-pressed="${th === k}"><span class="th-pic" aria-hidden="true"><i></i><i></i><i></i></span>${n}</button>`).join('')}</div>
    ${th === 'dark' || (th === 'auto' && document.documentElement.dataset.theme === 'dark') ? `<div class="th-more"><span class="small">Farbe</span><div class="th-colors">${ACCENTS.map(([c, n]) => `<button data-accent="${c}" style="--c:${c}" aria-label="${n}" title="${n}" aria-pressed="${c === color}"></button>`).join('')}</div>
      <label class="th-own"><input type="color" value="${esc(color)}" data-own><span>Eigene Farbe${own ? ` <b class="num">${esc(color)}</b>` : ''}</span></label></div>` : ''}
    ${th === 'loft' ? `<div class="th-more"><div class="seg">${[['auto', 'Automatisch'], ['day', 'Tag'], ['eve', 'Abend']].map(([k, n]) => `<button data-loft="${k}" class="${getLoft() === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <p class="small">${getLoft() === 'auto' ? 'Wechselt mit Sonnenaufgang und Sonnenuntergang.' : 'Bleibt immer so.'}</p></div>` : ''}`;
};
/** Zeichnet die Auswahl in el und hält sie aktuell. Gibt eine Aufräum-Funktion zurück */
export function mountThemes(el) {
  let picking = false; // Farbwähler offen: nicht neu zeichnen, sonst schließt er sich
  const paint = () => { if (!picking) el.innerHTML = html(); };
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.pref) setThemePref(b.dataset.pref); else if (b.dataset.accent) setAccent(b.dataset.accent); else if (b.dataset.loft) setLoft(b.dataset.loft); });
  el.addEventListener('input', e => { if (e.target.matches('[data-own]')) { picking = true; setAccent(e.target.value); picking = false; } });
  el.addEventListener('change', e => { if (e.target.matches('[data-own]')) setAccent(e.target.value); });
  paint(); return onTheme(paint);
}
export function openThemes() { let off = () => {}; const s = sheet('Themen', '', { onClose: () => off() }); off = mountThemes(s.el); }

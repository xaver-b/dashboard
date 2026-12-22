// Blatt „Farben“: für jeden Kalender eine Farbe wählen
import { esc } from '../lib/util.js';
import { sheet, toast } from '../lib/ui.js';
import { colorList } from '../lib/calendar.js';
import { setColor, resetColors } from '../lib/cal-colors.js';

const hex = c => { // Das Farbfeld versteht nur #rrggbb, übernommene Kalender können #rgb oder #rrggbbaa haben
  const h = String(c || '').replace('#', ''); return /^[0-9a-f]{3,8}$/i.test(h) ? '#' + (h.length < 6 ? [...h.slice(0, 3)].map(x => x + x).join('') : h.slice(0, 6)) : '#3b82f6';
};
export function openColors() {
  const s = sheet('Farben', `<p class="small" style="margin-top:0">Tippe auf eine Farbe, um sie zu ändern. Das gilt auf allen deinen Geräten.</p><div class="list" id="cc-list"></div><div class="btn-row"><button class="btn" data-ok>Fertig</button><button class="btn ghost" data-all>Alle zurücksetzen</button></div>`);
  const box = s.el.querySelector('#cc-list');
  const draw = () => {
    box.innerHTML = colorList().map(c => `<div class="item"><label class="main cc-row"><input type="color" data-key="${esc(c.key)}" value="${esc(hex(c.color))}"><span class="t">${esc(c.name)}</span></label><button class="btn ghost small" data-std="${esc(c.key)}" aria-label="${esc(c.name)}: Standardfarbe" ${c.color === c.std ? 'style="visibility:hidden"' : ''}>Standard</button></div>`).join('');
  };
  draw();
  // Nicht neu zeichnen, solange die Farbauswahl offen ist, sonst klappt sie zu
  box.addEventListener('change', e => { const k = e.target.dataset.key; if (!k) return; setColor(k, e.target.value); box.querySelector(`[data-std="${CSS.escape(k)}"]`).style.visibility = ''; });
  box.addEventListener('click', e => { const b = e.target.closest('[data-std]'); if (b) { setColor(b.dataset.std, null); draw(); } });
  s.el.querySelector('[data-ok]').onclick = () => s.close();
  s.el.querySelector('[data-all]').onclick = () => { resetColors(); draw(); toast('Standardfarben sind wieder da'); };
}

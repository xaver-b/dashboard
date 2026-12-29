// Blatt zum Einstellen des Orts fürs Wetter (Einstellungen und Startseite am iPhone)
import { esc } from './util.js';
import { sheet, toast, empty } from './ui.js';
import { getPlace, setPlace, searchPlace, locate } from './weather.js';

export function openPlace(done = () => {}) {
  const p = getPlace();
  const s = sheet('Ort fürs Wetter', `${p ? `<p class="muted" style="margin:0 0 10px">Gerade eingestellt: ${esc(p.name)}</p>` : ''}<form class="row"><input name="q" aria-label="Ort suchen" placeholder="Ort suchen, z. B. München" autocomplete="off"><button class="btn" style="flex:none">Suchen</button></form>
    <div class="list" data-res></div><div class="btn-row"><button class="btn ghost" data-loc>Meinen Standort verwenden</button></div>`);
  const take = place => { setPlace(place); s.close(); done(); }, res = s.el.querySelector('[data-res]');
  s.el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const q = e.target.q.value.trim(); if (!q) return;
    try {
      const r = await searchPlace(q);
      res.innerHTML = r.map((x, i) => `<button class="item" data-i="${i}"><span class="main"><span class="t">${esc(x.name)}</span><span class="s">${esc(x.region)}</span></span></button>`).join('') || empty('Nichts gefunden');
      res.querySelectorAll('[data-i]').forEach(b => b.onclick = () => take(r[+b.dataset.i]));
    } catch { toast('Suche nicht möglich (offline?)'); }
  };
  s.el.querySelector('[data-loc]').onclick = async () => { try { take(await locate()); } catch (e) { toast(e.message); } };
}

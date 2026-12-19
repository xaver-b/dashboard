import { esc } from '../lib/util.js';
import { MODULES } from './index.js';
export default {
  id: 'mehr', title: 'Alle Module', short: 'Mehr', icon: '☰', hidden: true,
  mount(root) {
    root.innerHTML = `<div class="more-grid">${MODULES.filter(m => m.id !== 'mehr').map(m => `<a class="card more-tile" href="#/${m.id}"><span>${m.icon}</span><b>${esc(m.title)}</b></a>`).join('')}</div>
    <style>.more-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.more-grid .card+.card{margin-top:0}.more-tile{display:flex;flex-direction:column;gap:8px;text-decoration:none;color:inherit;min-height:100px;justify-content:center}.more-tile span{font-size:30px}.more-tile b{font-size:15px}@media(min-width:700px){.more-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}</style>`;
  }
};

// fin-core (mit Chart.js) kommt nicht beim Start mit, sondern kurz danach im Hintergrund. Dann ist Finanzen beim Öffnen sofort fertig.
import './fin.css';
import { getDoc, onChange } from '../lib/store.js';
import { docSession } from '../lib/docsession.js';
import { finBalance } from '../lib/finance.js';
import { bookSubs } from '../lib/fin-subs.js';
import { toast } from '../lib/ui.js';
import { onTheme } from '../lib/theme.js';
import { detectLegacy } from '../lib/importer.js';

let finCore = null;
const loadCore = () => import('./fin-core.js').then(m => finCore = m);
loadCore().catch(() => {}); // klappt es jetzt nicht, wird es beim Öffnen noch einmal versucht

const clone = o => JSON.parse(JSON.stringify(o));
const eur = v => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(v);


export default {
  id: 'finanzen', title: 'Finanzen', icon: '💶',
  mount(root, { params }) {
    const banner = document.createElement('div');
    const host = document.createElement('div');
    root.append(banner, host);
    bookSubs();
    const doc = docSession('finanzen');
    const api = {
      load: doc.load,
      save: s => { doc.save(s); paintBanner(); },
      toast, onTheme, firstRun: false,
      onImported: () => paintBanner()
    };
    let core = null, alive = true, stale = false;
    // Änderung vom anderen Gerät, während ein Blatt offen ist: nach dem Schließen neu laden
    const refresh = () => { if (!core || !stale || core.isBusy()) return; stale = false; core.reload(); paintBanner(); };
    root.addEventListener('click', () => { if (stale) setTimeout(refresh, 400); });

    function paintBanner() {
      const has = getDoc('finanzen');
      const legacy = !has && detectLegacy().fin;
      if (!legacy) { banner.innerHTML = ''; return; }
      banner.innerHTML = `<div class="card" style="margin-bottom:14px"><div class="card-h"><h2>Daten aus der alten FINANZEN-App gefunden</h2></div>
        <p class="muted">${legacy.tx.length} Buchungen, Stand ${eur(finBalance(legacy))}. Willst du sie übernehmen?</p>
        <div class="btn-row"><button class="btn" data-imp>Jetzt übernehmen</button></div></div>`;
    }
    banner.addEventListener('click', e => {
      if (!e.target.closest('[data-imp]')) return;
      const d = detectLegacy().fin;
      if (d && core && core.importState(clone(d))) { toast(`Übernommen: ${d.tx.length} Buchungen`); paintBanner(); }
    });
    paintBanner();
    const show = () => {
      if (!alive) return;
      host.innerHTML = '';
      core = finCore.mountFinCore(host, api);
      if (params.get('neu')) setTimeout(() => core && core.openNew(), 200);
    };
    if (finCore) show();
    else host.innerHTML = '<p class="muted" style="padding:20px 4px">Lädt…</p>', loadCore().then(show).catch(e => { host.innerHTML = '<p class="muted">Finanzen konnten nicht geladen werden: ' + e.message + '</p>'; });

    const off = onChange((t, src) => { if (core && t === 'docs' && src === 'remote') { stale = true; refresh(); } });
    return () => { alive = false; off(); core && core.destroy(); };
  }
};

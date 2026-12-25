import { mountAbiCore } from './abi-core.js';
import './abi.css';
import { getDoc, putDoc, onChange } from '../lib/store.js';
import { docSession } from '../lib/docsession.js';
import { toast } from '../lib/ui.js';
import { detectLegacy, parseAbi } from '../lib/importer.js';

const clone = o => JSON.parse(JSON.stringify(o));

/** Kurzfassung für die Startseite */
export function abiSummary(M) {
  if (!M) return null;
  const P = M.P;
  const vals = [];
  Object.values(M.V || {}).forEach(a => a.forEach(v => { if (typeof v === 'number') vals.push(v); }));
  const schnitt = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : null;
  let note = null, noteExakt = null;
  if (P != null && P >= 300 && !(M.complete && M.zul?.bv === 'r')) { // alle Noten da, aber eine Bedingung nicht erfüllt: keine Abi-Note
    note = Math.max(10, Math.floor((1020 - P) / 18)) / 10;
    noteExakt = Math.floor(Math.max(100, (1020 - P) / 1.8) + 1e-6) / 100;
  }
  return { note, noteExakt, punkte: P, schnittPunkte: schnitt, anzahlHalbjahre: vals.length, complete: !!M.complete, offen: (M.todo || []).length, updated: new Date().toISOString() };
}

export default {
  id: 'abi', title: 'Abinoten', short: 'Abi', icon: '🎓',
  mount(root) {
    const banner = document.createElement('div');
    const host = document.createElement('div');
    root.append(banner, host);
    let lastSummary = '', stale = false;
    const doc = docSession('abi');
    const api = {
      load: doc.load,
      save: (S, M) => {
        doc.save(S);
        const sm = abiSummary(M), key = JSON.stringify({ ...sm, updated: 0 });
        if (key !== lastSummary) { lastSummary = key; putDoc('abi_summary', sm); }
        banner.innerHTML = '';
      },
      toast
    };
    const core = mountAbiCore(host, api);

    function paintBanner() {
      if (getDoc('abi')) { banner.innerHTML = ''; return; }
      const legacy = detectLegacy().abi;
      banner.innerHTML = `<div class="card" style="max-width:760px;margin:0 auto 14px"><div class="card-h"><h2>Noten aus dem alten Abi-Rechner übernehmen</h2></div>
        ${legacy ? `<p class="muted">Auf diesem Gerät habe ich Daten deines alten Abi-Rechners gefunden (${legacy.subs.length} Fächer).</p><div class="btn-row"><button class="btn" data-imp="auto">Jetzt übernehmen</button></div>`
        : `<ol class="muted" style="padding-left:20px;margin:6px 0"><li>Alten Abi-Rechner öffnen → Tab <b>„Fächer“</b> → ganz unten <b>„Daten kopieren“</b>.</li><li>Hier einfügen und auf „Übernehmen“ tippen.</li></ol>
           <textarea id="abi-imp" placeholder="Kopierte Daten hier einfügen" style="min-height:80px;font:13px ui-monospace,monospace"></textarea><div class="btn-row"><button class="btn" data-imp="paste">Übernehmen</button><button class="btn ghost" data-imp="skip">Neu anfangen</button></div>`}</div>`;
    }
    banner.addEventListener('click', e => {
      const b = e.target.closest('[data-imp]'); if (!b) return;
      const k = b.dataset.imp;
      // „Neu anfangen“: den aktuellen Stand einmal speichern (ein Klick auf den aktiven Tab löst das Speichern aus)
      if (k === 'skip') { const t = host.querySelector('[data-a="tab"].on'); t && t.click(); return; }
      const d = k === 'auto' ? detectLegacy().abi : parseAbi(banner.querySelector('#abi-imp').value);
      if (!d) { toast('Das sind keine gültigen Abi-Rechner-Daten'); return; }
      if (core.importData(clone(d))) toast(`Übernommen: ${d.subs.length} Fächer`);
    });
    paintBanner();

    // Änderung vom anderen Gerät, während ein Feld offen ist: danach neu laden
    const refresh = () => { if (!stale || core.isBusy()) return; stale = false; core.reload(); paintBanner(); };
    root.addEventListener('click', () => { if (stale) setTimeout(refresh, 400); });
    const off = onChange((t, src) => { if (t === 'docs' && src === 'remote') { stale = true; refresh(); } });
    return () => { off(); core.destroy(); };
  }
};

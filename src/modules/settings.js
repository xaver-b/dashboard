import { esc, ls } from '../lib/util.js';
import { toast, confirmBox } from '../lib/ui.js';
import { sb, getConfig } from '../lib/supabase.js';
import { status, sync, pendingCount, exportAll, getDoc, putDoc, onChange } from '../lib/store.js';
import { getThemePref, setThemePref } from '../lib/theme.js';
import { detectLegacy, parseAbi, parseFin, saveFin } from '../lib/importer.js';
import { publishWidgetData } from '../lib/summary.js';
import { getPlace, setPlace } from '../lib/weather.js';

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });

export default {
  id: 'einstellungen', title: 'Einstellungen', icon: '⚙️', hidden: true,
  mount(root) {
    let email = '';
    try { sb().auth.getUser().then(r => { email = r.data?.user?.email || ''; const el = root.querySelector('#st-mail'); if (el) el.textContent = email; }).catch(() => {}); } catch { /* Demo ohne Supabase */ }
    function paint() {
      const th = getThemePref(), lg = detectLegacy(), cfg = getConfig(), place = getPlace();
      const ep = ls.get('dash:widget:endpoint', '');
      root.innerHTML = `<div style="max-width:760px;margin:0 auto" class="grid">
      <div class="card"><div class="card-h"><h2>Darstellung</h2></div>
        <div class="seg">${[['auto', 'Wie System'], ['light', 'Hell'], ['warm', 'Warm'], ['dark', 'Dunkel']].map(([k, n]) => `<button data-pref="${k}" class="${th === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>

      <div class="card"><div class="card-h"><h2>Synchronisation</h2><button class="btn ghost small" data-sync>Jetzt synchronisieren</button></div>
        <p class="muted" style="margin:0">Status: <b>${esc({ ok: 'alles synchron', syncing: 'läuft…', pending: 'Änderungen warten', offline: 'offline', error: 'Fehler', local: 'Demo-Modus', idle: '–' }[status.state] || status.state)}</b>${pendingCount() ? ` · ${pendingCount()} Änderungen warten auf Upload` : ''}</p>
        ${status.error ? `<p class="err">${esc(status.error)}</p>` : ''}
        <p class="small">Zuletzt: ${status.last ? esc(new Date(status.last).toLocaleString('de-DE')) : 'noch nie'}</p></div>

      <div class="card"><div class="card-h"><h2>Alte Daten übernehmen</h2></div>
        <p class="small">Die alten Apps werden dabei nicht verändert. Ein Import ersetzt die Daten im jeweiligen Modul.</p>
        <h3 style="font-size:15px;margin-top:12px">Abi-Rechner</h3>
        ${lg.abi ? `<p class="muted">Auf diesem Gerät gefunden: ${lg.abi.subs.length} Fächer.</p><div class="btn-row"><button class="btn" data-imp-abi-auto>Gefundene Noten übernehmen</button></div>` : ''}
        <p class="small">Im alten Abi-Rechner: Tab „Fächer“ → „Daten kopieren“, dann hier einfügen:</p>
        <textarea id="st-abi" style="min-height:70px;font:13px ui-monospace,monospace" placeholder="Kopierte Abi-Daten"></textarea>
        <div class="btn-row"><button class="btn ghost" data-imp-abi>Abi-Daten übernehmen</button></div>
        <h3 style="font-size:15px;margin-top:16px">FINANZEN</h3>
        ${lg.fin ? `<p class="muted">Auf diesem Gerät gefunden: ${lg.fin.tx.length} Buchungen.</p><div class="btn-row"><button class="btn" data-imp-fin-auto>Gefundene Buchungen übernehmen</button></div>` : ''}
        <p class="small">In der alten FINANZEN-App: „Mehr“ → „Backup exportieren“, dann die Datei hier wählen:</p>
        <div class="btn-row"><button class="btn ghost" data-imp-fin>Backup-Datei wählen</button></div><input type="file" id="st-fin" accept=".json,application/json" hidden></div>

      <div class="card"><div class="card-h"><h2>Wetter-Ort</h2></div>
        <p class="muted" style="margin:0">${place ? esc(place.name) + (place.region ? ', ' + esc(place.region) : '') : 'Noch nicht festgelegt – auf der Startseite auswählen.'}</p>
        ${place ? '<div class="btn-row"><button class="btn ghost" data-place>Ort ändern</button></div>' : ''}</div>

      <div class="card"><div class="card-h"><h2>Widgets</h2></div>
        <p class="small">Widget-Endpunkt für das iPhone-Widget (Claude-App) und das Windows-Widget:</p>
        <code style="display:block;word-break:break-all;background:var(--surface-2);padding:8px 10px;border-radius:10px;font-size:13px">${esc(cfg.url || 'https://DEIN-PROJEKT.supabase.co')}/functions/v1/summary?token=DEIN_WIDGET_TOKEN</code>
        <label class="f"><span>Widget-Token (nur auf diesem Gerät gespeichert, für das Windows-Widget)</span><input id="st-tok" type="password" autocomplete="off" placeholder="WIDGET_TOKEN aus Supabase" value="${ep ? '••••••••' : ''}"></label>
        <div class="btn-row"><button class="btn ghost" data-tok-save>Speichern</button><button class="btn ghost" data-tok-test>Endpunkt testen</button></div>
        <pre id="st-out" class="small" style="white-space:pre-wrap;max-height:260px;overflow:auto;background:var(--surface-2);padding:8px;border-radius:10px;display:none"></pre></div>

      <div class="card"><div class="card-h"><h2>App installieren</h2></div>
        ${standalone() ? '<p class="muted" style="margin:0">✅ Läuft als installierte App.</p>' : isIOS ? '<ol class="muted" style="padding-left:20px;margin:0"><li>Diese Seite in <b>Safari</b> öffnen</li><li>Unten auf <b>Teilen</b> (□↑) tippen</li><li><b>Zum Home-Bildschirm</b> → Hinzufügen</li></ol>'
          : `<p class="muted" style="margin:0">In Edge oder Chrome: Menü <b>⋯</b> → <b>Apps</b> → <b>Diese Website als App installieren</b>.</p>${installEvt ? '<div class="btn-row"><button class="btn" data-install>Jetzt installieren</button></div>' : ''}`}</div>

      <div class="card"><div class="card-h"><h2>Konto</h2></div>
        <p class="muted" style="margin:0">Angemeldet als <b id="st-mail">${esc(email)}</b></p>
        <div class="btn-row"><button class="btn ghost" data-export>Alle Daten exportieren</button><button class="btn ghost" data-logout>Abmelden</button></div></div>
      </div>`;
    }
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pref) { setThemePref(b.dataset.pref); paint(); }
      else if (b.hasAttribute('data-sync')) { await sync(); paint(); toast(status.state === 'ok' ? 'Synchronisiert' : status.error || 'Nicht möglich'); }
      else if (b.hasAttribute('data-imp-abi-auto') || b.hasAttribute('data-imp-abi')) {
        const d = b.hasAttribute('data-imp-abi-auto') ? detectLegacy().abi : parseAbi(root.querySelector('#st-abi').value);
        if (!d) return toast('Keine gültigen Abi-Rechner-Daten');
        if (getDoc('abi') && !(await confirmBox('Abi-Daten ersetzen?', 'Im Dashboard sind schon Noten gespeichert. Sie werden durch die importierten ersetzt.', 'Ersetzen'))) return;
        d.ui = { tab: '0' }; putDoc('abi', d); toast(`Übernommen: ${d.subs.length} Fächer – öffne „Abinoten“, damit der Schnitt berechnet wird`);
      }
      else if (b.hasAttribute('data-imp-fin-auto')) {
        const d = detectLegacy().fin; if (!d) return;
        if (getDoc('finanzen') && !(await confirmBox('Finanzdaten ersetzen?', 'Im Dashboard sind schon Buchungen gespeichert. Sie werden ersetzt.', 'Ersetzen'))) return;
        saveFin({ version: 1, setup: d.setup, tx: d.tx }); toast(`Übernommen: ${d.tx.length} Buchungen`);
      }
      else if (b.hasAttribute('data-imp-fin')) root.querySelector('#st-fin').click();
      else if (b.hasAttribute('data-place')) { setPlace(null); location.hash = '#/heute'; }
      else if (b.hasAttribute('data-tok-save')) {
        const v = root.querySelector('#st-tok').value.trim();
        if (v.startsWith('••')) return toast('Unverändert');
        const cfg = getConfig();
        if (!v) { ls.del('dash:widget:endpoint'); toast('Token entfernt'); }
        else { ls.set('dash:widget:endpoint', `${cfg.url}/functions/v1/summary?token=${encodeURIComponent(v)}`); toast('Gespeichert'); }
        publishWidgetData([]); paint();
      }
      else if (b.hasAttribute('data-tok-test')) {
        const out = root.querySelector('#st-out'); out.style.display = 'block'; out.textContent = 'Lädt…';
        const ep = ls.get('dash:widget:endpoint', '');
        if (!ep) { out.textContent = 'Erst den Token speichern.'; return; }
        try { const r = await fetch(ep); const j = await r.json(); out.textContent = `HTTP ${r.status}\n` + JSON.stringify(j, null, 2); }
        catch (err) { out.textContent = 'Fehler: ' + err.message; }
      }
      else if (b.hasAttribute('data-install') && installEvt) { installEvt.prompt(); installEvt = null; }
      else if (b.hasAttribute('data-export')) {
        const blob = new Blob([JSON.stringify(exportAll(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `dashboard-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
      else if (b.hasAttribute('data-logout')) { if (await confirmBox('Abmelden?', 'Die lokal gespeicherten Daten auf diesem Gerät werden entfernt. In deinem Konto bleibt alles erhalten.', 'Abmelden', false)) { await sync(); await sb().auth.signOut(); } }
    });
    root.addEventListener('change', e => {
      if (e.target.id !== 'st-fin') return;
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      const rd = new FileReader();
      rd.onload = async () => {
        const d = parseFin(rd.result);
        if (!d) return toast('Diese Datei ist kein FINANZEN-Backup');
        if (getDoc('finanzen') && !(await confirmBox('Finanzdaten ersetzen?', `Das Backup enthält ${d.tx.length} Buchungen. Die Buchungen im Dashboard werden ersetzt.`, 'Ersetzen'))) return;
        saveFin(d); toast(`Übernommen: ${d.tx.length} Buchungen`);
      };
      rd.readAsText(f);
    });
    const off = onChange(t => { if (t === '_status') paint(); });
    paint();
    return off;
  }
};

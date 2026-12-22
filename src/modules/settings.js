import { esc, ls } from '../lib/util.js';
import { toast, confirmBox } from '../lib/ui.js';
import { sb, getConfig } from '../lib/supabase.js';
import { install } from '../lib/install.js';
import { allCalendars, calPrefs, setCalPrefs, refreshF1, subscriptions, exportCalendar } from '../lib/calendar.js';
import { addSub, removeSub, refreshSub, lastLoaded } from '../lib/cal-subs.js';
import { importDone, fromApple, deleteFromApple } from '../lib/apple-import.js';
import { runImport } from './cal-import.js';
import { openColors } from './cal-colors.js';
import { GLASS_COLORS } from '../lib/glass.js';
import { status, sync, pendingCount, exportAll, getDoc, putDoc, onChange } from '../lib/store.js';
import { getThemePref, setThemePref, getGlassColor, setGlassColor, onTheme } from '../lib/theme.js';
import { detectLegacy, parseAbi, parseFin, saveFin } from '../lib/importer.js';
import { publishWidgetData } from '../lib/summary.js';
import { getPlace, setPlace } from '../lib/weather.js';
import { wifiOnly, setWifiOnly, network } from '../lib/news.js';
import * as push from '../lib/push.js';

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
/** Belegter Gerätespeicher (Zeichen im localStorage) in MB */
function usedMB() { let n = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += k.length + (localStorage.getItem(k) || '').length; } } catch {} return n / 1e6; }
const THEMES = [['auto', 'Wie System'], ['light', 'Hell'], ['warm', 'Warm'], ['dark', 'Dunkel'], ['glass', 'Glas']];

export default {
  id: 'einstellungen', title: 'Einstellungen', icon: '⚙️', hidden: true,
  mount(root) {
    let email = '';
    sb().then(c => c.auth.getSession()).then(r => { email = r.data?.session?.user?.email || ''; const el = root.querySelector('#st-mail'); if (el) el.textContent = email; }).catch(() => { /* Demo ohne Supabase */ });
    // Darstellung und Sync-Status zeichnen sich einzeln neu, damit halb Eingetipptes in den anderen Karten stehen bleibt
    function paintTheme() {
      const th = getThemePref(), color = getGlassColor(), own = !GLASS_COLORS.some(([c]) => c === color);
      root.querySelector('#st-theme').innerHTML = `<div class="card-h"><h2>Darstellung</h2></div>
        <div class="seg theme-seg">${THEMES.map(([k, n]) => `<button data-pref="${k}" class="${th === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        ${th === 'glass' ? `<div class="glass-pick"><span class="small">Farbe vom Glas</span>
          <div class="glass-colors">${GLASS_COLORS.map(([c, n]) => `<button data-glass="${c}" class="${c === color ? 'on' : ''}" style="--c:${c}" aria-label="${n}" title="${n}" aria-pressed="${c === color}"></button>`).join('')}</div>
          <label class="glass-own"><input type="color" id="st-glass" value="${color}"><span>Eigene Farbe${own ? ` <b class="num">${color}</b>` : ''}</span></label>
          <p class="small" style="margin:10px 0 0">Helle Farben ergeben helles Glas, dunkle Farben dunkles. Die Schrift passt sich an.</p></div>` : ''}`;
    }
    function paintSync() {
      const used = usedMB();
      root.querySelector('#st-sync').innerHTML = `<div class="card-h"><h2>Synchronisation</h2><button class="btn ghost small" data-sync>Jetzt synchronisieren</button></div>
        <p class="muted" style="margin:0">Status: <b>${esc({ ok: 'alles synchron', syncing: 'läuft…', pending: 'Änderungen warten', offline: 'offline', error: 'Fehler', local: 'Demo-Modus', idle: '–' }[status.state] || status.state)}</b>${pendingCount() ? ` · ${pendingCount()} Änderungen warten auf Upload` : ''}</p>
        ${status.error ? `<p class="err">${esc(status.error)}</p>` : ''}
        ${status.full ? '<p class="err">Der Speicher auf diesem Gerät ist voll. Neue Änderungen sind erst sicher, wenn sie hochgeladen sind.</p>' : ''}
        <p class="small">Zuletzt: ${status.last ? esc(new Date(status.last).toLocaleString('de-DE')) : 'noch nie'} · Speicher auf diesem Gerät: ${used.toFixed(1).replace('.', ',')} von etwa 5 MB</p>`;
    }
    let pushBusy = false, pushErr = '';
    function paintPush() {
      const p = push.getPrefs(), on = push.isOn(), row = (k, t, s) => `<label class="check st-check"><input type="checkbox" data-push="${k}" ${p[k] ? 'checked' : ''}><span>${t}<small>${s}</small></span></label>`;
      const body = !push.supported() ? `<p class="muted" style="margin:0">${isIOS && !standalone() ? 'Auf dem iPhone geht das nur in der installierten App: Leg das Dashboard auf den Home-Bildschirm (siehe „App installieren“) und öffne es von dort.' : 'Dieser Browser kann keine Mitteilungen empfangen. Auf dem iPhone brauchst du mindestens iOS 16.4.'}</p>`
        : push.denied() ? `<p class="muted" style="margin:0">Mitteilungen sind gesperrt. ${isIOS ? 'Öffne die iPhone-Einstellungen → Mitteilungen → Dashboard und schalte „Mitteilungen erlauben“ ein.' : 'Erlaube sie im Browser über das Symbol links neben der Adresse.'} Danach die App neu öffnen.</p>`
        : on ? `<p class="small" style="margin:0 0 4px">Auf diesem Gerät eingeschaltet. Die Auswahl gilt für alle deine Geräte.</p>
          ${row('morning', 'Tagesüberblick um 7 Uhr', 'Wetter, Schule, Termine, To-dos und Training. An Schultagen auch, was heute ausfällt.')}
          ${row('evening', 'Vertretungsplan um 18 Uhr', 'Was morgen ausfällt. Kommt nur, wenn am nächsten Tag Schule ist.')}
          ${row('news100', 'Nachrichten in 100 Sekunden um 18 Uhr', 'Erinnert dich an die neueste Folge der Tagesschau auf Spotify.')}
          ${row('newsDay', 'News vom Tag um 21 Uhr', 'Die Themen der 20-Uhr-Tagesschau zum Nachlesen.')}
          ${row('todos', 'To-dos mit Uhrzeit', 'Am Fälligkeitstag zu der Uhrzeit, die du beim To-do einstellst.')}
          ${row('training', 'Training und Sport', 'Kurz bevor es losgeht.')}
          ${p.training ? `<label class="f"><span>Wie lange vor dem Training?</span><select id="st-lead">${[5, 10, 15, 30, 45, 60].map(n => `<option value="${n}" ${+p.lead === n ? 'selected' : ''}>${n} Minuten</option>`).join('')}</select></label>` : ''}
          <div class="btn-row"><button class="btn ghost" data-push-test ${pushBusy ? 'disabled' : ''}>Test schicken</button><button class="btn ghost" data-push-off ${pushBusy ? 'disabled' : ''}>Hier ausschalten</button></div>`
        : `<p class="muted" style="margin:0">Tagesüberblick, Vertretungsplan, To-dos, Training und News als Mitteilung, auch wenn die App zu ist.</p><div class="btn-row"><button class="btn" data-push-on ${pushBusy ? 'disabled' : ''}>${pushBusy ? 'Moment…' : 'Einschalten'}</button></div>`;
      root.querySelector('#st-push').innerHTML = `<div class="card-h"><h2>Mitteilungen</h2></div>${body}${pushErr ? `<p class="err">${esc(pushErr)}</p>` : ''}`;
    }
    function paintCal() {
      const p = calPrefs(), subs = subscriptions(), imp = importDone(), f1 = getDoc('f1_data')?.years || {}, years = Object.keys(f1).filter(y => +y >= new Date().getFullYear());
      const at = id => { const t = lastLoaded(id); return t ? `Zuletzt geladen: ${new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : 'Vom anderen Gerät übernommen'; };
      const url = root.querySelector('#st-ical')?.value || '', name = root.querySelector('#st-ical-n')?.value || '';
      root.querySelector('#st-cal').innerHTML = `<div class="card-h"><h2>Kalender</h2></div>
        <label class="check st-check"><input type="checkbox" data-cal="bday" ${p.bday ? 'checked' : ''}><span>Geburtstage<small>Neue trägst du im Kalender über das Plus ein.</small></span></label>
        <label class="check st-check"><input type="checkbox" data-cal="ferien" ${p.ferien ? 'checked' : ''}><span>Ferien und Feiertage in Bayern<small>Kommen automatisch aus dem Internet, auch die nächsten Jahre.</small></span></label>
        <label class="f"><span>Formel 1</span><select id="st-f1">${[['main', 'Rennen, Qualifying und Sprints'], ['race', 'Nur Rennen'], ['all', 'Alles, auch Trainings'], ['off', 'Nicht anzeigen']].map(([k, n]) => `<option value="${k}" ${p.f1 === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <p class="small" style="margin:4px 0 0">${p.f1 === 'off' ? 'Ausgeschaltet.' : years.length ? `Geladen: Saison ${years.join(' und ')}. Neue Saisons kommen von selbst.` : 'Noch nicht geladen, das passiert mit Internet von selbst.'}</p>
        <h3 style="font-size:15px;margin-top:18px">Farben</h3>
        <p class="small">Jeder Kalender kann seine eigene Farbe haben, auch Klausuren, Training und Sport.</p>
        <div class="btn-row"><button class="btn ghost" data-colors>Farben ändern</button></div>
        <h3 style="font-size:15px;margin-top:18px">Kalender per Link</h3>
        <p class="small">Füge den iCal-Link eines Kalenders ein, zum Beispiel von einem Verein. Er endet meist auf .ics oder beginnt mit webcal://. Neue Termine werden einmal am Tag geholt.</p>
        ${subs.length ? `<div class="list">${subs.map(s => `<div class="item"><span style="color:${esc(allCalendars().find(c => c.href === s.id)?.color || s.color)}">●</span><span class="main"><span class="t">${esc(s.name)}</span><span class="s">${esc(at(s.id))}</span></span><button class="btn ghost small" data-sub-load="${esc(s.id)}">Neu laden</button><button class="icon-btn" data-sub-rm="${esc(s.id)}" aria-label="${esc(s.name)} entfernen">✕</button></div>`).join('')}</div>` : ''}
        <label class="f"><span>Link</span><input id="st-ical" inputmode="url" autocomplete="off" autocapitalize="off" placeholder="https://…/kalender.ics" value="${esc(url)}"></label>
        <label class="f"><span>Name</span><input id="st-ical-n" autocomplete="off" maxlength="60" placeholder="optional" value="${esc(name)}"></label>
        ${calErr ? `<p class="err">${esc(calErr)}</p>` : ''}
        <div class="btn-row"><button class="btn" data-sub-add ${calBusy ? 'disabled' : ''}>${calBusy ? 'Lädt…' : 'Kalender einfügen'}</button></div>
        <h3 style="font-size:15px;margin-top:18px">Mitnehmen</h3>
        <p class="small">Speichert deine Termine, Geburtstage und Klausuren als Kalenderdatei. Die kannst du bei Apple, Google oder Outlook importieren.</p>
        <div class="btn-row"><button class="btn ghost" data-cal-export>Kalender exportieren</button>${!imp || imp.skipped ? '<button class="btn ghost" data-apple>Aus Apple übernehmen</button>' : ''}</div>
        ${fromApple().length ? `<h3 style="font-size:15px;margin-top:18px">Aus Apple übernommen</h3>
        <p class="small">${fromApple().length} Einträge. Einzeln löschst du sie im Kalender durch Antippen, oder hier alle auf einmal.</p>
        <div class="btn-row"><button class="btn ghost" data-apple-del>Alle löschen</button></div>` : ''}`;
    }
    let calErr = '', calBusy = false;
    async function calDo(fn) {
      calBusy = true; calErr = ''; paintCal();
      try { await fn(); } catch (e) { calErr = e.message || 'Das hat nicht geklappt.'; }
      calBusy = false; if (root.isConnected) paintCal();
    }
    async function pushDo(fn, done) {
      pushBusy = true; pushErr = ''; const p = fn(); paintPush(); // fn sofort starten: die Erlaubnis zählt nur direkt nach dem Antippen
      try { await p; if (done) toast(done); } catch (e) { pushErr = e.message || 'Das hat nicht geklappt.'; }
      pushBusy = false; if (root.isConnected) paintPush();
    }
    function paint() {
      const lg = detectLegacy(), cfg = getConfig(), place = getPlace();
      const ep = ls.get('dash:widget:endpoint', '');
      root.innerHTML = `<div style="max-width:760px;margin:0 auto" class="grid">
      <div class="card" id="st-theme"></div>
      <div class="card" id="st-push"></div>
      <div class="card" id="st-cal"></div>
      <div class="card"><div class="card-h"><h2>News und mobile Daten</h2></div>
        <label class="check st-check"><input type="checkbox" id="st-wifi" ${wifiOnly() ? 'checked' : ''}><span>News nur im WLAN laden<small>Gilt nur auf diesem Gerät.</small></span></label>
        <p class="small" style="margin:4px 0 0">${network() === 'unbekannt' ? 'Dieses Gerät verrät der App nicht, ob du im WLAN bist. Deshalb lädt dann nichts von selbst, und die App fragt dich vorher.' : 'Unterwegs lädt dann nichts, im WLAN geht es von selbst.'} Die News brauchen nur wenige Kilobyte. Eine Folge „100 Sekunden“ auf Spotify braucht etwa 2 MB, das regelst du in Spotify.</p></div>
      <div class="card" id="st-sync"></div>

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
          : `<p class="muted" style="margin:0">In Edge oder Chrome: Menü <b>⋯</b> → <b>Apps</b> → <b>Diese Website als App installieren</b>.</p>${install.event ? '<div class="btn-row"><button class="btn" data-install>Jetzt installieren</button></div>' : ''}`}</div>

      <div class="card"><div class="card-h"><h2>Konto</h2></div>
        <p class="muted" style="margin:0">Angemeldet als <b id="st-mail">${esc(email)}</b></p>
        <div class="btn-row"><button class="btn ghost" data-export>Alle Daten exportieren</button><button class="btn ghost" data-logout>Abmelden</button></div></div>
      </div>`;
      paintTheme(); paintPush(); paintCal(); paintSync();
    }
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pref) setThemePref(b.dataset.pref);
      else if (b.dataset.glass) setGlassColor(b.dataset.glass);
      else if (b.hasAttribute('data-push-on')) pushDo(push.enable, 'Mitteilungen eingeschaltet');
      else if (b.hasAttribute('data-push-off')) pushDo(push.disable, 'Auf diesem Gerät ausgeschaltet');
      else if (b.hasAttribute('data-push-test')) pushDo(push.test, 'Verschickt, sie kommt gleich an');
      else if (b.hasAttribute('data-sync')) { document.activeElement?.blur?.(); await sync(); toast(status.state === 'ok' ? 'Synchronisiert' : status.error || 'Nicht möglich'); }
      else if (b.hasAttribute('data-sub-add')) calDo(async () => {
        const u = root.querySelector('#st-ical'), nm = root.querySelector('#st-ical-n'), n = await addSub(u.value, nm.value);
        root.querySelector('#st-ical').value = ''; root.querySelector('#st-ical-n').value = ''; toast(n ? `Eingefügt: ${n} Termine` : 'Eingefügt, aber es stehen gerade keine kommenden Termine drin');
      });
      else if (b.dataset.subLoad) calDo(async () => { await refreshSub(b.dataset.subLoad); toast('Neu geladen'); });
      else if (b.dataset.subRm) { if (await confirmBox('Kalender entfernen?', 'Seine Termine verschwinden aus deinem Dashboard. Der ursprüngliche Kalender bleibt, wie er ist.', 'Entfernen')) { removeSub(b.dataset.subRm); paintCal(); } }
      else if (b.hasAttribute('data-colors')) openColors();
      else if (b.hasAttribute('data-cal-export')) { const n = await exportCalendar(); if (n >= 0) toast(n ? `Exportiert: ${n} Einträge` : 'Dein Kalender ist noch leer'); }
      else if (b.hasAttribute('data-apple-del')) {
        const n = fromApple().length;
        if (await confirmBox('Alles aus Apple löschen?', `${n} übernommene Termine und Geburtstage werden aus dem Dashboard gelöscht. Was du seitdem geändert oder selbst eingetragen hast, bleibt.`, 'Alle löschen')) { deleteFromApple(); paintCal(); toast('Gelöscht'); }
      }
      else if (b.hasAttribute('data-apple')) { await runImport(b); if (root.isConnected) paintCal(); }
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
      else if (b.hasAttribute('data-install') && install.event) { install.event.prompt(); install.event = null; }
      else if (b.hasAttribute('data-export')) {
        const blob = new Blob([JSON.stringify(exportAll(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `dashboard-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
      else if (b.hasAttribute('data-logout')) { if (await confirmBox('Abmelden?', 'Die lokal gespeicherten Daten auf diesem Gerät werden entfernt. In deinem Konto bleibt alles erhalten.', 'Abmelden', false)) await logout(); }
    });
    async function logout() {
      await sync();
      const n = pendingCount();
      if (n && !(await confirmBox('Trotzdem abmelden?', `${n} Änderung${n === 1 ? ' ist' : 'en sind'} noch nicht hochgeladen und ${n === 1 ? 'geht' : 'gehen'} beim Abmelden verloren.`, 'Trotzdem abmelden'))) return;
      if (push.isOn()) await push.disable().catch(() => {}); // abgemeldete Geräte bekommen nichts mehr
      ls.set('dash:logout', true);
      // Nur dieses Gerät abmelden, die anderen bleiben angemeldet
      const { error } = await sb().then(c => c.auth.signOut({ scope: 'local' })).catch(e => ({ error: e }));
      if (error) { ls.del('dash:logout'); toast('Abmelden hat nicht geklappt: ' + error.message); }
    }
    // Farbe schon beim Ziehen im Farbwähler zeigen; die Karte erst danach neu zeichnen, sonst schließt sich der Wähler
    let picking = false;
    root.addEventListener('input', e => { if (e.target.id === 'st-glass') { picking = true; setGlassColor(e.target.value); picking = false; } });
    root.addEventListener('change', e => {
      if (e.target.id === 'st-glass') { setGlassColor(e.target.value); return; }
      if (e.target.dataset.cal) { setCalPrefs({ [e.target.dataset.cal]: e.target.checked }); return; }
      if (e.target.id === 'st-f1') { setCalPrefs({ f1: e.target.value }); paintCal(); refreshF1().then(() => root.isConnected && paintCal()); return; }
      if (e.target.id === 'st-wifi') { setWifiOnly(e.target.checked); return; }
      if (e.target.dataset.push) { push.setPrefs({ [e.target.dataset.push]: e.target.checked }); if (e.target.dataset.push === 'training') paintPush(); return; }
      if (e.target.id === 'st-lead') { push.setPrefs({ lead: +e.target.value }); return; }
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
    const off = onChange(t => { if (t === '_status') paintSync(); });
    paint();
    const offTheme = onTheme(() => { if (!picking) paintTheme(); }); // auch wenn oben über den Knopf gewechselt wird
    return () => { off(); offTheme(); };
  }
};

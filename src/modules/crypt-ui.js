// Oberfläche der Verschlüsselung: Einrichten, Entsperren auf einem neuen Gerät, Passwort und Notfall-Code ändern
import { $, esc } from '../lib/util.js';
import { sheet, toast } from '../lib/ui.js';
import { cryptMeta, isLocked, cryptDone, startCrypt, changeCrypt, afterUnlock, sync, pendingCount } from '../lib/store.js';
import { MIN_PW, newCode, unlock } from '../lib/crypt.js';

// Eigener Benutzername, damit der Passwort-Manager es nicht mit dem Login verwechselt
const USER = '<input type="text" name="username" autocomplete="username" value="Dashboard Verschlüsselung" hidden>';
const twoFields = `<label class="f"><span>Neues Passwort (mindestens ${MIN_PW} Zeichen)</span><input name="p1" type="password" autocomplete="new-password" required></label>
  <label class="f"><span>Noch einmal</span><input name="p2" type="password" autocomplete="new-password" required></label>`;
const readPw = f => { const a = f.p1.value; if (a.length < MIN_PW) throw new Error(`Das Passwort braucht mindestens ${MIN_PW} Zeichen.`); if (a !== f.p2.value) throw new Error('Die beiden Passwörter sind nicht gleich.'); return a; };
const codeBox = code => `<p class="num" data-code style="font-size:18px;font-weight:650;letter-spacing:.03em;line-height:1.7;background:var(--surface-2);padding:12px 14px;border-radius:12px;margin:12px 0;user-select:all;-webkit-user-select:all">${esc(code)}</p>
  <div class="btn-row"><button type="button" class="btn ghost" data-copy>Kopieren</button></div>
  <label class="check st-check"><input type="checkbox" name="ok" required><span>Ich habe den Code aufgeschrieben</span></label>`;

/** Formular mit Fehlerzeile. run darf werfen, der Text erscheint dann unter dem Formular. */
function wire(form, run, busy) {
  form.addEventListener('click', async e => {
    if (!e.target.closest('[data-copy]')) return;
    try { await navigator.clipboard.writeText(form.querySelector('[data-code]').textContent); toast('Kopiert'); } catch { toast('Kopieren ging nicht. Schreib ihn bitte ab.'); }
  });
  form.onsubmit = async e => {
    e.preventDefault(); document.activeElement?.blur?.();
    const b = form.querySelector('[type=submit]'), err = form.querySelector('.err'), text = b.textContent;
    b.disabled = true; b.textContent = busy; err.textContent = '';
    try { await run(form); } catch (x) { err.textContent = x.message || 'Das hat nicht geklappt.'; }
    if (b.isConnected) { b.disabled = false; b.textContent = text; }
  };
}
const formHtml = (inner, go) => `<form>${inner}<p class="err" role="alert" style="min-height:1.2em"></p><div class="btn-row"><button class="btn" type="submit">${go}</button></div></form>`;

function openSetup(done) {
  const s = sheet('Passwort festlegen', formHtml(`<p class="muted" style="margin-top:0">Damit werden deine privaten Bereiche verschlüsselt. Du gibst es auf jedem Gerät nur einmal ein. Nimm nicht dasselbe wie beim Anmelden.</p>${USER}${twoFields}`, 'Weiter'));
  wire(s.el.querySelector('form'), f => {
    const pw = readPw(f), code = newCode(); s.close();
    const s2 = sheet('Dein Notfall-Code', formHtml(`<p class="muted" style="margin-top:0">Vergisst du dein Passwort, kommst du nur mit diesem Code wieder an deine Daten. Niemand sonst kann sie zurückholen. Schreib ihn auf Papier oder in deinen Passwort-Manager, nicht in eine Notiz im Dashboard.</p>${codeBox(code)}`, 'Jetzt verschlüsseln'));
    wire(s2.el.querySelector('form'), async () => { await startCrypt(pw, code); s2.close(); toast('Verschlüsselt'); done(); }, 'Verschlüssele…');
  }, 'Weiter');
}
function openPassword(done) {
  const s = sheet('Passwort ändern', formHtml(`<p class="muted" style="margin-top:0">Deine Geräte bleiben entsperrt. Das neue Passwort brauchst du erst auf einem neuen Gerät.</p>${USER}${twoFields}`, 'Ändern'));
  wire(s.el.querySelector('form'), async f => { await changeCrypt({ password: readPw(f) }); s.close(); toast('Passwort geändert'); done(); }, 'Ändere…');
}
function openCode(done) {
  const code = newCode(), s = sheet('Neuer Notfall-Code', formHtml(`<p class="muted" style="margin-top:0">Der alte Code gilt nicht mehr, sobald du auf „Übernehmen“ tippst.</p>${codeBox(code)}`, 'Übernehmen'));
  wire(s.el.querySelector('form'), async () => { await changeCrypt({ code }); s.close(); toast('Neuer Notfall-Code gilt'); done(); }, 'Übernehme…');
}

const WHAT = 'Finanzen, Tagebuch, Notizen, Kalender mit Klausuren und Zukunft';
/** Karte in den Einstellungen */
export function cryptCard(el) {
  const paint = () => {
    if (!el.isConnected) return;
    const on = !!cryptMeta();
    el.innerHTML = `<div class="card-h"><h2>Verschlüsselung</h2></div>${on
      ? `<p class="muted" style="margin:0"><b>Eingeschaltet</b> für ${WHAT}.${cryptDone() ? ' Auf dem Server ist davon nichts lesbar. To-dos und Hausaufgaben, auch die aus dem Lernplan, sind nicht dabei: Der Server baut daraus deine Mitteilungen.' : ' Das Umwandeln ist noch nicht fertig, es geht beim nächsten Synchronisieren weiter.'}</p>
        <div class="btn-row"><button class="btn ghost" data-pw>Passwort ändern</button></div><div class="btn-row"><button class="btn ghost" data-new>Neuer Notfall-Code</button></div>`
      : `<p class="muted" style="margin:0">${WHAT} liegen dann auf dem Server nur noch verschlüsselt. Lesen kannst du sie nur auf deinen Geräten. To-dos und Hausaufgaben, auch die aus dem Lernplan, bleiben lesbar: Der Server baut daraus deine Mitteilungen.</p>
        <p class="small">Öffne vorher auf allen Geräten einmal die neue Version der App.</p>
        <div class="btn-row"><button class="btn" data-on>Einschalten</button></div>`}`;
  };
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-on')) openSetup(paint); else if (b.hasAttribute('data-pw')) openPassword(paint); else if (b.hasAttribute('data-new')) openCode(paint); };
  paint(); return paint;
}

/** Ganzer Bildschirm, solange auf diesem Gerät der Schlüssel fehlt */
export function renderLocked(app, logout) {
  let byCode = false;
  const paint = () => {
    const n = pendingCount();
    app.innerHTML = `<div class="auth"><form class="card"><img src="./icon-192.png" alt=""><h1>Entsperren</h1>
      <p class="muted">Deine Daten sind verschlüsselt. Gib ${byCode ? 'deinen Notfall-Code' : 'dein Verschlüsselungs-Passwort'} ein, auf diesem Gerät nur einmal.${byCode ? '' : ' Das ist nicht dein Anmelde-Passwort, sondern das, das du beim Einschalten der Verschlüsselung festgelegt hast.'}</p>${byCode
      ? '<label class="f"><span>Notfall-Code</span><input name="s" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>'
      : `${USER}<label class="f"><span>Verschlüsselungs-Passwort</span><input name="s" type="password" autocomplete="current-password" required></label>`}
      <p class="err" role="alert"></p><div class="btn-row"><button class="btn" type="submit">Entsperren</button></div>
      ${n ? `<p class="small">${n} ${n === 1 ? 'Änderung wartet' : 'Änderungen warten'} auf diesem Gerät und ${n === 1 ? 'wird' : 'werden'} danach hochgeladen.</p>` : ''}
      <p class="small" style="margin-top:16px"><button type="button" class="link" data-mode>${byCode ? 'Doch mit Passwort' : 'Passwort vergessen?'}</button> · <button type="button" class="link" data-out>Abmelden</button></p></form></div>`;
    const f = $('form', app);
    f.querySelector('[data-mode]').onclick = () => { byCode = !byCode; paint(); };
    f.querySelector('[data-out]').onclick = logout;
    wire(f, async () => {
      if (!(await unlock(cryptMeta(), f.s.value, byCode))) throw new Error(byCode ? 'Der Notfall-Code stimmt nicht.' : 'Das Passwort stimmt nicht. Hat dein Gerät vielleicht das Anmelde-Passwort eingefüllt? Lösch das Feld und tipp das Verschlüsselungs-Passwort von Hand ein.');
      afterUnlock(); await sync();
      if (byCode) { sessionStorage.setItem('dash:crypt:renew', '1'); location.hash = '#/einstellungen'; }
      location.reload();
    }, 'Entsperre…');
  };
  paint();
}
export { isLocked, openPassword };

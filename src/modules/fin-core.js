// Automatisch aus xaver-b/finanzen übernommen (Logik unverändert).
// Änderungen: Speicherung über das Dashboard (Sync), Elemente auf das Modul begrenzt, Navigation oben statt Tab-Leiste,
// Farbschema kommt vom Dashboard, Chart.js aus npm statt CDN.
/* eslint-disable */
import Chart from 'chart.js/auto';
import { MASK, balanceHidden, toggleBalance, eyeIcon, eyeLabel } from '../lib/balance-eye.js';
import { bookDue, nextDue, perMonth, EVERY } from '../lib/finance.js';
export const FIN_KEY = 'haushaltsbuch_v1';
export const FIN_VALID = s => s && typeof s === 'object' && Array.isArray(s.tx) && (s.setup === null || (s.setup && isFinite(s.setup.bankStart) && isFinite(s.setup.cashStart) && isFinite(s.setup.paypalStart ?? 0)));
const FIN_HTML = "<div class=\"fin\"><header class=\"head\">\n  <div class=\"head-in\">\n    <div class=\"hero\">\n      <button class=\"hero-eye\" id=\"b-eye\"></button>\n      <div class=\"hero-top\">\n        <p class=\"hero-label\">Gesamt</p>\n        <div class=\"total num\" id=\"b-total\">0<small>,00</small><span class=\"cur\">€</span></div>\n      </div>\n      <div>\n        <div class=\"band\" id=\"band\" aria-hidden=\"true\"><i class=\"z\"></i></div>\n        <div class=\"split\">\n          <div style=\"--c:var(--head-bank)\"><div class=\"k\">Bankkonto</div><div class=\"v num\" id=\"b-bank\">–</div></div>\n          <div style=\"--c:var(--head-cash)\"><div class=\"k\">Bargeld</div><div class=\"v num\" id=\"b-cash\">–</div></div>\n          <div style=\"--c:var(--head-paypal)\"><div class=\"k\">PayPal</div><div class=\"v num\" id=\"b-paypal\">–</div><button class=\"hero-set\" id=\"b-paypal-set\" hidden>Startwert eintragen</button></div>\n        </div>\n      </div>\n    </div>\n  </div>\n</header>\n<button class=\"add\" id=\"fab\" aria-label=\"Neue Buchung\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\"><path d=\"M12 5v14M5 12h14\"/></svg></button>\n<nav class=\"fin-tabs\" aria-label=\"Bereiche\">\n  <button class=\"t active\" data-view=\"home\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"3\"/><path d=\"M3 10h18\"/></svg>Übersicht</button>\n  <button class=\"t\" data-view=\"list\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><path d=\"M8 6h12M8 12h12M8 18h12\"/><circle cx=\"4\" cy=\"6\" r=\".6\" fill=\"currentColor\"/><circle cx=\"4\" cy=\"12\" r=\".6\" fill=\"currentColor\"/><circle cx=\"4\" cy=\"18\" r=\".6\" fill=\"currentColor\"/></svg>Buchungen</button>\n  <button class=\"t\" data-view=\"charts\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><path d=\"M5 20V11M12 20V4M19 20v-6\"/></svg>Diagramme</button>\n  <button class=\"t\" data-view=\"more\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><path d=\"M4 7h10M18 7h2M4 17h4M12 17h8\"/><circle cx=\"16\" cy=\"7\" r=\"2\"/><circle cx=\"10\" cy=\"17\" r=\"2\"/></svg>Mehr</button>\n</nav>\n\n<div class=\"fin-main\">\n  <!-- Übersicht -->\n  <section class=\"view active\" id=\"view-home\">\n    <div class=\"home\">\n      <div class=\"sec\">\n        <div class=\"sec-h\"><h2 id=\"m-title\">Dezember</h2></div>\n        <div class=\"month\">\n          <div class=\"diff\"><span class=\"muted\">Differenz</span><b class=\"num\" id=\"m-diff\">0,00 €</b></div>\n          <div><div class=\"k\">Einnahmen</div><div class=\"v num in\" id=\"m-inc\">–</div></div>\n          <div><div class=\"k\">Ausgaben</div><div class=\"v num out\" id=\"m-exp\">–</div></div>\n        </div>\n        <p class=\"fine\" style=\"margin-top:10px\">Umbuchungen zwischen deinen Konten zählen hier nicht mit.</p>\n        <div class=\"sec\" id=\"abo-sec\"><div class=\"sec-h\"><h2>Wiederholt sich</h2></div><div id=\"abos\"></div></div>\n      </div>\n      <div class=\"sec\">\n        <div class=\"sec-h\"><h2>Letzte Buchungen</h2><button class=\"textbtn\" data-view=\"list\">Alle zeigen</button></div>\n        <div id=\"recent\"></div>\n      </div>\n    </div>\n  </section>\n\n  <!-- Alle Buchungen -->\n  <section class=\"view\" id=\"view-list\">\n    <div class=\"sec\">\n      <div class=\"sec-h\"><h2>Buchungen</h2><span class=\"muted\" id=\"list-count\"></span></div>\n      <div class=\"filters\">\n        <select id=\"lf-acc\" aria-label=\"Konto\">\n          <option value=\"all\">Alle Konten</option>\n          <option value=\"bank\">Bank</option>\n          <option value=\"cash\">Bar</option>\n          <option value=\"paypal\">PayPal</option>\n        </select>\n        <select id=\"lf-type\" aria-label=\"Art\">\n          <option value=\"all\">Alle Arten</option>\n          <option value=\"expense\">Ausgaben</option>\n          <option value=\"income\">Einnahmen</option>\n          <option value=\"transfer\">Umbuchungen</option>\n          <option value=\"correction\">Korrekturen</option>\n        </select>\n        <input class=\"q\" id=\"lf-q\" type=\"search\" placeholder=\"Notiz oder Kategorie suchen\" aria-label=\"Suchen\">\n      </div>\n      <div id=\"all-list\"></div>\n    </div>\n  </section>\n\n  <!-- Diagramme -->\n  <section class=\"view\" id=\"view-charts\">\n    <div class=\"chart-filters\">\n      <div class=\"seg scroll\" id=\"cf-period\" role=\"group\" aria-label=\"Zeitraum\">\n        <button class=\"on\" data-v=\"month\">Dieser Monat</button>\n        <button data-v=\"last\">Letzter Monat</button>\n        <button data-v=\"3m\">3 Monate</button>\n        <button data-v=\"year\">Dieses Jahr</button>\n        <button data-v=\"all\">Alles</button>\n      </div>\n      <div class=\"seg\" id=\"cf-acc\" role=\"group\" aria-label=\"Konto\">\n        <button class=\"on\" data-v=\"both\">Alle</button>\n        <button data-v=\"bank\">Bank</button>\n        <button data-v=\"cash\">Bar</button>\n        <button data-v=\"paypal\">PayPal</button>\n      </div>\n      <p class=\"range\" id=\"cf-range\"></p>\n    </div>\n    <p class=\"nochart\" id=\"chart-missing\">Für die Diagramme braucht die App kurz Internet. Alles andere funktioniert auch offline.</p>\n    <div class=\"charts\">\n      <div class=\"sec\">\n        <div class=\"sec-h\"><h2>Wofür ich Geld ausgebe</h2></div>\n        <div class=\"donut\">\n          <div class=\"donut-box\"><canvas id=\"c-donut\" aria-label=\"Ausgaben nach Kategorie\"></canvas><div class=\"donut-center\" id=\"donut-center\"></div></div>\n          <div class=\"legend\" id=\"donut-legend\"></div>\n        </div>\n      </div>\n      <div class=\"sec\">\n        <div class=\"sec-h\"><h2>Einnahmen und Ausgaben pro Monat</h2></div>\n        <div class=\"chart-box\"><canvas id=\"c-bar\" aria-label=\"Einnahmen und Ausgaben pro Monat\"></canvas><div class=\"chart-empty\" id=\"bar-empty\" style=\"display:none\"></div></div>\n      </div>\n      <div class=\"sec full\">\n        <div class=\"sec-h\"><h2>So haben sich meine Stände entwickelt</h2></div>\n        <div class=\"chart-box\"><canvas id=\"c-line\" aria-label=\"Entwicklung von Bank, Bar, PayPal und Gesamt\"></canvas><div class=\"chart-empty\" id=\"line-empty\" style=\"display:none\"></div></div>\n      </div>\n    </div>\n  </section>\n\n  <!-- Mehr -->\n  <section class=\"view\" id=\"view-more\">\n    <div class=\"more\">\n      <div>\n        <h2>Kontostand abgleichen</h2>\n        <p class=\"fine\">Trag ein, was wirklich auf dem Konto ist oder was du gezählt hast. Die Differenz wird als Korrektur gebucht.</p>\n        <div class=\"panel\" style=\"margin-top:14px\">\n          <div class=\"pick three\" id=\"r-acc\">\n            <button class=\"on\" data-v=\"bank\"><span><span class=\"sw\" style=\"background:var(--bank)\"></span>Bank</span></button>\n            <button data-v=\"cash\"><span><span class=\"sw\" style=\"background:var(--cash)\"></span>Bar</span></button>\n            <button data-v=\"paypal\"><span><span class=\"sw\" style=\"background:var(--paypal)\"></span>PayPal</span></button>\n          </div>\n          <div class=\"row2\">\n            <div class=\"field\"><label for=\"r-amount\">Tatsächlicher Stand</label><input id=\"r-amount\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"0,00 €\"></div>\n            <div class=\"field\"><label for=\"r-date\">Stichtag</label><input type=\"date\" id=\"r-date\"></div>\n          </div>\n          <div style=\"margin-top:10px\">\n            <div class=\"rec\"><span class=\"muted\">Stand laut App</span><b class=\"num\" id=\"r-current\">–</b></div>\n            <div class=\"rec\"><span class=\"muted\">Differenz</span><b class=\"num\" id=\"r-diff\">–</b></div>\n          </div>\n          <p class=\"err\" id=\"r-err\"></p>\n          <div class=\"btns\"><button class=\"btn\" id=\"r-save\">Abgleichen</button></div>\n        </div>\n      </div>\n\n      <div>\n        <h2>Backup</h2>\n        <p class=\"fine\">Deine Daten werden mit deinem Dashboard-Konto synchronisiert. Hier kannst du auch ein Backup aus der alten FINANZEN-App importieren.</p>\n        <div class=\"btns\">\n          <button class=\"btn\" id=\"btn-export\">Backup exportieren</button>\n          <button class=\"btn ghost\" id=\"btn-import\">Backup importieren</button>\n          <button class=\"btn ghost\" id=\"btn-csv\">Als CSV für Excel exportieren</button>\n        </div>\n        <input type=\"file\" id=\"import-file\" accept=\".json,application/json\" hidden>\n\n        <h2 style=\"margin-top:28px\">Startwerte</h2>\n        <p class=\"fine\" id=\"start-info\"></p>\n        <div class=\"btns\">\n          <button class=\"btn ghost\" id=\"btn-start\">Startwerte ändern</button>\n          <button class=\"btn textonly\" id=\"btn-reset\">Alle Daten löschen</button>\n        </div>\n      </div>\n    </div>\n  </section>\n</div>\n\n\n<!-- Buchung -->\n<div class=\"fsheet-bg\" id=\"m-tx\">\n  <div class=\"fsheet\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"f-title\">\n    <div class=\"fgrab\"></div>\n    <div class=\"fsheet-head\">\n      <h2 id=\"f-title\">Neue Buchung</h2>\n      <button class=\"close\" data-close aria-label=\"Schließen\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg></button>\n    </div>\n    <div class=\"seg\" id=\"f-type\" role=\"group\" aria-label=\"Art\">\n      <button data-v=\"expense\" class=\"on\">Ausgabe</button>\n      <button data-v=\"income\">Einnahme</button>\n      <button data-v=\"transfer\">Umbuchung</button>\n    </div>\n    <label class=\"amount\" for=\"f-amount\"><span class=\"sr\">Betrag</span><input id=\"f-amount\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"0,00\"><span>€</span></label>\n    <div class=\"amount-line\"></div>\n\n    <div class=\"field\" id=\"f-acc-wrap\">\n      <span class=\"lbl\">Konto</span>\n      <div class=\"pick three\" id=\"f-acc\">\n        <button data-v=\"bank\" class=\"on\"><span><span class=\"sw\" style=\"background:var(--bank)\"></span>Bank</span></button>\n        <button data-v=\"cash\"><span><span class=\"sw\" style=\"background:var(--cash)\"></span>Bar</span></button>\n            <button data-v=\"paypal\"><span><span class=\"sw\" style=\"background:var(--paypal)\"></span>PayPal</span></button>\n      </div>\n    </div>\n\n    <div class=\"field\" id=\"f-transfer-wrap\" style=\"display:none\">\n      <span class=\"lbl\">Was ist passiert?</span>\n      <div class=\"pick\" id=\"f-presets\">\n        <button data-from=\"bank\" data-to=\"cash\" data-k=\"cash\">Geld abgehoben<small>von Bank zu Bar</small></button>\n        <button data-from=\"cash\" data-to=\"bank\" data-k=\"bank\">Bargeld eingezahlt<small>von Bar zu Bank</small></button>\n        <button data-from=\"bank\" data-to=\"paypal\" data-k=\"paypal\">PayPal aufgeladen<small>von Bank zu PayPal</small></button>\n        <button data-from=\"paypal\" data-to=\"bank\" data-k=\"bank\">PayPal ausgezahlt<small>von PayPal zu Bank</small></button>\n      </div>\n      <div class=\"transfer-sel\">\n        <select id=\"f-from\" aria-label=\"Von Konto\"><option value=\"bank\">Von Bank</option><option value=\"cash\">Von Bar</option><option value=\"paypal\">Von PayPal</option></select>\n        <span aria-hidden=\"true\">→</span>\n        <select id=\"f-to\" aria-label=\"Nach Konto\"><option value=\"bank\">Nach Bank</option><option value=\"cash\">Nach Bar</option><option value=\"paypal\">Nach PayPal</option></select>\n      </div>\n      <p class=\"fine\" style=\"margin-top:8px\">Eine Umbuchung verschiebt nur Geld und zählt weder als Einnahme noch als Ausgabe.</p>\n    </div>\n\n    <div class=\"field\" id=\"f-cat-wrap\">\n      <span class=\"lbl\">Kategorie</span>\n      <div class=\"cats\" id=\"f-cats\"></div>\n    </div>\n    <div class=\"row2\">\n      <div class=\"field\"><label for=\"f-date\">Datum</label><input type=\"date\" id=\"f-date\"></div>\n      <div class=\"field\"><label for=\"f-note\">Notiz</label><input id=\"f-note\" maxlength=\"120\" placeholder=\"optional\" enterkeyhint=\"done\"></div>\n    </div>\n    <div class=\"field\" id=\"f-rep-wrap\"><label for=\"f-rep\">Wiederholen</label><select id=\"f-rep\"><option value=\"\">Nie</option><option value=\"w1\">Jede Woche</option><option value=\"w2\">Alle 2 Wochen</option><option value=\"1\">Jeden Monat</option><option value=\"3\">Alle 3 Monate</option><option value=\"6\">Alle 6 Monate</option><option value=\"12\">Jedes Jahr</option></select><p class=\"fine\" id=\"f-rep-hint\" style=\"margin-top:8px\"></p></div>\n    <div class=\"field\" id=\"f-rep-on\"><span class=\"lbl\">Wiederholen</span><p class=\"fine\" id=\"f-rep-txt\"></p><button type=\"button\" class=\"textbtn\" id=\"f-rep-edit\">Wiederholung ändern</button></div>\n    <p class=\"err\" id=\"f-err\" role=\"alert\"></p>\n    <div class=\"btns\">\n      <button class=\"btn\" id=\"f-save\">Speichern</button>\n      <button class=\"btn textonly\" id=\"f-del\" style=\"display:none\">Buchung löschen</button>\n    </div>\n  </div>\n</div>\n\n<!-- Abo -->\n<div class=\"fsheet-bg\" id=\"m-abo\">\n  <div class=\"fsheet\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"a-title\">\n    <div class=\"fgrab\"></div>\n    <div class=\"fsheet-head\"><h2 id=\"a-title\">Wiederholung ändern</h2><button class=\"close\" data-close aria-label=\"Schließen\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg></button></div>\n    <div class=\"field\"><label for=\"a-name\">Name</label><input id=\"a-name\" maxlength=\"60\" autocomplete=\"off\" placeholder=\"z. B. Spotify\"></div>\n    <div class=\"row2\">\n      <div class=\"field\"><label for=\"a-amount\">Betrag</label><input id=\"a-amount\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"0,00 €\"></div>\n      <div class=\"field\"><label for=\"a-every\">Wie oft?</label><select id=\"a-every\"><option value=\"w1\">Jede Woche</option><option value=\"w2\">Alle 2 Wochen</option><option value=\"1\">Jeden Monat</option><option value=\"3\">Alle 3 Monate</option><option value=\"6\">Alle 6 Monate</option><option value=\"12\">Jedes Jahr</option></select></div>\n    </div>\n    <div class=\"field\"><label for=\"a-date\" id=\"a-date-l\">Nächstes Mal</label><input type=\"date\" id=\"a-date\"></div>\n    <p class=\"fine\" id=\"a-hint\"></p>\n    <div class=\"field\"><span class=\"lbl\">Konto</span><div class=\"pick three\" id=\"a-acc\">\n      <button data-v=\"bank\" class=\"on\"><span><span class=\"sw\" style=\"background:var(--bank)\"></span>Bank</span></button>\n      <button data-v=\"cash\"><span><span class=\"sw\" style=\"background:var(--cash)\"></span>Bar</span></button>\n            <button data-v=\"paypal\"><span><span class=\"sw\" style=\"background:var(--paypal)\"></span>PayPal</span></button></div></div>\n    <div class=\"field\"><span class=\"lbl\">Kategorie</span><div class=\"cats\" id=\"a-cats\"></div></div>\n    <p class=\"err\" id=\"a-err\" role=\"alert\"></p>\n    <div class=\"btns\"><button class=\"btn\" id=\"a-save\">Speichern</button><button class=\"btn ghost\" id=\"a-pause\">Pausieren</button><button class=\"btn textonly\" id=\"a-del\">Nicht mehr wiederholen</button></div>\n  </div>\n</div>\n\n<!-- Ersteinrichtung / Startwerte -->\n<div class=\"fsheet-bg\" id=\"m-setup\">\n  <div class=\"fsheet\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"s-title\">\n    <div class=\"fgrab\"></div>\n    <div class=\"fsheet-head\">\n      <h2 id=\"s-title\">Wie viel Geld hast du gerade?</h2>\n      <button class=\"close\" data-close id=\"s-cancel\" aria-label=\"Schließen\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg></button>\n    </div>\n    <button class=\"btn ghost\" id=\"s-import\" style=\"margin-bottom:6px\">Backup aus der alten App importieren</button>\n    <p class=\"fine\" id=\"s-text\">Trag einmal deine aktuellen Stände ein. Danach rechnet FINANZEN alles aus deinen Buchungen selbst weiter.</p>\n    <div class=\"row2\">\n      <div class=\"field\"><label for=\"s-bank\">Bankkonto</label><input id=\"s-bank\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"0,00 €\"></div>\n      <div class=\"field\"><label for=\"s-bank-date\">Stand vom</label><input type=\"date\" id=\"s-bank-date\"></div>\n    </div>\n    <div class=\"row2\">\n      <div class=\"field\"><label for=\"s-cash\">Bargeld zu Hause</label><input id=\"s-cash\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"0,00 €\"></div>\n      <div class=\"field\"><label for=\"s-cash-date\">Stand vom</label><input type=\"date\" id=\"s-cash-date\"></div>\n    </div>\n    <div class=\"row2\">\n      <div class=\"field\"><label for=\"s-paypal\">PayPal</label><input id=\"s-paypal\" inputmode=\"decimal\" autocomplete=\"off\" placeholder=\"0,00 €\"></div>\n      <div class=\"field\"><label for=\"s-paypal-date\">Stand vom</label><input type=\"date\" id=\"s-paypal-date\"></div>\n    </div>\n    <p class=\"fine\" style=\"margin-top:8px\">Kein PayPal? Dann lass das Feld leer.</p>\n    <p class=\"err\" id=\"s-err\" role=\"alert\"></p>\n    <div class=\"btns\"><button class=\"btn\" id=\"s-save\">Startwerte speichern</button></div>\n  </div>\n</div>\n\n<!-- Rückfrage -->\n<div class=\"fdialog-bg\" id=\"m-confirm\">\n  <div class=\"fdialog\" role=\"alertdialog\" aria-modal=\"true\" aria-labelledby=\"c-title\">\n    <h2 id=\"c-title\">Sicher?</h2>\n    <p id=\"c-msg\"></p>\n    <div class=\"btns\">\n      <button class=\"btn ghost\" id=\"c-cancel\">Abbrechen</button>\n      <button class=\"btn danger\" id=\"c-ok\">Löschen</button>\n    </div>\n  </div>\n</div></div>";
export function mountFinCore(root, api) {
'use strict';
root.innerHTML = FIN_HTML;


/* ---------- Stammdaten ---------- */
const STORE = 'haushaltsbuch_v1';
const THEME_KEY = 'finanzen_theme';
const CATS = {
  expense: [
    ['essen','🍔','Essen & Trinken'], ['einkaufen','🛒','Einkaufen'], ['auto','🚗','Auto & Tanken'],
    ['freizeit','🎉','Freizeit'], ['kleidung','👕','Kleidung'], ['abos','📺','Abos'],
    ['schule','🎒','Schule'], ['geschenke','🎁','Geschenke'], ['sonstiges','📦','Sonstiges']
  ],
  income: [
    ['taschengeld','🪙','Taschengeld'], ['job','💼','Job/Gehalt'], ['geschenk','🎁','Geschenk'],
    ['verkauf','🏷️','Verkauf'], ['sonstiges','✨','Sonstiges']
  ]
};
const CAT_COLORS = {essen:'#D9A21B',einkaufen:'#4C7BD9',auto:'#6B7A90',freizeit:'#C85A9E',kleidung:'#8A63D2',abos:'#2BA3B5',schule:'#3E9B6B',geschenke:'#D2553F',sonstiges:'#9AA0A8'};
const ACC = {bank:'Bank', cash:'Bar', paypal:'PayPal'}, ACCS = Object.keys(ACC);
const TYPE_N = {expense:'Ausgabe',income:'Einnahme',transfer:'Umbuchung',correction:'Korrektur'};
const MONTHS = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const MON_S = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const catInfo = (type, id) => { const c = (CATS[type]||[]).find(x => x[0] === id); return c ? {id:c[0], e:c[1], n:c[2]} : {id, e:'❓', n:id || '–'}; };

/* ---------- Hilfsfunktionen ---------- */
const $ = s => root.querySelector(s);
const $$ = s => Array.from(root.querySelectorAll(s));
const r2 = v => { v = Math.round((+v + (v >= 0 ? Number.EPSILON : -Number.EPSILON)) * 100) / 100; return v === 0 ? 0 : v; };
const NF = new Intl.NumberFormat('de-DE', {style:'currency', currency:'EUR'});
const NF0 = new Intl.NumberFormat('de-DE', {style:'currency', currency:'EUR', maximumFractionDigits:0});
const PF = new Intl.NumberFormat('de-DE', {style:'percent', maximumFractionDigits:1});
const eur = v => NF.format(r2(v));
const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + eur(Math.abs(v));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parseISO = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const deDate = s => { const [y,m,d] = s.split('-'); return `${d}.${m}.${y}`; };
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(parseISO(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const toInput = v => r2(v).toFixed(2).replace('.', ',');
const css = n => getComputedStyle(root.querySelector('.fin') || root).getPropertyValue(n).trim();
const store = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k, v){ try { localStorage.setItem(k, v); return true; } catch(e){ return false; } }
};

/* Großer Betrag: Cent kleiner gesetzt */
function bigMoney(v){
  let sign = '', int = '', frac = '00';
  for (const p of NF.formatToParts(r2(v))){
    if (p.type === 'minusSign') sign = '−';
    else if (p.type === 'integer' || p.type === 'group') int += p.value;
    else if (p.type === 'fraction') frac = p.value;
  }
  return `${sign}${int}<small>,${frac}</small><span class="cur">€</span>`;
}

/* Betrag lesen: 12,50 · 12.50 · 1.234,56 · 1234 */
function parseAmount(str){
  let s = String(str ?? '').trim().replace(/[\s€ ]/g, '');
  if (!s) return {empty:true};
  s = s.replace(/^−/, '-');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1 || /^-?\d{1,3}\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  if (!/^-?(\d+(\.\d+)?|\.\d+)$/.test(s)) return {invalid:true};
  const v = Number(s);
  return isFinite(v) ? {value: r2(v)} : {invalid:true};
}

/* ---------- Daten ---------- */
const validState = s => s && typeof s === 'object' && Array.isArray(s.tx) &&
  (s.setup === null || (s.setup && isFinite(s.setup.bankStart) && isFinite(s.setup.cashStart) && isFinite(s.setup.paypalStart ?? 0)));
function load(){
  try { const s = api.load(); if (validState(s)) return s; } catch(e){}
  return {version:1, setup:null, tx:[]};
}
let state = load();
function save(){ api.save(state); }

function delta(t, acc){
  switch (t.type){
    case 'income':     return t.account === acc ? t.amount : 0;
    case 'expense':    return t.account === acc ? -t.amount : 0;
    case 'transfer':   return (t.to === acc ? t.amount : 0) - (t.from === acc ? t.amount : 0);
    case 'correction': return t.account === acc ? t.amount : 0;
  }
  return 0;
}
/* Stand = Startwert + alle Buchungen bis einschließlich Tag upTo */
function balance(acc, upTo){
  if (!state.setup) return 0;
  let b = +state.setup[acc + 'Start'] || 0;
  for (const t of state.tx) if (!upTo || t.date <= upTo) b += delta(t, acc);
  return r2(b);
}
const sorted = list => [...list].sort((a,b) => b.date.localeCompare(a.date) || (b.created||0) - (a.created||0));

/* ---------- Buchungszeilen ---------- */
function dayLabel(s){
  const t = today(), y = new Date(); y.setDate(y.getDate() - 1);
  if (s === t) return 'Heute';
  if (s === iso(y)) return 'Gestern';
  const opt = {weekday:'long', day:'numeric', month:'long'};
  if (s.slice(0,4) !== t.slice(0,4)) opt.year = 'numeric';
  return parseISO(s).toLocaleDateString('de-DE', opt);
}
const accTag = a => `<span class="acc ${a}">${ACC[a]}</span>`;
function txView(t){
  let ico, title, amt, cls, sub;
  if (t.type === 'transfer'){
    ico = '🔄';
    title = t.from === 'bank' && t.to === 'cash' ? 'Geld abgehoben' : t.from === 'cash' && t.to === 'bank' ? 'Bargeld eingezahlt' : t.from === 'bank' && t.to === 'paypal' ? 'PayPal aufgeladen' : t.from === 'paypal' && t.to === 'bank' ? 'PayPal ausgezahlt' : 'Umbuchung';
    sub = `${accTag(t.from)}<span aria-label="nach">→</span>${accTag(t.to)}`;
    amt = eur(t.amount); cls = 'move';
  } else if (t.type === 'correction'){
    ico = '⚖️'; title = 'Korrektur';
    sub = accTag(t.account);
    amt = signed(t.amount); cls = t.amount >= 0 ? 'in' : 'out';
  } else {
    const c = catInfo(t.type, t.category);
    ico = c.e; title = c.n; sub = accTag(t.account);
    amt = (t.type === 'income' ? '+' : '−') + eur(t.amount);
    cls = t.type === 'income' ? 'in' : 'out';
  }
  if (t.note) sub += `<span class="note">${esc(t.note)}</span>`;
  return `<button class="tx" data-id="${esc(t.id)}" aria-label="${esc(title)}, ${amt}, ${deDate(t.date)}. Zum Ändern tippen">
    <span class="tx-ico" aria-hidden="true">${ico}</span>
    <span class="tx-main"><span class="tx-title">${esc(title)}</span><span class="tx-sub">${sub}</span></span>
    <span class="tx-amt num ${cls}">${amt}</span></button>`;
}
function listHTML(list){
  let html = '', cur = null;
  for (const t of list){
    if (t.date !== cur){ if (cur) html += '</div>'; html += `<div class="day"><p class="day-h">${dayLabel(t.date)}</p>`; cur = t.date; }
    html += txView(t);
  }
  return cur ? html + '</div>' : html;
}

/* ---------- Übersicht ---------- */
let bandAnimated = false;
function renderHome(){
  renderAbos();
  const bal = Object.fromEntries(ACCS.map(a => [a, balance(a)])), total = r2(ACCS.reduce((n, a) => n + bal[a], 0));
  const hide = balanceHidden(), eye = $('#b-eye');
  eye.innerHTML = eyeIcon(); eye.setAttribute('aria-label', eyeLabel()); eye.title = eyeLabel();
  const tEl = $('#b-total'); tEl.innerHTML = hide ? MASK : bigMoney(total); tEl.classList.toggle('neg', !hide && total < 0);
  for (const a of ACCS){ const el = $('#b-' + a); el.textContent = hide ? MASK : eur(bal[a]); el.classList.toggle('neg', !hide && bal[a] < 0); }
  // Noch kein PayPal-Startwert (z. B. weil Finanzen vorher nur Bank und Bar kannte)
  const ask = !!state.setup && state.setup.paypalStart == null && !state.tx.some(t => [t.account, t.from, t.to].includes('paypal'));
  $('#b-paypal-set').hidden = !ask; $('#b-paypal').hidden = ask;
  const plus = ACCS.filter(a => bal[a] > 0);
  const band = $('#band');
  band.innerHTML = (hide ? [] : plus).map(a => `<i class="${a}" style="flex:${bal[a]}"></i>`).join('') || '<i class="z"></i>';
  if (!bandAnimated && !hide && plus.length){ band.classList.add('grow'); bandAnimated = true; setTimeout(() => band.classList.remove('grow'), 1200); }

  const now = new Date(), ym = `${now.getFullYear()}-${pad(now.getMonth()+1)}`;
  $('#m-title').textContent = MONTHS[now.getMonth()] + ' ' + now.getFullYear();
  let inc = 0, exp = 0;
  for (const t of state.tx){
    if (!t.date.startsWith(ym)) continue;
    if (t.type === 'income') inc += t.amount;
    if (t.type === 'expense') exp += t.amount;
  }
  const diff = r2(inc - exp);
  $('#m-inc').textContent = eur(inc);
  $('#m-exp').textContent = eur(exp);
  const d = $('#m-diff'); d.textContent = signed(diff); d.className = 'num ' + (diff > 0 ? 'in' : diff < 0 ? 'out' : '');

  const rec = sorted(state.tx).slice(0, 8);
  $('#recent').innerHTML = rec.length ? listHTML(rec) +
      '<p class="fine" style="margin-top:12px">Tippe auf eine Buchung, um sie zu ändern oder zu löschen.</p>'
    : '<div class="empty"><b>Noch nichts gebucht</b>Tippe unten auf das Plus und trag deine erste Einnahme oder Ausgabe ein.</div>';
}

/* ---------- Wiederholungen (angelegt werden sie im Buchungsformular) ---------- */
const subs = () => state.subs || [];
const aboDate = s => { const d = nextDue(s), y = d.slice(0,4) !== today().slice(0,4); return parseISO(d).toLocaleDateString('de-DE', {day:'numeric', month:'long', ...(y ? {year:'numeric'} : {})}); };
const subType = s => s.type || 'expense';
function renderAbos(){
  const list = [...subs()].sort((a,b) => !!a.paused - !!b.paused || nextDue(a).localeCompare(nextDue(b)));
  $('#abo-sec').style.display = list.length ? '' : 'none';
  $('#abos').innerHTML = [['income','Einnahmen','+','in'], ['expense','Ausgaben','−','out']].map(([type, name, sign, cls]) => {
    const l = list.filter(s => subType(s) === type); if (!l.length) return '';
    return `<div class="day"><p class="day-h" style="display:flex;justify-content:space-between;gap:12px"><span>${name}</span><span class="num">${sign}${eur(perMonth(l, type))} pro Monat</span></p>` + l.map(s => `<button class="tx" data-abo="${esc(s.id)}"${s.paused ? ' style="opacity:.55"' : ''}>
      <span class="tx-ico" aria-hidden="true">${catInfo(type, s.category).e}</span>
      <span class="tx-main"><span class="tx-title">${esc(s.name)}</span><span class="tx-sub"><span class="note">${s.paused ? 'Pausiert' : 'Nächste: ' + aboDate(s)}</span></span></span>
      <span class="tx-amt num ${cls}">${sign}${eur(s.amount)}<small style="display:block;font-size:13px;font-weight:500;color:var(--ink-2);text-align:right">${EVERY[s.every]}</small></span></button>`).join('') + '</div>';
  }).join('');
}
const abo = {id:null, type:'expense', account:'bank', category:null};
const rhythm = v => /^w/.test(v) ? v : +v;
const LATE = 'Das Datum ist schon vorbei. Alles, was seitdem fällig war, wird nachgetragen.';
const tooOld = d => d < iso(new Date(new Date().getFullYear() - 2, 0, 1));
function renderAboForm(){
  setSeg('#a-acc', abo.account);
  $('#a-cats').innerHTML = CATS[abo.type].map(([id, e, n]) => `<button type="button" class="cat ${abo.category === id ? 'on' : ''}" data-cat="${id}" aria-pressed="${abo.category === id}"><span class="em" aria-hidden="true">${e}</span>${esc(n)}</button>`).join('');
  const d = $('#a-date').value;
  $('#a-hint').textContent = validDate(d) && d < today() ? LATE : '';
}
function openAbo(s){
  $('#a-err').classList.remove('show');
  Object.assign(abo, {id:s.id, type:subType(s), account:s.account, category:s.category});
  $('#a-name').value = s.name; $('#a-amount').value = toInput(s.amount);
  $('#a-every').value = String(s.every); $('#a-date').value = nextDue(s);
  $('#a-pause').textContent = s.paused ? 'Fortsetzen' : 'Pausieren';
  renderAboForm(); openModal('#m-abo');
}
/* Speichern und gleich buchen, was schon fällig ist */
function keepAbos(list){ state.subs = list; const n = state.tx.length; state = bookDue(state, today()) || state; save(); renderAll(); return state.tx.length - n; }
function saveAbo(){
  const err = $('#a-err'); err.classList.remove('show');
  const fail = m => { err.textContent = m; err.classList.add('show'); };
  const name = $('#a-name').value.trim(), a = parseAmount($('#a-amount').value), date = $('#a-date').value, every = rhythm($('#a-every').value);
  if (!name) return fail('Trag einen Namen ein.');
  if (a.empty) return fail('Trag einen Betrag ein.');
  if (a.invalid || a.value <= 0) return fail('Das ist kein gültiger Betrag. Beispiel: 9,99');
  if (!validDate(date)) return fail('Wähle ein Datum.');
  const old = subs().find(x => x.id === abo.id);
  if (!old) return fail('Diese Wiederholung gibt es nicht mehr.');
  if (old.done && date <= old.done) return fail(`Bis ${deDate(old.done)} ist schon gebucht. Wähle ein späteres Datum.`);
  if (tooOld(date)) return fail('Das Datum liegt zu weit zurück.');
  const s = {...old, name, amount:a.value, every, account:abo.account, category:abo.category};
  if (date !== nextDue(old) || every !== old.every) s.from = date; // sonst bleibt der alte Rhythmus (z. B. immer am 31.)
  const n = keepAbos(subs().map(x => x.id === s.id ? s : x));
  closeModal('#m-abo'); toast(n ? `Gespeichert und ${n === 1 ? 'eine Buchung' : n + ' Buchungen'} nachgetragen` : 'Gespeichert');
}
$('#abos').addEventListener('click', e => { const b = e.target.closest('[data-abo]'), s = b && subs().find(x => x.id === b.dataset.abo); if (s) openAbo(s); });
$('#a-acc').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; abo.account = b.dataset.v; renderAboForm(); });
$('#a-cats').addEventListener('click', e => { const b = e.target.closest('.cat'); if (!b) return; abo.category = b.dataset.cat; renderAboForm(); });
$('#a-date').addEventListener('change', renderAboForm);
$('#a-save').addEventListener('click', saveAbo);
$('#m-abo').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT'){ e.preventDefault(); saveAbo(); } });
$('#a-pause').addEventListener('click', () => {
  const s = subs().find(x => x.id === abo.id); if (!s) return;
  const next = {...s, paused: !s.paused};
  if (s.paused){ let d = next.done; for (let n = nextDue(next); n < today(); n = nextDue({...next, done:d})) d = n; next.done = d; } // was in der Pause lag, wird nicht nachgebucht
  keepAbos(subs().map(x => x.id === s.id ? next : x)); closeModal('#m-abo'); toast(next.paused ? 'Pausiert' : 'Läuft wieder');
});
$('#a-del').addEventListener('click', async () => {
  const s = subs().find(x => x.id === abo.id); if (!s) return;
  if (!await ask('Nicht mehr wiederholen?', `„${esc(s.name)}“ wird nicht mehr von selbst gebucht. Die bisherigen Buchungen bleiben.`, 'Beenden')) return;
  keepAbos(subs().filter(x => x.id !== s.id)); closeModal('#m-abo'); toast('Wiederholt sich nicht mehr');
});

/* ---------- Alle Buchungen ---------- */
function renderList(){
  const acc = $('#lf-acc').value, type = $('#lf-type').value, q = $('#lf-q').value.trim().toLowerCase();
  const list = sorted(state.tx).filter(t => {
    if (type !== 'all' && t.type !== type) return false;
    if (acc !== 'all'){
      if (t.type === 'transfer'){ if (t.from !== acc && t.to !== acc) return false; }
      else if (t.account !== acc) return false;
    }
    if (q){
      const cat = (t.type === 'income' || t.type === 'expense') ? catInfo(t.type, t.category).n : '';
      if (!`${t.note || ''} ${cat} ${TYPE_N[t.type]}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
  $('#list-count').textContent = list.length === 1 ? '1 Buchung' : `${list.length} Buchungen`;
  $('#all-list').innerHTML = list.length ? listHTML(list) :
    (state.tx.length ? '<div class="empty"><b>Keine Treffer</b>Ändere die Filter oder die Suche.</div>'
                     : '<div class="empty"><b>Noch nichts gebucht</b>Tippe unten auf das Plus.</div>');
}

/* ---------- Mehr ---------- */
let recAcc = 'bank';
function renderMore(){
  if (!$('#r-date').value) $('#r-date').value = today();
  const d = $('#r-date').value || today();
  const cur = balance(recAcc, d);
  $('#r-current').textContent = balanceHidden() ? MASK : eur(cur);
  const a = parseAmount($('#r-amount').value), dEl = $('#r-diff');
  if (a.value !== undefined){
    const diff = r2(a.value - cur);
    dEl.textContent = diff === 0 ? 'stimmt' : signed(diff);
    dEl.className = 'num ' + (diff > 0 ? 'in' : diff < 0 ? 'out' : '');
  } else { dEl.textContent = '–'; dEl.className = 'num'; }
  const s = state.setup;
  $('#start-info').textContent = s && balanceHidden() ? 'Ausgeblendet. Tippe oben auf das Auge.' : s ? `Bank ${eur(s.bankStart)} am ${deDate(s.bankDate)}, Bar ${eur(s.cashStart)} am ${deDate(s.cashDate)}, ${s.paypalStart == null ? 'PayPal noch ohne Startwert' : `PayPal ${eur(s.paypalStart)} am ${deDate(s.paypalDate)}`}.` : '';
}
function doReconcile(){
  const err = $('#r-err'); err.classList.remove('show');
  const fail = m => { err.textContent = m; err.classList.add('show'); };
  const d = $('#r-date').value, a = parseAmount($('#r-amount').value);
  if (a.empty) return fail('Trag den tatsächlichen Stand ein.');
  if (a.invalid) return fail('Das ist keine gültige Zahl. Beispiel: 123,45');
  if (recAcc === 'cash' && a.value < 0) return fail('Bargeld kann nicht unter 0 € liegen.');
  if (!validDate(d)) return fail('Wähle einen Stichtag.');
  const diff = r2(a.value - balance(recAcc, d));
  if (diff === 0){ toast('Stimmt schon. Keine Korrektur nötig.'); return; }
  state.tx.push({id:uid(), type:'correction', account:recAcc, amount:diff, date:d, note:`Abgleich auf ${eur(a.value)}`, created:Date.now()});
  save(); $('#r-amount').value = ''; renderAll();
  toast(`Korrektur über ${signed(diff)} gebucht`);
}

/* ---------- Diagramme ---------- */
const filt = {period:'month', acc:'both'};
const charts = {};
function earliestDate(){
  let e = state.setup ? ACCS.map(a => state.setup[a + 'Date']).filter(Boolean).sort()[0] || today() : today();
  for (const t of state.tx) if (t.date < e) e = t.date;
  return e;
}
function latestDate(){ let l = today(); for (const t of state.tx) if (t.date > l) l = t.date; return l; }
function periodRange(p){
  const t = new Date(), y = t.getFullYear(), m = t.getMonth();
  switch (p){
    case 'month': return [iso(new Date(y, m, 1)), iso(new Date(y, m+1, 0))];
    case 'last':  return [iso(new Date(y, m-1, 1)), iso(new Date(y, m, 0))];
    case '3m':    return [iso(new Date(y, m-2, 1)), iso(new Date(y, m+1, 0))];
    case 'year':  return [iso(new Date(y, 0, 1)), iso(new Date(y, 11, 31))];
    default:      return [earliestDate(), latestDate()];
  }
}
const destroy = k => { if (charts[k]){ charts[k].destroy(); delete charts[k]; } };
const shortDate = (s, yr) => { const [y,m,d] = s.split('-'); return yr ? `${d}.${m}.${y.slice(2)}` : `${d}.${m}.`; };

function renderCharts(){
  const [from, to] = periodRange(filt.period);
  $('#cf-range').textContent = `${deDate(from)} bis ${deDate(to)}`;
  if (typeof Chart === 'undefined'){ $('#chart-missing').style.display = 'block'; return; }
  $('#chart-missing').style.display = 'none';

  const ink2 = css('--ink-2'), line = css('--line'), surface = css('--paper');
  Chart.defaults.font.family = css('--sans');
  Chart.defaults.font.size = 12;
  Chart.defaults.color = ink2;
  const tooltip = {backgroundColor: css('--ink'), titleColor: css('--paper'), bodyColor: css('--paper'), padding:10, cornerRadius:10, displayColors:false};
  const yTicks = {callback: v => NF0.format(v)};

  const acc = filt.acc;
  const inRange = state.tx.filter(t => t.date >= from && t.date <= to);
  const accOk = t => acc === 'both' || t.account === acc;

  /* Donut */
  const sums = {};
  for (const t of inRange) if (t.type === 'expense' && accOk(t)) sums[t.category] = (sums[t.category] || 0) + t.amount;
  const cats = Object.keys(sums).sort((a,b) => sums[b] - sums[a]);
  const total = r2(cats.reduce((s,k) => s + sums[k], 0));
  destroy('donut');
  $('#donut-center').innerHTML = `<div><div class="k">Ausgaben</div><div class="v num">${eur(total)}</div></div>`;
  if (cats.length){
    charts.donut = new Chart($('#c-donut'), {
      type:'doughnut',
      data:{ labels: cats.map(k => catInfo('expense', k).n),
        datasets:[{ data: cats.map(k => r2(sums[k])), backgroundColor: cats.map(k => CAT_COLORS[k] || '#999'), borderColor: surface, borderWidth:3, hoverOffset:4 }]},
      options:{ responsive:true, maintainAspectRatio:false, cutout:'70%',
        plugins:{ legend:{display:false}, tooltip:{...tooltip, callbacks:{ label: c => `${eur(c.raw)} (${PF.format(c.raw / total)})` }} } }
    });
    $('#donut-legend').innerHTML = cats.map(k => {
      const c = catInfo('expense', k);
      return `<div class="li"><span class="dot" style="background:${CAT_COLORS[k] || '#999'}"></span><span>${c.e} ${esc(c.n)}</span><span class="e num">${eur(sums[k])}</span><span class="p num">${PF.format(sums[k] / total)}</span></div>`;
    }).join('');
  } else {
    $('#donut-legend').innerHTML = '<p class="fine">In diesem Zeitraum gibt es keine Ausgaben.</p>';
  }

  const start = from > earliestDate() ? from : earliestDate();
  const end = to < latestDate() ? to : latestDate();
  const noData = 'Für diesen Zeitraum gibt es noch keine Daten.';

  /* Linie */
  destroy('line');
  if (!state.setup || start > end || balanceHidden()){
    $('#line-empty').textContent = state.setup && start <= end ? 'Kontostand ausgeblendet. Tippe oben auf das Auge.' : noData; $('#line-empty').style.display = 'grid';
  } else {
    $('#line-empty').style.display = 'none';
    const days = Math.round((parseISO(end) - parseISO(start)) / 864e5);
    let pts;
    if (days <= 120){ pts = []; const d = parseISO(start); for (let i = 0; i <= days; i++){ pts.push(iso(d)); d.setDate(d.getDate() + 1); } }
    else { const set = new Set([start, end]); for (const t of state.tx) if (t.date >= start && t.date <= end) set.add(t.date); pts = [...set].sort(); }
    const multiYear = start.slice(0,4) !== end.slice(0,4);
    const data = Object.fromEntries(ACCS.map(a => [a, pts.map(d => balance(a, d))]));
    /* Beginnt der Zeitraum am allerersten Tag, kommen die Startwerte als eigener Punkt davor */
    const withStart = start === earliestDate();
    if (withStart){
      const before = d => { let b = +state.setup[d + 'Start'] || 0; for (const t of state.tx) if (t.date < start) b += delta(t, d); return r2(b); };
      pts.unshift('Start'); ACCS.forEach(a => data[a].unshift(before(a)));
    }
    const sets = ACCS.filter(a => acc === a || (acc === 'both' && data[a].some(Boolean))).map(a => ({label:ACC[a], data:data[a], borderColor:css('--' + a)}));
    if (acc === 'both') sets.push({label:'Gesamt', data:pts.map((_, i) => r2(ACCS.reduce((n, a) => n + data[a][i], 0))), borderColor:css('--ink'), borderWidth:3});
    sets.forEach(s => Object.assign(s, {backgroundColor:s.borderColor, borderWidth:s.borderWidth || 2, pointRadius: pts.length > 31 ? 0 : 3, pointHoverRadius:5, tension:0, stepped: days > 120 ? 'after' : false}));
    charts.line = new Chart($('#c-line'), {
      type:'line',
      data:{ labels: pts.map(d => d === 'Start' ? 'Start' : shortDate(d, multiYear)), datasets: sets },
      options:{ responsive:true, maintainAspectRatio:false, interaction:{mode:'index', intersect:false},
        plugins:{ legend:{position:'bottom', labels:{usePointStyle:true, pointStyle:'rectRounded', boxWidth:10}},
          tooltip:{...tooltip, displayColors:true, callbacks:{ title: it => pts[it[0].dataIndex] === 'Start' ? 'Startwerte' : deDate(pts[it[0].dataIndex]), label: c => ` ${c.dataset.label}: ${eur(c.raw)}` }} },
        scales:{ y:{ ticks:yTicks, grid:{color:line}, border:{display:false} }, x:{ grid:{display:false}, ticks:{maxTicksLimit:8} } } }
    });
  }

  /* Balken */
  destroy('bar');
  if (start > end){
    $('#bar-empty').textContent = noData; $('#bar-empty').style.display = 'grid';
  } else {
    $('#bar-empty').style.display = 'none';
    const months = [], d = parseISO(start.slice(0,7) + '-01'), endYM = end.slice(0,7);
    while (iso(d).slice(0,7) <= endYM){ months.push(iso(d).slice(0,7)); d.setMonth(d.getMonth() + 1); }
    const inc = months.map(() => 0), exp = months.map(() => 0);
    for (const t of inRange){
      if (!accOk(t)) continue;
      const i = months.indexOf(t.date.slice(0,7)); if (i < 0) continue;
      if (t.type === 'income') inc[i] += t.amount;
      if (t.type === 'expense') exp[i] += t.amount;
    }
    charts.bar = new Chart($('#c-bar'), {
      type:'bar',
      data:{ labels: months.map(m => MON_S[+m.slice(5) - 1] + ' ' + m.slice(2,4)),
        datasets:[
          {label:'Einnahmen', data:inc.map(r2), backgroundColor:css('--in'), borderRadius:6, maxBarThickness:36},
          {label:'Ausgaben', data:exp.map(r2), backgroundColor:css('--out'), borderRadius:6, maxBarThickness:36}
        ]},
      options:{ responsive:true, maintainAspectRatio:false,
        plugins:{ legend:{position:'bottom', labels:{usePointStyle:true, pointStyle:'rectRounded', boxWidth:10}},
          tooltip:{...tooltip, callbacks:{ label: c => `${c.dataset.label}: ${eur(c.raw)}` }} },
        scales:{ y:{ beginAtZero:true, ticks:yTicks, grid:{color:line}, border:{display:false} }, x:{ grid:{display:false} } } }
    });
  }
}

/* ---------- Farbschema ---------- */
function applyTheme(){ if (view === 'charts') renderCharts(); }
const offTheme = api.onTheme(() => setTimeout(applyTheme, 30));

/* ---------- Navigation ---------- */
let view = 'home';
function setView(v){
  view = v;
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  $$('.fin-tabs .t').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  window.scrollTo({top:0});
  renderAll();
}
function renderAll(){
  renderHome();
  if (view === 'list') renderList();
  if (view === 'charts') renderCharts();
  if (view === 'more') renderMore();
}

/* ---------- Dialoge ---------- */
let confirmResolve = null;
const anyOpen = () => $$('.fsheet-bg.open,.fdialog-bg.open').length > 0;
function openModal(id){ $(id).classList.add('open'); document.body.style.overflow = 'hidden'; }
function closeModal(id){
  $(id).classList.remove('open');
  if (!anyOpen()) document.body.style.overflow = '';
  if (id === '#m-confirm' && confirmResolve){ const r = confirmResolve; confirmResolve = null; r(false); }
}
function ask(title, html, okLabel = 'Löschen', danger = true){
  return new Promise(res => {
    $('#c-title').textContent = title; $('#c-msg').innerHTML = html;
    const ok = $('#c-ok'); ok.textContent = okLabel; ok.className = 'btn ' + (danger ? 'danger' : '');
    confirmResolve = res; openModal('#m-confirm');
  });
}
$('#c-ok').addEventListener('click', () => { const r = confirmResolve; confirmResolve = null; closeModal('#m-confirm'); r && r(true); });
$('#c-cancel').addEventListener('click', () => closeModal('#m-confirm'));

const toast = api.toast;

/* ---------- Buchungsformular ---------- */
const form = {id:null, type:'expense', account:'bank', category:null};
function setSeg(sel, v){ $$(sel + ' button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); }
/** Gehört die geöffnete Buchung zu einer laufenden Wiederholung? */
const formSub = () => { const t = form.id && state.tx.find(x => x.id === form.id); return t && t.abo ? subs().find(s => s.id === t.abo) : null; };
function renderForm(){
  setSeg('#f-type', form.type);
  setSeg('#f-acc', form.account);
  const isT = form.type === 'transfer';
  $('#f-acc-wrap').style.display = isT ? 'none' : '';
  $('#f-cat-wrap').style.display = isT ? 'none' : '';
  $('#f-transfer-wrap').style.display = isT ? '' : 'none';
  const live = formSub();
  $('#f-rep-wrap').style.display = isT || form.type === 'correction' || live ? 'none' : '';
  $('#f-rep-on').style.display = live ? '' : 'none';
  if (live) $('#f-rep-txt').textContent = `${live.paused ? 'Pausiert' : 'Wird ' + EVERY[live.every] + ' von selbst gebucht'}. Was du hier änderst, gilt nur für diese eine Buchung.`;
  const d = $('#f-date').value, rep = $('#f-rep').value;
  $('#f-rep-hint').textContent = !rep || !validDate(d) ? '' : d < today() ? LATE : d > today() ? 'Wird ab diesem Tag von selbst gebucht.' : 'Wird ab dem nächsten Mal von selbst gebucht.';
  if (!isT) $('#f-cats').innerHTML = CATS[form.type].map(([id, e, n]) =>
    `<button type="button" class="cat ${form.category === id ? 'on' : ''}" data-cat="${id}" aria-pressed="${form.category === id}"><span class="em" aria-hidden="true">${e}</span>${esc(n)}</button>`).join('');
  $$('#f-presets button').forEach(b => b.classList.toggle('on', b.dataset.from === $('#f-from').value && b.dataset.to === $('#f-to').value));
}
function openForm(t){
  $('#f-rep').value = '';
  $('#f-err').classList.remove('show');
  if (t){
    Object.assign(form, {id:t.id, type:t.type, account:t.account || 'bank', category:t.category || null});
    $('#f-from').value = t.from || 'bank'; $('#f-to').value = t.to || 'cash';
    $('#f-amount').value = toInput(t.amount); $('#f-date').value = t.date; $('#f-note').value = t.note || '';
    $('#f-title').textContent = 'Buchung ändern';
    $('#f-save').textContent = 'Änderung speichern';
    $('#f-del').style.display = '';
  } else {
    Object.assign(form, {id:null, type:'expense', category:null});
    $('#f-from').value = 'bank'; $('#f-to').value = 'cash';
    $('#f-amount').value = ''; $('#f-date').value = today(); $('#f-note').value = '';
    $('#f-title').textContent = 'Neue Buchung';
    $('#f-save').textContent = 'Speichern';
    $('#f-del').style.display = 'none';
  }
  renderForm();
  openModal('#m-tx');
  if (!t) setTimeout(() => $('#f-amount').focus(), 60);
}
function saveForm(){
  const err = $('#f-err'); err.classList.remove('show');
  const fail = m => { err.textContent = m; err.classList.add('show'); };
  const a = parseAmount($('#f-amount').value);
  if (a.empty) return fail('Trag einen Betrag ein.');
  if (a.invalid) return fail('Das ist keine gültige Zahl. Beispiel: 12,50');
  if (a.value < 0) return fail('Beträge sind immer positiv. Wähle oben Ausgabe oder Einnahme.');
  if (a.value === 0) return fail('Der Betrag muss größer als 0 € sein.');
  const date = $('#f-date').value;
  if (!validDate(date)) return fail('Wähle ein Datum.');
  const t = {id: form.id || uid(), type: form.type, amount: a.value, date, note: $('#f-note').value.trim()};
  if (form.type === 'transfer'){
    t.from = $('#f-from').value; t.to = $('#f-to').value;
    if (t.from === t.to) return fail('Von- und Nach-Konto müssen verschieden sein.');
  } else {
    if (!form.category) return fail('Wähle eine Kategorie.');
    t.account = form.account; t.category = form.category;
  }
  const editing = !!form.id, every = t.type !== 'transfer' && t.type !== 'correction' && !formSub() && $('#f-rep').value ? rhythm($('#f-rep').value) : 0;
  if (editing && !state.tx.some(x => x.id === form.id)) return fail('Diese Buchung gibt es nicht mehr.');
  let later = false;
  if (every){ // diese Buchung ist die erste, ab der nächsten wird von selbst gebucht
    if (tooOld(date)) return fail('Zum Wiederholen liegt das Datum zu weit zurück.');
    later = !editing && date > today(); // beginnt erst später: noch nichts buchen
    const s = {id:uid(), type:t.type, name: t.note || catInfo(t.type, t.category).n, amount:t.amount, every, account:t.account, category:t.category, from:date, done: later ? null : date};
    if (!editing) t.id = `abo-${s.id}-${date}`;
    t.abo = s.id; state.subs = [...subs(), s];
  }
  if (editing){
    const i = state.tx.findIndex(x => x.id === form.id);
    if (i < 0) return fail('Diese Buchung gibt es nicht mehr.');
    t.created = state.tx[i].created; if (!t.abo && state.tx[i].abo) t.abo = state.tx[i].abo; state.tx[i] = t;
  } else if (!later) { t.created = Date.now(); state.tx.push(t); }
  const more = every ? keepAbos(state.subs) : (save(), renderAll(), 0);
  closeModal('#m-tx');
  toast(more ? `Gespeichert und ${more === 1 ? 'eine Buchung' : more + ' Buchungen'} nachgetragen` : every ? `Gespeichert, wiederholt sich ${EVERY[every]}` : editing ? 'Änderung gespeichert' : 'Gespeichert');
}
async function deleteTx(t){
  const what = t.type === 'transfer' ? 'diese Umbuchung' : t.type === 'correction' ? 'diese Korrektur' : `„${esc(catInfo(t.type, t.category).n)}“`;
  const ok = await ask('Buchung löschen?', `Willst du ${what} über ${eur(Math.abs(t.amount))} vom ${deDate(t.date)} löschen? Die Stände werden neu berechnet.`);
  if (!ok) return false;
  state.tx = state.tx.filter(x => x.id !== t.id);
  save(); renderAll(); toast('Buchung gelöscht');
  return true;
}
$('#f-type').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (form.type !== b.dataset.v) form.category = null; form.type = b.dataset.v; renderForm(); });
$('#f-acc').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; form.account = b.dataset.v; renderForm(); });
$('#f-cats').addEventListener('click', e => { const b = e.target.closest('.cat'); if (!b) return; form.category = b.dataset.cat; renderForm(); });
$('#f-presets').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('#f-from').value = b.dataset.from; $('#f-to').value = b.dataset.to; renderForm(); });
$('#f-from').addEventListener('change', renderForm);
$('#f-to').addEventListener('change', renderForm);
$('#f-rep').addEventListener('change', renderForm);
$('#f-date').addEventListener('change', renderForm);
$('#f-rep-edit').addEventListener('click', () => { const s = formSub(); if (s){ closeModal('#m-tx'); openAbo(s); } });
$('#f-save').addEventListener('click', saveForm);
$('#f-del').addEventListener('click', async () => {
  const t = state.tx.find(x => x.id === form.id);
  if (t && await deleteTx(t)) closeModal('#m-tx');
});
$('#m-tx').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT'){ e.preventDefault(); saveForm(); } });
$('#fab').addEventListener('click', () => state.setup ? openForm() : openSetup(false));

/* Tippen auf eine Buchung: ändern (Korrekturen: löschen) */
root.addEventListener('click', e => {
  const row = e.target.closest('.tx'); if (!row || row.dataset.abo) return;
  const t = state.tx.find(x => x.id === row.dataset.id); if (!t) return;
  if (t.type === 'correction') deleteTx(t); else openForm(t);
});

/* ---------- Startwerte ---------- */
function openSetup(edit){
  $('#s-err').classList.remove('show');
  const s = state.setup;
  $('#s-title').textContent = edit ? 'Startwerte ändern' : 'Wie viel Geld hast du gerade?';
  $('#s-text').textContent = edit ? 'Ab diesen Ständen rechnet FINANZEN. Deine Buchungen bleiben erhalten.'
    : 'Trag einmal deine aktuellen Stände ein. Danach rechnet FINANZEN alles aus deinen Buchungen selbst weiter.';
  $('#s-bank').value = s ? toInput(s.bankStart) : '';
  $('#s-cash').value = s ? toInput(s.cashStart) : '';
  $('#s-paypal').value = s && s.paypalStart != null ? toInput(s.paypalStart) : '';
  $('#s-paypal-date').value = (s && s.paypalDate) || today();
  $('#s-bank-date').value = s ? s.bankDate : today();
  $('#s-cash-date').value = s ? s.cashDate : today();
  $('#s-cancel').style.display = edit ? '' : 'none';
  openModal('#m-setup');
}
$('#s-save').addEventListener('click', () => {
  const err = $('#s-err'); err.classList.remove('show');
  const fail = m => { err.textContent = m; err.classList.add('show'); };
  const b = parseAmount($('#s-bank').value), c = parseAmount($('#s-cash').value), p = parseAmount($('#s-paypal').value);
  const bd = $('#s-bank-date').value, cd = $('#s-cash-date').value, pd = $('#s-paypal-date').value;
  if (b.empty || c.empty) return fail('Trag Bankkonto und Bargeld ein. 0 ist erlaubt.');
  if (b.invalid || c.invalid || p.invalid) return fail('Das ist keine gültige Zahl. Beispiel: 500 oder 49,90');
  if (c.value < 0) return fail('Bargeld kann nicht unter 0 € liegen.');
  if (!validDate(bd) || !validDate(cd) || (!p.empty && !validDate(pd))) return fail('Wähle für jeden Stand ein Datum.');
  const first = !state.setup;
  state.setup = {bankStart:b.value, bankDate:bd, cashStart:c.value, cashDate:cd, ...(p.empty ? {} : {paypalStart:p.value, paypalDate:pd})};
  save(); closeModal('#m-setup'); renderAll();
  toast(first ? 'Startwerte gespeichert. Los geht’s!' : 'Startwerte gespeichert');
});
$('#btn-start').addEventListener('click', () => openSetup(true));
$('#b-eye').addEventListener('click', () => { toggleBalance(); renderAll(); });
$('#b-paypal-set').addEventListener('click', () => { openSetup(true); setTimeout(() => $('#s-paypal').focus(), 60); });
$('#btn-reset').addEventListener('click', async () => {
  const ok = await ask('Alle Daten löschen?', 'Alle Buchungen, Wiederholungen und Startwerte werden endgültig gelöscht. Exportiere vorher ein Backup, wenn du sie behalten willst.', 'Alles löschen');
  if (!ok) return;
  state = {version:1, setup:null, tx:[]};
  save(); bandAnimated = false; setView('home'); openSetup(false);
});

/* Schließen: Kreuz, Hintergrund, Esc (Ersteinrichtung nicht) */
const lockedSetup = id => false; // im Dashboard darf man das Blatt immer schließen
$$('[data-close]').forEach(b => b.addEventListener('click', () => closeModal('#' + b.closest('.fsheet-bg').id)));
$$('.fsheet-bg,.fdialog-bg').forEach(m => m.addEventListener('click', e => { if (e.target === m && !lockedSetup(m.id)) closeModal('#' + m.id); }));
const onKey = e => {
  if (e.key !== 'Escape') return;
  const m = $$('.fsheet-bg.open,.fdialog-bg.open').pop();
  if (m && !lockedSetup(m.id)) closeModal('#' + m.id);
};
document.addEventListener('keydown', onKey);

/* ---------- Backup & CSV ---------- */
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
async function deliver(name, content, mime){
  const blob = new Blob([content], {type:mime});
  if (isIOS && navigator.canShare){
    const file = new File([blob], name, {type:mime});
    if (navigator.canShare({files:[file]})){
      try { await navigator.share({files:[file]}); return true; } catch(e){ if (e.name === 'AbortError') return false; }
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  return true;
}
$('#btn-export').addEventListener('click', async () => {
  if (await deliver(`finanzen-backup-${today()}.json`, JSON.stringify({...state, exported:new Date().toISOString()}, null, 2), 'application/json'))
    toast('Backup exportiert');
});
$('#btn-import').addEventListener('click', () => $('#import-file').click());
$('#s-import').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const rd = new FileReader();
  rd.onload = async () => {
    let s;
    try { s = JSON.parse(rd.result); } catch(err){ return toast('Diese Datei ist kein FINANZEN-Backup.'); }
    if (!validState(s) || !s.setup) return toast('Diese Datei ist kein FINANZEN-Backup.');
    if (!s.tx.every(t => t && t.id && TYPE_N[t.type] && isFinite(t.amount) && validDate(t.date))) return toast('Das Backup enthält fehlerhafte Buchungen.');
    const ok = await ask('Backup importieren?', `Das Backup enthält ${s.tx.length} Buchungen. Deine aktuellen Daten werden dadurch ersetzt.`, 'Importieren', false);
    if (!ok) return;
    state = {version:1, setup:s.setup, tx:s.tx, ...(Array.isArray(s.subs) ? {subs:s.subs} : {})};
    save(); closeModal('#m-setup'); renderAll(); toast('Backup importiert'); api.onImported && api.onImported();
  };
  rd.readAsText(f);
});
$('#btn-csv').addEventListener('click', async () => {
  const q = v => { v = String(v ?? ''); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const n = v => r2(v).toFixed(2).replace('.', ',');
  const rows = [['Datum','Art','Konto','Kategorie','Betrag (EUR)','Notiz']];
  if (state.setup){
    for (const a of ACCS) if (state.setup[a + 'Start'] != null) rows.push([deDate(state.setup[a + 'Date']), 'Startwert', ACC[a], '', n(state.setup[a + 'Start']), '']);
  }
  for (const t of sorted(state.tx).reverse()){
    if (t.type === 'transfer') rows.push([deDate(t.date), 'Umbuchung', `${ACC[t.from]} -> ${ACC[t.to]}`, '', n(t.amount), t.note]);
    else if (t.type === 'correction') rows.push([deDate(t.date), 'Korrektur', ACC[t.account], '', n(t.amount), t.note]);
    else rows.push([deDate(t.date), TYPE_N[t.type], ACC[t.account], catInfo(t.type, t.category).n, n(t.type === 'expense' ? -t.amount : t.amount), t.note]);
  }
  if (await deliver(`finanzen-${today()}.csv`, '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8'))
    toast('CSV exportiert');
});

/* ---------- Verdrahtung ---------- */
$$('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
['#lf-acc','#lf-type'].forEach(s => $(s).addEventListener('change', renderList));
$('#lf-q').addEventListener('input', renderList);
function segGroup(sel, key){
  $(sel).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    filt[key] = b.dataset.v; setSeg(sel, b.dataset.v); renderCharts();
  });
}
segGroup('#cf-period', 'period');
segGroup('#cf-acc', 'acc');
$('#r-acc').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; recAcc = b.dataset.v; setSeg('#r-acc', recAcc); renderMore(); });
$('#r-amount').addEventListener('input', renderMore);
$('#r-date').addEventListener('change', renderMore);
$('#r-save').addEventListener('click', doReconcile);
$('#r-amount').addEventListener('keydown', e => { if (e.key === 'Enter') doReconcile(); });

/* ---------- Start ---------- */
renderAll();
if (!state.setup && api.firstRun) openSetup(false);
return {
  openNew: () => state.setup ? openForm() : openSetup(false),
  isBusy: () => anyOpen() || !!(document.activeElement && root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)),
  reload(){ state = load(); renderAll(); },
  importState(s){ if (!validState(s) || !s.setup) return false; state = {version:1, setup:s.setup, tx:s.tx, ...(Array.isArray(s.subs) ? {subs:s.subs} : {})}; save(); renderAll(); return true; },
  destroy(){ document.removeEventListener('keydown', onKey); offTheme(); Object.keys(charts).forEach(destroy); document.body.style.overflow = ''; }
};
}

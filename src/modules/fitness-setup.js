// Fitness: Einrichtung/Einstellungen zum Anklicken und die Eingabe-Blätter (Sport eintragen, krank melden).
import { esc, uid, ls, today, fmtDate, WD, WD_LONG } from '../lib/util.js';
import { sheet, toast } from '../lib/ui.js';
import { MUSCLES, FOCUS, exerciseList, GOALS, EQUIP, BANDS, INJURIES, INTENSITY, DEFAULT_PROFILE, ageOn, weightOn, exerciseName, injuriesOf, sportsOn, mondayOf, shiftDay } from '../lib/fitness.js';
import { fitState, currentVersion, saveVersion, saveWeight, saveBest, setSportOff, saveOnce, removeOnce, startSick } from '../lib/fitness-data.js';

export const num = v => String(v ?? '').replace('.', ',');
const toNum = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const SPORTS = ['Volleyball', 'Basketball', 'Fußball', 'Laufen', 'Rad', 'Schwimmen'];
const WEIGHTS = { kh: [1, 2, 3, 4, 5, 6, 8, 10, 12.5, 15, 20], kb: [4, 6, 8, 10, 12, 16, 20, 24] };
const PLATES = [1.25, 2.5, 5, 10, 15, 20];
const DRAFT = 'dash:fit:draft';

const chip = (act, v, label, on) => `<button type="button" class="ft-chip ${on ? 'on' : ''}" data-act="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(label)}</button>`;
const chips = (act, entries, isOn) => `<div class="ft-chips">${entries.map(([v, l]) => chip(act, v, l, isOn(v))).join('')}</div>`;
const field = (label, body, hint = '') => `<div class="ft-field"><div class="ft-label">${label}</div>${body}${hint ? `<p class="small">${hint}</p>` : ''}</div>`;
const toggleIn = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
export const sportLine = s => `${(s.days || []).map(d => WD[d]).join(', ')} · ${s.time} · ${s.dur} Min.${s.counts === false ? ' · zählt nicht mit' : ''}`;

/** Bestwerte am Stück: Felder und Prüfung (Einrichtung, Einstellungen, Umstieg auf den neuen Plan) */
export const bestFields = (push = '', pull = '') => `<div class="ft-2"><label class="ft-field"><span class="ft-label">Liegestütze am Stück</span><input name="push" data-in="push" value="${esc(push)}" inputmode="numeric" maxlength="3" placeholder="z. B. 20" autocomplete="off"></label>
  <label class="ft-field"><span class="ft-label">Klimmzüge am Stück</span><input name="pull" data-in="pull" value="${esc(pull)}" inputmode="numeric" maxlength="2" placeholder="z. B. 5" autocomplete="off"></label></div>
  <p class="small">Normale, saubere Wiederholungen ohne Pause. Schaffst du noch keinen, trag 0 ein.</p>`;
export function readBest(push, pull) {
  const n = (v, max) => /^\d{1,3}$/.test(String(v).trim()) && +v <= max ? +v : null, a = n(push, 200), b = n(pull, 60);
  return a == null ? { error: 'Bitte trag ein, wie viele Liegestütze du am Stück schaffst.' } : b == null ? { error: 'Bitte trag ein, wie viele Klimmzüge du am Stück schaffst (0 ist okay).' } : { push: a, pull: b };
}
const lastBest = k => { const t = fitState().tests.filter(x => x[k] != null); return t.length ? String(t[t.length - 1][k]) : ''; };

/** Entwurf für die Einrichtung: gespeicherte Einstellungen oder ein angefangener Entwurf */
function newDraft() {
  const v = currentVersion(), st = fitState();
  if (!v) { const d = ls.get(DRAFT); if (d && d.p) return d; }
  const p = structuredClone(v ? v.profile : DEFAULT_PROFILE);
  return { p: { ...p, eqd: { kh: [], khPair: true, kb: [], kbPair: false, lhBar: 20, rack: false, plates: {}, band: [1], kabel: { min: 5, max: 50, step: 5 }, own: '', ...p.eqd } },
    age: num(ageOn(p, today())), height: num(p.height), weight: num(weightOn(st.weights, today())), push: lastBest('push'), pull: lastBest('pull'), sports: structuredClone(v ? v.sports : []), step: 0 };
}

/** Übungsliste zum Auswählen. p = Einstellungen im Entwurf, save() nach jedem Tipp */
const GROUPS = { ...MUSCLES, koennen: 'Handstand und Co.', ausdauer: 'Ausdauer' };
function librarySheet(p, save, onClose) {
  const all = exerciseList(fitState(), p), state = { g: 'alle', q: '', only: true }, open = new Set(); p.fav ||= []; p.no ||= [];
  const s = sheet('Übungen auswählen', `<div class="ft-lib"><p class="muted">Mit + suchst du dir Übungen aus. Sie kommen dann bevorzugt dran und wechseln sich ab. Den Rest füllt der Plan selbst.</p>
    <div class="ft-lib-top"><input type="search" placeholder="Übung suchen" aria-label="Übung suchen" autocomplete="off"><div class="ft-lib-g"></div></div>
    <label class="check"><input type="checkbox" data-only checked> Nur was ich gerade machen kann</label><div data-list></div></div>`, { onClose }), $ = q => s.el.querySelector(q);
  const row = x => { const on = p.fav.includes(x.id), no = p.no.includes(x.id), o = open.has(x.id);
    return `<div class="ft-li ${no ? 'no' : ''}" data-id="${x.id}"><div class="ft-li-h"><button type="button" class="ft-li-m" data-info aria-expanded="${o}"><b>${esc(x.name)}</b><span>${esc(no ? 'Wird nie vorgeschlagen' : x.why || (x.eq.length ? x.eq.join(', ') : 'Ohne Geräte'))}</span></button>
      <button type="button" class="icon-btn ${on ? 'on' : ''}" data-pick aria-pressed="${on}" aria-label="${esc(x.name)} auswählen">${on ? '✓' : '+'}</button></div>
      ${o ? `<div class="ft-li-b"><p>${esc(x.hint)}</p>${x.steps.length > 1 ? `<p class="small">Wird mit der Zeit schwerer: ${esc(x.steps.join(', dann '))}</p>` : ''}${x.why ? `<p class="small">${esc(x.why)}. Auswählen kannst du sie trotzdem, sie kommt dran, sobald es passt.</p>` : ''}<button type="button" class="btn ghost small" data-no>${no ? 'Wieder erlauben' : 'Nie vorschlagen'}</button></div>` : ''}</div>`; };
  const chipsRow = () => { const at = $('.ft-lib-g').scrollLeft; $('.ft-lib-g').innerHTML = [['alle', 'Alle'], ['fav', `Ausgewählt (${p.fav.length})`], ...Object.entries(GROUPS)].map(([k, l]) => chip('g', k, l, state.g === k)).join(''); $('.ft-lib-g').scrollLeft = at; };
  function list() {
    const q = state.q.toLowerCase().split(/\s+/).filter(Boolean), hit = all.filter(x => (state.g === 'alle' || (state.g === 'fav' ? p.fav.includes(x.id) : x.m === state.g)) && (state.g === 'fav' || !state.only || !x.why) && q.every(w => `${x.name} ${x.steps.join(' ')} ${GROUPS[x.m]} ${x.eq.join(' ')}`.toLowerCase().includes(w)));
    $('[data-list]').innerHTML = Object.entries(GROUPS).map(([k, l]) => { const L = hit.filter(x => x.m === k); return L.length ? `<h3>${l} (${L.length})</h3>${L.map(row).join('')}` : ''; }).join('') || `<p class="muted">${state.g === 'fav' ? 'Noch nichts ausgewählt. Der Plan sucht gerade alles selbst aus.' : 'Keine Übung gefunden.'}</p>`;
  }
  s.el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'g') { state.g = b.dataset.v; chipsRow(); list(); return; }
    const li = b.closest('.ft-li'), id = li?.dataset.id; if (!id) return;
    if (b.hasAttribute('data-info')) open.has(id) ? open.delete(id) : open.add(id);
    else if (b.hasAttribute('data-pick')) { p.fav = toggleIn(p.fav, id); p.no = p.no.filter(x => x !== id); save(); chipsRow(); }
    else { p.no = toggleIn(p.no, id); p.fav = p.fav.filter(x => x !== id); save(); chipsRow(); }
    const sel = ['data-info', 'data-pick', 'data-no'].find(a => b.hasAttribute(a)); li.outerHTML = row(all.find(x => x.id === id)); $(`[data-id="${id}"] [${sel}]`)?.focus({ preventScroll: true });
  });
  s.el.addEventListener('input', e => { if (e.target.type === 'search') { state.q = e.target.value; list(); } else { state.only = e.target.checked; list(); } });
  chipsRow(); list();
}

/** Einrichtung (Schritt für Schritt) bzw. Einstellungen (alles auf einer Seite). done() nach dem Speichern. */
export function setupView(root, { done }) {
  const d = newDraft(), first = !currentVersion(); let touched = false;
  const keep = () => { touched = true; if (first) ls.set(DRAFT, d); };
  const input = (key, val, attrs = '') => `<input data-in="${key}" value="${esc(val)}" autocomplete="off" ${attrs}>`;

  const you = () => `<div class="ft-3">${field('Alter', input('age', d.age, 'inputmode="numeric" maxlength="2" placeholder="Jahre" aria-label="Alter in Jahren"'))}
      ${field('Größe (cm)', input('height', d.height, 'inputmode="numeric" maxlength="3" placeholder="cm" aria-label="Größe in Zentimeter"'))}
      ${!first ? '' : field('Gewicht (kg)', input('weight', d.weight, 'inputmode="decimal" maxlength="5" placeholder="kg" aria-label="Gewicht in Kilogramm"'))}</div>
    ${field('Geschlecht (freiwillig)', chips('sex', [['m', 'Männlich'], ['w', 'Weiblich'], ['d', 'Divers']], v => d.p.sex === v), 'Wird nur für vorsichtige Startgewichte benutzt.')}`;
  const goal = () => `${field('Was willst du erreichen? (mehrere möglich)', chips('goal', Object.entries(GOALS), v => d.p.goals.includes(v)))}
    ${field('Was schaffst du gerade?', bestFields(d.push, d.pull))}
    <p class="small">Dein Plan ist immer Ganzkörper: Oberkörper, Beine und Bauch, dazu Calisthenics und Handstand. Schwerer wird es nur, wenn du die Krafttrainings wirklich machst.</p>`;
  /** Regler und Übungen speichern sich gleich, ohne die übrigen Änderungen auf der Seite */
  const saveOwn = () => { const v = currentVersion(), { focus = {}, fav = [], no = [] } = d.p; saveVersion({ ...v.profile, focus, fav, no }, v.sports); };
  const focus = () => `<p class="small">Normal heißt: so wie bisher. Dein Training dauert gleich lang. Mehr für einen Bereich heißt also etwas weniger für die anderen.</p>
    <div class="ft-focus">${Object.entries(MUSCLES).map(([k, l]) => { const v = d.p.focus?.[k] ?? 2; return `<label class="${v === 2 ? '' : 'set'}"><span>${l}</span><input type="range" min="0" max="4" step="1" value="${v}" data-focus="${k}" aria-valuetext="${FOCUS[v]}"><output>${FOCUS[v]}</output></label>`; }).join('')}</div>
    ${Object.keys(d.p.focus || {}).length ? '<button type="button" class="link" data-act="focus0" data-v="">Alle auf Normal</button>' : ''}`;
  const library = () => `<p>${(d.p.fav || []).length ? `Du hast ${d.p.fav.length} ${d.p.fav.length === 1 ? 'Übung' : 'Übungen'} ausgewählt. Sie kommen bevorzugt dran.` : 'Der Plan sucht gerade alle Übungen selbst aus.'}</p>
    <button type="button" class="btn block" data-act="lib" data-v="">Übungen auswählen</button>
    ${(d.p.no || []).length ? field('Nie vorschlagen', chips('no', d.p.no.map(id => [id, exerciseName(id) + ' ✕']), () => false), 'Antippen, damit die Übung wieder vorkommen darf.') : ''}`;
  const when = () => `${field('Wie oft pro Woche willst du dich insgesamt bewegen?', chips('per', [[2, '2-mal'], [3, '3-mal'], [4, '4-mal'], [5, '5-mal'], [6, '6-mal']], v => d.p.perWeek === v), 'Sporttermine wie Volleyball zählen dabei mit. Fällt einer aus, bekommst du dafür ein Training.')}
    ${field('An welchen Tagen kannst du trainieren?', chips('day', WD.map((w, i) => [i, w]), v => d.p.days.includes(v)))}
    <div class="ft-3">${field('Uhrzeit', input('time', d.p.time, 'type="time" aria-label="Uhrzeit"'))}</div>
    ${field('Wie lange pro Training?', chips('dur', [20, 30, 45, 60].map(n => [n, n + ' Min.']), v => d.p.dur === v))}`;
  const weightPick = (k, label) => { const all = [...new Set([...WEIGHTS[k], ...d.p.eqd[k]])].sort((a, b) => a - b);
    return field(label, `<div class="ft-chips">${all.map(w => chip('w-' + k, w, num(w) + ' kg', d.p.eqd[k].includes(w))).join('')}</div>
      <div class="row ft-add"><input data-other="${k}" inputmode="decimal" maxlength="6" placeholder="Anderes Gewicht in kg" aria-label="Anderes Gewicht in Kilogramm"><button type="button" class="btn ghost" data-act="other" data-v="${k}" style="flex:none">Hinzufügen</button></div>`); };
  const equip = () => { const has = k => d.p.eq.includes(k), e = d.p.eqd, box = (k, html) => has(k) ? `<div class="ft-sub"><b>${EQUIP[k]}</b>${html}</div>` : '';
    return `${field('Was hast du zu Hause? (alles anklicken)', chips('eq', Object.entries(EQUIP), has), 'Nichts davon? Dann bekommst du Übungen nur mit dem eigenen Körpergewicht.')}
      ${box('kh', weightPick('kh', 'Welche Gewichte kannst du pro Hantel einstellen?') + field('Wie viele Hanteln?', chips('khPair', [[0, 'Eine'], [1, 'Zwei gleiche']], v => !!v === (e.khPair !== false))))}
      ${box('kb', weightPick('kb', 'Wie schwer sind deine Kettlebells?') + field('Wie viele?', chips('kbPair', [[0, 'Eine'], [1, 'Zwei gleiche']], v => !!v === !!e.kbPair)))}
      ${box('lh', `<div class="ft-3">${field('Stange allein (kg)', input('lhBar', num(e.lhBar), 'inputmode="decimal" maxlength="5" aria-label="Gewicht der Stange"'))}</div>${field('Hast du eine sichere Ablage (Rack)?', chips('rack', [[0, 'Nein'], [1, 'Ja']], v => !!v === !!e.rack), 'Bankdrücken und Kniebeugen mit der Stange gibt es nur mit Ablage.')}`)}
      ${box('sch', field('Wie viele Scheiben hast du?', `<div class="ft-plates">${PLATES.map(w => `<div><span>${num(w)} kg</span><button type="button" class="icon-btn" data-act="plate" data-v="${w}" data-n="-1" aria-label="Eine ${num(w)}-kg-Scheibe weniger">−</button><b class="num">${e.plates[w] || 0}</b><button type="button" class="icon-btn" data-act="plate" data-v="${w}" data-n="1" aria-label="Eine ${num(w)}-kg-Scheibe mehr">+</button></div>`).join('')}</div>`))}
      ${box('band', field('Welche Stärken?', chips('band', Object.entries(BANDS).map(([k, l]) => [+k, l]), v => e.band.includes(v))))}
      ${box('kabel', `<div class="ft-3">${field('Kleinstes (kg)', input('kabel.min', num(e.kabel.min), 'inputmode="decimal" maxlength="5"'))}${field('Größtes (kg)', input('kabel.max', num(e.kabel.max), 'inputmode="decimal" maxlength="5"'))}${field('Schritte (kg)', input('kabel.step', num(e.kabel.step), 'inputmode="decimal" maxlength="5"'))}</div>`)}
      ${field('Sonst noch etwas?', input('own', e.own, 'maxlength="200" placeholder="z. B. Gymnastikball"'), 'Wird gespeichert. Der Plan kann eigene Geräte aber nicht automatisch einbauen.')}`; };
  const sport = () => field('Feste Sporttermine', `<div class="list">${d.sports.map(s => `<button type="button" class="item" data-act="sport" data-v="${esc(s.id)}"><span class="main"><span class="t">${esc(s.name)}</span><span class="s">${esc(sportLine(s))}</span></span><span>›</span></button>`).join('')}</div>
      <button type="button" class="btn ghost" data-act="sport" data-v="">+ Sporttermin</button>`, 'Zum Beispiel jeden Samstag Volleyball. An diesen Tagen gibt es kein zusätzliches Training.');
  const unknownHint = () => { const u = injuriesOf(d.p).unknown; return u.length ? `„${esc(u.join(', '))}“ kann der Plan keiner Stelle zuordnen. Klick zusätzlich die Stelle an, wenn es passt, und frag im Zweifel vorher einen Arzt.` : 'Übungen, die diese Stellen belasten, werden weggelassen.'; };
  const health = () => `${field('Verletzungen oder Beschwerden?', chips('inj', Object.entries(INJURIES), v => d.p.inj.includes(v)))}
    ${field('Etwas anderes?', input('injText', d.p.injText, 'maxlength="200" placeholder="freiwillig"'), `<span data-unknown>${unknownHint()}</span>`)}`;
  const STEPS = [['Über dich', you], ['Ziel und Können', goal], ['Zeit', when], ['Equipment', equip], ['Sport und Gesundheit', () => sport() + health()]];

  function paint() {
    if (first) root.innerHTML = `<div class="card ft-setup"><div class="card-h"><h2>${STEPS[d.step][0]}</h2><span class="small">Schritt ${d.step + 1} von ${STEPS.length}</span></div>
      <div class="zk-bar"><i style="width:${(d.step + 1) / STEPS.length * 100}%"></i></div>${STEPS[d.step][1]()}<p class="err hidden" data-err role="alert"></p>
      <div class="btn-row">${d.step ? '<button type="button" class="btn ghost" data-act="back">Zurück</button>' : ''}<button type="button" class="btn" data-act="next">${d.step < STEPS.length - 1 ? 'Weiter' : 'Plan erstellen'}</button></div></div>`;
    else root.innerHTML = `<div class="ft-setup">${[...STEPS.slice(0, 2), ...(currentVersion().profile.gk ? [['Muskelgruppen', focus], ['Übungen', library]] : []), ...STEPS.slice(2)].map(([t, f]) => `<div class="card"><div class="card-h"><h2>${t}</h2></div>${f()}</div>`).join('')}
      <div class="ft-save"><p class="err hidden" data-err role="alert"></p><button type="button" class="btn block" data-act="save">Speichern</button><p class="small">Gilt ab heute. Vergangene Trainings bleiben, wie sie waren.</p></div></div>`;
  }
  /** Prüft einen Schritt; Text = Fehler */
  const between = (v, a, b) => v != null && v >= a && v <= b;
  function check(i) {
    if (i === 0) {
      if (!between(toNum(d.age), 10, 99)) return 'Bitte gib dein Alter ein (10 bis 99).';
      if (!between(toNum(d.height), 120, 230)) return 'Bitte gib deine Größe in cm ein.';
      if (first && !between(toNum(d.weight), 25, 300)) return 'Bitte gib dein Gewicht in kg ein.';
    }
    if (i === 1 && !d.p.goals.length) return 'Bitte wähle mindestens ein Ziel.';
    if (i === 1) { const r = readBest(d.push ?? '', d.pull ?? ''); if (r.error) return r.error; }
    if (i === 2) { if (!d.p.days.length) return 'Bitte wähle mindestens einen Tag.'; if (!d.p.time) return 'Bitte gib eine Uhrzeit ein.'; }
    if (i === 3) {
      const e = d.p.eqd, has = k => d.p.eq.includes(k);
      for (const k of ['kh', 'kb']) if (has(k) && !e[k].length) return `Bitte wähle aus, wie schwer deine ${k === 'kh' ? 'Kurzhanteln' : 'Kettlebells'} sind.`;
      if (has('sch') && !Object.values(e.plates).some(n => n > 0)) return 'Bitte gib an, wie viele Scheiben du hast.';
      if (has('lh') && !between(toNum(e.lhBar), 1, 30)) return 'Bitte gib das Gewicht der Stange ein.';
      if (has('kabel') && !(toNum(e.kabel.min) > 0 && toNum(e.kabel.max) >= toNum(e.kabel.min) && toNum(e.kabel.step) > 0)) return 'Bitte prüfe die Gewichte am Kabelzug.';
    }
    return '';
  }
  const fail = msg => { const e = root.querySelector('[data-err]'); e.textContent = msg; e.classList.remove('hidden'); toast(msg); };
  function save() {
    for (let i = 0; i < STEPS.length; i++) { const m = check(i); if (m) { if (first && d.step !== i) { d.step = i; paint(); } fail(m); return; } }
    const v = currentVersion(), old = v && v.profile, age = Math.round(toNum(d.age)), e = d.p.eqd, k = e.kabel;
    const same = old && ageOn(old, today()) === age;
    const p = { ...d.p, gk: true, age: same ? old.age : age, ageAt: same ? old.ageAt : today(), height: Math.round(toNum(d.height)), injText: d.p.injText.trim(),
      eqd: { ...e, lhBar: toNum(e.lhBar) || 20, own: e.own.trim(), kabel: { min: toNum(k.min) || 5, max: toNum(k.max) || 50, step: toNum(k.step) || 5 } } };
    const kg = Math.round(toNum(d.weight) * 10) / 10, best = readBest(d.push, d.pull);
    ls.del(DRAFT);
    if (first && kg !== weightOn(fitState().weights, today())) saveWeight(kg);
    if (String(best.push) !== lastBest('push') || String(best.pull) !== lastBest('pull')) saveBest(best);
    saveVersion(p, d.sports);
    toast(first ? 'Dein Plan ist fertig' : 'Gespeichert, der Plan ist angepasst');
    done();
  }

  const onClick = e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const { act, v } = b.dataset, n = Number(v), p = d.p, q = p.eqd;
    if (act === 'next') { const m = check(d.step); if (m) return fail(m); if (d.step === STEPS.length - 1) return save(); d.step++; keep(); paint(); window.scrollTo(0, 0); return; }
    if (act === 'back') { d.step--; keep(); paint(); window.scrollTo(0, 0); return; }
    if (act === 'save') return save();
    if (act === 'lib') return librarySheet(p, saveOwn, paint);
    if (act === 'focus0') { p.focus = {}; saveOwn(); paint(); return toast('Alle Muskelgruppen sind wieder normal'); }
    if (act === 'sport') {
      const cur = d.sports.find(s => s.id === v);
      const store = list => { d.sports = list; keep(); if (!first) { const ver = currentVersion(); saveVersion(ver.profile, list); toast('Gespeichert, der Plan ist angepasst'); } paint(); };
      return fixedSheet(cur, s => store(cur ? d.sports.map(x => x.id === s.id ? s : x) : [...d.sports, s]), () => store(d.sports.filter(x => x.id !== v)));
    }
    if (act === 'sex') p.sex = p.sex === v ? '' : v;
    else if (act === 'goal') { p.goals = toggleIn(p.goals, v); if (p.goals.includes(v)) { const other = { abnehmen: 'zunehmen', zunehmen: 'abnehmen' }[v]; p.goals = p.goals.filter(g => g !== other); } }
    else if (act === 'per') p.perWeek = n;
    else if (act === 'day') p.days = toggleIn(p.days, n).sort((a, b) => a - b);
    else if (act === 'dur') p.dur = n;
    else if (act === 'eq') p.eq = toggleIn(p.eq, v);
    else if (act === 'no') { p.no = (p.no || []).filter(x => x !== v); if (!first) { saveOwn(); return paint(); } }
    else if (act === 'inj') p.inj = toggleIn(p.inj, v);
    else if (act === 'w-kh' || act === 'w-kb') q[act.slice(2)] = toggleIn(q[act.slice(2)], n).sort((a, b) => a - b);
    else if (act === 'other') { const w = toNum(root.querySelector(`[data-other="${v}"]`).value); if (!between(w, 0.5, 200)) return toast('Bitte ein Gewicht in kg eingeben'); q[v] = [...new Set([...q[v], w])].sort((a, b) => a - b); }
    else if (act === 'khPair' || act === 'kbPair' || act === 'rack') q[act] = !!n;
    else if (act === 'plate') q.plates = { ...q.plates, [v]: Math.min(12, Math.max(0, (q.plates[v] || 0) + Number(b.dataset.n))) };
    else if (act === 'band') { const x = toggleIn(q.band, n).sort(); q.band = x.length ? x : q.band; }
    else return;
    const sel = `[data-act="${act}"][data-v="${CSS.escape(v)}"]${b.dataset.n ? `[data-n="${b.dataset.n}"]` : ''}`;
    keep(); paint(); root.querySelector(sel)?.focus({ preventScroll: true });
  };
  const onInput = e => {
    const r = e.target.dataset.focus; if (r) { const n = +e.target.value, l = e.target.closest('label'); l.querySelector('output').textContent = FOCUS[n]; e.target.setAttribute('aria-valuetext', FOCUS[n]); l.classList.toggle('set', n !== 2); return; }
    const k = e.target.dataset.in; if (!k) return;
    const v = e.target.value;
    if (['age', 'height', 'weight', 'push', 'pull'].includes(k)) d[k] = v;
    else if (k === 'time' || k === 'injText') d.p[k] = v;
    else if (k.startsWith('kabel.')) d.p.eqd.kabel[k.slice(6)] = v;
    else d.p.eqd[k] = v;
    if (k === 'injText') root.querySelector('[data-unknown]').innerHTML = unknownHint();
    keep();
  };
  const onChangeFocus = e => {
    const k = e.target.dataset.focus; if (!k) return;
    const next = { ...d.p.focus, [k]: +e.target.value }; if (next[k] === 2) delete next[k];
    if (Object.keys(MUSCLES).filter(m => (next[m] ?? 2) > 0).length < 3) { paint(); return toast('Mindestens drei Bereiche müssen an bleiben'); }
    d.p.focus = next; saveOwn(); paint(); root.querySelector(`[data-focus="${k}"]`)?.focus({ preventScroll: true });
  };
  root.addEventListener('change', onChangeFocus); root.addEventListener('click', onClick); root.addEventListener('input', onInput);
  paint();
  return { touched: () => touched };
}

/* ---------- Blätter: Sport eintragen ---------- */
/** Gemeinsames Formular. mode: fix (jede Woche) | done (schon gemacht) | plan (geplant, einmalig) */
function sportForm(title, x, mode, { onSave, onDel }) {
  const s = sheet(title, ''), t = today(), box = s.el; let instead = true;
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(mondayOf(t), i)), dayName = day => day === t ? 'Heute' : day === shiftDay(t, 1) ? 'Morgen' : fmtDate(day, { weekday: 'long' });
  const dates = mode === 'done' ? week.filter(day => day <= t).reverse() : Array.from({ length: 7 }, (_, i) => shiftDay(t, i));
  const regular = () => mode === 'fix' || !x.date ? [] : sportsOn(fitState(), x.date).filter(r => !r.once && !r.off);
  function paint() {
    const reg = regular();
    box.innerHTML = `${field('Welcher Sport?', `${chips('name', SPORTS.map(n => [n, n]), v => x.name === v)}<input data-in="name" maxlength="60" placeholder="Anderer Sport" aria-label="Anderer Sport" value="${esc(SPORTS.includes(x.name) ? '' : x.name)}">`)}
      ${mode === 'fix' ? field('An welchen Tagen? (jede Woche)', chips('day', WD.map((w, i) => [i, w]), v => x.days.includes(v)))
        : field('Wann?', chips('date', dates.map(day => [day, dayName(day)]), v => x.date === v) + (mode === 'plan' ? `<input type="date" data-in="date" min="${t}" value="${esc(x.date)}" aria-label="Datum">` : ''))}
      <div class="ft-3">${field('Uhrzeit', `<input type="time" data-in="time" value="${esc(x.time)}" aria-label="Uhrzeit">`)}</div>
      ${field('Wie lange?', chips('dur', [30, 60, 90, 120, 180].map(n => [n, n < 60 ? n + ' Min.' : num(n / 60) + ' Std.']), v => x.dur === v))}
      ${field('Wie anstrengend?', chips('load', Object.entries(INTENSITY).map(([k, l]) => [+k, l]), v => x.load === v))}
      ${reg.length ? `<label class="check ft-check"><input type="checkbox" data-instead ${instead ? 'checked' : ''}> Statt ${esc(reg.map(r => r.name).join(' und '))}</label>` : ''}
      <label class="check ft-check"><input type="checkbox" data-counts ${x.counts !== false ? 'checked' : ''}> Zählt als Training für die Woche</label>
      <div class="btn-row">${onDel ? '<button type="button" class="btn ghost" data-act="del">Löschen</button>' : ''}<button type="button" class="btn" data-act="ok">Speichern</button></div>`;
  }
  box.onclick = e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const { act, v } = b.dataset;
    if (act === 'ok') {
      x.name = x.name.trim();
      if (!x.name) return toast('Bitte wähle eine Sportart');
      if (mode === 'fix' && !x.days.length) return toast('Bitte wähle einen Tag');
      if (mode !== 'fix' && !/^\d{4}-\d\d-\d\d$/.test(x.date)) return toast('Bitte wähle ein Datum');
      if (mode === 'plan' && x.date < t) return toast('Das Datum liegt in der Vergangenheit');
      if (!x.time) return toast('Bitte gib eine Uhrzeit ein');
      const reg = instead ? regular() : []; s.close(); reg.forEach(r => setSportOff(r.id, x.date, true)); return onSave(x);
    }
    if (act === 'del') { s.close(); return onDel(); }
    if (act === 'name' || act === 'date') x[act] = v; else if (act === 'day') x.days = toggleIn(x.days, +v).sort((a, b) => a - b); else x[act] = +v;
    paint();
  };
  box.oninput = e => { const k = e.target.dataset.in; if (k) x[k] = e.target.value; };
  box.onchange = e => {
    if (e.target.matches('[data-counts]')) x.counts = e.target.checked;
    else if (e.target.matches('[data-instead]')) instead = e.target.checked;
    else if (e.target.dataset.in === 'date') paint();
  };
  paint();
}
const blank = () => ({ name: '', time: '17:00', dur: 60, load: 2, counts: true });
function fixedSheet(cur, onSave, onDel) {
  sportForm(cur ? 'Sporttermin' : 'Neuer Sporttermin', cur ? structuredClone(cur) : { id: uid(), days: [], ...blank() }, 'fix', { onSave, onDel: cur ? onDel : null });
}
/** (a) „Was anderes gemacht“ und (b) „anderer Sport geplant“, auch zum Bearbeiten eines einmaligen Eintrags */
export function onceSheet(done, cur, day) {
  const now = new Date(), h = String(Math.max(6, now.getHours() - 1)).padStart(2, '0');
  const { id, once, off, sick, ...data } = cur || { ...blank(), ...(done ? { time: h + ':00' } : {}), date: day || today() };
  sportForm(cur ? 'Sport bearbeiten' : done ? 'Ich habe was anderes gemacht' : 'Ich mache einen anderen Sport', { ...data }, done ? 'done' : 'plan', {
    onSave: x => { saveOnce(id, { ...x, done }); toast(done ? 'Super, eingetragen' : 'Eingetragen, der Plan ist angepasst'); },
    onDel: cur ? () => { removeOnce(id); toast('Gelöscht, der Plan ist angepasst'); } : null
  });
}
/** Fester Termin an einem bestimmten Tag: ausfallen lassen oder zurückholen */
export function occurrenceSheet(sp, day) {
  const s = sheet(sp.name, `<p>${esc(WD_LONG[(new Date(day + 'T12:00').getDay() + 6) % 7])}, ${esc(fmtDate(day, { day: 'numeric', month: 'long' }))} um ${esc(sp.time)}</p>
    <p class="muted">${sp.off ? 'Dieser Termin fällt aus.' : 'Fällt er aus, plant die App dafür ein Training ein, wenn es noch passt.'}</p>
    <div class="btn-row"><button class="btn" data-go>${sp.off ? 'Findet doch statt' : 'Findet nicht statt'}</button></div>`);
  s.el.querySelector('[data-go]').onclick = () => { s.close(); setSportOff(sp.id, day, !sp.off); toast('Der Plan ist angepasst'); };
}
/** (c) „Ich war heute krank“ */
export function sickSheet() {
  const s = sheet('Ich war heute krank', `<p class="muted">Dann mach Pause. In dieser Zeit gibt es kein Training, und du musst nichts nachholen. Wie lange?</p>
    <div class="ft-stack">${[[1, 'Nur heute'], [3, '3 Tage'], [7, 'Eine Woche'], [0, 'Bis ich wieder fit bin']].map(([n, l]) => `<button class="btn ghost block" data-n="${n}">${l}</button>`).join('')}</div>
    <p class="small">Bei Fieber oder starken Beschwerden: kein Sport. Wird es nicht besser, geh zum Arzt.</p>`);
  s.el.onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; s.close(); startSick(+b.dataset.n || null); toast('Gute Besserung! Der Plan macht Pause'); };
}

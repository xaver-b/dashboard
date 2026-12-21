// Kleiderschrank: Outfit für heute, alle Teile, Wochenplan mit Wäsche und Hinzufügen per Foto.
// Daten in "docs": kl_i_<id> (Teil), kl_plan (Outfit je Tag), kl_likes (gemochte Paare), kl_rules (verbotene Farbpaare).
import { esc, uid, ls, today, isoDate, addDays, parseDate, fmtDate } from '../lib/util.js';
import { sheet, toast, confirmBox, empty } from '../lib/ui.js';
import { list, get, put, remove, getDoc, putDoc, onChange } from '../lib/store.js';
import { getPlace, loadWeather } from '../lib/weather.js';
import { TYPES, COLORS, OCCASIONS, WARMTH, SLOTS, buildOutfit, comboKey, pairKey, defaultOccasion } from '../lib/wardrobe.js';
import { saveImage, imageUrl, removeImage, flushImages } from '../lib/wardrobe-img.js';
import './schrank.css';

const TABS = [['heute', 'Outfit'], ['schrank', 'Schrank'], ['woche', 'Woche']];
const items = () => list('docs').filter(d => d.id.startsWith('kl_i_') && TYPES[d.type]);
const title = it => it.name || [TYPES[it.type].name, COLORS[it.color]?.[0].toLowerCase()].filter(Boolean).join(', ');

const chips = (name, options, selected) => `<div class="kl-chips" data-group="${name}">${Object.entries(options).map(([k, label]) =>
  `<button type="button" data-v="${k}" class="${selected.includes(k) ? 'on' : ''}">${label}</button>`).join('')}</div>`;
const tile = (it, attr = 'data-item') => `<button class="kl-tile" ${attr}="${esc(it.id)}"><span class="kl-pic" style="--c:${COLORS[it.color]?.[1] || '#888'}"><img data-img="${esc(it.id)}" alt="" hidden></span><span class="kl-name">${esc(title(it))}</span></button>`;
function loadPictures(el) {
  el.querySelectorAll('img[data-img]').forEach(async img => {
    const u = await imageUrl(img.dataset.img).catch(() => null);
    if (u) { img.src = u; img.hidden = false; }
  });
}

/* ---------- Foto lesen, verkleinern, Farbe schätzen ---------- */
async function readPhoto(src) {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Ein Foto konnte nicht gelesen werden.')); i.src = url; });
    const sc = Math.min(1, 800 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * sc)); c.height = Math.max(1, Math.round(im.naturalHeight * sc));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', .8));
    return { blob, color: guessColor(c), preview: c.toDataURL('image/jpeg', .7) };
  } finally { if (typeof src !== 'string') URL.revokeObjectURL(url); }
}
/** Farbe in der Bildmitte; Pixel, die wie die Ecken (Hintergrund) aussehen, zählen nicht. */
function guessColor(canvas) {
  const n = 40, s = document.createElement('canvas'); s.width = s.height = n;
  const g = s.getContext('2d'); g.drawImage(canvas, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data;
  const px = (x, y) => { const i = (y * n + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const corners = [px(1, 1), px(n - 2, 1), px(1, n - 2), px(n - 2, n - 2)];
  const bg = [0, 1, 2].map(k => corners.reduce((a, p) => a + p[k], 0) / 4);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const rgb = Object.entries(COLORS).map(([k, [, hex]]) => [k, [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))]);
  const count = {}, anyCount = {};
  for (let y = 8; y < n - 8; y++) for (let x = 8; x < n - 8; x++) {
    const p = px(x, y);
    const near = rgb.reduce((a, b) => dist(p, b[1]) < dist(p, a[1]) ? b : a)[0];
    anyCount[near] = (anyCount[near] || 0) + 1;
    if (dist(p, bg) > 40) count[near] = (count[near] || 0) + 1;
  }
  const total = Object.values(count).reduce((a, b) => a + b, 0);
  return Object.entries(total > 40 ? count : anyCount).sort((a, b) => b[1] - a[1])[0][0];
}

/* ---------- Formular für ein Teil (neu oder bearbeiten) ---------- */
function itemForm(t, preview, buttons) {
  return `${preview ? `<img class="kl-preview" src="${preview}" alt="">` : ''}
    <div class="kl-label">Art</div>${chips('type', Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, v.name])), [t.type])}
    <div class="kl-label">Farbe</div>${chips('color', Object.fromEntries(Object.entries(COLORS).map(([k, [n, hex]]) => [k, `<i class="kl-dot" style="background:${hex}"></i>${n}`])), [t.color])}
    <div class="kl-label">Wärme</div>${chips('warmth', WARMTH, [String(t.warmth || '')])}
    <div class="kl-label">Anlass (mehrere möglich)</div>${chips('occasions', OCCASIONS, t.occasions || [])}
    <label class="f"><span>Name (freiwillig)</span><input data-name maxlength="60" value="${esc(t.name || '')}"></label>${buttons}`;
}
function wireForm(el, t) {
  el.querySelectorAll('.kl-chips button').forEach(b => b.onclick = () => {
    const key = b.parentElement.dataset.group, v = b.dataset.v;
    if (key === 'occasions') {
      t.occasions = (t.occasions || []).includes(v) ? t.occasions.filter(x => x !== v) : [...(t.occasions || []), v];
      b.classList.toggle('on');
    } else {
      t[key] = key === 'warmth' ? +v : v;
      b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      // Bei neuer Art Wärme und Anlass passend vorfüllen
      if (key === 'type') {
        t.warmth = TYPES[v].warm; t.occasions = [...TYPES[v].occ];
        el.querySelectorAll('[data-group="warmth"] button').forEach(x => x.classList.toggle('on', +x.dataset.v === t.warmth));
        el.querySelectorAll('[data-group="occasions"] button').forEach(x => x.classList.toggle('on', t.occasions.includes(x.dataset.v)));
      }
    }
  });
  const n = el.querySelector('[data-name]'); n.oninput = () => { t.name = n.value.trim(); };
}
const clean = t => ({ type: t.type, color: t.color, warmth: t.warmth || TYPES[t.type].warm, occasions: t.occasions?.length ? t.occasions : [...TYPES[t.type].occ], name: t.name || '', wash: !!t.wash, worn: t.worn || [], likes: t.likes || 0, created: t.created || new Date().toISOString() });

async function store(draft, blob) {
  const id = 'kl_i_' + uid();
  await saveImage(id, blob);
  put('docs', id, clean(draft));
}

/** Mehrere Fotos nacheinander beschriften. */
function addQueue(files) {
  let k = 0, last = null;
  const next = async () => {
    if (k >= files.length) { toast(files.length === 1 ? 'Gespeichert' : `${files.length} Fotos fertig`); return; }
    let photo;
    try { photo = await readPhoto(files[k]); } catch (e) { toast(e.message); k++; return next(); }
    const t = { type: last || '', color: photo.color, occasions: [], name: '' };
    if (last) { t.warmth = TYPES[last].warm; t.occasions = [...TYPES[last].occ]; }
    const s = sheet(`Teil ${k + 1} von ${files.length}`, itemForm(t, photo.preview,
      `<div class="btn-row">${files.length > 1 ? '<button type="button" class="btn ghost" data-skip>Überspringen</button>' : ''}<button type="button" class="btn" data-save>Speichern</button></div>`));
    wireForm(s.el, t);
    s.el.querySelector('[data-save]').onclick = async e => {
      if (!t.type) { toast('Bitte zuerst die Art antippen'); return; }
      e.target.disabled = true;
      try { await store(t, photo.blob); } catch { e.target.disabled = false; toast('Speichern hat nicht geklappt'); return; }
      last = t.type; k++; s.close(); next();
    };
    const skip = s.el.querySelector('[data-skip]');
    if (skip) skip.onclick = () => { k++; s.close(); next(); };
  };
  next();
}

/** Importdatei: { items: [{ image (Data-URL) oder file (Fotoname), type, color, warmth, occasions, name }] } */
async function importFile(json, photos) {
  let data;
  try { data = JSON.parse(await json.text()); } catch { toast('Die Importdatei ist nicht lesbar'); return; }
  const byName = new Map(photos.map(f => [f.name.toLowerCase(), f]));
  let ok = 0, bad = 0;
  toast('Import läuft…');
  for (const e of Array.isArray(data.items) ? data.items : []) {
    const src = typeof e.image === 'string' && e.image.startsWith('data:image/') ? e.image : byName.get(String(e.file || '').toLowerCase());
    if (!src || !TYPES[e.type]) { bad++; continue; }
    try {
      const photo = await readPhoto(src);
      await store({ ...e, color: COLORS[e.color] ? e.color : photo.color, occasions: (e.occasions || []).filter(o => OCCASIONS[o]), wash: false, worn: [], likes: 0 }, photo.blob);
      ok++;
    } catch { bad++; }
  }
  toast(`${ok} Teile importiert${bad ? `, ${bad} ohne passendes Foto oder Art` : ''}`);
}

function pickFiles(fileList) {
  const files = [...fileList];
  const json = files.find(f => /\.json$/i.test(f.name));
  const photos = files.filter(f => f.type.startsWith('image/'));
  if (json) importFile(json, photos); else if (photos.length) addQueue(photos);
}

function editItem(id) {
  const t = get('docs', id); if (!t) return;
  const draft = { ...t, occasions: [...(t.occasions || [])] };
  const s = sheet(title(t), itemForm(draft, null, `<div class="btn-row"><button type="button" class="btn ghost" data-del>Löschen</button><button type="button" class="btn ghost" data-wash>${t.wash ? 'Wieder da' : 'In die Wäsche'}</button><button type="button" class="btn" data-save>Speichern</button></div>`));
  wireForm(s.el, draft);
  s.el.querySelector('[data-save]').onclick = () => { put('docs', id, clean(draft)); s.close(); };
  s.el.querySelector('[data-wash]').onclick = () => { put('docs', id, clean({ ...draft, wash: !t.wash })); s.close(); };
  s.el.querySelector('[data-del]').onclick = async () => {
    if (await confirmBox('Teil löschen?', `„${title(t)}“ wird mit Foto gelöscht.`)) { remove('docs', id); removeImage(id); s.close(); toast('Gelöscht'); }
  };
}

function editRules() {
  const names = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, v[0]]));
  const s = sheet('Farbregeln', '<div data-body></div>');
  let pick = [];
  const draw = () => {
    const rules = getDoc('kl_rules', []);
    s.el.querySelector('[data-body]').innerHTML = `<p class="small muted">Tippe zwei Farben an, die du nie zusammen tragen willst.</p>${chips('c', names, pick)}
      <div class="list">${rules.map((r, i) => `<div class="item"><span class="main"><span class="t">${names[r[0]]} + ${names[r[1]]}</span></span><button class="btn ghost small" data-rm="${i}">Entfernen</button></div>`).join('') || empty('Keine Regeln')}</div>`;
    s.el.querySelectorAll('[data-group="c"] button').forEach(b => b.onclick = () => {
      pick = pick.includes(b.dataset.v) ? pick.filter(x => x !== b.dataset.v) : [...pick, b.dataset.v];
      if (pick.length === 2) { putDoc('kl_rules', [...rules, pick]); pick = []; }
      draw();
    });
    s.el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { putDoc('kl_rules', rules.filter((_, i) => i !== +b.dataset.rm)); draw(); });
  };
  draw();
}

export default {
  id: 'schrank', title: 'Kleiderschrank', short: 'Schrank', icon: '👕',
  mount(root) {
    let tab = ls.get('kl:tab', 'heute'); if (!TABS.some(([k]) => k === tab)) tab = 'heute';
    let filter = 'alle', weather = null, alive = true;
    const seen = {}; // schon gezeigte Kombinationen je Tag, damit „Neues Outfit“ wirklich neu ist

    const dayWeather = date => {
      const i = weather?.daily?.time?.indexOf(date) ?? -1;
      if (i < 0) return { temp: 15, rain: false, known: false };
      return { temp: Math.round(weather.daily.temperature_2m_max[i]), rain: (weather.daily.precipitation_probability_max[i] || 0) >= 50, known: true };
    };
    const planned = date => {
      const p = (getDoc('kl_plan', {}) || {})[date];
      if (!p) return null;
      const parts = p.ids.map(id => get('docs', id) && { ...get('docs', id), id });
      return parts.every(x => x && !x.wash) ? { ...p, items: parts } : { occasion: p.occasion, items: null };
    };
    /** Outfit für einen Tag neu bestimmen und merken. virtualWorn: an früheren Plantagen eingeplante Teile. */
    function makeOutfit(date, occasion, virtualWorn = {}) {
      const all = items().map(it => ({ ...it, worn: [...(it.worn || []), ...(virtualWorn[it.id] || [])] }));
      const r = buildOutfit(all, { date, occasion, ...dayWeather(date), likes: getDoc('kl_likes', {}), banned: getDoc('kl_rules', []), exclude: seen[date] });
      if (r.items.length) {
        const ids = r.items.map(i => i.id);
        (seen[date] ||= new Set()).add(comboKey(ids));
        const plan = Object.fromEntries(Object.entries(getDoc('kl_plan', {}) || {}).filter(([d]) => d >= today()));
        putDoc('kl_plan', { ...plan, [date]: { ids, occasion } });
      }
      return r;
    }

    function outfitHTML() {
      const date = today(), w = dayWeather(date);
      let p = planned(date);
      const occasion = p?.occasion || defaultOccasion(date);
      let r = p?.items ? { items: p.items, notes: [] } : makeOutfit(date, occasion);
      const worn = r.items.length && r.items.every(i => (get('docs', i.id)?.worn || []).includes(date));
      return `<div class="kl-weather muted">${w.known ? `bis ${w.temp}°${w.rain ? ', Regen' : ''}` : 'Ohne Wetter gerechnet. Stell den Ort auf der Startseite ein.'}</div>
        ${chips('occ', OCCASIONS, [occasion])}
        ${r.items.length ? `<div class="kl-outfit">${r.items.map(i => tile(i)).join('')}</div>
          ${r.notes.map(n => `<p class="small muted">${esc(n)}</p>`).join('')}
          <div class="btn-row"><button class="btn ghost" data-like>♡ Gefällt mir</button><button class="btn ghost" data-new>↻ Neues Outfit</button></div>
          <button class="btn kl-wide" data-worn ${worn ? 'disabled' : ''}>${worn ? 'Heute angezogen ✓' : 'Heute angezogen'}</button>`
        : `<div class="card">${empty('Noch kein Outfit möglich', `Es fehlt: ${(r.missing || []).join(', ')}. Füg unten mit + Teile hinzu.`)}</div>`}`;
    }
    function closetHTML() {
      const all = items().sort((a, b) => (a.created < b.created ? 1 : -1));
      const shown = filter === 'alle' ? all : all.filter(i => TYPES[i.type].slot === filter);
      return `${chips('filter', { alle: 'Alle', ...SLOTS }, [filter])}
        <div class="small muted">${all.length} Teile</div>
        ${shown.length ? `<div class="kl-grid">${shown.map(i => tile(i)).join('')}</div>` : `<div class="card">${empty('Noch nichts hier', 'Tippe auf + und wähle ein oder mehrere Fotos.')}</div>`}
        <div class="btn-row"><button class="btn ghost" data-rules>Farbregeln</button></div>`;
    }
    function weekHTML() {
      const virtual = {}, rows = [];
      for (let k = 0; k < 7; k++) {
        const date = isoDate(addDays(parseDate(today()), k));
        let p = planned(date);
        const occasion = p?.occasion || defaultOccasion(date);
        const parts = p?.items || makeOutfit(date, occasion, virtual).items;
        parts.forEach(i => (virtual[i.id] ||= []).push(date));
        rows.push(`<div class="item"><span class="main"><span class="t">${k === 0 ? 'Heute' : esc(fmtDate(date))} · ${OCCASIONS[occasion]}</span><span class="s">${parts.length ? esc(parts.map(title).join(', ')) : 'Zu wenig Teile'}</span></span>
          <button class="icon-btn" data-redo="${date}" aria-label="Neues Outfit für diesen Tag">↻</button></div>`);
      }
      const washing = items().filter(i => i.wash);
      return `<div class="card"><div class="list">${rows.join('')}</div></div>
        <div class="section-title">In der Wäsche · ${washing.length}</div>
        <div class="card"><div class="list">${washing.map(i => `<div class="item"><span class="main"><span class="t">${esc(title(i))}</span></span><button class="btn ghost small" data-back="${esc(i.id)}">Wieder da</button></div>`).join('') || empty('Nichts in der Wäsche')}</div></div>
        ${washing.length > 1 ? '<div class="btn-row"><button class="btn ghost" data-backall>Alles wieder da</button></div>' : ''}`;
    }

    let painting = false;
    function paint() {
      if (!alive || painting) return;
      painting = true; // paint() kann selbst den Plan speichern
      const body = tab === 'heute' ? outfitHTML() : tab === 'schrank' ? closetHTML() : weekHTML();
      root.innerHTML = `<div class="kl"><div class="seg">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}</div>
        <label class="fab kl-fab" aria-label="Teile hinzufügen">+<input type="file" accept="image/*,.json,application/json" multiple hidden></label>`;
      painting = false;
      root.querySelector('.kl-fab input').onchange = e => { pickFiles(e.target.files); e.target.value = ''; };
      loadPictures(root);
    }
    const withCurrent = fn => { const p = planned(today()); if (p?.items) fn(p); };

    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      const d = b.dataset, group = b.parentElement.dataset.group;
      if (d.tab) { tab = d.tab; ls.set('kl:tab', tab); paint(); }
      else if (group === 'filter') { filter = d.v; paint(); }
      else if (group === 'occ') { makeOutfit(today(), d.v); paint(); }
      else if (d.item) editItem(d.item);
      else if (d.redo) { makeOutfit(d.redo, planned(d.redo)?.occasion || defaultOccasion(d.redo)); paint(); }
      else if (b.hasAttribute('data-new')) { makeOutfit(today(), planned(today())?.occasion || defaultOccasion(today())); paint(); }
      else if (b.hasAttribute('data-like')) withCurrent(p => {
        const likes = { ...getDoc('kl_likes', {}) };
        p.ids.forEach((a, i) => p.ids.slice(i + 1).forEach(c => { likes[pairKey(a, c)] = (likes[pairKey(a, c)] || 0) + 1; }));
        putDoc('kl_likes', likes); toast('Gemerkt, so etwas kommt öfter');
      });
      else if (b.hasAttribute('data-worn')) withCurrent(p => {
        p.ids.forEach(id => { const t = get('docs', id); if (t) put('docs', id, { ...t, worn: [...(t.worn || []).filter(x => x !== today()), today()].slice(-10) }); });
        toast('Eingetragen');
      });
      else if (d.back) { const t = get('docs', d.back); if (t) put('docs', d.back, { ...t, wash: false }); }
      else if (b.hasAttribute('data-backall')) items().filter(i => i.wash).forEach(i => put('docs', i.id, { ...get('docs', i.id), wash: false }));
      else if (b.hasAttribute('data-rules')) editRules();
    });

    const off = onChange((t, src) => { if (t === 'docs' && src !== 'status') paint(); });
    paint();
    const place = getPlace();
    if (place) loadWeather(place).then(w => { if (alive) { weather = w; paint(); } }).catch(() => {});
    flushImages().catch(() => {});
    return () => { alive = false; off(); };
  }
};

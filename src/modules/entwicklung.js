// Zukunft → Entwicklung: jeden Tag ein Foto vom Gesicht, Vergleich „früher und heute“ und alles als Film.
import { esc, today, fmtDate, daysBetween } from '../lib/util.js';
import { sheet, toast, confirmBox } from '../lib/ui.js';
import { onChange } from '../lib/store.js';
import { faceDays, canSave, saveFace, removeFace, loadFace, flushFaces, waiting } from '../lib/face.js';

const W = 900, H = 1200, STEP = 170; // Fotos im Format 3:4, Film mit etwa 6 Bildern pro Sekunde
const long = d => fmtDate(d, { day: 'numeric', month: 'long', year: 'numeric' });

/** Mittig auf 3:4 zuschneiden und verkleinern */
async function toJpeg(src, w, h) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const s = Math.max(W / w, H / h), dw = w * s, dh = h * s;
  c.getContext('2d').drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh);
  for (const q of [.86, .74, .6]) {
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (!b) break;
    if (b.size < 700e3) return new Uint8Array(await b.arrayBuffer());
  }
  throw new Error('Das Foto konnte nicht gespeichert werden.');
}
async function fromFile(file) {
  const u = URL.createObjectURL(file), i = new Image();
  try { i.src = u; await i.decode(); return await toJpeg(i, i.naturalWidth, i.naturalHeight); }
  catch { throw new Error('Das Foto konnte nicht gelesen werden.'); } finally { URL.revokeObjectURL(u); }
}

/** Kamera mit Umriss; das letzte Foto liegt durchsichtig darüber, damit das Gesicht immer gleich sitzt */
function camera(ghost, done) {
  let stream = null, open = true;
  const s = sheet('Foto von heute', `<div class="ew-cam"><video playsinline muted autoplay></video>${ghost ? `<img class="ew-ghost" src="${ghost}" alt="">` : ''}
      <svg viewBox="0 0 300 400" aria-hidden="true"><ellipse cx="150" cy="188" rx="88" ry="122"/><path d="M52 172h28M220 172h28"/></svg><img class="ew-shot hidden" alt="Dein Foto"><p class="ew-wait">Kamera startet…</p></div>
    <p class="small ew-tip">Gesicht in den Umriss, Augen auf Höhe der Striche.</p>
    ${ghost ? '<label class="check ew-gh"><input type="checkbox" data-gh checked> Letztes Foto durchscheinen lassen</label>' : ''}
    <div class="btn-row"><button class="btn" data-snap disabled>Foto machen</button></div>
    <div class="btn-row hidden" data-after><button class="btn ghost" data-again>Nochmal</button><button class="btn" data-ok>Behalten</button></div>
    <label class="btn ghost block zk-up hidden" data-alt>Mit der Kamera-App aufnehmen<input type="file" accept="image/*" capture="user" hidden></label>`,
  { onClose: () => { open = false; stream?.getTracks().forEach(t => t.stop()); if (shotUrl) URL.revokeObjectURL(shotUrl); } });
  const q = x => s.el.querySelector(x), v = q('video'), shot = q('.ew-shot');
  let bytes = null, shotUrl = '';
  const show = b => {
    bytes = b; if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = b ? URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })) : '';
    if (b) shot.src = shotUrl; shot.classList.toggle('hidden', !b); q('[data-after]').classList.toggle('hidden', !b); q('[data-snap]').parentElement.classList.toggle('hidden', !!b || !stream);
  };
  const noCam = why => { q('.ew-wait').textContent = why; q('[data-snap]').parentElement.classList.add('hidden'); q('[data-alt]').classList.remove('hidden'); };
  (async () => {
    if (!navigator.mediaDevices?.getUserMedia) return noCam('Dieser Browser lässt die App nicht an die Kamera.');
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1600 }, height: { ideal: 1200 } }, audio: false });
      if (!open) { st.getTracks().forEach(t => t.stop()); return; }
      stream = st; v.srcObject = st; await v.play().catch(() => {}); q('.ew-wait').classList.add('hidden'); q('[data-snap]').disabled = false;
    } catch (e) { if (open) noCam(e.name === 'NotAllowedError' ? 'Die Kamera ist nicht erlaubt. Erlaube sie in den Einstellungen oder nimm die Kamera-App.' : 'Es wurde keine Kamera gefunden.'); }
  })();
  q('[data-snap]').onclick = async () => { if (!v.videoWidth) return; try { show(await toJpeg(v, v.videoWidth, v.videoHeight)); } catch (e) { toast(e.message); } };
  q('[data-again]').onclick = () => show(null);
  q('[data-ok]').onclick = async e => { const b = e.currentTarget; if (!bytes) return; b.disabled = true; try { await done(bytes); s.close(); toast('Foto gespeichert'); } catch (err) { b.disabled = false; toast(err.message); } };
  q('[data-alt] input').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { show(await fromFile(f)); q('.ew-wait').classList.add('hidden'); } catch (err) { toast(err.message); } };
  const gh = q('[data-gh]'); if (gh) gh.onchange = () => q('.ew-ghost').classList.toggle('hidden', !gh.checked);
}

export function mountEntwicklung(root) {
  const urls = new Map(); // Datei -> Promise<Bild-Adresse>
  let alive = true, at = -1, playing = 0, sig = '';
  const url = p => { if (!urls.has(p)) urls.set(p, loadFace(p).then(b => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))).catch(e => { urls.delete(p); throw e; })); return urls.get(p); };
  async function fill(img, p) {
    if (!img) return; img.dataset.p = p; const err = img.parentElement.querySelector('.ew-err');
    try { const u = await url(p); if (img.dataset.p !== p) return; img.src = u; await img.decode().catch(() => {}); img.classList.add('on'); if (err) err.textContent = ''; }
    catch (e) { if (img.dataset.p === p) { img.classList.remove('on'); if (err) err.textContent = e.message; } }
  }
  const stop = () => { clearTimeout(playing); playing = 0; const b = root.querySelector('[data-play]'); if (b) b.textContent = 'Abspielen'; };
  function showAt(i, D = faceDays()) {
    at = i; const d = D[i]; if (!d) return;
    root.querySelector('#ew-r').value = i;
    root.querySelector('#ew-l').innerHTML = `<b>Tag ${daysBetween(D[0].day, d.day) + 1}</b><span>${esc(long(d.day))}</span>`;
    for (const n of D.slice(i + 1, i + 7)) url(n.p).catch(() => {}); // die nächsten schon holen
    return fill(root.querySelector('#ew-film'), d.p);
  }
  function play() {
    const D = faceDays(); let i = at >= D.length - 1 ? 0 : at + 1;
    root.querySelector('[data-play]').textContent = 'Anhalten';
    const next = async () => { const t0 = performance.now(); await showAt(i, D); if (!playing || !alive) return; if (++i >= D.length) return stop(); playing = setTimeout(next, Math.max(0, STEP - (performance.now() - t0))); };
    playing = -1; next();
  }
  function paint() {
    const D = faceDays(), t = today(), has = D.some(d => d.day === t); sig = JSON.stringify(D); stop();
    const first = D[0], last = D.at(-1), pic = (id, label) => `<figure class="ew-pic"><img id="${id}" alt="${esc(label)}"><span class="ew-err small"></span><figcaption>${esc(label)}</figcaption></figure>`;
    root.innerHTML = `<div class="card ew-top"><div><h2>${has ? 'Foto von heute ist gemacht' : 'Foto von heute'}</h2><p class="small">${D.length ? `${D.length} ${D.length === 1 ? 'Foto' : 'Fotos'} seit ${esc(long(first.day))}` : 'Mach jeden Tag eins. Mit der Zeit siehst du, wie du dich veränderst.'}</p></div>
        <button class="btn ${has ? 'ghost' : ''}" data-cam>${has ? 'Neu machen' : 'Foto machen'}</button></div>
      ${canSave() ? '' : '<p class="err">Schalte zuerst in den Einstellungen die Verschlüsselung ein. Erst dann werden Fotos gespeichert.</p>'}
      ${D.length > 1 ? `<div class="ew-two"><div class="card"><div class="card-h"><h2>Früher und heute</h2></div><div class="ew-cmp">${pic('ew-a', long(first.day))}${pic('ew-b', long(last.day))}</div></div>` : ''}
      ${D.length ? `<div class="card ew-filmc"><div class="card-h"><h2>${D.length > 1 ? 'Alle Fotos' : 'Dein erstes Foto'}</h2><div id="ew-l" class="ew-l" aria-live="off"></div></div>
        <div class="ew-stage"><img id="ew-film" alt="Foto des gewählten Tages"><span class="ew-err small"></span></div>
        <input type="range" id="ew-r" min="0" max="${D.length - 1}" step="1" aria-label="Tag wählen" ${D.length > 1 ? '' : 'class="hidden"'}>
        <div class="btn-row"><button class="btn ghost" data-rm>Dieses Foto löschen</button>${D.length > 1 ? '<button class="btn" data-play>Abspielen</button>' : ''}</div></div>` : ''}
      ${D.length > 1 ? '</div>' : ''}
      <p class="small ew-note">Die Fotos werden auf deinem Gerät verschlüsselt, bevor sie hochgeladen werden. In der Backup-Datei sind sie nicht enthalten.<span id="ew-w"></span></p>`;
    if (first && D.length > 1) { fill(root.querySelector('#ew-a'), first.p); fill(root.querySelector('#ew-b'), last.p); }
    if (D.length) showAt(Math.min(at < 0 ? D.length - 1 : at, D.length - 1), D);
    waiting().then(n => { const w = root.querySelector('#ew-w'); if (w && n) w.textContent = ` ${n} ${n === 1 ? 'Foto wartet' : 'Fotos warten'} noch aufs Hochladen.`; }).catch(() => {});
  }
  const click = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-cam')) {
      if (!canSave()) return toast('Schalte zuerst die Verschlüsselung ein');
      const day = today(), prev = faceDays().filter(d => d.day !== day).at(-1);
      camera(prev ? await url(prev.p).catch(() => '') : '', async bytes => { at = -1; await saveFace(day, bytes); });
    } else if (b.hasAttribute('data-play')) playing ? stop() : play();
    else if (b.hasAttribute('data-rm')) { stop(); const d = faceDays()[at]; if (d && await confirmBox('Foto löschen?', `Das Foto vom ${long(d.day)} wird überall gelöscht. Das geht nicht rückgängig.`)) { await removeFace(d.day).catch(err => toast(err.message)); toast('Gelöscht'); } }
  };
  const slide = e => { if (e.target.id === 'ew-r') { stop(); showAt(+e.target.value); } };
  root.addEventListener('click', click); root.addEventListener('input', slide);
  const off = onChange(t => { if (t === 'docs' && JSON.stringify(faceDays()) !== sig) paint(); });
  paint(); flushFaces().catch(() => {});
  return () => { alive = false; stop(); off(); root.removeEventListener('click', click); root.removeEventListener('input', slide); for (const u of urls.values()) u.then(x => URL.revokeObjectURL(x)).catch(() => {}); };
}

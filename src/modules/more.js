// Startseite am iPhone: was als Nächstes ansteht, To-dos und Termine von heute, darunter alle Bereiche als Symbole.
// Die Leiste am PC und iPad hat eigene Gruppen (lib/nav-ui.js).
import { esc, today, fmtDate, fmtTime } from '../lib/util.js';
import { list, onChange, putDoc, whenIdle } from '../lib/store.js';
import { navLabel, navIcon, navOrder } from '../lib/nav.js';
import { openArea } from '../lib/areas-ui.js';
import { overview } from '../lib/overview.js';
import { upNext, changes, subjectOf } from '../lib/upnext.js';
import { kindOf, KIND, hours } from '../lib/vertretung.js';
import { ensureHolidays, onHolidaysChange } from '../lib/holidays.js';
import { getPlace, loadWeather, peekWeather, wmo } from '../lib/weather.js';
import { openPlace } from '../lib/place-ui.js';
import { toggleTodo, editTodo, sortTodos } from './todos.js';

const MAX = 3; // so viele To-dos und Termine höchstens, damit die Symbole ohne langes Scrollen da sind

export default {
  id: 'mehr', title: 'Dashboard', short: 'Mehr', icon: '☰', hidden: true,
  mount(root, { setTitle, acts }) {
    let sorting = false, drag = null, press = null, swallow = false, alive = true, weather = peekWeather(getPlace());
    const apps = () => navOrder().filter(id => id !== 'heute'); // „Heute“ ist am iPhone diese Seite selbst

    function top() {
      setTitle(fmtDate(today(), { weekday: 'long', day: 'numeric', month: 'long' }));
      const c = getPlace() && weather?.current, w = c && wmo(c.weather_code, !c.is_day);
      acts.innerHTML = w ? `<button class="mh-w" aria-label="Wetter in ${esc(getPlace().name)}: ${Math.round(c.temperature_2m)} Grad, ${esc(w[1])}. Ort ändern"><span aria-hidden="true">${w[0]}</span><b class="num">${Math.round(c.temperature_2m)}°</b></button>` : '';
    }
    function nextCard(n) {
      if (!n) return '';
      const when = n.in === 0 ? `Als Nächstes um ${n.time}` : n.in === 1 ? `Morgen um ${n.time}` : `${fmtDate(n.day, { weekday: 'long' })} um ${n.time}`;
      return `<a class="mh-next" href="${n.href}"><span>${when}</span><b>${esc(n.title)}</b>${n.sub ? `<span>${esc(n.sub)}</span>` : ''}${n.note ? `<em>${esc(n.note)}</em>` : ''}</a>`;
    }
    function todoCard() {
      const td = today(), due = sortTodos(list('todos').filter(t => !t.done && t.due && t.due <= td)), more = due.length - MAX;
      const row = t => `<div class="mh-t"><button class="mh-tick" data-tick="${esc(t.id)}" aria-label="${esc(t.title)} abhaken"></button><button class="mh-tt" data-edit="${esc(t.id)}"><span>${esc(t.title)}</span>${t.due < td ? '<small class="late">überfällig</small>' : t.time ? `<small class="num">${esc(t.time)}</small>` : ''}</button></div>`;
      return `<div class="card mh-c"><div class="mh-h"><a href="#/todos">Zu erledigen</a><button class="mh-add" data-new aria-label="Neues To-do"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></div>
        ${due.slice(0, MAX).map(row).join('') || '<p class="mh-none">Heute nichts fällig</p>'}${more > 0 ? `<a class="mh-more" href="#/todos">${more} weitere</a>` : ''}</div>`;
    }
    function dayCard(rest) {
      const row = (href, t, title, extra = '') => `<a class="mh-e" href="${href}"><span class="num">${t}</span><b>${esc(title)}</b>${extra}</a>`;
      const v = changes(today()).map(it => row('#/stundenplan?tab=vertretungen', esc(hours(it)), subjectOf(it), `<small${kindOf(it) === 'entfall' ? ' class="late"' : ''}>${KIND[kindOf(it)].name}</small>`));
      const e = rest.slice(0, MAX).map(x => row(x.href, x.all ? 'heute' : fmtTime(x.s), x.title)), more = rest.length - MAX;
      return v.length + e.length ? `<div class="card mh-c mh-d">${v.join('')}${e.join('')}${more > 0 ? `<a class="mh-more" href="#/kalender">${more} weitere</a>` : ''}</div>` : '';
    }
    const app = id => { const i = overview(id), name = esc(navLabel(id)); return `<a class="mh-a" href="#/${id}" data-id="${id}" draggable="false" aria-label="${name}${sorting ? ' verschieben (Pfeiltasten)' : ', ' + esc(i.text)}"><span class="mh-i av-${id}">${navIcon(id)}${i.n && !sorting ? `<i class="num">${i.n}</i>` : ''}</span><span>${name}</span></a>`; };
    function paint() {
      if (drag || !alive) return;
      const u = sorting ? null : upNext(), f = root.contains(document.activeElement) ? document.activeElement.dataset : null;
      root.innerHTML = `${sorting ? '<p class="mh-hint">Symbole mit dem Finger verschieben</p>' : nextCard(u.next) + todoCard() + dayCard(u.rest)}
        <nav class="mh-g${sorting ? ' sorting' : ''}" aria-label="Bereiche">${apps().map(app).join('')}</nav><div class="mh-sr"><button class="link mh-s" data-sort>${sorting ? 'Fertig' : 'Ordnen'}</button>${sorting ? '' : '<button class="link mh-s" data-area>+ Bereich</button>'}</div>`;
      if (f?.id) root.querySelector(`[data-id="${f.id}"]`)?.focus();
      top();
    }
    const icons = () => [...root.querySelectorAll('.mh-a')];
    /** „Heute“ behält seinen Platz in der Leiste am PC */
    const store = () => { const ids = icons().map(r => r.dataset.id); ids.splice(Math.max(0, navOrder().indexOf('heute')), 0, 'heute'); putDoc('nav_order', ids); };
    const setSort = on => { sorting = on; paint(); if (on) { navigator.vibrate?.(8); window.scrollTo(0, 0); } };
    acts.onclick = e => { if (e.target.closest('.mh-w')) openPlace(getWeather); };
    root.addEventListener('click', e => {
      if (swallow) { swallow = false; e.preventDefault(); return; }
      const b = e.target.closest('button');
      if (sorting && e.target.closest('.mh-a')) return e.preventDefault();
      if (!b) return;
      if (b.hasAttribute('data-sort')) setSort(!sorting);
      else if (b.hasAttribute('data-area')) openArea();
      else if (b.dataset.tick) toggleTodo(b.dataset.tick);
      else if (b.dataset.edit) editTodo(b.dataset.edit);
      else if (b.hasAttribute('data-new')) editTodo(null, { due: today() });
    });
    root.addEventListener('contextmenu', e => { if (e.target.closest('.mh-g')) e.preventDefault(); });

    /* ---------- Ordnen: lange drücken, dann ziehen ---------- */
    const place = (x, y) => { drag.r.style.transform = 'none'; const b = drag.r.getBoundingClientRect(); drag.r.style.transform = `translate(${x - drag.gx - b.left}px, ${y - drag.gy - b.top}px) scale(1.08)`; };
    function shift(mutate, skip) {
      const rs = icons().filter(r => r !== skip), a = rs.map(r => r.getBoundingClientRect()); mutate();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) rs.forEach((r, i) => { const b = r.getBoundingClientRect(), dx = a[i].left - b.left, dy = a[i].top - b.top; if (dx || dy) r.animate?.([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' }); });
    }
    root.addEventListener('pointerdown', e => {
      swallow = false; const r = e.target.closest('.mh-a'); if (!r || e.button > 0) return;
      if (!sorting) { press = { x: e.clientX, y: e.clientY, t: setTimeout(() => { press = null; swallow = true; setSort(true); }, 500) }; return; }
      e.preventDefault(); const b = r.getBoundingClientRect(); drag = { r, gx: e.clientX - b.left, gy: e.clientY - b.top, pid: e.pointerId, moved: false }; r.setPointerCapture(e.pointerId); r.classList.add('drag');
    });
    root.addEventListener('pointermove', e => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { clearTimeout(press.t); press = null; }
      if (!drag || e.pointerId !== drag.pid) return;
      const { r } = drag, all = icons(), over = all.find(x => { if (x === r) return false; const b = x.getBoundingClientRect(); return e.clientX > b.left + 8 && e.clientX < b.right - 8 && e.clientY > b.top + 8 && e.clientY < b.bottom - 8; });
      if (over) { drag.moved = true; r.style.transform = 'none'; shift(() => (all.indexOf(r) < all.indexOf(over) ? over.after(r) : over.before(r)), r); }
      place(e.clientX, e.clientY);
    });
    const end = () => { if (press) { clearTimeout(press.t); press = null; } if (!drag) return; const { r, moved } = drag; drag = null; r.classList.remove('drag'); r.style.transform = ''; if (moved) store(); };
    for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, end);
    root.addEventListener('keydown', e => {
      const r = sorting && e.target.closest?.('.mh-a'), d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!r || !d) return;
      e.preventDefault(); const n = d < 0 ? r.previousElementSibling : r.nextElementSibling; if (!n) return;
      const id = r.dataset.id; d < 0 ? n.before(r) : n.after(r); store(); root.querySelector(`[data-id="${id}"]`)?.focus();
    });

    let queued = false;
    const soon = () => { if (queued) return; queued = true; setTimeout(() => whenIdle('list', () => { queued = false; paint(); }), 0); };
    async function getWeather() { const p = getPlace(); if (!p) return; try { weather = await loadWeather(p); } catch { /* offline: alter Stand bleibt */ } if (alive) top(); }
    const off = onChange((t, src) => { if (t !== '_status') src === 'remote' ? soon() : paint(); }), offHol = onHolidaysChange(soon), tick = setInterval(soon, 60000);
    paint(); getWeather(); ensureHolidays();
    return () => { alive = false; acts.onclick = null; off(); offHol(); clearInterval(tick); end(); };
  }
};

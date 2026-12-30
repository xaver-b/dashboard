import home from './home.js';
import todos from './todos.js';
import schedule from './schedule.js';
import habits from './habits.js';
import more from './more.js';
import { area } from '../lib/areas.js';

// Startseite, To-dos, Stundenplan und Habits stecken im Startpaket (die Startseite braucht sie). Der Rest wird nachgeladen:
// beim Öffnen oder kurz nach dem Start im Hintergrund (preloadModules), damit der Wechsel trotzdem sofort geht.
const loaders = [];
function lazy(meta, load) {
  let mod = null, promise = null;
  const get = () => promise ||= load().then(m => mod = m.default).catch(e => { promise = null; throw e; });
  loaders.push(get);
  return {
    ...meta,
    mount(root, ctx) {
      if (mod) return mod.mount(root, ctx);
      let alive = true, off = null;
      const slow = setTimeout(() => { root.innerHTML = '<p class="muted" style="padding:20px 4px">Lädt…</p>'; }, 200);
      get().then(m => {
        clearTimeout(slow); if (!alive) return;
        root.innerHTML = ''; off = m.mount(root, ctx);
      }).catch(e => {
        clearTimeout(slow); console.error(e); if (!alive) return;
        // Nach einem Update gibt es die alten Dateien nicht mehr: einmal neu laden holt die neue Version
        root.innerHTML = '<div class="card"><b>Dieser Bereich konnte nicht geladen werden</b><p class="muted">Meist hilft neu laden, zum Beispiel nach einem Update.</p><div class="btn-row"><button class="btn">Neu laden</button></div></div>';
        root.querySelector('button').onclick = () => location.reload();
      });
      return () => { alive = false; clearTimeout(slow); if (typeof off === 'function') off(); };
    }
  };
}
const own = lazy({ id: 'eigene', title: 'Eigener Bereich' }, () => import('./eigene.js'));
/** Seite zu einem selbst angelegten Bereich, oder null */
export function customModule(id) { const a = area(id); return a && { ...own, id, title: a.name, mount: (root, ctx) => own.mount(root, { ...ctx, area: id }) }; }

export async function preloadModules() { for (const get of loaders) await get().catch(() => {}); }

const calendar = lazy({ id: 'kalender', title: 'Kalender', icon: '📅' }, () => import('./calendar.js'));
const abi = lazy({ id: 'abi', title: 'Abinoten', short: 'Abi', icon: '🎓' }, () => import('./abi.js'));
const finanzen = lazy({ id: 'finanzen', title: 'Finanzen', icon: '💶' }, () => import('./finanzen.js'));
const notes = lazy({ id: 'notizen', title: 'Notizen', icon: '📝' }, () => import('./notes.js'));
const zukunft = lazy({ id: 'zukunft', title: 'Zukunft', short: 'Zukunft', icon: '✨' }, () => import('./zukunft.js'));
const fitness = lazy({ id: 'fitness', title: 'Fitness', short: 'Fitness', icon: '💪' }, () => import('./fitness.js'));
const settings = lazy({ id: 'einstellungen', title: 'Einstellungen', icon: '⚙️', hidden: true }, () => import('./settings.js'));

export const MODULES = [home, calendar, todos, schedule, abi, finanzen, notes, habits, zukunft, fitness, settings, more];

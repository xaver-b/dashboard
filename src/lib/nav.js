// Navigation: Linien-Icons (einfarbig, folgen currentColor) und die gleitende schwarze Pille
// in der oberen Leiste (Windows/iPad). Auf dem iPhone ist die Pille per CSS ausgeblendet.
import { compactMQ } from './util.js';

const s = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  heute: s('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
  kalender: s('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  todos: s('<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-4.8"/>'),
  stundenplan: s('<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M3.5 9.5h17M3.5 15h17M10 3.5v17"/>'),
  mehr: s('<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>'),
  einstellungen: s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  mic: s('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  moon: s('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  sun: s('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
};
// Beschriftungen in der Leiste (kürzer als die Seitentitel)
export const NAV_LABELS = { heute: 'Heute', kalender: 'Kalender', todos: 'To-dos', stundenplan: 'Stundenplan', mehr: 'Mehr' };

let ready = false;
/** Schiebt die schwarze Pille (.nav-ind) unter den aktiven Link der oberen Leiste. */
export function positionNavIndicator() {
  const nav = document.querySelector('.tabbar'); const ind = nav && nav.querySelector('.nav-ind');
  if (!ind) return;
  const a = nav.querySelector('a.on');
  if (!a || compactMQ.matches) { ind.style.opacity = '0'; return; }
  ind.style.width = a.offsetWidth + 'px';
  ind.style.transform = `translateX(${a.offsetLeft}px)`;
  ind.style.opacity = '1';
  nav.classList.add('has-ind');
  if (!ready) { ready = true; requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.add('anim'))); }
}

let wired = false;
export function wireNavIndicator() {
  if (wired) return; wired = true;
  let raf = 0;
  const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(positionNavIndicator); };
  window.addEventListener('resize', again);
  compactMQ.addEventListener?.('change', again);
  document.fonts?.ready?.then(again);
}

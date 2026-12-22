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
  abi: s('<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6 11.6V16c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-4.4M21.5 9.5V15"/>'),
  finanzen: s('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/>'),
  notizen: s('<path d="M6.5 3.5H15l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M14.5 3.5V8H19M8.5 12.5h7M8.5 16h5"/>'),
  habits: s('<path d="M12 20v-8"/><path d="M12 12c0-3.500-2.500-5.500-6-5.500 0 3.500 2.500 5.500 6 5.500zM12 14.500c0-3 2.200-4.800 5.500-4.800 0 3-2.200 4.800-5.500 4.800z"/>'),
  zukunft: s('<path d="m12 3 1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z"/><path d="M19 16v4M17 18h4"/>'),
  fitness: s('<path d="M8.500 12h7M6 7.500v9M8.500 6v12M15.500 6v12M18 7.500v9M3.500 10.500v3M20.500 10.500v3"/>'),
  news: s('<path d="M4 5.500h12.500V18a1.500 1.500 0 0 0 1.500 1.500H6A2 2 0 0 1 4 17.500z"/><path d="M16.500 9H20v9a1.500 1.500 0 0 1-3 0M7.500 9h5.500M7.500 12.500h5.500M7.500 16h3"/>'),
  einstellungen: s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  mic: s('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  moon: s('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  sun: s('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
};
// Beschriftungen in der Leiste (kürzer als die Seitentitel)
// Zusätzliche Einträge der oberen Leiste (nur Windows/iPad); Zahl = ab welcher Breite sie erscheinen (1 zuerst)
export const RICH_EXTRA = { abi: 1, finanzen: 1, zukunft: 2, fitness: 2, notizen: 3, habits: 3, news: 4 };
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

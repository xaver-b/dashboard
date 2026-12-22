// Bausteine für News, benutzt auf der Startseite und der News-Seite
import { esc, fmtTime, isoDate, relDay } from '../lib/util.js';
import { SPOTIFY } from '../lib/news.js';
import './news.css';

const PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5.200v13.600a.8.8 0 0 0 1.200.7l10.600-6.800a.8.8 0 0 0 0-1.400L9.200 4.500A.8.8 0 0 0 8 5.200z"/></svg>';
export const when = iso => { const d = new Date(iso), r = relDay(isoDate(d)); return `${r[0].toUpperCase()}${r.slice(1)}, ${fmtTime(d)} Uhr`; };
/** Knopf, der „tagesschau in 100 Sekunden“ auf Spotify öffnet. ep = neueste Folge (darf fehlen) */
export const listenRow = ep => `<a class="nw-play" href="${SPOTIFY}" target="_blank" rel="noopener noreferrer"><span class="nw-btn">${PLAY}</span>
  <span class="nw-play-main"><b>tagesschau in 100 Sekunden</b><span class="small">Auf Spotify anhören${ep?.at ? `<br>Neueste Folge: ${esc(when(ep.at))}` : ''}</span></span></a>`;

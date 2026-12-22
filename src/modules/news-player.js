// Abspielzeile für „tagesschau in 100 Sekunden“ (Startseite und News-Seite)
import { esc, fmtTime, isoDate, relDay } from '../lib/util.js';
import { state, getSaved, mb } from '../lib/news.js';
import './news.css';

const PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5.200v13.600a.8.8 0 0 0 1.200.7l10.600-6.800a.8.8 0 0 0 0-1.400L9.200 4.500A.8.8 0 0 0 8 5.200z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6.500" y="5" width="4" height="14" rx="1.200"/><rect x="13.500" y="5" width="4" height="14" rx="1.200"/></svg>';
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const when = iso => { const d = new Date(iso), r = relDay(isoDate(d)); return `${r[0].toUpperCase()}${r.slice(1)}, ${fmtTime(d)} Uhr`; };

export function playerRow(ep, { full = false } = {}) {
  const mine = state.url === ep.url, on = mine && state.playing, saved = getSaved()?.url === ep.url, len = (mine && state.len) || ep.dur || 0;
  const label = mine && state.buffering ? 'Lädt…' : `${when(ep.at)}${len ? ` · ${mmss(len)} Min.` : ''}`;
  return `<div class="nw-play"><button class="nw-btn" data-nplay="${esc(ep.url)}" aria-label="${on ? 'Pause' : 'Abspielen'}">${on ? PAUSE : PLAY}</button>
    <div class="nw-play-main"><b>tagesschau in 100 Sekunden</b><span class="small">${esc(label)}${saved ? ' · gespeichert' : ''}</span></div></div>
    ${full && mine && len ? `<div class="nw-seek"><span class="num" data-npos>${mmss(state.pos)}</span><input type="range" min="0" max="${Math.ceil(len)}" step="1" value="${Math.floor(state.pos)}" data-nseek aria-label="Stelle in der Folge"><span class="num">${mmss(len)}</span></div>` : ''}
    ${full && !saved && 'caches' in window ? `<div class="btn-row"><button class="btn ghost" data-nsave="${esc(ep.url)}" ${state.saving ? 'disabled' : ''}>${state.saving ? 'Wird gespeichert…' : `Für unterwegs speichern (${mb(ep.size)})`}</button></div>` : ''}`;
}

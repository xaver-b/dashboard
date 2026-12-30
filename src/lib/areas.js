// Eigene Bereiche, die man in der App selbst anlegt (Seite: modules/eigene.js, Fenster zum Anlegen: lib/areas-ui.js)
// Ein Dokument je Bereich: zk_x_<id> = { name, icon, created, blocks: [{ id, type, title, … }] }. Alles mit zk_ wird verschlüsselt abgeglichen.
//   text { text }   list { items: [{ id, t, done }] }   table { cols: [{ id, name }], rows: [{ id, c: { <Spalte>: Text } }] }   links { items: [{ id, t, url }] }
import { list, get } from './store.js';
import { uid } from './util.js';

export const DOC = id => 'zk_' + id;
export const isArea = id => /^x_[a-z0-9]{4,}$/.test(id);
export const newAreaId = () => 'x_' + uid().replace(/[^a-z0-9]/g, '').slice(0, 12);
const s = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const AREA_ICONS = {
  stern: ['Stern', s('<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/>')],
  herz: ['Herz', s('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>')],
  liste: ['Liste', s('<path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" stroke-width="2.8"/>')],
  buch: ['Buch', s('<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13"/>')],
  geschenk: ['Geschenk', s('<rect x="4" y="11" width="16" height="9" rx="1.5"/><path d="M3 7.5h18V11H3zM12 7.5V20M12 7.5S11 3.5 8.5 3.5a2 2 0 0 0 0 4zM12 7.5s1-4 3.5-4a2 2 0 0 1 0 4z"/>')],
  koffer: ['Koffer', s('<rect x="3.5" y="7.5" width="17" height="12" rx="2.5"/><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3.5 13h17"/>')],
  korb: ['Einkauf', s('<path d="M4 9.5h16l-1.5 9a1.5 1.5 0 0 1-1.5 1.3H7a1.5 1.5 0 0 1-1.5-1.3zM8 9.5l3-5.5M16 9.5 13 4"/>')],
  musik: ['Musik', s('<circle cx="7" cy="17.5" r="2.5"/><circle cx="17" cy="15.5" r="2.5"/><path d="M9.5 17.5V6l10-2v11.5"/>')],
  film: ['Film', s('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="m10.5 9 4.5 3-4.5 3z"/>')],
  essen: ['Essen', s('<path d="M7 3.5v17M4.5 3.5V8A2.5 2.5 0 0 0 7 10.5 2.5 2.5 0 0 0 9.5 8V3.5M17 20.5v-6M17 14.5h-2.5V8c0-2.5 1-4.5 2.5-4.5z"/>')],
  ball: ['Sport', s('<circle cx="12" cy="12" r="8.5"/><path d="M12 12V3.5M12 12l7.3 4.3M12 12l-7.3 4.3"/>')],
  auto: ['Auto', s('<path d="M4 16.5v-4l2-5.5h12l2 5.5v4zM4 12.5h16M6 16.5V19M18 16.5V19"/>')],
  haus: ['Haus', s('<path d="M4 11 12 4l8 7v8.5H4zM10 19.5v-5h4v5"/>')],
  idee: ['Idee', s('<path d="M9 17c0-2-3-3.5-3-7.5a6 6 0 0 1 12 0c0 4-3 5.5-3 7.5zM9.5 20.5h5"/>')],
  geld: ['Geld', s('<circle cx="12" cy="12" r="8.5"/><path d="M15 9a4 4 0 1 0 0 6M7.5 11h5M7.5 13.5h4.5"/>')],
  kamera: ['Kamera', s('<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.2"/>')],
};
export const areaIcon = a => (AREA_ICONS[a?.icon] || AREA_ICONS.stern)[1];

const clean = (id, d) => ({ ...d, id, name: String(d.name || 'Eigener Bereich'), blocks: (Array.isArray(d.blocks) ? d.blocks : []).filter(b => b?.id && TYPES[b.type]) });
/** Alle eigenen Bereiche, die ältesten zuerst */
export const areas = () => list('docs').filter(d => d.id.startsWith('zk_x_') && isArea(d.id.slice(3))).map(d => clean(d.id.slice(3), d)).sort((a, b) => ((a.created || '') < (b.created || '') ? -1 : 1));
export const area = id => { const d = isArea(id) && get('docs', DOC(id)); return d ? clean(id, d) : null; };

export const TYPES = { text: 'Textfeld', list: 'Liste zum Abhaken', table: 'Tabelle', links: 'Links' };
export const newBlock = type => ({ id: uid(), type, title: '', ...({
  text: () => ({ text: '' }), list: () => ({ items: [] }), links: () => ({ items: [] }),
  table: () => ({ cols: [{ id: uid(), name: '' }, { id: uid(), name: '' }], rows: [{ id: uid(), c: {} }] }),
})[type]() });
export const isFilled = b => !!(b.text?.trim() || b.items?.length || b.cols?.some(c => c.name) || b.rows?.some(r => Object.values(r.c || {}).some(Boolean)));
/** Nur echte Webadressen, sonst null */
export function cleanUrl(v) {
  let t = String(v || '').trim(); if (!t || /\s/.test(t)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) { if (/^[a-z]+:(?!\d)/i.test(t)) return null; t = 'https://' + t; }
  try { const u = new URL(t); return /^https?:$/.test(u.protocol) && (u.hostname.includes('.') || u.hostname === 'localhost') ? u.href : null; } catch { return null; }
}
export const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
export function areaInfo(a) {
  const L = a.blocks.filter(b => b.type === 'list').flatMap(b => b.items || []), open = L.filter(x => !x.done).length;
  return L.length ? (open ? `${open} offen` : 'Alles abgehakt') : 'Eigener Bereich';
}

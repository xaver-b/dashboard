// Übernahme der Daten aus den alten Apps (Abi-Rechner, FINANZEN). Die alten Apps werden nur gelesen, nie verändert.
import { getDoc, putDoc } from './store.js';

export const ABI_KEY = 'abiG9.v1';
export const FIN_KEY = 'haushaltsbuch_v1';
const raw = k => { try { return localStorage.getItem(k); } catch { return null; } };

export const validAbi = d => !!(d && d.v === 1 && Array.isArray(d.subs));
export const validFin = s => !!(s && typeof s === 'object' && Array.isArray(s.tx) && s.setup && isFinite(s.setup.bankStart) && isFinite(s.setup.cashStart) && isFinite(s.setup.paypalStart ?? 0)
  && s.tx.every(t => t && t.id && ['expense', 'income', 'transfer', 'correction'].includes(t.type) && isFinite(t.amount) && /^\d{4}-\d{2}-\d{2}$/.test(t.date || '')
    && (t.type === 'transfer' ? [t.from, t.to] : [t.account]).every(a => ['bank', 'cash', 'paypal'].includes(a))));

/** Liegen Daten der alten Apps auf demselben Gerät/Browser (gleiche Herkunft xaver-b.github.io)? */
export function detectLegacy() {
  let abi = null, fin = null;
  try { const d = JSON.parse(raw(ABI_KEY)); if (validAbi(d)) abi = d; } catch {}
  try { const d = JSON.parse(raw(FIN_KEY)); if (validFin(d)) fin = d; } catch {}
  return { abi, fin };
}
export const hasAbi = () => !!getDoc('abi');
export const hasFin = () => !!getDoc('finanzen');

/** Akzeptiert den Text aus „Daten kopieren“ (Abi) bzw. eine Backup-Datei (FINANZEN). */
export function parseAbi(text) { try { const d = JSON.parse(String(text).trim()); return validAbi(d) ? d : null; } catch { return null; } }
export function parseFin(text) { try { const d = JSON.parse(String(text).trim()); return validFin(d) ? { version: 1, setup: d.setup, tx: d.tx, ...(Array.isArray(d.subs) ? { subs: d.subs } : {}) } : null; } catch { return null; } }
export function saveFin(d) { putDoc('finanzen', JSON.parse(JSON.stringify(d))); }

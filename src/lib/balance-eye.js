// Auge: Kontostand ein- und ausblenden. Gilt für Finanzen und Startseite zusammen, merkt sich jedes Gerät selbst.
import { ls } from './util.js';
const KEY = 'dash:balance:hidden';
export const MASK = '••••';
export const balanceHidden = () => ls.get(KEY, false) === true;
export const toggleBalance = () => { ls.set(KEY, !balanceHidden()); return balanceHidden(); };
export const eyeLabel = () => balanceHidden() ? 'Kontostand einblenden' : 'Kontostand ausblenden';
export const eyeIcon = () => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>${balanceHidden() ? '<path d="M4.5 4.5l15 15"/>' : ''}</svg>`;

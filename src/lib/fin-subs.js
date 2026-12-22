// Fällige Abos buchen (beim Start der App, an einem neuen Tag und beim Öffnen der Finanzen)
import { getDoc, putDoc } from './store.js';
import { bookDue } from './finance.js';
import { today } from './util.js';
export function bookSubs() { const next = bookDue(getDoc('finanzen'), today()); if (next) putDoc('finanzen', next); }

// Für Module, die ein großes Dokument im Speicher halten (Abi, Finanzen): Kam zwischen Laden und Speichern
// eine Änderung von einem anderen Gerät dazu, wird sie beim Speichern eingemischt statt überschrieben.
import { getDoc, putDoc } from './store.js';
import { merge } from './merge.js';

const clone = o => JSON.parse(JSON.stringify(o));
export function docSession(key) {
  let seen = null;
  return {
    load() { seen = getDoc(key); return seen ? clone(seen) : null; },
    save(state) {
      const now = getDoc(key), next = now && now !== seen ? clone(merge(seen, clone(state), now)) : clone(state);
      seen = next; putDoc(key, next);
    }
  };
}

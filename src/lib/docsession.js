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
      // seen ist der Stand, den das Modul kennt – nicht das Ergebnis. Sonst gälte Fremdes beim nächsten Speichern als hier gelöscht.
      const mine = clone(state), now = getDoc(key), next = now ? clone(merge(seen, mine, now)) : mine;
      seen = clone(mine); putDoc(key, next);
    }
  };
}

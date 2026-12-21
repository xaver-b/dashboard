// Test mit gespieltem Portal (kein echtes Passwort, kein Netz): deno test supabase/functions/_shared/infoportal_test.ts
import { holeVertretungen, PORTAL } from './infoportal.ts';

const assert = (c: unknown, m: string) => { if (!c) throw new Error('FEHLER: ' + m); };

function fakePortal(opts: { wrongPassword?: boolean; first419?: boolean } = {}) {
  const log: string[] = []; let tries = 0;
  const f = (async (url: string, init: RequestInit = {}) => {
    const path = url.replace(PORTAL.api, ''); const h = (init.headers || {}) as Record<string, string>;
    log.push(`${init.method || 'GET'} ${path}`);
    assert(h.Origin === PORTAL.origin, 'Origin fehlt'); assert(init.redirect === 'manual', 'redirect manual');
    if (path === '/sanctum/csrf-cookie') {
      const hd = new Headers(); hd.append('set-cookie', 'XSRF-TOKEN=abc%3D123; path=/'); hd.append('set-cookie', 'portal_session=sess1; path=/; HttpOnly');
      return new Response(null, { status: 204, headers: hd });
    }
    if (path === '/login') {
      assert(h['X-XSRF-TOKEN'] === 'abc=123', 'XSRF-Header muss dekodiert sein'); assert(h.Cookie.includes('portal_session=sess1'), 'Cookie fehlt');
      const b = JSON.parse(String(init.body)); assert(b.email === 'a@b.de' && b.password === 'pw', 'Login-Daten');
      if (opts.first419 && tries++ === 0) return new Response('{}', { status: 419 });
      if (opts.wrongPassword) return new Response('{}', { status: 422 });
      const hd = new Headers(); hd.append('set-cookie', 'portal_session=sess2; path=/');
      return new Response(null, { status: 204, headers: hd });
    }
    if (path === '/api/vertretungsplan') {
      assert(h.Cookie.includes('portal_session=sess2'), 'neue Sitzung nach Login muss benutzt werden');
      return new Response(JSON.stringify({
        data: [
          { abs_teacher: 'Krempl, Christiane (KREM)', class: '11a', date: '2026-12-21', hour: 2, hourEnd: null, reason: 'Entfall', room: '34', text: 'entfällt', uf: '1WR5', vertr_teacher: '-', vertr_uf: '-' },
          { abs_teacher: 'X', class: '11a', date: '2026-12-21T00:00:00.000000Z', hour: 4, hourEnd: 5, reason: 'Klausur', room: '31', text: 'Sondereinsatz', uf: '1M1', vertr_teacher: 'Y (YYY)', vertr_uf: '1M1' },
          { date: 'kaputt', hour: 1 }
        ], mitteilungen: [{ text: 'Hinweis A' }, 'B']
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('nope', { status: 404 });
  }) as typeof fetch;
  return { f, log };
}

Deno.test('Anmeldung + Vertretungen lesen', async () => {
  const { f, log } = fakePortal();
  const r = await holeVertretungen('a@b.de', 'pw', f);
  assert(r.items.length === 2, 'kaputter Eintrag muss raus: ' + r.items.length);
  assert(r.items[0].uf === '1WR5' && r.items[0].hour === 2 && r.items[0].hourEnd === null, 'Feld-Zuordnung');
  assert(r.items[1].date === '2026-12-21' && r.items[1].hourEnd === 5, 'Datum gekürzt');
  assert(r.mitteilungen.join('|') === 'Hinweis A|B', 'Mitteilungen');
  assert(log.join(',') === 'GET /sanctum/csrf-cookie,POST /login,GET /api/vertretungsplan', 'Reihenfolge: ' + log.join(','));
});
Deno.test('419 wird mit neuem CSRF-Cookie wiederholt', async () => {
  const { f } = fakePortal({ first419: true }); const r = await holeVertretungen('a@b.de', 'pw', f); assert(r.items.length === 2, 'Retry');
});
Deno.test('falsches Passwort gibt klare Meldung', async () => {
  const { f } = fakePortal({ wrongPassword: true });
  let msg = ''; try { await holeVertretungen('a@b.de', 'pw', f); } catch (e) { msg = (e as Error).message; }
  assert(/E-Mail oder Passwort/.test(msg), 'Meldung: ' + msg); assert(!msg.includes('pw'), 'Passwort nie in Meldung');
});

// Edge Function "vertretung": liest den Vertretungsplan aus dem Schüler-Portal und legt ihn in deinen Daten ab
// (Tabelle docs, Schlüssel "vertretungen"). Aufruf: aus der App (Knopf „Aktualisieren“, mit deinem Login)
// oder täglich morgens per Zeitplan (Header x-cron-token).
// Secrets: INFOPORTAL_EMAIL, INFOPORTAL_PASSWORD, OWNER_USER_ID. Der Zeitplan-Token liegt im Supabase-Tresor (vault), nicht hier.
import { cors, json, admin, requireUser } from '../_shared/http.ts';
import { holeVertretungen } from '../_shared/infoportal.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST' && req.method !== 'GET') return json({ error: 'Nur POST' }, 405);

  const owner = Deno.env.get('OWNER_USER_ID');
  if (!owner) return json({ error: 'Secret OWNER_USER_ID fehlt' }, 500);

  // Wer darf? Entweder der Zeitplan (geheimer Token) oder du, angemeldet.
  const cron = req.headers.get('x-cron-token') || '';
  let cronOk = false;
  if (cron.length >= 32) { const { data } = await admin().rpc('check_vertretung_token', { t: cron }); cronOk = data === true; }
  if (!cronOk) {
    try { const u = await requireUser(req); if (u.id !== owner) return json({ error: 'Kein Zugriff' }, 403); }
    catch (e) { return json({ error: (e as Error).message }, (e as { status?: number }).status || 401); }
  }

  const email = Deno.env.get('INFOPORTAL_EMAIL') || '', pass = Deno.env.get('INFOPORTAL_PASSWORD') || '';
  if (!email || !pass) return json({ error: 'Secrets INFOPORTAL_EMAIL und INFOPORTAL_PASSWORD fehlen noch (Supabase → Edge Functions → Secrets)' }, 500);

  try {
    const r = await holeVertretungen(email, pass);
    const db = admin();
    // Kurskürzel sammeln (für die Auswahl „Meine Kurse“), damit die Liste mit der Zeit vollständig wird
    const { data: old } = await db.from('docs').select('data').eq('user_id', owner).eq('id', 'vertretungen').maybeSingle();
    const codes = new Set<string>(Array.isArray(old?.data?.value?.codes) ? old.data.value.codes : []);
    for (const e of r.items) { if (e.uf) codes.add(e.uf); if (e.vuf) codes.add(e.vuf); }
    const value = { fetched: new Date().toISOString(), items: r.items, mitteilungen: r.mitteilungen, codes: [...codes].sort().slice(0, 400) };
    const { error } = await db.from('docs').upsert({ user_id: owner, id: 'vertretungen', data: { value }, deleted: false }, { onConflict: 'user_id,id' });
    if (error) throw new Error('Speichern fehlgeschlagen: ' + error.message);
    return json({ ok: true, count: r.items.length, fetched: value.fetched });
  } catch (e) {
    return json({ error: (e as Error).message || 'Unbekannter Fehler' }, 502);
  }
});

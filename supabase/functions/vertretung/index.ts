// Edge Function "vertretung": liest den Vertretungsplan aus dem Schüler-Portal und legt ihn in deinen Daten ab
// (Tabelle docs, Schlüssel "vertretungen"). Aufruf: aus der App (Knopf „Aktualisieren“, mit deinem Login)
// oder täglich morgens per Zeitplan (Header x-cron-token).
// Secrets: INFOPORTAL_EMAIL, INFOPORTAL_PASSWORD, OWNER_USER_ID. Der Zeitplan-Token liegt im Supabase-Tresor (vault), nicht hier.
import { cors, json, admin, requireUser } from '../_shared/http.ts';
import { aktualisiereVertretungen } from '../_shared/vertretung.ts';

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

  try {
    const value = await aktualisiereVertretungen(admin(), owner);
    return json({ ok: true, count: value.items.length, fetched: value.fetched });
  } catch (e) {
    return json({ error: (e as Error).message || 'Unbekannter Fehler' }, (e as { status?: number }).status || 502);
  }
});

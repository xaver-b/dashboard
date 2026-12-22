// Edge Function "caldav": liest den Apple-Kalender einmal aus, damit du deine Termine in den eigenen Kalender übernehmen kannst.
// Nur mit deinem Login und nur lesend. Danach wird sie nicht mehr gebraucht.
import { cors, json, requireUser } from '../_shared/http.ts';
import { exportAll } from '../_shared/caldav.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    await requireUser(req);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    return body.action === 'export' ? json(await exportAll()) : json({ error: 'Der Apple-Kalender ist getrennt. Bitte die App neu öffnen.' }, 410);
  } catch (e) {
    const err = e as Error & { status?: number };
    console.error(err);
    return json({ error: err.message || 'Fehler' }, err.status || 500);
  }
});

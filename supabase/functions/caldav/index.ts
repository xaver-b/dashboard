// Edge Function "caldav": liest den Apple-Kalender einmal aus, damit du deine Termine in den eigenen Kalender übernehmen kannst.
// Nur mit deinem Login und nur lesend. Nach der Übernahme sperrt sie sich selbst und fragt Apple nie wieder.
import { cors, json, admin, requireUser } from '../_shared/http.ts';
import { exportAll } from '../_shared/caldav.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const user = await requireUser(req);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const { data, error } = await admin().from('docs').select('data').eq('user_id', user.id).eq('id', 'cal_import').eq('deleted', false).maybeSingle();
    if (error) throw new Error(error.message);
    const done = data?.data?.value;
    if (body.action !== 'export' || (done && !done.skipped)) return json({ error: 'Der Apple-Kalender ist getrennt. Bitte die App neu öffnen.' }, 410);
    return json(await exportAll());
  } catch (e) {
    const err = e as Error & { status?: number };
    console.error(err);
    return json({ error: err.message || 'Fehler' }, err.status || 500);
  }
});

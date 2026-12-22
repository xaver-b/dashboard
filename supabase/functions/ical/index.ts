// Edge Function "ical": holt einen fremden Kalender per Link, weil die App das selbst nicht darf (Browser-Schutz fremder Seiten).
// Aufruf nur mit deinem Login: { url } → { name, events }
import { cors, json, requireUser } from '../_shared/http.ts';
import { loadIcal } from '../_shared/ical.js';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Nur POST' }, 405);
  try {
    await requireUser(req);
    const { url } = await req.json().catch(() => ({}));
    return json(await loadIcal(String(url || '').slice(0, 2000)));
  } catch (e) {
    const err = e as Error & { status?: number };
    if (!err.status) console.error(err);
    return json({ error: err.message || 'Fehler' }, err.status || 500);
  }
});

// Edge Function "news": holt die Tagesschau-Feeds und schickt nur das Nötigste ans Gerät (wenige KB statt mehrerer hundert).
// Der Browser darf die Feeds nicht direkt laden. Nur mit deinem Login, damit die Inhalte nicht öffentlich werden.
import { cors, json, requireUser } from '../_shared/http.ts';
import { loadNews } from '../_shared/news.js';

let cache: { at: number; data: unknown } | null = null; // höchstens alle 5 Minuten neu bei der Tagesschau nachfragen

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Nur POST' }, 405);
  try {
    await requireUser(req);
    if (!cache || Date.now() - cache.at > 5 * 60e3) cache = { data: await loadNews(), at: Date.now() };
    return json(cache.data);
  } catch (e) {
    return json({ error: (e as Error).message }, (e as { status?: number }).status || 502);
  }
});

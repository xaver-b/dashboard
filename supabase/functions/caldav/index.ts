// Edge Function "caldav": iCloud-Kalender lesen und Termine anlegen.
// Aufruf nur mit gültigem Login. Das Apple-Passwort liegt nur als Secret auf dem Server.
import { cors, json, requireUser } from '../_shared/http.ts';
import { listCalendars, listEvents, createEvent, updateEvent, deleteEvent } from '../_shared/caldav.ts';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    await requireUser(req);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    switch (body.action) {
      case 'calendars':
        return json({ calendars: await listCalendars() });
      case 'events': {
        const from = Date.parse(body.from), to = Date.parse(body.to);
        if (!isFinite(from) || !isFinite(to) || to <= from) return json({ error: 'from/to fehlen' }, 400);
        if (to - from > 120 * 864e5) return json({ error: 'Zeitraum zu groß (max. 120 Tage)' }, 400);
        return json(await listEvents(from, to, body.calendars));
      }
      case 'create':
        return json(await createEvent(body.event || {}));
      case 'update':
        return json(await updateEvent(String(body.href || ''), body.event || {}));
      case 'delete':
        await deleteEvent(String(body.href || ''));
        return json({ ok: true });
      default:
        return json({ error: 'Unbekannte Aktion' }, 400);
    }
  } catch (e) {
    const err = e as Error & { status?: number };
    console.error(err);
    return json({ error: err.message || 'Fehler' }, err.status || 500);
  }
});

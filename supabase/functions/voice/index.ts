// Edge Function "voice": Sätze vom Siri-Kurzbefehl verstehen und eintragen.
// Aufruf: POST https://<projekt>.supabase.co/functions/v1/voice?format=text
//   Header "Authorization: Bearer <VOICE_TOKEN>", Body: {"text": "Mathe Hausaufgabe Seite 42 bis morgen"}
// Antwort: ein Satz zum Vorlesen (format=text) oder JSON {ok, type, reply}.
// Secrets: VOICE_TOKEN (lang & zufällig, NICHT derselbe wie WIDGET_TOKEN), OWNER_USER_ID, optional VOICE_CALENDAR (Name des Kalenders)
import { cors, json, admin, safeEqual } from '../_shared/http.ts';
import { loadCalendar, ownCalendars } from '../_shared/cal-data.ts';
import { TZ, localDate, zonedToUtc, plusDays } from '../../../src/lib/cal-core.js';
import { parseCommand, answerQuery } from '../_shared/parse.js';

type Row = { id: string; data: Record<string, any> };
const env = (k: string) => (Deno.env.get(k) || '').trim();
const hhmm = (ms: number) => new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(ms));

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);
  const asText = url.searchParams.get('format') === 'text';
  const out = (reply: string, status = 200, extra: Record<string, unknown> = {}) => asText
    ? new Response(reply, { status, headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
    : json({ ok: status < 300, reply, ...extra }, status);

  const given = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim() || url.searchParams.get('token') || '';
  const secret = env('VOICE_TOKEN');
  if (secret.length < 16 || !safeEqual(given, secret)) return out('Der Schlüssel stimmt nicht.', 401);
  const owner = env('OWNER_USER_ID');
  if (!owner) return out('Secret OWNER_USER_ID fehlt.', 500);

  let text = url.searchParams.get('text') || '';
  if (req.method === 'POST') {
    const raw = await req.text();
    try { const j = JSON.parse(raw); text = String(j.text ?? j.Text ?? j.input ?? text); } catch { text = raw || text; }
  }
  text = text.trim().slice(0, 500);
  if (!text) return out('Ich habe nichts gehört.', 400);

  const db = admin();
  const load = async (t: string): Promise<Row[]> => {
    let q = db.from(t).select('id,data').eq('user_id', owner).eq('deleted', false);
    if (t === 'docs') q = q.eq('id', 'abi'); // nur die Fächer, nicht alle Fotos und Dokumente
    // Supabase liefert höchstens 1000 Zeilen: die neuesten zuerst
    const { data, error } = await q.order('updated_at', { ascending: false }).limit(1000);
    if (error) throw error;
    return data as Row[];
  };

  try {
    const now = Date.now(), today = localDate(now);
    const [todos, exams, lessons, docs] = await Promise.all(['todos', 'exams', 'lessons', 'docs'].map(load));
    const subj = new Set<string>();
    for (const r of [...todos, ...exams, ...lessons]) if (r.data?.subject) subj.add(r.data.subject);
    for (const s of docs.find(d => d.id === 'abi')?.data?.value?.subs || []) if (s?.name) subj.add(s.name);

    const cmd = parseCommand(text, { today, subjects: [...subj] });
    if (!cmd) return out('Das habe ich nicht verstanden.', 400);
    const d = cmd.data as Record<string, any>;
    const insert = async (table: string, data: Record<string, unknown>, id = crypto.randomUUID() as string) => {
      const { error } = await db.from(table).insert({ user_id: owner, id, data });
      if (error) throw error;
    };

    if (cmd.type === 'todo') await insert('todos', d);
    else if (cmd.type === 'exam') await insert('exams', d);
    else if (cmd.type === 'note') await insert('notes', { title: d.title, body: d.body, pinned: false, edited: new Date().toISOString() });
    else if (cmd.type === 'event') {
      const cals = await ownCalendars(db, owner);
      const want = env('VOICE_CALENDAR').toLowerCase();
      const cal = cals.find(c => want && c.name.toLowerCase() === want) || cals[0];
      let start: string, end: string;
      if (d.allDay) {
        start = d.date; end = plusDays(d.date, 1);
      } else {
        const [y, mo, da] = d.date.split('-').map(Number), [h, mi] = d.time.split(':').map(Number);
        const s = zonedToUtc(y, mo, da, h, mi);
        start = new Date(s).toISOString(); end = new Date(s + 36e5).toISOString();
      }
      await insert('docs', { title: d.title, cal: cal.id, allDay: !!d.allDay, start, end, location: d.location || '', notes: '' }, 'ev_' + crypto.randomUUID());
    } else if (cmd.type === 'query') {
      let events: { time: string; title: string }[] = [];
      try {
        events = (await loadCalendar(db, owner, d.date, d.date)).map(e => ({ time: e.allDay ? '' : hhmm(Date.parse(e.start)), title: e.title }));
      } catch (e) { console.error('Kalender', e); }
      const reply = answerQuery(d as { date: string; about: "all" | "todos" | "exams" }, { today, todos: todos.map(t => t.data), exams: exams.map(e => e.data), events });
      return out(reply, 200, { type: 'query' });
    }
    return out(cmd.reply, 200, { type: cmd.type, item: d });
  } catch (e) {
    console.error(e);
    return out('Fehler: ' + (e as Error).message, 500);
  }
});

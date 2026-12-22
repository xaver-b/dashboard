// Edge Function "summary": schreibgeschützte JSON-Zusammenfassung für Widgets.
// Aufruf: GET https://<projekt>.supabase.co/functions/v1/summary?token=<WIDGET_TOKEN>
//   (oder Header "Authorization: Bearer <WIDGET_TOKEN>")
// Secrets: WIDGET_TOKEN (lang & zufällig), OWNER_USER_ID (deine User-ID aus Supabase → Authentication)
import { cors, json, admin, safeEqual } from '../_shared/http.ts';
import { listEvents, localDate, DEFAULT_TZ } from '../_shared/caldav.ts';

type Row = { id: string; data: Record<string, any> };

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('Zeitüberschreitung')), ms))]);

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'Nur GET' }, 405);

  const url = new URL(req.url);
  const given = url.searchParams.get('token') || (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const secret = Deno.env.get('WIDGET_TOKEN') || '';
  if (secret.length < 16 || !safeEqual(given, secret)) return json({ error: 'Token ungültig' }, 401);
  const owner = Deno.env.get('OWNER_USER_ID');
  if (!owner) return json({ error: 'Secret OWNER_USER_ID fehlt' }, 500);

  const db = admin();
  // Nur laden, was gebraucht wird: Supabase liefert höchstens 1000 Zeilen, sonst fehlten nach ein paar Monaten Haken und To-dos
  const rows = (t: string) => db.from(t).select('id,data').eq('user_id', owner).eq('deleted', false);
  const load = async (q: PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> => {
    const { data, error } = await q;
    if (error) throw error;
    return data as Row[];
  };

  try {
    const now = Date.now(), today = localDate(now, DEFAULT_TZ);
    const [todos, exams, habits, logs, docs] = await Promise.all([
      load(rows('todos').or('data->>done.is.null,data->>done.neq.true')), load(rows('exams').gte('data->>date', today)), load(rows('habits')),
      load(rows('habit_logs').eq('data->>date', today)), load(rows('docs').in('id', ['abi_summary', 'finanzen']))
    ]);
    const doc = (k: string) => docs.find(d => d.id === k)?.data?.value ?? null;

    // Termine (iCloud) – darf scheitern, der Rest kommt trotzdem
    let events: unknown[] = [], calendarError: string | null = null;
    try {
      const r = await withTimeout(listEvents(now - 2 * 3600e3, now + 7 * 864e5), 8000);
      events = r.events.filter(e => (e.allDay ? e.end > today : Date.parse(e.end) > now)).slice(0, 6)
        .map(e => ({ title: e.title, start: e.start, end: e.end, allDay: e.allDay, location: e.location || null }));
    } catch (e) { calendarError = (e as Error).message; }

    const open = todos.map(t => ({ id: t.id, ...t.data }) as Record<string, any>).filter(t => !t.done)
      .sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : 0);
    const catOf = (e: Record<string, any>) => ['klausur', 'test', 'termin'].includes(e.cat) ? e.cat : (['Test', 'Ex', 'Kurzarbeit'].includes(e.kind) ? 'test' : 'klausur');
    const upcoming = exams.map(e => ({ ...e.data }) as Record<string, any>).filter(e => e.date && e.date >= today).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    const nextRaw = upcoming[0] || null;
    const nextExam = nextRaw ? {
      title: catOf(nextRaw) === 'termin' ? (nextRaw.title || nextRaw.subject || 'Schultermin') : `${nextRaw.kind || 'Klausur'} ${nextRaw.subject || ''}`.trim(),
      subject: nextRaw.subject, kind: nextRaw.kind || 'Klausur', cat: catOf(nextRaw), date: nextRaw.date,
      time: nextRaw.time || null, topic: nextRaw.topic || null, inDays: daysBetween(today, nextRaw.date)
    } : null;
    const abi = doc('abi_summary');
    const fin = doc('finanzen');
    let balance: number | null = null;
    if (fin && fin.setup) {
      balance = (+fin.setup.bankStart || 0) + (+fin.setup.cashStart || 0);
      for (const t of fin.tx || []) balance += t.type === 'income' || t.type === 'correction' ? +t.amount : t.type === 'expense' ? -t.amount : 0;
      balance = Math.round(balance * 100) / 100;
    }
    const doneToday = new Set(logs.filter(l => l.data?.date === today && l.data?.done).map(l => l.data.habit));
    const habitList = habits.map(h => ({ id: h.id, ...h.data }) as Record<string, any>).filter(h => !h.archived)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map(h => ({ name: h.name, emoji: h.emoji || '✅', done: doneToday.has(h.id) }));

    return json({
      generatedAt: new Date(now).toISOString(),
      date: today,
      timezone: DEFAULT_TZ,
      events,
      calendarError,
      todos: {
        open: open.length,
        overdue: open.filter(t => t.due && t.due < today).length,
        dueToday: open.filter(t => t.due === today).length,
        items: open.slice(0, 8).map(t => ({ title: t.title, subject: t.subject || null, due: t.due || null, overdue: !!(t.due && t.due < today) }))
      },
      nextExam,
      nextSchool: nextExam,
      grades: abi ? { abiNote: abi.note ?? null, punkte: abi.punkte ?? null, schnittPunkte: abi.schnittPunkte ?? null, vollstaendig: !!abi.complete } : null,
      habits: { done: habitList.filter(h => h.done).length, total: habitList.length, items: habitList },
      finance: balance == null ? null : { balance }
    });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});

// Edge Function "push": Benachrichtigungen aufs iPhone (und andere Geräte), auch wenn die App zu ist.
// Aufruf: jede Minute per Zeitplan (Header x-cron-token) oder aus der App mit deinem Login (Gerät an-/abmelden, Test).
// Welche Nachricht wann kommt, steht in _shared/push-plan.js. Der Absender-Schlüssel entsteht beim ersten Mal von selbst
// und liegt im Supabase-Tresor (vault). Secrets: OWNER_USER_ID, dazu die von "caldav" und "vertretung".
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { cors, json, admin, requireUser } from '../_shared/http.ts';
import { listEvents, zonedToUtc, DEFAULT_TZ } from '../_shared/caldav.ts';
import { aktualisiereVertretungen } from '../_shared/vertretung.ts';
import { sendPush, newVapid, allowedEndpoint, unb64u } from '../_shared/webpush.js';
import { dueNow, morningMsgs, eveningMsg } from '../_shared/push-plan.js';
import { loadNews, audioMsg, dayMsg } from '../_shared/news.js';
import { shiftDay } from '../../../src/lib/fitness.js';

type Msg = { title: string; body: string; url: string; tag: string };
type Sub = { endpoint: string; p256dh: string; auth: string };
const SUBJECT = 'https://xaver-b.github.io/dashboard/';

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new Error('Zeitüberschreitung')), ms); })]).finally(() => clearTimeout(t));
};
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

let vapidCache: { publicKey: string; jwk: JsonWebKey } | null = null;
async function vapid(db: SupabaseClient) {
  if (vapidCache) return vapidCache;
  let v = must(await db.rpc('push_vapid')) as string | null;
  if (!v) v = must(await db.rpc('push_vapid', { neu: JSON.stringify(await newVapid()) })) as string;
  return vapidCache = JSON.parse(v);
}

/** An alle Geräte senden. false = gerade ging es an keines (später noch einmal versuchen) */
async function sendAll(db: SupabaseClient, subs: Sub[], msg: Msg, ttl: number): Promise<boolean> {
  const v = await vapid(db);
  const res = await Promise.all(subs.map(async s => {
    const r = await sendPush(s, msg, v, { subject: SUBJECT, ttl });
    if (r === 'weg') await db.from('push_subs').delete().eq('endpoint', s.endpoint);
    return r;
  }));
  return res.includes('ok') || !res.includes('fehler');
}

function berlin(ms: number) {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(ms)) p[x.type] = x.value;
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
const flat = (rows: { id: string; data: Record<string, unknown> }[]) => rows.map(r => ({ id: r.id, ...r.data }));

async function loadFit(db: SupabaseClient, owner: string, day: string) {
  const base = (cols: string) => db.from('docs').select(cols).eq('user_id', owner).eq('deleted', false);
  // Von den Trainings nur die Eckdaten: Diese Abfrage läuft jede Minute und soll klein bleiben
  const [a, b, c] = await Promise.all([
    base('id,data').like('id', 'fit_v_%'), base('id,data').like('id', 'fit_c_%'),
    base('id,status:data->>status,kind:data->>kind,variant:data->>variant,title:data->>title,time:data->>time,dur:data->dur').like('id', 'fit_log_%').gte('id', 'fit_log_' + shiftDay(day, -35))
  ]);
  // deno-lint-ignore no-explicit-any
  return [...flat(must(a) as any), ...flat(must(b) as any), ...(must(c) as any[])];
}

async function freeDays(day: string) {
  const q = `?countryIsoCode=DE&subdivisionCode=DE-BY&languageIsoCode=DE&validFrom=${day}&validTo=${shiftDay(day, 2)}`;
  // deno-lint-ignore no-explicit-any
  const one = async (n: string): Promise<any[]> => {
    const r = await fetch('https://openholidaysapi.org/' + n + q, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('Ferien: Status ' + r.status);
    return r.json();
  };
  const [s, p] = await Promise.all([one('SchoolHolidays'), one('PublicHolidays')].map(x => x.catch(e => { console.error(e); return []; })));
  return [...s, ...p.filter(h => h.nationwide || (h.subdivisions || []).some((x: { code: string }) => x.code === 'DE-BY'))].map(h => ({ from: h.startDate, to: h.endDate }));
}
async function weather(place: { lat: number; lon: number } | null, day: string) {
  if (!place) return null;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`, { signal: AbortSignal.timeout(8000) });
    const d = (await r.json()).daily, i = d.time.indexOf(day);
    return i < 0 ? null : { code: d.weather_code[i], min: d.temperature_2m_min[i], max: d.temperature_2m_max[i], rain: d.precipitation_probability_max[i] ?? 0 };
  } catch (e) { console.error('Wetter', e); return null; }
}

/** Alles für den Überblick um 7 und den Vertretungsplan um 18 Uhr laden. Fällt ein Teil aus, kommt der Rest trotzdem. */
async function overview(db: SupabaseClient, owner: string, type: string, day: string, fit: unknown[]) {
  const rows = (t: string) => db.from(t).select('id,data').eq('user_id', owner).eq('deleted', false);
  const morning = type === 'morning', [y, m, d] = day.split('-').map(Number);
  const start = zonedToUtc(y, m, d, 0, 0, 0, DEFAULT_TZ);
  const [docs, lessons, free, plan] = await Promise.all([
    rows('docs').in('id', ['settings', 'schedule_times', 'vertretung_kurse', 'vertretungen']).then(must), rows('lessons').then(must), freeDays(day),
    withTimeout(aktualisiereVertretungen(db, owner), 25000).catch(e => { console.error('Vertretungsplan', e); return null; })
  ]);
  // deno-lint-ignore no-explicit-any
  const doc = (k: string): any => (docs as any[]).find(x => x.id === k)?.data?.value ?? null;
  const v = plan || doc('vertretungen');
  const base = { nowMs: Date.now(), lessons: flat(lessons as never), free, times: doc('schedule_times') || [], codes: doc('vertretung_kurse') || [], items: v?.items || [], fetched: v?.fetched || null };
  if (!morning) { const msg = eveningMsg(day, base); return msg ? [msg] : []; }
  let calendarError = false;
  const [todos, exams, events, wx] = await Promise.all([
    rows('todos').or('data->>done.is.null,data->>done.neq.true').lte('data->>due', day).then(must), rows('exams').eq('data->>date', day).then(must),
    withTimeout(listEvents(start, start + 864e5), 15000).then(r => r.events).catch(e => { console.error('Kalender', e); calendarError = true; return []; }),
    weather(doc('settings')?.place || null, day)
  ]);
  return morningMsgs(day, { ...base, fit, todos: flat(todos as never), exams: flat(exams as never), events, weather: wx, calendarError });
}

/** News. Ist noch nichts Frisches da, Fehler werfen: dann versucht es der nächste Lauf noch einmal. */
async function newsMsgs(job: { type: string; last?: boolean }, day: string): Promise<Msg[]> {
  const n = await loadNews(), m = job.type === 'news100' ? audioMsg(n, Date.now()) : dayMsg(n, day, job.last);
  if (!m) throw new Error('noch keine frischen News');
  return [m];
}

async function tick() {
  const owner = Deno.env.get('OWNER_USER_ID')!, db = admin(), now = berlin(Date.now());
  const subs = must(await db.from('push_subs').select('endpoint,p256dh,auth').eq('user_id', owner)) as Sub[];
  if (!subs.length) return;
  const [prefs, todos, fit] = await Promise.all([
    db.from('docs').select('data').eq('user_id', owner).eq('id', 'push_prefs').eq('deleted', false).maybeSingle().then(must),
    db.from('todos').select('id,data').eq('user_id', owner).eq('deleted', false).eq('data->>due', now.day).not('data->>time', 'is', null).then(must),
    loadFit(db, owner, now.day)
  ]);
  // deno-lint-ignore no-explicit-any
  for (const job of dueNow({ now, prefs: (prefs as any)?.data?.value || {}, todos: flat(todos as never), fit } as any) as any[]) {
    // Erst reservieren, dann senden: So kommt jede Nachricht nur einmal, auch wenn sich zwei Läufe überschneiden
    const got = must(await db.from('push_sent').upsert({ user_id: owner, key: job.key }, { onConflict: 'user_id,key', ignoreDuplicates: true }).select('key')) as unknown[];
    if (!got.length) continue;
    let ok = false;
    try {
      const msgs = (job.type === 'msg' ? [job.msg] : job.type.startsWith('news') ? await newsMsgs(job, now.day) : await overview(db, owner, job.type, now.day, fit)) as Msg[];
      ok = true;
      for (const m of msgs) ok = (await sendAll(db, subs, m, job.ttl || 4 * 3600)) && ok;
    } catch (e) { console.error(job.key, e); ok = false; }
    if (!ok) await db.from('push_sent').delete().eq('user_id', owner).eq('key', job.key); // nächste Minute noch einmal
  }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Nur POST' }, 405);
  const owner = Deno.env.get('OWNER_USER_ID');
  if (!owner) return json({ error: 'Secret OWNER_USER_ID fehlt' }, 500);
  const db = admin();

  const cron = req.headers.get('x-cron-token') || '';
  if (cron) {
    const { data } = cron.length >= 32 ? await db.rpc('check_vertretung_token', { t: cron }) : { data: false };
    if (data !== true) return json({ error: 'Kein Zugriff' }, 403);
    const run = tick().catch(e => console.error('push', e));
    // Sofort antworten und im Hintergrund weiterarbeiten: Der Zeitplan wartet nur wenige Sekunden
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(run); else await run;
    return json({ ok: true }, 202);
  }

  try {
    const user = await requireUser(req);
    if (user.id !== owner) return json({ error: 'Kein Zugriff' }, 403);
    const b = await req.json().catch(() => ({}));
    if (b.action === 'key') return json({ key: (await vapid(db)).publicKey });
    if (b.action === 'subscribe') {
      const { endpoint, keys } = b.sub || {};
      let ok = allowedEndpoint(endpoint);
      try { ok = ok && unb64u(keys.p256dh).length === 65 && unb64u(keys.auth).length === 16; } catch { ok = false; }
      if (!ok) return json({ error: 'Dieses Gerät liefert keine gültige Adresse für Mitteilungen' }, 400);
      must(await db.from('push_subs').upsert({ endpoint, user_id: owner, p256dh: keys.p256dh, auth: keys.auth, device: String(b.device || '').slice(0, 60) }, { onConflict: 'endpoint' }));
      return json({ ok: true });
    }
    if (b.action === 'unsubscribe') { must(await db.from('push_subs').delete().eq('user_id', owner).eq('endpoint', String(b.endpoint || ''))); return json({ ok: true }); }
    if (b.action === 'test') {
      const subs = must(await db.from('push_subs').select('endpoint,p256dh,auth').eq('user_id', owner).eq('endpoint', String(b.endpoint || ''))) as Sub[];
      if (!subs.length) return json({ error: 'Dieses Gerät ist nicht angemeldet. Schalte die Mitteilungen aus und wieder ein.' }, 404);
      const r = await sendPush(subs[0], { title: 'Es klappt!', body: 'So sehen die Mitteilungen vom Dashboard aus.', url: '#/einstellungen', tag: 'test' }, await vapid(db), { subject: SUBJECT, ttl: 600 });
      return r === 'ok' ? json({ ok: true }) : json({ error: 'Der Mitteilungsdienst hat abgelehnt. Schalte die Mitteilungen aus und wieder ein.' }, 502);
    }
    return json({ error: 'Unbekannte Aktion' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, (e as { status?: number }).status || 500);
  }
});

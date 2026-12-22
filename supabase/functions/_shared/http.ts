import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};
export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

const serviceKey = () => Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY') || '';
export const admin = (): SupabaseClient => createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });

/** Prüft den Login (JWT) aus dem Authorization-Header. Nur der Besitzer darf: Ein fremdes Konto im selben Projekt
 *  käme sonst über die Funktion an den iCloud-Kalender. Dafür muss OWNER_USER_ID (oder OWNER_EMAIL) gesetzt sein. */
export async function requireUser(req: Request) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) throw Object.assign(new Error('Nicht angemeldet'), { status: 401 });
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) throw Object.assign(new Error('Login ungültig'), { status: 401 });
  const ownerId = Deno.env.get('OWNER_USER_ID'), owner = Deno.env.get('OWNER_EMAIL');
  if (!ownerId && !owner) throw Object.assign(new Error('Secret OWNER_USER_ID fehlt'), { status: 500 });
  if ((ownerId && data.user.id !== ownerId) || (owner && data.user.email?.toLowerCase() !== owner.toLowerCase())) throw Object.assign(new Error('Kein Zugriff'), { status: 403 });
  return data.user;
}

/** Vergleich in konstanter Zeit (gegen Timing-Angriffe auf den Widget-Token) */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

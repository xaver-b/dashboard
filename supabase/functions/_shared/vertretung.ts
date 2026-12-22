// Vertretungsplan holen und in deinen Daten ablegen (Tabelle docs, Schlüssel "vertretungen").
// Benutzt von den Funktionen "vertretung" (Knopf und Zeitplan) und "push" (kurz vor der Benachrichtigung).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { holeVertretungen, type Eintrag } from './infoportal.ts';

export type Plan = { fetched: string; items: Eintrag[]; mitteilungen: string[]; codes: string[] };

export async function aktualisiereVertretungen(db: SupabaseClient, owner: string): Promise<Plan> {
  const email = Deno.env.get('INFOPORTAL_EMAIL') || '', pass = Deno.env.get('INFOPORTAL_PASSWORD') || '';
  if (!email || !pass) throw Object.assign(new Error('Secrets INFOPORTAL_EMAIL und INFOPORTAL_PASSWORD fehlen noch (Supabase → Edge Functions → Secrets)'), { status: 500 });
  const r = await holeVertretungen(email, pass);
  // Kurskürzel sammeln (für die Auswahl „Meine Kurse“), damit die Liste mit der Zeit vollständig wird
  const { data: old } = await db.from('docs').select('data').eq('user_id', owner).eq('id', 'vertretungen').maybeSingle();
  const codes = new Set<string>(Array.isArray(old?.data?.value?.codes) ? old.data.value.codes : []);
  for (const e of r.items) { if (e.uf) codes.add(e.uf); if (e.vuf) codes.add(e.vuf); }
  const value = { fetched: new Date().toISOString(), items: r.items, mitteilungen: r.mitteilungen, codes: [...codes].sort().slice(0, 400) };
  const { error } = await db.from('docs').upsert({ user_id: owner, id: 'vertretungen', data: { value }, deleted: false }, { onConflict: 'user_id,id' });
  if (error) throw new Error('Speichern fehlgeschlagen: ' + error.message);
  return value;
}

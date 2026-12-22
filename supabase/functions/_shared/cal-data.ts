// Der eigene Kalender auf dem Server: liest Termine, Geburtstage, Formel 1 und Kalender per Link aus der Tabelle "docs".
// Die Logik (Wiederholungen usw.) ist dieselbe wie in der App: src/lib/cal-core.js
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { DEFAULT_CALS, eventsFromDocs } from '../../../src/lib/cal-core.js';

export interface CalEvent { id: string; title: string; calendar: string; allDay: boolean; start: string; end: string; location: string; notes: string }

/** Alle Termine der Tage from bis to (inklusive), ohne Klausuren und Ferien */
export async function loadCalendar(db: SupabaseClient, owner: string, from: string, to: string): Promise<CalEvent[]> {
  const docs: unknown[] = [];
  for (let at = 0; ; at += 1000) { // Supabase liefert höchstens 1000 Zeilen auf einmal
    const { data, error } = await db.from('docs').select('id,data').eq('user_id', owner).eq('deleted', false)
      .or('id.like.ev_*,id.like.bd_*,id.like.sub_*,id.like.subd_*,id.in.(cal_prefs,f1_data)').order('id').range(at, at + 999);
    if (error) throw new Error(error.message);
    docs.push(...data.map(r => ({ id: r.id, ...r.data })));
    if (data.length < 1000) break;
  }
  return eventsFromDocs(docs as never, from, to) as CalEvent[];
}
export async function ownCalendars(db: SupabaseClient, owner: string): Promise<{ id: string; name: string }[]> {
  const { data } = await db.from('docs').select('data').eq('user_id', owner).eq('id', 'cal_list').eq('deleted', false).maybeSingle();
  const l = data?.data?.value;
  return Array.isArray(l) && l.length ? l : DEFAULT_CALS;
}

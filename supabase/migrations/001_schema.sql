-- =====================================================================
--  Dashboard – Datenbank-Schema
--  In Supabase: SQL Editor → New query → alles einfügen → "Run"
--  Man kann das Skript gefahrlos mehrmals ausführen.
-- =====================================================================

-- Setzt updated_at bei jeder Änderung auf die Serverzeit (für den Sync)
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['docs','todos','lessons','exams','notes','habits','habit_logs','journal'] loop
    execute format($f$
      create table if not exists public.%1$I (
        user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
        id         text not null,
        data       jsonb not null default '{}'::jsonb,
        deleted    boolean not null default false,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        primary key (user_id, id)
      );
      create index if not exists %1$s_sync_idx on public.%1$I (user_id, updated_at);
      alter table public.%1$I enable row level security;
      alter table public.%1$I force row level security;
      drop trigger if exists %1$s_touch on public.%1$I;
      create trigger %1$s_touch before insert or update on public.%1$I
        for each row execute function public.touch_updated_at();
      drop policy if exists "eigene Daten lesen" on public.%1$I;
      drop policy if exists "eigene Daten anlegen" on public.%1$I;
      drop policy if exists "eigene Daten ändern" on public.%1$I;
      drop policy if exists "eigene Daten löschen" on public.%1$I;
      create policy "eigene Daten lesen"   on public.%1$I for select to authenticated using ((select auth.uid()) = user_id);
      create policy "eigene Daten anlegen" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id);
      create policy "eigene Daten ändern"  on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
      create policy "eigene Daten löschen" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id);
      revoke all on public.%1$I from anon;
      grant select, insert, update, delete on public.%1$I to authenticated;
    $f$, t);
  end loop;
end $$;

-- Kontrolle: Diese Abfrage sollte 8 Zeilen mit rowsecurity = true zeigen
select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename in ('docs','todos','lessons','exams','notes','habits','habit_logs','journal');

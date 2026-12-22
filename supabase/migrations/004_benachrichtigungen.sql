-- Benachrichtigungen (Edge Function "push"). Beide Tabellen sind nur für den Server da: RLS an, keine Regel, keine Rechte für die App.
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  device text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.push_sent (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_subs enable row level security;
alter table public.push_sent enable row level security;
revoke all on public.push_subs, public.push_sent from anon, authenticated;
grant select, insert, update, delete on public.push_subs, public.push_sent to service_role;

-- Absender-Schlüssel im Tresor (vault): lesen; beim ersten Mal den übergebenen neuen speichern. Nur für den Server.
create or replace function public.push_vapid(neu text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  perform pg_advisory_xact_lock(hashtext('push_vapid'));
  select decrypted_secret into v from vault.decrypted_secrets where name = 'push_vapid';
  if v is null and neu is not null then
    perform vault.create_secret(neu, 'push_vapid');
    v := neu;
  end if;
  return v;
end $$;
revoke all on function public.push_vapid(text) from public, anon, authenticated;
grant execute on function public.push_vapid(text) to service_role;

-- Jede Minute nachsehen, ob etwas dran ist. Die Uhrzeit rechnet die Funktion selbst in deutsche Zeit um (Sommer/Winter).
-- Benutzt denselben geheimen Token wie der Vertretungsplan (002). Ohne angemeldetes Gerät wird nichts aufgerufen.
select cron.schedule('push-jede-minute', '* * * * *', $$
  select net.http_post(
    url := 'https://byfpgweisrjnhxixupkk.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'vertretung_token' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 15000)
  where exists (select 1 from public.push_subs);
$$);

-- Technische Protokolle klein halten: Versandliste nach 60 Tagen, Zeitplan-Protokoll dieser Aufgabe nach 3 Tagen
select cron.schedule('push-aufraeumen', '20 2 * * *', $$
  delete from public.push_sent where sent_at < now() - interval '60 days';
  delete from cron.job_run_details where end_time < now() - interval '3 days'
    and jobid in (select jobid from cron.job where jobname = 'push-jede-minute');
$$);

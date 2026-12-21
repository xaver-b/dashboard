-- Täglicher Abruf des Vertretungsplans (Edge Function "vertretung").
-- Der geheime Token steht NICHT hier, sondern im Supabase-Tresor (vault) unter dem Namen "vertretung_token"
-- Die Edge Function fragt ihn über check_vertretung_token() ab (nur für den Server-Schlüssel erlaubt).
--   select vault.create_secret('<langer-zufälliger-Token>', 'vertretung_token');
-- Zeiten in UTC: 05:45 = 6:45 Uhr im Winter (7:45 im Sommer); So–Do abends für den nächsten Schultag.

create or replace function public.check_vertretung_token(t text) returns boolean
language sql security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'vertretung_token' and decrypted_secret = t);
$$;
revoke all on function public.check_vertretung_token(text) from public, anon, authenticated;
grant execute on function public.check_vertretung_token(text) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('vertretung-morgens', 'vertretung-abends');
exception when others then null;
end $$;

select cron.schedule('vertretung-morgens', '45 5 * * 1-5', $$
  select net.http_post(
    url := 'https://byfpgweisrjnhxixupkk.supabase.co/functions/v1/vertretung',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'vertretung_token' limit 1)),
    body := '{}'::jsonb);
$$);

select cron.schedule('vertretung-abends', '0 16 * * 0-4', $$
  select net.http_post(
    url := 'https://byfpgweisrjnhxixupkk.supabase.co/functions/v1/vertretung',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'vertretung_token' limit 1)),
    body := '{}'::jsonb);
$$);

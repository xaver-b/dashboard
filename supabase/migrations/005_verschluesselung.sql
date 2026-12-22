-- Schutz für die Verschlüsselung (src/lib/crypt.js): Sobald sie eingerichtet ist (Dokument "crypt"), nimmt die Datenbank
-- private Einträge nur noch verschlüsselt an. So kann auch eine alte App-Version auf einem anderen Gerät nichts Lesbares hochladen
-- und nichts Verschlüsseltes mit leeren Daten überschreiben. Man kann das Skript gefahrlos mehrmals ausführen.
create or replace function public.require_encrypted() returns trigger
language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(new.data -> 'enc') = 'string' and jsonb_typeof(new.data -> 'kid') = 'string' then return new; end if;
  if tg_table_name = 'docs' then
    if new.id = 'crypt' then
      if new.deleted then raise exception 'Der Schlüssel darf nicht gelöscht werden'; end if;
      return new;
    end if;
    if new.id !~ '^(finanzen$|journal_questions$|note_folders$|cal_|ev_|bd_|sub_|subd_|zk_)' then return new; end if;
  end if;
  if exists (select 1 from public.docs d where d.user_id = new.user_id and d.id = 'crypt') then
    raise exception 'Dieser Bereich ist verschlüsselt. Bitte öffne die App neu, damit sie sich aktualisiert.';
  end if;
  return new;
end $$;
revoke all on function public.require_encrypted() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['docs', 'notes', 'journal', 'exams'] loop
    execute format('drop trigger if exists %1$s_encrypted on public.%1$I', t);
    execute format('create trigger %1$s_encrypted before insert or update on public.%1$I for each row execute function public.require_encrypted()', t);
  end loop;
end $$;

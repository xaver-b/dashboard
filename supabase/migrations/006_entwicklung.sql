-- Privater Foto-Speicher für Zukunft → Entwicklung. Die Dateien sind schon auf dem Gerät verschlüsselt (src/lib/face.js),
-- der Server sieht nur unlesbare Daten unter zufälligen Namen. Jeder kommt nur an seinen eigenen Ordner.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('entwicklung', 'entwicklung', false, 1048576, array['application/octet-stream'])
on conflict (id) do nothing;

create policy "entwicklung lesen" on storage.objects for select to authenticated
  using (bucket_id = 'entwicklung' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "entwicklung anlegen" on storage.objects for insert to authenticated
  with check (bucket_id = 'entwicklung' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "entwicklung aendern" on storage.objects for update to authenticated
  using (bucket_id = 'entwicklung' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'entwicklung' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "entwicklung loeschen" on storage.objects for delete to authenticated
  using (bucket_id = 'entwicklung' and (storage.foldername(name))[1] = (select auth.uid())::text);

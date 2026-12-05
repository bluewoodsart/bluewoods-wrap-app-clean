insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bwb-podcast-brand', 'bwb-podcast-brand', false, 5242880,
  array['image/webp','image/png','image/jpeg']);

create policy "Podcast owners read studio brand assets" on storage.objects
  for select to authenticated using (bucket_id = 'bwb-podcast-brand' and (select bwb_private.is_podcast_owner()));
create policy "Podcast owners add studio brand assets" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'bwb-podcast-brand' and (select bwb_private.is_podcast_owner())
    and name ~ '^shows/[a-z0-9-]{1,64}/(banner|cover|logo)$'
  );
create policy "Podcast owners replace studio brand assets" on storage.objects
  for update to authenticated using (bucket_id = 'bwb-podcast-brand' and (select bwb_private.is_podcast_owner()))
  with check (
    bucket_id = 'bwb-podcast-brand' and (select bwb_private.is_podcast_owner())
    and name ~ '^shows/[a-z0-9-]{1,64}/(banner|cover|logo)$'
  );

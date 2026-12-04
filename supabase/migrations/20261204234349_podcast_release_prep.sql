-- Deliberately separate finished exports from raw, private story submissions.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bwb-podcast-final', 'bwb-podcast-final', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do nothing;

create policy "Podcast owners read finished videos"
  on storage.objects for select to authenticated
  using (bucket_id = 'bwb-podcast-final' and (select bwb_private.is_podcast_owner()));

create policy "Podcast owners add finished videos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'bwb-podcast-final'
    and (select bwb_private.is_podcast_owner())
    and (storage.foldername(name))[1] = 'episodes'
    and array_length(storage.foldername(name), 1) = 2
    and exists (select 1 from public.bwb_podcast_ideas i where i.id::text = (storage.foldername(name))[2])
    and lower(storage.extension(name)) in ('mp4', 'webm', 'mov'));

create table public.bwb_podcast_release_prep (
  idea_id uuid primary key references public.bwb_podcast_ideas(id) on delete cascade,
  selected_path text check (
    selected_path is null or (
      split_part(selected_path, '/', 1) = 'episodes'
      and split_part(selected_path, '/', 2) = idea_id::text
      and split_part(selected_path, '/', 3) ~ '^[a-f0-9-]{36}-[a-z0-9_-]{1,80}[.](mp4|webm|mov)$'
      and selected_path = 'episodes/' || idea_id::text || '/' || split_part(selected_path, '/', 3)
    )
  ),
  youtube_id text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  check (youtube_id is null or selected_path is not null)
);

alter table public.bwb_podcast_release_prep enable row level security;
revoke all on public.bwb_podcast_release_prep from public, anon, authenticated;
grant select, insert, update on public.bwb_podcast_release_prep to authenticated;

create policy "Podcast owners read release prep" on public.bwb_podcast_release_prep
  for select to authenticated using ((select bwb_private.is_podcast_owner()));
create policy "Podcast owners create release prep" on public.bwb_podcast_release_prep
  for insert to authenticated with check ((select bwb_private.is_podcast_owner())
    and (selected_path is null or exists (
      select 1 from storage.objects o where o.bucket_id = 'bwb-podcast-final' and o.name = selected_path
    )));
create policy "Podcast owners update release prep" on public.bwb_podcast_release_prep
  for update to authenticated using ((select bwb_private.is_podcast_owner()))
  with check ((select bwb_private.is_podcast_owner())
    and (selected_path is null or exists (
      select 1 from storage.objects o where o.bucket_id = 'bwb-podcast-final' and o.name = selected_path
    )));

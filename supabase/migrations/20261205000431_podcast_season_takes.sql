alter table public.bwb_podcast_ideas
  add column season_year smallint,
  add column season_quarter smallint,
  add constraint bwb_podcast_ideas_season_valid check (
    (season_year is null and season_quarter is null)
    or (season_year is not null and season_quarter is not null
      and season_year between 2020 and 2100 and season_quarter between 1 and 4)
  );

create table public.bwb_podcast_season_plans (
  show_key text not null check (show_key ~ '^[a-z0-9-]{1,64}$'),
  season_year smallint not null check (season_year between 2020 and 2100),
  season_quarter smallint not null check (season_quarter between 1 and 4),
  episode_goal smallint not null check (episode_goal between 1 and 30),
  primary key (show_key, season_year, season_quarter)
);
alter table public.bwb_podcast_season_plans enable row level security;
revoke all on public.bwb_podcast_season_plans from public, anon, authenticated;
grant select, insert, update on public.bwb_podcast_season_plans to authenticated;
create policy "Podcast owners manage season plans" on public.bwb_podcast_season_plans
  for all to authenticated using ((select bwb_private.is_podcast_owner()))
  with check ((select bwb_private.is_podcast_owner()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bwb-podcast-takes', 'bwb-podcast-takes', false, 52428800,
  array['audio/mp4','audio/webm','audio/ogg','audio/mpeg','audio/wav','video/mp4','video/webm','video/quicktime']);

create policy "Podcast owners read raw takes" on storage.objects for select to authenticated
  using (bucket_id = 'bwb-podcast-takes' and (select bwb_private.is_podcast_owner()));
create policy "Podcast owners add raw takes" on storage.objects for insert to authenticated
  with check (bucket_id = 'bwb-podcast-takes' and (select bwb_private.is_podcast_owner())
    and array_length(storage.foldername(name), 1) = 2 and (storage.foldername(name))[1] = 'episodes'
    and exists (select 1 from public.bwb_podcast_ideas i where i.id::text = (storage.foldername(name))[2])
    and lower(storage.extension(name)) in ('mp4','m4a','webm','ogg','mov','mp3','wav'));

create table public.bwb_podcast_takes (
  id uuid primary key,
  idea_id uuid not null references public.bwb_podcast_ideas(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  kind text not null check (kind in ('audio','video')),
  is_test boolean not null default true,
  path text not null unique check (
    path = 'episodes/' || idea_id::text || '/' || id::text || '.' || split_part(path,'.',2)
      and ((kind = 'video' and split_part(path,'.',2) in ('mp4','webm','mov'))
        or (kind = 'audio' and split_part(path,'.',2) in ('m4a','webm','ogg','mp3','wav')))
  ),
  created_at timestamptz not null default now()
);
create index bwb_podcast_takes_episode_lookup on public.bwb_podcast_takes (idea_id, created_at desc);
alter table public.bwb_podcast_takes enable row level security;
revoke all on public.bwb_podcast_takes from public, anon, authenticated;
grant select, insert on public.bwb_podcast_takes to authenticated;
create policy "Podcast owners read named takes" on public.bwb_podcast_takes
  for select to authenticated using ((select bwb_private.is_podcast_owner()));
create policy "Podcast owners save named takes" on public.bwb_podcast_takes
  for insert to authenticated with check ((select bwb_private.is_podcast_owner())
    and exists (select 1 from storage.objects o where o.bucket_id = 'bwb-podcast-takes' and o.name = path));


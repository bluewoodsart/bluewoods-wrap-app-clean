-- Add destination-specific artwork without making the private bucket public.
alter policy "Podcast owners add studio brand assets" on storage.objects
  with check (
    bucket_id = 'bwb-podcast-brand' and (select bwb_private.is_podcast_owner())
    and name ~ '^shows/[a-z0-9-]{1,64}/(banner|cover|logo|website|youtube|facebook|instagram|tiktok|linkedin|x)$'
  );
alter policy "Podcast owners replace studio brand assets" on storage.objects
  with check (
    bucket_id = 'bwb-podcast-brand' and (select bwb_private.is_podcast_owner())
    and name ~ '^shows/[a-z0-9-]{1,64}/(banner|cover|logo|website|youtube|facebook|instagram|tiktok|linkedin|x)$'
  );
create table public.bwb_podcast_show_setup (
  show_key text primary key check (show_key ~ '^[a-z0-9-]{1,64}$'),
  is_custom boolean not null default false,
  show_name text not null check (length(btrim(show_name)) between 1 and 120),
  premise text not null check (length(btrim(premise)) between 1 and 1600),
  website_url text check (length(website_url) <= 400),
  youtube_url text check (length(youtube_url) <= 400),
  social_links jsonb not null default '{}'::jsonb
    check (jsonb_typeof(social_links) = 'object' and length(social_links::text) <= 4000),
  header_slot text check (header_slot in ('banner','website','youtube','facebook','instagram','tiktok','linkedin','x')),
  studio_opened boolean not null default false,
  first_season_date date check (first_season_date between date '2020-01-01' and date '2100-12-31'),
  updated_at timestamptz not null default now(),
  check (is_custom = (show_key ~ '^show-[a-f0-9]{32}$'))
);
alter table public.bwb_podcast_show_setup enable row level security;
revoke all on public.bwb_podcast_show_setup from public, anon, authenticated;
grant select, insert, update on public.bwb_podcast_show_setup to authenticated;
create policy "Podcast owners manage show setup" on public.bwb_podcast_show_setup
  for all to authenticated using ((select bwb_private.is_podcast_owner()))
  with check ((select bwb_private.is_podcast_owner()));
alter table public.bwb_podcast_season_plans
  add column start_date date,
  add constraint bwb_podcast_season_start_matches_quarter check (
    start_date is null or (extract(year from start_date) = season_year and extract(quarter from start_date) = season_quarter)
  );

create function bwb_private.require_podcast_starter_asset()
returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  if new.is_custom and new.studio_opened and not exists (
    select 1 from storage.objects
    where bucket_id = 'bwb-podcast-brand'
      and name = any(array(
        select 'shows/' || new.show_key || '/' || slot
        from unnest(array['logo','banner','website','youtube','facebook','instagram','tiktok','linkedin','x']) as slots(slot)
      ))
  ) then
    raise exception 'Save a podcast logo or header before opening the studio.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function bwb_private.require_podcast_starter_asset() from public, anon, authenticated;
create trigger require_podcast_starter_asset before insert or update of studio_opened, is_custom, show_key
  on public.bwb_podcast_show_setup for each row execute function bwb_private.require_podcast_starter_asset();
-- Link private story submissions by identifier without copying media or consent.
-- A composite key makes cross-show references impossible, even after a show-key edit.
alter table public.bwb_podcast_ideas
  add constraint bwb_podcast_ideas_id_show_key_unique unique (id, show_key);

create table public.bwb_podcast_genx_story_links (
  story_id uuid primary key references public.genx_story_submissions(id) on delete cascade,
  episode_id uuid not null,
  show_key text not null default 'genx-yurstory' check (show_key = 'genx-yurstory'),
  constraint bwb_podcast_genx_story_links_episode_fkey
    foreign key (episode_id, show_key) references public.bwb_podcast_ideas(id, show_key) on delete cascade
);
create index bwb_podcast_genx_story_links_episode_id_idx
  on public.bwb_podcast_genx_story_links (episode_id);

alter table public.bwb_podcast_genx_story_links enable row level security;
revoke all on public.bwb_podcast_genx_story_links from public, anon, authenticated;
grant select, insert, update, delete on public.bwb_podcast_genx_story_links to authenticated;
create policy "Podcast owners manage private GenX story links"
  on public.bwb_podcast_genx_story_links for all to authenticated
  using ((select bwb_private.is_podcast_owner()))
  with check ((select bwb_private.is_podcast_owner()));

alter table public.bwb_podcast_season_plans
  drop constraint bwb_podcast_season_plans_episode_goal_check,
  add constraint bwb_podcast_season_plans_episode_goal_check check (episode_goal between 1 and 100);

alter table public.bwb_podcast_ideas
  add column season_slot smallint,
  add constraint bwb_podcast_ideas_season_slot_valid check (
    season_slot is null or (season_slot between 1 and 100 and show_key is not null
      and season_year is not null and season_quarter is not null)
  );
create unique index bwb_podcast_ideas_show_season_slot
  on public.bwb_podcast_ideas(show_key, season_year, season_quarter, season_slot)
  where season_slot is not null;

create table public.bwb_podcast_episode_prep (
  idea_id uuid primary key references public.bwb_podcast_ideas(id) on delete cascade,
  video_notes text not null default '' check (length(video_notes) <= 4000),
  script_notes text not null default '' check (length(script_notes) <= 30000),
  guest_names text not null default '' check (length(guest_names) <= 4000),
  outreach_notes text not null default '' check (length(outreach_notes) <= 8000),
  video_done boolean not null default false,
  script_done boolean not null default false,
  guests_done boolean not null default false,
  outreach_done boolean not null default false
);
alter table public.bwb_podcast_episode_prep enable row level security;
revoke all on public.bwb_podcast_episode_prep from public, anon, authenticated;
grant select, insert, update on public.bwb_podcast_episode_prep to authenticated;
create policy "Podcast owners manage episode prep" on public.bwb_podcast_episode_prep
 for all to authenticated using ((select bwb_private.is_podcast_owner()))
 with check ((select bwb_private.is_podcast_owner()));

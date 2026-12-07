create table public.bwb_bingo_song_drafts (
  id uuid primary key,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 160),
  artist text not null default '' check (char_length(artist) <= 160),
  audio_path text not null unique,
  source_note text not null default '' check (char_length(source_note) <= 500),
  rights_confirmed boolean not null check (rights_confirmed),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint bwb_bingo_song_drafts_path_check check (
    audio_path in (created_by::text || '/' || id::text || '.mp3',
      created_by::text || '/' || id::text || '.wav',
      created_by::text || '/' || id::text || '.m4a')
  )
);
alter table public.bwb_bingo_song_drafts enable row level security;
revoke all on public.bwb_bingo_song_drafts from public, anon, authenticated;
grant select, insert on public.bwb_bingo_song_drafts to authenticated;
create policy "BWB owners read song drafts" on public.bwb_bingo_song_drafts
  for select to authenticated using ((select bwb_private.is_podcast_owner()));
create policy "BWB owners save song drafts" on public.bwb_bingo_song_drafts
  for insert to authenticated with check (
    (select bwb_private.is_podcast_owner()) and created_by = (select auth.uid())
  );

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('bwb-bingo-private-audio', 'bwb-bingo-private-audio', false, 26214400,
  array['audio/mpeg', 'audio/wav', 'audio/mp4']);

create policy "BWB owners read private bingo audio" on storage.objects
  for select to authenticated using (
    bucket_id = 'bwb-bingo-private-audio' and (select bwb_private.is_podcast_owner())
  );
create policy "BWB owners upload private bingo audio" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'bwb-bingo-private-audio'
    and (select bwb_private.is_podcast_owner())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(mp3|wav|m4a)$'
  );

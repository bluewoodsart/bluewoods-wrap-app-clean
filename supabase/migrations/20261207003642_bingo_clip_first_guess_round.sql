-- Preserve existing files and rows. An unknown answer is stored as an empty title.
alter table public.bwb_bingo_song_drafts
  drop constraint bwb_bingo_song_drafts_title_check,
  add constraint bwb_bingo_song_drafts_title_check
    check (title = btrim(title) and char_length(title) <= 160),
  drop constraint bwb_bingo_song_drafts_path_check,
  add constraint bwb_bingo_song_drafts_path_check check (
    audio_path in (created_by::text || '/' || id::text || '.mp3',
      created_by::text || '/' || id::text || '.wav',
      created_by::text || '/' || id::text || '.m4a',
      created_by::text || '/' || id::text || '.webm',
      created_by::text || '/' || id::text || '.ogg')
  );
alter table public.bwb_bingo_song_drafts alter column title set default '';
grant update (title, artist) on public.bwb_bingo_song_drafts to authenticated;
create policy "BWB owners edit song answers" on public.bwb_bingo_song_drafts
  for update to authenticated using ((select bwb_private.is_podcast_owner()))
  with check ((select bwb_private.is_podcast_owner()));

update storage.buckets
set allowed_mime_types = array['audio/mpeg','audio/wav','audio/mp4','audio/webm','audio/ogg']
where id = 'bwb-bingo-private-audio' and public = false;
alter policy "BWB owners upload private bingo audio" on storage.objects with check (
  bucket_id = 'bwb-bingo-private-audio'
  and (select bwb_private.is_podcast_owner())
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](mp3|wav|m4a|webm|ogg)$'
);

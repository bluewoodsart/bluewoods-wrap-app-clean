-- Add the hero story doorway to the isolated GenX owner preview only.
alter table public.genx_story_submission_preview
 add column story_doorway text not null default 'general',
 add column hero_name text,
 add constraint genx_preview_story_doorway_check check (
  (story_doorway = 'general' and hero_name is null)
  or (story_doorway = 'hero' and hero_name is not null and char_length(trim(hero_name)) between 1 and 140)
 );
grant insert (story_doorway,hero_name) on public.genx_story_submission_preview to anon,authenticated;

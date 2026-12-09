-- Server-only ledger for one deliberately submitted Facebook draft per finished asset.
create table public.bwb_podcast_facebook_drafts (
  idea_id uuid not null references public.bwb_podcast_ideas(id) on delete restrict,
  file_path text not null,
  requested_by uuid not null,
  page_id text not null,
  state text not null default 'starting' check (state in ('starting','uploading','finishing','draft_submitted','needs_review')),
  video_id text,
  post_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (idea_id, file_path),
  check (length(file_path) <= 180),
  check (page_id ~ '^[0-9]+$'),
  check (video_id is null or video_id ~ '^[0-9]+$'),
  check (post_id is null or post_id ~ '^[0-9]+$')
);
alter table public.bwb_podcast_facebook_drafts enable row level security;
revoke all on public.bwb_podcast_facebook_drafts from public, anon, authenticated;
grant select, insert, update on public.bwb_podcast_facebook_drafts to service_role;

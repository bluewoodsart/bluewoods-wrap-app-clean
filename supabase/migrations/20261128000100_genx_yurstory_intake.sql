-- GenX YurStory public intake. Apply in the same Supabase project used by the BWB app.
-- Public visitors can submit only; they cannot read personal details.
create table if not exists public.genx_story_submissions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  email text not null check (char_length(trim(email)) between 3 and 254),
  title text not null check (char_length(trim(title)) between 1 and 140),
  story text not null check (char_length(trim(story)) between 40 and 8000),
  allow_contact boolean not null default false check (allow_contact),
  subscribe_newsletter boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','declined','featured')),
  created_at timestamptz not null default now()
);
create table if not exists public.genx_email_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(trim(email)) between 3 and 254),
  source text not null default 'genx-yurstory-landing',
  created_at timestamptz not null default now()
);
create unique index if not exists genx_email_subscribers_email_lower_idx on public.genx_email_subscribers (lower(email));
alter table public.genx_story_submissions enable row level security;
alter table public.genx_email_subscribers enable row level security;
revoke all on public.genx_story_submissions from anon, authenticated;
revoke all on public.genx_email_subscribers from anon, authenticated;
grant insert on public.genx_story_submissions to anon, authenticated;
grant insert on public.genx_email_subscribers to anon, authenticated;
drop policy if exists genx_story_public_insert on public.genx_story_submissions;
create policy genx_story_public_insert on public.genx_story_submissions
  for insert to anon, authenticated with check (status = 'pending' and allow_contact = true);
drop policy if exists genx_newsletter_public_insert on public.genx_email_subscribers;
create policy genx_newsletter_public_insert on public.genx_email_subscribers
  for insert to anon, authenticated with check (source = 'genx-yurstory-landing');
-- Weekly voting deliberately not enabled here. Before enabling:
-- create moderated public story excerpts, voter verification, one-vote-per-round
-- enforcement on the server, and admin controls to open/close each round.
-- Add bot protection / rate limits to the intake endpoint prior to public launch.

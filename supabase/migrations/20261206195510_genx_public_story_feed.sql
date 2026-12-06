-- The feed never reads private submission content. Owner-written, share-cleared copies only.
create table public.genx_feed_stories (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.genx_story_submissions(id) on delete cascade,
  public_title text not null check (char_length(btrim(public_title)) between 1 and 120),
  public_body text not null check (char_length(btrim(public_body)) between 1 and 1800),
  public_media_url text check (public_media_url is null or (
    char_length(public_media_url) <= 300 and public_media_url ~ '^https://(www[.])?(youtube[.]com/(watch[?]v=|shorts/)|youtu[.]be/)[A-Za-z0-9_-]{11}$')),
  published boolean not null default false,
  published_at timestamptz not null default now()
);
create table public.genx_feed_votes (
  story_id uuid not null references public.genx_feed_stories(id) on delete cascade,
  voter_key text not null,
  primary key (story_id, voter_key)
);
create table public.genx_feed_comments (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.genx_feed_stories(id) on delete cascade,
  visitor_key text not null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 48),
  body text not null check (char_length(btrim(body)) between 1 and 600),
  status text not null default 'pending' check (status in ('pending','approved','hidden')),
  created_at timestamptz not null default now()
);
create index genx_feed_comments_story_status on public.genx_feed_comments(story_id,status,created_at);
create index genx_feed_comments_visitor_date on public.genx_feed_comments(visitor_key,created_at);
alter table public.genx_feed_stories enable row level security;
alter table public.genx_feed_votes enable row level security;
alter table public.genx_feed_comments enable row level security;
revoke all on public.genx_feed_stories,public.genx_feed_votes,public.genx_feed_comments from public,anon,authenticated;
grant select,insert,update on public.genx_feed_stories to authenticated;
grant select (id,story_id,display_name,body,status,created_at),update (status) on public.genx_feed_comments to authenticated;
create policy genx_feed_owner_stories on public.genx_feed_stories for all to authenticated
  using ((select bwb_private.is_podcast_owner())) with check ((select bwb_private.is_podcast_owner()));
create policy genx_feed_owner_reads_comments on public.genx_feed_comments for select to authenticated
  using ((select bwb_private.is_podcast_owner()));
create policy genx_feed_owner_moderates_comments on public.genx_feed_comments for update to authenticated
  using ((select bwb_private.is_podcast_owner())) with check ((select bwb_private.is_podcast_owner()));

create function public.read_genx_feed(p_sort text default 'top', p_offset integer default 0, p_token text default null)
returns table(id uuid, title text, body text, media_url text, published_at timestamptz, votes bigint, comments bigint, voted boolean)
language sql stable security definer set search_path = ''
as $$
  select f.id,f.public_title,f.public_body,f.public_media_url,f.published_at,
    (select count(*) from public.genx_feed_votes v where v.story_id=f.id) as votes,
    (select count(*) from public.genx_feed_comments c where c.story_id=f.id and c.status='approved') as comments,
    case when p_token ~ '^[a-f0-9]{64}$' then exists(select 1 from public.genx_feed_votes v
      where v.story_id=f.id and v.voter_key=encode(sha256(convert_to(p_token,'UTF8')),'hex')) else false end as voted
  from public.genx_feed_stories f where f.published
  order by (case when p_sort='new' then 0 else (select count(*) from public.genx_feed_votes v where v.story_id=f.id) end) desc,
    f.published_at desc,f.id
  limit 20 offset greatest(0,least(coalesce(p_offset,0),1000));
$$;
create function public.read_genx_feed_comments(p_story uuid, p_offset integer default 0)
returns table(id uuid, display_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.id,c.display_name,c.body,c.created_at from public.genx_feed_comments c
  join public.genx_feed_stories f on f.id=c.story_id
  where f.id=p_story and f.published and c.status='approved'
  order by c.created_at desc,c.id limit 30 offset greatest(0,least(coalesce(p_offset,0),1000));
$$;
create function public.set_genx_feed_vote(p_story uuid,p_token text,p_genx boolean,p_add boolean)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare k text;
begin
  if p_genx is distinct from true or p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_add is null then
    raise exception 'Gen X self-attestation and a valid browser session are required';
  end if;
  perform 1 from public.genx_feed_stories where id=p_story and published for share;
  if not found then raise exception 'Story unavailable'; end if;
  k := encode(sha256(convert_to(p_token,'UTF8')),'hex');
  if p_add then
    insert into public.genx_feed_votes(story_id,voter_key) values(p_story,k) on conflict do nothing;
  else
    delete from public.genx_feed_votes where story_id=p_story and voter_key=k;
  end if;
  return (select count(*) from public.genx_feed_votes where story_id=p_story);
end;
$$;
create function public.submit_genx_feed_comment(p_story uuid,p_token text,p_name text,p_body text)
returns void language plpgsql security definer set search_path = ''
as $$
declare k text;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_name is null or p_body is null
      or char_length(btrim(p_name)) not between 1 and 48 or char_length(btrim(p_body)) not between 1 and 600 then
    raise exception 'Enter a display name and comment';
  end if;
  perform 1 from public.genx_feed_stories where id=p_story and published for share;
  if not found then raise exception 'Story unavailable'; end if;
  k := encode(sha256(convert_to(p_token,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended('genx-feed-comment:' || k,0));
  if (select count(*) from public.genx_feed_comments where visitor_key=k and created_at>now()-interval '1 hour') >= 5 then
    raise exception 'Comment limit reached; try again later';
  end if;
  insert into public.genx_feed_comments(story_id,visitor_key,display_name,body)
    values(p_story,k,btrim(p_name),btrim(p_body));
end;
$$;

revoke all on function public.read_genx_feed(text,integer,text), public.read_genx_feed_comments(uuid,integer),
  public.set_genx_feed_vote(uuid,text,boolean,boolean),public.submit_genx_feed_comment(uuid,text,text,text) from public;
grant execute on function public.read_genx_feed(text,integer,text), public.read_genx_feed_comments(uuid,integer),
  public.set_genx_feed_vote(uuid,text,boolean,boolean),public.submit_genx_feed_comment(uuid,text,text,text) to anon,authenticated;

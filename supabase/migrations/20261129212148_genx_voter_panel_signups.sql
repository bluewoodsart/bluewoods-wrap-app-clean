create table public.genx_voter_signups (
  email text primary key check (char_length(email) <= 254 and email = lower(btrim(email))),
  created_at timestamptz not null default now()
);
alter table public.genx_voter_signups enable row level security;
revoke all on public.genx_voter_signups from public, anon, authenticated;
grant select on public.genx_voter_signups to authenticated;
create policy genx_owner_reads_panel on public.genx_voter_signups for select to authenticated
  using ((select bwb_private.is_podcast_owner()));

-- Return no data and behave the same for new and existing addresses.
-- This records interest only; it never sends an email or grants voting access.
create function public.join_genx_voter_panel(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare normalized text := lower(btrim(p_email));
begin
  if normalized is null or char_length(normalized) > 254
     or normalized !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;
  insert into public.genx_voter_signups(email) values (normalized)
  on conflict (email) do nothing;
end;
$$;
revoke all on function public.join_genx_voter_panel(text) from public, anon, authenticated;
grant execute on function public.join_genx_voter_panel(text) to anon, authenticated;

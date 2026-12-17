create table public.bwb_momentum_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  task_id uuid references public.bwb_owner_daily_tasks(id),
  instruction text not null check (char_length(btrim(instruction)) between 1 and 8000),
  task_snapshot jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued','working','needs_input','done','failed','cancelled')),
  result text,
  claimed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bwb_momentum_requests enable row level security;
revoke all on public.bwb_momentum_requests from anon, authenticated;
grant select, insert on public.bwb_momentum_requests to authenticated;
grant update(status,updated_at) on public.bwb_momentum_requests to authenticated;
create policy momentum_requests_read on public.bwb_momentum_requests for select to authenticated
  using (owner_id=(select auth.uid()) and (select bwb_private.is_podcast_owner()));
create policy momentum_requests_send on public.bwb_momentum_requests for insert to authenticated
  with check (owner_id=(select auth.uid()) and (select bwb_private.is_podcast_owner()) and status='queued'
    and result is null and claimed_at is null and completed_at is null
    and (task_id is null or exists (select 1 from public.bwb_owner_daily_tasks t where t.id=task_id and t.momentum_owner=(select auth.uid()))));
create policy momentum_requests_cancel on public.bwb_momentum_requests for update to authenticated
  using (owner_id=(select auth.uid()) and (select bwb_private.is_podcast_owner()) and status='queued')
  with check (owner_id=(select auth.uid()) and status='cancelled');
create index momentum_requests_queue on public.bwb_momentum_requests(status,created_at);

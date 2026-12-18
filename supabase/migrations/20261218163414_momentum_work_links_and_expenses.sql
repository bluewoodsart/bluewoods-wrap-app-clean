alter table public.bwb_owner_daily_tasks add column momentum_work_area text
  check (momentum_work_area in ('expenses','quotes','clients','production','stickers','podcasts','websites','social','networking','projects'));

-- Preserve edits as well as state transitions for the daily handoff.
create function bwb_private.log_momentum_details() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.momentum_owner is not null and
    row(new.title,new.details,new.momentum_note,new.momentum_answer,new.momentum_work_area,new.momentum_goal)
    is distinct from row(old.title,old.details,old.momentum_note,old.momentum_answer,old.momentum_work_area,old.momentum_goal) then
    new.momentum_history := new.momentum_history || jsonb_build_array(jsonb_build_object(
      'at',clock_timestamp(),'state',new.momentum_state,'date',new.due_date,
      'event','details_updated','title',new.title,'details',new.details,'note',new.momentum_note));
  end if;
  return new;
end;
$$;
revoke all on function bwb_private.log_momentum_details() from public,anon,authenticated;
create trigger zz_momentum_details_history before update on public.bwb_owner_daily_tasks
for each row execute function bwb_private.log_momentum_details();

create table public.bwb_monthly_expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  task_id uuid references public.bwb_owner_daily_tasks(id),
  vendor text not null check (char_length(btrim(vendor)) between 1 and 240),
  amount numeric(12,2) not null check (amount >= 0),
  due_day smallint check (due_day between 1 and 31),
  area text not null check (area in ('Business','Personal')),
  notes text not null default '' check (char_length(notes)<=4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bwb_monthly_expenses enable row level security;
revoke all on public.bwb_monthly_expenses from anon,authenticated;
grant select,insert on public.bwb_monthly_expenses to authenticated;
grant update(vendor,amount,due_day,area,notes,updated_at) on public.bwb_monthly_expenses to authenticated;
create policy expenses_read on public.bwb_monthly_expenses for select to authenticated
using (owner_id=(select auth.uid()) and (select bwb_private.is_podcast_owner()));
create policy expenses_insert on public.bwb_monthly_expenses for insert to authenticated
with check (owner_id=(select auth.uid()) and (select bwb_private.is_podcast_owner()) and
  (task_id is null or exists(select 1 from public.bwb_owner_daily_tasks t where t.id=task_id and t.momentum_owner=(select auth.uid()) and t.momentum_work_area='expenses')));
create policy expenses_update on public.bwb_monthly_expenses for update to authenticated
using (owner_id=(select auth.uid()) and (select bwb_private.is_podcast_owner()))
with check (owner_id=(select auth.uid()) and (select bwb_private.is_podcast_owner()));
create index expenses_owner_task on public.bwb_monthly_expenses(owner_id,task_id);

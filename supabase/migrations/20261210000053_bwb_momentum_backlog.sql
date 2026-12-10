-- Goal anchors and backlog items are intentionally unscheduled.
alter table public.bwb_owner_daily_tasks
  drop constraint bwb_momentum_scope,
  add constraint bwb_momentum_scope check (
    (momentum_owner is null and momentum_key is null and momentum_parent is null)
    or (momentum_owner is not null and momentum_key is not null and
      (due_date is not null or category like 'backlog:%' or category like 'goal:%'))
  );

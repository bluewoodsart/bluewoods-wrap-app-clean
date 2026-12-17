-- Explicit planning choices; existing tasks remain unranked and unclassified.
alter table public.bwb_owner_daily_tasks
  add column momentum_priority_band text check (momentum_priority_band in ('A','B','C')),
  add column momentum_priority_rank integer check (momentum_priority_rank between 1 and 999),
  add column momentum_quadrant integer check (momentum_quadrant between 1 and 4),
  add constraint momentum_priority_pair check (
    (momentum_priority_band is null) = (momentum_priority_rank is null)
  );

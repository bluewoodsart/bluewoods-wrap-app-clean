create function bwb_private.inherit_momentum_work_area() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.momentum_parent is not null and new.momentum_work_area is null then
    select t.momentum_work_area into new.momentum_work_area
    from public.bwb_owner_daily_tasks t
    where t.id=new.momentum_parent and t.momentum_owner=new.momentum_owner;
  end if;
  return new;
end;
$$;
revoke all on function bwb_private.inherit_momentum_work_area() from public,anon,authenticated;
create trigger momentum_inherit_work_area before insert on public.bwb_owner_daily_tasks
for each row execute function bwb_private.inherit_momentum_work_area();

-- Extend the existing private owner task store without repurposing legacy rows.
alter table public.bwb_owner_daily_tasks
  add column momentum_owner uuid,
  add column momentum_key text,
  add column momentum_state text not null default 'open' check (momentum_state in ('open','completed','already_completed','not_needed','deferred','blocked','split')),
  add column momentum_kind text not null default 'task' check (momentum_kind in ('task','exercise')),
  add column momentum_parent uuid references public.bwb_owner_daily_tasks(id),
  add column momentum_project text not null default '',
  add column momentum_department text not null default '',
  add column momentum_role text not null default '',
  add column momentum_function text not null default '',
  add column momentum_goal text not null default '',
  add column momentum_skill text not null default '',
  add column momentum_person text not null default '',
  add column momentum_note text check (char_length(momentum_note) <= 2000),
  add column momentum_answer text check (char_length(momentum_answer) <= 4000),
  add column momentum_history jsonb not null default '[]' check (jsonb_typeof(momentum_history) = 'array'),
  add constraint bwb_momentum_scope check (
    (momentum_owner is null and momentum_key is null and momentum_parent is null)
    or (momentum_owner is not null and momentum_key is not null and due_date is not null)
  ),
  add constraint bwb_momentum_owner_key unique (momentum_owner,momentum_key);

-- Existing permissive owner policies still apply; narrow assigned rows further.
create policy bwb_momentum_owner_scope on public.bwb_owner_daily_tasks
  as restrictive for all to authenticated
  using (momentum_owner is null or momentum_owner = (select auth.uid()))
  with check (momentum_owner is null or momentum_owner = (select auth.uid()));

-- Do not remove task history through the standard authenticated API.
create policy bwb_momentum_protect_history on public.bwb_owner_daily_tasks
  as restrictive for delete to authenticated using (momentum_owner is null);

create function bwb_private.log_momentum_state() returns trigger
  language plpgsql security invoker set search_path = '' as $$
declare event_at timestamptz := clock_timestamp();
begin
  if tg_op = 'UPDATE' then
    if old.momentum_owner is null and new.momentum_owner is null then return new; end if;
    if new.momentum_owner is distinct from old.momentum_owner
        or new.momentum_key is distinct from old.momentum_key
        or new.momentum_parent is distinct from old.momentum_parent then
      raise exception 'Cannot change Momentum task identity';
    end if;
    new.momentum_history := old.momentum_history;
    if new.momentum_state is distinct from old.momentum_state or new.due_date is distinct from old.due_date then
      new.momentum_history := new.momentum_history || jsonb_build_array(jsonb_build_object(
        'at',event_at,'state',new.momentum_state,'date',new.due_date,'from_date',old.due_date,'note',new.momentum_note));
    end if;
    if new.momentum_state in ('completed','already_completed') then
      new.completed_at := coalesce(old.completed_at,event_at);
    else
      new.completed_at := null;
    end if;
  else
    if new.momentum_owner is null then return new; end if;
    new.momentum_history := jsonb_build_array(jsonb_build_object('at',event_at,'state',new.momentum_state,'date',new.due_date,'note',new.momentum_note));
    if new.momentum_state in ('completed','already_completed') then
      new.completed_at := coalesce(new.completed_at,event_at);
    else
      new.completed_at := null;
    end if;
  end if;
  new.status := case when new.momentum_state in ('completed','already_completed') then 'done' else 'todo' end;
  new.updated_at := event_at;
  return new;
end;
$$;
revoke all on function bwb_private.log_momentum_state() from public, anon, authenticated;
create trigger bwb_momentum_state_history
  before insert or update on public.bwb_owner_daily_tasks for each row execute function bwb_private.log_momentum_state();

create function public.bwb_momentum_split(task_id uuid, previous_update timestamptz, titles text[])
returns void language plpgsql security invoker set search_path = '' as $$
declare source public.bwb_owner_daily_tasks; child_title text;
begin
  if titles is null or cardinality(titles) not between 2 and 8
    or exists(select 1 from unnest(titles) t where t is null or char_length(btrim(t)) not between 1 and 240)
    or cardinality(titles) <> (select count(distinct lower(btrim(t))) from unnest(titles) t) then
    raise exception 'Use two to eight different short steps';
  end if;
  update public.bwb_owner_daily_tasks
     set momentum_state = 'split'
   where id = task_id and momentum_owner = (select auth.uid()) and updated_at = previous_update
     and momentum_state in ('open','deferred','blocked') and momentum_kind = 'task'
   returning * into source;
  if not found then raise exception 'Task is unavailable or has changed'; end if;
  foreach child_title in array titles loop
    insert into public.bwb_owner_daily_tasks (title,context,category,priority,due_date,momentum_owner,momentum_key,momentum_parent,
      momentum_project,momentum_department,momentum_role,momentum_function,momentum_goal,momentum_skill,momentum_person)
    values (btrim(child_title),source.context,source.category,source.priority,source.due_date,source.momentum_owner,
      'child:' || gen_random_uuid(),source.id,source.momentum_project,source.momentum_department,source.momentum_role,
      source.momentum_function,source.momentum_goal,source.momentum_skill,source.momentum_person);
  end loop;
end;
$$;
revoke all on function public.bwb_momentum_split(uuid,timestamptz,text[]) from public, anon;
grant execute on function public.bwb_momentum_split(uuid,timestamptz,text[]) to authenticated;

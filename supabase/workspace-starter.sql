begin;
create table bwb_private.workspace_starter_configs (
  id uuid primary key default gen_random_uuid(),
  owner_auth_user_id uuid not null,
  name text not null,
  name_key text not null,
  industry_name text not null,
  industry_key text not null,
  template_key text not null check (template_key in ('wrap_print','home_services','media_podcast','general')),
  audience text not null check (audience in ('Local customers','Business clients','Audience or guests','Other')),
  plan_preference text not null check (plan_preference in ('Core','Growth','Managed')),
  updated_at timestamptz not null default now(),
  unique (owner_auth_user_id, name_key)
);
alter table bwb_private.workspace_starter_configs enable row level security;
revoke all on bwb_private.workspace_starter_configs from public, anon, authenticated;

create function public.list_bwb_workspace_starters_v1()
returns jsonb
language sql stable security definer set search_path=''
as $$
  select coalesce(jsonb_agg(to_jsonb(c) - 'owner_auth_user_id' - 'name_key' - 'industry_key' order by c.updated_at desc,c.id),'[]'::jsonb)
  from bwb_private.workspace_starter_configs c
  where c.owner_auth_user_id=auth.uid() and exists (
    select 1 from public.admin_users a where a.auth_user_id=auth.uid() and a.is_active and a.role='owner_admin'
  );
$$;

create function public.save_bwb_workspace_starter_v1(p_name text,p_industry text,p_audience text,p_plan_preference text)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_owner uuid := auth.uid();
  v_name text := regexp_replace(btrim(coalesce(p_name,'')), '[[:space:]]+', ' ', 'g');
  v_industry text := regexp_replace(btrim(coalesce(p_industry,'')), '[[:space:]]+', ' ', 'g');
  v_industry_key text;
  v_template text;
  v_row bwb_private.workspace_starter_configs%rowtype;
begin
  if v_owner is null or not exists (select 1 from public.admin_users a where a.auth_user_id=v_owner and a.is_active and a.role='owner_admin') then
    raise exception 'Active owner access required' using errcode='42501';
  end if;
  if length(v_name) not between 2 and 80 or length(v_industry) not between 2 and 80
    or p_audience is null or p_audience not in ('Local customers','Business clients','Audience or guests','Other')
    or p_plan_preference is null or p_plan_preference not in ('Core','Growth','Managed') then
    raise exception 'Choose a valid workspace name, industry, audience and plan preference.' using errcode='22023';
  end if;
  v_industry_key := lower(v_industry);
  v_template := case
    when v_industry_key in ('wrap & print','wrap and print','wrap shop') then 'wrap_print'
    when v_industry_key in ('home services','plumber','plumbing') then 'home_services'
    when v_industry_key in ('media & podcast','media and podcast','podcast','podcasting') then 'media_podcast'
    else 'general' end;
  v_industry := case
    when v_industry_key in ('wrap & print','wrap and print','wrap shop') then 'Wrap & print'
    when v_industry_key='home services' then 'Home services'
    when v_industry_key in ('plumber','plumbing') then 'Plumbing'
    when v_template='media_podcast' then 'Media & podcast'
    else v_industry end;
  insert into bwb_private.workspace_starter_configs as c
    (owner_auth_user_id,name,name_key,industry_name,industry_key,template_key,audience,plan_preference)
   values (v_owner,v_name,lower(v_name),v_industry,lower(v_industry),v_template,p_audience,p_plan_preference)
  on conflict (owner_auth_user_id,name_key) do update set
    industry_name=case when c.industry_key=excluded.industry_key then c.industry_name else excluded.industry_name end,
    industry_key=excluded.industry_key,template_key=excluded.template_key,audience=excluded.audience,
    plan_preference=excluded.plan_preference,updated_at=now()
  returning * into v_row;
  return to_jsonb(v_row) - 'owner_auth_user_id' - 'name_key' - 'industry_key';
end;
$$;

revoke all on function public.list_bwb_workspace_starters_v1() from public, anon, authenticated;
revoke all on function public.save_bwb_workspace_starter_v1(text,text,text,text) from public, anon, authenticated;
grant execute on function public.list_bwb_workspace_starters_v1() to authenticated;
grant execute on function public.save_bwb_workspace_starter_v1(text,text,text,text) to authenticated;
commit;

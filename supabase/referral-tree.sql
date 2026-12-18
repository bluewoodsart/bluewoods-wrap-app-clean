begin;
create function bwb_private.referral_customer_key(p_email text,p_phone text,p_name text)
returns text language sql immutable set search_path=''
as $$
  select case
    when nullif(btrim(p_email),'') is not null then 'email:' || md5(lower(btrim(p_email)) || '|' || lower(btrim(p_name)))
    when length(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g'))>=7
      then 'phone:' || md5(regexp_replace(p_phone,'[^0-9]','','g') || '|' || lower(btrim(p_name)))
    else null end;
$$;
revoke all on function bwb_private.referral_customer_key(text,text,text) from public, anon, authenticated;

create table bwb_private.referral_tree_edges (
  id uuid primary key default gen_random_uuid(),
  owner_auth_user_id uuid not null,
  customer_key text not null,
  anchor_quote_id uuid references public.quote_requests(id) on delete set null,
  customer_name text not null,
  source_rep_id uuid references public.admin_users(id),
  parent_edge_id uuid,
  branch_depth smallint not null check (branch_depth in (1,2)),
  introduced_on date,
  recorded_at timestamptz not null default now(),
  unique(owner_auth_user_id,customer_key),
  unique(owner_auth_user_id,id),
  foreign key(owner_auth_user_id,parent_edge_id) references bwb_private.referral_tree_edges(owner_auth_user_id,id),
  check ((source_rep_id is not null and parent_edge_id is null and branch_depth=1)
      or (source_rep_id is null and parent_edge_id is not null and branch_depth=2))
);
alter table bwb_private.referral_tree_edges enable row level security;
revoke all on bwb_private.referral_tree_edges from public, anon, authenticated;

create function public.get_bwb_referral_tree_v1()
returns jsonb language sql stable security definer set search_path=''
as $$
select jsonb_build_object(
  'reps', coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',coalesce(a.display_name,a.rep_slug)) order by coalesce(a.display_name,a.rep_slug))
    from public.admin_users a where a.is_active and a.role in ('sales_rep','rep_manager') and a.rep_slug is not null),'[]'::jsonb),
  'edges', coalesce((select jsonb_agg(jsonb_build_object(
    'id',e.id,'customer_name',e.customer_name,'parent_edge_id',e.parent_edge_id,
    'source_rep_id',e.source_rep_id,'introduced_on',e.introduced_on,'branch_depth',e.branch_depth,
    'source_name',coalesce(p.customer_name,au.display_name,au.rep_slug,'Rep')) order by e.branch_depth,e.recorded_at,e.id)
    from bwb_private.referral_tree_edges e left join bwb_private.referral_tree_edges p on p.id=e.parent_edge_id and p.owner_auth_user_id=e.owner_auth_user_id
    left join public.admin_users au on au.id=e.source_rep_id where e.owner_auth_user_id=auth.uid()),'[]'::jsonb))
where exists(select 1 from public.admin_users a where a.auth_user_id=auth.uid() and a.is_active and a.role='owner_admin');
$$;

create function public.search_bwb_referral_contacts_v1(p_query text)
returns jsonb language sql stable security definer set search_path=''
as $$
select coalesce(jsonb_agg(to_jsonb(found) order by found.customer_name,found.quote_ref),'[]'::jsonb)
from (
  select q.id,q.customer_name,q.quote_id as quote_ref
  from public.quote_requests q
  where exists(select 1 from public.admin_users a where a.auth_user_id=auth.uid() and a.is_active and a.role='owner_admin')
    and length(btrim(p_query)) between 2 and 120
    and (strpos(lower(q.customer_name),lower(btrim(p_query)))>0 or strpos(lower(q.quote_id),lower(btrim(p_query)))>0)
    and bwb_private.referral_customer_key(q.customer_email,q.customer_phone,q.customer_name) is not null
    and q.archived_at is null
  order by q.created_at desc,q.id limit 20
) found;
$$;

create function public.add_bwb_referral_tree_edge_v1(p_quote_id uuid,p_rep_id uuid,p_parent_edge_id uuid,p_introduced_on date)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  v_owner uuid:=auth.uid();
  v_customer text;
  v_name text;
  v_depth smallint;
  v_existing bwb_private.referral_tree_edges%rowtype;
  v_id uuid;
begin
  if not exists(select 1 from public.admin_users a where a.auth_user_id=v_owner and a.is_active and a.role='owner_admin') then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if (p_rep_id is null) = (p_parent_edge_id is null) or p_introduced_on > current_date then
    raise exception 'Choose one referrer and a valid introduction date.' using errcode='22023';
  end if;
  if p_rep_id is not null then
    if not exists(select 1 from public.admin_users a where a.id=p_rep_id and a.is_active and a.role in ('sales_rep','rep_manager')
      and a.rep_slug is not null) then raise exception 'Choose an active rep.' using errcode='22023'; end if;
    v_depth:=1;
  else
    if not exists(select 1 from bwb_private.referral_tree_edges e where e.id=p_parent_edge_id and e.owner_auth_user_id=v_owner and e.branch_depth=1) then
      raise exception 'Choose an eligible introduction from your tree.' using errcode='22023';
    end if;
    v_depth:=2;
  end if;
  select bwb_private.referral_customer_key(q.customer_email,q.customer_phone,q.customer_name),q.customer_name
  into v_customer,v_name from public.quote_requests q where q.id=p_quote_id and q.archived_at is null;
  if v_customer is null then raise exception 'Choose a current customer record with contact details.' using errcode='22023'; end if;

  insert into bwb_private.referral_tree_edges(owner_auth_user_id,customer_key,anchor_quote_id,customer_name,source_rep_id,parent_edge_id,branch_depth,introduced_on)
  values(v_owner,v_customer,p_quote_id,v_name,p_rep_id,p_parent_edge_id,v_depth,p_introduced_on)
  on conflict(owner_auth_user_id,customer_key) do nothing returning id into v_id;
  if v_id is not null then return v_id; end if;
  select * into v_existing from bwb_private.referral_tree_edges e where e.owner_auth_user_id=v_owner and e.customer_key=v_customer;
  if v_existing.source_rep_id is not distinct from p_rep_id and v_existing.parent_edge_id is not distinct from p_parent_edge_id then
    return v_existing.id;
  end if;
  raise exception 'This customer already has an introducer. No attribution was changed.' using errcode='23505';
end;
$$;
revoke all on function public.get_bwb_referral_tree_v1() from public, anon, authenticated;
revoke all on function public.search_bwb_referral_contacts_v1(text) from public, anon, authenticated;
revoke all on function public.add_bwb_referral_tree_edge_v1(uuid,uuid,uuid,date) from public, anon, authenticated;
grant execute on function public.get_bwb_referral_tree_v1() to authenticated;
grant execute on function public.search_bwb_referral_contacts_v1(text) to authenticated;
grant execute on function public.add_bwb_referral_tree_edge_v1(uuid,uuid,uuid,date) to authenticated;
commit;

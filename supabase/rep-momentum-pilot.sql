begin;

create table bwb_private.rep_job_economics_pilot (
  quote_request_id uuid primary key references public.quote_requests(id) on delete cascade,
  net_revenue_cents integer not null check (net_revenue_cents >= 0),
  production_cost_cents integer not null check (production_cost_cents >= 0),
  protected_profit_cents integer not null check (protected_profit_cents >= 0),
  commission_bps integer check (commission_bps between 0 and 10000),
  updated_at timestamptz not null default now()
);
alter table bwb_private.rep_job_economics_pilot enable row level security;
revoke all on bwb_private.rep_job_economics_pilot from public, anon, authenticated;

create function public.get_rep_job_economics_pilot(p_quote_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select to_jsonb(e) - 'quote_request_id'
    || jsonb_build_object('commission_cents',
       case when e.commission_bps is null then null
            else floor(greatest(0, e.net_revenue_cents::numeric - e.production_cost_cents - e.protected_profit_cents)
                       * e.commission_bps / 10000)::int end)
    from bwb_private.rep_job_economics_pilot e
    join public.quote_requests q on q.id = e.quote_request_id
    where e.quote_request_id = p_quote_id and q.archived_at is null
      and q.rep_slug = 'adam'
      and exists (select 1 from public.admin_users a where a.auth_user_id = auth.uid() and a.is_active
        and (a.role = 'owner_admin' or (a.role = 'sales_rep' and a.rep_slug = q.rep_slug)));
$$;

create function public.save_rep_job_economics_pilot(p_quote_id uuid, p_net integer, p_cost integer, p_floor integer, p_rate_bps integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.admin_users a where a.auth_user_id = auth.uid() and a.is_active and a.role = 'owner_admin') then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  perform 1 from public.quote_requests where id = p_quote_id and archived_at is null and rep_slug = 'adam' for update;
  if not found then raise exception 'This quote is not assigned to the Adam pilot' using errcode = '42501'; end if;

  insert into bwb_private.rep_job_economics_pilot (quote_request_id, net_revenue_cents, production_cost_cents, protected_profit_cents, commission_bps)
  values (p_quote_id, p_net, p_cost, p_floor, p_rate_bps)
  on conflict (quote_request_id) do update set net_revenue_cents = excluded.net_revenue_cents,
    production_cost_cents = excluded.production_cost_cents, protected_profit_cents = excluded.protected_profit_cents,
    commission_bps = excluded.commission_bps, updated_at = now();
  return public.get_rep_job_economics_pilot(p_quote_id);
end;
$$;

create function public.create_rep_referral_pilot(p_submission_id uuid, p_name text, p_email text, p_phone text, p_job text, p_notes text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_rep public.admin_users%rowtype;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_name text := btrim(coalesce(p_name, ''));
  v_job text := btrim(coalesce(p_job, ''));
  v_notes text := btrim(coalesce(p_notes, ''));
  v_id uuid;
begin
  select * into v_rep from public.admin_users where auth_user_id = auth.uid() and is_active and role = 'sales_rep' and rep_slug = 'adam';
  if not found then raise exception 'Pilot rep access required' using errcode = '42501'; end if;
  if p_submission_id is null or length(v_name) not between 1 and 120 or length(v_job) not between 1 and 200
    or length(v_notes) > 2000 or (v_email is null and v_phone is null)
    or (v_email is not null and (length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))
    or (v_phone is not null and (length(v_phone) > 40 or length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 7)) then
    raise exception 'Enter a customer, a valid contact method and one job description.' using errcode = '22023';
  end if;
  -- Serialize the pilot intake to prevent a retry or a repeat entry from creating another quote.
  perform pg_catalog.pg_advisory_xact_lock(491804031);
  select id into v_id from public.quote_requests where id = p_submission_id and source = 'rep_referral_pilot' and rep_slug = v_rep.rep_slug;
  if found then return v_id; end if;
  if exists (select 1 from public.quote_requests q where q.archived_at is null
    and ((v_email is not null and lower(btrim(q.customer_email)) = v_email)
      or (v_phone is not null and regexp_replace(q.customer_phone, '[^0-9]', '', 'g') = regexp_replace(v_phone, '[^0-9]', '', 'g')))
    and (q.rep_slug is distinct from v_rep.rep_slug
         or lower(coalesce(q.quote_data->>'repReferralJob', '')) = lower(v_job))) then
    raise exception 'Ask the shop to review and link any existing lead before adding this one.' using errcode = '23505';
  end if;
  insert into public.quote_requests (id, quote_id, customer_name, customer_email, customer_phone, preferred_contact,
    quote_data, status, source, rep_slug, rep_email, assigned_rep_name, product_type)
  values (p_submission_id, 'REP-' || p_submission_id::text, v_name, v_email, v_phone,
    case when v_email is null then 'call' else 'email' end,
    jsonb_build_object('selectedService', v_job, 'repReferralJob', v_job), 'new', 'rep_referral_pilot',
    v_rep.rep_slug, v_rep.email, v_rep.display_name, 'wrap');
  if v_notes <> '' then
    perform public.add_quote_internal_note_rep_v1(p_submission_id, v_notes);
  end if;
  return p_submission_id;
end;
$$;

revoke all on function public.get_rep_job_economics_pilot(uuid) from public, anon, authenticated;
revoke all on function public.save_rep_job_economics_pilot(uuid, integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.create_rep_referral_pilot(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.get_rep_job_economics_pilot(uuid) to authenticated;
grant execute on function public.save_rep_job_economics_pilot(uuid, integer, integer, integer, integer) to authenticated;
grant execute on function public.create_rep_referral_pilot(uuid, text, text, text, text, text) to authenticated;

CREATE OR REPLACE FUNCTION public.sync_urgent_lead_assignment_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  -- Pilot leads are retained for the assigned rep until the owner explicitly reassigns them.
  if new.source in ('rep_referral_pilot', 'adam_qr_referral_v1') then
    delete from public.urgent_lead_assignments where quote_request_id = new.id and contacted_at is null;
    return new;
  end if;
  if nullif(trim(coalesce(new.rep_slug, '')), '') is null
     or lower(coalesce(new.status, '')) not in ('new', 'partial_lead') then
    delete from public.urgent_lead_assignments
    where quote_request_id = new.id
      and contacted_at is null;
    return new;
  end if;

  insert into public.urgent_lead_assignments (
    quote_request_id,
    assigned_rep_slug,
    assigned_rep_email,
    assigned_rep_name,
    assigned_at,
    response_deadline_at,
    acknowledged_at,
    contacted_at,
    contact_method,
    claimed_at,
    claimed_from_rep_slug,
    updated_at
  ) values (
    new.id,
    lower(trim(new.rep_slug)),
    new.rep_email,
    new.assigned_rep_name,
    now(),
    now() + interval '5 minutes',
    null,
    null,
    null,
    null,
    null,
    now()
  )
  on conflict (quote_request_id) do update set
    assigned_rep_slug = excluded.assigned_rep_slug,
    assigned_rep_email = excluded.assigned_rep_email,
    assigned_rep_name = excluded.assigned_rep_name,
    assigned_at = excluded.assigned_at,
    response_deadline_at = excluded.response_deadline_at,
    acknowledged_at = null,
    contacted_at = null,
    contact_method = null,
    claimed_at = null,
    claimed_from_rep_slug = null,
    updated_at = now();

  return new;
end;
$function$;


create table bwb_private.adam_qr_daily (
  visit_day date primary key,
  visits integer not null check (visits between 1 and 5000)
);
alter table bwb_private.adam_qr_daily enable row level security;
revoke all on bwb_private.adam_qr_daily from public, anon, authenticated;

create function public.record_adam_qr_visit_v1()
returns void language sql security definer set search_path = ''
as $$
  insert into bwb_private.adam_qr_daily as d (visit_day, visits)
  values ((now() at time zone 'UTC')::date, 1)
  on conflict (visit_day) do update set visits = d.visits + 1 where d.visits < 5000;
$$;

create function public.submit_adam_qr_referral_v1(p_request uuid, p_name text, p_email text, p_phone text, p_service text, p_details text, p_consent boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_rep public.admin_users%rowtype;
  v_email text := nullif(lower(btrim(coalesce(p_email,''))), '');
  v_phone text := nullif(btrim(coalesce(p_phone,'')), '');
  v_name text := btrim(coalesce(p_name,''));
  v_details text := btrim(coalesce(p_details,''));
  v_title text;
begin
  if p_request is null or p_consent is distinct from true or length(v_name) not between 1 and 120
    or length(v_details) not between 3 and 1500 or p_service is null or p_service not in ('wrap','banner','signage','other')
    or (v_email is null and v_phone is null)
    or (v_email is not null and (length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))
    or (v_phone is not null and (length(v_phone) > 40 or length(regexp_replace(v_phone,'[^0-9]','','g')) < 7)) then
    raise exception 'Enter valid contact information and consent to follow-up.' using errcode = '22023';
  end if;
  select * into v_rep from public.admin_users where is_active and role='sales_rep' and rep_slug='adam' limit 1;
  if not found then raise exception 'Referral intake is not available.' using errcode='55000'; end if;
  perform pg_catalog.pg_advisory_xact_lock(491804031);
  if exists (select 1 from public.quote_requests q where q.id=p_request or
    (q.source='adam_qr_referral_v1' and q.created_at > now()-interval '24 hours'
      and ((v_email is not null and lower(btrim(q.customer_email))=v_email)
        or (v_phone is not null and regexp_replace(q.customer_phone,'[^0-9]','','g')=regexp_replace(v_phone,'[^0-9]','','g')))
      and q.product_type=case when p_service='other' then 'signage' else p_service end
      and lower(q.quote_data->>'notes')=lower(v_details))) then return; end if;
  if (select count(*) from public.quote_requests q where q.source='adam_qr_referral_v1' and q.created_at > now()-interval '24 hours') >= 100 then
    raise exception 'Referral intake is temporarily at capacity.' using errcode='54000'; end if;
  v_title := case p_service when 'wrap' then 'Vehicle wrap' when 'banner' then 'Custom banner' when 'signage' then 'Sign or graphics' else 'Other project' end;
  insert into public.quote_requests (id,quote_id,customer_name,customer_email,customer_phone,preferred_contact,quote_data,
    status,source,rep_slug,rep_email,assigned_rep_name,product_type)
  values (p_request, 'QR-' || p_request::text, v_name,v_email,v_phone,case when v_email is null then 'call' else 'email' end,
    jsonb_build_object('selectedService',v_title,'notes',v_details,'intakeType','adam_qr_referral','contactConsentAt',now()),
    'new','adam_qr_referral_v1',v_rep.rep_slug,v_rep.email,v_rep.display_name,case when p_service='other' then 'signage' else p_service end);
end;
$$;

create function public.get_adam_referral_panel_v1()
returns jsonb language sql stable security definer set search_path=''
as $$
  select jsonb_build_object(
    'visits',coalesce((select sum(d.visits) from bwb_private.adam_qr_daily d where d.visit_day >= (now() at time zone 'UTC')::date - 29),0),
    'submissions',(select count(*) from public.quote_requests q where q.source='adam_qr_referral_v1' and q.rep_slug='adam'
      and q.created_at >= ((date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') - interval '29 days')),
    'qr_ids',coalesce((select jsonb_agg(q.id) from public.quote_requests q where q.source='adam_qr_referral_v1' and q.rep_slug='adam' and q.archived_at is null),'[]'::jsonb))
  where exists (select 1 from public.admin_users a where a.auth_user_id=auth.uid() and a.is_active
    and (a.role='owner_admin' or (a.role='sales_rep' and a.rep_slug='adam')));
$$;

create function public.mark_adam_lead_ready_v1(p_quote_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if not exists (select 1 from public.admin_users a where a.auth_user_id=auth.uid()
      and a.is_active and a.role='sales_rep' and a.rep_slug='adam') then
    raise exception 'Active pilot rep required' using errcode='42501'; end if;
  perform 1 from public.quote_requests q where q.id=p_quote_id and q.rep_slug='adam' and q.archived_at is null
    and q.status in ('new','partial_lead','contacted') for update;
  if not found then raise exception 'This lead cannot be marked ready.' using errcode='42501'; end if;
  if not exists (select 1 from public.quote_status_events e where e.quote_request_id=p_quote_id and e.event_type='rep_ready_for_shop') then
    insert into public.quote_status_events(quote_request_id,event_type,message)
    values(p_quote_id,'rep_ready_for_shop','Adam marked this lead ready for shop pricing.');
  end if;
end;
$$;

revoke all on function public.record_adam_qr_visit_v1() from public, anon, authenticated;
revoke all on function public.submit_adam_qr_referral_v1(uuid,text,text,text,text,text,boolean) from public, anon, authenticated;
revoke all on function public.get_adam_referral_panel_v1() from public, anon, authenticated;
revoke all on function public.mark_adam_lead_ready_v1(uuid) from public, anon, authenticated;
grant execute on function public.record_adam_qr_visit_v1() to anon, authenticated;
grant execute on function public.submit_adam_qr_referral_v1(uuid,text,text,text,text,text,boolean) to anon, authenticated;
grant execute on function public.get_adam_referral_panel_v1() to authenticated;
grant execute on function public.mark_adam_lead_ready_v1(uuid) to authenticated;

commit;

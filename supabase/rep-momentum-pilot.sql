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

commit;

-- Isolated preview preference store; do not populate production genx_email_subscribers.
create schema if not exists genx_results_preview_private;
revoke all on schema genx_results_preview_private from public, anon, authenticated;
create table genx_results_preview_private.config (
  singleton boolean primary key default true check(singleton),
  server_secret_hash text not null check(length(server_secret_hash)=64)
);
create table genx_results_preview_private.subscriptions (
  email text primary key,
  receipt_id uuid not null references public.genx_story_submission_preview(id),
  intent_at timestamptz not null default now(),
  consent_version text not null default 'genx-winner-results-preview-v1',
  consent_text text not null default 'Yes, I would like to receive GenX YurStory winning-story results by email. I can unsubscribe at any time.',
  confirmation_hash text not null unique check(length(confirmation_hash)=64),
  confirmation_expires_at timestamptz not null,
  confirmed_at timestamptz,
  unsubscribed_at timestamptz
);
alter table genx_results_preview_private.config enable row level security;
alter table genx_results_preview_private.subscriptions enable row level security;
revoke all on all tables in schema genx_results_preview_private from public, anon, authenticated;
create or replace function public.genx_preview_results_request_v1(p_secret text,p_receipt uuid,p_confirmation_hash text)
returns table(result text,recipient text)
language plpgsql security definer set search_path='' as $$
declare addr text; existing genx_results_preview_private.subscriptions%rowtype;
begin
  if p_secret is null or not exists(select 1 from genx_results_preview_private.config c where c.server_secret_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_secret,'UTF8')),'hex')) then raise exception 'Not authorized' using errcode='42501'; end if;
  if p_confirmation_hash is null or p_confirmation_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid token'; end if;
  select pg_catalog.lower(s.email) into addr from public.genx_story_submission_preview s where s.id=p_receipt and s.confirmation_requested_at > pg_catalog.now()-interval '7 days' and s.agreement_accepted;
  if addr is null then return query select 'invalid'::text,null::text; return; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(addr,39282));
  select * into existing from genx_results_preview_private.subscriptions s where s.email=addr;
  if existing.confirmed_at is not null and existing.unsubscribed_at is null then return query select 'already'::text,null::text; return; end if;
  if existing.intent_at > pg_catalog.now()-interval '10 minutes' and existing.unsubscribed_at is null then return query select 'pending'::text,null::text; return; end if;
  insert into genx_results_preview_private.subscriptions(email,receipt_id,confirmation_hash,confirmation_expires_at)
  values(addr,p_receipt,p_confirmation_hash,pg_catalog.now()+interval '48 hours')
  on conflict(email) do update set receipt_id=excluded.receipt_id,intent_at=pg_catalog.now(),
  confirmation_hash=excluded.confirmation_hash,confirmation_expires_at=excluded.confirmation_expires_at,confirmed_at=null,unsubscribed_at=null;
  return query select 'send'::text,addr;
end;
$$;
create or replace function public.genx_preview_results_confirm_v1(p_secret text,p_confirmation_hash text)
returns text language plpgsql security definer set search_path='' as $$
declare result text;
begin
  if p_secret is null or not exists(select 1 from genx_results_preview_private.config c where c.server_secret_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_secret,'UTF8')),'hex')) then raise exception 'Not authorized' using errcode='42501'; end if;
  update genx_results_preview_private.subscriptions s set confirmed_at=pg_catalog.now()
  where s.confirmation_hash=p_confirmation_hash and s.confirmed_at is null and s.unsubscribed_at is null and s.confirmation_expires_at>pg_catalog.now()
  returning 'confirmed' into result;
  if result='confirmed' then return result; end if;
  if exists(select 1 from genx_results_preview_private.subscriptions s where s.confirmation_hash=p_confirmation_hash and s.confirmed_at is not null and s.unsubscribed_at is null) then return 'confirmed'; end if;
  return 'invalid';
end;
$$;
revoke all on function public.genx_preview_results_request_v1(text,uuid,text) from public;
revoke all on function public.genx_preview_results_confirm_v1(text,text) from public;
grant execute on function public.genx_preview_results_request_v1(text,uuid,text) to anon,authenticated;
grant execute on function public.genx_preview_results_confirm_v1(text,text) to anon,authenticated;

create or replace function public.genx_preview_results_unsubscribe_v1(p_secret text,p_confirmation_hash text)
returns text language plpgsql security definer set search_path='' as $$
begin
  if p_secret is null or not exists(select 1 from genx_results_preview_private.config c where c.server_secret_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_secret,'UTF8')),'hex')) then raise exception 'Not authorized' using errcode='42501'; end if;
  update genx_results_preview_private.subscriptions s set unsubscribed_at=coalesce(s.unsubscribed_at,pg_catalog.now()) where s.confirmation_hash=p_confirmation_hash;
  if found then return 'unsubscribed'; end if;
  return 'invalid';
end;
$$;
revoke all on function public.genx_preview_results_unsubscribe_v1(text,text) from public;
grant execute on function public.genx_preview_results_unsubscribe_v1(text,text) to anon,authenticated;
-- Preview-only receipt workflow. No changes to public/production GenX intake.
alter table public.genx_story_submission_preview
  add column if not exists confirmation_requested_at timestamptz;
create index if not exists genx_preview_confirmation_recent_idx
  on public.genx_story_submission_preview (confirmation_requested_at)
  where confirmation_requested_at is not null;
create index if not exists genx_preview_confirmation_email_idx
  on public.genx_story_submission_preview (lower(email), confirmation_requested_at)
  where confirmation_requested_at is not null;
create or replace function public.genx_preview_submit_receipt_v1(
  p_name text,p_email text,p_title text,p_story text,p_story_doorway text,p_hero_name text,
  p_agreement_accepted boolean,p_agreement_version text
) returns table(receipt_id uuid,receipt_accepted_at timestamptz,receipt_agreement_text text)
language plpgsql security definer set search_path='' as $$
begin
  -- Only creates a new record; never returns any prior submission.
  -- Serialize the preview quota check with inserts from this function.
  perform pg_catalog.pg_advisory_xact_lock(746821104);
  if (select count(*) from public.genx_story_submission_preview s where s.confirmation_requested_at > pg_catalog.now() - interval '1 hour') >= 20
     or (select count(*) from public.genx_story_submission_preview s where s.confirmation_requested_at > pg_catalog.now() - interval '1 hour' and pg_catalog.lower(s.email)=pg_catalog.lower(pg_catalog.btrim(p_email))) >= 3 then
    raise exception using errcode='P0001', message='Preview submission quota reached';
  end if;
  return query insert into public.genx_story_submission_preview as s
    (name,email,title,story,story_doorway,hero_name,agreement_accepted,agreement_version,confirmation_requested_at)
    values (pg_catalog.btrim(p_name),pg_catalog.lower(pg_catalog.btrim(p_email)),pg_catalog.btrim(p_title),pg_catalog.btrim(p_story),
      p_story_doorway,case when p_story_doorway='hero' then pg_catalog.btrim(p_hero_name) else null end,
      p_agreement_accepted,p_agreement_version,pg_catalog.now())
    returning s.id,s.accepted_at,s.agreement_text;
end;
$$;
revoke all on function public.genx_preview_submit_receipt_v1(text,text,text,text,text,text,boolean,text) from public;
grant execute on function public.genx_preview_submit_receipt_v1(text,text,text,text,text,text,boolean,text) to anon,authenticated;
comment on function public.genx_preview_submit_receipt_v1(text,text,text,text,text,text,boolean,text) is 'Preview-only atomic insert and receipt snapshot, constrained by table consent and input checks; no read access to prior records.';
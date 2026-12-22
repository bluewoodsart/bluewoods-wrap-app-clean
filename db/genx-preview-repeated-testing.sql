-- Owner preview only: allow more repeated QA attempts, retaining hourly abuse limits.
create or replace function public.genx_preview_submit_receipt_v1(p_name text,p_email text,p_title text,p_story text,p_story_doorway text,p_hero_name text,p_agreement_accepted boolean,p_agreement_version text)
returns table(receipt_id uuid,receipt_accepted_at timestamptz,receipt_agreement_text text)
language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(746821104);
  if (select count(*) from public.genx_story_submission_preview s where s.confirmation_requested_at > pg_catalog.now() - interval '1 hour') >= 20
     or (select count(*) from public.genx_story_submission_preview s where s.confirmation_requested_at > pg_catalog.now() - interval '1 hour' and pg_catalog.lower(s.email)=pg_catalog.lower(pg_catalog.btrim(p_email))) >= 8 then
    raise exception using errcode='P0001',message='Preview submission quota reached';
  end if;
  return query insert into public.genx_story_submission_preview as s
    (name,email,title,story,story_doorway,hero_name,agreement_accepted,agreement_version,confirmation_requested_at)
    values (pg_catalog.btrim(p_name),pg_catalog.lower(pg_catalog.btrim(p_email)),pg_catalog.btrim(p_title),pg_catalog.btrim(p_story),
      p_story_doorway,case when p_story_doorway='hero' then pg_catalog.btrim(p_hero_name) else null end,
      p_agreement_accepted,p_agreement_version,pg_catalog.now())
    returning s.id,s.accepted_at,s.agreement_text;
end;
$$;
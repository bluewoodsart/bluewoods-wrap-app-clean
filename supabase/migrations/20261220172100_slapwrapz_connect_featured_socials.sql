begin;

alter table public.bwb_connect_settings drop constraint bwb_connect_settings_links_check;
alter table public.bwb_connect_settings add constraint bwb_connect_settings_links_check check (
  case when jsonb_typeof(links) = 'array'
    then jsonb_array_length(links) <= 5 and length(links::text) <= 2800
    else false
  end
);

-- Insert the two confirmed channels immediately after the existing TikTok.
-- The shop phone, SMS flag, unrelated links, and their relative order stay intact.
update public.bwb_connect_settings s
set links = (
  with original as (
    select l.value, l.position
    from jsonb_array_elements(s.links) with ordinality as l(value, position)
  ), pivot as (
    select coalesce(min(position) filter (where value->>'id' = 'tiktok'), 0) as position from original
  ), ordered as (
    select value, position * 3 as sort_index from original
    where coalesce(value->>'id', '') not in ('facebook', 'pressplay-tiktok')
    union all
    select '{"id":"facebook","url":"https://www.facebook.com/bluewoodsbrands/","enabled":true}'::jsonb, position * 3 + 1 from pivot
    union all
    select '{"id":"pressplay-tiktok","url":"https://www.tiktok.com/@pressplayadvertising","enabled":true}'::jsonb, position * 3 + 2 from pivot
  )
  select jsonb_agg(value order by sort_index) from ordered
), updated_at = now()
where s.id = 1;

-- Instagram intentionally has no settings record or public URL.
create or replace function public.get_slapwrapz_connect()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'phone', s.phone,
    'sms_enabled', s.sms_enabled,
    'links', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.value->>'id', 'url', l.value->>'url', 'enabled', true) order by l.position)
      from jsonb_array_elements(s.links) with ordinality as l(value, position)
      where l.value->'enabled' = 'true'::jsonb
        and l.value->>'id' in ('whatsapp', 'tiktok', 'facebook', 'pressplay-tiktok', 'youtube')
        and jsonb_typeof(l.value->'url') = 'string'
        and length(l.value->>'url') between 1 and 400
    ), '[]'::jsonb)
  )
  from public.bwb_connect_settings s where s.id = 1;
$$;

commit;

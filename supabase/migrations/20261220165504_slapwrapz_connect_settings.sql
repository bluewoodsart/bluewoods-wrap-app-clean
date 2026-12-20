begin;

-- The owner table includes disabled link drafts. Visitors only see the
-- explicitly selected fields in get_slapwrapz_connect(), never this row.
create table public.bwb_connect_settings (
  id smallint primary key default 1 check (id = 1),
  phone text not null check (phone ~ '^\+[1-9][0-9]{9,14}$'),
  sms_enabled boolean not null default false,
  links jsonb not null default '[]'::jsonb check (
    case when jsonb_typeof(links) = 'array'
      then jsonb_array_length(links) <= 4 and length(links::text) <= 2200
      else false
    end
  ),
  updated_at timestamptz not null default now()
);
alter table public.bwb_connect_settings enable row level security;
revoke all on public.bwb_connect_settings from public, anon, authenticated;
grant select, update on public.bwb_connect_settings to authenticated;
create policy bwb_connect_owner_read on public.bwb_connect_settings
  for select to authenticated using ((select bwb_private.is_podcast_owner()));
create policy bwb_connect_owner_update on public.bwb_connect_settings
  for update to authenticated using ((select bwb_private.is_podcast_owner()))
  with check ((select bwb_private.is_podcast_owner()));

insert into public.bwb_connect_settings (id, phone, links)
values (1, '+17706690861', '[{"id":"tiktok","url":"https://www.tiktok.com/@bluewoodsart","enabled":true}]'::jsonb);

-- Return only published, known channel IDs and a bounded URL field. Website
-- code validates the HTTPS scheme and exact channel hostname before use.
create function public.get_slapwrapz_connect()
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
        and l.value->>'id' in ('whatsapp', 'tiktok', 'facebook', 'youtube')
        and jsonb_typeof(l.value->'url') = 'string'
        and length(l.value->>'url') between 1 and 400
    ), '[]'::jsonb)
  )
  from public.bwb_connect_settings s where s.id = 1;
$$;

revoke all on function public.get_slapwrapz_connect() from public, anon, authenticated;
grant execute on function public.get_slapwrapz_connect() to anon, authenticated;

commit;

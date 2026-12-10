-- Track the relationship independently of the networking/media workflow and identity review.
-- Keep legacy records untouched; the UI recognizes the exact, explicit inbound voicemail source.
alter table public.business_network_leads
  add column if not exists crm_relationship text
  check (crm_relationship in ('unclassified', 'inbound_lead', 'outbound_prospect', 'client', 'installer', 'partner'));

comment on column public.business_network_leads.crm_relationship is
  'Owner/admin-assigned CRM relationship. NULL means no explicit classification; no inference from verification or outreach status.';

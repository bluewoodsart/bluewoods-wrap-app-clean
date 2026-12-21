-- Isolated owner-review intake. Does not alter live GenX tables or data.
create table public.genx_story_submission_preview (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  email text not null check (char_length(trim(email)) between 3 and 254 AND trim(email) ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  title text not null check (char_length(trim(title)) between 1 and 140),
  story text not null check (char_length(trim(story)) between 40 and 8000),
  agreement_accepted boolean not null check (agreement_accepted),
  agreement_version text not null check (agreement_version = 'genx-intake-preview-v1-2026-12-21'),
  agreement_text text not null default 'Voluntary participation: Submitting a story is voluntary. You retain ownership of your original material. Submission does not guarantee selection, publication, or participation in the show.

No compensation: You will not receive payment, royalties, or a share of advertising or sponsorship revenue arising from your story''s publication or promotion, unless separately agreed to in writing.

Review and publication: You grant GenX YurStory permission to review your submission and contact you about it. Before publication, we will request a separate release for editing, publishing, promoting, and monetizing your recording or story. Nothing is published automatically.

Rights and privacy: Only submit material you have permission to share. Avoid private or sensitive information about other people unless you have their permission. Your name and email are used to process the submission and contact you about your story. This preview stores test submissions only.

YouTube and messaging: YouTube does not sponsor or administer GenX YurStory. Subscribing is optional and does not affect eligibility. SMS notifications are not enabled; any future texting will require a separate optional consent with message rates, frequency, STOP and HELP instructions. Mobile opt-in information will not be shared for third-party marketing.

Eligibility: The storyteller project is intended for Generation X (born 1965–1980). Eligibility for any contest will be determined separately under finalized rules. Do not use this preview to enter a contest.' check (agreement_text = 'Voluntary participation: Submitting a story is voluntary. You retain ownership of your original material. Submission does not guarantee selection, publication, or participation in the show.

No compensation: You will not receive payment, royalties, or a share of advertising or sponsorship revenue arising from your story''s publication or promotion, unless separately agreed to in writing.

Review and publication: You grant GenX YurStory permission to review your submission and contact you about it. Before publication, we will request a separate release for editing, publishing, promoting, and monetizing your recording or story. Nothing is published automatically.

Rights and privacy: Only submit material you have permission to share. Avoid private or sensitive information about other people unless you have their permission. Your name and email are used to process the submission and contact you about your story. This preview stores test submissions only.

YouTube and messaging: YouTube does not sponsor or administer GenX YurStory. Subscribing is optional and does not affect eligibility. SMS notifications are not enabled; any future texting will require a separate optional consent with message rates, frequency, STOP and HELP instructions. Mobile opt-in information will not be shared for third-party marketing.

Eligibility: The storyteller project is intended for Generation X (born 1965–1980). Eligibility for any contest will be determined separately under finalized rules. Do not use this preview to enter a contest.'),
  accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.genx_story_submission_preview enable row level security;
revoke all on public.genx_story_submission_preview from public, anon, authenticated;
grant insert (name,email,title,story,agreement_accepted,agreement_version) on public.genx_story_submission_preview to anon,authenticated;
create policy genx_preview_submit_with_consent on public.genx_story_submission_preview for insert to anon,authenticated
  with check (agreement_accepted is true and agreement_version = 'genx-intake-preview-v1-2026-12-21');
comment on table public.genx_story_submission_preview is 'Owner review only; separate from live submissions. No anonymous read/update/delete. Do not use for production until agreement and abuse protection reviewed.';

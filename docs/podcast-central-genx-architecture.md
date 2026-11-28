# BWB Podcast Central — shared production architecture

## Decision
Podcast Central is the reusable BWB show platform. GenX YurStory is the first dedicated show workspace. Reuse BWB infrastructure but **do not** repurpose or mutate SlapWrapz quotes or automatically add its customers as podcast prospects.

## Supabase
Active project: `bluewoods-wrap-app` (`xggbfpfaxyfqvskmsszi`).

Applied Supabase migration `create_bwb_podcast_central_shared_core` (2026-11-28). It created:

| Table | Purpose |
|---|---|
| `bwb_podcast_shows` | Show registry, slug, identity and lifecycle |
| `bwb_podcast_people` | Canonical cross-show contact directory (private) |
| `bwb_podcast_show_contacts` | Per-show role and relationship stage (many-to-many) |
| `bwb_podcast_deals` | Sponsorship, production, purchase and contract pipeline |
| `bwb_podcast_deal_items` | Budget, proposal and agreement line items |

The tables have RLS enabled and no public read/write grants. Server-managed protected admin endpoints and fine-grained staff authorization must be built before any admin UI can access them.

Added `show_id` foreign keys to `genx_show_episodes`, `genx_show_tasks`, and `genx_voting_rounds`; added nullable `person_id` to `genx_guest_pipeline`. Existing eight GenX tasks were linked to the seeded show. The existing `bwb_podcast_ideas` idea bank was left unchanged.

This is a **live applied migration**; it does not mean a published admin workspace or enabled voting exists. Keep migrations in source control aligned with remote history before deployment to another environment.

## Workspace modules

1. **Shows:** active shows and their branding, release channels, owners
2. **Inbox:** private story pitches, contact consent, review and moderation
3. **People & networking:** one canonical person; guest/sponsor/partner/crew/referral roles per show, referral notes, follow-up dates
4. **Episodes:** idea → research → scheduled → recorded → editing → ready → published
5. **Contracts & budgets:** linked person/show, sponsorship or production proposal, itemized costs, approvals, invoice/payment state
6. **Audience:** opt-in subscriber list with confirmations and unsubscribe management
7. **Voting:** approved excerpts, scheduled rounds, authenticated/verified voters, fraud controls, one vote per eligible voter per round, locked results
8. **Distribution:** YouTube/email/media publication tracking, channel connections subject to authorization
9. **Reporting:** submissions → screened guests → recorded episodes → publications, listener engagement, sponsorships

## Privacy and reliability
- Keep submissions private by default; require separate publishing permission.
- No cross-business marketing or contact merges without consent.
- Show-specific permissions must restrict staff access appropriately.
- Do not put Supabase service-role keys in frontend bundles.
- Before public launch add anti-spam controls, email verification, unsubscribe flow, and submission retention/deletion procedures.
- Never expose personally identifying information in the public voting shortlist.
- Admin console and server-side voting are outstanding work.

## Milestones
1. Build owner-protected Podcast Central admin tabs using BWB's existing authentication pattern.
2. Build private submission review and guest promotion flows.
3. Wire email list service; consent and unsubscribe.
4. Add episode kanban, scheduling and media references.
5. Build sponsor contract/deal pipeline with line items and approvals.
6. Add moderated vote publishing and one-vote-per-voter enforcement.
7. End-to-end QA of public GenX intake → private review → guest booking → published episode → vote.

## Creative premise
GenX YurStory is about preserving Gen X life experiences and the lessons learned. “Neuroplasticity” is a metaphor for BWB software adapting its purpose through reusable modules. It is not a requirement to frame the show around neuroscience.

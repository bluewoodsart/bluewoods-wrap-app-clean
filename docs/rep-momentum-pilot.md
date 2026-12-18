# Rep Momentum pilot

Adam signs in at /adam/login and lands on /rep. The reduced cockpit reuses the existing assigned quote read model and notes. No other rep layout or customer page changes. Economics are estimates, not payouts. Rate is optional and never defaults to a percentage. One quote request per job; the pilot can group jobs with the same contact and customer name but does not merge existing records.

## Rollout
1. Apply the additive SQL to an isolated Supabase clone. Run the scoped role and workflow checks below before touching production.
2. Verify an authenticated synthetic Adam rep, a different rep, a disabled user, a signed-out browser, and an owner. None but the owner may save estimates; only the assigned pilot rep and owner may read estimates. Check that an archived or reassigned job stops exposing estimates.
3. On mobile and desktop, create one synthetic referral, retry the same submission, refresh, add an internal note, and verify a single matching quote in owner Quote Requests. Verify stored-only intake causes no outbound email. Test a same-contact second job and a conflicting existing customer. Exercise React in a signed-in preview, not only an anonymous landing page.
4. Save the estimate as owner (300000 cents net, 200000 costs, 90000 protected, 2000 basis points), refresh as Adam, and verify $20. Check a blank rate and a zero-surplus job. Verify that no customer page or quote payload exposes any economics.
5. Do not assign Steve's live records, run the first live test, enable customer sends, or set a payout rate as part of rollout. No actual payment processing, recruitment, QR settlement, or bonus calculation is enabled. Photo upload and verified actual-cost settlement are follow-up work; the existing public-URL upload is deliberately not enabled here without verifying a private workflow.

## Restore
Revert the UI deployment to restore Adam’s prior home screen. The migration is additive; preserve any saved referral and estimate records rather than dropping data.

## QR intake
The static QR opens /adam/refer. The customer chooses wrap, banner, signage, or another project and supplies a contact method and explicit consent for job follow-up. This writes one normal BWB quote-request record, attributed to Adam. Retry protection and a bounded recent duplicate check do not transfer any existing customer record. Public form visits are anonymous aggregate session openings, not unique people or sales. Pilot leads are excluded from the automatic rep claim queue; owner reassignment is still explicit.

Adam can use the normal contact methods, save internal notes, and mark an open job Ready for shop quote. That writes an internal timeline event, not a quote or an outbound message. Signed-in scope is enforced at the database; no customer payout or private-photo automation is included.

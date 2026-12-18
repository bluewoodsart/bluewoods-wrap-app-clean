# Workspace Introduction: review draft

The owner-only preview at /admin?tab=introduction illustrates one shared BWB shell. A template changes labels, CRM fields and workflow stages; role permissions and paid feature entitlements are independent. No preview action writes to Supabase, activates a plan, or changes any existing portal. No fee amounts or billing contracts are assumed.

## Proposed persistence boundary

- Keep one existing Supabase backend; create a scoped workspace configuration, not a separate database per industry.
- On Finish, validate a built-in template or a custom label in the owner's authenticated workspace. For a custom label, normalize case and whitespace; use a unique per-workspace key and an idempotent transaction to find or create its database record. Configure the basic starter immediately; do not publish the label globally.
- A separate owner action can approve a custom template for reuse. Tenant permissions, not industry labels or plan selections, determine who can read and edit each record.
- Test wrap/print, plumbing, podcasting and a new custom field, plus repeated saves and access by a different workspace. No production activation until persistence and isolation are verified.

## First production slice

The owner-only Introduction now saves private named starter setups, not full operational tenants. It reopens the most recently saved setup after refresh and lets the owner switch between earlier ones. The same canonical workspace name is updated rather than duplicated. Entered custom industries are stored with that owner’s setup; known labels such as Plumbing use the home-services starter. The plan is display-only and does not enable features or collect payment. Existing rep logins, quotes, and customer records are not read or changed by this setup module.

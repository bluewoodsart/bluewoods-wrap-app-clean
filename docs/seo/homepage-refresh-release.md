# Homepage refresh and initial HTML — December 18, 2026

Combines the saved October 28 visual refresh with the existing homepage prerender draft, on production main be9cb49. The original local files and unrelated branches are untouched.

- Light layout, one inquiry form, video area, existing six services, FAQs and local copy.
- Retains the current wrap portfolio, truck advertising section, account links and detailed quote routes.
- Adds a service selector and uses the existing public submit_service_quote RPC, including its advisory-lock retry deduplication and CRM product mapping. Rep attribution uses the existing helpers. This RPC records its existing service-page source label; this release does not introduce separate homepage analytics attribution.
- Generates index.html from the actual React homepage with canonical and Organization metadata. The root index file is rendered; the app fallback is app.html; the generic app shell, service pages and private routes retain their routing.
- The form is disabled until JavaScript initializes, preventing the prerendered form from submitting contact details via a native GET. Without JavaScript, a phone contact link is shown.
- VITE_HOMEPAGE_VIDEO_URL supports a hosted video when one is supplied. No credential/configuration changes or video upload were made; the existing draft's coming-soon area remains.

Validation: production build, eight existing regressions, three homepage HTML tests, targeted ESLint and git diff --check pass. Live database function definition and anonymous execute permission were inspected read-only. No production records or images were written. Browser QA uses simulated RPC responses; successful real lead delivery and email are not asserted by those checks.

Browser verification passed at 1440px, 390px and 320px: no horizontal overflow; one form; simulated failed submit retains fields; retry reuses ID; service and Ashley attribution are correct; all six service routes and both quote routes render; Back/Forward works; no page runtime errors; no real inquiries submitted.

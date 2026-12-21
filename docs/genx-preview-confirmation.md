# GenX owner preview: confirmation email

- Server uses the existing Resend key in Vercel, without exposing it or adding another Vercel function. The GenX mode is preview-only and leaves the normal video notification route unchanged.
- Only the new row returned by the consent-validating RPC can trigger a receipt. No arbitrary recipient, subject, or HTML API inputs. The RPC returns the exact consent snapshot and timestamp, not prior records.
- Set GENX_PREVIEW_EMAIL_RECIPIENTS as a branch-only Preview environment variable with the approved owner's test address. Other addresses can save a test story but get no email. Per-address and global hourly preview quotas apply to the RPC. The existing direct-insert preview policy is preserved for historical preview deployments.
- Sender uses verified SlapWrapz address with GenX name until a GenX-specific authenticated sender is ready. Provider-accepted is not proof of receipt in inbox. A failed email must not cause duplicate story saves.
- Before public launch: verify sender domain, scope production intake separately, add production-grade abuse controls and durable delivery logging/retry, finalize consent/privacy and test email delivery. Never simply remove the allowlist on this preview code.

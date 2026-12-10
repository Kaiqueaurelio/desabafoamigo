# Security remediation

This document records repository-side hardening that can be prepared without access to the production database or the Lovable Security scan.

## Changes made

- Local `.env` was removed from the tracked branch. `.env` and other local environment files are now ignored; `.env.example` contains placeholders only.
- GitHub Actions receives the public Supabase URL and publishable key from repository secrets at build time instead of relying on a committed local environment file.
- The atomic queue migration qualifies the queue columns in `RETURNING` to avoid PL/pgSQL output-parameter ambiguity.
- The historical bootstrap migration source now generates an unknown random password hash instead of embedding a fixed administrator password for fresh installations. Existing databases will not rerun an already-applied migration; they need the separate forward rotation migration.
- Crisis escalation server functions now enforce volunteer/admin authorization, verify that the selected conversation exists and that the supplied user matches its participant, and restrict escalation review/acknowledgement/resolution to administrators.

## Seeded administrator credential

An older bootstrap migration contains a fixed password for the seeded `admin@desabafo.br` account. Treat that credential as compromised.

A forward migration, `20261114020000_rotate_seeded_admin_credential.sql`, replaces the password hash with an unknown random value without deleting the user or removing the admin role. **Do not apply it until an administrator can access the Supabase Dashboard and is ready to set a new unique password for this account.** After applying it, set the new password in Supabase Dashboard > Authentication > Users.

The old credential remains in Git history even though it is no longer needed by the current application code. Removing a secret from the current branch does not erase old commits. History rewriting should only be done as a coordinated repository-maintenance operation because it changes commit IDs and affects every existing clone.

## Deployment and verification limits

- These repository changes do not apply SQL to production.
- The queue function and administrator credential rotation must be verified/applied through the authorized Supabase migration process.
- The Supabase Security Advisor could not be read with the connected account's current permissions.
- The Lovable Security scan findings could not be loaded because the workspace had exhausted its credits.
- Do not mark the security scan as clean based on this repository review alone.

## Remaining hardening prepared locally (2026-12-05)

- Security headers are emitted by request middleware in `src/start.ts` (and by `src/server.ts` where that entry is used): CSP with a per-response
  script nonce (no script `unsafe-inline`/`unsafe-eval`), HSTS on HTTPS,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`,
  restrictive `Permissions-Policy`, and COOP. Inline `<style>` elements used
  by volunteer forms were moved to the global stylesheet. React style
  attributes remain allowed through the narrower `style-src-attr` directive.
- `20261206010000_storage_bucket_hardening.sql` versions the three private
  buckets (`consultation-files`, `library-media`, `lgpd-exports`) with size
  and MIME limits. It was applied to production on 2026-12-08. Lovable warned
  that direct SQL is not recorded as a Drizzle migration; if a later Lovable
  migration fails because an object already exists, contact Lovable support.
- Password recovery code now recognizes `PASSWORD_RECOVERY` events and
  expired/invalid-link error parameters. The app sends
  `redirectTo: <origin>/auth`. Production still depends on external Auth
  configuration: Site URL and the exact `/auth` redirect URL must be allowed
  for every deployed origin (Lovable and Vercel), and SMTP/email rate limits
  must permit delivery. `supabase/config.toml` currently contains only the
  project id, so those settings are not versioned here.
- The maintenance endpoint fails closed without `CRON_SECRET` and remains an
  operator-only path. Production pg_cron was changed on 2026-12-08 to call
  `public.run_daily_maintenance()` directly, so scheduled maintenance no
  longer depends on the public endpoint, a hosting secret, or a service-role
  key. Never commit a `CRON_SECRET` value if the endpoint is enabled manually.
- Dependency audit was retried with `bun audit`, but the npm registry
  advisory endpoint returned HTTP 403, so no dependency was upgraded blindly.
  Re-run the audit when registry access works and apply only compatible
  patch/minor fixes after tests.
- The seeded-admin rotation migration was not applied in this round and no
  administrator password was changed. Until the owner authorizes rotation,
  treat the historical credential as compromised and keep MFA/AAL2 enforced.
- Quick code batch on 2026-12-09: passkey registration/login UI is no longer
  offered while server support is unavailable; passwords are treated as exact
  secrets and are not trimmed; queue/passkey server inputs use strict Zod
  schemas; avatars are generated locally as SVG data URIs instead of sending
  display names/user ids to DiceBear; and
  `20261210000000_revoke_guard_function_execute.sql` removes direct API-role
  EXECUTE access from trigger-only `guard_*` functions. The administrator
  password was not changed.

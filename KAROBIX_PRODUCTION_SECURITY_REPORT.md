# KAROBIX — Production Security Report

**Date:** 2026-12-25 (UTC)
**Verified release code:** `d2193804f0dbed3b37afd0d5d125047d6f0921c1` (reports added in the next commit on `main`)
**Overall security verdict:** **NO-GO for commercial production.** Code-level security controls are implemented and locally tested; the production environment does not exist, so live security controls, production data isolation, backups and platform administration cannot be verified. The static marketing site is live with the header limitations listed below.

## 1. Live surface verified — `https://karobix.in`

| Control | Result | Evidence |
| --- | --- | --- |
| HTTPS | **Working** | Apex routes return 200 over HTTPS; `www` 301 to `https://karobix.in` preserving path/query |
| Canonical and index control | **Pass** | 13 routes have trailing-slash canonical, `robots=index`, valid JSON-LD and meta CSP; `robots.txt` and 13-URL `sitemap.xml` return 200 |
| Content-Security-Policy | **Partial** | Meta CSP in every page includes `connect-src 'self' https://app.karobix.in` and hashed inline JSON-LD; Hostinger response header adds `upgrade-insecure-requests`. No nonce-based script policy in the static build, no `frame-ancestors` via meta CSP |
| HSTS | **Missing** | `strict-transport-security` response header is null on static marketing |
| `X-Content-Type-Options` | **Missing** | null on static marketing |
| `X-Frame-Options` | **Missing** | null on static marketing |
| `Referrer-Policy` | **Missing** | null on static marketing |
| `Permissions-Policy` | **Missing** | null on static marketing |
| Cookies / user data | **None** | Static marketing sets no application cookies and stores no customer data |
| Contact / Book a Demo submission | **Fails closed** | Form validation works; submission to unreachable `app.karobix.in` shows “Cannot reach the server. Check your internet connection.” No lead is stored or exposed |

The missing static header protections should be addressed later through Hostinger header configuration if available; they were not added in this launch pass to avoid further manual edits to the live static host. The server application (app/demo) sets CSP with a per-response nonce, HSTS when `NODE_ENV=production`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin` and `Permissions-Policy` in `server/index.ts`; those headers are not live-verified because the app is not deployed.

## 2. Application security controls verified in code and tests

All results below come from the local backend suite run on 2026-12-25 (`bun test server/tests`: **95 pass, 11 skip, 0 fail**, 106 tests, 9 files, 1,677 `expect()` calls) and the 2026-12-25 PostgreSQL integration run on `karobix-dev` (9 pass, 0 fail, 270 assertions). The 11 skipped tests are opt-in PostgreSQL integration tests (10) and live Supabase Storage (1). No production or demo environment was tested live.

| Area | Verified controls | Evidence |
| --- | --- | --- |
| Session and browser security | Session cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` when `NODE_ENV=production` (`server/lib/auth.ts`); Argon2id password hashing; same-origin CSRF enforcement for mutating API requests; exact-origin CORS for approved marketing origins only on `/api/public/*` | Code inspection; marketing CORS/CSRF tests pass (7 tests); production config test exists |
| Security headers and CSP (server) | Per-response CSP nonce; `script-src 'self' 'nonce-…'`; `object-src 'none'`; `frame-ancestors 'self'`; `base-uri 'self'`; HSTS one year with subdomains in production | Code in `server/index.ts`; **not live-tested on app/demo** |
| Tenant isolation | Server-side tenant scoping across business modules; acceptance TEST 12 proves another organisation’s records are not accessible; role matrix PG test covers tenant and branch isolation | Acceptance test pass; earlier PostgreSQL suite pass; RLS enabled on 77 tables with 64 policies in dev backup |
| Branch isolation and employee permissions | Branch managers cannot read/download another branch’s documents; refund approve/reject enforce branch ownership; specialist role has no business permissions | Security regression tests pass; PostgreSQL RBAC/branch/tenant test pass |
| Refund and financial integrity | Remaining refundable computed in integer paise from payment minus processed refunds; accepts `SUCCESS`/`PARTIALLY_REFUNDED`; rejects over-refund, pending/failed/cancelled, cross-tenant and cross-branch; PostgreSQL `SELECT … FOR UPDATE` locks and guard trigger; idempotency keys; concurrent approvals cannot double refund; failed refunds do not change invoices, credit notes or stock; audit events recorded | 10 refund regression tests pass; PostgreSQL partial-refund integration pass; security tests for fully refunded invoice cancellation pass |
| GST / invoice correctness | Tax-inclusive and tax-exclusive totals, CGST/SGST/IGST split, HSN storage, paise arithmetic and rounding handled in billing; invoice totals reconcile | Security regression tests pass (inclusive/exclusive cases) |
| Payment permissions and gateway state | Reconciliation mutations require create/reconcile permission; view-only auditor cannot mutate; gateway secrets encrypted at rest with AES-256-GCM using `PAYMENT_SECRETS_ENCRYPTION_KEY`; secrets redacted from APIs; **live gateway refunds/processing disabled** — counter and sandbox simulation only | Security tests pass; code inspection; no live gateway test or claim |
| Documents and private Storage | Server-generated object paths; private bucket enforced; tenant and branch scope on metadata/download/signed access/view log; type, extension, magic-byte and 10 MB size checks; original uploads linked; 401 anonymous / 403 cross-branch / 404 cross-tenant tests | Security regression tests and acceptance/upgrade tests pass; live Storage test skipped |
| Imports and OCR safety | Uploaded files saved privately, queued as `UPLOADED` (HTTP 202); extraction/OCR only in `POST /api/imports/:id/process` with claim/lease, 150 s stale reclaim, idempotent replay protection and 1,000-row cap; OCR rows carry a review warning (“OCR text can misread names, prices and quantities…”) and require human approval; corrupt images rejected 422 without crashing | `server/routes/imports.ts`; upgrade tests pass; earlier QA/OCR acceptance documented; live OCR not timed on Hostinger |
| Public demo isolation | In production with `DEMO_MODE=true`, `/api/platform/*` and `/api/impl/*` return 403 `DEMO_INSTANCE`; registration, new organisations, invitations, employee logins, role/login changes, password changes/resets, platform-admin sign-in and database reset blocked; seed excludes platform administrator and implementation specialist; demo owner/cashier/waiter/kitchen allowed | 5 multi-site public-demo tests pass; demo-reset security test passes; **not live-verified** |
| Database reset | Requires authenticated platform administrator, `DEMO_MODE=true`, non-production `NODE_ENV`, `ALLOW_DEMO_RESET=true`, and literal confirmation `RESET_DEMO_DATABASE`; production deployment blocked even with flags forced on | Security tests pass |
| Onboarding specialist access | Specialist access requires owner authorisation (1–30 days, financial/employee scopes), is time-limited, logged, revocable and ended at launch; setup calls blocked before authorisation, after revoke and after launch; checklist “done” requires evidence note 3–300 characters and `READY_FOR_LAUNCH` rejects checked items without evidence | Upgrade/implementation tests pass (22 tasks, 18-item checklist, evidence gate) |
| Website leads | Input validation, honeypot spam field, idempotency/duplicate protection, in-memory rate limits (defaults 8 per 10 minutes, 40 per day), CORS restricted to approved marketing origins, audit logging, platform-administrator-only access | SQLite website-leads tests and CORS tests pass; earlier PostgreSQL lead test passed; **no live lead capture** |
| Secrets hygiene | `.env`, backups, customer documents and temp exports are ignored and not committed; secret scan 0 findings (`tracked_files=269`, `scanned_text_files=211`, `env_secret_values_checked=3`); dev keys must not be reused in demo/prod | Secret scan pass on 2026-12-25 |

**RLS note:** RLS is defence in depth only. KAROBIX uses its own session authentication and a privileged database role that bypasses RLS; server-side tenant/branch/permission checks are the primary control. Direct anon/authenticated Supabase Data API access is blocked by RLS. No RLS role design change was made.

## 3. Demo isolation design — live verification pending

Intended demo configuration is `NODE_ENV=production`, `DEMO_MODE=true`, `ALLOW_DEMO_RESET=false`, separate `karobix-demo` database/keys/private bucket, synthetic data only. The public-demo guards depend on `NODE_ENV=production`; deploying the demo in dev mode or reusing `karobix-dev` would not provide the same guard.

Tests prove the code-side behaviour on temporary SQLite databases:

- Demo instance identifies as public demo with synthetic data and no platform admin.
- Platform administrator credentials are rejected; demo owner can sign in.
- Demo cashier, waiter and kitchen accounts can sign in.
- Registration, onboarding, password changes, platform and implementation APIs are blocked.
- Demo reset, invitations, staff password resets and login creation are blocked.

**Not verified:** no live `demo.karobix.in` HTTPS endpoint exists, so visitor isolation, cross-tenant denial, denial of production data access and denial of platform administration were not tested against a deployed demo. No real customer data may ever be placed in the demo project.

## 4. Production blockers and residual risks

| # | Risk / blocker | Current state | Required action before production |
| --- | --- | --- | --- |
| 1 | No production environment | `karobix-prod` and `app.karobix.in` do not exist | Create project, deploy app with production env, verify live TLS/HSTS/CSP/cookies/CORS/health |
| 2 | Backups not production-verified | Only a 2026-12-24 logical export + isolated PGlite/local-folder restore drill of `karobix-dev` passed; no live Supabase restore, no off-device encrypted copy, no retention | Configure encrypted off-site backups, schedule restore drills into a separate approved project and private bucket, monitor inactivity/pause risk |
| 3 | Production platform administrator absent | No production admin account exists; lead management and onboarding specialist workflows cannot be operated yet | Provision a real admin account under controlled database access; never use demo accounts |
| 4 | Hostinger static marketing headers | HSTS, XCTO, XFO, Referrer-Policy and Permissions-Policy missing on `karobix.in`; CSP response header only `upgrade-insecure-requests` | Add header controls if Hostinger supports them; re-verify all live headers |
| 5 | Hosting limits | 120 s request limit; no WebSockets; no background workers; shared 1 CPU/2 GB; OCR runs inside an HTTP processing request | Measure OCR/import latency, polling, memory/CPU and restart behaviour on Hostinger; cap/queue large OCR; use external OCR or redesign if >120 s; no VPS without approval |
| 6 | Live payment gateway disabled | Only counter/sandbox payment and refund recording verified; live provider integration/certification not done | Keep disabled and labelled sandbox; only enable after separate approval, credentials, webhook verification and certification |
| 7 | In-memory rate limiting | Lead/request limiters reset on restart and apply per process | Acceptable for single Hostinger process, but document; add durable/proxy-level limiting if traffic grows |
| 8 | Upload and OCR coverage | No antivirus scanning; English-only OCR; scanned PDFs unsupported; invoice/employee photo OCR accuracy partial and requires human review | Add AV scanning and language/support improvements as needed; require human review of all OCR drafts |
| 9 | Frontend and E2E coverage | No frontend test suite; no full responsive/keyboard sweep of all application screens; fresh production-workspace sale flow not yet exercised end-to-end | Add/execute production verification checklist with synthetic test tenant before onboarding customers |
| 10 | Notifications | Email/WhatsApp invitations and status alerts are not sent; in-app only | Share links manually or integrate an approved email/SMS provider; do not claim emails are sent |
| 11 | RLS not primary control | Privileged backend role bypasses RLS | Keep server-side tenant/branch checks mandatory; future restricted DB role work requires per-transaction context |

## 5. Security go/no-go

- **Marketing static site:** live; HTTPS and canonical redirect verified; header hardening incomplete; no user data stored.
- **Public demo:** **NO-GO for launch claim** — not deployed; isolation tests pass locally only.
- **Commercial production:** **NO-GO.** Do not onboard paying customers, store real customer documents, accept live payments or route leads until the production environment, admin provisioning, backup/restore verification, live security header checks and isolation tests in sections 2–4 are complete.

No secret values, connection strings, API keys or customer data are included in this report. Release hygiene: `origin/main` matched `d219380` at verification time; reports are added in the next commit without force-push; `.env`, backups and exports remain out of Git.

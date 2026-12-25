# KAROBIX — Three Environment Report

**Date:** 2026-12-25 (UTC)
**Scope:** `karobix-dev`, `karobix-demo`, `karobix-prod` (Supabase projects and their application environment variables)
**Result:** **1 of 3 environments exists.** `karobix-dev` is preserved and untouched; `karobix-demo` and `karobix-prod` have **not been created**. No data was copied between environments, no Supabase project was deleted, and no paid plan was purchased.

## 1. Environment status

| Environment | Supabase project | Plan / region | Purpose | Status | Database | Private Storage | Application deployment |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Development | `karobix-dev` (ref `pvskzbawxhvmwwfvvgoi`) | Free, `ap-south-1` | Engineering and QA only; never public | **Existing — preserved** | Development database, existing QA/test data | Existing private bucket `karobix-documents` | Local development only; not public |
| Demo | `karobix-demo` | Not created | Public interactive product demo with synthetic data only | **NOT CREATED** | Does not exist | Does not exist | `https://demo.karobix.in` is not deployed; DNS unresolved |
| Production | `karobix-prod` | Not created | Paying restaurant customers and production leads only | **NOT CREATED** | Does not exist | Does not exist | `https://app.karobix.in` is not deployed; DNS unresolved |

No changes were made to `karobix-dev` during this final verification pass. The local `.env` contains `karobix-dev` development values only; its keys are `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`, `PAYMENT_SECRETS_ENCRYPTION_KEY`, `DB_DRIVER`, `STORAGE_DRIVER` (values not reproduced here). That file is Git-ignored and must never be uploaded to Hostinger or reused for demo/production.

## 2. Supabase allowance — exact constraint

| Check | Result |
| --- | --- |
| Available Supabase management access in this session | No management token, CLI login or organisation-admin tool; only the existing `karobix-dev` project keys were available locally. New projects cannot be created from this session. |
| Active Free projects already used | 1 — `karobix-dev` |
| Supabase Free allowance (inspected earlier in this launch cycle) | 2 active projects per organisation |
| Additional active projects required for the requested architecture | 2 — `karobix-demo` and `karobix-prod` |
| Total active projects required | 3 — **one above the current Free allowance** |
| Action taken | None: no project created, deleted or upgraded; no paid expense incurred |

**Safest options (owner decision required):**

| Option | What it gives | Trade-offs |
| --- | --- | --- |
| **A. Owner approves a paid Supabase plan** (Pro was estimated at about US$25/month; confirm current pricing and project allowance in the Supabase dashboard) | One organisation can hold `karobix-dev`, `karobix-demo` and `karobix-prod` as separate active projects | Recurring monthly cost; requires explicit owner approval. Do not purchase until approved. |
| **B. Owner creates/uses a second Supabase organisation on Free** and places one new project there | Three separate projects across two organisations: for example `karobix-dev` + `karobix-prod` in one, `karobix-demo` in another | Requires owner account action and acceptance of Free-plan pause/backup limits; each project still gets its own database, Storage and keys. |
| **C. Use the one remaining Free slot for only one new project** (production first is safer than demo) | `karobix-prod` can be created now; demo remains blocked | Not a full three-environment launch. Never put demo and production in the same project. |

**Do not** quietly combine demo and production in one database/project, reuse `karobix-dev` credentials, delete `karobix-dev`, or copy QA/demo rows into production.

## 3. Required configuration by environment (names only)

Hostinger injects environment variables per website. Set them only in the matching Hostinger Web App environment; never commit them, paste them into chat, or prefix server secrets with `VITE_`.

| Variable | `karobix-dev` (local) | `karobix-demo` app (`demo.karobix.in`) | `karobix-prod` app (`app.karobix.in`) | Notes |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | not set locally (default dev) | `production` | `production` | Required for secure cookies, HSTS/CSP production headers and public-demo guards. |
| `DB_DRIVER` | set in local `.env` (dev; value not reproduced) | `postgres` | `postgres` | SQLite must not be used for hosted app/demo. |
| `DATABASE_URL` | existing dev connection | **new demo** Session Pooler URL (port 5432) | **new production** Session Pooler URL (port 5432) | Separate database per environment. Not present for demo/prod. |
| `STORAGE_DRIVER` | set in local `.env` (dev; value not reproduced) | `supabase` | `supabase` | Local disk is ephemeral on Hostinger. |
| `SUPABASE_URL` | existing dev project URL | new demo project URL | new production project URL | Separate project per environment. |
| `SUPABASE_SECRET_KEY` | existing dev secret key | new demo Secret API key (`sb_secret_…`) | new production Secret API key (`sb_secret_…`) | Server-side only; never expose to Vite. |
| `SUPABASE_STORAGE_BUCKET` | `karobix-documents` | optional; default `karobix-documents` (private) | optional; default `karobix-documents` (private) | App creates/checks the bucket as private; each project has its own bucket. |
| `PAYMENT_SECRETS_ENCRYPTION_KEY` | existing dev key | **new, unique demo key** (64 hex characters or 44-character standard base64) | **new, unique production key** | Encrypts payment gateway secrets at rest; must not be shared between environments. |
| `DEMO_MODE` | dev default on | `true` | `false` | Demo seeds synthetic restaurant and allows demo accounts; production must be explicit `false`. |
| `ALLOW_DEMO_RESET` | not enabled | `false` (explicit) | `false` (explicit) | Public demo blocks reset regardless; local dev reset also requires non-production, platform admin and confirmation phrase. |
| `PUBLIC_SITE_URL` | unset (request origin) | `https://demo.karobix.in` | `https://app.karobix.in` | Canonical origin; no trailing slash. |
| `MARKETING_ALLOWED_ORIGINS` | not needed | not needed | `https://karobix.in,https://www.karobix.in` | Exact-origin CORS for `/api/public/*` only; if unset, derived from `PUBLIC_SITE_URL` + www variant. |
| `PORT` | local default | omit — Hostinger provides it | omit — Hostinger provides it | Do not set manually on Hostinger. |
| `VITE_*` | build-time only | not needed | not needed | `VITE_API_BASE_URL` defaults to `https://app.karobix.in` for the static marketing build; not needed on app/demo. |

Optional fields (`PUBLIC_LEGAL_NAME`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_CONTACT_PHONE`, `PUBLIC_CONTACT_ADDRESS`) remain unset until approved. Live gateway webhook vars (`RAZORPAY_WEBHOOK_SECRET`, `CASHFREE_WEBHOOK_SECRET`, `PAYU_WEBHOOK_SECRET`) are not configured; live payment gateway processing is disabled. `PORT`, `ONEPOS_DB` and `VITE_*` entries detected from `.env.example` should be removed from Hostinger app environments as described in `KAROBIX_HOSTINGER_LAUNCH_REPORT.md`.

## 4. Demo environment design and isolation status

**Intended configuration:** `karobix-demo` project, private Storage, `NODE_ENV=production`, `DEMO_MODE=true`, `ALLOW_DEMO_RESET=false`, `PUBLIC_SITE_URL=https://demo.karobix.in`, and its own database, API keys and encryption key. Demo data must be synthetic only. On an empty demo database, seeding may create the sample restaurant only; never copy `karobix-dev`, QA, or production rows.

**Public-demo guards implemented in code:**

- `publicDemoInstance()` is true only when `NODE_ENV=production` and demo mode is enabled. Hosting the demo without `NODE_ENV=production` would weaken the guard; the Hostinger environment must set it.
- Platform administration (`/api/platform/*`) and implementation-specialist APIs (`/api/impl/*`) return 403 `DEMO_INSTANCE` on the public demo.
- Registration, new organisation creation, adding employee logins, invitations, staff login/role changes, password changes/resets and database reset are blocked with 403 `DEMO_INSTANCE`.
- Platform-administrator sign-in is rejected; the public-demo seed never creates the platform administrator or implementation-specialist accounts.
- Demo owner, manager, cashier, waiter and kitchen roles can sign in to the synthetic restaurant (tested locally).
- Every tenant remains isolated by server-side tenant and branch checks; demo visitors must not read another tenant’s data.

**Evidence (local tests only):** `bun test server/tests` (2026-12-25) ran 5 passing tests in `public demo instance isolation` plus the security test “public production demo blocks platform admin and database reset even if reset flags are on”. Test file: `server/tests/multi-site.test.ts`; totals: 95 pass, 11 skip, 0 fail.

**Live status:** demo project, demo storage, demo hosting and demo workflows are **not deployed or verified**. Local tests are not a substitute for the live HTTPS demo checks required by Part H.

## 5. Production environment requirements

1. **Create `karobix-prod`** under the approved allowance, in `ap-south-1` unless the owner chooses otherwise. Keep `karobix-dev` and `karobix-demo` separate.
2. **Apply schema only:** `DB_DRIVER=postgres DATABASE_URL="<karobix-prod Session Pooler URL>" bun run migrate:pg`. Register and verify all seven migrations `0001` through `0007` (including `0006_refund_remediation.sql` and `0007_website_leads.sql`) in `schema_migrations`. Do not run `migrate:pg-data`, `seed`, or `reset` against production, and do not copy any data from dev/demo/QA.
3. **Startup with `DEMO_MODE=false`** seeds only roles, permissions, plans and help articles; it creates no demo restaurant and no platform administrator.
4. **Provision a real platform administrator** through an approved procedure (register a real account, then set `is_platform_admin` under controlled database access). Never use demo credentials (`platform@demo.onepos.app` or others).
5. **Private Storage:** confirm bucket `karobix-documents` is private (`public=false`) and uses the production project’s credentials only.
6. **Encryption key:** generate a new `PAYMENT_SECRETS_ENCRYPTION_KEY` for production only. Do not reuse the development key.
7. **Backups:** Supabase Free has no automatic backups and pauses projects after 7 days of low activity. Before onboarding paying customers, configure encrypted off-site logical backups with retention and test a restore into a separate approved project/private bucket. The existing drill covers `karobix-dev` only (see section 6).
8. **Application hosting:** deploy `main` to `app.karobix.in` with `DEMO_MODE=false`, `NODE_ENV=production`, `PUBLIC_SITE_URL=https://app.karobix.in`, `MARKETING_ALLOWED_ORIGINS=https://karobix.in,https://www.karobix.in`, and the four secret values above. Verify `/api/health` returns `demoMode:false`, `publicDemo:false`.

## 6. Verification performed and not performed

| Check | Result |
| --- | --- |
| `karobix-dev` backup export and restore drill (2026-12-24, recorded in `KAROBIX_SUPABASE_BACKUP_RESTORE_REPORT.md`) | **Passed in isolation:** 77 tables, 4,667 rows, 14 private Storage objects (76,647 bytes), 17 checksum entries, all 9 restore checks true in temporary PGlite + temp storage. **Not** a live Supabase project restore, not production, not `pg_dump`/`pg_restore`. |
| PostgreSQL integration tests on `karobix-dev` (recorded in `KAROBIX_PARTIAL_REFUND_REMEDIATION_REPORT.md`, 2026-12-25) | **9 pass, 0 fail, 270 assertions** (~211 s) using isolated test tenants; covers PostgreSQL workflow, Smart Import, RBAC/branch/tenant isolation, transactional rollback, documents/OCR, onboarding, full/partial refunds and website leads. |
| Final backend suite (2026-12-25, current code) | 95 pass, 11 skip, 0 fail. Skipped: 10 PostgreSQL integration tests (no `TEST_DATABASE_URL` set) and 1 live Supabase Storage test (no live-test flag). |
| Live Storage test | **Not run**; local configuration tests pass; no live bucket check in this final pass. |
| `karobix-demo` verification | **None** — project does not exist. |
| `karobix-prod` verification | **None** — project does not exist. |
| Data copied into or out of `karobix-dev` during this pass | **None.** No QA or demo data was copied to production; no production data exists. |

## 7. What the owner must provide to finish the three environments

1. Decision on **Option A or B** in section 2 (paid upgrade approval or second organisation).
2. Creation of `karobix-prod` and `karobix-demo` with separate credentials, or grant of management access so they can be created after approval.
3. Secret values entered directly into Hostinger per-website environment settings (never in chat, reports or Git).
4. Approval of the production backup arrangement and retention before customer onboarding.
5. Confirmation of official legal/contact details for public pages and customer documents.

After those exist, the remaining environment work is operational: apply migrations, seed synthetic demo data only, configure private buckets, verify storage and backups, deploy both apps, and complete live isolation tests for demo and production.

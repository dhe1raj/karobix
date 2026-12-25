# KAROBIX Supabase Migration Report

Date: 2026-12-24
Status: **Live development migration to Supabase PostgreSQL and private Storage completed.** This report supersedes the earlier "Phase 2 blocked" status. No production cutover, paid hosting change, commit or push was performed.

## 1. Live result

| Stage | Result | Evidence |
| --- | --- | --- |
| Verify implementation | **Passed** | Typecheck, build, local tests and live checks below |
| Supabase project | **Verified** | `karobix-dev`, project ref `pvskzbawxhvmwwfvvgoi`, organisation Ideaval, Free plan, Mumbai `ap-south-1`, PostgreSQL 17.12 |
| Fresh SQLite backup | **Passed** | `backup/onepos.db.pre-go-live-2026-12-24T15-55-38-288Z.sqlite`; integrity `ok`, 76 tables, 2,938 rows, 0 FK issues, SHA-256 `6be15dd74217b5af85cead106d9c28c31c0932ceff03482b9531614f7eac4422` |
| Connectivity preflight | **Passed** | `ok: true`, identity check `PASSED`, classification `FULLY_MIGRATED`, 0 blockers; `tmp/preflight-final.json` |
| Apply schema | **Passed** | 5 migrations applied `0001`–`0005` in order; 0 pending; 0 checksum mismatches; 76 KAROBIX tables + `schema_migrations` = 77 base tables; RLS 77/77; 64 policies |
| Private Storage bucket | **Passed** | `karobix-documents` created/verified private (`public=false`, 10 MB limit); live Storage test passed |
| SQLite data transfer | **Passed** | 76 tables; source 2,938 rows; target 2,938 rows; inserted 2,938; skipped 0; failed 0; all mismatch lists empty; `ok: true` |
| Repeat transfer | **Passed (idempotent)** | 0 inserted; 2,938 skipped; target 2,938; all mismatch lists empty; `ok: true` |
| Financial reconciliation | **Passed** | All 16 checked areas matched; 0 money mismatches; see `KAROBIX_DATABASE_RECONCILIATION_REPORT.md` |
| Live PostgreSQL tests | **Passed** | 8 passed, 0 failed, 186 expectations; previously skipped tests were executed against `karobix-dev` |
| Live Storage test | **Passed** | 1 passed, 0 failed, 10 expectations |
| Development app cutover | **Passed** | `.env` uses `DB_DRIVER=postgres`, `STORAGE_DRIVER=supabase`; app started, smoke journey passed, restart persistence confirmed |
| Public deployment | **Not performed** | Requires owner approval and production hosting setup; see go-live report checklist |

## 2. Schema and migration details

Project `karobix-dev` was created on the Free plan in `ap-south-1` after the owner approved creating it because the existing account projects were not `karobix-dev`. The Session Pooler connection is used; credentials remain only in the Git-ignored `.env`.

Applied migrations in `schema_migrations`:

| Version | Applied at (UTC) |
| --- | --- |
| `0001` | 2026-12-24T16:04:32.860Z |
| `0002` | 2026-12-24T16:04:33.468Z |
| `0003` | 2026-12-24T16:04:33.744Z |
| `0004` | 2026-12-24T16:04:33.986Z |
| `0005` | 2026-12-24T16:04:34.245Z |

No table was dropped or reset. All 76 KAROBIX tables, their foreign keys, indexes, constraints, tenant/branch relationships, and all 77 RLS-enabled base tables with 64 policies were verified by preflight. RLS is defence in depth only; the backend uses a privileged connection and mandatory session/branch authorization remains in place.

## 3. Data transfer and reconciliation

- Source: read-only `data/onepos.db`, unchanged SHA-256 `b68bba6520d54d3867584ca2a4a4daf69c51994fd19c56d01d463d0a7c9db5ba`.
- Baseline target rows: 2,938 across 76 tables; source rows: 2,938.
- Inserted: 2,938; skipped: 0; failed: 0.
- `countMismatches: []`, `foreignKeyMismatches: []`, `moneyMismatches: []`.
- Financial totals matched exactly, including orders total 8,862,525 paise, invoices 8,598,600 / paid 8,598,600 / refunded 10,000, payments 8,567,100, refunds 10,000, credit notes 41,500, expenses 31,163,700.
- A second live apply inserted 0 and skipped 2,938, proving repeatability without duplicates.
- Full details and evidence files are in `KAROBIX_DATABASE_RECONCILIATION_REPORT.md`.
- Later live tests created isolated QA tenants/documents in `karobix-dev`; these are test artifacts beyond the 2,938-row migrated baseline.

## 4. Live test results (actual)

| Test / check | Result | Notes |
| --- | --- | --- |
| `bun run typecheck` (server + web strict) | **PASS** | Exit 0 |
| `bun run build` | **PASS** | Vite production build exit 0; entry 265.99 kB (gzip 80.43 kB), CSS 70.68 kB (gzip 13.58 kB) |
| `bun test server/tests` (local SQLite) | **PASS** | 65 passed, 9 skipped, 0 failed, 921 assertions across 6 files. Skipped: 8 PostgreSQL tests without `TEST_DATABASE_URL` + 1 gated live Storage test; both suites were run separately against Supabase and passed below. |
| `bun run preflight:supabase` | **PASS** | Exit 0; `ok: true`; 77 base tables, 76 KAROBIX tables, RLS 77/77, 64 policies, pending 0, mismatches 0, bucket private |
| `server/tests/supabase.storage.test.ts` with `SUPABASE_STORAGE_TESTS=true` | **PASS** | 1 passed, 0 failed, 10 expectations (upload, private check, download, signed URL, delete) |
| `server/tests/postgres.integration.test.ts` against `karobix-dev` | **PASS** | **8 passed, 0 failed, 186 expectations**: full restaurant workflow; Smart Import/duplicate flags; RBAC/branch/tenant isolation; failed financial mutation rollback; Documents + OCR import; white-glove onboarding; full refund/cancellation; role matrix and cross-module branch/tenant isolation |
| Full-app smoke (before restart) | **PASS** | Frontend 200, health 200, demo dashboard 200; new QA tenant + order + invoice + payment + private PDF upload/download all 201/200; direct Supabase checks all 1 |
| Full-app smoke (after restart) | **PASS** | Login/tenant/order/invoice PAID/payment SUCCESS/document/product/customer all persisted; direct Supabase checks all 1; **58 module/read checks all 200, 0 failures** |

PostgreSQL integration tests now explicitly cover owner, branch manager, cashier, waiter, kitchen, inventory manager, implementation specialist and platform administrator permissions. Cross-tenant and cross-branch checks cover orders, bills/invoices, payments, refunds, employees, customers (branch-filtered visits/invoices), suppliers, inventory, reports, documents and imports.

## 5. PostgreSQL compatibility and security fixes made during live work

- `server/db/postgres.ts`: `wrapPgError` now rethrows `HttpError` unchanged, so validation/permission/conflict errors inside transactions return their correct 4xx status instead of HTTP 500.
- `server/lib/storage.ts`: Supabase missing-object response (HTTP 400 with inner `statusCode: 404`/`NoSuchKey`) mapped to `FILE_MISSING`.
- `server/routes/dashboard.ts` and `server/routes/reports.ts`: corrected `GROUP BY` clauses for PostgreSQL (`topProducts`, product/category sales, employee performance).
- Branch-scope enforcement added for direct order detail/actions, employee updates/resets/activity/bulk/invitations, Smart Import job list/detail/edit/cancel/approve/branch pinning, kitchen ticket detail/status, and customer detail visits/invoices for branch-scoped users.
- Test harnesses in `server/tests` now force SQLite/local storage for local tests so the Git-ignored `.env` cannot leak live Supabase settings into SQLite tests. PostgreSQL integration test expectations were corrected to the real report path/date-range rule and duplicate-payment HTTP 200 behavior; remote tests use 120-second timeouts.
- Supabase privileged key resolver prefers `SUPABASE_SECRET_KEY` and supports legacy fallback only when preferred is unset; `.env.example` documents placeholders only.

## 6. Application state

- Active development database: Supabase PostgreSQL (`DB_DRIVER=postgres`, `DATABASE_URL` from `.env`, project `pvskzbawxhvmwwfvvgoi`).
- Active development storage: Supabase Storage (`STORAGE_DRIVER=supabase`, private bucket `karobix-documents`).
- Frontend continues to use Hono APIs only; no browser-to-database connection or privileged frontend key exists.
- SQLite source and verified backups remain untouched as rollback reference.
- Development server was started from the production build with `PORT=3210 bun run server/index.ts`; health and frontend returned 200; restart persistence was verified.
- No Supabase Auth migration was done; KAROBIX Argon2id sessions remain. RLS is not used as a substitute for backend authorization.

## 7. Remaining work / not claimed

- **No production deployment or public go-live.** Render Free is development/staging only; an always-on paid host/VPS or managed service, production Supabase project, HTTPS/domain, monitoring, backup schedule and owner approval are still required.
- **No live `pg_dump`/Storage export-restore drill** (tools not installed in this workspace); see backup guide.
- **QA test artifacts** exist in the development Supabase project/database and private bucket.
- Residual security items before public launch: CSP, upload malware scanning, live payment-provider certification, email/SMS delivery, automated browser E2E coverage; KAROBIX Go is a PWA (no APK/AAB).
- No secrets are included in this report; `.env` remains Git-ignored and uncommitted. No Git commit/push was made.

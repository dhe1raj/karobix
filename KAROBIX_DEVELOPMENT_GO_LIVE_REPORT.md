# KAROBIX Development Go-Live Report

Date: 2026-12-24
Status: **Development go-live on Supabase is complete.** KAROBIX runs with Supabase PostgreSQL and private Supabase Storage on the actual `karobix-dev` development project. Public/production deployment was **not** performed and is not claimed.

## 1. Required outcomes

| Question | Actual result |
| --- | --- |
| Supabase authentication succeeded? | **Yes.** The account owner signed in through the Freebuff local browser. No account password was requested or stored. |
| Correct project found? | **Yes, after owner approval to create it.** Existing account projects were not `karobix-dev`; the owner approved creating `karobix-dev` in organisation Ideaval. Project ref `pvskzbawxhvmwwfvvgoi`, Free plan. |
| Mumbai region verified? | **Yes.** Preflight identity check `PASSED`, region `ap-south-1`; Session Pooler host encodes `aws-1-ap-south-1`. |
| All migrations applied? | **Yes.** `0001`–`0005` applied in order at 16:04:32–16:04:34Z; 0 pending; 0 checksum mismatches. |
| How many tables verified? | **76 KAROBIX tables** plus `schema_migrations` = **77 public base tables**, all verified by preflight. |
| How many RLS policies verified? | **64 policies**; RLS enabled on **77/77** base tables. RLS is defence in depth; backend authorization remains mandatory. |
| Which Storage buckets configured? | One private bucket: `karobix-documents` (`public=false`, 10,485,760-byte limit, business-document MIME restrictions). |
| SQLite database transferred? | **Yes.** Existing `scripts/sqlite-to-postgres.ts --apply` transferred all **76 tables / 2,938 rows**; repeat apply was idempotent. |
| Source and destination row counts? | Source **2,938**; destination **2,938** at transfer baseline; 0 count mismatches, 0 FK mismatches, 0 failed rows. |
| Financial reconciliation results? | **Passed.** All 16 checked financial/quantity areas matched; 0 money mismatches. Orders total 8,862,525 paise; invoices 8,598,600 (paid 8,598,600, refunded 10,000); payments 8,567,100; refunds 10,000; expenses 31,163,700. |
| Tenant and branch isolation test results? | **Passed** on live PostgreSQL for all required roles and business modules; see section 3. |
| PostgreSQL integration test results? | **8 passed, 0 failed, 186 expectations** against live `karobix-dev` (previously skipped tests were executed). |
| KAROBIX now uses Supabase? | **Yes for development.** `.env` has `DB_DRIVER=postgres` and `STORAGE_DRIVER=supabase` with bucket `karobix-documents`. SQLite remains the rollback/reference source. |
| Development application runs successfully? | **Yes.** Production build passes; app started on port 3210 with health 200 and frontend 200; live smoke journey, restart persistence and 58 module/read checks passed. |
| What remains blocked? | **Nothing external blocks development go-live.** Production deployment awaits owner approval/hosting; live `pg_dump` and Storage export/restore drills remain undone (tools not installed). |
| What production deployment still requires? | Always-on paid hosting, production Supabase project/plan, protected env vars, HTTPS/domain, backup/restore schedule, monitoring, security hardening and owner approval; see section 6. |

## 2. Live setup, migration and reconciliation

- Supabase project `karobix-dev` (`pvskzbawxhvmwwfvvgoi`) uses PostgreSQL 17.12 in `ap-south-1`. Server-side configuration is stored only in Git-ignored `.env`: `DATABASE_URL`, `SUPABASE_URL`, preferred `SUPABASE_SECRET_KEY` (`sb_secret_...`), `SUPABASE_STORAGE_BUCKET=karobix-documents`, independent 64-hex `PAYMENT_SECRETS_ENCRYPTION_KEY`, `DB_DRIVER=postgres`, `STORAGE_DRIVER=supabase`. No legacy service-role key is needed. `.env.example` has placeholders only.
- Preflight `bun run preflight:supabase` exited 0 with `ok: true`, `FULLY_MIGRATED`, zero blockers (`tmp/preflight-final.json`). It confirmed 5 applied migrations, 77 base tables, 64 policies, RLS 77/77, private bucket reachable and identity/region match.
- SQLite-to-PostgreSQL transfer used the existing migration tool, not a new mechanism. Source `data/onepos.db` SHA-256 remains `b68bba6520d54d3867584ca2a4a4daf69c51994fd19c56d01d463d0a7c9db5ba`. Pre-go-live backup `backup/onepos.db.pre-go-live-2026-12-24T15-55-38-288Z.sqlite` has integrity `ok`, 76 tables, 2,938 rows, 0 FK issues.
- Apply report `tmp/pg-migration-apply.json`: `ok: true`, 76 tables, inserted 2,938, skipped 0, failed 0, all mismatch lists empty, source sums equal target sums. Rerun report `tmp/pg-migration-apply-rerun.json`: inserted 0, skipped 2,938, target 2,938, all mismatches empty.
- Later QA tests added isolated `@qa.onepos.test` tenants and test documents to the development project; these are test artifacts beyond the 2,938-row migrated baseline. Source SQLite was not modified.

## 3. Security, roles and isolation (live PostgreSQL)

KAROBIX Argon2id authentication, HttpOnly session cookies, RBAC and backend authorization are retained. Supabase Auth was not introduced. The backend uses a privileged database connection (which bypasses RLS), so server-side tenant/branch checks are mandatory.

Live test `role matrix and branch/tenant isolation across business modules on PostgreSQL` passed (part of 8/8 PostgreSQL tests):

| Role / boundary | Verified live result |
| --- | --- |
| Owner | Full tenant operations; created branches/staff/products/orders; approved pending refund; platform overview denied 403. |
| Branch manager | Own-branch access works; cross-branch order detail/request-bill/cancel, invoice, payment, refund approval, employee update/reset/activity, document metadata/download, import detail/cancel all 403; branch B report gross 0; inventory pinned to branch B (quantity 0); employee/import/invoice lists exclude branch A records; customer detail excludes branch A invoices. |
| Cashier | Creates invoice and records payment in own branch (201); branch creation (403), inventory (403), reports (403), refund approval after request (403). |
| Waiter | Own order and tables (200); invoice creation, inventory, reports, employees, documents and imports denied 403. |
| Kitchen | Board read and ticket status update (200); orders, invoices and payments denied 403. |
| Inventory manager | Inventory, suppliers, supplier creation and reports (200/201); payments and employees denied 403. |
| Implementation specialist | `/api/impl/overview` 200; organisation, employees and platform overview denied 403; no business-admin access. |
| Platform administrator | `/api/platform/overview` 200 with tenant list; specialist/owner access to platform overview denied 403. |
| Cross-tenant isolation | Other tenant receives 404 for orders, invoices, payments, refunds, employees, customers, suppliers, documents and imports; lists contain no other-tenant records; inventory contains no other-tenant ingredients; report gross 0. |

Isolation coverage includes orders, bills/invoices, payments, refunds, employees, customers (tenant-wide profile with branch-filtered visits/invoices), suppliers (tenant-scoped by schema; cross-tenant denied), inventory (branch stock balances and branch movement filter), reports, documents and imports. Branch-scope gaps found during live testing were fixed in order detail/actions, employee admin, imports (including branch pinning on create), kitchen tickets and customer detail sub-records.

## 4. Test results

| Check | Result |
| --- | --- |
| `bun run typecheck` (server + web) | **PASS** (exit 0) |
| `bun run build` | **PASS** (Vite production build; entry 265.99 kB gzip 80.43 kB, CSS 70.68 kB gzip 13.58 kB) |
| `bun test server/tests` (local SQLite) | **PASS** — 65 passed, 9 skipped, 0 failed, 921 assertions across 6 files. Skipped are the 8 gated PostgreSQL tests and 1 gated live Storage test, run separately below. |
| Live PostgreSQL suite (`TEST_DATABASE_URL=<Supabase dev> ALLOW_SUPABASE_DEV_TESTS=true bun test server/tests/postgres.integration.test.ts`) | **PASS** — 8 passed, 0 failed, 186 expectations: restaurant workflow (order/KOT/invoice/payment/stock/report), Smart Import duplicates, RBAC/isolation, transaction rollback, Documents/OCR, white-glove onboarding, full refund/cancellation, role matrix. |
| Live Storage suite (`SUPABASE_STORAGE_TESTS=true bun test server/tests/supabase.storage.test.ts`) | **PASS** — 1 passed, 0 failed, 10 expectations: private bucket upload/download/signed URL/delete. |
| Full-app smoke (before restart) | **PASS** — frontend 200, health 200, demo dashboard 200; new QA tenant + order + invoice + payment + private PDF upload/download all 201/200; direct Supabase queries found order, PAID invoice, SUCCESS payment, Supabase-stored document and download log. |
| Restart persistence | **PASS** — after stopping and restarting the app, login/tenant/order/PAID invoice/SUCCESS payment/document download/product/customer all persisted; direct Supabase checks all 1. |
| Full-app module read smoke after restart | **PASS** — 58/58 checks returned HTTP 200, 0 failures (including all 14 report types). |
| Preflight | **PASS** — exit 0, `ok: true`. |

No secret values appear in logs, reports, build output or browser variables. The `.env` file is uncommitted and ignored; no Git commit or push was made.

## 5. Application modules tested (live/API and regression)

All endpoints below were exercised against the running app on Supabase (58 read checks plus the write smoke and live integration suite). Browser click-through of every screen was not repeated; the built frontend was served successfully and route chunks build cleanly.

| # | Module | Result | Notes |
| --- | --- | --- | --- |
| 1 | Owner dashboard | **Passed** | Live `/api/dashboard` 200 after SQL fix; persisted smoke read; local acceptance checks. |
| 2 | Restaurant registration | **Passed** | Live `/api/auth/register` + `/api/onboarding` 201; login 200. |
| 3 | Branch management | **Passed** | Live `/api/branches` 200; branches created in integration/smoke. |
| 4 | Table management | **Passed** | Live `/api/tables`, `/api/areas`, `/api/reservations` 200; table creation 201. |
| 5 | Menu management | **Passed** | Live `/api/menu`, `/api/menu/bootstrap`, `/api/stations` 200; category/product creation in integration/smoke. |
| 6 | POS and billing | **Passed** | Live invoice creation, payment, billing summary 200/201; local acceptance checks. |
| 7 | Orders and KOT | **Passed** | Live order creation, order read, kitchen ticket workflow; KOT status updates passed. |
| 8 | Kitchen display | **Passed** | Live `/api/kitchen/board` 200 and ticket status PATCH 200 (ACCEPTED in role test; full ACCEPTED→PREPARING→READY→SERVED in workflow test). |
| 9 | KAROBIX Go | **Passed (API + build; UI not clicked)** | `/api/go/shift` 200; Go pages build as route chunks and use shared tables/menu/orders endpoints. No browser visual recheck. |
| 10 | Payments and refunds | **Passed** | Live cash payment 201, payment read 200, refund request/approve, full refund + cancellation test passed. |
| 11 | Inventory | **Passed** | Live inventory, stock movements 200; stock deduction and branch balance checks passed. |
| 12 | Suppliers | **Passed** | Live suppliers 200, supplier create 201, purchase orders/goods receipts 200; receiving tested locally. |
| 13 | Expenses | **Passed** | Live `/api/expenses` 200; local regression tests passed. |
| 14 | Employees | **Passed** | Live employees, invitations, roles, login history 200; staff creation/role boundaries tested live. |
| 15 | Attendance | **Passed** | Live `/api/attendance`, `/api/shifts` 200; local upgrade checks passed. |
| 16 | Customer management | **Passed** | Live customers list/detail 200; creation and tenant/branch filtering tested live. |
| 17 | Reports | **Passed** | All 14 report types returned 200 on live PostgreSQL; CSV export tested in local acceptance suite. |
| 18 | Smart Import and OCR | **Passed** | Live Smart Import jobs/types 200; manual JSON import + OCR image Tesseract test passed on PostgreSQL; document upload/download worked. |
| 19 | Documents | **Passed** | Live private Supabase Storage upload/download; metadata/access log; branch/tenant isolation; persisted after restart. |
| 20 | Onboarding | **Passed** | Live `/api/onboarding-requests/mine` 200; white-glove request/claim/authorisation/launch flow passed in PostgreSQL integration and local upgrade tests. |
| 21 | Help Centre | **Passed** | Live `/api/help/articles` and article 200; local help/search checks passed. |

## 6. What remains for production

**Not done / blocked pending owner decisions:**
- Public/production deployment and paid hosting. Render Free (`render.yaml`, Docker runtime) is development/staging only; it sleeps and has limits. Do not treat it as always-on production.
- Production Supabase project/plan and production-owned credentials; the current project is the Free development project.
- Live `pg_dump` export and Storage object export/restore drill (client tools not installed here).
- Cleanup or isolation of QA test tenants/documents in the development project if a clean dev demo is desired.
- Browser-based visual/E2E coverage across all screens; only API, build, smoke and local regression tests were run.

**Production deployment checklist (requires owner approval before any deploy or paid charge):**
1. Choose an always-on hosting target for Bun + Hono (paid Render instance, VPS/container, or managed container service) with the existing `Dockerfile`/Bun runtime and HTTPS domain.
2. Provision a production Supabase project on an appropriate plan (or approved alternative) with PostgreSQL and a private Storage bucket; do not reuse development QA data.
3. Set protected hosting env vars only: `NODE_ENV=production`, `DB_DRIVER=postgres`, `STORAGE_DRIVER=supabase`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `PAYMENT_SECRETS_ENCRYPTION_KEY`, `SUPABASE_STORAGE_BUCKET=karobix-documents`, `DEMO_MODE=false`, `ALLOW_DEMO_RESET=false`. Never expose secrets to frontend/Vite.
4. Run preflight against the production target; apply migrations; use a controlled production data plan (no QA data); take verified backups before cutover.
5. Configure health checks (`/api/health`), centralised logs, error/uptime monitoring, pool/connection alerts, backup schedule and offsite encrypted backups.
6. Drill PostgreSQL restore and Storage restore in a separate test environment; document RTO/RPO.
7. Add production security items as needed: reverse-proxy/app CSP, malware scanning for uploads, email/SMS delivery, live payment gateway hosted checkout/certification, rate limiting review, HTTPS-only cookies/headers.
8. Obtain explicit owner approval for hosting cost and production cutover; deploy; verify login, dashboard, orders, billing, payments, documents and reports; record rollback plan (SQLite/rollback snapshot and previous deployment).

## 7. Evidence

- `tmp/preflight-final.json` — latest live preflight
- `tmp/pg-migration-apply.json`, `tmp/pg-migration-apply-rerun.json`, `tmp/sqlite-dry-run.json` — transfer/reconciliation evidence
- `tmp/go-live-smoke-1.json`, `tmp/go-live-smoke-2.json` — full-app smoke, restart persistence and 58 module checks
- `KAROBIX_SUPABASE_SETUP_REPORT.md`, `KAROBIX_SUPABASE_MIGRATION_REPORT.md`, `KAROBIX_DATABASE_RECONCILIATION_REPORT.md`, `KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md`, `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md`

No passwords, API keys, connection strings or encryption keys are included in this report.

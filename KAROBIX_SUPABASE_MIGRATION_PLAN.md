# KAROBIX Supabase PostgreSQL Migration Plan

Status: Implemented in code; live Supabase apply and cutover are pending credentials and verification. This document describes the plan actually followed and the remaining controlled steps.

## 1. Goals and constraints

- Keep **Bun + Hono** backend and **React + Vite + Tailwind** frontend. Do not connect the browser to PostgreSQL.
- Use **Supabase PostgreSQL** as the cloud database and **Supabase Storage** for private files.
- Keep **Postgres.js** as the only PostgreSQL client, server-side only.
- Keep KAROBIX authentication (Argon2id, hashed session tokens, HttpOnly cookies, RBAC, branch scope). Do **not** use Supabase Auth.
- Keep **SQLite** available for local development, comparison and rollback. Never modify `data/onepos.db` destructively.
- Use one shared database with `tenant_id` isolation for many restaurants; no database per restaurant.
- Treat Supabase project `karobix-dev` (Mumbai `ap-south-1`) as a **development** database only. No production cutover or live restaurant data transfer.

## 2. Architecture

```
React/Vite/Tailwind (browser)
        |  HTTPS /api/* (session cookie)
        v
Bun + Hono server (existing hosting)
        |-- DB_DRIVER=postgres --> Postgres.js pool --> Supabase PostgreSQL
        |-- DB_DRIVER=sqlite   --> bun:sqlite         --> data/onepos.db (fallback)
        |-- STORAGE_DRIVER=supabase --> Supabase Storage API (private bucket, service key server-only)
        |-- STORAGE_DRIVER=local    --> data/uploads (dev fallback)
```

Default `DB_DRIVER` and `STORAGE_DRIVER` remain `sqlite` and `local` until development cutover is explicit.

## 3. Environment and connection method

Server-only variables (never prefixed with `VITE_`, never committed):

| Variable | Purpose |
| --- | --- |
| `DB_DRIVER=postgres` | Selects PostgreSQL adapter. Omit or set `sqlite` for fallback. |
| `DATABASE_URL` | PostgreSQL connection string. Required for postgres driver. |
| `PG_POOL_MAX` | Optional pool size, default 5, clamped 1–20. |
| `STORAGE_DRIVER=supabase` | Selects Supabase Storage. |
| `SUPABASE_URL` | Project URL. |
| `SUPABASE_SECRET_KEY` | **Preferred** server-only Supabase Secret API key (`sb_secret_...`) for Storage. Never send to browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional legacy fallback only when `SUPABASE_SECRET_KEY` is not set. Never both required. Never send to browser. |
| `SUPABASE_STORAGE_BUCKET` | Private bucket name, default `karobix-documents`. |
| `PAYMENT_SECRETS_ENCRYPTION_KEY` | AES-256-GCM key: exactly 64 hexadecimal characters (32 bytes) or 44-character standard base64 (32 bytes, ending with `=`). |
| `ALLOW_DEMO_RESET=false` | Extra local-only reset guard. |

**Connection choice:** Use the Supabase **Session Pooler** connection string (port 5432, IPv4-compatible) for the persistent Bun/Hono backend when the runtime cannot reach the direct IPv6 endpoint. If the backend platform is serverless or opens short-lived connections, use the **Transaction Pooler** (port 6543). The adapter sets `prepare: false` for PgBouncer compatibility, a small pool, idle timeout 20 s and max lifetime 30 min. Create one process-level client, not one connection per browser request. SSL is required for non-local hosts.

## 4. Migration phases

### Stage 1 — Baseline and backup (done)
- Verify Git branch/status and runtime versions.
- Verify audit findings from code (prior audit file was missing).
- Inventory SQLite: 76 tables, 2,938 rows, 123 foreign keys, 0 FK violations.
- Create and verify read-only backup `backup/onepos.db.verified-2026-12-24T19-45-00Z.sqlite` (integrity `ok`, SHA-256 recorded in the backup guide). Keep the existing pre-Supabase backup untouched.

### Stage 2 — Security and financial fixes (done)
- Gate demo reset; disable on public deployment.
- Encrypt gateway secrets with AES-256-GCM; add legacy migration script.
- Fix tax-inclusive/exclusive billing, CGST/SGST/IGST and HSN.
- Fix fully refunded invoice cancellation, refund branch checks, document branch checks and reconciliation permissions.
- Add regression tests (`server/tests/security.test.ts`). See `KAROBIX_SECURITY_REMEDIATION_REPORT.md`.

### Stage 3 — PostgreSQL schema and data layer (done in code)
- Versioned migrations in `server/db/migrations/`:
  - `0001_initial_schema.sql` — full 76-table schema with constraints/indexes.
  - `0002_rls_and_tenant_policies.sql` — initial tenant RLS.
  - `0003_storage_metadata_and_indexes.sql` — storage provider/bucket/path columns and indexes.
  - `0004_rowid_order_and_constraints.sql` — `seq` ordering columns/indexes replacing SQLite rowid ordering.
  - `0005_rls_coverage.sql` — RLS on every table with `tenant_id`, child-table policies, deny-by-default on global tables.
- `server/db/postgres.ts` implements `initSchema/all/get/run/tx/exec/close`, SQL placeholder translation, SQLite idiom adaptation, safe errors, migration checksums and advisory lock.
- `server/db.ts` switches between SQLite and PostgreSQL with awaited async functions used by all routes/services.

### Stage 4 — Supabase Storage (done in code, live untested)
- `server/lib/storage.ts` and `server/services/documents.ts` store provider/bucket/path metadata in PostgreSQL.
- Bucket must be private; server checks and refuses a public bucket, and creates the private bucket with a 10 MB file limit if missing.
- Object paths use sanitised `tenants/<tenantId>/<branch>/<storedName>` segments; file names are random UUIDs.
- Downloads remain authenticated backend routes; optional signed URLs expire in 30–300 seconds. OCR/Smart Import reads the stored original through the same backend service.

### Stage 5 — Controlled data transfer (dry-run verified; live apply blocked)
1. Confirm `DATABASE_URL` points to the development/test target only, never production.
2. Run the read-only preflight first: `bun run preflight:supabase` (env presence, project ref/region identity, server version, privileges, existing tables, migration history, Storage bucket check; no writes). Stop on any blocker or unexpected schema.
3. Run dry-run: `bun run scripts/sqlite-to-postgres.ts --report tmp/pg-migration-dry-run.json`.
4. Apply schema: `bun run migrate:pg` (only when preflight classifies the target as `EMPTY_READY_FOR_MIGRATION`).
5. Apply data: `bun run scripts/sqlite-to-postgres.ts --apply --report tmp/pg-migration-apply.json`.
5. Check the report: `failedRows`, `countMismatches`, `foreignKeyMismatches`, `moneyMismatches`, and `ok: true`.
6. Retry is safe: IDs are preserved and `ON CONFLICT DO NOTHING` prevents duplicate rows.
7. Never dual-write from the application during transfer.

### Stage 6 — PostgreSQL integration tests (ready, blocked)
- `server/tests/postgres.integration.test.ts` runs against `TEST_DATABASE_URL` only. Destructive schema reset happens only with `ALLOW_TEST_SCHEMA_RESET=true` on a local or test/ci-named database. For the shared Supabase development project, set `ALLOW_SUPABASE_DEV_TESTS=true`: tests are non-destructive, create unique QA tenants (`@qa.onepos.test`) and never drop tables.
- Covers auth/session/logout, order → KOT → invoice → payment/idempotency, stock deduction, sales report, full refund and cancellation, Smart Import approval and duplicate detection, OCR import, Documents metadata/download, white-glove onboarding request, RBAC, branch/tenant isolation and transaction rollback.
- Run dedicated test DB: `TEST_DATABASE_URL="postgres://.../karobix_test" ALLOW_TEST_SCHEMA_RESET=true bun test server/tests/postgres.integration.test.ts`.
- Run shared dev project (non-destructive): `TEST_DATABASE_URL="postgres://..." ALLOW_SUPABASE_DEV_TESTS=true bun test server/tests/postgres.integration.test.ts`.
- Live Storage test is gated on `SUPABASE_STORAGE_TESTS=true` and a unique private test object; optional `SUPABASE_STORAGE_EXPIRY_TEST=true` adds a 31-second signed-URL expiry check.

### Stage 7 — Development cutover (not performed)
When credentials and tests succeed:
1. Set `DB_DRIVER=postgres`, `DATABASE_URL`, `STORAGE_DRIVER=supabase`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (preferred; legacy `SUPABASE_SERVICE_ROLE_KEY` fallback only), `PAYMENT_SECRETS_ENCRYPTION_KEY` in the development environment.
2. Run `bun run migrate:pg`, migrate any plaintext gateway secrets, verify storage bucket privacy and upload/download a test document.
3. Run the PostgreSQL integration tests and a manual smoke test of owner, cashier, KDS and KAROBIX Go.
4. Keep `data/onepos.db` and its backups unchanged for rollback. To roll back, set `DB_DRIVER=sqlite` and `STORAGE_DRIVER=local`.

### Stage 8 — Production readiness (separate decision, not done)
- Move off Render Free to an always-on host (paid instance or small VPS) with HTTPS, backups, monitoring and a CSP.
- Perform a restore drill, load/usage measurements, and review Supabase plan limits.
- Migrate real customer data only with explicit authorisation and a fresh verified backup.

## 5. Tenant isolation and RLS

- Application authorization remains mandatory: tenant and branch come from the authenticated server session.
- The backend database role is the table owner/service role and bypasses RLS. Therefore RLS does not replace route checks; it exists to protect direct Supabase Data API access by anon/authenticated roles.
- Policies compare `tenant_id` with `current_setting('app.tenant_id', true)` and allow `app.is_platform_admin='true'`; child tables use parent `EXISTS` checks. Global tables without tenant scope have RLS enabled and no permissive policy (deny by default for non-owner roles).
- A future restricted runtime role must use `SET LOCAL app.tenant_id = ...` inside the same transaction.
- Never expose `SUPABASE_SECRET_KEY`, legacy `SUPABASE_SERVICE_ROLE_KEY` or database credentials to the frontend. No `VITE_DATABASE_URL`, `VITE_SUPABASE_SECRET_KEY` or `VITE_SUPABASE_SERVICE_ROLE_KEY`.

## 6. Cost and scalability discipline

- Start with one Supabase Free project and one backend for about 5 test tenants.
- Share one database across restaurants with `tenant_id` isolation; do not create one project per restaurant.
- Keep one bounded connection pool; avoid per-request connections; use background work in PostgreSQL or the existing server process only when needed.
- Monitor database size, Storage usage, egress, connection count, slow queries, API latency and background job backlog before upgrading plans. No exact restaurant capacity is promised without measured usage.

## 7. Rollback principles

- Source SQLite is never deleted or overwritten by transfer.
- Application rollback is a configuration switch (`DB_DRIVER=sqlite`, `STORAGE_DRIVER=local`) while the SQLite file remains intact.
- Do not write to both databases simultaneously.
- Do not deploy or switch production automatically.

## 8. Definition of done for live migration (currently unmet items)

- [x] Schema migrations authored and validated on a PostgreSQL engine (PGlite).
- [x] Data transfer dry-run, FK validation and financial sums verified on source.
- [x] Data preflight on PostgreSQL engine (PGlite): 2,938 rows, 0 errors, 0 mismatches.
- [ ] Live Supabase project reachable with `DATABASE_URL`.
- [ ] `migrate:pg` and `sqlite-to-postgres --apply` executed against `karobix-dev` or test database.
- [ ] Live reconciliation report with `ok: true`.
- [ ] PostgreSQL integration tests executed with `TEST_DATABASE_URL`.
- [ ] Supabase Storage live upload/download/privacy test.
- [ ] Explicit development cutover and manual multi-role smoke test.

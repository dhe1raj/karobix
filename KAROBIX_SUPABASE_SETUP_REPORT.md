# KAROBIX Supabase Setup Report

Date: 2026-12-24
Scope: live development setup of Supabase PostgreSQL and private Supabase Storage for KAROBIX.
Status: **COMPLETE for the development project `karobix-dev`**. No production deployment, paid hosting change, or Git commit was made.

## 1. Result summary

| Item | Result |
| --- | --- |
| Supabase account authentication | **Succeeded** through the Freebuff local browser session. The account owner signed in interactively. No Supabase account password was requested, printed, stored, or used in project files. |
| Correct project | **Found/created and verified.** Existing projects were not `karobix-dev`; the owner explicitly approved creating a new Free-plan project in organisation Ideaval. Project name `karobix-dev`, project reference `pvskzbawxhvmwwfvvgoi`, region Mumbai `ap-south-1`, PostgreSQL 17.12. |
| Database connection | Supabase Session Pooler: host `aws-1-ap-south-1.pooler.supabase.com`, port `5432`, database `postgres`, user kind `postgres.<project-ref>`. The complete connection string is stored only in the Git-ignored `.env` and is not reproduced here. |
| Server API key | Modern `SUPABASE_SECRET_KEY` (`sb_secret_...`) is configured and used. The legacy `SUPABASE_SERVICE_ROLE_KEY` fallback is not set. The key value is never printed or stored in reports/source. |
| Encryption key | Independent 64-hex-character (32-byte) `PAYMENT_SECRETS_ENCRYPTION_KEY` generated locally and stored only in `.env`. It is separate from the database password and Supabase API key. |
| Environment isolation | `.env` is present and Git-ignored; `.env.*` are ignored while `.env.example` remains a safe placeholder template. No secrets use `VITE_` prefixes. |
| Preflight | `bun run preflight:supabase` exited 0 with `ok: true`, identity check `PASSED`, classification `FULLY_MIGRATED`, zero blockers. Saved output: `tmp/preflight-final.json`. |
| Schema migrations | All 5 existing migrations applied in order; zero pending, zero checksum mismatches. |
| Tables | 77 public base tables: 76 KAROBIX tables plus `schema_migrations`. |
| RLS | Enabled on 77/77 public base tables; 64 policies present. |
| Storage | One private bucket `karobix-documents`, `public=false`, file-size limit 10,485,760 bytes, allowed business-document MIME types matching the app upload rules. Bucket creation was verified and the live Storage test passed. |
| Application mode | `.env` sets `DB_DRIVER=postgres` and `STORAGE_DRIVER=supabase` with bucket `karobix-documents`. The full app ran on Supabase with health and frontend both HTTP 200. |

## 2. Preflight details (live project)

Latest preflight: `tmp/preflight-final.json` (generated 2026-12-24T16:41:54Z).

- Project reference: `pvskzbawxhvmwwfvvgoi`
- Expected/observed database region: `ap-south-1` (`identityCheck: PASSED`)
- Server: PostgreSQL 17.12 on aarch64 Linux
- Privileges: schema usage/create and database connect/create/temp present; not superuser; RLS bypass applies to the owner/service connection, so backend authorization remains mandatory.
- `schema_migrations` applied versions: `0001` (16:04:32.860Z), `0002` (16:04:33.468Z), `0003` (16:04:33.744Z), `0004` (16:04:33.986Z), `0005` (16:04:34.245Z); all checksums recorded.
- Pending migrations: none. Checksum mismatches: none. Unexpected tables: none.
- Storage probe: bucket reachable, exists, `public=false`, limit 10,485,760, private access check passed.

## 3. Implementation changes that enabled live setup

- `server/lib/supabase-config.ts`: shared server-side resolver preferring `SUPABASE_SECRET_KEY` (`sb_secret_...`) with optional legacy fallback only when the preferred key is unset; safe errors without key values.
- `server/lib/storage.ts`: private-bucket Supabase Storage driver and server-mediated access. Fixed Supabase missing-object handling: Supabase returns HTTP 400 with an inner `statusCode: "404"` / `code: "NoSuchKey"`, now mapped to `FILE_MISSING`.
- `server/db/postgres.ts`: Postgres.js adapter with pool limits, PgBouncer-compatible `prepare: false`, SSL for non-local hosts, checksummed migrations, and preservation of `HttpError` through transaction/query wrappers so application 4xx errors are not converted to HTTP 500.
- `server/routes/dashboard.ts` and `server/routes/reports.ts`: PostgreSQL-compatible `GROUP BY` clauses for product/category/employee reports; these were found during the full-app live check.
- `server/routes/orders.ts`, `employees.ts`, `imports.ts`, `kitchen.ts`, `customers.ts`: added branch-scope enforcement found during live RBAC/isolation testing.
- `server/tests/*.test.ts`: local tests now force `DB_DRIVER=sqlite` and `STORAGE_DRIVER=local` so `.env` cannot make SQLite regression tests inherit the live PostgreSQL/Storage settings.

The existing KAROBIX Argon2id authentication and HttpOnly session cookies are retained. Supabase Auth was **not** added. Backend authorization remains the primary tenant/branch control; RLS is defence in depth only.

## 4. Storage configuration and live verification

- Bucket: `karobix-documents`
- Private: yes (`public=false`)
- File-size limit: 10,485,760 bytes (10 MB)
- Access model: authenticated KAROBIX API routes; short-lived server-side signed URLs (30-300 seconds); object paths under `tenants/<tenantId>/<shared|branchId>/<storedName>`; metadata and ownership in PostgreSQL `documents`.
- Live Storage test command: `SUPABASE_STORAGE_TESTS=true bun test server/tests/supabase.storage.test.ts` — **1 passed, 0 failed**, 10 assertions. It verifies private bucket upload, download, signed URL, privacy and delete.
- Full-app smoke: a private PDF was uploaded through `/api/documents`, downloaded with authentication, confirmed as `storage_provider='supabase'`, and downloaded again after server restart.

## 5. Security and secret handling

- `.env` contains `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`, `PAYMENT_SECRETS_ENCRYPTION_KEY`, `DB_DRIVER`, `STORAGE_DRIVER` and is Git-ignored. No values are included in reports, source, or frontend variables.
- The local generated database password was kept only in the Git-ignored environment configuration during setup; the temporary password helper file was removed during cleanup.
- Preflight validates variable presence/format and reports lengths or key source, never values.
- No Supabase account password was requested or stored. Authentication was completed by the account owner through the Freebuff browser.
- No public bucket, anonymous document URL, direct browser database connection, or public deployment was created.

## 6. Remaining setup-related items

- Development project only; Supabase Free has inactivity/limit/backup limitations.
- Live PostgreSQL `pg_dump` and Storage object export/restore drill were **not** executed because `pg_dump`/Supabase CLI are not installed here; see `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md`.
- QA integration and smoke tests created isolated QA tenants/documents in the development project. They are development test artifacts, not migrated restaurant data.
- Production hosting requires a separate always-on hosting decision and owner approval; see `KAROBIX_DEVELOPMENT_GO_LIVE_REPORT.md` for the deployment checklist.

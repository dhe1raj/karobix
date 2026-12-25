# KAROBIX PostgreSQL Operations Guide

Date: 2026-12-24
Audience: developers and operators running KAROBIX with Supabase PostgreSQL and Supabase Storage.

## 1. Current live development state

The development workspace is connected to the actual Supabase development project:

- Project: `karobix-dev`, project reference `pvskzbawxhvmwwfvvgoi`
- Region: Mumbai `ap-south-1`; PostgreSQL 17.12; Free plan
- Connection method: Supabase Session Pooler (`aws-1-ap-south-1.pooler.supabase.com`, port 5432, database `postgres`)
- Active `.env` drivers: `DB_DRIVER=postgres`, `STORAGE_DRIVER=supabase`, `SUPABASE_STORAGE_BUCKET=karobix-documents`
- Schema: 5/5 migrations applied, 76 KAROBIX tables plus `schema_migrations` (77 base tables), RLS enabled 77/77, 64 policies
- Private bucket: `karobix-documents` (`public=false`, 10 MB limit)
- Preflight: `bun run preflight:supabase` → `ok: true`, identity `PASSED`, `FULLY_MIGRATED` (`tmp/preflight-final.json`)
- Verified app start command: `PORT=3210 bun run server/index.ts` (production `dist/` build served by Hono; health and frontend return HTTP 200)

SQLite (`data/onepos.db` and verified backups) remains the local rollback/reference source. `.env` is Git-ignored and uncommitted. No production deployment was made.

## 2. Environment variables (server-side only)

Never prefix secrets with `VITE_`; never put them in frontend code, screenshots, logs, reports, or Git. `.env` and `.env.*` are ignored (`.env.example` is the placeholder template).

```bash
# Local SQLite fallback / rollback
DB_DRIVER=sqlite
ONEPOS_DB=data/onepos.db
STORAGE_DRIVER=local

# Cloud development target (Supabase)
NODE_ENV=development
DB_DRIVER=postgres
DATABASE_URL=postgres://...            # Session Pooler URL; value only in protected .env
PG_POOL_MAX=5
STORAGE_DRIVER=supabase
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SECRET_KEY=<sb_secret_...>    # preferred server-side key
# SUPABASE_SERVICE_ROLE_KEY=<...>      # optional legacy fallback only when preferred key is unset
SUPABASE_STORAGE_BUCKET=karobix-documents
PAYMENT_SECRETS_ENCRYPTION_KEY=<64-hex-or-44-char-base64-key>  # independent AES-256-GCM key
DEMO_MODE=true                         # set false for private/public deployments
ALLOW_DEMO_RESET=false
```

- The independent 64-hex `PAYMENT_SECRETS_ENCRYPTION_KEY` was generated locally and is stored only in `.env`. Back it up separately from the database; losing it makes stored gateway secrets unrecoverable.
- The secret resolver (`server/lib/supabase-config.ts`) prefers `SUPABASE_SECRET_KEY` even if both keys are present, falls back to legacy only when preferred is unset, and fails safely without printing key values.
- Local SQLite tests force `DB_DRIVER=sqlite` and `STORAGE_DRIVER=local` in their child server processes so `.env` cannot make regression tests use the live Supabase project.

## 3. Connection and adapter behaviour

- The persistent Bun/Hono backend uses the Supabase **Session Pooler** connection string (port 5432, IPv4-compatible). For future serverless/short-lived deployments use the Transaction Pooler (port 6543); the adapter already sets `prepare: false`.
- Postgres.js adapter (`server/db/postgres.ts`) uses SSL `require` for non-local hosts, a bounded pool (default 5, `PG_POOL_MAX` clamped 1–20), connect timeout 15 s, idle timeout 20 s and max lifetime 30 min.
- The adapter preserves application `HttpError` values through query/transaction wrappers so validation, permission, conflict and missing-record responses keep their intended 4xx status instead of becoming HTTP 500.
- Connection/query errors are sanitised; connection strings/passwords are not logged.
- Current live full-app evidence: 58 module/read checks returned HTTP 200 after a server restart on Supabase.

## 4. Preflight

```bash
bun run preflight:supabase
# Optional JSON report:
bun run preflight:supabase -- --report tmp/preflight-final.json
```

The read-only preflight checks required variables without printing values, validates project reference consistency between `SUPABASE_URL` and `DATABASE_URL`, checks region `ap-south-1`, connects read-only, reports PostgreSQL version and privileges, existing public tables, schema_migrations history and checksum mismatches, RLS/policy counts and private Storage bucket status. It exits non-zero on missing env, identity mismatch, unexpected tables, partial history, checksum conflict, public bucket or failed Storage auth.

Current result: exit 0; 77 base tables; 76 KAROBIX tables; 64 policies; pending/mismatches 0; bucket exists and is private. Live integration and smoke tests created isolated QA records after migration; the migrated baseline is documented in `KAROBIX_DATABASE_RECONCILIATION_REPORT.md`.

## 5. Migrations

Migrations are in `server/db/migrations/`. The runner applies them in filename order in transactions, records version/name/checksum/applied time in `schema_migrations`, uses a transaction-scoped advisory lock, and refuses edited applied migrations.

> Git state at final acceptance (2026-12-24): the migrations, migration runner and related application work are still **uncommitted/untracked** in the worktree (`git status` shows `?? server/db/`, `?? server/migrations/`, `?? scripts/` and modified files). No commit was made without owner approval. Commit the migration scripts and application changes before handoff; until then, "all migrations are version-controlled" is not met.

```bash
# Apply pending migrations to the configured PostgreSQL target (safe to repeat)
bun run migrate:pg
# Server also runs initSchema() at startup when DB_DRIVER=postgres
bun run start
```

Rules:
- Never edit an applied migration; add the next numbered migration.
- Never reset/drop the database to fix a migration error.
- `bun run migrate` is the SQLite migration runner and creates a SQLite backup first; use `bun run migrate:pg` for PostgreSQL.

Applied versions: `0001` (16:04:32.860Z), `0002` (16:04:33.468Z), `0003` (16:04:33.744Z), `0004` (16:04:33.986Z), `0005` (16:04:34.245Z) on 2026-12-24. Pending: none. Checksum mismatches: none.

## 6. SQLite-to-PostgreSQL data transfer

```bash
# Read-only dry-run
bun run scripts/sqlite-to-postgres.ts --report tmp/sqlite-dry-run.json

# Apply to a verified development/test target only (source is read-only)
DB_DRIVER=postgres DATABASE_URL="postgres://..." \
  bun run scripts/sqlite-to-postgres.ts --apply --report tmp/pg-migration-apply.json
```

- Source is opened read-only and never modified; take a fresh verified SQLite backup first (`VACUUM INTO` from a read-only connection, then `PRAGMA integrity_check`).
- Transfer copies tables in foreign-key-safe order, preserves IDs/relations/paise values, uses `ON CONFLICT DO NOTHING`, and is repeatable.
- Check the JSON report for `ok: true`, empty `failedRows`, `countMismatches`, `foreignKeyMismatches`, `moneyMismatches`.
- Live result: 76 tables, 2,938 source = 2,938 target rows on first apply; repeat apply inserted 0/skipped 2,938; all mismatches empty. Never point `--apply` at production without explicit approval and a verified backup.

## 7. Gateway secret encryption

New/updated gateway secrets use AES-256-GCM (`enc:v1:`). Legacy plaintext rows can be encrypted in place:

```bash
PAYMENT_SECRETS_ENCRYPTION_KEY="<key>" bun run migrate:payment-secrets
# PostgreSQL target:
DB_DRIVER=postgres DATABASE_URL="postgres://..." PAYMENT_SECRETS_ENCRYPTION_KEY="<key>" bun run migrate:payment-secrets
```

- Command is idempotent and never prints secret values.
- Key must be 64 hex characters (32 bytes) or 44-character standard base64 (32 bytes ending in `=`).
- Live `payment_gateway_configs` currently has 0 rows; no legacy secret migration was required there. Rotate real provider secrets if they were ever stored in plaintext.

## 8. Supabase Storage operations

- Private bucket: `karobix-documents`, limit 10 MB, allowed business-document MIME types.
- `server/lib/storage.ts` verifies `public === false` and refuses public buckets; creates it privately if absent.
- Objects use `tenants/<tenantId>/<shared|branchId>/<storedName>` with sanitised segments and random stored filenames. Metadata (provider, bucket, path, MIME, size, SHA-256, owner, branch) is stored in PostgreSQL `documents`.
- Downloads go through authenticated KAROBIX API routes; signed URLs are generated server-side and expire in 30–300 seconds.
- Supabase missing-object responses (HTTP 400 with inner 404/`NoSuchKey`) map to `FILE_MISSING`.
- Live tests: `SUPABASE_STORAGE_TESTS=true bun test server/tests/supabase.storage.test.ts` passed (upload, private check, download, signed URL, delete). Full-app smoke uploaded/downloaded a PDF through the app and confirmed Supabase metadata; download still worked after restart.
- Local fallback: `STORAGE_DRIVER=local` writes under `data/uploads/<tenantId>/`; `data/` is Git-ignored.

## 9. RLS and database roles

- Migrations enable RLS on all 77 public base tables (76 KAROBIX + `schema_migrations`); 64 policies cover tenant and child tables. Global tables deny by default for non-owner roles.
- The backend currently connects with the project owner/service credential, which bypasses RLS. **RLS is defence in depth, not a substitute for server authorization.**
- KAROBIX uses its own Argon2id authentication and HttpOnly session cookies; Supabase Auth is not used. Do not expose anon/authenticated Data API access to the frontend.
- If a restricted runtime role is introduced later, grant only required tables/functions and set per transaction:
  ```sql
  SET LOCAL app.tenant_id = '<tenant-id>';
  SET LOCAL app.is_platform_admin = 'true'; -- platform admin only
  ```
- Verify RLS after schema changes:
  ```sql
  SELECT tablename FROM pg_tables WHERE schemaname='public' AND rowsecurity=false;
  SELECT schemaname, tablename, policyname FROM pg_policies WHERE schemaname='public' ORDER BY tablename;
  ```

## 10. Routine checks and monitoring

Read-only queries in the Supabase SQL editor or a server-side admin connection:

```sql
SELECT pg_size_pretty(pg_database_size(current_database()));
SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) AS total
FROM pg_catalog.pg_statio_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 15;
SELECT state, count(*) FROM pg_stat_activity WHERE datname = current_database() GROUP BY state;
SELECT version, name, applied_at FROM schema_migrations ORDER BY version;
SELECT event_type, entity_type, created_at FROM audit_logs ORDER BY seq DESC LIMIT 20;
```

Also monitor API latency/error rate, Supabase Storage usage/egress, connection pool saturation, failed-login rate, import job backlog, and backup freshness. Server logs should contain correlation IDs, never secrets.

## 11. Incident and rollback procedures

**Database connection failure**
1. Check the configured host/port/database and credential validity without printing the URL.
2. Confirm the Supabase project is running and outbound TCP 5432/6543 is allowed.
3. Keep `prepare: false` for pooler compatibility.
4. Errors are sanitised; credentials are not logged.

**Bad migration**
- Do not edit an applied migration. Fix forward with a new migration, or restore from a verified PostgreSQL backup into a fresh database if needed. Do not reset/drop tables without an approved migration plan.
- Verified logical backup and PGlite restore drill completed on 2026-12-24 (`backup/supabase-logical-2026-12-24T17-57-39-503Z/`, `restore-drill-report.json` `passed: true`); see `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md` sections 4A and 8 and `KAROBIX_SUPABASE_BACKUP_RESTORE_REPORT.md`. A restore into a separate live Supabase project remains blocked (no target project/credentials, no `pg_restore`/`psql`/`supabase` CLI).

**Application rollback to SQLite (development)**
1. Stop the server.
2. Set `DB_DRIVER=sqlite`, `STORAGE_DRIVER=local`, `ONEPOS_DB=data/onepos.db`.
3. Start server, verify `/api/health`, login and a test order.
4. Never delete `data/onepos.db` or backups. Restore local uploads only if documents were created locally.

**Storage outage**
- Uploads/downloads return sanitised `STORAGE_*` errors (502) without keys. Do not switch to a public bucket as a workaround.

## 12. Development cutover checklist (completed)

- [x] Verified SQLite backup before live work (integrity `ok`, 76 tables, 2,938 rows, 0 FK issues).
- [x] Required env vars configured in protected Git-ignored `.env`; no secrets in frontend/Git.
- [x] `preflight:supabase` passes; project ref matches, region `ap-south-1`, schema fully migrated, bucket private.
- [x] `migrate:pg` applied 5 migrations; checksums recorded.
- [x] `sqlite-to-postgres.ts --apply` report `ok: true`; repeat apply idempotent; reconciliation passed.
- [x] Live PostgreSQL integration tests passed (8/8) and live Storage test passed.
- [x] Full-app smoke passed on Supabase; server restart confirmed persistence across 58 module/read checks.
- [x] `DB_DRIVER=postgres` and `STORAGE_DRIVER=supabase` active in `.env`; SQLite rollback source untouched.

## 13. Production hosting requirements (not done)

Render Free (`render.yaml`, Docker runtime) is suitable only for development/staging: it sleeps and has resource limits. It is not an always-on production solution. Production requires an always-on paid host/VPS or managed Bun container with HTTPS/domain, health check `/api/health`, centralised logs, monitoring, and a tested backup/restore plan. Store all credentials in the host's protected environment settings, set `NODE_ENV=production`, `DEMO_MODE=false`, `ALLOW_DEMO_RESET=false`, and use a separate production Supabase project. Do not deploy publicly or incur paid hosting charges without owner approval.

## 14. Known limitations

- Live PostgreSQL not deployed publicly; development Free project has limits and inactivity/backup caveats.
- Supabase Free does not provide production-grade recovery guarantees; independent `pg_dump` and Storage exports are still required and not yet drilled here.
- RLS does not protect against compromised backend service credentials; protect and rotate secrets.
- No read replica, Redis, queue or microservice was introduced; measure before adding infrastructure.
- Live QA/smoke test tenants and documents exist in the development project as test artifacts.

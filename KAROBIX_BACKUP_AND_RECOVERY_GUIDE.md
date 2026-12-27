# KAROBIX Backup and Recovery Guide

Date: 2026-12-24
Scope: SQLite rollback source, Supabase PostgreSQL development database, private Supabase Storage documents, and restore procedures.

## 1. Backup inventory (preserved, never deleted)

| File | Purpose | Size | SHA-256 | Verified |
| --- | --- | ---: | --- | --- |
| `data/onepos.db` | Original development SQLite source | 1,884,160 bytes | `b68bba6520d54d3867584ca2a4a4daf69c51994fd19c56d01d463d0a7c9db5ba` | integrity `ok`, 76 tables, 123 FKs, 2,938 rows; SHA-256 rechecked unchanged after the final acceptance tests |
| `backup/supabase-logical-2026-12-24T17-57-39-503Z/` | Independent live PostgreSQL logical export + private Storage objects (new, verified) | DB 288.1 KB compressed (2,171,342 bytes raw) + 14 files / 76,647 bytes | data `0363c3473858606341ae9856f1ff925875157effb040c84d7ffe3f238691e5e0`; schema `a87c45425d4a301159823552500fbd2e69c7e59c4277bc932ce02049ac923d5e` | 17/17 checksums verified; 77 tables, 4,667 rows, 14 Storage objects; PGlite restore drill PASSED (see section 4A) |
| `backup/onepos.db.pre-supabase-2026-12-24T13-51-28-520Z.sqlite` | Earlier pre-Supabase backup | 1,867,776 bytes | `a1a9080273fabe5c47c66ab5c000a24b0aafb5e9d9dfc69cc473e7c6d8d09edf` | integrity `ok`, 76 tables, 2 tenants |
| `backup/onepos.db.verified-2026-12-24T19-45-00Z.sqlite` | Fresh verified copy (`VACUUM INTO` from read-only connection) | 1,867,776 bytes | `6be15dd74217b5af85cead106d9c28c31c0932ceff03482b9531614f7eac4422` | integrity `ok`, 76 tables, 2 tenants, 2,938 rows; restore test passed |
| `backup/onepos.db.phase2-2026-12-24T15-31-46-815Z.sqlite` | Pre-import backup | 1,867,776 bytes | `6be15dd74217b5af85cead106d9c28c31c0932ceff03482b9531614f7eac4422` | integrity `ok`, 76 tables, 2,938 rows, 0 FK issues |
| `backup/onepos.db.pre-go-live-2026-12-24T15-55-38-288Z.sqlite` | Fresh backup made immediately before live Supabase setup/transfer | 1,867,776 bytes | `6be15dd74217b5af85cead106d9c28c31c0932ceff03482b9531614f7eac4422` | integrity `ok`, 76 tables, 2,938 rows, 0 FK issues; rechecked after live work |
| `backup/pre-karobix-2026-12-22.tar.gz` | Pre-transformation source/data archive | 695,615 bytes | `4d5f7050ed6319c4f20080a0e31647a1ace8fa719e88a10050a841122cba2b92` | existing archive untouched |
| `backup/pre-ui-upgrade-2026-12-24.tar.gz` | Pre-UI-upgrade archive | 475,202 bytes | `8e6487bdf17c49a0b66083eef45f055409d69393d9f0bc17be0ca0ab9d157a13` | existing archive untouched |

`data/` and `backup/` are excluded from normal application serving; do not commit database files or backups containing customer data to Git. Live QA tests created private documents in Supabase Storage after migration; SQLite `documents` still has 0 rows (migrated baseline).

## 2. Current live database and backup status

- Active development database: Supabase PostgreSQL `karobix-dev` (project ref `pvskzbawxhvmwwfvvgoi`, `ap-south-1`, Free plan); active storage: private bucket `karobix-documents`.
- Baseline data transfer (76 tables, 2,938 rows) is reconciled and source SQLite is untouched.
- **Live PostgreSQL `pg_dump` export has NOT been executed** because `pg_dump` is not installed in this workspace. A **custom logical JSON export + Storage API export was executed instead** (`backup/supabase-logical-2026-12-24T17-57-39-503Z/`) and integrity-verified. See section 4A.
- **Supabase Storage object export has been executed** through the Storage API into the same backup folder (14/14 objects, SHA-256 and size matched against `documents` metadata; bucket is private). A restore drill re-created the 14 objects in an isolated temporary folder and verified hashes; re-upload to a separate Supabase private bucket has **not** been performed.
- **Logical restore drill passed in temporary in-process PGlite** (77 tables, 4,667 rows, schema/constraints/indexes/policies/sequences/FKs and financial totals matched). A restore into a **separate live Supabase project is still NOT performed** (no separate target project/credentials, no `pg_restore`/`psql`/`supabase` CLI, and restoring over `karobix-dev` is forbidden). Do not describe the PGlite drill as a live Supabase restore.
- Existing QA/smoke test tenants and their Storage objects are included in the 4,667-row / 14-object export; see `KAROBIX_QA_TEST_DATA_REGISTER.md`.
- **Supabase Free is a development environment.** Automated backups/point-in-time recovery are plan-dependent; Free projects may pause on inactivity and have storage/DB/egress limits. Storage objects are not automatically included in database backups. Do not rely on Free-plan automatic backups for production.

## 3. SQLite backup procedure (development and rollback)

The running server uses SQLite WAL mode. Safest snapshot from a read-only connection:

```bash
bun -e 'const {Database}=require("bun:sqlite"); const d=new Database("data/onepos.db",{readonly:true}); d.exec("VACUUM INTO '\''backup/onepos.db.$(date -u +%Y-%m-%dT%H-%M-%SZ).sqlite'\''"); d.close();'
```

Alternatively stop the server and copy `data/onepos.db` plus `-wal`/`-shm` if present.

Verify every backup:

```bash
bun -e 'const {Database}=require("bun:sqlite"); const d=new Database("backup/<file>.sqlite",{readonly:true}); console.log(d.query("PRAGMA integrity_check").get()); console.log(d.query("PRAGMA foreign_key_check").all().length); d.close();'
sha256sum backup/<file>.sqlite
```

Restore drill already performed on the verified backup:
1. Copy backup to a separate path (never overwrite active DB during a drill).
2. Open read-only; `PRAGMA integrity_check` returned `ok`.
3. Checked 76 tables, 0 FK violations, orders count 214, total rows 2,938.
4. Removed the temporary copy after verification.

Restoring SQLite for rollback:
1. Stop the server.
2. Keep current `data/onepos.db` aside as a new timestamped file; do not delete it.
3. Copy chosen verified backup to the `ONEPOS_DB` path.
4. Set `DB_DRIVER=sqlite`, `STORAGE_DRIVER=local`.
5. Start server, check `/api/health`, sign in as owner, confirm recent orders.
6. Start a fresh backup after recovery.

## 4. PostgreSQL logical export to do (independent backup)

### 4A. Completed logical export and PGlite restore drill (2026-12-24)

`pg_dump`, `pg_restore`, `psql` and the `supabase` CLI are not installed. To create an independent backup anyway, two new scripts were added:

```bash
# Export live PostgreSQL schema, data (gzip JSONL), private Storage objects and SHA-256 checksums
bun run scripts/supabase-backup-export.ts

# Verify checksums and restore into a temporary in-process PGlite database + isolated temp storage folder
bun run scripts/supabase-restore-drill.ts backup/supabase-logical-2026-12-24T17-57-39-503Z
```

Executed result:
- Backup: `backup/supabase-logical-2026-12-24T17-57-39-503Z/` (Git-ignored, outside the web root) with `manifest.json`, `schema.json`, `data.jsonl.gz`, `storage-inventory.json`, `SHA256SUMS.txt`, `storage/karobix-documents/...` (14 objects).
- Contents: 77 tables, 4,667 rows, 77 RLS tables, 64 policies, 277 constraints, 150 indexes, 7 sequences, 123 FKs, 0 views; Storage 14 objects / 76,647 bytes with 0 hash/size mismatches and 0 orphan metadata rows.
- Integrity: 17/17 files passed SHA-256 verification; data SHA-256 `0363c3473858606341ae9856f1ff925875157effb040c84d7ffe3f238691e5e0`; schema SHA-256 `a87c45425d4a301159823552500fbd2e69c7e59c4277bc932ce02049ac923d5e`; storage inventory SHA-256 `749a479ae9b132de183f6195ebe4cbba78c92b84ee7db2611736fdd34b37f101`.
- Restore drill (`restore-drill-report.json`, `passed: true`): 5 migrations applied to temporary PGlite; 4,667 rows restored in 0.9 s; schema MATCH (tables 77/77, columns 823/823, constraints 277/277, indexes 150/150, RLS 77/77, policies 64/64, sequences 7/7); row counts match for all 77 tables; financial totals match (orders 9,239,475; invoices 8,959,900; payments 8,928,400; refunds 175,500; credit_notes 207,000; expenses 31,188,700 paise); 123 FKs checked with 0 orphan violations; 14/14 Storage objects restored with matching bytes; 14/14 document metadata rows verified; bucket `public=false`; temporary restore files removed afterwards. Normalisation applied only to the temporary restore: migration 0005 intentionally excludes `schema_migrations` from RLS, so the exported live RLS state (`true`) was applied there, and PGlite-internal `NOT NULL` constraints (contype `n`) were excluded from the constraint count. No product schema was changed.
- Limits: this is not a `pg_dump` custom archive and not a restore into a separate live Supabase project. Live Supabase restore remains **BLOCKED** until a separate temporary project/target is approved and `pg_dump`/`pg_restore` or an approved API restore path is available. The Storage restore was local only; it was not re-uploaded to a separate private Supabase bucket.
- Reports with full detail: `KAROBIX_SUPABASE_BACKUP_RESTORE_REPORT.md`, `KAROBIX_QA_TEST_DATA_REGISTER.md`, `KAROBIX_POST_SUPABASE_ACCEPTANCE_REPORT.md`.

Use the Supabase Session Pooler URL from protected environment configuration; never paste it into logs or commit it. `pg_dump` is not installed here, so run this on a machine that has PostgreSQL client tools:

```bash
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges \
  --file="backup/karobix-pg-$(date -u +%Y-%m-%dT%H-%M-%SZ).dump"

# Plain SQL alternative
pg_dump "$DATABASE_URL" --format=plain --no-owner --no-privileges \
  --file="backup/karobix-pg-$(date -u +%Y-%m-%dT%H-%M-%SZ).sql"

sha256sum backup/karobix-pg-*.dump
```

- Encrypt backups at rest and store them off-device with restricted permissions and multiple generations.
- `--no-owner --no-privileges` simplifies restoring into a fresh test database/project.
- Live dev target currently includes QA test data beyond the 2,938-row baseline; a current dump should be compared against baseline plus known QA tenants, not treated as pure migrated data.

## 5. PostgreSQL restore into a test environment

Never test a restore over the live development/primary database.

```bash
# 1. Create a separate empty test database/project, then restore
createdb "$TEST_DATABASE_URL"
pg_restore --dbname="$TEST_DATABASE_URL" --no-owner --no-privileges \
  --clean --if-exists backup/karobix-pg-<timestamp>.dump

# 2. Validate schema and data
psql "$TEST_DATABASE_URL" -c "SELECT version, name, applied_at FROM schema_migrations ORDER BY version;"
psql "$TEST_DATABASE_URL" -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"
psql "$TEST_DATABASE_URL" -c "SELECT count(*) FROM tenants; SELECT count(*) FROM orders; SELECT count(*) FROM invoices; SELECT count(*) FROM audit_logs;"
psql "$TEST_DATABASE_URL" -c "SELECT (SELECT COALESCE(SUM(total_paise),0) FROM orders) AS order_total, (SELECT COALESCE(SUM(total_paise),0) FROM invoices) AS invoice_total, (SELECT COALESCE(SUM(amount_paise),0) FROM payments) AS payment_total, (SELECT COALESCE(SUM(amount_paise),0) FROM refunds) AS refund_total, (SELECT COALESCE(SUM(amount_paise),0) FROM expenses) AS expense_total;"
```

Baseline migrated totals (before test artifacts): orders 8,862,525 paise; invoices 8,598,600; payments 8,567,100; refunds 10,000; expenses 31,163,700; 5 migrations; 77 public base tables (76 KAROBIX + `schema_migrations`); 64 RLS policies. Compare against `KAROBIX_DATABASE_RECONCILIATION_REPORT.md`.

Application validation after restore:
- Point a temporary server's `DATABASE_URL` at the restored test database only; never run `ALLOW_TEST_SCHEMA_RESET=true` on `karobix-dev`.
- Start with `DB_DRIVER=postgres`, `STORAGE_DRIVER=local` or a test bucket; verify `/api/health`, login, dashboard, orders/invoices, inventory, reports, documents metadata.
- Do not overwrite the active development database during a restore drill.

## 6. Supabase Storage file backup

Document metadata lives in PostgreSQL `documents`; private objects live in bucket `karobix-documents`. A complete backup needs both.

- Export document metadata with the PostgreSQL dump (`documents`, `document_access_logs`).
- Copy objects from the private bucket using the Supabase CLI or Storage API with server-side credentials in a protected shell; do not expose keys in logs.
  Example CLI flow (flags depend on installed CLI version):
  ```bash
  supabase login
  supabase storage ls ss:///karobix-documents --experimental
  # Download each object by documents.storage_path; preserve relative path under backup/storage/karobix-documents/
  ```
- Preserve object paths (`tenants/<tenantId>/<shared|branchId>/<storedName>`) so restore maps metadata to the same path.
- On restore, upload objects into a **private** bucket, verify `public=false`, then spot-check authenticated downloads and access logs.
- **Completed alternative (Storage API):** `scripts/supabase-backup-export.ts` exported all 14 objects into the timestamped `backup/supabase-logical-.../storage/karobix-documents/` tree with hash verification; `scripts/supabase-restore-drill.ts` restored them into an isolated temp folder and verified sizes/hashes. A live re-upload into a separate private Supabase bucket and signed-URL check has **not** been performed.

## 7. Local development files

- `data/uploads/<tenantId>/` contains local-provider documents when `STORAGE_DRIVER=local`; back up while server is stopped or after a consistent snapshot.
- `data/onepos.db` is the SQLite rollback source; keep verified backups untouched.
- Temporary uploads/imports during OCR are stored through the configured storage driver; preserve originals referenced by `documents`.
- Do not commit `.env`, database files, backups or uploaded documents to Git.

## 8. Recovery validation checklist

- [x] Verified SQLite backup integrity `ok`, 76 tables, 0 FK issues.
- [x] SQLite restore drill passed (temporary copy: orders 214, tables 76, FK 0).
- [x] Fresh pre-go-live backup created and rechecked after live work.
- [x] Live PostgreSQL schema and data applied; baseline reconciliation passed (2,938 rows, 0 mismatches).
- [ ] Live PostgreSQL `pg_dump` export executed (not done: `pg_dump` not installed).
- [x] Independent live PostgreSQL logical export + Storage API export executed and SHA-256 verified (`backup/supabase-logical-2026-12-24T17-57-39-503Z/`).
- [x] Logical restore drill passed in temporary PGlite + isolated temp storage (77 tables, 4,667 rows, schema/constraints/indexes/policies/sequences/FKs, totals and 14/14 Storage objects; `passed: true`).
- [ ] Restore into a separate live Supabase project / separate private Storage bucket (not done: no separate target project/credentials; no `pg_restore`/CLI; never restore over `karobix-dev`).
- [ ] Encrypted off-device copy of the logical export with retention generations (backup folder is local and Git-ignored only).
- [ ] Production backup schedule, encryption, offsite retention and monitoring (requires production setup/owner approval).

## 9. Incident recovery order

1. Stop writes/take app offline if corruption is suspected.
2. Preserve failed database/backups; do not delete evidence.
3. Restore PostgreSQL into a fresh test project/database first; validate migrations, row counts, totals and RLS.
4. If the issue blocks development, switch to the verified SQLite backup with `DB_DRIVER=sqlite`, `STORAGE_DRIVER=local` until PostgreSQL is healthy.
5. Restore Storage objects to a private bucket and verify authenticated downloads/access logs.
6. Rotate compromised credentials; never print secrets in terminal output or reports.
7. Record incident, data-loss window (if any), recovery time and verification output.


## Addendum — 2026-12-27 (release `fe147e0`, migration 0010)

- Fresh encrypted logical exports + isolated PGlite restore drills were completed for live production (330 rows, 0 Storage objects) and demo (3,550 rows, 1 Storage object) at 2026-12-27T06:21Z, both including migration `0010_pos_preferences.sql`. All drill checks passed; these were temporary local restores, not live restores. Details and SHA-256 values are in `KAROBIX_RELEASE_EVIDENCE/DATABASE_RECOVERY/backup-restore-summary.md` and the archives/drills copied there.
- **RPO is not guaranteed**: backups are manual; latest recoverable point is 2026-12-27T06:21Z. **RTO** is demonstrated only as a local logical restore drill in seconds; full hosted recovery (new Supabase project, Storage re-upload, Hostinger env/secrets update) has not been rehearsed. **Zero data loss is not claimed.**
- Backups include database rows and Storage objects, not Hostinger environment variables/secrets or the backup passphrase. Backups exist on this computer only (working copy plus evidence copy); off-machine retention is not configured.
- Required before real customer data: schedule the existing export+encrypt scripts via Hostinger cron, copy encrypted archives to a separate private object storage account, retain 7 daily + 4 weekly copies, monitor failures, keep the passphrase separately, and rehearse one live recovery. This checklist items 25 and 36–38 below remain open until then.

## Addendum — 2026-12-27 off-machine encrypted copies

- **Off-machine retention exists now (zero extra cost):** `bun run scripts/supabase-backup-offsite.ts --source prod` copied the encrypted production archive, SHA-256 sidecar and metadata to the private bucket `karobix-backups` in the separate demo Supabase project. `--source demo` copied the demo archive to the private bucket `karobix-backups` in the separate production project. Both buckets were created/verified private (`public: false`); only encrypted archives left this computer.
- **Checksums and recovery verified from the off-machine copies:** each uploaded archive was downloaded again from the remote bucket; its SHA-256 matched the local archive (`prod 41ed4ed5…3381`, `demo d6b16c2c…8e26`). Both downloaded copies passed isolated PGlite restore drills (schema, row counts, financial totals, sequences, FK integrity, Storage objects, private bucket checks). Evidence: `KAROBIX_RELEASE_EVIDENCE/DATABASE_RECOVERY/offsite-backup-{prod,demo}-2026-12-27.json`, `*.offsite-verified.restore-verification.json` and `*.offsite-verified.restore-drill-report.json`.
- **Retention policy implemented:** 7 daily + 4 weekly generations per source; pruning runs only with `--apply-retention`. **Scheduling is still manual:** no always-on job is configured yet. To guarantee an RPO, run export → encrypt → offsite upload daily on an always-on machine (for example a Hostinger cron/VPS), or approve a small scheduled job on Hostinger with the backup passphrase and Supabase keys stored only as server environment variables. Until that schedule is set and monitored, **RPO is best-effort, not guaranteed; zero data loss is not claimed.**
- **Minimum owner decision:** either (A) run the three commands daily from an always-on operations machine and keep its passphrase offline, or (B) authorise a scheduled backup routine on Hostinger/another host that stores `KAROBIX_BACKUP_PASSPHRASE`, the two Supabase secret keys and `DATABASE_URL`s only in server environment variables, with failure alerts. No paid service is required for the encrypted off-machine copies; a paid Supabase plan adds automatic database backups/PITR if the owner prefers managed recovery.

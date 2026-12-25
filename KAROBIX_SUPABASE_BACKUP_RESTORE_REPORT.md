# KAROBIX Supabase Backup and Restore Report

Date: 2026-12-24
Target database: Supabase PostgreSQL `karobix-dev` (project ref `pvskzbawxhvmwwfvvgoi`, region `ap-south-1`, Free plan)
Target Storage: private bucket `karobix-documents` (`public=false`)
Backup folder: `backup/supabase-logical-2026-12-24T17-57-39-503Z/` (Git-ignored, outside the web root)
Restore drill report: `backup/supabase-logical-2026-12-24T17-57-39-503Z/restore-drill-report.json` — **`passed: true`**

## 1. Verdict

| Area | Result | Note |
| --- | --- | --- |
| Independent live logical database export | **Passed** | Custom JSON/gzip export through a read-only PostgreSQL connection; 77 tables, 4,667 rows. |
| Private Storage object export | **Passed** | All 14 objects downloaded via Storage API; 76,647 bytes; all sizes and SHA-256 hashes matched `documents` metadata. |
| Backup integrity verification | **Passed** | 17/17 files in `SHA256SUMS.txt` verified; compression round-trip and row counts verified. |
| Restore drill in temporary PGlite + isolated temp storage | **Passed** | All 9 restore checks true: checksums, schema, row counts, financial totals, sequences, foreign keys, Storage objects, Storage metadata, private bucket flag. |
| Restore into a separate live Supabase project | **Blocked** | No separate target project or credentials; `pg_restore`, `psql`, `supabase` CLI, and `pg_dump` are not installed; restoring over `karobix-dev` is forbidden. |
| Storage re-upload into a separate private Supabase bucket | **Blocked** | Restore was to an isolated local temp folder, not a separate live Supabase bucket. |
| `pg_dump` custom archive | **Not done** | Tool absent. This report does not claim a `pg_dump` or `pg_restore` drill. |

**Important limit:** the restore drill proves that the logical export is complete and restorable into a PostgreSQL-compatible database and a local private file tree. It is **not** a live Supabase project restore, does not test Supabase Auth/roles/storage service configuration, and does not replace a `pg_dump`/`pg_restore` or approved live-project restore test. No live data was changed or restored over `karobix-dev`.

## 2. Tool availability and why an alternative export was used

Checked with `command -v pg_dump pg_restore psql supabase`: all returned empty. No PostgreSQL client tools or Supabase CLI were installed. Supabase Free plan does not provide a user-visible on-demand physical backup/restore control here, and destructive restore to the only live development project is forbidden.

Two scripts were created and run:

- `scripts/supabase-backup-export.ts`: server-side logical export using the configured Supabase connection and Storage API, writing only to `backup/`.
- `scripts/supabase-restore-drill.ts`: checksum validation and full restore into a temporary in-process `@electric-sql/pglite` database and an isolated system-temp storage folder. Temporary files were removed after verification.

Commands run:

```bash
bun run scripts/supabase-backup-export.ts
bun run scripts/supabase-restore-drill.ts backup/supabase-logical-2026-12-24T17-57-39-503Z
```

No secrets, connection strings, or API keys are written into the backup manifest or this report.

## 3. Backup contents

Folder: `backup/supabase-logical-2026-12-24T17-57-39-503Z/`

| File / folder | Purpose | Size / count |
| --- | --- | --- |
| `manifest.json` | Export metadata: table counts, row counts, RLS/policy/constraint/index/sequence/FK counts, checksums, storage summary, timestamp | 77 tables; 4,667 rows |
| `schema.json` | Full schema catalog snapshot: tables, columns, constraints, indexes, RLS flags, policies, sequences, foreign keys, views | 77 tables, 823 columns, 277 constraints, 150 indexes, 77 RLS tables, 64 policies, 7 sequences, 123 FKs, 0 views |
| `data.jsonl.gz` | All table rows as gzip-compressed JSON Lines with table order | 288.1 KB compressed; 2,171,342 bytes raw; 4,667 rows |
| `storage-inventory.json` | Storage bucket metadata, object list, sizes, SHA-256 hashes, orphan/missing checks | 14 objects, 76,647 bytes, bucket private |
| `SHA256SUMS.txt` | SHA-256 checksums for backup files and Storage objects | 17 entries |
| `storage/karobix-documents/...` | Downloaded private Storage objects, relative paths preserved | 14 files, 76,647 bytes |
| `restore-drill-report.json` | Output of the PGlite restore drill | `passed: true` after final rerun |

Integrity values:

- `data.jsonl.gz` raw data SHA-256: `0363c3473858606341ae9856f1ff925875157effb040c84d7ffe3f238691e5e0`
- `schema.json` SHA-256: `a87c45425d4a301159823552500fbd2e69c7e59c4277bc932ce02049ac923d5e`
- `storage-inventory.json` SHA-256: `749a479ae9b132de183f6195ebe4cbba78c92b84ee7db2611736fdd34b37f101`
- Backup file count checked by restore drill: 17 files, all checksums valid.
- Storage export checks: 14/14 objects downloaded; 0 hash mismatches; 0 size mismatches; 0 missing metadata objects; 0 orphan Storage objects; 0 orphan DB document rows.

Storage objects in the backup (all belong to test tenants; 2 belong to the final Acceptance Kitchen tenant):

| Tenant test group | Objects | Notes |
| --- | ---: | --- |
| `PG Kitchen` integration tests | 8 objects | 2 each in 4 PG Kitchen tenants |
| `Go Live Smoke Restaurant` | 2 objects | 1 each in 2 smoke tenants |
| `Acceptance Kitchen 20261224A` | 2 objects | `QA Acceptance Document` 108 B; `QA Acceptance OCR Menu` 11,897 B |
| `PG Other Kitchen` | 0 | No documents |
| `Demo Restaurant` | 0 | Original demo data had no private documents in this bucket |
| **Total** | **14** | **76,647 bytes** |

## 4. Export data snapshot

| Metric | Value |
| --- | ---: |
| Public base tables | 77 |
| Total rows | 4,667 |
| RLS-enabled tables | 77 |
| RLS policies | 64 |
| Constraints | 277 |
| Indexes | 150 |
| Foreign keys | 123 |
| Sequences | 7 |
| Views | 0 |
| Storage objects / documents metadata rows | 14 / 14 |
| Storage bytes | 76,647 |

Financial totals in the export (paise):

| Table | Row count | Total |
| --- | ---: | ---: |
| `orders` | 231 | 9,239,475 |
| `invoices` | 226 | 8,959,900 |
| `payments` | 226 | 8,928,400 |
| `refunds` | 9 | 175,500 |
| `credit_notes` | 15 | 207,000 |
| `expenses` | 28 | 31,188,700 |

The export contains the original baseline data plus QA/smoke/integration test tenants added on 2026-12-24. See `KAROBIX_QA_TEST_DATA_REGISTER.md` for tenant classification.

## 5. Restore drill procedure and results

The drill used a fresh temporary in-process PGlite database (not the live project) and a separate temporary storage directory.

1. Verified all `SHA256SUMS.txt` entries (17 files).
2. Parsed `schema.json` and data; created temporary `schema_migrations` metadata table.
3. Applied the five repository migrations in order in the temporary database: `0001_initial_schema.sql`, `0002_rls_and_tenant_policies.sql`, `0003_storage_metadata_and_indexes.sql`, `0004_rowid_order_and_constraints.sql`, `0005_rls_coverage.sql`.
4. Restored all 4,667 rows in 0.9 seconds with FK-safe handling, restored sequence values, and restored `documents` metadata.
5. Compared restored schema to exported live schema; counted rows and financial totals for all tables/tenants; checked foreign-key integrity; restored all 14 objects into isolated temporary storage and compared object hashes and DB metadata.
6. Removed temporary restore files after verification.

Final restore summary:

| Check | Result | Detail |
| --- | --- | --- |
| `checksumsValid` | **Passed** | 17 files checked; 0 failures |
| `schemaMatch` | **Passed** | Tables 77/77; columns 823/823; constraints 277/277; indexes 150/150; RLS enabled 77/77; policies 64/64; sequences 7/7; views 0/0; `differences: {}` |
| `rowCountsMatch` | **Passed** | 77 tables checked; expected 4,667 rows; restored 4,667 rows; 0 mismatches |
| `financialTotalsMatch` | **Passed** | Orders, invoices, payments, refunds, credit notes, expenses totals and counts match; `differences: []` |
| `sequencesMatch` | **Passed** | 7/7 sequences match |
| `fkIntegrityOk` | **Passed** | 123 FKs checked; 0 orphan violations |
| `storageObjectsRestoredMatch` | **Passed** | 14/14 objects restored; 76,647 bytes; hashes match; 0 issues |
| `storageMetadataMatch` | **Passed** | 14/14 document metadata rows verified; no mismatches |
| `bucketPrivateOk` | **Passed** | Exported/restored bucket flag `public=false` |
| Final report | **Passed** | `passed: true`, `restore-drill-report.json` |

### Normalisation applied only to the temporary restore

- PGlite catalog exposes internal `NOT NULL` constraints with `contype = 'n'` that the live PostgreSQL catalog does not list; these PGlite-internal constraints were filtered from the restored constraint count comparison. The product schema was not changed.
- Live database has RLS enabled on `schema_migrations`, while migration `0005_rls_coverage.sql` explicitly excludes `schema_migrations` from its final RLS loop, so the freshly migrated temporary database had RLS disabled on it. The drill applied the exported live RLS state (`true`) for `schema_migrations` and recorded this in the restore report (`rlsStateAppliedFromExport`). All other 76 tables and 64 policies matched directly.
- These two items were the only differences found in the first drill. After normalisation, the rerun produced `schemaMatch: true` and all checks true. No live database changes were made to force a match.

## 6. Restore limitations and what is not verified

1. **Live Supabase project restore is blocked.** There is no separate temporary Supabase project/target credential. Restoring to `karobix-dev` would overwrite live development data and is forbidden. `pg_dump`, `pg_restore`, `psql`, and `supabase` CLI are absent.
2. **No `pg_dump` custom/plain archive.** The custom logical JSON format is portable for this drill and includes all rows/schema metadata, but it has not been tested with standard `pg_restore`. It does not preserve PostgreSQL-specific ownership, grants, extensions, or planner statistics exactly as `pg_dump` would.
3. **Storage restore is local only.** The drill recreated 14 objects in an isolated temp folder and verified hashes plus metadata. It did not upload them to a separate Supabase private bucket, call Supabase signed-download URLs, or verify bucket policy at the Supabase API level after restore.
4. **No real Supabase Auth.** KAROBIX uses its own Argon2id auth and HttpOnly sessions, not Supabase Auth; no external auth configuration restore was tested.
5. **No encrypted or off-device copy yet.** The backup folder is local and Git-ignored. Files were not encrypted at rest, copied off-device, or given retention generations. On Windows the folder inherits local user permissions; POSIX permission hardening is not applicable. For production, create encrypted off-device copies with restricted access and retention.
6. **Live drift after export.** The export is a point-in-time snapshot at 2026-12-24T17:57:39Z. A later read-only QA register recount saw 4,637 rows (30 fewer) after ongoing app/session/test activity; this small difference was not individually reconciled. No destructive writes were made by the drill. The backup itself is internally consistent and its PGlite restore matches its own snapshot.
7. **Free plan risk.** Supabase Free is a development environment. Do not rely on Free-plan automatic backups or PITR; Storage objects are not included in database backups by default.

## 7. Existing SQLite rollback status

- `data/onepos.db` remains unchanged: SHA-256 `b68bba6520d54d3867584ca2a4a4daf69c51994fd19c56d01d463d0a7c9db5ba`, size 1,884,160 bytes.
- Pre-Supabase verified SQLite backups remain in `backup/` and were not modified.
- SQLite is still a rollback option for development only; it does not contain post-migration Supabase data or QA documents.

## 8. Recommended next steps before production

1. Approve a **separate temporary Supabase project** (not `karobix-dev`) and restore the verified backup there.
2. Install PostgreSQL client tools on an approved machine and produce a `pg_dump --format=custom --no-owner --no-privileges` archive. Verify a `pg_restore` into a separate project. If client tools remain unavailable, use an approved API restore script against the separate project only.
3. Restore Storage objects into a **separate private bucket**, verify `public=false`, authenticated download, access logging, and hash parity.
4. Check schema, RLS, constraints, indexes, sequences, row counts, financial totals, foreign keys, and app flows against the restored project; record results in a new report.
5. Set production backup schedule: automated PostgreSQL backups/PITR, encrypted offsite logical export with retention, Storage object backup, restore drills on a schedule, and monitoring/alerting.
6. Keep backups out of Git and out of the web root, restrict access, encrypt at rest, and never print secrets in logs or reports.
7. Commit the export and restore scripts and migration files to Git after owner approval; they are currently uncommitted worktree files.

## 9. Files and commands

- `scripts/supabase-backup-export.ts` — live logical and Storage export.
- `scripts/supabase-restore-drill.ts` — checksum verification and temporary PGlite/storage restore drill.
- `backup/supabase-logical-2026-12-24T17-57-39-503Z/` — backup output (Git-ignored).
- `backup/supabase-logical-2026-12-24T17-57-39-503Z/restore-drill-report.json` — machine-readable restore drill result (`passed: true`).
- `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md` — updated procedures and checklist (section 4A).
- `KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md` — updated operational notes.

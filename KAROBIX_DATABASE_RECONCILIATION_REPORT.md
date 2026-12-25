# KAROBIX Database Reconciliation Report

Date: 2026-12-24
Source: `data/onepos.db` (read-only development SQLite database)
Target: Supabase PostgreSQL `karobix-dev` (`pvskzbawxhvmwwfvvgoi`, Session Pooler, `ap-south-1`, database `postgres`)
Status: **Live schema and data transfer completed and reconciled.**

## 1. Result summary

| Check | Result |
| --- | --- |
| Source SQLite inventory | 76 tables, 2,938 rows, 0 foreign-key violations |
| Source SQLite integrity | `PRAGMA integrity_check` = `ok` |
| Source file unchanged | Yes. SHA-256 `b68bba6520d54d3867584ca2a4a4daf69c51994fd19c56d01d463d0a7c9db5ba` after all work |
| Fresh pre-go-live backup | `backup/onepos.db.pre-go-live-2026-12-24T15-55-38-288Z.sqlite`; integrity `ok`, 76 tables, 2,938 rows, 0 FK issues, SHA-256 `6be15dd74217b5af85cead106d9c28c31c0932ceff03482b9531614f7eac4422` |
| Dry-run | 76 tables, 2,938 source rows, 0 source FK issues; report `tmp/sqlite-dry-run.json` |
| Live migrations | 5/5 applied (`0001`–`0005`), 0 pending, 0 checksum mismatches |
| Live transfer (`--apply`) | 76 tables; source 2,938 rows; target 2,938 rows; inserted 2,938; skipped 0; failed 0; report `tmp/pg-migration-apply.json` |
| Live reconciliation | 0 count mismatches; 0 foreign-key mismatches; 0 money/value mismatches; all 16 checked financial/quantity areas matched |
| Repeat apply (idempotency) | Inserted 0; skipped 2,938; target 2,938; all mismatches 0; `ok: true`; report `tmp/pg-migration-apply-rerun.json` |
| Source rows modified/deleted | No. Source SQLite was never written during migration; original and backups remain |
| Post-migration live QA | Additional isolated QA tenants and documents were created by tests; the 2,938-row source reconciliation below is the baseline verified at transfer time |

## 2. Financial reconciliation (integer paise unless noted)

Source and live target sums were equal for every checked area. Key totals:

| Table | Field(s) | Matched total (paise) |
| --- | --- | ---: |
| orders | total_paise | **8,862,525** |
| orders | subtotal_paise / tax_paise | 8,440,500 / 422,025 |
| invoices | total_paise | **8,598,600** |
| invoices | paid_paise / refunded_paise | **8,598,600 / 10,000** |
| invoices | subtotal_paise / tax_paise | 8,187,500 / 409,375 |
| invoice_items | line_total_paise / tax_paise | 8,187,500 / 409,375 |
| payments | amount_paise | **8,567,100** |
| refunds | amount_paise | **10,000** |
| credit_notes | amount_paise | 41,500 |
| expenses | amount_paise | **31,163,700** |
| purchase_orders | total_paise | 692,400 |
| goods_receipts | total_paise | 462,500 |
| products | price_paise | 392,500 |
| customers | total_spend_paise | 4,710,500 |
| loyalty_transactions | points_delta | 2,055 |
| stock_balances | quantity | 229,156 |

All 16 checked areas (including `orders` subtotal/discount/tax/total/service charge, `order_items` unit price/modifier/tax/line total, `invoice_items`, `purchase_order_items.unit_cost_paise` = 67.3, `ingredients.cost_per_unit_paise` = 2340.5) matched source to target with `moneyMismatches: []`.

Notes:
- `invoice_items.line_total_paise` and `order_items.line_total_paise` are net taxable line values before header tax; this is the existing KAROBIX source semantics and was preserved.
- `payments.amount_paise` (8,567,100) differs from `invoices.paid_paise` (8,598,600) in the source because historic seed data includes settled invoices without matching payment rows; the transfer preserves source rows exactly and does not synthesise values.

## 3. Row-count verification

- Report `tmp/pg-migration-apply.json` (generated 2026-12-24T16:07:29Z):
  - `tableCount`: 76
  - `sourceRows`: 2,938
  - `targetRows`: 2,938
  - `insertedRows`: 2,938
  - `skippedRows`: 0
  - `failedRows`: `[]`
  - `countMismatches`: `[]`
  - `foreignKeyMismatches`: `[]`
  - `moneyMismatches`: `[]`
  - `ok`: true
- Report `tmp/pg-migration-apply-rerun.json` (generated 2026-12-24T16:08:13Z):
  - `sourceRows`: 2,938; `targetRows`: 2,938
  - `insertedRows`: 0; `skippedRows`: 2,938
  - `failedRows`, `countMismatches`, `foreignKeyMismatches`, `moneyMismatches`: all `[]`
  - `ok`: true

All IDs, foreign-key relationships, tenants, branches, orders, bills, invoices, payments, refunds, taxes, employees, suppliers, customers, inventory, expenses and settings were transferred in foreign-key-safe order using the existing `scripts/sqlite-to-postgres.ts` mechanism. Inserts use `ON CONFLICT DO NOTHING`, so the repeated run does not duplicate records.

## 4. Schema and RLS verification

- Live public base tables: 77 = 76 KAROBIX tables + `schema_migrations`.
- Foreign keys/indexes/constraints were created by the five versioned migrations; no existing source table was dropped or reset.
- RLS enabled on all 77 base tables; 64 policies present.
- Preflight classification: `FULLY_MIGRATED`; pending migrations 0; checksum mismatches 0.

## 5. Post-migration test data note

After the baseline reconciliation, live PostgreSQL integration tests and the full-app smoke test created isolated QA tenants (`@qa.onepos.test` accounts, e.g. `pg.*`, `golive.*`) plus private QA documents in `karobix-documents`. These are development test artifacts. They were not part of the migrated source and do not change the source SQLite file or the baseline reconciliation results above. No migrated baseline row was deleted or intentionally edited.

## 6. Evidence files

- `tmp/sqlite-dry-run.json`
- `tmp/pg-migration-apply.json`
- `tmp/pg-migration-apply-rerun.json`
- `tmp/preflight-final.json`
- `tmp/go-live-smoke-1.json`, `tmp/go-live-smoke-2.json` (post-migration live app checks)
- Source and backup files listed in `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md`

No passwords, API keys, connection strings or encryption keys are included in this report.

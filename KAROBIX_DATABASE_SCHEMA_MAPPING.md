# KAROBIX Database Schema Mapping (SQLite → PostgreSQL)

Date: 2026-12-24
Source: verified copy of `data/onepos.db` (76 tables, 2,938 rows, integrity `ok`)
Target: Supabase PostgreSQL schema defined by `server/db/migrations/`

## 1. Summary

- **76 SQLite tables → 76 PostgreSQL tables.** No KAROBIX table is dropped or merged.
- **123 foreign keys** preserved. **149 PostgreSQL indexes** created across the schema (SQLite had 31 explicit indexes; PostgreSQL adds indexes for foreign keys, unique business keys, ordering sequences and lookup paths).
- **0 triggers** existed in SQLite. PostgreSQL uses explicit application transactions and `seq BIGSERIAL` columns instead of triggers.
- **76/76 PostgreSQL tables have RLS enabled.** 64 policies cover tenant-scoped tables and child tables; 12 global tables have RLS enabled without a permissive policy (deny-by-default for non-owner roles).
- **0 source-only columns** are lost: every SQLite column exists in the PostgreSQL table.
- **PostgreSQL-only columns** are additive with safe defaults or are populated by the application: `seq` ordering columns, GST split/tax-inclusive columns and Storage metadata.
- All 2,938 source rows were inserted into the PostgreSQL engine during preflight with 0 errors and 0 row-count or monetary-total mismatches. This does **not** replace the live Supabase apply, which is still pending credentials.

## 2. Migration files

| Version | File | Purpose |
| --- | --- | --- |
| 0001 | `0001_initial_schema.sql` | Complete relational schema: tables, primary keys, unique constraints, foreign keys, checks, indexes. |
| 0002 | `0002_rls_and_tenant_policies.sql` | Initial tenant RLS policy pass. |
| 0003 | `0003_storage_metadata_and_indexes.sql` | `documents.storage_provider`, `storage_bucket`, `storage_path` and storage indexes. |
| 0004 | `0004_rowid_order_and_constraints.sql` | `seq BIGSERIAL` on `audit_logs`, `expenses` and supporting indexes (SQLite rowid ordering replacement). |
| 0005 | `0005_rls_coverage.sql` | Complete RLS coverage: tenant tables, child tables via parent ownership, deny-by-default global tables. |

Applied versions and SHA-256 checksums are stored in `schema_migrations`. A transaction advisory lock prevents concurrent double-apply. Applied migration files must never be edited; add a new numbered migration.

## 3. Type and expression mapping

| SQLite / existing convention | PostgreSQL mapping | Notes |
| --- | --- | --- |
| `TEXT` UUID primary keys | `TEXT PRIMARY KEY` | IDs preserved exactly; no UUID cast that could reject legacy IDs. |
| Boolean-like `INTEGER` (`0/1`) flags | `SMALLINT` | Application writes `0/1`; defaults preserved. |
| Integer paise `*_paise` | `BIGINT` | Exact integer arithmetic, no floating-point money. |
| `REAL` quantities/costs (`ingredients.cost_per_unit_paise`, `reorder_level`, stock quantities) | `DOUBLE PRECISION` | Source uses REAL for ingredient cost per unit; values preserved (e.g. 4.5 paise). All order/invoice/payment/refund money uses BIGINT. |
| ISO-8601 UTC timestamp `TEXT` | `TIMESTAMPTZ` | Adapter serialises/parses UTC ISO strings so existing API/UI date handling is unchanged. |
| JSON stored as `TEXT` | `TEXT` | Existing JSON strings remain text; parsed by application helpers (`safeJson`). |
| `INTEGER PRIMARY KEY AUTOINCREMENT` | Existing explicit text IDs preserved; where rowid ordering was used, `seq BIGSERIAL` added | `audit_logs` and `expenses` now have `seq`; `order_items`, `invoice_items`, etc. use `seq` where migration 0001 defined it. |
| SQLite `LIKE` (ASCII case-insensitive) | `ILIKE` | Keeps search behaviour in PostgreSQL. |
| Scalar `MAX(0, x)` | `GREATEST(0, x)` | Aggregate `MAX(col)` is unchanged. |
| `GROUP_CONCAT(...)` | `STRING_AGG(...)` | Argument/separator forms adapted in `server/db/postgres.ts`. |
| `?` placeholders | `$1, $2, ...` | Translated outside string literals and quoted identifiers. |
| `INSERT OR IGNORE` | `INSERT ... ON CONFLICT DO NOTHING` | Used for idempotent seed/import operations. |
| `ORDER BY rowid` / `rowid DESC` | `ORDER BY seq` | `seq` columns added where required. |
| `? IS NULL` / `? = 'literal'` comparisons | `CAST(? AS TEXT)` form | Prevents PostgreSQL parameter type ambiguity. |
| `BEGIN IMMEDIATE` | `BEGIN` with Postgres.js transaction | Same service-level `tx()` boundaries; transactions roll back atomically. |
| SQLite `PRAGMA table_info` / runtime `ensureColumn` | Schema migrations only | PostgreSQL does not alter schema at request time. |

## 4. Additive columns (source shape vs target)

The source `data/onepos.db` predates some columns that SQLite runtime code adds on open (`ensureColumn`). PostgreSQL 0001 includes them directly:

- `invoices`: `cgst_paise`, `sgst_paise`, `igst_paise`, `tax_inclusive` (defaults `0` in target; historic rows keep their stored totals and are not rewritten).
- `invoice_items`: `cgst_paise`, `sgst_paise`, `igst_paise`, `seq`.
- `documents`: `storage_provider` (default `local`), `storage_bucket`, `storage_path`.
- `audit_logs`, `expenses`: `seq`.
- Other `seq` columns already present in 0001 for natural row ordering.

The SQLite-to-PostgreSQL utility copies the intersection of source and target columns, so missing additive columns take their PostgreSQL defaults. No historic financial value is recalculated during transfer.

## 5. Security and tenancy mapping

- Tenant ownership: every tenant business row keeps `tenant_id` with FK to `tenants(id)`.
- Branch ownership: business rows keep `branch_id`; server routes derive tenant/branch from the authenticated session and validate client-supplied IDs.
- RLS policies use `current_setting('app.is_platform_admin', true)` and `current_setting('app.tenant_id', true)`. Child tables without `tenant_id` inherit isolation through parent `EXISTS` checks: `document_access_logs`, `order_status_history`, `kitchen_ticket_items`, `payment_attempts`, `recipe_items`, `purchase_order_items`, `goods_receipt_items`.
- The backend connects as database owner/service role, which bypasses RLS. **Server-side authorization remains mandatory.** RLS protects direct Supabase Data API access by anon/authenticated roles.

## 6. Complete table mapping

Columns: source rows from `data/onepos.db`; column counts; PostgreSQL foreign keys and indexes; RLS; source-only columns (must be empty); PostgreSQL-only columns (additive).

| # | Table | Source rows | SQLite cols | PG cols | PG FKs | PG indexes | RLS | Source-only columns | PG-only columns |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| 1 | `attendance` | 50 | 9 | 9 | 2 | 2 | yes | — | — |
| 2 | `audit_logs` | 32 | 12 | 13 | 0 | 3 | yes | — | `seq` |
| 3 | `branches` | 2 | 15 | 15 | 1 | 3 | yes | — | — |
| 4 | `business_events` | 20 | 9 | 9 | 0 | 2 | yes | — | — |
| 5 | `business_profiles` | 1 | 31 | 31 | 1 | 2 | yes | — | — |
| 6 | `categories` | 5 | 6 | 6 | 1 | 2 | yes | — | — |
| 7 | `credit_notes` | 2 | 10 | 10 | 2 | 2 | yes | — | — |
| 8 | `customer_visits` | 114 | 8 | 8 | 1 | 1 | yes | — | — |
| 9 | `customers` | 6 | 14 | 14 | 1 | 3 | yes | — | — |
| 10 | `devices` | 4 | 8 | 8 | 2 | 2 | yes | — | — |
| 11 | `dining_areas` | 3 | 5 | 5 | 2 | 1 | yes | — | — |
| 12 | `discounts` | 0 | 14 | 14 | 1 | 1 | yes | — | — |
| 13 | `document_access_logs` | 0 | 8 | 8 | 1 | 2 | yes | — | — |
| 14 | `documents` | 0 | 15 | 18 | 2 | 4 | yes | — | `storage_provider`, `storage_bucket`, `storage_path` |
| 15 | `employee_invitations` | 0 | 12 | 12 | 4 | 3 | yes | — | — |
| 16 | `employees` | 10 | 13 | 13 | 3 | 3 | yes | — | — |
| 17 | `expenses` | 27 | 11 | 12 | 2 | 2 | yes | — | `seq` |
| 18 | `goods_receipt_items` | 3 | 5 | 5 | 2 | 1 | yes | — | — |
| 19 | `goods_receipts` | 1 | 10 | 10 | 4 | 2 | yes | — | — |
| 20 | `help_articles` | 10 | 10 | 10 | 0 | 2 | yes | — | — |
| 21 | `import_jobs` | 0 | 20 | 20 | 3 | 3 | yes | — | — |
| 22 | `import_rows` | 0 | 12 | 12 | 1 | 2 | yes | — | — |
| 23 | `ingredients` | 16 | 9 | 9 | 1 | 2 | yes | — | — |
| 24 | `invoice_items` | 407 | 13 | 17 | 1 | 1 | yes | — | `seq`, `cgst_paise`, `sgst_paise`, `igst_paise` |
| 25 | `invoices` | 211 | 26 | 30 | 3 | 4 | yes | — | `cgst_paise`, `sgst_paise`, `igst_paise`, `tax_inclusive` |
| 26 | `kitchen_stations` | 4 | 8 | 8 | 2 | 2 | yes | — | — |
| 27 | `kitchen_ticket_items` | 12 | 8 | 9 | 2 | 1 | yes | — | `seq` |
| 28 | `kitchen_tickets` | 9 | 16 | 16 | 2 | 3 | yes | — | — |
| 29 | `login_history` | 5 | 8 | 8 | 0 | 1 | yes | — | — |
| 30 | `loyalty_transactions` | 105 | 8 | 8 | 1 | 1 | yes | — | — |
| 31 | `menu_price_history` | 20 | 7 | 7 | 0 | 1 | yes | — | — |
| 32 | `notifications` | 7 | 10 | 10 | 1 | 2 | yes | — | — |
| 33 | `onboarding_approvals` | 0 | 13 | 13 | 1 | 1 | yes | — | — |
| 34 | `onboarding_assignments` | 0 | 16 | 16 | 2 | 3 | yes | — | — |
| 35 | `onboarding_checklist` | 0 | 11 | 11 | 1 | 2 | yes | — | — |
| 36 | `onboarding_documents` | 0 | 10 | 10 | 2 | 1 | yes | — | — |
| 37 | `onboarding_feedback` | 0 | 8 | 8 | 1 | 1 | yes | — | — |
| 38 | `onboarding_requests` | 0 | 14 | 14 | 2 | 2 | yes | — | — |
| 39 | `onboarding_sessions` | 0 | 11 | 11 | 2 | 2 | yes | — | — |
| 40 | `onboarding_task_comments` | 0 | 8 | 8 | 1 | 2 | yes | — | — |
| 41 | `onboarding_task_history` | 0 | 11 | 11 | 1 | 2 | yes | — | — |
| 42 | `onboarding_tasks` | 0 | 15 | 15 | 1 | 2 | yes | — | — |
| 43 | `order_items` | 417 | 20 | 21 | 2 | 2 | yes | — | `seq` |
| 44 | `order_status_history` | 229 | 6 | 7 | 1 | 1 | yes | — | `seq` |
| 45 | `orders` | 214 | 25 | 25 | 4 | 6 | yes | — | — |
| 46 | `payment_attempts` | 210 | 8 | 8 | 1 | 1 | yes | — | — |
| 47 | `payment_gateway_configs` | 0 | 9 | 9 | 1 | 2 | yes | — | — |
| 48 | `payment_reconciliations` | 0 | 14 | 14 | 1 | 1 | yes | — | — |
| 49 | `payments` | 210 | 20 | 20 | 2 | 4 | yes | — | — |
| 50 | `permissions` | 51 | 3 | 3 | 0 | 2 | yes | — | — |
| 51 | `plans` | 3 | 9 | 9 | 0 | 2 | yes | — | — |
| 52 | `product_modifiers` | 8 | 6 | 6 | 1 | 1 | yes | — | — |
| 53 | `product_station_mappings` | 20 | 2 | 2 | 2 | 1 | yes | — | — |
| 54 | `product_variants` | 8 | 6 | 6 | 1 | 1 | yes | — | — |
| 55 | `products` | 20 | 17 | 18 | 4 | 2 | yes | — | `hsn` |
| 56 | `purchase_order_items` | 6 | 6 | 6 | 2 | 1 | yes | — | — |
| 57 | `purchase_orders` | 2 | 11 | 11 | 3 | 2 | yes | — | — |
| 58 | `recipe_items` | 56 | 4 | 4 | 2 | 1 | yes | — | — |
| 59 | `recipes` | 15 | 7 | 7 | 2 | 2 | yes | — | — |
| 60 | `refunds` | 1 | 15 | 15 | 3 | 3 | yes | — | — |
| 61 | `reservations` | 1 | 12 | 12 | 3 | 1 | yes | — | — |
| 62 | `role_permissions` | 216 | 2 | 2 | 2 | 1 | yes | — | — |
| 63 | `roles` | 11 | 5 | 5 | 0 | 2 | yes | — | — |
| 64 | `sessions` | 5 | 11 | 11 | 2 | 4 | yes | — | — |
| 65 | `shifts` | 10 | 10 | 10 | 2 | 1 | yes | — | — |
| 66 | `stock_balances` | 32 | 6 | 6 | 3 | 3 | yes | — | — |
| 67 | `stock_movements` | 44 | 13 | 14 | 3 | 2 | yes | — | `seq` |
| 68 | `subscriptions` | 1 | 7 | 7 | 2 | 1 | yes | — | — |
| 69 | `suppliers` | 3 | 10 | 10 | 1 | 1 | yes | — | — |
| 70 | `tables` | 20 | 8 | 8 | 3 | 2 | yes | — | — |
| 71 | `tax_components` | 3 | 6 | 6 | 1 | 1 | yes | — | — |
| 72 | `tenant_users` | 11 | 5 | 5 | 2 | 3 | yes | — | — |
| 73 | `tenants` | 2 | 6 | 6 | 0 | 2 | yes | — | — |
| 74 | `user_roles` | 11 | 6 | 6 | 4 | 2 | yes | — | — |
| 75 | `users` | 12 | 9 | 9 | 0 | 2 | yes | — | — |
| 76 | `webhook_events` | 0 | 10 | 10 | 0 | 2 | yes | — | — |

## 7. Validation performed

1. Executed all five migration files on the PGlite PostgreSQL engine (real PostgreSQL SQL semantics in WASM): all OK.
2. Checked `information_schema`: 76 public tables, 123 foreign keys, 149 indexes, 76/76 RLS enabled, 64 policies.
3. Loaded every source row in FK-safe order into PostgreSQL tables using source column intersections: 2,938 inserted, 0 row errors, 0 count mismatches.
4. Compared 30 monetary/quantity sums across 12 financial/inventory tables: all matched (including orders 8,862,525 paise total; invoices 8,598,600 paise total / 8,598,600 paid / 10,000 refunded / 409,375 tax; payments 8,567,100; refunds 10,000; expenses 31,163,700; ingredients cost sum 2,340.5 paise).
5. Live Supabase execution was not run because `DATABASE_URL` is not configured. See `KAROBIX_DATABASE_RECONCILIATION_REPORT.md`.

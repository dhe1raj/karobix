# KAROBIX QA Test Data Register

Date: 2026-12-24
Database: Supabase PostgreSQL `karobix-dev` (project ref `pvskzbawxhvmwwfvvgoi`)
Method: read-only live database queries via `scripts/qa-data-register.ts`; output saved to Git-ignored `tmp/qa-data-register.json`
Deletions or modifications performed by this register: **NONE**

## 1. Purpose and result

This register separates original demo/development data from QA, smoke, and acceptance test data. It records tenant IDs, counts, artifacts, and cleanup guidance. It does not delete, update, or revoke any record, session, invitation, or Storage object.

Result: all 17 live tenant records were classified; **0 unclassified**. Data was restored/exported before this register; the backup contains the same test tenants and objects. Any cleanup needs explicit owner approval and must use a fresh verified backup first.

## 2. Live row totals and baseline comparison

| Measure | Rows | Note |
| --- | ---: | --- |
| Migrated baseline rows | 2,938 | Original SQLite-to-PostgreSQL baseline before QA/test records. |
| Backup export snapshot rows | 4,667 | Logical export at 2026-12-24T17:57:39Z; 77 public base tables. |
| Register recount total rows | 4,637 | 3,170 tenant-scoped rows + 1,467 global-table rows, read later on 2026-12-24. |
| Difference, export vs later register recount | 30 | Small live activity/session difference after export; not individually reconciled. No destructive writes were made by the restore drill or register. |
| Tenant-scoped test rows (smoke + integration + acceptance) | 1,477 | 1,098 prior integration + 103 prior smoke + 276 acceptance. |
| Original demo tenant rows | 1,684 | `Demo Restaurant` only. |
| Original system/platform tenant rows | 9 | `KAROBIX Implementation Team`. |
| Delivery/global baseline rows (derived) | 1,245 | 2,938 − 1,684 − 9; roles, permissions, plans, help, baseline config/global rows. |

The increase over the 2,938-row baseline is test/QA activity: QA tenants, their users/sessions/login history/audit logs/notifications, plus related global rows such as order/invoice items, ticket items, and status history.

## 3. Classification summary

| Classification | Tenants | Tenant-scoped rows | Keep or cleanup |
| --- | ---: | ---: | --- |
| Original demo/development data | 1 | 1,684 | **Keep.** Original Demo Restaurant used for demo/baseline. Do not delete with QA cleanup. |
| Original system/platform baseline | 1 | 9 | **Keep.** KAROBIX Implementation Team tenant for the demo Implementation Specialist account. |
| QA — prior integration/migration tests | 12 | 1,098 | QA test data. Cleanup candidate after owner approval. |
| QA — prior go-live smoke tests | 2 | 103 | QA test data. Cleanup candidate after owner approval. |
| QA — final post-Supabase acceptance test | 1 | 276 | QA test data; detailed below. Cleanup candidate after owner approval. |
| **Total** | **17** | **3,170** | No deletion performed. |

## 4. Tenant register

### 4.1 Original demo and system data (do not clean up as QA)

| Tenant | ID | Slug | Created (UTC) | Tenant-scoped rows | Key content |
| --- | --- | --- | --- | ---: | --- |
| Demo Restaurant | `5df4e709-396d-4c13-95c2-b4ca55449bd8` | `demo-restaurant` | 2026-12-22T13:46:07.624Z | 1,684 | Original demo tenant: 214 orders, 211 invoices, 10 employees, 0 Storage documents. Present in the 2,938-row migrated baseline. |
| KAROBIX Implementation Team | `tenant_karobix_platform` | `karobix-platform` | 2026-12-24T07:29:43.683Z | 9 | System/platform tenant for the demo Implementation Specialist account (`specialist@demo.onepos.app`). Present in migrated baseline. Keep for system/demo access. |

### 4.2 QA — prior integration/migration test tenants (12)

All were created during PostgreSQL integration testing on 2026-12-24 between 16:09 and 16:27 UTC. They are QA/test data, isolated from the original Demo Restaurant.

| Tenant | ID | Slug | Created (UTC) | Rows | Orders | Invoices | Docs | Employees |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| PG Kitchen | `29dceec0-3886-4676-af76-4c052801b5e5` | `pg-kitchen-rb4b2` | 16:09:25 | 28 | 0 | 0 | 0 | 1 |
| PG Kitchen | `666043bb-0a6e-44db-a139-df8fcb2e8e0d` | `pg-kitchen-rbx39` | 16:10:04 | 163 | 2 | 2 | 2 | 2 |
| PG Other Kitchen | `edcdbfb8-fbc1-4f5c-9504-1cc748e85993` | `pg-other-kitchen` | 16:10:30 | 19 | 0 | 0 | 0 | 1 |
| PG Kitchen | `739ac890-4bb6-4b42-b3c2-84ec82b9b372` | `pg-kitchen-reigl` | 16:12:06 | 79 | 1 | 1 | 0 | 2 |
| PG Kitchen | `299de384-6457-41e2-b500-2da6810b8281` | `pg-kitchen-rh13m` | 16:14:04 | 163 | 2 | 2 | 2 | 2 |
| PG Other Kitchen | `475cddfc-469b-4b71-83b3-50471578fe49` | `pg-other-kitchen-8036` | 16:14:36 | 19 | 0 | 0 | 0 | 1 |
| PG Kitchen | `a3c76dd9-2f63-43e6-998f-a47462caab75` | `pg-kitchen-rjt9x` | 16:16:14 | 163 | 2 | 2 | 2 | 2 |
| PG Other Kitchen | `38e60a13-a477-4fa5-8c6c-fc4194f13b20` | `pg-other-kitchen-8636` | 16:16:45 | 19 | 0 | 0 | 0 | 1 |
| PG Kitchen | `f50eb101-c97b-45ce-bf13-5cfc699915d3` | `pg-kitchen-rm386` | 16:17:57 | 163 | 2 | 2 | 2 | 2 |
| PG Other Kitchen | `6b5f20fe-e316-4e19-813d-b2c3689e0ab7` | `pg-other-kitchen-2761` | 16:18:27 | 19 | 0 | 0 | 0 | 1 |
| PG Kitchen | `7272d839-f78a-4e94-b0b3-34bec33876e4` | `pg-kitchen-rxf26` | 16:26:44 | 241 | 3 | 3 | 2 | 6 |
| PG Other Kitchen | `19089547-4630-476a-9a63-59c4e3234c2f` | `pg-other-kitchen-6138` | 16:27:13 | 22 | 0 | 0 | 0 | 1 |

These tenants hold 8 of the 14 Storage objects (2 each in four PG Kitchen tenants) and 8 invoices in total.

### 4.3 QA — prior go-live smoke test tenants (2)

| Tenant | ID | Slug | Created (UTC) | Rows | Orders | Invoices | Docs | Employees |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Go Live Smoke Restaurant | `34bec6d7-9191-413d-a0b5-5bf75cd84808` | `go-live-smoke-restaurant` | 16:36:18 | 49 | 1 | 1 | 1 | 1 |
| Go Live Smoke Restaurant | `3dc1d50e-5aee-45b1-ba47-030d3490130f` | `go-live-smoke-restaurant-8947` | 16:36:46 | 54 | 1 | 1 | 1 | 1 |

These hold 2 Storage objects. They are QA/smoke data, not original demo data.

### 4.4 QA — final post-Supabase acceptance tenant (1)

| Tenant | ID | Slug | Status | Demo? | Created (UTC) | Tenant-scoped rows | Orders | Invoices | Docs | Employees |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Acceptance Kitchen 20261224A | `6f4a2440-9fc3-4d9c-bf12-dbd7ee5f23f7` | `acceptance-kitchen-20261224a` | trial | No | 16:53:52.068 | 276 | 3 | 1 | 2 | 7 |

Branch: `Acceptance Main` (`58a4b601-6e2e-44ea-ae4b-3b54aadece60`), code `ACC`.

## 5. Final acceptance tenant detail

### 5.1 Staff and logins (test accounts; passwords not repeated)

| Code | Name | Role | Email | Employee ID |
| --- | --- | --- | --- | --- |
| EMP001 | Acceptance Owner | Owner | `qa.acceptance.20261224a@qa.onepos.test` | — (owner user) |
| EMP002 | Waiter One | Waiter | `qa.waiter.a@qa.onepos.test` | — |
| EMP003 | Priya Manager | Branch Manager | `qa.manager.a@qa.onepos.test` | `c9c7d998-3e86-4208-a6aa-41b5465a501e` |
| EMP004 | Kavya Cashier | Cashier | `qa.cashier.a@qa.onepos.test` | `65c080b5-93de-4eb3-8ad2-a6ea7397f132` |
| EMP005 | Chef Kitchen | Chef | `qa.kitchen.a@qa.onepos.test` | `2a00c075-8f97-4c29-b0f2-5ec8c96dd289` |
| EMP006 | Ramesh Inventory | Inventory Manager | `qa.inventory.a@qa.onepos.test` | `85ce36ba-b510-4810-a9e4-c61fc3b299eb` |
| EMP007 | Invitee One | Waiter | `qa.invitee.a@qa.onepos.test` | `4aa1be2c-dc66-4dac-a84d-81cb00b0f675` |

All seven employees have active linked users. Owner user ID: `95c2a617-bd02-4e26-b48a-fd443f20c6e6`. Invitee user ID: `042c26bd-4e56-4d28-8b3b-daea87426475`.

Test-account emails and names are fabricated QA data. No test password, password hash, invitation token, or real credential is recorded in this report.

### 5.2 Master data

| Record type | Count | Details |
| --- | ---: | --- |
| Dining areas | 1 | `Main Hall` (`4ba87aef-3a75-447d-9b8e-957b0a774b29`) |
| Categories | 1 | `Starters` (`3e0b554a-fb98-478a-9873-54efd9eb269b`) |
| Products | 5 | Paneer Tikka ₹220 (`e12e1250-254b-4c54-8040-762c4d8ac4fa`); Masala Chai ₹60 (`d37fd41b-0bb3-47f9-a921-f8ac8f51d2df`); Gulab Jamun ₹90 (`c82a9756-339a-48dc-b338-52d93eb45f1c`); Veg Fried Rice ₹180 (`b5f5a2c5-d683-44b9-b0f5-911a86600af6`); Veg Spring Roll ₹160 (`59566532-9640-4cdc-9253-d61bd06cd831`, OCR-imported, approved row 2). |
| Tables | 4 | T1 `849b2d11-4233-4973-beeb-b055bd243c70` (4 seats); T2 `c56fd01f-f2a3-4abe-b9f4-b6dd95f11059` (4); T3 `5eccca21-42fb-4192-838b-f1f6877b781c` (2); T4 `acf02f8e-3bdf-489d-8d67-b8f10bdf6e58` (4, added via UI). |
| Kitchen stations | 4 | Main Kitchen, Beverages, Desserts, Bakery |
| Ingredients | 2 | Paneer (`dbde26ce-9378-4bd3-beb4-86806a353fb9`, unit g, cost 40 paise/g, reorder 1,000 g); Tea Leaves (`2400a2ec-bc73-4347-9c33-4284dd96d1b5`, unit g, cost 50 paise/g, reorder 200 g) |
| Recipes | 1 | Paneer Tikka recipe (200 g Paneer per portion; 5 recipe item rows total across menu) |
| Suppliers | 2 | Acceptance Foods Supplier (`6b50af26-af63-42fb-abda-645d3ed9b9cf`); QA Packaging Supplier (`b9d152a0-4b16-4919-8e56-433480679e4a`) |
| Customers | 1 | Acceptance Customer (`2224b29e-2b2a-474d-b746-1c17d48ab46c`), phone `9000000123`, loyalty 17 points, ₹177.00 spend, 1 visit |
| Stock balances | 2 | Paneer 7,908.88 g; Tea Leaves 2,000 g. Stock value ₹4,163.55. |

### 5.3 Orders, kitchen, billing, payments and refunds

| Record | ID / number | Details |
| --- | --- | --- |
| Order | `90972715-9516-4aba-8e8c-067a484eb7ec` / `ORD-ACC-00001` | DINE_IN, table T1, COMPLETED, 2 rounds, 5 order items, total ₹777.00 |
| Order | `76e8e7b6-70ae-4afc-9d5c-0e82738ad9e6` / `ORD-ACC-00002` | TAKEAWAY, OPEN, 1 round, total ₹94.50, not invoiced |
| Order | `4c099cbc-0875-48cc-8894-1aedfc5772e0` / `ORD-ACC-00003` | TAKEAWAY, OPEN, 1 round, total ₹63.00, created by API helper for mobile kitchen test; not invoiced |
| Kitchen tickets | `KOT-00001`, `KOT-00002`, `KOT-00003`, `KOT-00004` | All `SERVED`; IDs `72992204-e106-420f-b3e5-9091a17c8c54`, `71353c1e-fe37-4153-8d2d-047dc8f9d6c6`, `e6d3ea38-f03f-4ab6-8b89-8513bfe40f62`, `b81395eb-a4a5-490e-87e4-fd6e45fc978f` |
| Invoice | `4dc3ac28-4a0b-4101-93ab-e8cd3d006508` / `INV-ACC-00001` | PAID; total ₹777.00; paid ₹777.00; refunded ₹600.00; `ORD-ACC-00001`; customer Acceptance Customer |
| Payment | `PAY-00001` / `f2859e57-637f-491b-a004-fa61075fa2d7` | CASH / COUNTER ₹500.00; status `REFUNDED`; full refund processed |
| Payment | `PAY-00002` / `6512bbfd-4e33-4989-aae0-0e772b484dd5` | UPI / COUNTER ₹277.00; status `PARTIALLY_REFUNDED`; **₹177.00 remains refundable but refund is blocked by defect ACC-01** |
| Refund | `REF-00001` / `c33a3a15-a2d1-433f-8127-e11cc121206f` | `PAY-00002`; ₹100.00; PROCESSED; reason “Partial refund test - spilled chai” |
| Refund | `REF-00002` / `fd441263-fcde-4cab-8bc6-ef706b7b6834` | `PAY-00001`; ₹500.00; PROCESSED; reason “Full cash payment refund test” |
| Credit note | `CN-ACC-00001` / `c4c6a25d-24f4-4642-9cec-9ab60a0f11a1` | REFUND; ₹100.00; linked to partial refund |
| Credit note | `CN-ACC-00002` / `c6afd059-fe93-41d8-a740-5a9f0693be1a` | REFUND; ₹500.00; linked to cash refund |
| Expenses | `3ae27734-4ea8-4eff-8dff-fa1063239e97` | Utilities; vendor `Acceptance Power`; description empty/null; ₹250.00; CASH; Acceptance Main |

### 5.4 Inventory, purchase and stock movements

| Record | ID / number | Details |
| --- | --- | --- |
| Purchase order | `5b1b3759-4983-46e8-b85c-07fcf7379d33` / `PO-00001` | RECEIVED; total ₹1,200.00 |
| Goods receipt | `f8ffe26c-53c2-4d22-959a-494a09aacecf` / `GRN-00001` | Receipt for PO-00001; total ₹1,200.00 |
| Stock movements | 6 rows | `OPENING` Paneer +5,000 g (balance 5,000); `OPENING` Tea Leaves +2,000 g (balance 2,000); `SALE_DEDUCTION` −400 g Paneer (balance 4,600); `REVERSAL` +51.48 g Paneer (refund REF-00001, balance 4,651.48); `REVERSAL` +257.40 g Paneer (refund REF-00002, balance 4,908.88); `PURCHASE` +3,000 g Paneer (GRN-00001, balance 7,908.88). |

### 5.5 Imports, documents and invitations

| Record | ID / job | Details |
| --- | --- | --- |
| Employee import job | `10977ca4-a0ea-4874-b026-54865af5b965` | `APPROVED`; import_type `employees`; source_type `text`; engine `manual-csv`; 1 row (Invitee One, confidence 0.93, email `qa.invitee.a@qa.onepos.test`), created EMP007 |
| OCR menu import job | `193f31ff-faeb-468e-b9ec-9f4d63ddb8b2` | `PARTIALLY_APPROVED`; import_type `menu`; source file `qa-menu-ocr.png`; engine `tesseract-local`; 3 OCR rows: Paneer Tikka (DRAFT, confidence 0.60, duplicate warning), Veg Spring Roll (APPROVED, 0.95, product created at ₹160.00), Masala Chai (DRAFT, 0.60, duplicate warning) |
| Document | `ab859f26-6ada-4464-b7ce-4649f4d0f2ac` | `QA Acceptance Document`; general; file `qa-acceptance-document.txt`; 108 bytes; SHA-256 starts `98e2e6a19c8b`; source `upload`; storage `supabase/karobix-documents`; uploaded via API multipart |
| Document | `4f0b9595-cb07-4541-9dfe-ced15461dd35` | `QA Acceptance OCR Menu`; import-menu; file `qa-menu-ocr.png`; 11,897 bytes; SHA-256 starts `4feaaa72c875`; source `smart-import`; auto-saved by OCR import job; storage `supabase/karobix-documents` |
| Document access logs | 4 rows | Browser download click and API download checks recorded |
| Employee invitations | `c6a9ba5f-4415-4152-b072-eba2813ff14a` (REVOKED); `a651fb24-b730-494b-8003-cac7c0b0bfc4` (ACCEPTED) | Both for employee `4aa1be2c-dc66-4dac-a84d-81cb00b0f675` / `qa.invitee.a@qa.onepos.test`; accepted 2026-12-24T17:25:20.143Z. Token hashes/tokens are not reproduced. |

### 5.6 Loyalty and ancillary rows

- Loyalty: EARN +35 (invoice), ADJUST −5 (refund REF-00001), ADJUST −23 (refund REF-00002), ADJUST +10 (manual UI adjustment). Final customer points: 17.
- Counts in this tenant: audit logs 99; business events 27; sessions 19; login history 17; notifications 11; customer visits 1; menu price history 5; tax components 3; tenant_users 7; user_roles 7; subscriptions 1; devices 1; business_profiles 1; order_items 5; stock_balances 2; recipes 1; import_rows 4; documents 2; document_access_logs 4.

## 6. Global-table rows (no `tenant_id`)

Global tables are shared across tenants. They contain baseline roles/permissions/help plus QA-specific users and global child rows. Do not truncate these tables during cleanup.

| Global table | Rows | Note |
| --- | ---: | --- |
| `tenants` | 17 | See classification above. |
| `users` | 44 | Baseline demo/system users plus QA/test users. |
| `roles` | 11 | Baseline role definitions; keep. |
| `permissions` | 52 | Baseline permissions; keep. |
| `role_permissions` | 219 | Baseline mapping; keep. |
| `plans` | 3 | Baseline plans; keep. |
| `help_articles` | 10 | Baseline help content; keep. |
| `schema_migrations` | 5 | Applied migration history; keep. |
| `invoice_items` | 424 | Includes QA invoice items. |
| `payment_attempts` | 226 | Includes QA payment rows. |
| `order_status_history` | 304 | Includes QA order history. |
| `kitchen_ticket_items` | 31 | Includes QA kitchen ticket items. |
| `recipe_items` | 63 | Includes QA recipe items. |
| `product_modifiers` / `product_variants` | 8 / 8 | Includes QA fixture rows. |
| `product_station_mappings` | 31 | Includes QA mapping rows. |
| `purchase_order_items` | 7 | Includes QA purchase item rows. |
| `goods_receipt_items` | 4 | Includes QA receipt item rows. |
| `webhook_events` | 0 | Empty. |

Global rows are mixed baseline and QA/test content. Cleanup needs a precise child-row plan, not broad `DELETE` or truncate.

## 7. QA vs original data — summary for decision makers

**Original development/demo data to keep:**
- `Demo Restaurant` tenant and its 1,684 tenant-scoped rows (214 orders, 211 invoices, 10 employees).
- `KAROBIX Implementation Team` platform tenant and 9 rows.
- Global baseline roles, permissions, role-permission maps, plans, help articles, migrations, and the original 2,938-row baseline content.
- Existing verified SQLite backups and pre-existing backup archives in `backup/`.

**QA/test data (candidates for cleanup only after approval):**
- 12 `PG Kitchen` / `PG Other Kitchen` tenants (`1,098` tenant-scoped rows; `8` Storage objects).
- 2 `Go Live Smoke Restaurant` tenants (`103` tenant-scoped rows; `2` Storage objects).
- 1 `Acceptance Kitchen 20261224A` tenant (`276` tenant-scoped rows; `2` Storage objects; full detail above).
- Related `users`, `sessions`, `login_history`, `notifications`, `audit_logs`, `business_events`, child items, and test-created global rows belonging to those tenants.
- The 14 Storage objects and 14 `documents` rows are all QA/test artifacts; there are no original demo documents in the bucket. The backup includes all 14 objects.

## 8. Cleanup guidance (NOT executed)

No cleanup was run. The following is a proposed procedure only.

1. Get explicit owner approval for the exact tenant IDs and date window. Decide whether to keep `Acceptance Kitchen` for re-testing or remove it.
2. Take a fresh verified backup first (`scripts/supabase-backup-export.ts`) and verify checksums/restore drill before deletion. Keep the current backup untouched as evidence.
3. Run a dry-run count of all tenant-scoped rows and related global rows for the approved tenant IDs; review `users`, `sessions`, `login_history`, `notifications`, `tenant_users`, `user_roles` and test-only accounts. Do not touch original demo/system accounts or baseline global rows.
4. Delete through an approved script or app service inside a transaction, in foreign-key-safe order, or delete the test tenants through a reviewed tenant-removal procedure if one exists. Do not use broad table truncation on global tables.
5. Remove only the approved QA Storage objects from `karobix-documents` after confirming their `documents` rows belong to those tenants; verify the bucket stays private.
6. Re-run row counts, financial totals, document counts, and `scripts/qa-data-register.ts` in read-only mode; record before/after counts and confirm Demo Restaurant and original baseline rows are unchanged.
7. Take a new verified backup after cleanup and update reports; do not delete QA evidence from `backup/` until the owner approves retention limits.
8. Keep credentials and invitation tokens out of cleanup logs and reports.

## 9. Evidence and related reports

- Read-only register script: `scripts/qa-data-register.ts`
- Register JSON output: `tmp/qa-data-register.json` (Git-ignored)
- Backup snapshot: `backup/supabase-logical-2026-12-24T17-57-39-503Z/`
- Final acceptance report: `KAROBIX_POST_SUPABASE_ACCEPTANCE_REPORT.md`
- Browser UX report: `KAROBIX_BROWSER_UX_TEST_REPORT.md`
- Backup and restore report: `KAROBIX_SUPABASE_BACKUP_RESTORE_REPORT.md`

**Register status:** Complete for audit purposes. **No live records were deleted, modified, or revoked by this register.**

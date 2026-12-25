# KAROBIX Post-Supabase Acceptance Report

Date: 2026-12-24
Application under test: KAROBIX development build at `http://127.0.0.1:3210`
Database under test: Supabase PostgreSQL `karobix-dev` (project ref `pvskzbawxhvmwwfvvgoi`, region `ap-south-1`, Free plan), 77 public base tables, RLS enabled 77/77, 64 policies
Storage under test: private Supabase Storage bucket `karobix-documents` (`public=false`)
Drivers: `DB_DRIVER=postgres`, `STORAGE_DRIVER=supabase`

## 1. Final verdict

**NOT READY for production or open go-live.** The development acceptance is **conditionally passed with exceptions**: the core restaurant workflow works end to end on the live Supabase database and private Storage, data stays consistent across pages, and the independent logical export and PGlite restore drill passed. However, one **critical refund defect**, one **live Supabase restore and offsite backup gap**, one **Git version-control gap for migrations**, and several smaller UX gaps remain. These are launch blockers or pre-launch actions.

This was a verification audit. No further migration was run, no live data was deleted, no application code was changed to fix defects, and no commit, push or deploy was made. SQLite rollback source `data/onepos.db` stayed unchanged: SHA-256 `b68bba6520d54d3867584ca2a4a4daf69c51994fd19c56d01d463d0a7c9db5ba`.

| Gate | Result | Note |
| --- | --- | --- |
| Core waiter → kitchen → cashier journey | **Passed** | Dine-in with two rounds, KOTs, invoice, split payment, and takeaway ordering work. |
| Refund workflow | **Failed** | A payment that is `PARTIALLY_REFUNDED` cannot be refunded again; ₹177.00 on `PAY-00002` cannot be refunded, and a full invoice refund after a partial refund cannot be completed in the UI. |
| Role-based access and navigation | **Passed** | Owner, Branch Manager, Cashier, Waiter, Kitchen, Inventory Manager, Implementation Specialist, and Platform Administrator were checked in real browser sessions. |
| Mobile KAROBIX Go, kitchen board, cashier at 390 px | **Passed with minor UX issues** | No page-level horizontal overflow. Some touch targets are smaller than 44 px. |
| Mobile smoke at 390 px for other roles | **Passed** | Owner, Branch Manager, Inventory Manager, Implementation Specialist, and Platform Administrator key screens fit at 390 px. |
| Backup export and integrity | **Passed** | 77 tables, 4,667 rows, 14 Storage objects, 17/17 checksums verified. |
| Restore drill in temporary PGlite | **Passed** | Schema, rows, constraints, indexes, policies, sequences, financial totals, foreign keys, and Storage objects matched. |
| Restore into a separate live Supabase project | **Blocked** | No separate target project or credentials; `pg_restore`, `psql`, `supabase` CLI, and `pg_dump` are not installed; restoring over `karobix-dev` is forbidden. |
| Git and secret safety | **Passed for secret exposure; Failed for migration version control** | `.env` is ignored and no real secret value was found in 290 non-`.env` files or 78 built files. Migration scripts and many application changes are still untracked/uncommitted in Git. |
| QA data register | **Passed** | 17 tenants classified; QA data separated from original demo/development data; no deletions. |

## 2. Scope, method and disclosures

- Real Chromium browser control was used against the running app. Desktop checks were done in a 1280-wide preview window. Mobile checks were done at 390×844 unless another width is stated.
- Browser file-picker upload is not available in the test browser tool. Document upload and OCR menu-image upload used authenticated app API multipart requests, followed by browser verification, review, download click, and DB/Storage verification.
- Some fixture setup was done through authenticated app APIs to save time: QA tenant owner registration/onboarding was done in the browser; staff, extra products, tables T1–T3, ingredients, supplier, customer, and order `ORD-ACC-00003` were seeded or created with helpers. Browser UI flows then used and verified those records. This is a hybrid test; it is not a pure click-only test.
- Smart Import approval and some destructive/action dialogs use the browser's native `window.confirm`. Browser automation set `window.confirm = () => true` in the test tab to accept these dialogs. This is a test-tool limitation and not a product crash.
- Test account passwords and the invitation token are not repeated in this report. The QA fixture tenant and its records are listed in `KAROBIX_QA_TEST_DATA_REGISTER.md`.
- No secrets, connection strings, API keys, or encryption keys are included in this report.

## 3. Role and viewport coverage

| Role | Desktop | Mobile | Result |
| --- | --- | --- | --- |
| Owner | Full admin navigation and main pages at 1280: Dashboard, Reports, Analytics, Activity log, Integrations, Settings, Onboarding tracker, Orders, Invoices, Payments, Expenses, Menu, Tables, Inventory, Customers, Employees/roles, Smart Import, Documents | 390: Dashboard and Reports checked for fit, content and controls | Passed (mobile smoke; not every owner page repeated on mobile) |
| Branch Manager | 1280 dashboard and branch view; billing/refund approval path exercised | 390: Billing counter checked; no overflow; main buttons at least 44 px high | Passed |
| Cashier | 1280 Billing counter, invoice, payment, refund dialogs, invoice detail | 390: Dashboard and Billing counter loaded cleanly; no page overflow; main buttons at least 44 px high | Passed (billing editor opened on desktop, not on mobile) |
| Waiter (KAROBIX Go) | Not the primary surface; kitchen and admin views checked | 390 full dine-in, added round, takeaway, request-bill, orders/history/profile flow; 320/360/430/768 layout, search, cart, quantity, remove and review checks | Passed (full order submission done at 390 only) |
| Kitchen | 1280 board: KOT #1–#3 full accept → start → ready → serve flow | 390 board: KOT #4 full accept → start → ready → serve flow; empty state after | Passed |
| Inventory Manager | 1280 restricted navigation, Inventory, stock ledger, Suppliers, Reports, Smart Import, Documents, Help | 390: Inventory page checked; stock value and quantities visible; no overflow | Passed |
| Implementation Specialist | 1280 `/implementation` workspace, empty states, Customers/Help navigation, Help Centre guides and article | 390: `/implementation` workspace checked; no overflow | Passed |
| Platform Administrator | 1280 `/platform` overview, tenant rows, no restaurant navigation; `/dashboard` redirected to `/platform` | 390: `/platform` overview checked; tenant rows visible in scroll container; no overflow | Passed |

## 4. Journey results A–M

| Journey | Result | Summary |
| --- | --- | --- |
| A. Setup, registration and onboarding | **Passed** | Real browser registration and onboarding created QA tenant `Acceptance Kitchen 20261224A`, branch `Acceptance Main`, owner account. Required-field validation, choice screen, loading state, workspace creation, toast, and starter setup worked. |
| B. Dine-in order, extra round and kitchen tickets | **Passed** | Waiter Go at 390 started dine-in on T1, added a second round, requested bill. Kitchen processed all tickets. Cashier billed and split-paid. |
| C. Takeaway order | **Passed** | Waiter Go at 390 created takeaway `ORD-ACC-00002` ₹94.50. Second takeaway `ORD-ACC-00003` was created by API helper and processed through the mobile kitchen board. Both takeaway orders remain open and unbilled by design of this test. |
| D. Billing, invoice and split payment | **Passed** | Invoice `INV-ACC-00001` for `ORD-ACC-00001`: subtotal ₹740.00 + GST ₹37.00 = ₹777.00. Cash ₹500.00 (`PAY-00001`) and UPI ₹277.00 (`PAY-00002`) recorded as counter payments. |
| E. Partial refund, full refund and credit notes | **Failed** | First partial refund of ₹100.00 (`REF-00001`, `CN-ACC-00001`) worked; full refund of cash payment ₹500.00 (`REF-00002`, `CN-ACC-00002`) worked. **Further refund on `PAY-00002` failed** with error `Only successful payments can be refunded (this one is PARTIALLY_REFUNDED)`, although the dialog showed refundable amount up to ₹177.00. An invoice-level full refund after a partial refund could not be completed. |
| F. Table and menu management | **Passed** | Category Starters and product Paneer Tikka created via browser. T4 added via UI with toast `Table added`; 4 tables shown. Availability toggle for imported product Veg Spring Roll worked and was set back to available. Final menu has 5 products. |
| G. Inventory, recipe, purchase order and stock | **Passed** | Opening stock Paneer 5,000 g and Tea Leaves 2,000 g. Sale deducted 400 g from Paneer; refunds reversed +51.48 g and +257.40 g; purchase receipt GRN-00001 added 3,000 g. Final Paneer 7,908.88 g; stock value ₹4,163.55; six stock movements shown in ledger. |
| H. Supplier and expense | **Passed** | Two suppliers recorded (`Acceptance Foods Supplier`, `QA Packaging Supplier`). Utilities expense ₹250.00 paid by cash to `Acceptance Power` on `Acceptance Main`; Expenses page showed total ₹250.00 and one entry. |
| I. Employee Smart Import, invitation and roles | **Passed with UX gap** | Pasted employee text import showed review/draft, approved in browser, created `EMP007` Invitee One. Invitation link created through app API (no invite action was found in the Employees page); invite page opened in browser, `Create my login` accepted, account auto-logged in as Waiter. Role restrictions applied. Post-invite landing showed access denied on `/dashboard` before `Open waiter app` worked. Roles/permissions modal viewed. |
| J. Customer, loyalty and manual adjustment | **Passed** | Customer `Acceptance Customer` linked to invoice. Loyalty ledger: +35 earned, −5 and −23 refund reversals, manual +10 adjustment from the UI; final 17 points, 1 visit, ₹177.00 spend. Customer detail history matched. Customer record was created by API fixture; loyalty adjustment was done in the browser. |
| K. Document Centre upload and download | **Passed with method note** | Two documents in private Supabase Storage: `QA Acceptance Document` (108 bytes) via API multipart upload, and `QA Acceptance OCR Menu` (11,897 bytes) saved by Smart Import. Browser Document Centre listed both and showed metadata. Browser download click logged an access event; API download bytes matched SHA-256. Browser native file picker upload was not automated. |
| L. Smart Import OCR menu review and approval | **Passed with method note** | Generated menu image uploaded through API multipart (`qa-menu-ocr.png`); job `193f31ff-...` used `tesseract-local`, status `PARTIALLY_APPROVED`. Review UI showed 3 OCR rows with confidence and duplicate warnings. Row 2 `Veg Spring Roll` (95%) approved in browser; toast `1 row(s) approved.` and approval summary shown; product created at ₹160.00. Duplicate rows remain draft. Browser picker upload and print dialogs were not automated. |
| M. Reports, analytics and CSV export | **Passed** | Reports page showed Daily Sales 1 invoice / gross ₹777.00 / tax ₹37.00 / refunds ₹600.00 / net ₹177.00; Refund report showed 2 processed refunds ₹600.00. Analytics showed net ₹177.00, refunds ₹600.00, expenses ₹250.00, payment mix, products, branch comparison and employee performance. CSV endpoint verified with HTTP 200 for `daily-sales` and `weekly-sales`; weekly row matched 1 / 777 / 37 / 600 / 177. Print button was not clicked. |

## 5. What the browser and API checks showed

### 5.1 Setup and tenant state
- Tenant: `Acceptance Kitchen 20261224A` (`6f4a2440-9fc3-4d9c-bf12-dbd7ee5f23f7`), status `trial`, not demo.
- Branch: `Acceptance Main` (`58a4b601-6e2e-44ea-ae4b-3b54aadece60`).
- Owner user: `95c2a617-bd02-4e26-b48a-fd443f20c6e6`. Seven employees exist (`EMP001`–`EMP007`), each with an active linked login. Four staff roles tested: Waiter, Branch Manager, Cashier, Kitchen; plus Inventory Manager and Invitee Waiter.

### 5.2 Ordering and kitchen
- `ORD-ACC-00001` (`90972715-...`): DINE_IN, table T1, 2 rounds, 5 order items, completed, ₹777.00.
- `ORD-ACC-00002` (`76e8e7b6-...`): TAKEAWAY, 1 round, OPEN, ₹94.50.
- `ORD-ACC-00003` (`4c099cbc-...`): TAKEAWAY, 1 round, OPEN, ₹63.00, created by API helper for the mobile kitchen test.
- Four kitchen tickets `KOT-00001`–`KOT-00004` are all `SERVED`.
- Kitchen board showed empty state, ticket cards, station filter chips, all four action stages, and a footer that says KOT printing uses the browser print dialog and silent thermal printing needs a local agent (not included).

### 5.3 Billing, payments and refunds
- Invoice `INV-ACC-00001` (`4dc3ac28-...`): PAID, total ₹777.00, paid ₹777.00, refunded ₹600.00.
- `PAY-00001` Cash/Counter ₹500.00 → `REFUNDED` after full refund `REF-00002` ₹500.00 (`CN-ACC-00002`).
- `PAY-00002` UPI/Counter ₹277.00 → `PARTIALLY_REFUNDED` after `REF-00001` ₹100.00 (`CN-ACC-00001`). ₹177.00 remains refundable in the database and dialog, but the refund action rejects the payment. This is a real launch blocker.
- Payments page showed 2 transactions: `PAY-00002` Partially Refunded −₹100.00; `PAY-00001` Refunded −₹500.00. Invoices page showed 1 invoice, billed ₹777.00, collected ₹777.00, refunded ₹600.00.
- Expense page: 1 entry, ₹250.00, category Utilities, vendor Acceptance Power, cash, recorded by Priya Manager.

### 5.4 Inventory and stock
- Stock movements: opening Paneer 5,000 g; opening Tea Leaves 2,000 g; sale deduction −400 g; refund reversal +51.48 g; refund reversal +257.40 g; purchase +3,000 g.
- Final Paneer 7,908.88 g; Tea Leaves 2,000 g; stock value ₹4,163.55 at cost (Paneer ₹0.40/g, Tea ₹0.50/g).
- Purchase order `PO-00001` ₹1,200.00 status `RECEIVED`; goods receipt `GRN-00001` ₹1,200.00.

### 5.5 Customers and loyalty
- Customer `Acceptance Customer` (`2224b29e-...`), phone `9000000123`: 17 points, ₹177.00 spend, 1 visit.
- Loyalty transactions: EARN +35, ADJUST −5, ADJUST −23, ADJUST +10. Customer detail in the browser matched.

### 5.6 Imports and documents
- Employee text import job `10977ca4-...`: `APPROVED`, source text, row `Invitee One` confidence 0.93, created `EMP007`.
- OCR menu import job `193f31ff-...`: `PARTIALLY_APPROVED`, file `qa-menu-ocr.png`, engine `tesseract-local`. Rows: Paneer Tikka (0.60, DRAFT, duplicate warning), Veg Spring Roll (0.95, APPROVED), Masala Chai (0.60, DRAFT, duplicate warning).
- Documents: `QA Acceptance Document` (general, 108 bytes, source `upload`) and `QA Acceptance OCR Menu` (import-menu, 11,897 bytes, source `smart-import`); both stored in `supabase/karobix-documents` and both included in the backup export.
- Employee invitations: one `REVOKED` and one `ACCEPTED` for `qa.invitee.a@qa.onepos.test`; invitation acceptance worked in the browser.

### 5.7 Owner, specialist and platform views
- Owner pages: Dashboard, Reports, Analytics, Activity log (87 events at that check; tenant has 99 audit rows in the later register), Integrations (all gateways Disabled, sandbox, key fields `Not set`), Settings (business profile, billing & tax, loyalty, plan, account), Onboarding tracker (no request empty state), Orders, Invoices, Payments, Expenses, Menu, Tables, Inventory, Customers all loaded with consistent figures.
- Inventory Manager: restricted navigation; 2 ingredients, stock value ₹4,163.55; no access errors observed on allowed pages.
- Implementation Specialist: `/implementation` loaded empty states (0 active customers, 0 active access, 0 awaiting owner, 0 open requests), Help Centre guides and article content loaded.
- Platform Administrator: `/platform` showed Organisations 16, Branches 24, Invoices 220, Gross ₹88,234.00; Acceptance Kitchen and test tenants appeared; no restaurant navigation; `/dashboard` redirected to `/platform`. The register counts 17 tenant records including the platform/system tenant, so 16 restaurant organisations matches.

### 5.8 Reports and cross-application consistency
The same figures appeared across Dashboard, Reports, Analytics, Orders, Invoices, Payments, Expenses, Customers, Inventory, and audit records:

| Measure | Value | Where checked |
| --- | --- | --- |
| Invoice gross / collected | ₹777.00 / ₹777.00 | Invoice list, detail, Dashboard, Reports, Analytics |
| Refunds processed | 2, total ₹600.00 | Payments, Invoices, Reports Refund, Dashboard, Analytics |
| Net sales in range | ₹177.00 | Dashboard, Reports Daily Sales, Analytics, weekly CSV |
| Expenses | ₹250.00 | Expenses page, Dashboard, Analytics |
| Customer spend / points | ₹177.00 / 17 | Customers page and database register |
| Stock value | ₹4,163.55 | Inventory page and ledger; matches Paneer + Tea at cost |
| Order totals | ORD-ACC-00001 ₹777.00, 00002 ₹94.50, 00003 ₹63.00 | Orders page and database register |

## 6. Defects found during acceptance

| ID | Severity | Status | Finding | Evidence / impact |
| --- | --- | --- | --- | --- |
| ACC-01 | Critical | Open | After a partial refund, the same payment cannot be refunded again. Error: `Only successful payments can be refunded (this one is PARTIALLY_REFUNDED)`. The refund dialog still shows refundable amount. | `PAY-00002` has ₹177.00 refundable but cannot be refunded. Invoice `INV-ACC-00001` shows ₹777.00 paid and ₹600.00 refunded, but remaining ₹177.00 cannot be refunded. Full invoice refund after partial refund is blocked. Server path inspected: `server/services/payments.ts`; not changed in this audit. |
| ACC-02 | Process / high | Open | Migration scripts and many application changes are not version-controlled in Git yet. `git ls-files server/db/migrations scripts server/migrations` returned nothing; `git status` shows `?? server/db/`, `?? server/migrations/`, `?? scripts/`, `?? server/lib/import-types.ts`, `?? ...` and many modified tracked files. | Requirement “all migration scripts are version-controlled” is not met. No commit made without owner approval. Commit migration files and application changes before handoff/deploy. |
| ACC-03 | Operational / high | Blocked | No restore into a separate live Supabase project; no `pg_dump` custom archive or `pg_restore`; Storage restore not re-uploaded to a separate private bucket. | `pg_dump`, `pg_restore`, `psql`, `supabase` are absent. Logical export and PGlite restore passed (`KAROBIX_SUPABASE_BACKUP_RESTORE_REPORT.md`), but this is not a live Supabase restore drill. |
| ACC-04 | UX / medium | Open | After accepting an employee invitation as Waiter, the browser lands on `/dashboard` with “You do not have access to this page”. The `Open waiter app` button works. | Confusing first login. Should redirect to `/go/tables` or the role's home after invite acceptance. |
| ACC-05 | UX / medium | Open | No invitation action was found on the Employees page. Invitation link had to be created by API helper after employee creation/import. | Owner cannot generate an invite from the Employees UI in this build. Invite acceptance itself works. |
| ACC-06 | UX / low | Open | Mobile touch targets smaller than 44 px: Go `Online` chip 62×32 px; Go category `All` tab 17×45 px; cart `Add note` 48×17 px; kitchen station/status chips 40–41 px high; Owner Reports period presets 26 px high and report list buttons 36 px high. Earlier checks also saw small demo-account buttons and links on mobile login. | Usability issue on phones; not a blocker for core flow. |
| ACC-07 | UX / low | Open | Kitchen login page footer shows developer text `KAROBIX is a product name. Set the legal company name in the environment (VITE_LEGAL_NAME).` | Unprofessional on a customer-facing login page. |
| ACC-08 | Info / test note | Confirmed not a defect | Smart Import approval uses native `window.confirm`. Browser automation paused until the test tab overrode `confirm`. | Real user clicks OK; approval completes correctly. |
| ACC-09 | Scope / high for live payments | Blocked by build scope | Payment gateways are labelled Disabled and everything runs in SANDBOX mode. No live Razorpay/other provider is connected. | Expected for this build, but a launch blocker if live card/UPI gateway processing is in launch scope. |

## 7. Security, Git and documentation audit

- `.env` is ignored by Git (`git check-ignore -v .env` matched `.gitignore:4`). `backup/`, `data/`, `tmp/`, and `dist/` are also ignored.
- No real secret value from `.env` (`DATABASE_URL`, DB password, Supabase secret key, payment encryption key) was found in 290 non-`.env` scanned files or 78 built files in `dist/`. `git ls-files` shows only `.env.example` under sensitive-name matching, and it contains empty placeholder values. `server/tests/supabase-config.test.ts` uses an obvious test-only dummy Supabase key and legacy test value, not a real credential.
- No `sb_secret_` value was found in the frontend build `dist/`.
- Git state: branch `main` at `732bdf8`; all acceptance work (including new scripts, migration files, reports, and application modifications) is uncommitted/untracked. No commit, push, or deploy was made, as required.
- Documentation updated to match the new backup implementation:
  - `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md`: new section 4A, Storage backup status, checklist.
  - `KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md`: Git migration-tracking note and backup/restore drill note.
- New scripts added:
  - `scripts/supabase-backup-export.ts`
  - `scripts/supabase-restore-drill.ts`
  - `scripts/qa-data-register.ts`
  - Existing tmp test helpers and evidence remain under Git-ignored `tmp/`.

## 8. Not tested

- Live payment gateway transactions (sandbox only by design).
- Print dialogs, PDF printing, and printed output appearance. CSV endpoint was checked; downloaded file rendering in Excel/Sheets was not.
- Native browser file-picker upload through the visible UI. Document and OCR image uploads used real app API multipart requests and browser verification.
- Real phone, tablet, camera, PWA install prompt, or non-Chromium browser. Viewport emulation was used in packaged Chromium.
- Real network loss / airplane mode for offline order capture and later sync. Only simulated `offline`/`online` events were tested; no queued order was saved and synced end to end.
- Cashier invoice/billing editor at mobile width (Billing counter page loaded at 390; editor and payments were exercised at desktop 1280).
- Full interaction flows at 320, 360, 430, and 768 px beyond layout, search, add-to-cart, quantity, remove, and review checks; the full dine-in/takeaway submission was at 390 px.
- Reservation creation, attendance/shift workflows, branch CRUD, employee edit/deactivate/reset password, customer creation through UI, supplier edit/deactivate, purchase order cancel/partial receipt, stock transfers UI, loyalty redemption, table QR ordering.
- Owner mobile pages other than Dashboard and Reports; only one key mobile screen per remaining role was checked at 390 px. Desktop was the main surface for Owner, Inventory Manager, Implementation Specialist, and Platform Administrator.
- Security penetration testing, direct RLS enforcement under a restricted database role, rate limiting, and long-running load/performance testing.
- Full existing automated test suite was not rerun for this audit; browser acceptance plus targeted API checks were used.
- Restore into a separate live Supabase project or separate private Supabase bucket.

## 9. Blocked items

1. **Separate live Supabase restore drill**: no separate temporary Supabase project/target credentials. `pg_restore`, `psql`, `supabase` CLI, and `pg_dump` are not installed. Restoring over `karobix-dev` is forbidden. The PGlite restore drill passed, but it does not prove restore into a live Supabase project.
2. **Separate private Supabase bucket restore**: Storage objects were restored to an isolated local temp folder and verified; re-upload into a separate private Supabase bucket was not done.
3. **Off-device encrypted backup copy**: logical export exists only in local Git-ignored `backup/`; production-grade encryption, retention, and offsite copy are not set up.
4. **Production hosting, monitoring and backup schedule**: not part of this development acceptance; Supabase Free is a development plan.

## 10. Remaining launch blockers

| Priority | Blocker | Required action |
| --- | --- | --- |
| P0 | Partial-refund state blocks further refunds (`ACC-01`) | Fix server refund state handling so a `PARTIALLY_REFUNDED` payment can be refunded for the remaining amount, and define a safe invoice-level full-refund flow. Add regression tests for repeated partial refunds, refund to zero, and full invoice refund after partial refund. Re-test in browser. |
| P0 | Migrations not committed (`ACC-02`) | Review the worktree and commit migration files, runner, scripts, app changes, and reports after owner approval. Verify `git ls-files server/db/migrations` lists all 5 migrations and that no secrets are staged. |
| P0 | Live Supabase restore not validated (`ACC-03`) | On an approved separate temporary Supabase project with `pg_dump`/`pg_restore` or an approved API restore path, restore the verified backup, check schema/RLS/row counts/financial totals/FKs, and test app login, dashboard, billing, documents, and Storage private download. Re-upload Storage objects to a separate private bucket. |
| P1 | Production backups and environment | Move off Free plan for production; set automated PostgreSQL backups/PITR, encrypted offsite logical export with retention and restore schedule, and Storage object backup. |
| P1 | Production hosting and cutover | Deploy to approved hosting with production env values, HTTPS, secure cookies, demo mode off, monitoring, and a tested rollback plan. |
| P1 | Employee invitation UX (`ACC-05`) and post-invite landing (`ACC-04`) | Add/repair invite action in Employees UI and redirect new staff to their role home after invite acceptance. |
| P2 | Mobile touch targets and login footer (`ACC-06`, `ACC-07`) | Increase targets to at least 44×44 px; remove developer environment hint from customer-facing login footer. |
| Check | Live payment gateway in scope? (`ACC-09`) | If live payments are required for launch, connect and certify a provider; otherwise label launch as counter-recorded/sandbox payments only. |

## 11. Evidence and related reports

- `KAROBIX_BROWSER_UX_TEST_REPORT.md`: page-by-page browser results, measurements, mobile width checks, and UX issues.
- `KAROBIX_SUPABASE_BACKUP_RESTORE_REPORT.md`: export contents, checksums, PGlite restore drill output, and live restore blocks.
- `KAROBIX_QA_TEST_DATA_REGISTER.md`: classification of original demo data versus QA/smoke/acceptance data, detailed acceptance records, and cleanup guidance. No deletions performed.
- Backup directory: `backup/supabase-logical-2026-12-24T17-57-39-503Z/` (Git-ignored).
- Restore report: `backup/supabase-logical-2026-12-24T17-57-39-503Z/restore-drill-report.json` (`passed: true`).
- QA register JSON: `tmp/qa-data-register.json` (Git-ignored).
- Screenshots and evidence: files under `tmp/` including `go-*-390.png`, `kitchen-board-1280.png`, `cashier-*.png`, `manager-dashboard-1280.png`, `invoice-detail-1280.png`, `ocr-review-1280.png`.

## 12. Final statement

KAROBIX on Supabase PostgreSQL and private Supabase Storage is **functionally usable for development testing** across the tested restaurant roles and journeys, and the independent logical backup plus PGlite restore drill are verified. **Do not open the live product to restaurants yet.** Fix the refund defect, commit migrations and application changes, and complete a live Supabase restore/Storage restore drill into a separate project before any production launch decision.

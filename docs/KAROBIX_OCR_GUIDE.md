# KAROBIX OCR Guide — Smart Import Centre

KAROBIX Smart Import Centre turns files into **draft rows** and then into business records only after a person approves them. No import publishes data by itself.

Related guides: [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md) · [KAROBIX_DOCUMENT_SECURITY.md](KAROBIX_DOCUMENT_SECURITY.md) · [KAROBIX_ONBOARDING_PLAYBOOK.md](KAROBIX_ONBOARDING_PLAYBOOK.md) · [KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md](KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md)

## 1. Import categories (9)

| Type key | Label | Input | Result after approval |
| --- | --- | --- | --- |
| `menu` | Menu | Excel, CSV, PDF text, photo OCR, pasted text | Categories (created if missing) + products + price history |
| `product_catalogue` | Product catalogue | Same as menu, plus SKU column | Products with SKU and description |
| `employees` | Employees | Excel, CSV, PDF text, pasted text | Employees **without login**; secure invitation for each email |
| `suppliers` | Suppliers | Excel, CSV, pasted text | Suppliers |
| `customers` | Customers | Excel, CSV, pasted text | Customers with consent flag |
| `expenses` | Expenses | Excel, CSV, receipt photo OCR, pasted text | Expenses (rupees converted to paise) |
| `opening_stock` | Opening stock | Excel, CSV, pasted text | Ingredients + OPENING stock ledger movement |
| `purchase_invoices` | Purchase invoices | Excel, CSV, PDF text, bill photo OCR, pasted CSV | **One DRAFT purchase order**; original bill stays attached |
| `recipes` | Recipes | Excel, CSV, pasted text | Recipes + recipe items for stock deduction |

## 2. Input formats and engines

| Input | Engine (stored on the job) | Notes |
| --- | --- | --- |
| `.xlsx` / `.xls` | `xlsx` | First sheet is read. First non-empty row is the header. |
| `.csv` file | `csv-file` | Header row + data rows. |
| Pasted CSV / TSV / `;` text | `manual-csv` | Same as a CSV file. Always available; no OCR needed. |
| `.txt` / plain OCR-style lines | `manual-text` | Menu lines: `Dish name 280`; a short line without a number is a category heading. |
| PDF with text layer | `unpdf-text` | A scanned PDF with no text layer is rejected with a clear message. Upload an image instead. |
| PNG / JPG / WEBP | `tesseract-local` (or external provider) | Real OCR with Tesseract.js. Language data is local: `@tesseract.js-data/eng`. |

### OCR engine availability

- The server checks the local engine files at runtime: `tesseract.js` worker script, `tesseract.js-core`, and `@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz`.
- `GET /api/imports/types` returns `ocr: { available, engine, provider, localReady, externalConfigured, message }`. The Smart Import screen shows this status.
- If no engine is available, the screen says so in plain words and image upload returns a clear error. Excel, CSV, PDF text, and pasted text still work. OCR is **never** faked.
- The local engine runs inside the server. No document leaves the server.

### Optional external provider (server environment only)

| Variable | Value | Notes |
| --- | --- | --- |
| `OCR_PROVIDER` | `google_vision`, `ocr_space`, or `test_mode` | Empty = local Tesseract only. |
| `OCR_API_KEY` | provider key | Never sent to the browser and never logged. |
| `OCR_API_ENDPOINT` | optional URL override | Defaults to the provider's public endpoint. |

`test_mode` is a deterministic offline stand-in used only when explicitly configured for automated tests. It is never enabled by default.

## 3. Review workflow (no silent publish)

1. **Upload or paste.** A pasted CSV/text import is parsed immediately and returns `201`. An uploaded file is saved to the private Document Centre (`category = import-<type>`, `source = smart-import`) with a SHA-256 hash and the job is queued as `UPLOADED`; the upload request returns `202` without running OCR, PDF, Excel or row parsing. A duplicate file returns the existing document.
2. **Processing (polled).** The browser calls `POST /api/imports/:id/process`. One request atomically claims the job, reads the saved file, extracts raw text or a table, and creates draft rows. A crash or host timeout leaves the job `PROCESSING`; a later call can reclaim it after 150 seconds and duplicate inserts are blocked. Jobs are limited to 1,000 rows. The job stores `engine`, `raw_text` (first 20,000 characters), and `summary_json` (including `ocr: true` and review notes for OCR).
3. **Draft rows.** Each row is validated and gets:
   - `data_json` — canonical fields for the type;
   - `confidence` — 0.00 to 1.00 (header match, engine confidence, warnings, duplicates);
   - `warnings_json` — plain-language problems;
   - `duplicate_of` — existing record id or `row N`;
   - `status` — `DRAFT` until a person acts.
4. **Job status:** `NEEDS_REVIEW` → `PARTIALLY_APPROVED` → `APPROVED`, or `CANCELLED`, or `FAILED` (extraction failed, with `error`).
5. **Edit.** `PATCH /api/imports/:id/rows/:rowId` re-validates the row (including duplicates).
6. **Reject.** `POST /api/imports/:id/reject-row` marks one row `REJECTED`.
7. **Approve.** `POST /api/imports/:id/approve` with `rowIds` (or all draft rows) and optional `includeDuplicates`. Rows with missing required fields become `ERROR` and are listed in `errors`. Approved rows get `target_id`. Rows are saved in a transaction; a failed row does not roll back other rows.
8. **Audit.** `IMPORT_UPLOADED`, `IMPORT_APPROVED`, `IMPORT_CANCELLED`, `IMPORT_FAILED` are written to `audit_logs`.

**Duplicates** are skipped by default: flagged rows stay `DRAFT` so the user can edit the name, reject them, or explicitly approve with `includeDuplicates: true`.

## 4. Security rules that are enforced in code

- **Employee imports never read passwords or identity/bank columns.** Headers matching `password, passcode, pin, aadhaar, aadhar, pan, bank, bank account, account number, account no, ifsc, upi, upi id, card, card number, cvv` are ignored. They are listed in `summary.skippedColumns` and shown in the review screen. The values never enter `data_json`, the job, or the logs.
- Employee approval creates employees with `user_id = NULL`. No password is created. Each employee with an email gets a one-time invitation link (`employee_invitations`, SHA-256 token hash, 7-day expiry). The plain token is returned once to the owner in the approval response and is never stored.
- Menu, catalogue, and recipe imports inherit the tenant's default tax rate when no tax column exists.
- No API returns file paths. Downloads go through authenticated endpoints only.

## 5. Type-specific rules

### Menu / Product catalogue
- Price is in rupees and must be a number ≥ 0. It is stored in paise.
- `Tax %` becomes basis points (`5` → 500). Unknown values fall back to the default tax component.
- `Veg` accepts `veg, vegetarian, yes, y, true, 1` and `non-veg, nonveg, no, n, false, 0, egg`. Default is Veg.
- Station is matched by code or name. Unknown station → default station with a warning.
- Duplicate product names (existing or in the same batch) are flagged.

### Employees
- Roles are mapped to `waiter, cashier, kitchen, branch_manager, inventory_manager`. Unknown roles become `waiter` with a warning.
- Branch is matched by code or name. Default is the job branch or the first branch.
- Salary is monthly rupees. Joined date accepts `YYYY-MM-DD`, `DD/MM/YYYY`, or `MM/DD/YYYY` (decided from the values).
- `POST /api/employees/bulk` supports `deactivate`, `activate`, `change_branch`, and `change_role_title`. Deactivation requires `confirm: true`; it disables the login and revokes sessions.

### Purchase invoices (draft only)
- All approved lines become **one** `purchase_orders` row with `status = 'DRAFT'`.
- Supplier and ingredients are matched by name; missing ones are created (ingredient unit `g/ml/pcs`).
- The PO `notes` contain the invoice number, invoice date, and the attached document id.
- **Stock does not change.** No `goods_receipts` or `stock_movements` rows are created here.
- To receive goods: `PATCH /api/purchase-orders/:id/order` (DRAFT → ORDERED), then `POST /api/purchase-orders/:id/receive`. Receiving creates a goods receipt and `PURCHASE` stock movements with the GRN as reference.
- A bill with the same invoice number (matched in PO notes) is flagged as a duplicate.

### Opening stock
- Unit `kg` is converted to `g` and `l` to `ml`; the unit cost is converted with it.
- Quantity must be > 0. Approval creates a missing ingredient, adds to any existing balance, and posts an `OPENING` movement with `reference_type = 'IMPORT'`.
- A second opening stock import for the same ingredient is flagged as a duplicate.

### Expenses
- Amount is in rupees → paise. Date defaults to today. Payment method must be `CASH, UPI, CARD, OTHER` (default `CASH`).
- The expense is booked to the job branch or the first branch.

### Recipes
- The product must already exist. Missing ingredients are created with unit `g`, so check units after approval.
- Existing recipe lines for the same ingredient are updated; new lines are added.

## 6. API reference (imports and documents)

| Method and path | Permission | Purpose |
| --- | --- | --- |
| `GET /api/imports/types` | `imports.view` or `imports.manage` | Type definitions, sample formats, notes, OCR status |
| `GET /api/imports?type=` | `imports.view` / `imports.manage` | Import jobs with row counts |
| `POST /api/imports` | `imports.manage` | Multipart (`importType`, `file` or `text`, `title`, `branchId`) or JSON (`importType`, `text`) |
| `GET /api/imports/:id` | `imports.view` / `imports.manage` | Job, rows, summary, document, target PO |
| `PATCH /api/imports/:id/rows/:rowId` | `imports.manage` | Edit and re-validate a draft row |
| `POST /api/imports/:id/reject-row` | `imports.manage` | Reject one draft row |
| `POST /api/imports/:id/cancel` | `imports.manage` | Reject all remaining drafts and close the job |
| `POST /api/imports/:id/approve` | `imports.manage` | Approve selected or all draft rows |
| `GET /api/documents` | `documents.view` | List tenant documents |
| `POST /api/documents` | `documents.manage` | Upload a document (multipart `file`, `title`, `category`) |
| `GET /api/documents/:id` | `documents.view` | Metadata + access history |
| `GET /api/documents/:id/download` | `documents.view` | Authenticated download (logged) |
| `POST /api/documents/purge-expired` | `documents.manage` | Remove files past `retention_until` |

## 7. Database tables (migration 001)

`import_jobs`, `import_rows`, `documents`, `document_access_logs`, `employee_invitations` (plus onboarding tables and `help_articles`). See `server/migrations/001_smart_import_onboarding.sql`; the same DDL is appended to `server/schema.sql` with `CREATE TABLE IF NOT EXISTS`.

Run `bun run migrate` to back up the database file and apply migrations. `scripts/migrate.ts` copies the DB to `backup/` before applying and prints the exact rollback command.

## 8. Known limitations

- PDF import reads the text layer only. Scanned PDFs must be uploaded as images (OCR) or pasted as text.
- OCR accuracy depends on image quality. Low-confidence rows are marked and must be reviewed.
- OCR is English (`eng`) only. Regional language images are not supported yet.
- Image OCR processes one image per import job.
- Excel: only the first sheet is read.
- The OCR worker starts for each image request (about 1 second). There is no warm worker pool yet.
- For purchase invoices, stock unit conversion for `kg`/`l` is applied on import; mixed units on one bill should be checked in review.
- `includeDuplicates: true` can create a second product/customer record when the user explicitly asks for it; unique constraints (e.g. customer phone) still protect against duplicate contacts.

## 9. Test results (see server/tests/upgrade.test.ts)

| Test | Result |
| --- | --- |
| 1 OCR status, 9 types, Help Centre | Pass |
| 2 Menu CSV drafts → approval → reject duplicates | Pass |
| 3 Menu photo OCR (real Tesseract, fixture image) | Pass |
| 4 Excel menu import | Pass |
| 5 Employee import blocks password/Aadhaar/PAN/bank; invitations | Pass |
| 6 Invitation accept + one-time password | Pass |
| 7 Bulk deactivate needs confirm; sessions revoked | Pass |
| 8 Purchase invoice → DRAFT PO, document attached, stock unchanged | Pass |
| 9 Send PO → goods receipt → stock ledger | Pass |
| 10 Supplier + customer imports + duplicate phone | Pass |
| 11 Opening stock + OPENING movement | Pass |
| 12 Expense import (paise) | Pass |
| 13 Recipe import | Pass |
| 14–15 Document Centre privacy, manual fallback, failed job | Pass |
| 16–19 Onboarding, authorisation, sessions, checklist gate, launch | Pass |
| 20 Help search/context, audit coverage, migration + backup | Pass |

# KAROBIX Final QA Report

Date: 24 December 2026
Build reviewed: local working tree (not committed, not pushed, not deployed)
Reviewers: Buffy (AI coding agent) with the local Chromium browser panel and scripted API checks
Design review: see [KAROBIX_DESIGN_AUDIT.md](KAROBIX_DESIGN_AUDIT.md) and [DESIGN.md](../DESIGN.md)

## 1. Scope and method

- Backup taken before any change: `backup/pre-ui-upgrade-2026-12-24.tar.gz` (web, server, docs, README, package.json, excluding node_modules, dist and uploads).
- Live local database `data/onepos.db` was **not** reset or edited. Browser and mutation QA ran against a separate temporary database `data/qa-browser.db` with `KAROBIX_UPLOAD_DIR=tmp/qa-uploads` on `http://127.0.0.1:3301`. Visual review also read `data/onepos.db` read-only through the local server.
- Two Node/Bun test documents, three generated PNG photographs, two generated Excel files, one generated two-page PDF and deliberate corrupt/oversize/HTML/EXE uploads were used.
- Findings are based on what was observed. Items not exercised are listed as not verified, not as passed.

## 2. Screens tested in the browser

Screenshots are in `docs/screenshots/`.

| Screen | Desktop 1366x768 | Phone | Notes |
| --- | --- | --- | --- |
| Sign in (`/login`) | Viewed (`05`) | Not captured | Demo quick-login works. Copy updated (tagline, no em dashes) |
| Owner dashboard | Viewed (`01`), overflow check pass | Viewed 360x800 (`02`), overflow check pass | Sidebar, flat cards, dark-on-orange buttons, no blur |
| Smart Import (`/imports`) | Viewed (`04`), overflow check pass | Viewed 360x800 (`03`), overflow check pass | 9 type cards, OCR status banner, sample format |
| Employee import review | Viewed (`06`) | Not captured after fix | Draft row values visible; horizontal scroll now inside table panel only |
| Document Centre (`/documents`) | Viewed (`07`), overflow check pass | Not captured | 10 documents listed, badges and actions visible |
| Onboarding request / choice (`/onboarding`) | Not captured | Not captured | Exercised through API flow only |
| Owner tracker (`/onboarding-tracker`) | Empty state (`08a`) and launched state (`08b`) viewed | Overflow checked only | 22/22 tasks, 18/18 checklist, session log visible |
| Implementation workspace (`/implementation`) | Viewed (`11`) | Viewed 360x800 (`12`), no overflow | Sidebar is limited to Implementation and Help. Mobile bottom nav fixed |
| Implementation task management / owner approvals | Not captured | Not captured | Exercised by API end-to-end flow (22 task updates, approval decision) |
| Help Centre (`/help`) | Viewed (`09`) | Not captured | Opens first article; search not typed in browser |
| Staff invitation (`/invite/:token`) | n/a | Viewed 390x844 (`10`) | Real invitation token rendered; password accept verified by API |
| Login marketing panel | Viewed | Not captured | Still uses feature cards with icon squares (see audit limitations) |

Legacy modules were **not** all visually captured in this pass. Dashboard was viewed; Orders, Tables, Billing, Menu, Inventory, Payments, Reports, Kitchen, KAROBIX Go and Settings received the shared design-token changes (radius, colour, blur removal, focus states) but a full screen-by-screen screenshot review remains open.

## 3. OCR and extraction test results

All uploads went through the real `/api/imports` endpoint on the QA server with local Tesseract (`tesseract-local`), `xlsx` or `unpdf-text`. No mock OCR was used.

| Test | File | Engine | Extracted rows | Result | Accuracy observations |
| --- | --- | --- | --- | --- | --- |
| A. Menu photograph | `server/tests/fixtures/menu-ocr.png` | tesseract-local | 4 | PASS | STARTERS / Paneer Tikka 280 / Chicken 65 320 / BEVERAGES / Masala Chai 40 / Filter Coffee 50 all correct. Names, categories and integer prices exact. Rows flagged duplicate because the demo menu already has these dishes; default approval skipped them correctly |
| B. Multi-page PDF menu | generated 2-page PDF | unpdf-text | 5 | PASS | Both pages read. `QA Dal Makhani 320.5` decimal kept. A page header line ("QA BISTRO MENU - PAGE 2") was first parsed as a dish at price 2; fixed in parser and re-run gave 5 clean rows |
| B2. Menu Excel | generated `.xlsx` | xlsx | 3 | PASS | Category, name, price (rupees), Tax % (5) and Veg (yes/no) read correctly. Duplicate rows flagged, skipped on default approval |
| C. Employee spreadsheet | generated `.xlsx` with Password, Aadhaar, PAN, Bank Account, IFSC columns | xlsx | 2 | PASS | 5 forbidden columns listed as skipped and values absent from drafts. Names, phones, role, salary, joined date (2026-02-15, 2026-03-01) correct. Only one invitation created (the row with email) |
| D. Employee-list photograph | generated PNG | tesseract-local | 5 | PARTIAL | Phone numbers (9848012345, 9848067890, 9848011111) and names (Kiran Rao, Lakshmi Devi, Imran Khan) read correctly. Header/title lines also became drafts, so the reviewer must reject them. Role and monthly salary stayed inside the name text ("Kiran Rao waiter 21000"), role defaulted to waiter and salary was blank. Drafts are editable and warning says to add role and branch |
| E. Supplier purchase invoice photograph | generated PNG | tesseract-local | 2 | PARTIAL | Supplier (QA Dairy Supplies), invoice no (QA-BILL-7741), date (22-12-2026 → 2026-12-22) correct. Paneer Block: "2 kg x 320" converted to 2000 g at 0.32/g, line correct. Fresh Cream: OCR/parser turned "1 l x 210" into quantity 11, unit g, rate 210 with **no warning** on that row. PO created as one DRAFT with both lines, original bill attached, stock unchanged (229804 before and after), duplicate upload flagged both rows |
| F. Expense receipt photograph | generated PNG | tesseract-local | 1 | PASS after fix | First run created 7 unusable rows because `Label: value` lines were treated as table rows. Fixed parser now yields one row: date 2026-12-21, category Utilities, description Electricity Charges, amount 1234.5, UPI, vendor QA Power. Approved row in DB: amount_paise 123450, correct paid date |
| G. Opening stock spreadsheet | generated `.xlsx` | xlsx | 3 | PASS | 12.5 kg QA Tomato → 12500 g; 2.25 l QA Olive Oil converted; unit cost read. OPENING movements posted and balance 12500 verified in DB |
| Corrupt PDF | text file with .pdf | n/a | 0 | PASS | 422 "The PDF could not be read. Check that it is a valid, unlocked PDF file."; failed job recorded |
| Corrupt PNG | text file with .png | n/a | 0 | PASS after fix | First run **crashed the server process** inside Tesseract. Added image signature check and worker error handling; now 422 "The image could not be read. Upload a clear PNG, JPG or WEBP photo." and server stays up |

Summary of accuracy checks requested:

- Product names and Indian prices: exact on test A, B, B2.
- Decimal amounts: 320.50 and 1234.50 preserved (normalised to 320.5 and 1234.5 internally, stored in paise correctly).
- GST values: Tax % column read; GSTIN read on invoice text; invoice photo GSTIN line present in raw text but the draft PO does not store supplier GSTIN (it is stored on a new supplier only if the supplier record is created).
- Quantities and units: correct for Excel, PDF-less image invoice row 1 and opening stock; wrong on invoice image row 2 with no warning (finding B-2 below).
- Employee names and phone numbers: exact on photo; role and salary not separated from free-form photo line.
- Indian-language documents: **not tested and not supported**. Only `eng` traineddata is bundled. No other language packs exist in the project.
- Scanned PDFs: rejected with a clear message (text layer required). Not tested with a real scanner.

## 4. Data integrity checks

| Check | Result | Evidence |
| --- | --- | --- |
| Duplicate menu detection | PASS | Re-upload of the same menu file flagged 3 of 3 rows as duplicate and reused the same document id (SHA-256 match). Default approval approved 0 rows |
| Duplicate employee detection | PASS (by design) | Duplicate rows are flagged by email/name key and skipped by default. Not re-run as a separate browser test; covered by existing upgrade test |
| Duplicate invoice detection | PASS | Re-upload of the same invoice photo flagged 2 of 2 rows as duplicate of the existing draft PO |
| Inventory mapping | PASS | Ingredients created with unit conversion; kg→g and l→ml applied; QA Tomato 12.5 kg → 12500 g |
| No duplicate stock deductions | PASS | Opening stock test posted one OPENING movement per ingredient; invoice flow posted PURCHASE movements only on goods receipt |
| Stock only after goods receipt | PASS | Draft PO: stock 229804 → 229804. Receiving before sending returns 409. After send + receive: 229804 → 231815 with GOODS_RECEIPT movements |
| Original uploaded files remain available | PASS | Each job has `document_id`; Document Centre lists originals; PO notes contain attached document id. Download UI not clicked in browser in this pass (API download covered by upgrade test) |
| Failed imports can be retried | PARTIAL | Failed/corrupt uploads return a clear error and no partial records. The user must start a new import from the form; there is no one-click "Retry" button on a failed history job |
| Tenant isolation on documents | PASS | Other tenant: 404 on metadata, download, access log, import job and purchase order. Anonymous download: 401 |

## 5. White-glove onboarding end-to-end test

A fictional restaurant **QA Spice Route 8072764** was created and taken through the full journey using the real API on the QA server (owner browser screens viewed for the tracker and workspace).

| Step | Result |
| --- | --- |
| 1. Owner requests assisted onboarding | PASS. Request 201, 22 tasks, 18 checklist items, 10 phases |
| 2. Specialist receives request | PASS. Visible in open requests |
| 3. Specialist claims (assignment pending owner authorisation) | PASS. Duplicate claim rejected 409. Setup view blocked 403 NOT_AUTHORISED before authorisation |
| 4. Owner authorises 5 days with financial + employee flags | PASS |
| Owner revokes, then re-authorises | PASS. After revoke specialist gets 403 ACCESS_REVOKED; re-authorise returns ACTIVE |
| 5. Specialist starts visible work session | PASS. Owner sees the active session |
| 6. Organisation and first branch configured | PASS. Owner remains `owner` of the new workspace |
| 7. Menu imported and approved in new workspace | PASS. 2 products created |
| 8. Employees imported, invitation created | PASS. Invitation accepted with a password (201), signed in with waiter role |
| 9. Tables and kitchen stations | PARTIAL. Tables API works, but the new workspace had **0 tables** (tables are added by the user later). The checklist allows "Dining areas and tables created" to be ticked without server-side proof |
| 10. Billing settings | PASS (from organisation creation flow; tax rate and invoice prefix set) |
| 11. Training recorded | PARTIAL. All 22 tasks were marked COMPLETED with notes; there is no separate training record or attendance link |
| 12. Final workflow tested | NOT EXECUTED in this QA run. No order → bill → payment was placed inside the new workspace |
| 13. Owner approves setup | PASS. Approval requested by specialist, decided APPROVED by owner |
| 14. Ready for launch | PASS. Blocked until 18/18 checklist, then 200 |
| 15. Owner feedback and launch | PASS. Feedback 201, launch 200, assignment COMPLETED, session ended, later setup call 403 ACCESS_ENDED |

Access boundaries verified: specialist gets 404 for an unrelated/random assignment, 403 on customer imports, documents, organisation and employees; no `password_hash`, `$argon2` or token hash appears in specialist responses; owner can revoke at any time.

## 6. Security findings

| Test | Result | Evidence |
| --- | --- | --- |
| Cross-tenant document metadata / download / access log | PASS | 404 for all three from a second registered tenant after creating its organisation |
| Unauthorised document download | PASS | 401 without a session |
| Invalid uploads | PASS | HTML and EXE rejected 400 UNSUPPORTED_FILE |
| Oversize upload | PASS | 11 MB file rejected 400 FILE_TOO_LARGE (limit 10 MB) |
| Corrupted files | PASS after fix | 422 with readable message; server survived (after crash fix) |
| Unauthorised imports | PASS | Anonymous import 401; specialist import 403 |
| Specialist access boundaries | PASS | 403 before authorisation, 403 after revoke, 403 after launch, 404 for unrelated assignment |
| Owner approvals | PASS | Owner decision endpoint returns 200 and records decision |
| Specialists have no business permissions | PASS | 403 on documents, imports; upgrade test also covers invoices, employees, organisation |
| Audit logs | PASS | Import uploaded/approved/cancelled/failed, document uploaded, onboarding assigned/authorised/revoked/session/organisation/tasks/checklist/approvals/documents/feedback/launch and SPECIALIST_SETUP_VIEWED rows present |
| File retention and deletion | PARTIAL | Every document gets `retention_until` = created + 365 days; purge endpoint exists and is permission-gated. Purge of actually expired files was not exercised (no expired rows in fresh data); upload/download access rows present (UPLOAD x11), DOWNLOAD log covered by upgrade test |

## 7. Bugs discovered and fixed in this QA pass

| # | Severity | Bug | Fix |
| --- | --- | --- | --- |
| B-1 | High | A corrupted image upload crashed the whole server process (Tesseract worker error uncaught) | `server/lib/ocr.ts`: validate PNG/JPG/WEBP signature before OCR, supply `errorHandler`, catch recognise errors and terminate the worker safely. Re-tested: 422 and server stays up |
| B-2 | High | CSV text dates were re-formatted by the spreadsheet library: `2026-01-10` became `2026-10-01` (day/month swapped) | `server/lib/extract.ts`: CSV/TSV/semicolon text is parsed by a small delimiter parser that keeps raw values; XLSX is only used for real workbooks |
| B-3 | High | Import review table forced the whole page to 1912px at 1366px | `web/src/index.css`: grid children min-width 0; `min-w-0` on Import Centre columns. Page now 1366px, table scrolls inside panel |
| B-4 | Medium | Receipt photo `Label: value` lines became 7 junk expense rows instead of one expense | `server/lib/import-types.ts`: `parseExpenseReceiptLines` maps date/category/vendor/description/amount/payment labels into one draft with a review warning |
| B-5 | Medium | PDF menu page heading ("... PAGE 2") became a dish priced 2 | `parseMenuLines` skips lines ending in `page <n>` |
| B-6 | Medium | Help Centre opened with a blank right panel; article used a second `h1` | Auto-open first result; article title is `h2` |
| B-7 | Medium | Implementation workspace said "My customers 0" while a completed customer was listed, and on phones the bottom nav collapsed to a lone "More" button | Label changed to "Active customers"; mobile bottom nav for specialists now shows Customers, Help, More; stat grid 2 columns on phones |
| B-8 | Low | Guide dismiss button was 24x24; Invite page had no `h1` | 44x44 target; invitation welcome heading is `h1` |
| B-9 | Low | White on orange primary buttons and on red-500 failed WCAG AA; input borders too faint; blurred headers/scrims; gradient backgrounds; em dashes in copy | Design pass in `KAROBIX_DESIGN_AUDIT.md` |

QA script note: one check printed "FAIL" because the script expected HTTP 200 for invitation accept while the API correctly returns 201 Created. This is a script assertion error, not an application defect; the acceptance, role and session result were correct.

## 8. Feature classification

| Feature | Status | Notes |
| --- | --- | --- |
| Smart Import Centre (9 types), draft review, edit, reject, approve, duplicates | TESTED | API tests + browser review screen + real OCR/extraction tests above |
| Local Tesseract OCR (English) | TESTED | Real fixture and generated photos; corrupt-image handling fixed |
| Excel, CSV, pasted text, text-layer PDF | TESTED | Menus, employee, opening stock, multi-page PDF |
| Scanned PDF OCR | NOT IMPLEMENTED | Rejected with a clear message; upload image instead |
| Indian-language OCR | NOT IMPLEMENTED | Only `eng` data bundled |
| Employee photo parsing of role/salary | PARTIALLY TESTED | Name/phone accurate; role/salary need manual edit in review |
| Purchase invoice OCR numeric accuracy | PARTIALLY TESTED | Header/supplier/date correct; one line mis-read unit/qty without a warning. Requires review before approval |
| Document Centre storage, isolation, download, logging, retention metadata | TESTED | API + browser; purge of expired rows not exercised |
| Staff invitations (import-created employees) | TESTED | API and browser render |
| Manual "Add employee" with email creates login directly; invite endpoint only for no-login employees | WORKING (by design) | Interface does not explain this clearly; consider a note |
| White-glove onboarding request, claim, authorise, revoke, sessions, org creation, tasks, checklist, approvals, docs, feedback, launch | TESTED | Full QA flow; 22 tasks and 18 checklist items |
| Specialists' access controls and audit | TESTED | 403/404 boundaries, no secret material in responses |
| Help Centre search/context and docs | PARTIALLY TESTED | Context and article view viewed; typing a search query in the browser was not done (search covered by upgrade tests) |
| Anti-slop design system (tokens, focus, pointer, reduced motion, flat surfaces) | TESTED | Code + screenshots; full responsive/keyboard sweep not done |
| Full responsive sweep of all 23 screens at 8 bands and both orientations | NOT IMPLEMENTED (QA gap) | See section 9 |
| Dark mode | NOT IMPLEMENTED | Deliberate single light theme for counter/kitchen use |
| Email/WhatsApp notifications | NOT IMPLEMENTED | In-app notifications only |
| Antivirus file scanning | NOT IMPLEMENTED | Type, extension, size and signature checks only |
| One-click retry for failed import jobs | NOT IMPLEMENTED | Re-upload from the form works |

## 9. Remaining limitations and deployment blockers

Blockers before deploying to `https://karobix.prod.page`:

1. **Do a full responsive and keyboard sweep** on real devices: 320x700, 360x800, 375x812, 390x844, 412x915, portrait and landscape, 768x1024, 1024, 1366, 1600, plus 200% zoom. This QA pass only measured 360, 390, 768 (one page) and 1366 on selected screens.
2. **Visually review the legacy modules** (Billing, Kitchen, Tables, Menu, Inventory, Suppliers, Invoices, Payments, Reports, Analytics, KAROBIX Go, Settings) after the token changes. Shared components and CSS changed; they were not all opened in the browser.
3. **Tighten OCR invoice safety.** Add an explicit "read by OCR, check quantities and units" warning to all OCR-derived rows and review the "1 l → 11 g" mis-parse. Until then, do not treat invoice photo extraction as reliable without human check.
4. **Onboarding checklist evidence.** The checklist can be ticked without server-side proof (for example tables = 0 while "Dining areas and tables created" is done). Require a setup snapshot check or evidence before allowing go-live.
5. **Complete the legacy end-to-end sale test in a fresh white-glove workspace** (waiter order → kitchen → bill → payment) during customer onboarding.
6. **Test OCR with real restaurant photos and receipts** in the pilot's lighting and paper quality. Synthetic Arial images are clean; real thermal receipts are harder.
7. **Email/notifications** for invitations and onboarding status are not sent. Share links and status updates manually.
8. **Purge test** for expired documents and a real backup/restore drill on the host are still required.
9. Deploy only after the user reviews this report. No commit, push or deploy was done.

Non-blocking improvements:

- Employee photo OCR could recognise role keywords and numeric salary on the same line.
- The login marketing panel still uses four feature cards with icon squares and the shared `StatCard` shell remains on the dashboard.
- Help Centre mobile layout and search interaction should be checked visually.
- A "Retry import" action for FAILED jobs would save steps.

## 10. Regression results

| Check | Result |
| --- | --- |
| `bun test` (15 existing acceptance + 20 upgrade tests) | 35 pass, 0 fail, 708 assertions |
| `bun run typecheck` (server + web) | pass |
| `bun run build` | pass (Vite; only the existing chart chunk size warning) |
| Project backup before changes | `backup/pre-ui-upgrade-2026-12-24.tar.gz` |
| Local demo database `data/onepos.db` | Not reset and not modified by the QA flow (QA used `data/qa-browser.db`) |
| Temporary QA database and uploads | Removed after the run |
| Commit / push / deploy | Not done |

## 11. Final status

The upgrade and the UI transformation are **functionally working and pass all automated tests**, and the new screens have been exercised in a real browser at desktop and phone widths. Production readiness is **not** claimed: the responsive sweep on all screens and devices, visual review of the legacy modules, OCR invoice warning improvements and checklist evidence checks remain open before the first real restaurant goes live.

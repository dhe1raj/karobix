# KAROBIX Browser UX Test Report

Date: 2026-12-24
Application: KAROBIX development build at `http://127.0.0.1:3210` (Supabase PostgreSQL `karobix-dev` + private Supabase Storage)
Browser: packaged Chromium via the local preview browser tool
Desktop viewport: 1280-wide preview window
Mobile viewports: 390×844 main mobile check; KAROBIX Go additionally checked at 320×700, 360×780, 430×900, and 768×1024

## 1. UX verdict

**Passed with exceptions.** The browser UI is usable across all eight roles. Core waiter, kitchen, cashier, owner, inventory, specialist, and platform views load with real data and clear feedback. No page-level horizontal overflow was seen on the checked mobile widths.

**Failed:** the refund workflow has a critical state bug: after a partial refund, the payment cannot be refunded again. The UI asks for the remaining ₹177.00 but the server returns an error, so the remaining amount and a full invoice refund cannot be completed.

**Minor open UX issues:** small touch targets on mobile, post-invitation landing on an access-denied dashboard, no visible invite action in the Employees page, and a developer environment hint on the kitchen login footer.

**Blocked / not automated:** native browser file-picker upload, real offline network loss/sync, print dialogs/PDF print, real mobile devices, and non-Chromium browsers.

Method disclosure: browser flows and layout checks were run against the real app. Some fixture records and multipart file uploads were created through authenticated app APIs, followed by browser verification. Native `window.confirm` dialogs were accepted with a test-only override in the tab. No database records were deleted.

## 2. Role and viewport coverage matrix

“cw” is `document.documentElement.clientWidth`; “sw” is `document.documentElement.scrollWidth`. `sw ≤ cw` means the document did not scroll horizontally.

| Role | Desktop check | Mobile check | Result |
| --- | --- | --- | --- |
| Owner | 1280: Dashboard, Reports, Analytics, Activity log, Integrations, Settings, Onboarding tracker, Orders, Invoices, Payments, Expenses, Menu, Tables, Inventory, Customers, roles modal | 390: `/dashboard` and `/reports`, cw/sw 375/375, real data shown. Reports period presets are 26 px high; report list buttons are 36 px high | Passed (mobile smoke) |
| Branch Manager | 1280: dashboard and branch operations; refund approval action | 390: `/billing`, cw/sw 375/375, 2 open orders ₹157.50, today's collection ₹777.00, refunded ₹600.00; `Generate bill` buttons ≥ 44 px | Passed |
| Cashier | 1280: billing counter, invoice and payment dialogs, refund flow, invoice detail | 390: `/login`, `/dashboard`, `/billing`; cw/sw 375/375; table inside horizontal scroll container does not widen page; main buttons ≥ 44 px; billing editor not opened at 390 | Passed (mobile smoke for billing counter) |
| Waiter (KAROBIX Go) | Not primary target; waiter view tested on mobile | 390 full dine-in, added round, takeaway, request bill, orders/history/profile. 320/360/390/430/768 layout/search/cart checks. 360 simulated offline/online indicators | Passed (full submission at 390 only; offline sync not tested end to end) |
| Kitchen | 1280 board: KOT #1–#3 full ticket flow | 390 `/kitchen/login` and `/kitchen/board`: KOT #4 full ticket flow; no page overflow; filter row scrolls horizontally inside header | Passed |
| Inventory Manager | 1280 restricted nav, Inventory, stock ledger, Suppliers, Reports, Smart Import, Documents, Help | 390: `/inventory`, cw/sw 375/375; 2 ingredients, Paneer 7,908.88 g, stock value ₹4,163.55, no small main buttons | Passed (mobile smoke) |
| Implementation Specialist | 1280 `/implementation` workspace, empty states, Customers/Help nav, Help Centre guides and article | 390: `/implementation`, cw/sw 375/375; empty-state counters and workspace text shown; nav links visible | Passed (mobile smoke) |
| Platform Administrator | 1280 `/platform`: Organisations 16, Branches 24, Invoices 220, Gross ₹88,234.00; `/dashboard` redirected to `/platform` | 390: `/platform`, cw/sw 375/375; overview metrics and tenant table shown; no page-level overflow | Passed (mobile smoke) |

## 3. KAROBIX Go mobile viewport checks

| Width × height | Page | Page overflow | Key measurements / result |
| --- | --- | --- | --- |
| 390×844 | `/go/tables`, `/go/menu`, cart sheet, review sheet | None (`sw` = 390) | Tables 4; no overflow. `Online` chip 62×32 px. Category `All` 17×45 px. Cart `Add note` 48×17 px. Cart buttons (`−`, `+`, remove, close) 44×44 px; `Send to kitchen` 48 px high. Full waiter order submission worked. |
| 320×700 | `/go/tables`, `/go/menu`, search, add, review | None (`sw` = 320) | Tables 4. Search `Gulab` returned 1 dish; Gulab Jamun ₹90.00 → estimate ₹94.50; cart item added, reviewed, removed, sheet closed. `Send to kitchen` 288×48 px. Only small controls: `Online` 62×32 and category `All` 17×45; dialog had `Add note` 48×17. |
| 360×780 | `/go/tables`, `/go/menu`, offline/online simulation, `/go/profile` | None (`sw` = 360) | Tables 4; search `Chai` returned 1 dish. Simulated offline: chip `Offline`, banner `No internet. You can still take orders...`, cart warning `You are offline. This order will be saved on this phone...`, button `Save order for sync`. Restored online: toast `Back online. Queued orders are sending to the kitchen now.` Profile showed 0 waiting, `All synced`, `Connection Online`. Bottom nav tabs 72×64 px at 360. |
| 430×900 | `/go/menu`, search, add, cart, review | None (`sw` = 430) | Search `Tikka` returned 1 dish; Paneer Tikka ₹220.00 → ₹231.00; cart add/review/remove worked. `Send to kitchen` 398×48 px. Same small items (`Online` 32 px high, `All` 17 px wide, `Add note` 17 px high). |
| 768×1024 | `/go/tables`, `/go/menu`, search, add, quantity, remove | None (`sw` = 768) | Layout fits; search `Chai` returned 1 dish; Masala Chai ₹60.00 → ₹63.00; quantity increased to 2 → ₹120.00 subtotal, ₹126.00 estimate; removed item; cart empty state shown. Only `Online` under 44 px high on menu. |

320, 360, and 768 px checks did not submit new orders. The full dine-in and takeaway UI submission was done at 390 px; `ORD-ACC-00003` and KOT #4 at 390 px used an API-created order fixture.

## 4. Kitchen board checks

- Desktop 1280: KOT #1–#3 moved through `Accept ticket` → `Start preparing` → `Mark ready` → `Mark served`; columns updated and empty state returned.
- Mobile 390: `/kitchen/login` showed Email, Password, Sign in, demo kitchen accounts only while demo mode is on, and footer text with a developer environment hint (`VITE_LEGAL_NAME`). Login as Chef succeeded.
- Mobile 390 `/kitchen/board` before fixture: empty state `No active kitchen tickets`; after KOT #4 appeared under `New tickets`, full four-step flow worked: Accept → Start preparing → Mark ready → Mark served; empty state returned.
- Filter chips: `All0` 41×45 px; station chips 40 px high (`All stations` 87×40, `Main Kitchen` 98×40, `Beverages` 82×40, `Desserts` 72×40, `Bakery` 63×40). The filter row scrolls horizontally; one filter button extended to x=429 inside a 390 px viewport while page `scrollWidth` stayed 390.
- Footer disclosure: `KOT printing uses the browser print dialog. Silent printing to thermal printers needs a local print agent (not included).` Print dialog was not tested.
- Header has `Refresh tickets` and `Sign out` icon buttons.

## 5. Cashier and mobile admin checks

- Cashier login at 390: no horizontal overflow (`cw/sw` 375/375).
- Cashier `/dashboard` at 390: today's sales and trend render; the wide data table sits inside a horizontal scroll container so the page itself does not scroll sideways.
- Cashier `/billing` at 390: loaded cleanly on two separate navigations. Open orders 2 ₹157.50; today's collection ₹777.00; refunded today ₹600.00; open orders `ORD-ACC-00003` Masala Chai ×1 ₹63.00 and `ORD-ACC-00002` Gulab Jamun ×1 ₹94.50, each with a `Generate bill` button; no page overflow; main buttons ≥ 44 px.
- Manager mobile `/billing` at 390: same layout; no page overflow; no small main buttons.
- Owner mobile `/reports` at 390: content fits; report period presets (`Today`, `7d`, `30d`, `90d`) are 26 px high; report list buttons are 349×36 px, below 44 px.
- Owner mobile `/dashboard` at 390: no page overflow; net sales ₹777.00 for the selected range shown.

## 6. Role-specific page observations

### Owner
- Dashboard, Reports, Analytics, Activity log, Integrations, Settings, Onboarding tracker, Orders, Invoices, Payments, Expenses, Menu, Tables, Inventory, Customers loaded without blocking errors and with consistent figures.
- Reports: list of 14 reports; Daily Sales showed 1 invoice, gross ₹777.00, tax ₹37.00, refunds ₹600.00, net ₹177.00. Refund report showed 2 processed refunds, ₹600.00. `Export CSV` was clicked; reports CSV endpoint also returned HTTP 200 with correct attachment header and rows.
- Analytics: net sales in range ₹177.00, billed invoices 1, AOV ₹777.00, discounts ₹0.00, refunds ₹600.00, expenses ₹250.00, best day 24 Dec ₹777.00; payment mix Cash 1 ₹500.00 and UPI 1 ₹277.00; branch comparison `Acceptance Main ACC`: 1 invoice, ₹777 gross, ₹600 refunds, ₹250 expenses, ₹177 net; employee performance showed Waiter One; top products chart listed Paneer Tikka, Veg Fried Rice, Masala Chai.
- Activity log: 87 events at first check, event-type filter, search, date fields, Prev/Next pagination, business events tab. Rows showed login/logout, document, employee, import, refund, table, etc.
- Integrations: clear sandbox notice; Razorpay Disabled, mode SANDBOX, Key ID/secret/webhook secret `Not set`; webhook URL shown. No keys exposed.
- Settings: Business profile, Billing & tax, Loyalty, Plan, Account tabs; business profile form with required trade name, GSTIN hint, categories, address fields and Save button.
- Onboarding tracker: empty state `No white-glove onboarding request yet` and `Go to setup` button.
- Orders: tabbed live/completed/cancelled/all; `ORD-ACC-00002` takeaway open ₹94.50; `ORD-ACC-00001` completed ₹777.00 linked `INV-ACC-00001`.
- Invoices: 1 invoice, billed/collected ₹777.00, outstanding ₹0.00, refunded ₹600.00.
- Payments: tabs Payments / Refunds & approvals / Reconciliation & settlements; 2 transactions, with status filters and method/mode filters; `PAY-00002` Partially Refunded −₹100.00; `PAY-00001` Refunded −₹500.00.
- Expenses: 1 entry ₹250.00, Utilities, vendor Acceptance Power, Cash, Priya Manager.
- Menu: 5 products; availability toggle works and toast confirms; re-enabled Veg Spring Roll after test.
- Tables: 4 tables in Main Hall; adding T4 via dialog produced toast `Table added`.
- Inventory: 2 ingredients; Paneer 7,908.88 g and Tea Leaves 2,000 g; stock value ₹4,163.55; stock ledger shows opening/sale/refund/purchase movements.
- Customers: Acceptance Customer shows 1 visit, ₹177.00 spend, 7 points before manual adjustment and 17 points after; detail dialog includes visit/invoice history and loyalty transactions; manual adjustment `+10 pts` produced row `Manual adjustment +10 pts`.
- Roles modal: role permissions matrix opened and displayed.

### Waiter / KAROBIX Go
- `/go/login` at 390: Email, Password, Sign in, staff sign in link to KAROBIX Kitchen, demo waiter accounts only while demo mode on, install hint. Demo account buttons are compact. Waiter login as `Waiter One` landed on `/go/tables`.
- Tables: 4 free tables; chip counts 0 free/occupied/bill due/reserved at the time of mobile re-check after invoice was settled; tap free table opens menu.
- Menu: takeaway header or table header; search; category tabs; add button; cart bar with item count and estimate; cart sheet with quantity controls, remove, add note, order note/guests, estimated GST and total, warning that final tax/discounts are calculated at the cashier, and unique-order-ID note.
- Dine-in 390 earlier flow: T1 order with Paneer Tikka ×2, Masala Chai ×2, then added round Veg Fried Rice ×1; ORD-ACC-00001 ₹777.00; `Request bill`; order status page showed KOT progress.
- Takeaway 390 earlier flow: `ORD-ACC-00002` Gulab Jamun ₹94.50; KOT #2; visible in Go orders/history.
- Orders detail: `Add items` button and `Request bill`; statuses; history; profile with permissions list, offline sync card, install card, sign out.
- Offline indicator: simulated `offline` event changed chip to `Offline`, showed full-width warning banner, cart sheet warning, and `Save order for sync`; simulated `online` event restored `Online` and showed reconnect toast. Actual queue save and sync was not tested.

### Cashier / Branch Manager
- Billing counter: open orders and bill requests sections; invoice generation for `ORD-ACC-00001` with customer, table, items and tax; invoice `INV-ACC-00001`; split payment Cash ₹500 + UPI ₹277; paid-in-full state; partial refund ₹100 dialog and error when attempting a further refund on `PAY-00002`; full refund ₹500 dialog worked; credit note and stock/loyalty reversal reflected.
- Payments refund dialog showed refundable amount but server rejected a second refund on a partially refunded payment with `Only successful payments can be refunded (this one is PARTIALLY_REFUNDED)`.

### Inventory Manager
- Restricted navigation: Overview, Menu, Inventory, Suppliers, Reports, Smart Import, Documents, Help (at 1280). Inventory page at 390 shows stock, ledger tabs (Stock, Stock ledger, Transfers, Recipes), Add ingredient, Refresh, Help; no overflow.
- Supplier, purchase order, goods receipt and stock ledger data rendered consistent with register.

### Implementation Specialist
- `/implementation` empty states at 1280 and 390: Active customers 0, Active access 0, Awaiting owner 0, Open requests 0; explanation about access after owner authorisation and visible work session.
- Help Centre guides list and article `Getting started with KAROBIX` content loaded at 1280.

### Platform Administrator
- `/platform`: Platform overview metrics; tenant table with organisation, slug, plan, status, branches, employees, invoices, gross value, created date; Acceptance Kitchen row visible; no restaurant navigation; `/dashboard` redirects to `/platform`.
- At 390 the tenant table is wide but stays in its scroll area; page itself has no horizontal overflow (`cw/sw` 375/375).

## 7. UX states and feedback observed

- **Loading states:** onboarding loading state, tables `Loading tables...`, reports `Building report...`, kitchen empty-state while loading, various page refresh buttons.
- **Empty states:** kitchen no tickets, onboarding tracker no request, implementation workspace zero counters, customers with no results, orders/invoices filters with no rows, cart empty state `Your cart is empty`.
- **Validation:** onboarding branch name required error appeared and stayed visible while name was empty; required fields marked with `*`; menu/expense/table forms show field validation.
- **Success toasts:** `Table added`, `1 row(s) approved.`, CSV downloaded feedback, availability changes, back-online toast, etc.
- **Error feedback:** refund failure shown clearly in UI (the defect is the business rule, not missing error display); login errors for unauthenticated/forbidden routes redirect or show access-denied page.
- **Access feedback:** invitee Waiter after accepting invitation landed on `/dashboard` with `You do not have access to this page`; `Open waiter app` button then worked. This is a UX gap, not an authorization failure.
- **Navigation:** admin layout collapses to a `Menu` header button on narrow screens; Go uses a 5-tab bottom bar; kitchen has header filter scroll; no dead links found in checked pages.
- **Console/network:** expected 401/redirect activity occurred during role checks; no unhandled crash was observed in normal flows. A native confirmation dialog (not a crash) paused automated import approval until accepted.

## 8. Failed, blocked and not-tested items

### Failed
1. **Refund after partial refund:** `Only successful payments can be refunded (this one is PARTIALLY_REFUNDED)` blocks the remaining ₹177.00 refund and full invoice refund after a partial refund. Reproduced in Cashier/Billing browser flow and confirmed in `PAY-00002`.
2. **No invite action in Employees page UI:** employee invitation had to be generated through the app API. Invitation acceptance page itself works.

### Blocked / tool limitations
- Native browser file picker uploads: not available in the browser tool; app API multipart used, then UI/DB/Storage verified.
- Print dialogs and PDF print output: not triggered.
- Real offline network loss: only browser-level `offline`/`online` events simulated; no end-to-end queued-order sync.
- Real phones/tablets/cameras/non-Chromium browsers: not tested.
- Separate live Supabase restore and separate private bucket: blocked, see `KAROBIX_SUPABASE_BACKUP_RESTORE_REPORT.md`.

### Not tested
- Mobile billing editor (payment dialog) at 390; only counter page.
- Owner mobile pages other than Dashboard and Reports; one key mobile screen each for Inventory Manager, Implementation Specialist, Platform Administrator, Branch Manager.
- Reservation creation, attendance, branch CRUD, employee editing/deactivation/reset password, customer creation UI, supplier edits, purchase order cancel/partial receipt, stock transfers UI, loyalty redemption, table QR ordering.
- CSV file open in spreadsheet apps; UI download file not inspected byte-for-byte (API CSV endpoint verified).
- Performance under load, accessibility tree audit, screen-reader testing, colour contrast testing.

## 9. UX issue list and recommendations

| Ref | Severity | Issue | Recommendation |
| --- | --- | --- | --- |
| UX-01 | Critical | Refund state error after partial refund | Fix server state transition and add UI regression test for remaining-balance refund and full refund after partial refund. |
| UX-02 | Medium | Invitee lands on `/dashboard` with access denied | Redirect invite acceptance to role home (`/go/tables` for Waiter, `/kitchen/board` for Kitchen, `/dashboard` for admin roles). |
| UX-03 | Medium | No invite button found on Employees page | Add `Invite` action per employee; keep API path as fallback. |
| UX-04 | Low | Go `Online` chip 62×32 px | Make sync chip at least 44 px high/wide or give it a larger hit area. |
| UX-05 | Low | Go category `All` tab 17×45 px | Use horizontal padding so tab width is at least 44 px. |
| UX-06 | Low | Cart `Add note` link 48×17 px | Increase to 44 px tap height. |
| UX-07 | Low | Kitchen station/status chips 40–41 px high | Increase to 44 px minimum; keep horizontal scroll. |
| UX-08 | Low | Owner Reports presets 26 px high, report items 36 px high at mobile | Increase touch height on mobile while keeping compact desktop density. |
| UX-09 | Low | Kitchen login footer shows `VITE_LEGAL_NAME` developer hint | Hide developer hint outside development; show proper legal/company footer. |
| UX-10 | Info | Native `window.confirm` for import approvals | Works for users; if consistent branded dialogs are wanted, replace with app modal and accessible focus handling. |
| UX-11 | Info | Mobile admin tables are wider than viewport but scroll inside containers | Already contained; verify keyboard/scroll discoverability on real devices. |

## 10. Evidence files

Screenshots and helper artifacts live in Git-ignored `tmp/`, including:
- Mobile Go: `go-login-390.png`, `go-tables-390.png`, `go-menu-390.png`, `go-menu-cart-390.png`, `go-review-390.png`, `go-order-sent-390.png`, `go-order-add-round-390.png`.
- Desktop: `kitchen-board-1280.png`, `cashier-dashboard-1280.png`, `cashier-billing-1280.png`, `invoice-detail-1280.png`, `manager-dashboard-1280.png`, `ocr-review-1280.png`.
- Exported sample CSV check: `tmp/report-sample.csv`.

## 11. UX conclusion

The UI presents real data clearly, gives consistent totals, handles empty/loading/validation states well, and fits small screens without page-level horizontal overflow. Before launch, fix the refund defect, improve the invite path and landing redirect, raise touch targets to 44 px, and remove the developer footer text from the kitchen login. Native upload and real offline-network behaviour still need verification on real devices before a production rollout.

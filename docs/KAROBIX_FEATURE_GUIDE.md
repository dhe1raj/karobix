# KAROBIX Feature Guide

This guide lists every feature of the live KAROBIX app and its real status.
It is written for non-technical readers: owners, managers, partners and buyers.
Nothing here is invented. If a feature is simulated or missing, it is marked.

Live app: **https://karobix.prod.page**
Source code: **https://github.com/dhe1raj/karobix**

## 1. Status labels

| Label | Meaning |
|---|---|
| **WORKING** | Built and usable in the live app. |
| **SANDBOX** | Built as a simulator. No real money moves. For testing and demonstration. |
| **PARTIALLY IMPLEMENTED** | Some parts work. Some parts are missing or database-only. |
| **PLANNED** | Not in this build. Listed on the roadmap. |

## 2. Master feature table

| Module | Purpose | Main user | Business benefit | Status |
|---|---|---|---|---|
| Owner dashboard | Today's sales, payments, floor status, stock alerts, charts, recent activity | Owner, manager | One screen view of the business | WORKING |
| Orders | Dine-in orders by table, takeaway orders, add rounds, request bill | Waiter, cashier | Order accuracy, no lost slips | WORKING |
| Tables and reservations | Areas, tables, table status, reservations | Waiter, manager | Staff see free and busy tables | WORKING |
| Menu management | Categories, kitchen stations, products, price, GST, variants, add-ons, availability, recipe link | Owner, manager | Restaurant controls its own menu | WORKING |
| KAROBIX Go (waiter app) | Order at the table on a phone | Waiter | Faster service, fewer trips | WORKING |
| Offline order queue | Cache tables and menu; queue orders when offline; sync later | Waiter | Short network gaps do not stop orders | WORKING (API tested; physical offline use not verified in a real browser or device) |
| KAROBIX Kitchen (KDS) | Station tickets, status flow, timer, KOT print | Kitchen staff | Clear kitchen work, less noise | WORKING |
| Billing and GST invoice | Bill from order, tax breakup, customer, notes, printable invoice | Cashier | Fast, correct bill with tax | WORKING |
| Discount approval | Cashier requests discount; manager or owner approves | Cashier, manager | Discount control | WORKING |
| Refunds and credit notes | Refund request, approval, partial or full refund, credit note | Cashier, manager | Correct record of money returned | WORKING |
| Invoice cancellation | Cancel with reason; credit note; stock reversal | Manager, owner | Audit trail for cancelled bills | WORKING |
| Counter payments | Record cash, UPI, card or other payment at the counter | Cashier | Payment record tied to the invoice | WORKING |
| Gateway payments (Razorpay, Cashfree, PayU) | Online card and UPI payment | Cashier, owner | Online payment collection | SANDBOX (simulator only; live gateways disabled) |
| Webhook receiver | Secure callback endpoints for future live gateway payments | System | Safe payment confirmation | PLANNED in practice — code exists, only used after a live gateway is enabled |
| Reconciliation and settlements | Provider totals, cash/card/UPI/sandbox totals, settlement records, refunds by mode | Owner, manager | Counter checking and daily close | WORKING |
| Inventory and recipes | Ingredients, recipes, stock deduction on payment, wastage, corrections, transfers, ledger | Inventory manager, owner | Stock control, less wastage | WORKING |
| Suppliers and purchases | Suppliers, purchase orders, goods receipts | Inventory manager | Buying and receiving records | WORKING |
| Customers and loyalty | Customer records, visits, segments, loyalty points ledger | Cashier, owner | Repeat business | WORKING |
| Employees and roles | Staff accounts, roles, permissions, branch scope, password reset | Owner, manager | Right access for each person | WORKING |
| Attendance and shifts | Attendance, shifts, login history | Manager, owner | Staff records | WORKING |
| Expenses | Record daily expense entries | Manager, owner | Cost tracking | WORKING |
| Reports | 14 reports, CSV export, print | Owner, manager | Accountant-ready data | WORKING |
| Analytics | Trends, branch comparison, staff performance, top products | Owner, manager | Better decisions | WORKING |
| Branches and devices | Branches, branch edit, registered devices | Owner | Multi-branch operation | WORKING |
| Activity log | Audit log and business events | Owner | Who did what, when | WORKING |
| Self sign-up and onboarding | New restaurant creates its own workspace in 3 steps | New restaurant | Fast start | WORKING |
| Platform overview | List of organisations and totals | Platform admin | Operator view | WORKING |
| Installable Go PWA | Add KAROBIX Go to the phone home screen | Waiter | App-like use without an app store | WORKING (manifest, service worker and icons are served; install prompt not verified on a real device) |
| Printing | Invoice, credit note, KOT | Cashier, kitchen | Paper copies | PARTIALLY IMPLEMENTED (browser print only; no silent thermal print) |
| Split payments by seat | Share one bill between guests | Cashier | Guest convenience | PARTIALLY IMPLEMENTED (many payments per invoice; no split-by-seat screen) |
| Branch-specific menu prices | Different price per branch | Owner | Local pricing | PARTIALLY IMPLEMENTED (database support only; no screen) |
| Subscription plans | Plan cards in Settings | Owner | Packaging | PARTIALLY IMPLEMENTED (information only; no billing provider) |
| Live gateway checkout | Real online payment collection | Cashier, owner | Online money collection | PLANNED |
| Online ordering (Zomato, Swiggy, own website) | Delivery orders into KAROBIX | Owner | New sales channel | PLANNED |
| WhatsApp and SMS | Guest messages and reminders | Owner | Marketing | PLANNED |
| Accounting export (Tally, Zoho) | Sync to accounting software | Owner | Less manual work | PLANNED |
| AI insights | Advice from business data | Owner | Better decisions | PLANNED |
| Android APK / AAB | Native Android app | Waiter | App store install | PLANNED |
| Browser end-to-end tests | Automated click-through tests | Developer | Faster safe releases | PLANNED |

## 3. Module details

### 3.1 Owner dashboard (`/dashboard`) — WORKING

What you see:

- Page title **Overview**. Subtitle: "All branches · <date> (IST) · figures update from live records".
- Branch selector "All branches" (owner) or own branch (manager and staff).
- Eight cards: Today's gross sales, Net sales, Orders (billed today), Avg order value, Successful payments, Pending payments, Refunds, Expenses.
- "Right now on the floor": Occupied tables, Bill requested, Kitchen tickets active, Stock alerts low.
- Range pills: Today, Last 7 days, Last 14 days, Last 30 days, This month, plus date fields.
- Charts: Hourly sales · today, Payment methods, Daily sales, Best-selling products, Weekly revenue (last 8 weeks), Monthly revenue (last 6 months), Branch comparison.
- Tables: Recent orders, Recent payments/transactions, Sales by waiter.
- Guided demo card "Experience the full workflow in about 4 minutes" with steps 1–5.
- Quick actions: New invoice, Add product, Add employee, View live orders, View inventory, View reports, Kitchen display.

Notes: figures come from live records. The dashboard is not available to waiter, kitchen and inventory roles.

### 3.2 Orders (`/orders`) — WORKING

- Orders come from KAROBIX Go (dine-in or takeaway) or from the counter.
- Order numbers use the branch code: `ORD-HYD-00001`.
- Each order has a status: Open, Bill requested, and billing state after the invoice.
- Waiters can add a round to an open order (needs internet).
- The Orders page lets staff search and open an order; the invoice page holds payment and refund actions.

### 3.3 Tables and reservations (`/tables`) — WORKING

- Summary cards: Free, Occupied, Bill requested, Reserved.
- Tables are grouped by area. Demo areas: Main Hall, Garden (HYD) and Main Hall (SEC).
- Table status colours: Available green, Occupied orange, Bill requested amber, Reserved violet.
- Actions: **Areas**, **Add table**, **New reservation**, **Refresh**.
- "Upcoming reservations" list with an Add button.
- A table becomes free again after the cashier settles the bill.
- Waiters cannot manage tables (no `tables.manage` permission). They see status only.

### 3.4 Menu management (`/menu`) — WORKING

- Buttons: **Categories**, **Kitchen stations**, **Add product**. Search box "Search products…" and category pills.
- Product window fields: Product name, Category, Kitchen station, Selling price (₹), GST rate, Description, toggles Vegetarian and Available to order.
- **Variants / portions**: for example Half ₹220 and Full ₹340.
- **Add-ons / modifiers**: for example Extra Raita ₹40.
- **Available to order** off: the dish is hidden from KAROBIX Go.
- **Recipe** badge: the dish is linked to ingredients, so sales reduce stock.
- Prices are in rupees and exclude tax. GST rate is stored per product. Supported slabs: 5%, 12%, 18%.
- Category and kitchen station windows allow adding new entries.
- Demo content: 5 categories, 20 products, 4 kitchen stations (Main Kitchen, Beverages, Desserts, Bakery).

### 3.5 KAROBIX Go — waiter app (`/go/*`) — WORKING

- Login: `/go/login`, title "Waiter sign in". Link to "Staff sign in" and "KAROBIX Kitchen".
- Tabs: Tables, Menu, Orders, History, Profile.
- Tables screen: counts Free, Occupied, Bill due, Reserved; areas with table tiles; **New takeaway order** button.
- Menu screen: search "Search dishes…", category chips, dish panel with size/variant, add-ons, special instructions, quantity, button "Add to order".
- Cart: guests, order note, line notes, Subtotal, Estimated GST, Estimated total. The note says final tax, service charge and discounts are calculated on the bill at the cashier. Primary button **SEND TO KITCHEN**.
- After sending: success screen "Order sent to kitchen" with **View order status** and **Back to tables**.
- Order detail: items, kitchen tickets, **Add items**, **Request bill**.
- History: finished orders with their invoice.
- Profile: "What you can do" (permissions), Offline sync (Sync now, View queue), **Install KAROBIX Go** ("Install app"), sign out.
- Sync chip and shift chip show sync and attendance state in the header.

### 3.6 Offline mode and PWA — WORKING, with limits

- The Go app is a Progressive Web App (PWA): manifest, service worker and icons are served by the live site.
- The service worker caches the app shell. Tables and menu are stored in the browser database IndexedDB (`onepos-go`).
- An order created without network is stored in a local queue with a client ID. The button changes to **SAVE ORDER FOR SYNC**.
- A banner says "Not yet in the kitchen · N" with a **Sync** button. The app never says the order reached the kitchen until the server accepts it.
- Orders sync by calling `POST /api/orders/sync` when the network returns.
- A payment is never marked paid offline. Adding a round to an existing order needs internet.
- Limit: physical offline behaviour and the install prompt were **not** verified in a real browser or phone in this build. No APK/AAB exists.

### 3.7 KAROBIX Kitchen — KDS (`/kitchen/*`) — WORKING

- Login: `/kitchen/login`, title "Kitchen sign in", with demo kitchen staff buttons.
- Board: status chips All / New / Accepted / Preparing / Ready with counts; station chips All stations, Main Kitchen, Beverages, Desserts, Bakery.
- Ticket card: KOT number, order number, table or Takeaway, station and waiter, elapsed timer (red at 10+ minutes), Round badge, status badge, items with quantity, variant, add-ons and notes.
- Buttons: **Accept ticket**, **Start preparing**, **Mark ready**, **Mark served**. After Served the card shows "Served · waiting for counter".
- **Print KOT** uses the browser print window.
- The board refreshes every 3 seconds.
- Demo content: 4 stations (Main Kitchen, Beverages, Desserts, Bakery).
- Limit: silent thermal printing is not included.

### 3.8 Billing counter (`/billing`) — WORKING

- Cards: Open orders, Bill requests waiting, Today's collection, Needs approval.
- Sections: **Bill requests**, **Open orders**, **Unpaid invoices**, approval list, today's collections.
- "Bill requests" shows orders where the waiter tapped "Request bill" in Go. Button **Generate bill**.
- "Generate bill" window: items table, Subtotal (taxable), Tax, Service charge (if set), Total before discount; Customer (Walk-in or search + **New customer**); Discount (None / Percent % / Flat ₹), value and reason; Bill notes.
- A cashier who cannot approve a discount sees a note that the discount goes to manager approval.
- Info note: the invoice is created as FINALIZED. Stock is deducted from recipes when the first payment is confirmed.
- If the discount needs approval, the invoice is created at full price with a pending request. After approval the total is recalculated.
- Bill number format: `INV-<BRANCHCODE>-00001` (for example `INV-HYD-00001`).

### 3.9 Invoice page (`/invoices/:id`) — WORKING

- Header: "Invoice INV-HYD-00001" with status badge FINALIZED / PAID / PARTIALLY_PAID / CANCELLED. Buttons **Print / Save PDF** and **Cancel invoice**.
- Printable Tax Invoice: business name, address, GSTIN, PAN, branch, Billed to, order details, table, waiter, items table (#, Item, Qty, Rate, Taxable, GST, Amount), totals (Gross value, Discount, Taxable value, GST rate lines, Service charge, Round off, Grand total, Paid, Refunded, Balance due), payments table, credit notes.
- Right side: **Record payment**, **Pending simulated payments**, **Payments on this invoice**, **Paid in full** banner, **Refunds**.
- **Record payment**: Amount (₹), Method (Cash, UPI, Card, Other), link "Use full balance due (₹X)". For non-cash methods choose **Collected at counter** or **Simulated gateway**. Reference/Note field.
- **Cancel invoice**: requires a reason of at least 3 characters and creates a credit note. Stock is reversed.
- **Refund window** ("Request refund"): amount and reason. Cashier sees **Send for approval**. Manager or owner sees **Process refund**.
- More than one payment can be recorded on one invoice (for example part cash, part UPI). This gives simple split payment, but there is no split-by-seat screen.

### 3.10 Payments (`/payments`) — WORKING (counter) and SANDBOX (gateway simulator)

- Tabs: **Payments**, **Refunds & approvals**, **Reconciliation & settlements**.
- Payments tab: cards Successful, Pending, Failed, Transactions. Filters: search, status (SUCCESS, PENDING, FAILED, PARTIALLY_REFUNDED, REFUNDED), method, mode (Counter (recorded), Sandbox (simulated), Live gateway), dates.
- Table columns: Payment, Invoice, Method, Mode, Amount, Refunded, Status, Collected by, Time. Click a row for payment detail: Simulate success/failure for a pending sandbox payment, Request refund, Open invoice.
- Refunds tab: "Pending refund requests" with **Approve & process** / **Reject**, plus the refund list.
- Reconciliation tab: **Run reconciliation**, date range, Provider totals, form **Record a settlement / cash deposit** (Provider: Cash counter, Card/UPI at counter, Sandbox gateway; Settlement reference; Period start and end; Settled amount; Notes), Settlement records table, Refunds by mode.
- Info note on the page states: COUNTER payments are recorded by staff; SANDBOX is a pending test transaction; no card data is stored; no real gateway is connected yet; live webhook endpoints verify signatures.

### 3.11 Integrations (`/integrations`) — SANDBOX only

- The page shows an honest warning: "KAROBIX does not process live payments in this build".
- Cards for Razorpay, Cashfree and PayU with status badges DISABLED / SANDBOX_ONLY / LIVE_AWAITING_CERTIFICATION.
- Fields: mode, enabled, key ID, key secret, webhook secret, webhook URL `/api/webhooks/{gateway}`. Button "Configure <gateway>".
- **Sandbox simulator** card: creates pending simulated payments and completes them with Simulate success or failure.
- **Webhook receiver** card: signature verification and idempotency. Works only for LIVE payments. Sandbox payments are completed only by the simulator.
- Section "Other integrations — Not included in this build": online ordering (Zomato, Swiggy, own website), WhatsApp/SMS, accounting export (Tally, Zoho), AI insights. All PLANNED.
- Section "Working without external services": hosted sign-in, printable invoices/credit notes/KOTs with the browser, CSV export for all 14 reports, installable Go PWA with offline queue.

### 3.12 Inventory (`/inventory`) — WORKING

- Cards: Ingredients, Low stock, Stock value. Low stock alert list. Buttons **Refresh**, **Add ingredient**.
- Tabs: **Stock**, **Stock ledger**, **Transfers**, **Recipes**.
- Stock table: Ingredient, Unit, On hand, Reorder at, Cost/unit, Value, Status (OK / Low stock), **Adjust** button.
- **Adjust stock** window: Movement type (Stock correction, Wastage / spoilage, Opening stock), Quantity, Reason (required), **Save movement**.
- **Add ingredient**: Name, SKU, Unit (g, ml, pcs), Cost per unit, Reorder level, Opening stock.
- Stock ledger filters: Ingredient, Type (Opening, Purchase received, Sale deduction, Sale reversal, Adjustment, Wastage, Transfer out, Transfer in, Refund reversal), From, To, **Apply**. Columns: Time, Ingredient, Type, Change, Balance after, Reason, Branch, By.
- Transfers: From branch, To branch, Ingredient, Quantity, Unit, Reason, **Transfer stock**, and Recent transfers.
- Recipes: each product shows Mapped / No recipe; **Edit recipe** or **View recipe** opens the recipe editor.
- Subtitle: "Stock is deducted when the bill's first payment is confirmed."
- Demo content: 16 ingredients, recipes for 14 products.

### 3.13 Suppliers and purchases (`/suppliers`) — WORKING

- Tabs: Suppliers, Purchase orders, Goods receipts. Buttons **Refresh**, **Add supplier**, **New purchase order**.
- Purchase order flow: create (DRAFT) → mark ORDERED → receive goods. Receiving creates a goods receipt (GRN) and adds stock.
- Demo content: 3 suppliers, `PO-00001` RECEIVED and `PO-00002` ORDERED.

### 3.14 Customers and loyalty (`/customers`) — WORKING

- Cards: Total customers, VIP, Regular, New / inactive. **Add customer**, search, table.
- Customer detail window: invoices, visits, loyalty points, consent.
- Segments: VIP (₹5,000+ spend or VIP tag), Regular (2+ visits), New, Inactive (60+ days).
- Loyalty: enabled in demo, 5 points per ₹100 spent, 1 point = ₹1. Points are added on confirmed payment. Manual add or deduct needs customer manage permission. A points ledger keeps the history.
- Limit: no WhatsApp/SMS marketing messages are sent.

### 3.15 Employees, roles and attendance (`/employees`, `/attendance`) — WORKING

- Employees page: **Roles & permissions** window, **Add employee**, role filter, staff list. Staff codes EMP001–EMP010 in the demo.
- Owner and company admin can assign company-wide roles or move staff between branches. The owner role and platform admin role cannot be assigned to others.
- Password reset signs out the employee's sessions.
- Roles in the demo: Owner, Branch Manager, Cashier, Waiter, Kitchen Staff, Inventory Manager, plus Platform Admin.
- Permission examples:
  - Cashier: billing, counter payments, request discounts and refunds, customers. Cannot cancel invoices, manage tables or use Go.
  - Manager: adds approval rights, employee management, inventory, settings view. Cannot change company-wide settings, branches, integrations or platform.
  - Waiter: Go access, create orders, view tables and menu. No dashboard, no billing.
  - Kitchen: kitchen access, view and update tickets. No billing, no customers, no dashboard.
- Attendance page "Attendance & shifts": cards Active staff, Present, Absent, Half day; tabs Attendance, Shifts, Login history. Mark present/half day/absent, assign a shift.
- Demo content: attendance and shifts for the last 5 days.

### 3.16 Expenses (`/expenses`) — WORKING

- **Add expense** with category, description, vendor, amount, date, notes. Edit and delete exist. Summary cards show totals.
- Expenses appear in dashboard cards, Analytics and the Expense Report.

### 3.17 Analytics (`/analytics`) — WORKING

- Range pills: Last 7 days, Last 30 days, Last 90 days, This month, plus custom dates.
- Cards: Net sales in range, Billed invoices (AOV), Discounts given (Refunds), Expenses (Best day).
- Charts: Daily sales, Payment mix, Weekly revenue, Monthly revenue, Top products by revenue.
- Tables: Branch comparison (Branch, Invoices, Gross, Discounts, Refunds, Expenses, Net sales, AOV) and Employee performance (sales by waiter).
- Demo data has 14 days of history for both branches.

### 3.18 Reports (`/reports`) — WORKING

14 reports, each with date and branch filters, **Print** and **Export CSV**:

1. Daily Sales Report (`daily-sales`)
2. Weekly Sales (`weekly-sales`)
3. Monthly Sales (`monthly-sales`)
4. Product Sales Report (`product-sales`)
5. Category Sales (`category-sales`)
6. Tax Report (`tax`)
7. Payment Breakdown Report (`payment-breakdown`)
8. Refund Report (`refunds`)
9. Discount Report (`discounts`)
10. Employee Performance Report (`employee-performance`)
11. Inventory Report (`inventory`)
12. Stock Movement Report (`stock-movements`)
13. Branch Report (`branch-report`)
14. Expense Report (`expense-report`)

### 3.19 Branches and devices (`/branches`) — WORKING

- Branch cards with Edit and Select. **Add branch**.
- **Registered devices** section: device name, Type (Billing counter POS, Kitchen display, Waiter phone, Tablet), optional code, **Register device**.
- Demo devices: POS-1, KDS-1, GO-1 (HYD), POS-2 (SEC).
- Limit: devices are a register. Each browser is not locked to one device.

### 3.20 Settings (`/settings`) — WORKING (plans and demo reset have limits)

- Tabs: **Business profile**, **Billing & tax**, **Loyalty**, **Plan**, **Account**, **Demo data** (demo mode only).
- Business profile: name, address, contact, GSTIN and related fields, **Save business profile**.
- Billing & tax: invoice prefix, service charge set-up, "Menu prices include tax" toggle, accepted payment methods, **Save billing preferences**, **Tax components** with **Add tax rate**.
- Loyalty: enable/disable and save.
- Plan: current plan card and plan cards. Information only. Upgrades and payments are not processed because no billing provider is connected.
- Account: account info and **Change password**.
- Demo data: warning text, **Reset demo data** button, confirm **Reset everything**. This deletes **every** organisation, user, order, invoice and payment in the database and loads the demo data again. Only owner or admin can do it. It signs you out. **Never use it on real restaurant data.**
- Only owners and company administrators can change settings. Managers can view them.

### 3.21 Activity log (`/audit`) — WORKING

- Tabs: **Audit log** and **Business events**, with filters.
- The audit log is append-only: entries are added, not edited.

### 3.22 Platform overview (`/platform`) — WORKING

- For the platform admin only. Title "Platform overview".
- Cards: Organisations, Branches, Invoices, Gross invoice value. Tenants table.
- The platform admin has no restaurant operational pages (no dashboard, no billing). Other roles get a 403 error if they open platform endpoints.

### 3.23 Sign-up and onboarding (`/register`, `/onboarding`) — WORKING

- Register page: "Create your KAROBIX account" with Your full name, Work email, Phone (optional), Password (8+ characters with a letter and a number), Confirm password, **Create account**.
- Onboarding in 3 steps:
  1. Business profile — restaurant name, legal name, category, GSTIN, phone, email.
  2. Location & tax — street, city, state, PIN, default GST rate (0/5/12/18), service charge toggle, loyalty toggle.
  3. First branch — branch name, code, city, invoice prefix, opening and closing time.
- **Create workspace** creates the business with default kitchen stations (Main Kitchen, Beverages, Desserts, Bakery), a main area and a billing counter.
- A new workspace starts empty: no demo menu or orders. The new owner adds the menu and staff.

### 3.24 Security and access — WORKING

- Email and password sign-in. Passwords are stored as Argon2id hashes.
- Session cookie `onepos_session`: HttpOnly, SameSite=Lax, Secure in production, 7-day expiry. Session tokens are stored hashed.
- Cross-site request check: a login or write request from a foreign origin is rejected (403).
- Login is rate-limited.
- Security headers are set on responses.
- Every API call checks sign-in (401 "Please sign in"), permission (403 "You do not have permission to do this"), branch scope and organisation (404 for another organisation's data).
- Not yet included: a Content Security Policy (CSP) header. Two-factor sign-in is not included.

## 4. What is NOT in this build

Keep these points ready for questions. Do not promise them as present features.

| Item | Status | Simple words |
|---|---|---|
| Live online payment collection | PLANNED | No real card, UPI or netbanking money is collected. Gateways are disabled; sandbox simulates results. |
| Online ordering connectors (Zomato, Swiggy, own website) | PLANNED | Delivery orders must be entered by staff. |
| WhatsApp / SMS messages | PLANNED | No guest messages are sent. |
| Accounting software sync (Tally, Zoho) | PLANNED | Use the CSV exports today. |
| AI insights | PLANNED | Analytics shows charts and tables, not written advice. |
| Native Android app (APK/AAB) | PLANNED | KAROBIX Go is a web app that can be installed from the browser. |
| Silent thermal printing | PLANNED | Use the browser print window. A local print agent is needed for silent printing. |
| Real-time push (WebSockets) | Not included | Screens poll: Go every ~10 seconds, Kitchen board every 3 seconds. |
| Split bill by seat | PARTIALLY IMPLEMENTED | Many payments can be recorded on one invoice. There is no seat picker. |
| Branch-specific menu prices | PARTIALLY IMPLEMENTED | Database support only. No screen. |
| Subscription billing | PARTIALLY IMPLEMENTED | Plan cards are shown for information. No payment or upgrade is processed. |
| Automated browser tests | PLANNED | Server API tests exist. Browser click tests are not automated. |
| Free host guarantees | Host limit | The free host can sleep after idle time. The kept data folder is not backed up on the free plan. |

## 5. Recommended next improvements

In order of business value:

1. **Backups and restore** — a scheduled copy of the database file with a simple download. The free host keeps `/data` but does not back it up.
2. **Live payment gateway** — enable one gateway (for example Razorpay) with real credentials, certification and webhook testing.
3. **Silent printing agent** — a small local helper for thermal printers at the counter and kitchen.
4. **Split bill by seat or item** — a cashier screen to split an invoice into parts.
5. **Branch-specific prices and taxes** — a screen for the existing database support.
6. **WhatsApp/SMS receipts and offers** — send the bill and loyalty updates.
7. **Online ordering connectors** — start with the restaurant's own website or a delivery partner.
8. **Accounting export** — Tally or Zoho format on top of the CSV files.
9. **Automated browser tests and CSP header** — stronger release safety and security.
10. **Android wrapper** — a Play Store app around the existing Go PWA, if waiters need it.

---

## Related guides (upgrade)

- [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md) — full user manual including Smart Import, Document Centre, white-glove onboarding and Help Centre
- [KAROBIX_OCR_GUIDE.md](KAROBIX_OCR_GUIDE.md) — Smart Import Centre and OCR
- [KAROBIX_ONBOARDING_PLAYBOOK.md](KAROBIX_ONBOARDING_PLAYBOOK.md) — white-glove onboarding and launch checklist
- [KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md](KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md) — implementation specialist role and access rules
- [KAROBIX_DOCUMENT_SECURITY.md](KAROBIX_DOCUMENT_SECURITY.md) — document storage, retention and audit

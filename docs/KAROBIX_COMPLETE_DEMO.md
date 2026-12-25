# KAROBIX Complete Demo (15-Minute Script + Walkthrough)

One file for the whole demonstration: pre-checks, accounts, the full 15-minute spoken script, the click-by-click walkthrough, quick answers and close.
All screens and features exist in the live app at **https://karobix.prod.page**.
For deeper detail, see the companion documents linked at the end.

---

## 0. Demo at a glance

| Item | Detail |
|---|---|
| Live address | `https://karobix.prod.page` |
| Source code | `https://github.com/dhe1raj/karobix` |
| Demo password (all accounts) | `Demo@1234` (public demo only) |
| Demo business | Demo Restaurant — HYD (Hyderabad Main Branch) + SEC (Secunderabad Branch) |
| Demo data | 15 HYD tables (T01–T15), 5 SEC tables (S01–S05), 20 products, 5 categories, 4 kitchen stations, 16 ingredients, 14 recipes, 6 seeded customers, 14 days of history |
| Windows needed | 1 normal browser + 1 private/incognito browser (for waiter and kitchen) |
| Free host note | Sleeps after about 30 minutes idle. Open the site 5 minutes before the demo. |

### Accounts used in the script

| Step | Role | Email | Login page |
|---|---|---|---|
| 1, 12 | Owner (Rajesh Sharma) | `owner@demo.onepos.app` | `/login` |
| 5 | Waiter 1 (Arjun Kumar) | `waiter1@demo.onepos.app` | `/go/login` |
| 6 | Kitchen 1 (Chef Suresh) | `kitchen1@demo.onepos.app` | `/kitchen/login` |
| 7, 8 | Cashier (Kavya Nair) | `cashier@demo.onepos.app` | `/login` |
| 7 optional | Manager (Priya Reddy) | `manager@demo.onepos.app` | `/login` |
| 9 | Inventory Manager (Ramesh Iyer) or Owner | `inventory@demo.onepos.app` | `/login` |

Other accounts: `waiter2–4@demo.onepos.app`, `kitchen2@demo.onepos.app`, and the separate `platform@demo.onepos.app` (opens `/platform` only).
The login page has demo buttons for most accounts.

### Before you start (2 minutes)

- [ ] Open `https://karobix.prod.page` in the first window and confirm the login page loads.
- [ ] Open a private window for `/go/login` and `/kitchen/login` (you can use two private windows, or sign out between waiter and kitchen).
- [ ] Open **Tables** as owner and note one **Free** table in Hyderabad: `T____` (for example T02).
- [ ] Keep [KAROBIX_DEMO_CHECKLIST.md](KAROBIX_DEMO_CHECKLIST.md) open.
- [ ] Do not press **Reset demo data**. The demo is shared.

---

## 1. The full 15-minute spoken script (with stage cues)

Text in square brackets is a stage action, not spoken. Spoken lines are in quotes.

### [0:00] Opening (30 seconds)

> "Thank you for your time. KAROBIX is a restaurant point-of-sale and kitchen system that runs in a web browser.
>
> Tonight I will be four people in one restaurant: the owner, a waiter, a chef and a cashier. You will see one order go from the table to the kitchen to the bill to the owner's dashboard — and stock goes down by itself.
>
> This is the live app, not a slide. It has sample data for a two-branch restaurant."

### [0:30] Step 1 — Owner sign-in

[Type `owner@demo.onepos.app` and `Demo@1234` in the first window, click **Sign in**.]

> "One sign-in gives Rajesh, the owner, all branches. Look at the sidebar: Operations, Finance, Supply chain, People, Insights, Workspace. Each staff role will see only a part of this menu. The server checks the role on every request."

### [1:00] Step 2 — Owner dashboard

[You are on **Overview**. Click **Refresh**.]

> "This is the owner's morning and evening in one screen. Today's gross sales, net sales, orders, average bill, successful payments, pending payments, refunds and expenses.
>
> 'Right now on the floor' is live: occupied tables, tables waiting for the bill, active kitchen tickets and low stock alerts.
>
> Below you have hourly sales, payment methods and best-selling dishes. Under that, recent orders, recent payments and sales by waiter. The owner can switch All branches or one branch."

### [1:30] Step 3 — Menu

[Sidebar → **Operations → Menu**. Click **Add product**; show fields briefly; press **Cancel**.]

> "The menu belongs to the restaurant. For each dish: price, GST rate, the kitchen station that makes it, a photo-free card, size variants — Half and Full — and add-ons such as Extra Raita.
>
> The dish can be switched off in one click when it is sold out. The 'Recipe' badge means selling this dish will reduce stock."

### [2:15] Step 4 — Tables

[Sidebar → **Operations → Tables**. Point at colours and the table you will use.]

> "Here are the tables of the Hyderabad branch: Main Hall T01 to T10 and Garden T11 to T15. Green is free, orange is occupied, amber means the bill is requested, violet is reserved.
>
> I will use table ___ which is free now. The waiter sees the same floor on his phone."

### [2:45] Step 5 — Waiter takes the order (KAROBIX Go)

[In the private window: `/go/login` → **Arjun Kumar Use** or type `waiter1@demo.onepos.app` / `Demo@1234`. Tap the free table. Add dishes as below.]

> "This is KAROBIX Go, the waiter's app. Arjun sees the tables on his phone. He taps table ___.
>
> He picks Chicken Biryani, chooses Full, adds Extra Raita, and types a special instruction: 'Less spicy'.
>
> Next, Butter Naan — that goes to the Bakery station — quantity two. And Masala Chai — that goes to Beverages — quantity two.
>
> In the cart he enters two guests. This subtotal and GST are only an estimate; the real bill is calculated at the cashier. He taps SEND TO KITCHEN."

[Tap **SEND TO KITCHEN** → success screen "Order sent to kitchen".]

> "Done. The table turns occupied. If the phone loses the network, the button changes to 'Save order for sync' and the order waits in a queue that says 'Not yet in the kitchen'. It never pretends the kitchen has it."

### [4:00] Step 6 — Kitchen moves the tickets

[Private window: `/kitchen/login` → **Chef Suresh Use**. Keep **All stations** for a moment.]

> "This is KAROBIX Kitchen. The board refreshed itself. Notice: one order made three tickets — one for the Main Kitchen, one for Bakery, one for Beverages. Each station sees only its own work."

[Filter **Main Kitchen**; click **Accept ticket**, **Start preparing**, **Mark ready**. Switch to **All stations**; do the same for Bakery and Beverages ticks.]

> "The chef accepts the ticket, starts preparing, and marks it ready. There is a timer; after ten minutes it turns red. There is a Round badge for extra items added later. The print icon prints the KOT through the browser.
>
> While the chef works, the waiter can see the ticket status on his phone."

### [5:00] Step 7 — The bill

[In the waiter window: open the order → tap **Request bill**. In the first window: sign out owner, sign in as `cashier@demo.onepos.app` / `Demo@1234`, open **Operations → Billing** (or `/billing`). Click **Refresh**.]

> "The waiter taps 'Request bill'. On the cashier's screen, the table appears under 'Bill requests'.
>
> Kavya clicks 'Generate bill'. Here are the items, the taxable subtotal and the tax. She links a customer — Ananya Rao — so the guest earns loyalty points. She keeps the discount as None for now and clicks 'Generate invoice'."

[Click **Generate invoice**. The invoice page opens.]

> "This is the tax invoice: business name, GSTIN, branch, table, waiter, items, GST rate lines, grand total. The number uses the branch code — INV-HYD-000xx. The invoice is FINALIZED. Stock is not reduced yet."

### [6:00] Discount control (optional, 45 seconds)

> "If the cashier wants to give ten percent off, she can only request it. She types a reason, and the invoice stays at full price until a manager approves."

[If showing: mention that the cashier enters 10% with reason, then sign in as `manager@demo.onepos.app`, open Billing → **Needs approval** → **Approve**. Return to the invoice to show the lower total.]

> "That is the control: the person who takes the money is not the person who approves the discount."

### [6:45] Step 8 — Payment

[On the invoice page, right side **Record payment**. Click **Use full balance due (₹X)**. Method **Cash**. Click **Record payment**.]

> "She records the payment. Cash. Use full balance due. Record payment.
>
> The invoice is PAID. The stock for the biryani recipe is now reduced — because the first payment was confirmed. If a customer is linked, loyalty points are added. This is a counter record: KAROBIX is not moving money, it is recording money the staff received."

### [7:45] Sandbox payment and refunds (optional, about 2 minutes)

[Open another unpaid invoice from Billing → **Unpaid invoices** → **Collect payment**. In **Record payment**, pick **UPI** → **Simulated gateway** → **Start sandbox payment**. Under **Pending simulated payments**, click **Simulate success**. Then open **Finance → Payments** (`/payments`).]

> "For online payments, this build has a sandbox simulator. I choose UPI, 'Simulated gateway'. It says clearly: 'Creates a PENDING sandbox payment. No real money moves.' Start sandbox payment. Then 'Simulate success' or 'Simulate failure'.
>
> On the Payments page: mode Counter or Sandbox, status, refunded amount, who collected it, and time. In the Reconciliation tab, the owner or manager can compare provider totals and record a settlement.
>
> A refund works the same way as a discount: the cashier requests it, a manager approves it. It creates a credit note and reverses stock. Live gateways — Razorpay, Cashfree, PayU — are listed but disabled in this build. That is the honest position."

### [9:00] Step 9 — Inventory

[Sign in as owner or `inventory@demo.onepos.app`. Sidebar → **Supply chain → Inventory**. Show **Stock**, click **Adjust** on an ingredient, pick **Wastage / spoilage**, quantity, reason, **Save movement**. Open **Stock ledger**. Then open **Recipes**.]

> "This is stock. Ingredients with on-hand quantity, reorder level, cost and status. Low stock items are flagged at the top.
>
> If a cook drops a packet, we adjust with a movement type like 'Wastage' and a reason. Every change lands in the Stock ledger with the staff name and time.
>
> In Recipes, each dish is linked to ingredients. That is why the payment a moment ago reduced stock. Dishes with no recipe do not move stock. And in Transfers, the owner can move stock from one branch to another."

### [10:15] Step 10 — Customers and staff

[Open **People → Customers** (`/customers`); open the customer linked to the bill. Then **People → Employees** (`/employees`) → **Roles & permissions**.]

> "Customers have visits, spending, segments — VIP, Regular, New, Inactive — and loyalty points with a ledger. The demo rule is five points per hundred rupees.
>
> In Employees we see roles. A cashier cannot cancel invoices or approve discounts. A kitchen user cannot open billing. A waiter cannot see the dashboard. The server returns 'You do not have permission' if anyone tries."

[Optional: **People → Attendance** to show attendance, shifts and login history.]

> "Attendance, shifts and login history are here too."

### [11:30] Step 11 — Reports and analytics

[Open **Insights → Reports** (`/reports`). Pick **Daily Sales Report** → **Export CSV**. Pick **Tax Report** → **Print**, then cancel the print window. Open **Insights → Analytics** (`/analytics`), click **Last 30 days**.]

> "Fourteen reports — daily, weekly, monthly sales, product, category, tax, payment breakdown, refunds, discounts, staff performance, inventory, stock movement, branch and expenses. Each one exports CSV for the accountant and prints.
>
> Analytics shows the last 30 days: daily sales, payment mix, top products, branch comparison between Hyderabad and Secunderabad, and sales by waiter."

### [13:00] Step 12 — Back to the owner dashboard

[Sign out, sign in as owner, open **Overview**, click **Refresh**. Point at Recent orders and Recent payments. Optional: **Insights → Activity log** (`/audit`).]

> "Back to the owner. Refresh. The order and payment from this demo are in Recent orders and Recent payments, and today's numbers include them.
>
> Every action is also in the Activity log: who did what and when."

### [14:00] Self sign-up and branches (talk track while showing `/branches`)

> "A new restaurant can sign up on the site and create its workspace in three steps: business profile, location and tax, first branch. KAROBIX sets up the kitchen stations, a main area and a billing counter. Each branch has its own tables, devices, staff and invoice series like INV-HYD and INV-SEC."

### [14:30] Close

> "So: the waiter orders at the table, the kitchen gets the right tickets, the cashier makes a correct GST bill and records payment, stock updates from recipes, and the owner sees all of it — with approval control on discounts and refunds.
>
> To be clear about limits: online payments are a simulator today, not real money. Delivery apps, WhatsApp and accounting sync are planned. Printing uses the browser. Offline waiter orders queue on the phone, but test that on your own device before depending on it.
>
> You can try every role at this address. I will send the link and the demo accounts. Can we book a call to load your real menu at one branch and try a one-week pilot?"

---

## 2. Quick timing sheet

| Time | Step | Key click |
|---|---|---|
| 0:00 | Opening | — |
| 0:30 | 1 Owner login | `/login` → Sign in |
| 1:00 | 2 Dashboard | Refresh, point at cards |
| 1:30 | 3 Menu | Add product (show, cancel) |
| 2:15 | 4 Tables | Note free table |
| 2:45 | 5 Waiter order | Go → table → Biryani + Raita + "Less spicy", Naan x2, Chai x2 → SEND TO KITCHEN |
| 4:00 | 6 Kitchen | Accept → Start preparing → Mark ready (3 stations) |
| 5:00 | 7 Bill | Request bill → Billing → Generate bill → customer → Generate invoice |
| 6:00 | Optional discount | Cashier requests, manager approves |
| 6:45 | 8 Payment | Use full balance due → Cash → Record payment |
| 7:45 | Optional sandbox + refunds | Simulated gateway → Simulate success; Payments tabs |
| 9:00 | 9 Inventory | Adjust (Wastage) → Stock ledger → Recipes |
| 10:15 | 10 Customers, Employees | Customer detail; Roles & permissions |
| 11:30 | 11 Reports, Analytics | Export CSV; Print; Last 30 days |
| 13:00 | 12 Dashboard | Refresh, Activity log |
| 14:30 | Close | Limits + next step |

---

## 3. Click-by-click walkthrough (detail behind the script)

### Step 1 — Owner login

- Go to `https://karobix.prod.page/login`.
- Type Work email `owner@demo.onepos.app`, Password `Demo@1234`. Click **Sign in**. (Or click **Rajesh · Owner**.)
- Result: `/dashboard`, title **Overview**, branch selector **All branches**, full sidebar.
- Why: one login, role-based screens, all branches for the owner.

### Step 2 — Owner dashboard

- On `/dashboard`, click **Refresh**.
- See 8 cards: Today's gross sales, Net sales, Orders, Avg order value, Successful payments, Pending payments, Refunds, Expenses.
- See **Right now on the floor**: Occupied tables, Bill requested, Kitchen tickets active, Stock alerts low.
- See charts: Hourly sales · today, Payment methods, Daily sales, Best-selling products, Weekly revenue, Monthly revenue, Branch comparison.
- See tables: Recent orders, Recent payments/transactions, Sales by waiter.
- Use range pills Today / Last 7 days / Last 14 days / Last 30 days / This month for history ranges.
- Why: live business view without waiting for a manual report.

### Step 3 — Menu

- **Operations → Menu** (`/menu`).
- Buttons: **Categories**, **Kitchen stations**, **Add product**. Search "Search products…", category pills.
- Product window fields: Product name, Category, Kitchen station, Selling price (₹), GST rate, Description, toggles Vegetarian and Available to order, **Variants / portions** (Add variant: name + price), **Add-ons / modifiers** (Add add-on: group, name, price), **Delete**.
- Product card badges: **Recipe** / **No recipe**; **Available** toggle.
- Example product: Chicken Biryani — Half ₹220, Full ₹340; Extra Raita ₹40, Extra Gravy ₹40.
- Why: menu and pricing control without a developer; sold-out dishes hidden from Go in one click.

### Step 4 — Tables

- **Operations → Tables** (`/tables`).
- Cards: Free, Occupied, Bill requested, Reserved. Buttons: **Refresh**, **New reservation**, **Areas**, **Add table**.
- Areas: Main Hall (T01–T10), Garden (T11–T15). Also **Upcoming reservations**.
- Why: floor visibility for waiter, cashier and manager.

### Step 5 — KAROBIX Go order

- In a private window, open `/go/login` ("Waiter sign in"). Use `waiter1@demo.onepos.app` / `Demo@1234` or **Arjun Kumar Use**.
- `/go/tables`: counts Free / Occupied / Bill due / Reserved. Button **New takeaway order**. Areas with table tiles.
- Tap a free table (e.g. **T02**).
- `/go/menu` for the table: search "Search dishes…", category chips. Tap a dish.
- Dish panel: **Choose size / variant**, **Add-ons & extras**, **Special instructions** (e.g. "Less spicy"), Quantity, **Add to order · ₹X**.
- Add: Chicken Biryani (Full ₹340) + Extra Raita; Butter Naan x2; Masala Chai x2.
- Open cart: title **Table T02**; fields **Guests**, **Order note**; line **Add note**, +/−, remove; Subtotal, Estimated GST, Estimated total (estimate note shown); button **SEND TO KITCHEN**.
- Result: "Order sent to kitchen", buttons **View order status**, **Back to tables**. Table tile becomes Occupied. Order number `ORD-HYD-000xx`.
- Offline path: button becomes **SAVE ORDER FOR SYNC**; banner "Not yet in the kitchen · N" with **Sync**; order is not shown as sent until the server accepts it.
- Why: accurate order at the table, routed to the right stations.

### Step 6 — KAROBIX Kitchen

- Private window `/kitchen/login` → `kitchen1@demo.onepos.app` / `Demo@1234` or **Chef Suresh Use**.
- `/kitchen/board`: clock, **Refresh**, status chips All / New / Accepted / Preparing / Ready with counts; station chips **All stations**, Main Kitchen, Beverages, Desserts, Bakery.
- New order appears within about 3 seconds as separate tickets: Main Kitchen (Biryani), Bakery (Naan), Beverages (Chai).
- Ticket card: `KOT #… · ORD-HYD-…`, "Table T02", station, waiter, timer (red at 10+ min), Round badge, status badge, items with variant/add-ons/notes.
- Buttons: **Accept ticket** → **Start preparing** → **Mark ready** → **Mark served**. Print icon **Print KOT** (browser print).
- Why: each station gets its own work; waiter and cashier see status; slow tickets stand out.

### Step 7 — Billing

- In the waiter window: open order → **Request bill** (inside `/go/orders`). Button becomes **Bill requested**.
- In the first window: sign out the owner, sign in as cashier (`cashier@demo.onepos.app` / `Demo@1234`), open **Operations → Billing** or `/billing`.
- Cards: Open orders, Bill requests waiting, Today's collection, Needs approval.
- Click **Refresh**. The table is under **Bill requests**. Click **Generate bill**.
- Modal "Generate bill · ORD-HYD-…": items table; Subtotal (taxable), Tax, (Service charge if set), Total (before discount).
- **Customer**: Walk-in customer, or search and pick (e.g. Ananya Rao), or **+ New customer** (name, phone).
- **Discount**: None / Percent % / Flat ₹ + value + Reason. Cashier sees note: goes to manager approval.
- **Bill notes**; info: invoice is FINALIZED; stock is deducted when the first payment is confirmed.
- Click **Generate invoice**.
- Result: invoice page, header **Invoice INV-HYD-000xx**, status FINALIZED.
- Why: fast GST bill; discount control; customer link for loyalty.

### Step 8 — Invoice and payment

- Invoice page left: printable Tax Invoice (business details, GSTIN, PAN, branch, Billed to, table, waiter, items, GST rate lines, Round off, Grand total, Paid, Refunded, Balance due, payments, credit notes). Buttons **Print / Save PDF**, **Cancel invoice**.
- Right: **Record payment** card (Balance due), **Pending simulated payments**, **Payments on this invoice**, **Paid in full**, **Refunds**.
- Counter payment: click **Use full balance due (₹X)** (or type amount) → Method **Cash** (or UPI/Card/Other with **Collected at counter** + Reference) → **Record payment**.
- Result: payment SUCCESS, mode COUNTER; invoice PAID; **Paid in full** banner; stock deducted on first confirmed payment; loyalty points added.
- Sandbox payment (test only): Method UPI/Card → **Simulated gateway** → **Start sandbox payment** → PENDING → **Simulate success** / **Simulate failure**.
- Refund: on a payment row click **Refund** → amount + reason → **Send for approval** (cashier) or **Process refund** (manager/owner). Manager approves in **Payments → Refunds & approvals** → **Approve & process**. Credit note created; stock reversed in part.
- Cancel invoice (manager/owner): **Cancel invoice** → reason (at least 3 characters) → confirm. Credit note created; stock reversed.
- Why: correct money records, stock and loyalty updated together.

### Step 9 — Inventory

- Sign in as owner or `inventory@demo.onepos.app`. **Supply chain → Inventory** (`/inventory`).
- Cards: Ingredients, Low stock, Stock value. Tabs: **Stock**, **Stock ledger**, **Transfers**, **Recipes**.
- **Stock** → **Adjust** on an ingredient: Movement type (**Stock correction**, **Wastage / spoilage**, **Opening stock**), Quantity, Reason (required) → **Save movement**.
- **Stock ledger**: filters Ingredient / Type / From / To → **Apply**; row shows Time, Ingredient, Type, Change, Balance after, Reason, Branch, By.
- **Recipes**: Mapped / No recipe; **Edit recipe** / **View recipe**.
- **Transfers**: From branch, To branch, Ingredient, Quantity, Unit, Reason → **Transfer stock**.
- Related: **Supply chain → Suppliers** (`/suppliers`): Suppliers, Purchase orders (`PO-00001` RECEIVED, `PO-00002` ORDERED), Goods receipts.
- Why: stock use and wastage are tracked with reasons; less night counting.

### Step 10 — Customers and employees

- **People → Customers** (`/customers`): cards Total customers, VIP, Regular, New / inactive; **Add customer**; search; row click opens detail (invoices, visits, loyalty, consent).
- **People → Employees** (`/employees`): **Roles & permissions**, **Add employee**, role filter; reset password signs out the employee's sessions.
- **People → Attendance** (`/attendance`): cards Active staff, Present, Absent, Half day; tabs Attendance, Shifts, Login history.
- Why: regular guests are known and rewarded; each role has the right access.

### Step 11 — Reports and analytics

- **Insights → Reports** (`/reports`): 14 reports — Daily Sales, Weekly Sales, Monthly Sales, Product Sales, Category Sales, Tax, Payment Breakdown, Refunds, Discounts, Employee Performance, Inventory, Stock Movements, Branch, Expense. Buttons **Print**, **Export CSV**; date and branch filters.
- **Insights → Analytics** (`/analytics`): Last 7 / 30 / 90 days, This month, custom; cards Net sales, Billed invoices (AOV), Discounts given (Refunds), Expenses (Best day); charts Daily sales, Payment mix, Weekly revenue, Monthly revenue, Top products by revenue; tables Branch comparison and Employee performance.
- Why: owner and accountant get numbers without manual spreadsheets.

### Step 12 — Dashboard and close

- Sign out, sign in as owner. **Overview** → **Refresh**.
- Point at Recent orders (new `ORD-HYD-…`), Recent payments (new payment), today's cards.
- Optional **Insights → Activity log** (`/audit`): tabs Audit log, Business events.
- Close with limits and next step.

---

## 4. Quick answers during the demo

| If the guest asks | Say |
|---|---|
| "Is this real money?" | "No. Counter payments are records of money staff received. The gateway is a simulator in this build." |
| "Can I pay by UPI online here?" | "Not live. There is a sandbox simulator. Live Razorpay/Cashfree/PayU needs setup and certification." |
| "Why three tickets?" | "Each dish is linked to a kitchen station. Each station gets only its items." |
| "What if the waiter's phone loses network?" | "The order waits in the phone queue and syncs later. The app shows 'Not yet in the kitchen' until it is accepted." |
| "Who can give discounts?" | "Cashier requests, manager or owner approves." |
| "Can I print on my thermal printer?" | "Through the browser print window now. Silent printing needs a print agent, which is planned." |
| "Is my data backed up?" | "Not automatically on the free host. A paid host with backups is needed for real use." |
| "Can I use it for two outlets?" | "Yes. Branches have separate tables, staff, devices, stock and invoice series; the owner sees all." |
| "Can I order from Swiggy/Zomato into it?" | "Not yet. That is planned." |

---

## 5. If something fails

| Problem | Fix |
|---|---|
| First page load is slow | Free host waking up. Wait 10–20 s, refresh. |
| Demo login fails | Use the demo buttons on `/login`, `/go/login`, `/kitchen/login`. Password is `Demo@1234`. |
| No ticket on kitchen board | Confirm the Go success screen. Click **Refresh**. Set station chips to **All stations**. |
| Order not in **Bill requests** | Look under **Open orders**, or tap **Request bill** again. |
| Payment button shows "Start sandbox payment" | UPI/Card with Simulated gateway is chosen. Pick Cash or "Collected at counter". |
| Table not free | Pick another free table from the Tables page. |
| Print/CSV blocked | Allow pop-ups/downloads for the site in the browser. |
| Logged out in the other window | Use a private/incognito window for the second role. |

---

## 6. Close and follow-up

1. Give the link `https://karobix.prod.page` and the demo account table.
2. Tell them: "Do not use the demo password in your real restaurant."
3. Propose one next step: load their menu at one branch and run a one-week pilot, or a technical call.
4. Note the features they asked for that are not built today; reply honestly and point to the roadmap.

---

## 7. Companion documents

- [KAROBIX_DEMO_GUIDE.md](KAROBIX_DEMO_GUIDE.md) — same demo with full diagrams, app descriptions, four account roles and the 2-minute / 5-minute / 15-minute scripts
- [KAROBIX_DEMO_CHECKLIST.md](KAROBIX_DEMO_CHECKLIST.md) — printable checklist
- [KAROBIX_FEATURE_GUIDE.md](KAROBIX_FEATURE_GUIDE.md) — every feature with WORKING / SANDBOX / PARTIALLY IMPLEMENTED / PLANNED
- [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md) — task steps by role
- [KAROBIX_ARCHITECTURE.md](KAROBIX_ARCHITECTURE.md) — how it is built, with diagrams
- [KAROBIX_BUSINESS_PRESENTATION.md](KAROBIX_BUSINESS_PRESENTATION.md) — pitch and outline for owners, partners, investors, resellers
- [KAROBIX_FAQ.md](KAROBIX_FAQ.md) — common questions answered

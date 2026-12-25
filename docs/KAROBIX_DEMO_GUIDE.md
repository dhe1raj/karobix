# KAROBIX Demo Guide

This guide shows how to demonstrate KAROBIX in person or online.
The guide is based on the live demo app at **https://karobix.prod.page**.
Every step below uses features that are in the live app today.
The guide does not describe features that are not built.

Related documents:

- [KAROBIX_COMPLETE_DEMO.md](KAROBIX_COMPLETE_DEMO.md) — full 15-minute script and walkthrough in one file
- [KAROBIX_DEMO_CHECKLIST.md](KAROBIX_DEMO_CHECKLIST.md) — printable checklist for the presenter
- [KAROBIX_FEATURE_GUIDE.md](KAROBIX_FEATURE_GUIDE.md) — each feature with its real status
- [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md) — task steps for each staff role
- [KAROBIX_ARCHITECTURE.md](KAROBIX_ARCHITECTURE.md) — how the system is built, in simple words
- [KAROBIX_BUSINESS_PRESENTATION.md](KAROBIX_BUSINESS_PRESENTATION.md) — outline for owners, partners and investors
- [KAROBIX_FAQ.md](KAROBIX_FAQ.md) — common questions and answers

---

## 1. The 30-second introduction

> "KAROBIX is a restaurant point-of-sale and kitchen system.
> A waiter takes the order on a phone. The kitchen sees the ticket at once and moves it from New to Preparing to Ready.
> The cashier makes the bill with GST and records the payment. Stock goes down by itself from the recipes.
> The owner sees sales, tables and stock on one dashboard.
> Everything runs in a web browser and works on a phone, tablet or counter PC."

Say this before the demo. Then move to the live walk-through.

---

## 2. Before the demo starts

1. Open **https://karobix.prod.page** in a desktop browser.
2. Open a second browser window in a **private / incognito window**. Keep it for the waiter and kitchen logins. This way the owner stays signed in on the first window.
3. The free host puts the app to sleep after about 30 minutes with no visits. Open the site 2 minutes before the demo so it wakes up.
4. Check that the login page shows "Sign in to your workspace" and the section "Demo mode — sample accounts".

### Demo account table

All accounts below are **public demo credentials** for the hosted demo.
The password for every account is **`Demo@1234`**.
Do not use these emails or this password in a real restaurant.

| Role | Name | Email | Login page | Branch scope | Main permissions |
|---|---|---|---|---|---|
| Owner | Rajesh Sharma | `owner@demo.onepos.app` | `/login` | All branches | Full business access, settings, branches, integrations, demo reset |
| Branch Manager | Priya Reddy | `manager@demo.onepos.app` | `/login` | HYD branch | Operations, billing, discount approval, refunds, inventory, employees, reports |
| Cashier | Kavya Nair | `cashier@demo.onepos.app` | `/login` | HYD branch | Billing, counter payments, customers, tables view, KOT view |
| Waiter 1 | Arjun Kumar | `waiter1@demo.onepos.app` | `/go/login` | HYD branch | KAROBIX Go: tables, take order, add items, request bill |
| Waiter 2 | Sneha Patel | `waiter2@demo.onepos.app` | `/go/login` | HYD branch | Same as Waiter 1 |
| Waiter 3 | Vikram Singh | `waiter3@demo.onepos.app` | `/go/login` | HYD branch | Same as Waiter 1 |
| Waiter 4 | Mohammed Ali | `waiter4@demo.onepos.app` | `/go/login` | HYD branch | Same as Waiter 1 |
| Kitchen 1 | Chef Suresh | `kitchen1@demo.onepos.app` | `/kitchen/login` | HYD branch | KAROBIX Kitchen: view tickets, change ticket status, print KOT |
| Kitchen 2 | Chef Ananya | `kitchen2@demo.onepos.app` | `/kitchen/login` | HYD branch | Same as Kitchen 1 |
| Inventory Manager | Ramesh Iyer | `inventory@demo.onepos.app` | `/login` | HYD branch | Inventory, recipes, suppliers, stock, reports view |
| Platform Admin | Platform Admin | `platform@demo.onepos.app` | `/login` | No branch (platform level) | Platform overview only. This account is not shown in the demo list on the login page. |

Notes:

- Waiters and kitchen staff can also sign in at `/login`. The app sends them to their own screen: waiter to `/go/tables`, kitchen to `/kitchen/board`.
- The platform admin is sent to `/platform`. It shows a list of organisations only. It cannot open restaurant operational pages.
- The login page has one-click demo buttons for the other accounts. The buttons still use the same public demo password.

### Demo data you will see

| Item | Demo content |
|---|---|
| Organisation | Demo Restaurant |
| Branches | Hyderabad Main Branch (code HYD) and Secunderabad Branch (code SEC) |
| Tables | HYD: T01–T10 in Main Hall, T11–T15 in Garden. SEC: S01–S05. |
| Kitchen stations | Main Kitchen, Beverages, Desserts, Bakery |
| Menu | 5 categories, 20 products, some with variants and add-ons |
| Tax | GST 5% by default, tax set per product (5%, 12% or 18% slabs exist) |
| Loyalty | On: 5 points per ₹100 spent, 1 point = ₹1 |
| Accepted payment methods | Cash, UPI, Card, Other |
| Devices | POS-1 and KDS-1 and GO-1 (HYD), POS-2 (SEC) |
| History | 14 days of orders, invoices and payments for both branches |

The demo has some tables already occupied and some orders already open. That makes the screens look alive. The walkthrough below starts a **new** order on a free table so the presenter controls every step.

### Safe use of the demo data

The demo includes a **Reset demo data** button in Settings. It deletes **all** organisations, users, orders, invoices and payments in the database, then loads the demo data again.
Use it only on a separate demo deployment, never on real restaurant data.
If the live demo must stay intact, do not press it during a presentation. Use a second copy of the app or a local copy to reset.

---

## 3. The 12-step live demo walkthrough

Times are a guide for a 15-minute demo.
Steps 1 to 3 are short. Steps 5 to 8 are the core story. Keep the pace moving.

| Step | Screen | Time |
|---|---|---|
| 1 | Login as Owner | 0:30 |
| 2 | Owner dashboard | 1:30 |
| 3 | Menu page | 1:00 |
| 4 | Tables page | 0:45 |
| 5 | KAROBIX Go: take the order | 2:00 |
| 6 | KAROBIX Kitchen: move the ticket | 1:30 |
| 7 | Billing: make the bill | 1:30 |
| 8 | Invoice: record the payment | 1:30 |
| 9 | Inventory: stock and recipe | 1:15 |
| 10 | Customers and Employees | 1:00 |
| 11 | Reports and Analytics | 1:30 |
| 12 | Back to the owner dashboard | 0:45 |

### Step 1 — Sign in as the Owner

- **Where to click:** Open `https://karobix.prod.page/login`. Type `owner@demo.onepos.app` in "Work email" and `Demo@1234` in "Password". Click **Sign in**. Or click the demo button **Rajesh · Owner**.
- **Screen:** "Sign in to your workspace". After sign in, the page opens at `/dashboard`, title **Overview**.
- **Info on screen:** The header shows the branch selector "All branches" and the user menu. The sidebar shows Overview, Operations, Finance, Supply chain, People, Insights and Workspace.
- **Action:** Click **Sign in**.
- **Result:** The owner dashboard loads. The sidebar shows every group.
- **Why useful:** One sign-in gives the owner a view of all branches. Each staff role gets only the screens it needs (shown in later steps).

### Step 2 — Owner dashboard

- **Where to click:** Look at `/dashboard` (title **Overview**).
- **Screen:** The overview page with a subtitle "All branches · <date> (IST) · figures update from live records".
- **Info on screen:**
  - Eight cards: Today's gross sales, Net sales, Orders (billed today), Avg order value, Successful payments, Pending payments, Refunds, Expenses.
  - "Right now on the floor": Occupied tables, Bill requested, Kitchen tickets active, Stock alerts low.
  - Charts: Hourly sales · today, Payment methods, Daily sales, Best-selling products, Weekly revenue, Monthly revenue, Branch comparison.
  - Tables: Recent orders, Recent payments/transactions, Sales by waiter.
  - The guided card "Experience the full workflow in about 4 minutes" with steps 1–5.
- **Action:** Click **Refresh**. Point at the stat cards and the "Right now on the floor" card. Do not read every number.
- **Result:** The cards and charts reload from live records.
- **Why useful:** The owner sees money in, money pending, kitchen load, table use and stock risk in one place. No paper registers and no waiting for an end-of-day report.

### Step 3 — Menu page

- **Where to click:** Sidebar → **Operations → Menu** (`/menu`).
- **Screen:** The menu with buttons **Categories**, **Kitchen stations**, **Add product**, a search box "Search products…", category pills, and product cards.
- **Info on screen:** Each product card shows the price, a **Recipe** or **No recipe** badge, and an **Available** toggle. 20 products are in the demo. Example: Chicken Biryani has variants Half ₹220 and Full ₹340, and add-ons Extra Raita ₹40 and Extra Gravy ₹40.
- **Action:** Click **Add product**. Show the fields: Product name, Category, Kitchen station, Selling price (₹), GST rate, Description, toggles Vegetarian and Available to order, sections "Variants / portions" and "Add-ons / modifiers". Type a name only, or close the window with **Cancel** to keep the data clean.
- **Result:** The window opens with all fields. If you save, the product appears in the list and in KAROBIX Go.
- **Why useful:** The restaurant controls its own menu, prices, sizes, extras, tax rate and which kitchen station makes each dish. A product can be switched off in one click when it is sold out.

### Step 4 — Tables page

- **Where to click:** Sidebar → **Operations → Tables** (`/tables`).
- **Screen:** Title **Tables** with buttons **Refresh**, **New reservation**, **Areas**, **Add table**. Summary cards show Free, Occupied, Bill requested, Reserved. A legend explains the colours.
- **Info on screen:** Tables are grouped by area: Main Hall (T01–T10) and Garden (T11–T15) for HYD. Each table has a status badge. The section "Upcoming reservations" is below.
- **Action:** Point at the colours. Find a **Free** table, for example **T02**. Remember this table number for Step 5. Click **Refresh**.
- **Result:** The floor view shows which tables are free, busy, waiting for the bill, or reserved.
- **Why useful:** Staff do not need to walk the floor to know what is free. The cashier can see which tables asked for the bill. The same view is in KAROBIX Go on the waiter's phone.

### Step 5 — KAROBIX Go: the waiter takes the order

- **Where to click:** In the second browser window (incognito), open `https://karobix.prod.page/go/login`. Sign in with `waiter1@demo.onepos.app` / `Demo@1234`, or click **Arjun Kumar Use**.
- **Screen:** "Waiter sign in" → KAROBIX Go, header **Tables** with branch name and a **Refresh** button. Counts show Free, Occupied, Bill due, Reserved. A button says **New takeaway order**. Areas Main Hall and Garden show table tiles.
- **Info on screen:** Green = Available, orange = Occupied, amber = Bill requested, violet = Reserved. A footnote says: "Tap a free table to start an order… Tables become free again after the cashier settles the bill."
- **Action:**
  1. Tap the free table you picked in Step 4 (for example **T02**).
  2. The menu opens with search "Search dishes…" and category chips. Tap a dish, for example **Chicken Biryani**.
  3. In the dish panel, choose a size under "Choose size / variant" (for example Full ₹340), tap an add-on such as **Extra Raita**, and type in "Special instructions", for example "Less spicy". Set Quantity and tap **Add to order · ₹X**.
  4. Add two more items: open **Butter Naan** (Bakery station) and add quantity 2. Open **Masala Chai** (Beverages station) and add quantity 2.
  5. Tap the cart. The cart title is **Table T02**. Type Guests = 2 and an order note if you like.
  6. Check the lines, Subtotal, Estimated GST and Estimated total. The note says final tax, service charge and discounts are calculated on the bill at the cashier.
  7. Tap **SEND TO KITCHEN**.
- **Result:** A success screen says **Order sent to kitchen**, with buttons **View order status** and **Back to tables**. The table tile becomes Occupied. The order number looks like `ORD-HYD-000xx`. The order has one ticket in the kitchen for each station that has items: Main Kitchen, Bakery and Beverages.
- **Why useful:** Waiters order at the table. Items go to the correct kitchen station with notes and extras. The phone keeps working if the network drops: the button changes to **SAVE ORDER FOR SYNC** and the order stays in a queue with a "Not yet in the kitchen" banner until it syncs. The app never says a queued order reached the kitchen.

Tip: tap **View order status** to show the order detail with its Kitchen tickets, Items, buttons **Add items** and **Request bill**. Leave "Request bill" for after the kitchen marks the food ready.

### Step 6 — KAROBIX Kitchen: the kitchen moves the ticket

- **Where to click:** In the incognito window, go to `https://karobix.prod.page/kitchen/login`. Sign in with `kitchen1@demo.onepos.app` / `Demo@1234`, or click **Chef Suresh Use**.
- **Screen:** KAROBIX Kitchen board (`/kitchen/board`) with a clock, button **Refresh**, status chips All / New / Accepted / Preparing / Ready, and station chips **All stations**, Main Kitchen, Beverages, Desserts, Bakery.
- **Info on screen:** The new ticket cards appear within about 3 seconds (the board refreshes itself). A card shows `KOT #… · ORD-HYD-…`, "Table T02", the station and waiter, an elapsed timer (it turns red at 10 minutes or more), a Round badge, the items with quantity, variant, add-ons and notes. Buttons are **Accept ticket**, **Start preparing**, **Mark ready**, **Mark served**, and a print icon **Print KOT**.
- **Action:**
  1. Keep the filter on **All stations** and point out that the single order made **three tickets**, one per station.
  2. Click **Main Kitchen** to show only the food ticket.
  3. On the Main Kitchen ticket: click **Accept ticket** → **Start preparing** → **Mark ready**.
  4. Switch to **All stations**. Do the same for the Bakery ticket and the Beverages ticket (accept, start, mark ready).
- **Result:** Each ticket changes status New → Accepted → Preparing → Ready. When viewed in the waiter's order screen, the ticket status updates (the Go screen polls).
- **Why useful:** The kitchen stops reading paper slips. Each station sees only its own work. The timer shows slow tickets. The status is shared with the waiter and the cashier without phone calls.

Note: **Print KOT** uses the browser print window. Silent thermal printing needs a local print agent. That agent is not part of this build.

### Step 7 — Billing: the cashier makes the bill

- **Where to click:** In the first window (owner), use the user menu → **Sign out**, or use a third private window. Sign in at `/login` with `cashier@demo.onepos.app` / `Demo@1234` or the demo button **Kavya · Cashier**. Then open Sidebar → **Operations → Billing** (`/billing`). (If the cashier is not shown the Operations group in your view, open `/billing` directly in the address bar.)
- **Screen:** Title **Billing counter**. Cards: Open orders, Bill requests waiting, Today's collection, Needs approval. Sections: **Bill requests**, **Open orders**, **Unpaid invoices**, approval list, today's collections.
- **Info on screen:** In the second window, the waiter can tap **Request bill** on the order detail. Then the order moves to the **Bill requests** list here. If no request is shown, the order is still in **Open orders**.
- **Action:**
  1. In the waiter window, open the order and tap **Request bill**. The button then shows **Bill requested**.
  2. In the cashier window, click **Refresh**. The table now appears under **Bill requests**.
  3. Click **Generate bill** on that order. The modal "Generate bill · ORD-HYD-…" opens with the items table and lines Subtotal (taxable), Tax, Total (before discount).
  4. In **Customer**, pick **Walk-in customer**, or search a demo customer such as **Ananya Rao** to attach the bill for loyalty points.
  5. In **Discount**, keep **None** for the simple path. (See the note below to show the approval flow.)
  6. Add a Bill note if you like. Click **Generate invoice**.
- **Result:** The invoice page opens with a header like **Invoice INV-HYD-000xx** and status **FINALIZED**. The page has a printable Tax Invoice with the business name, address, GSTIN, PAN, branch, table, waiter, items, GST and totals.
- **Why useful:** The bill is fast and correct. GST is calculated per item from the product tax rate. The invoice number uses the branch code, so each branch has its own series.

Note — discount approval (optional, adds about 45 seconds): the cashier role can **request** a discount but cannot approve it. If the cashier selects 10% and types a reason, the invoice is created at full price with a pending discount request. Sign in as `manager@demo.onepos.app` or the owner, open Billing, find the row under **Needs approval**, and click **Approve**. The invoice total then changes. This shows the control on discounts.

Note — stock timing: stock is deducted from recipes when the **first payment is confirmed**, not when the invoice is generated.

### Step 8 — Invoice: record the payment

- **Where to click:** On the invoice page, use the right-hand card **Record payment**.
- **Screen:** The Invoice page (`/invoices/<id>`) with two parts: the printable Tax Invoice on the left, and payment cards on the right: **Record payment**, **Pending simulated payments**, **Payments on this invoice**, **Paid in full** banner when done, and **Refunds**.
- **Info on screen:** The Record payment card shows the Balance due, a field Amount (₹), a Method list (Cash, UPI, Card, Other), and the link "Use full balance due (₹X)".
- **Action (counter payment):**
  1. Click **Use full balance due (₹X)**, or type the amount.
  2. Keep Method = **Cash**.
  3. Click **Record payment**.
- **Result:** The invoice status changes to **PAID**, the **Paid in full** banner appears, and the payment appears in **Payments on this invoice**. Stock is now deducted for the recipe items. If a customer was attached, loyalty points are added.
- **Why useful:** A counter payment is recorded in seconds. The invoice, payment, stock and loyalty records update together.

**Optional: show a sandbox (simulated) payment.** This is a test mode, not real money:

  1. Make a second bill, or use another unpaid invoice from the **Unpaid invoices** card in Billing.
  2. In **Record payment**, pick **UPI** or **Card**. The card shows two choices: **Collected at counter** (recorded now) and **Simulated gateway** ("Creates a PENDING sandbox payment. No real money moves.").
  3. Choose **Simulated gateway**. Click **Start sandbox payment**.
  4. The payment appears under **Pending simulated payments** with a **PENDING** status. Click **Simulate success** (or **Simulate failure**) to set the result.
  5. Open **Finance → Payments** (`/payments`). The Payments tab shows the amount, method, Mode (Counter or Sandbox), refunded amount, status, who collected it and time.
  6. Open the tab **Reconciliation & settlements**. Click **Run reconciliation** and show the Provider totals. You can also record a settlement or cash deposit with the form below it.
- **Refunds (optional):** On a payment line, click **Refund**. The modal "Request refund" opens. The cashier clicks **Send for approval**. A manager or owner sees **Refunds & approvals** in Payments (or the approval row in Billing) and clicks **Approve & process**, or **Reject**. The refund creates a credit note on the invoice. Stock is reversed in proportion to the refund.

Say clearly during the demo: **KAROBIX does not move real money in this build.** Counter payments are records kept by staff. Sandbox payments are simulated. No live gateway is connected.

### Step 9 — Inventory: stock, recipe and ledger

- **Where to click:** Sign out of the cashier and sign in as the **owner** or **inventory manager** (`inventory@demo.onepos.app`). Open Sidebar → **Supply chain → Inventory** (`/inventory`).
- **Screen:** Title **Inventory** with buttons **Refresh** and **Add ingredient**. Cards: Ingredients, Low stock, Stock value. A low stock alert list. Tabs: **Stock**, **Stock ledger**, **Transfers**, **Recipes**.
- **Info on screen:**
  - **Stock**: Ingredient, Unit, On hand, Reorder at, Cost per unit, Value, Status (OK / Low stock), **Adjust** button.
  - **Recipes** tab: each product shows Mapped or No recipe. Subtitle: "Stock is deducted when the bill's first payment is confirmed."
  - **Stock ledger**: filters plus rows with Time, Ingredient, Type (Opening, Purchase received, Sale deduction, Sale reversal, Adjustment, Wastage, Transfer out, Transfer in, Refund reversal), Change, Balance after, Reason, Branch, By.
- **Action:**
  1. In **Stock**, find the ingredients used by Chicken Biryani (for example rice, chicken). Point out the lower "On hand" after the payment in Step 8.
  2. Click **Adjust** on one ingredient. In the window "Adjust stock", choose Movement type **Stock correction** (or **Wastage / spoilage**), type a Quantity and a Reason. Click **Save movement**.
  3. Open **Stock ledger**. Filter Type = **Adjustment** (or the type you used) and click **Apply**. Show the new row with the balance after.
  4. Open **Recipes**, click **View recipe** or **Edit recipe** on a product to show how a dish is linked to ingredients.
  5. Open **Transfers** to show the form that moves stock from one branch to another.
- **Result:** Stock changes, and every change has a ledger row with a reason and the staff name.
- **Why useful:** The owner sees stock use without counting every day. Wastage and corrections are tracked with a reason. Recipes turn sales into stock use automatically.

Tip: the **Suppliers** page (`/suppliers`, sidebar **Supply chain → Suppliers**) shows suppliers, purchase orders and goods receipts. Demo purchase orders are `PO-00001` (RECEIVED) and `PO-00002` (ORDERED). Receiving goods on a purchase order adds stock.

### Step 10 — Customers and Employees

- **Where to click:** Sidebar → **People → Customers** (`/customers`), then **People → Employees** (`/employees`).
- **Screen:**
  - Customers: cards Total customers, VIP, Regular, New / inactive; button **Add customer**; search; table. Click a customer to open the detail window with invoices, visits, loyalty points and consent.
  - Employees: button **Roles & permissions**, button **Add employee**, role filter, and the staff list.
- **Info on screen:** Demo customers include Ananya Rao, Karthik Reddy, Fatima Begum, Rohit Verma, Sneha Iyer and Mohammed Imran. Segments: VIP (₹5,000+ spend or a VIP tag), Regular (2+ visits), New, Inactive (60+ days no visit). Employees are EMP001–EMP010 with roles, shifts and attendance.
- **Action:**
  1. In Customers, click the customer you attached to the bill in Step 7 and show the visit and loyalty points. Use **Add customer** only if you want to show the form; press Cancel to keep the demo list clean.
  2. In Employees, click **Roles & permissions** and point at the role list. Close it.
  3. Open **People → Attendance** (`/attendance`) if time allows. Show the tabs **Attendance**, **Shifts**, **Login history**.
- **Result:** Customer history and staff access are visible in one place.
- **Why useful:** Repeat customers can be recognised and rewarded. Each employee gets a role with a fixed set of permissions. A cashier cannot approve discounts or cancel invoices, and a kitchen user cannot open billing.

### Step 11 — Reports and Analytics

- **Where to click:** Sidebar → **Insights → Reports** (`/reports`), then **Insights → Analytics** (`/analytics`).
- **Screen:**
  - Reports: a list of 14 report types: Daily Sales Report, Weekly Sales, Monthly Sales, Product Sales Report, Category Sales, Tax Report, Payment Breakdown Report, Refund Report, Discount Report, Employee Performance Report, Inventory Report, Stock Movement Report, Branch Report, Expense Report. Buttons **Print** and **Export CSV**, plus date and branch filters.
  - Analytics: range pills Last 7 days / Last 30 days / Last 90 days / This month and custom dates. Cards: Net sales in range, Billed invoices (AOV), Discounts given (Refunds), Expenses (Best day). Charts: Daily sales, Payment mix, Weekly revenue, Monthly revenue, Top products by revenue. Tables: Branch comparison and Employee performance (sales by waiter).
- **Action:**
  1. In Reports, pick **Daily Sales Report** and click **Export CSV**. Show the downloaded file.
  2. Pick **Tax Report** and click **Print** to show the print layout (cancel the print window).
  3. In Analytics, click **Last 30 days**. Point at Branch comparison (HYD vs SEC) and Top products.
- **Result:** Reports open with real data from the demo branches. CSV files download. Print views open in the browser.
- **Why useful:** The owner gets sales, tax, stock and staff reports without building spreadsheets. CSV files can go to an accountant.

### Step 12 — Back to the owner dashboard

- **Where to click:** Sign out, sign in as `owner@demo.onepos.app` / `Demo@1234`, open **Overview** (`/dashboard`).
- **Screen:** The owner dashboard from Step 2.
- **Info on screen:** Compare with the start of the demo: today's orders, gross sales, successful payments, recent orders and the "Right now on the floor" card now include the order you made.
- **Action:** Click **Refresh**. Point at Recent orders and the new payment. Then show **Workspace → Activity log** (`/audit`) for one moment if time allows.
- **Result:** The new order, invoice and payment are in the dashboard. The activity log shows who did what.
- **Why useful:** Every action is recorded and the owner sees the business result right away. Close the demo with the summary line: "Order at the table, ticket in the kitchen, bill with GST, payment recorded, stock updated, owner sees it all."

---

## 4. ASCII diagrams

### Diagram A — KAROBIX system at a glance

```
        STAFF DEVICES                KAROBIX SERVER (one web service)          DATA
  +------------------------+       +--------------------------------+     +-------------------------+
  | Phone   : KAROBIX Go   | HTTPS |  Web app (browser screens)     |     | SQLite database file    |
  | Tablet  : Go / Kitchen | ----> |  REST API (JSON)               | <-> | /data/onepos.db         |
  | Counter : KAROBIX      | <---- |  Login + roles + permissions   |     | orders, invoices,       |
  |           Control      |       |  Business rules and reports    |     | payments, stock, users  |
  +------------------------+       +--------------------------------+     +-------------------------+
```

Explanation:

- All staff use a browser. There is nothing to install on a counter PC.
- One web service serves the screens and the API on the same address, `https://karobix.prod.page`.
- The database is one SQLite file. On the live host it is kept in the folder `/data`.

### Diagram B — Order flow (dining room to kitchen)

```
 Waiter phone (KAROBIX Go)        Server                       Kitchen screen (KAROBIX Kitchen)
 -------------------------        ------                       ----------------------------------
 Tap free table T02
 Choose dishes, extras, note
 SEND TO KITCHEN  ------------->  Save order + order lines  -->  Ticket per station:
                                  status = OPEN                  KOT (Main Kitchen): Biryani
                                  order no. ORD-HYD-000xx        KOT (Bakery): Naan x2
                                                                 KOT (Beverages): Chai x2
                                                                       |
                                                              Accept -> Preparing -> Ready
                                  ticket status changes  <----------+
 Order detail shows ticket status <---  (Go screen checks every ~10 s)
 Waiter taps Request bill  -----> status = BILL_REQUESTED ------> Cashier sees it in Billing
```

Explanation:

- One order can make more than one kitchen ticket. Each station gets only its own items.
- A table stays occupied until the cashier settles the bill.
- If the phone loses the network, the order goes into a local queue. It shows "Not yet in the kitchen" until it syncs.

### Diagram C — Payment flow

```
 Invoice (FINALIZED)
    |
    +--> Cash / UPI / Card / Other, "Collected at counter"
    |        -> payment recorded at once, mode = COUNTER
    |
    +--> UPI / Card, "Simulated gateway"  (test only)
    |        -> payment PENDING, mode = SANDBOX
    |        -> Simulate success  -> payment SUCCESS
    |        -> Simulate failure  -> payment FAILED
    |
    v
 First confirmed payment:  stock deducted from recipes
 Later payments:           balance due goes down
 Full amount covered:      invoice = PAID, table can become free
    |
    +--> Refund request -> cashier sends for approval -> manager approves
             -> refund recorded, credit note created, stock reversed in part
```

Explanation:

- Counter payments are real records of money staff received.
- Sandbox payments are a simulator. No real money moves. No card data is stored.
- Live gateways (Razorpay, Cashfree, PayU) are listed on the Integrations page but are disabled in this build.

### Diagram D — Inventory flow

```
 Supplier            Purchase order            Goods receipt (GRN)          Stock ledger
 --------            --------------            -------------------          ------------
 Supplier  ---> Add PO (DRAFT) ---> ORDERED ---> Receive goods  ---> + stock (Purchase received)
                                                                          |
 Menu recipe (dish -> ingredients)                                        |
    |                                                                     v
    |  first payment on bill confirmed                           Ingredient "On hand"
    +------------------------------------------------->  deduct (Sale deduction)
                                                                          |
 Adjust stock: correction / wastage / opening / transfer  ------> +/- stock (Adjustment, Wastage, Transfer)
 Recipe refund or invoice cancel                          ------> reverse part (Refund reversal / Sale reversal)
                                                                          |
                                                         Every change gets a ledger row
```

Explanation:

- Stock is counted in a unit per ingredient (g, ml or pcs).
- Sales reduce stock only through recipes. A product with "No recipe" does not move stock.
- Each movement has a type, a reason and the staff name in the Stock ledger.

### Diagram E — Employee permission flow

```
 Sign in (email + password)
    |
    v
 Server checks the password (Argon2id hash) -> creates session cookie (HttpOnly, 7 days)
    |
    v
 Staff record -> Role -> Permissions list + Branch scope
    |
    +--> Owner / Manager (all branches or own branch): full business screens
    +--> Cashier: billing, counter payments, request discount, request refund
    +--> Waiter: KAROBIX Go only (tables, orders, request bill)
    +--> Kitchen: KAROBIX Kitchen only (tickets, status)
    +--> Inventory Manager: stock, recipes, suppliers, reports view
    +--> Platform Admin: platform overview only (no restaurant pages)
    |
    v
 Each API call checks permission; missing permission -> "403 You do not have permission to do this"
 Data from another branch or another organisation -> not found (404)
```

Explanation:

- The browser asks the server for data. The server is the gatekeeper for every request.
- The screens also hide menu items that the role cannot use, but the server check is the real control.
- Only the owner and company admin can change company-wide settings or move staff between branches.

### Diagram F — Multi-branch flow

```
                 Organisation: Demo Restaurant
                 +---------------------------------------------+
                 |                                             |
      Hyderabad Main Branch (HYD)                 Secunderabad Branch (SEC)
      - tables T01..T15 (Main Hall / Garden)      - tables S01..S05
      - devices POS-1, KDS-1, GO-1                - device POS-2
      - invoices INV-HYD-00001, ...               - invoices INV-SEC-00001, ...
      - staff scoped to HYD                       - staff scoped to SEC
                 |                                             |
                 +----------------------+----------------------+
                                        |
                      Owner (All branches): dashboard, branch comparison,
                      reports, stock transfers between branches
```

Explanation:

- Orders, invoices, tables and stock are kept per branch.
- Invoice and order numbers use the branch code. Example: `INV-HYD-00001`, `ORD-SEC-00012`.
- A branch manager and staff see only their own branch. The owner can select "All branches" or one branch.
- Stock can move from one branch to another with the Transfers tab.

### Diagram G — App connection map

```
   KAROBIX Go (waiter phone, PWA)  --+
   KAROBIX Kitchen (KDS browser)   --+--> same KAROBIX server + API --> SQLite
   KAROBIX Control (owner/manager) --+            ^
   KAROBIX Billing (cashier page)  --+            |
                                                  | (future, not enabled)
                                    Payment gateway webhook endpoint
                                    /api/webhooks/razorpay | cashfree | payu
                                                  |
                                    Local print agent (future, not included)
```

Explanation:

- All four apps are screens of one web service. They share one login and one database.
- KAROBIX Control and the Billing counter page live in the admin web app. KAROBIX Go and KAROBIX Kitchen have their own paths and login pages.
- Today the connections for live gateway webhooks exist in the code but stay inactive until a live gateway is configured and certified. No print agent is included.

---

## 5. The four apps (same server, different jobs)

### KAROBIX Go — for waiters (phone)

- Path: `/go/login`, `/go/tables`, `/go/menu`, `/go/orders`, `/go/history`, `/go/profile`.
- Bottom tabs: Tables, Menu, Orders, History, Profile.
- Waiter sees tables by area with status colours, and can start a takeaway order.
- Dish panel: size or variant, add-ons, special instructions, quantity.
- Cart: guests, order note, line notes, estimated GST and total, **SEND TO KITCHEN**.
- Order detail: items, kitchen tickets, **Add items**, **Request bill**.
- Offline: app shell, tables and menu are cached. Orders made offline wait in the queue ("Not yet in the kitchen") and sync when the network returns.
- Profile: permissions, Offline sync (Sync now, View queue), **Install KAROBIX Go**, sign out.
- Limit: adding a round to an existing order needs internet. Physical offline use was not verified in a real browser/device. No Android APK/AAB is published.

### KAROBIX Kitchen — for chefs (screen or tablet)

- Path: `/kitchen/login`, `/kitchen/board`.
- Status chips with counts: All, New, Accepted, Preparing, Ready. Station chips: All stations, Main Kitchen, Beverages, Desserts, Bakery.
- Ticket card: KOT number, order number, table or Takeaway, station, waiter, elapsed timer (red at 10+ minutes), round badge, items with variant, add-ons and notes.
- Buttons: Accept ticket, Start preparing, Mark ready, Mark served. Print KOT uses the browser print window.
- Board refreshes itself every 3 seconds.
- Limit: silent thermal printing needs a local agent that is not included. Kitchen staff cannot open billing or dashboard screens.

### KAROBIX Control — for owner and manager (desktop or tablet)

- Sidebar groups: Overview, Operations (Orders, Tables, Billing, Kitchen, Menu), Finance (Invoices, Payments, Expenses), Supply chain (Inventory, Suppliers), People (Customers, Employees, Attendance), Insights (Analytics, Reports, Activity log), Workspace (Branches, Integrations, Settings).
- Owner sees all branches and full settings. Manager sees the branch with approval rights. Cashier and inventory roles see fewer groups.
- Dashboard shows today's money, floor status, charts, recent orders, payments and sales by waiter.
- Includes the guided demo card "Experience the full workflow in about 4 minutes".
- Settings cover business profile, billing and tax, loyalty, plan (information only), account and demo data.

### KAROBIX Billing — for the cashier (counter page)

- Path: `/billing`, invoice page `/invoices/:id`, payments `/payments`.
- Billing counter lists bill requests, open orders, unpaid invoices, pending discount and refund approvals, and today's collections.
- Generate bill: items, tax, customer, discount (with approval), notes, then **Generate invoice**.
- Invoice page: printable Tax Invoice, **Print / Save PDF**, **Cancel invoice**, **Record payment**, sandbox payment simulator, payments list, refunds.
- Payments page: tabs Payments (filters and detail), Refunds & approvals, Reconciliation & settlements.
- Limit: printing uses the browser. Live gateway payment is not enabled.

---

## 6. Presentation scripts

### 2-minute script (quick pitch)

> "Thank you for your time. This is KAROBIX.
>
> Many restaurants still take orders on paper. The kitchen reads a slip. The cashier adds the bill by hand. The owner sees the numbers at the end of the day.
>
> KAROBIX joins those steps. Let me show you.
>
> A waiter opens KAROBIX Go on a phone and taps table T02. He adds Chicken Biryani, naan and chai. He taps Send to kitchen.
>
> In the kitchen, the tickets appear at once. One ticket for the main kitchen, one for the bakery, one for the beverages. The chef accepts, prepares and marks ready.
>
> The waiter requests the bill. The cashier opens Billing, checks the items and generates the invoice. GST is already in it.
>
> She records the cash payment. The invoice is paid. Stock for the recipe goes down. If the guest is a regular, loyalty points go up.
>
> The owner opens the dashboard and sees today's sales, payments, busy tables and low stock in one screen.
>
> KAROBIX is live today. You can open the demo after this call and try every role. Should we book a short follow-up to see it with your menu?"

### 5-minute script (guided demo)

> "KAROBIX is a restaurant point-of-sale and kitchen system that runs in a web browser.
>
> I will show four people: an owner, a waiter, a chef and a cashier.
>
> First the owner. This is the dashboard. Today's gross sales, net sales, orders, average bill, payments pending and expenses. Below that, what is happening on the floor now and today's charts.
>
> Next, the menu. I can add a dish, set its price, GST, size variants and extras. I choose the kitchen station that makes it. If a dish is sold out, I switch it off.
>
> Now the waiter. He signs in to KAROBIX Go on a phone. He taps a free table, picks a dish and adds a note like 'less spicy'. He adds naan and chai. The order goes to the kitchen. If the network drops, the order waits on the phone and does not claim to be in the kitchen.
>
> Here is the kitchen screen. Notice three tickets from one order, one per station. The chef moves each ticket from New to Preparing to Ready. The timer warns about slow tickets.
>
> The waiter requests the bill. The cashier opens Billing and generates the invoice. The invoice shows the tax breakup.
>
> Then she records the cash payment. The invoice is paid. Stock is reduced by the recipe. I can show the stock ledger with each movement.
>
> A cashier cannot approve a discount or refund alone. That goes to the manager. Today, payments are recorded by the counter. A gateway test mode shows pending payments, but no real money moves.
>
> Last, the reports. Fourteen reports, CSV export and print. The owner can compare branches.
>
> All of this is one web service with one login for each role. This is the live demo address. You can try it right now. What would you like to see again?"

### 15-minute script (full walkthrough)

> "(0:00) Introduction: KAROBIX is a restaurant POS and kitchen system in a browser. One server, one database, four apps: Go for waiters, Kitchen for chefs, Control for owners and managers, Billing for the cashier. Today it is live on this address with sample data. Here is the plan: dashboard, menu, tables, waiter order, kitchen ticket, bill, payment, stock, people, reports, and back to the dashboard.
>
> (0:30) Owner login. One account covers all branches. Staff accounts get only the screens for their role.
>
> (1:00) Dashboard. Today's money, floor status, charts, recent orders and sales by waiter.
>
> (1:30) Menu. Categories, kitchen stations, products. Price, GST, variants and add-ons. Recipe badge. Availability switch.
>
> (2:15) Tables. Two areas, fifteen tables in Hyderabad. Colours show free, occupied, bill requested and reserved.
>
> (2:45) Waiter order. I sign in to KAROBIX Go as Arjun. I tap a free table. I add Chicken Biryani with Extra Raita and 'less spicy'. Naan times two. Chai times two. Guests: two. Send to kitchen.
>
> (4:00) Kitchen. Chef Suresh's board refreshes itself. Three tickets, one per station. Accept, start, ready. Point out timer, round badge and print KOT.
>
> (5:00) Bill. Waiter requests bill. Kavya, the cashier, opens Billing, generates the invoice. Show the GST lines. Attach a customer for loyalty.
>
> (6:00) Discount control. A cashier requests a discount. The manager approves it. The invoice total changes.
>
> (6:45) Payment. Cash at counter. Use full balance due. Record payment. Invoice is PAID. Stock is deducted. Show the payment list.
>
> (7:45) Sandbox payment, optional. Simulated gateway for UPI or Card. PENDING, then Simulate success. Say clearly: no real money moves. Show Payments page: Mode column, Reconciliation tab. Show refund request and manager approval, credit note.
>
> (9:00) Inventory. Low stock alerts. Stock ledger with reason and staff. Adjust stock with wastage reason. Recipes link dishes to ingredients. Transfers move stock between branches.
>
> (10:15) Customers and Employees. Customer detail: visits, spend, loyalty. Roles and permissions: a cashier cannot cancel invoices or manage tables; a kitchen user cannot bill. Attendance and shifts.
>
> (11:30) Reports and analytics. Export CSV from Daily Sales. Tax report. Last 30 days, branch comparison, top products.
>
> (13:00) Branches and onboarding. Two branches with own tables, devices and invoice series. A new restaurant can sign up at Create a business account and gets menu stations, a main area and a branch in three steps.
>
> (14:00) Dashboard again. Refresh. The new order and payment are in Recent orders and Recent payments. The activity log records who did what.
>
> (14:30) Close. Be honest about limits: payments are counter records plus sandbox simulation; live gateway and online ordering connectors are planned; offline mode was tested at API level; printing is browser print; the demo reset button is for demo deployments only. Then ask for the next step: pilot with their menu."

---

## 7. Feature comparison summary

Status labels used in all KAROBIX documents:

- **WORKING** — built and usable in the live app.
- **SANDBOX** — built as a simulator. No real money or external effect.
- **PARTIALLY IMPLEMENTED** — some parts work, some are missing.
- **PLANNED** — not in this build.

| Module | Purpose | Main user | Business benefit | Status |
|---|---|---|---|---|
| Owner dashboard | Live sales, floor and stock summary | Owner, manager | One screen view of the business | WORKING |
| Orders | Dine-in, takeaway, add rounds | Waiter, cashier | Fewer order mistakes | WORKING |
| Tables and reservations | Floor status, areas, reservations | Waiter, manager | Staff see free and busy tables | WORKING |
| Menu management | Products, variants, add-ons, GST, stations, availability, recipe link | Owner, manager | Menu control without a developer | WORKING |
| KAROBIX Go | Waiter ordering on phone | Waiter | Order at the table, sent to the right station | WORKING |
| Offline order queue | Queue orders without network, sync later | Waiter | Short network gaps do not stop service | WORKING (API tested; physical offline not browser-verified) |
| KAROBIX Kitchen (KDS) | Station tickets, statuses, timer, KOT print | Kitchen staff | Clear kitchen flow, less noise | WORKING |
| Billing and GST invoice | Bill, tax breakup, customer, notes | Cashier | Fast, correct bill | WORKING |
| Discount approval | Cashier requests, manager approves | Cashier, manager | Discount control | WORKING |
| Refunds and credit notes | Refund request, approval, credit note | Cashier, manager | Correct records for money returned | WORKING |
| Invoice cancellation | Cancel with reason, stock reversal | Manager, owner | Audit trail for cancelled bills | WORKING |
| Counter payments | Record cash, UPI, card, other | Cashier | Payment record tied to invoice | WORKING |
| Gateway payments | Razorpay / Cashfree / PayU | Cashier, owner | Online payments | SANDBOX (simulator only; live gateways disabled) |
| Reconciliation | Provider totals, settlements, refunds by mode | Owner, manager | Counter checking | WORKING |
| Inventory, recipes, ledger | Ingredients, stock, recipes, wastage, transfers | Inventory manager, owner | Stock control and wastage tracking | WORKING |
| Suppliers and purchases | Suppliers, purchase orders, goods receipts | Inventory manager | Buying and receiving record | WORKING |
| Customers and loyalty | Visits, segments, points ledger | Cashier, owner | Repeat business | WORKING |
| Employees and roles | Staff, roles, permissions, branch scope | Owner, manager | Right access for each person | WORKING |
| Attendance and shifts | Attendance, shifts, login history | Manager, owner | Staff records | WORKING |
| Expenses | Record expense entries | Manager, owner | Cost tracking | WORKING |
| Reports | 14 reports, CSV, print | Owner, manager | Accountant-ready data | WORKING |
| Analytics | Trends, branch and staff performance | Owner, manager | Better decisions | WORKING |
| Branches and devices | Branches, device register | Owner | Multi-branch operation | WORKING |
| Activity log | Audit log and business events | Owner | Who did what, when | WORKING |
| Self sign-up and onboarding | Create a workspace in 3 steps | New restaurant | Fast start | WORKING |
| Platform overview | List of organisations | Platform admin | Operator view | WORKING |
| Installable Go PWA | Add to home screen, cached app shell | Waiter | App-like use on phone | WORKING (install prompt not device-verified) |
| Printing | Invoice, credit note, KOT | Cashier, kitchen | Paper copies | PARTIALLY IMPLEMENTED (browser print only) |
| Split payments by seat | Share one bill between guests | Cashier | Guest convenience | PARTIALLY IMPLEMENTED (many payments on one invoice; no split-by-seat screen) |
| Branch-specific menu prices | Different price per branch | Owner | Local pricing | PARTIALLY IMPLEMENTED (database support only) |
| Subscription plans | Plan cards | Owner | Packaging | PARTIALLY IMPLEMENTED (information only) |
| Live gateway checkout | Real online payments | Cashier, owner | Card and UPI online | PLANNED |
| Online ordering (Zomato, Swiggy, own website) | Food delivery orders | Owner | New sales channel | PLANNED |
| WhatsApp and SMS | Message guests | Owner | Marketing | PLANNED |
| Accounting export (Tally, Zoho) | Sync to accounting | Owner | Less manual work | PLANNED |
| AI insights | Advice from data | Owner | Better decisions | PLANNED |
| Android APK / AAB | Native app | Waiter | App store install | PLANNED |
| Silent thermal printing | Auto print tickets | Kitchen, cashier | Speed | PLANNED |

For details on each row, read [KAROBIX_FEATURE_GUIDE.md](KAROBIX_FEATURE_GUIDE.md).

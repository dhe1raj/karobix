# KAROBIX User Manual

How to do everyday tasks in KAROBIX, by role.
The steps match the live app at **https://karobix.prod.page**.
Screens follow the English labels in the app.

Conventions in this manual:

- **Bold** text is a button, tab, field or label you see on the screen.
- Paths such as `/login` are web addresses after the site name.
- "Owner or manager" means a user with the right permission.

---

## 1. Getting started

### 1.1 Sign in

1. Open `https://karobix.prod.page`.
2. The page "Sign in to your workspace" opens at `/login`.
3. Type your **Work email** and **Password**. Click **Sign in**.
4. The app opens the right home screen for your role:
   - Owner, manager, cashier, inventory manager → `/dashboard` (or `/billing` is reached from the sidebar).
   - Waiter → `/go/tables`.
   - Kitchen staff → `/kitchen/board`.
   - Platform admin → `/platform`.
5. If the login is slow on the free host, the app was sleeping. Wait 10–20 seconds and try again.

Other login pages:

| Page | Address | For |
|---|---|---|
| Staff login (main) | `/login` | Owner, manager, cashier, inventory, platform admin |
| KAROBIX Go login | `/go/login` | Waiters |
| KAROBIX Kitchen login | `/kitchen/login` | Kitchen staff |

In the demo, the login pages also show one-click demo buttons. In a real workspace these buttons do not appear.

### 1.2 Create a new business account

1. On the login page click **Create a business account**, or open `/register`.
2. Fill **Your full name**, **Work email**, **Phone (optional)**, **Password** (at least 8 characters with a letter and a number) and **Confirm password**.
3. Click **Create account**. The onboarding opens.
4. Step 1 — **Business profile**: restaurant name, legal name, category, GSTIN, phone, email. Continue.
5. Step 2 — **Location & tax**: street, city, state, PIN, default GST rate (0, 5, 12 or 18), service charge on/off, loyalty on/off. Continue.
6. Step 3 — **First branch**: branch name, code, city, invoice prefix, opening and closing time.
7. Click **Create workspace**. KAROBIX creates your business, the first branch, the four default kitchen stations, a main area and a billing counter.
8. Next steps in a new workspace: add menu categories and products, add tables, add staff in Employees. The workspace starts with no demo menu or orders.

### 1.3 Sign out and switch user

- Click your name or avatar in the top bar → **Sign out**.
- The user menu also has **Open KAROBIX Go** and **KAROBIX Kitchen** shortcuts.
- To show two roles at the same time (for example cashier and waiter), use a second browser in a private / incognito window.

### 1.4 Change your password

1. Open `/settings`.
2. Click the **Account** tab.
3. In **Change password**, type your current password and the new password.
4. Click **Update password**.

---

## 2. Owner tasks

### 2.1 Read the dashboard

1. Open **Overview** (`/dashboard`).
2. Top-left: the branch selector. Choose **All branches** or one branch. For a manager, the scope is fixed to the own branch.
3. Read the eight cards: Today's gross sales, Net sales, Orders, Avg order value, Successful payments, Pending payments, Refunds, Expenses.
4. Read **Right now on the floor**: Occupied tables, Bill requested, Kitchen tickets active, Stock alerts low.
5. Pick a range: **Today**, **Last 7 days**, **Last 14 days**, **Last 30 days**, **This month**, or type dates.
6. Scroll for charts (Hourly sales, Payment methods, Daily sales, Best-selling products, Weekly revenue, Monthly revenue, Branch comparison) and the tables Recent orders, Recent payments/transactions, Sales by waiter.
7. Click **Refresh** for the newest numbers. Click **New invoice** to open billing.

### 2.2 Add or change a menu product

1. Open **Operations → Menu** (`/menu`).
2. Click **Add product** (or click a product card to edit).
3. Fill the fields:
   - **Product name**
   - **Category**
   - **Kitchen station** — decides where the kitchen ticket prints on screen.
   - **Selling price (₹)** — price before tax.
   - **GST rate** — for example 5%.
   - **Description**
   - Toggles **Vegetarian** and **Available to order**.
4. Add sizes: under **Variants / portions**, click **Add variant**, type a name and price (example: Half ₹220, Full ₹340).
5. Add extras: under **Add-ons / modifiers**, click **Add add-on**, type group, name and price (example: Extra Raita ₹40).
6. Click save. To remove a product, open it and click **Delete**. Products used on past orders may be blocked from delete; switch them off instead.
7. To add a category, click **Categories** → **New category**.
8. To add or change a kitchen station, click **Kitchen stations**.

Result: the product appears in the menu list and in KAROBIX Go if it is available.

### 2.3 Manage tables and reservations

1. Open **Operations → Tables** (`/tables`).
2. Click **Areas** to add or rename an area (for example Main Hall, Garden).
3. Click **Add table** to add a table number and capacity to an area.
4. To reserve a table for a guest, click **New reservation** and fill the details.
5. **Upcoming reservations** lists future bookings; use **Add** in that section to make one quickly.

### 2.4 Add an employee and give a role

1. Open **People → Employees** (`/employees`).
2. Click **Add employee**. Fill name, email, phone, role, branch, and other fields shown. Save.
3. The employee signs in with the email and the password set for them. Ask them to change the password from **Settings → Account**.
4. To change a role or edit details, open the employee and edit.
5. To reset a password, open the employee and use the reset password action. This signs out the employee's open sessions.

Role rules to remember:

- The owner can do everything in the business across all branches.
- Only the owner or company admin can give company-wide roles or move an employee to another branch.
- The owner role and the platform admin role cannot be given to another employee.
- Click **Roles & permissions** to see the role list and what each role can do.

### 2.5 Add a branch

1. Open **Workspace → Branches** (`/branches`).
2. Click **Add branch** and fill the branch details (name, code, city, invoice prefix, timings).
3. To work on a branch, click **Select**; to change details, click **Edit**.
4. In **Registered devices**, type a device name, choose the Type (Billing counter POS, Kitchen display, Waiter phone, Tablet), add an optional code, and click **Register device**.
5. Remember: invoice and order numbers use the branch code. Example: `INV-SEC-00001`.

### 2.6 Move stock between branches

See section 6.4.

### 2.7 Change business settings

1. Open **Workspace → Settings** (`/settings`).
2. **Business profile** — name, address, contact, GSTIN and related fields. Click **Save business profile**.
3. **Billing & tax** — invoice prefix, service charge set-up, **Menu prices include tax** toggle, accepted payment methods, **Tax components** (**Add tax rate**), then **Save billing preferences**.
4. **Loyalty** — turn loyalty on or off and save.
5. **Plan** — shows the current plan and plan cards. This is information only. No payment or upgrade is processed.
6. **Account** — change your password.
7. **Demo data** — appears in demo mode only. See section 7.2.

Only owners and company administrators can change settings. Managers can view them.

### 2.8 Check who did what

1. Open **Insights → Activity log** (`/audit`).
2. Tab **Audit log** shows actions (who, what, when). Tab **Business events** shows business events.
3. Use the filters to narrow the list.

---

## 3. Manager tasks

The manager (Priya Reddy in the demo) has the owner's operational tools for one branch, plus approvals and staff tools. The manager cannot change company-wide settings, branches, integrations or platform data.

### 3.1 Approve a discount

1. A cashier adds a discount on **Generate bill**. The invoice is created at full price with a pending request.
2. Open **Operations → Billing** (`/billing`). Look at the **Needs approval** card and the approval rows.
3. Click **Approve** or **Reject** on the discount request.
4. If approved, the invoice total is recalculated and the balance due goes down.

### 3.2 Approve a refund

1. The cashier opens the paid invoice, clicks **Refund**, enters amount and reason, and clicks **Send for approval**.
2. Open **Finance → Payments** (`/payments`) → tab **Refunds & approvals**, or use the approval row in Billing.
3. Under **Pending refund requests**, click **Approve & process** (or **Reject**).
4. On approval, the refund is recorded, the payment shows PARTIALLY_REFUNDED or REFUNDED, a credit note is added to the invoice, and stock is reversed in part.

### 3.3 Cancel an invoice

1. Open the invoice from **Finance → Invoices** (`/invoices`).
2. Click **Cancel invoice**.
3. Type a reason (at least 3 characters). Click **Cancel invoice** in the window.
4. The invoice becomes CANCELLED. A credit note is created and stock is reversed. You can keep the change with **Keep invoice**.

### 3.4 Run reconciliation and record a settlement

1. Open **Finance → Payments** → tab **Reconciliation & settlements**.
2. Choose the date range and click **Run reconciliation**. **Provider totals** shows the totals by provider.
3. To record a deposit: in **Record a settlement / cash deposit**, pick the Provider (Cash counter, Card/UPI at counter, Sandbox gateway), type the **Settlement reference**, **Period start**, **Period end**, **Settled amount** and **Notes**, then click **Record settlement**.
4. **Settlement records** lists deposits. **Refunds by mode** shows refunds grouped by payment mode.

### 3.5 Manage attendance and shifts

1. Open **People → Attendance** (`/attendance`), page title **Attendance & shifts**.
2. Cards: Active staff, Present, Absent, Half day.
3. Tab **Attendance**: mark staff **Present**, **Half day** or **Absent**.
4. Tab **Shifts**: use **Assign a shift** to give a staff member a shift.
5. Tab **Login history**: see sign-in records.

### 3.6 Add an expense

1. Open **Finance → Expenses** (`/expenses`).
2. Click **Add expense**. Fill category, description, vendor, amount, date and notes. Save.
3. Use edit or delete on a row to correct a mistake.
4. Expenses appear on the dashboard, in Analytics and in the Expense Report.

---

## 4. Cashier tasks

The cashier (Kavya Nair in the demo) handles bills, counter payments, customers and discount/refund requests. The cashier cannot cancel invoices, approve discounts/refunds, manage tables, change settings or use the waiter app.

### 4.1 Make a bill

1. Open **Operations → Billing** (`/billing`). If the link is not in your sidebar, open `/billing` directly.
2. Look at **Bill requests**. These are orders where the waiter tapped **Request bill** in KAROBIX Go.
3. If the order is not there, look under **Open orders**.
4. Click **Generate bill** on the order. The window "Generate bill · ORD-…" opens.
5. Check the items table and the lines Subtotal (taxable), Tax, Service charge (if set) and Total (before discount).
6. **Customer**: keep **Walk-in customer**, or search and pick an existing customer. Click **+ New customer** to add a name and phone. A linked customer earns loyalty points.
7. **Discount**: choose **None**, **Percent %** or **Flat ₹**. Type the value and a reason. As a cashier the discount needs manager approval; a note on the screen tells you this.
8. Add **Bill notes** if you like.
9. Click **Generate invoice**. The invoice page opens, status **FINALIZED**.

Remember: the invoice is created as FINALIZED. Stock is deducted from recipes when the first payment is confirmed.

### 4.2 Record a counter payment

1. On the invoice, find the **Record payment** card on the right. It shows **Balance due**.
2. Click **Use full balance due (₹X)**, or type the amount for a part payment.
3. Choose the Method:
   - **Cash** — no reference needed.
   - **UPI**, **Card** or **Other** — choose **Collected at counter**, then type a Reference/Note.
4. Click **Record payment**.
5. Result: the payment is saved with mode COUNTER. If the balance is zero, the status is **PAID** and the **Paid in full** banner shows. Stock is deducted on the first confirmed payment. Loyalty points are added for a linked customer.

### 4.3 Take a sandbox (simulated) payment

Use this only to show or test the online payment flow. No real money moves.

1. On an unpaid invoice, in **Record payment**, choose **UPI** or **Card**.
2. In the two choices, click **Simulated gateway** ("Creates a PENDING sandbox payment. No real money moves.").
3. Click **Start sandbox payment**.
4. Under **Pending simulated payments**, click **Simulate success** or **Simulate failure**.
5. On success the payment is SUCCESS (mode SANDBOX) and the balance goes down. On failure it is FAILED and the balance stays.

### 4.4 Request a refund

1. On a paid invoice or in **Payments**, find the payment and click **Refund**.
2. In the **Request refund** window, type the amount (up to the refundable amount) and a reason.
3. Click **Send for approval**.
4. A manager or owner approves it in **Payments → Refunds & approvals**.

### 4.5 Cancel an invoice

The cashier cannot cancel. Ask a manager or owner. See section 3.3.

### 4.6 Add or find a customer

1. Open **People → Customers** (`/customers`).
2. Click **Add customer** and fill name, phone and other fields. Save.
3. Use the search box to find a customer. Click a row to open the customer detail: invoices, visits, loyalty points and consent.
4. Segments show automatically: VIP (₹5,000+ spend or VIP tag), Regular (2+ visits), New, Inactive (60+ days).

### 4.7 Check payments and the day's collection

1. Open **Finance → Payments** (`/payments`).
2. Tab **Payments**: filter by status, method, mode or date. Click a row for payment detail (and to simulate a pending sandbox payment, request a refund, or open the invoice).
3. On **Billing counter**, the **Today's collection** card shows today's total.

---

## 5. Waiter tasks (KAROBIX Go)

The waiter (Arjun Kumar in the demo) uses a phone. The app is KAROBIX Go.

### 5.1 Sign in

1. Open `/go/login` (page "Waiter sign in").
2. Type email and password, then **Sign in**. Or use a demo waiter button in the demo.
3. The app opens **Tables** (`/go/tables`) for your branch.

### 5.2 Take a dine-in order

1. On **Tables**, check Free / Occupied / Bill due / Reserved. Tap a green (Available) table.
2. The menu opens. Use the search "Search dishes…" or the category chips.
3. Tap a dish. In the panel:
   - **Choose size / variant** if the dish has sizes.
   - **Add-ons & extras** if offered.
   - **Special instructions** (for example "Less spicy, no onion, pack separately").
   - Set Quantity with − and +.
   - Tap **Add to order · ₹X**.
4. Repeat for more dishes. Tap the cart to open it.
5. In the cart (title **Table T02**), set **Guests** and an **Order note**. Change quantity with +/−, use **Add note** on a line, or remove a line.
6. Check Subtotal, Estimated GST and Estimated total. Final tax, service charge and discounts are calculated on the bill at the cashier.
7. Tap **SEND TO KITCHEN**.
8. On "Order sent to kitchen", tap **View order status** to see the order, or **Back to tables**.

The table turns Occupied. Each kitchen station with items gets a ticket.

### 5.3 Take a takeaway order

1. On **Tables**, tap **New takeaway order**.
2. Add dishes the same way as above. The cart title is **Takeaway order**.
3. Tap **SEND TO KITCHEN**.

### 5.4 Add more items to an open order (a round)

1. Open **Orders** (`/go/orders`) and tap the open order. Or tap **View order status** after sending.
2. Tap **Add items**. Pick the extra dishes and add them to the cart (title **Add to existing order**).
3. Tap **ADD ITEMS TO ORDER**. This needs internet.
4. The kitchen gets a new ticket with a "Round" badge.

### 5.5 Ask for the bill

1. Open the order (Orders tab → order).
2. Check that the kitchen tickets show Ready or that the guest is ready to pay.
3. Tap **Request bill**. The button becomes **Bill requested** and cannot be tapped again.
4. The table waits in the cashier's **Bill requests** list. Do not promise the bill until the cashier hands it over.

### 5.6 Check order status and history

- **Orders** tab: active orders. Open one to see status (Open / Bill requested), **Kitchen tickets** and **Items**. Ticket status updates as the kitchen works.
- **History** tab: finished orders with their invoice.

### 5.7 Offline use and sync

- If the network drops, the send button changes to **SAVE ORDER FOR SYNC**. The order waits in the phone's local queue.
- A banner shows **Not yet in the kitchen · N** with a **Sync** button. The order is not in the kitchen until the sync succeeds.
- When the network returns, tap **Sync** (or it syncs at the next check). The same order is not sent twice.
- In **Profile** → **Offline sync**: **Sync now** and **View queue**.
- A queued order is never marked paid offline. No money is taken on the phone.

### 5.8 Install KAROBIX Go

1. Open **Profile** → **Install KAROBIX Go** → **Install app**.
2. If the button does not appear, use the browser menu: Android Chrome → "Add to Home screen"; iPhone Safari → Share → Add to Home Screen.
3. Sign out from **Profile → Sign out** at the end of the shift.

---

## 6. Kitchen tasks (KAROBIX Kitchen)

The kitchen user (Chef Suresh or Chef Ananya in the demo) uses the Kitchen board.

### 6.1 Sign in and read the board

1. Open `/kitchen/login` ("Kitchen sign in"). Sign in, or use a demo kitchen button in the demo.
2. The board `/kitchen/board` opens with a clock, **Refresh**, status chips (All / New / Accepted / Preparing / Ready with counts) and station chips (**All stations**, Main Kitchen, Beverages, Desserts, Bakery).
3. Each card shows the KOT number, order number, table or Takeaway, station, waiter, an elapsed timer (red at 10+ minutes), a Round badge, and the items with quantity, variant, add-ons and notes.
4. The board refreshes every 3 seconds.

### 6.2 Move a ticket through the kitchen

1. Find a **New** ticket.
2. Click **Accept ticket** → status ACCEPTED.
3. Click **Start preparing** → status PREPARING.
4. Click **Mark ready** → status READY (green). The waiter sees the update.
5. When the food is handed over, click **Mark served** → status SERVED. The card shows "Served · waiting for counter".
6. Use the station chips to see only your station. Use the status chips to filter.

### 6.3 Print a ticket

1. On the card, click the print icon **Print KOT**.
2. The browser print window opens. Print, or save as PDF.
3. Silent thermal printing needs a local print agent. It is not part of this build.

### 6.4 What kitchen staff cannot do

Kitchen staff cannot open the dashboard, billing, customers, inventory or settings. The menu can be viewed. If someone opens an admin page directly, the app shows an error.

---

## 7. Inventory manager tasks

The inventory manager (Ramesh Iyer in the demo) handles ingredients, recipes, suppliers and stock. The role can view reports and the dashboard, but cannot bill or change settings.

### 7.1 Add an ingredient

1. Open **Supply chain → Inventory** (`/inventory`).
2. Click **Add ingredient**. Fill Name, SKU, Unit (g, ml or pcs), Cost per unit, Reorder level and Opening stock. Save.
3. The stock table shows On hand, Reorder at, Cost/unit, Value and Status (OK / Low stock).

### 7.2 Adjust stock (count, wastage, opening)

1. Open **Inventory → Stock**.
2. Click **Adjust** on an ingredient.
3. In **Adjust stock · <name>**:
   - **Movement type**: **Stock correction (count/reconciliation)**, **Wastage / spoilage (reduces stock)** or **Opening stock (adds stock)**.
   - **Quantity**
   - **Reason** (required)
4. Click **Save movement**.
5. Check the result in the **Stock ledger**.

### 7.3 Read the stock ledger

1. Open the **Stock ledger** tab.
2. Filter by Ingredient, Type (Opening, Purchase received, Sale deduction, Sale reversal, Adjustment, Wastage, Transfer out, Transfer in, Refund reversal), From and To. Click **Apply**.
3. Each row shows time, ingredient, type, change, balance after, reason, branch and who did it.

### 7.4 Make or edit a recipe

1. Open the **Recipes** tab.
2. Find the product. **No recipe** means it does not reduce stock when sold.
3. Click **Edit recipe** (or **View recipe** for a read-only look).
4. Link the dish to its ingredients with quantities.
5. Save. Stock now reduces when the first payment on the bill is confirmed.

### 7.5 Transfer stock between branches

1. Open the **Transfers** tab.
2. Choose **From branch**, **To branch**, **Ingredient**, **Quantity**, **Unit** and type a **Reason**.
3. Click **Transfer stock**.
4. **Recent transfers** lists the transfers. The ledger shows Transfer out in the source branch and Transfer in in the destination branch.

### 7.6 Suppliers and purchase orders

1. Open **Supply chain → Suppliers** (`/suppliers`), title **Suppliers & purchases**.
2. Tab **Suppliers**: click **Add supplier** to add a supplier.
3. Tab **Purchase orders**: click **New purchase order**, add the supplier and items, save. The PO starts as DRAFT. Mark it ORDERED when you send it.
4. When the goods arrive, use the receive action on the order. The receive window creates a goods receipt (GRN) and adds stock (ledger type "Purchase received").
5. Tab **Goods receipts** lists the receipts.

### 7.7 Inventory reports

Open **Insights → Reports** (`/reports`). Use **Inventory Report** and **Stock Movement Report**. Filter by date and branch, then **Print** or **Export CSV**.

---

## 8. Reports and analytics (owner, manager, inventory view)

### 8.1 Open a report

1. Open **Insights → Reports** (`/reports`).
2. Pick a report from the 14 types (Daily Sales, Weekly Sales, Monthly Sales, Product Sales, Category Sales, Tax, Payment Breakdown, Refunds, Discounts, Employee Performance, Inventory, Stock Movements, Branch, Expense).
3. Set the date range and branch filter.
4. Click **Print** to print or save as PDF, or **Export CSV** to download a spreadsheet file.

### 8.2 Use Analytics

1. Open **Insights → Analytics** (`/analytics`).
2. Pick **Last 7 days**, **Last 30 days**, **Last 90 days**, **This month**, or custom dates.
3. Read the cards: Net sales in range, Billed invoices (AOV), Discounts given (Refunds), Expenses (Best day).
4. Read the charts: Daily sales, Payment mix, Weekly revenue, Monthly revenue, Top products by revenue.
5. Compare branches in **Branch comparison** and staff in **Employee performance**.

---

## 9. Settings, integrations and demo

### 9.1 Payment integrations (owner only)

1. Open **Workspace → Integrations** (`/integrations`).
2. Read the warning: "KAROBIX does not process live payments in this build".
3. Razorpay, Cashfree and PayU cards show a status badge. The fields are mode, enabled, key ID, key secret, webhook secret and the webhook URL (`/api/webhooks/razorpay`, `/api/webhooks/cashfree`, `/api/webhooks/payu`).
4. The **Sandbox simulator** is the only active payment test. Live mode stays disabled until a gateway is certified and enabled.
5. Do not paste real live keys into a shared demo.

### 9.2 Reset demo data (owner or admin, demo mode only)

**Warning:** this removes everything in the database: all organisations, users, orders, invoices and payments. It then loads demo data again. It signs you out.

1. Open **Workspace → Settings** → tab **Demo data**.
2. Click **Reset demo data**.
3. In the confirm window, click **Reset everything**.

Use it only on a separate demo copy. For a safe local reset, stop using the live database and run the reset on a local copy (`bun run reset` on a development machine with its own `data/onepos.db`).

### 9.3 Platform overview (platform admin only)

1. Sign in as the platform admin. The app opens `/platform`.
2. Cards show Organisations, Branches, Invoices and Gross invoice value. The tenants table lists organisations.
3. The platform admin does not have access to restaurant screens. Sign in as the owner for business tasks.

---

## 10. Common problems

| Problem | What to do |
|---|---|
| Page is slow on first load | The free host was sleeping. Wait 10–20 seconds and refresh. |
| "Please sign in" | Your session ended. Sign in again. |
| "You do not have permission to do this" | Your role does not have this permission. Use the right role or ask the owner/manager. |
| Login button does nothing for a waiter | Waiters must use `/go/login`, kitchen staff `/kitchen/login`. The main login also redirects them if they sign in there. |
| Table is still occupied after payment | The bill is not fully paid. Check the balance due on the invoice. |
| Kitchen board has no new ticket | Confirm the Go screen said "Order sent to kitchen". Click Refresh. Check the station filter. |
| Bill request not in Billing | Look under **Open orders**. Ask the waiter to tap **Request bill** again. |
| Discount not applied | It is waiting for manager approval. Approve it in Billing. |
| Payment button says "Start sandbox payment" | UPI/Card with Simulated gateway is selected. Choose "Collected at counter" for a counter record. |
| CSV download blocked | Allow downloads for the site in the browser and click again. |
| Print window is wrong size | Use the browser print preview and choose the printer or "Save as PDF". |

For more questions, read [KAROBIX_FAQ.md](KAROBIX_FAQ.md).
---

## 11. Smart Import Centre

Open **Setup & help → Smart Import**. Use it to load a menu, product catalogue, employees, suppliers, customers, expenses, opening stock, purchase invoices or recipes.

1. Choose the category on the left.
2. Upload a file (Excel, CSV, PDF with text, or a clear menu/bill photo) **or** paste CSV/text. Every category has a sample format and notes on screen.
3. Press **Read file & create drafts**. KAROBIX extracts rows as **drafts**. Nothing is saved to your business records yet.
4. Check each row: confidence score, warnings (yellow), possible duplicates (purple). Edit any field and press **Save**. Press **Reject** on rows you do not want.
5. Select rows and press **Approve selected**, or press **Approve all drafts**. Flagged duplicates are skipped unless you tick "Also approve rows flagged as possible duplicates".
6. Read the approval summary. For employees with an email, copy the secure invitation link and share it privately. The employee sets their own password.

Good to know:

- **Image OCR needs the OCR engine.** If it is not available, a banner says so. Paste text or use Excel/CSV/PDF instead. OCR is never faked.
- **Employees:** passwords, Aadhaar, PAN, bank and UPI columns are never read. They are listed as skipped. Staff with an email get an invitation link. Staff without an email are created without a login.
- **Purchase invoices** create a **DRAFT purchase order** and keep the original bill attached. Stock does **not** change. To move stock: open the purchase order in Inventory, send it (`DRAFT → ORDERED`), then **confirm goods received**. Only then stock increases and the stock ledger records a PURCHASE movement.
- **Opening stock** posts an OPENING movement. Approve it once.
- **Import history** lists all jobs and their status: Needs review, Partially approved, Approved, Cancelled, Failed.

### 11.1 Document Centre

Open **Setup & help → Documents**. Upload bills, menus, staff files and onboarding files. Files are private to your organisation, stored away from the web folder, and downloaded only through a checked link. Every download is logged. Use the access count to see the history. **Purge expired** removes files past their retention date (default 365 days) and keeps the audit record.

### 11.2 Bulk employee actions and invitations

- On **Employees**, tick the checkboxes to select people. Use the bulk bar to **Deactivate**, **Activate**, **Change branch** or **Change job title**. Deactivation asks for confirmation and signs the employee out at once.
- Employees added by import (or without a login) can get a secure invitation from the Employees page. The link works once, expires in 7 days and lets them set their own password. See `/invite/<token>`.

## 12. White-glove onboarding and the onboarding tracker

On `/onboarding` you can choose **Set up myself** or **Let KAROBIX set up everything for me**.

If you request white-glove setup:

1. Fill in your business name, contact details, city and preferred call time.
2. A **KAROBIX Implementation Specialist** is assigned to your request.
3. Open **Onboarding tracker** (`/onboarding-tracker`). Your specialist cannot see any of your data until you **authorise access**.
4. Choose **days** (1–30) and tick separate boxes for **financial data** and **employee data**. Press **Authorise**.
5. Watch progress: 10 phases, 22 tasks, comments, approvals and the **18-item launch checklist**.
6. You can **Revoke access** at any time. Active sessions end at once. You see every session (start, end, IP) in the tracker.
7. When all 18 checklist items are done, press **Mark ready for launch**, then **Go live now**. Submit a rating and comment if you wish.

Your specialist never sees passwords, payment credentials or your login, and cannot sign in as you. Every action appears in your **Activity log**.

## 13. Help & Support centre

Open **Setup & help → Help & Support** (or the **Help** button on Menu, Inventory, the Smart Import page and KAROBIX Go). Search by task — for example "import menu", "purchase invoice", "invite staff", "launch checklist". Help includes short articles and the full KAROBIX guides in the `docs/` folder. A Help button on a page filters help for that screen.

Demo specialist account (when demo mode is on): `specialist@demo.onepos.app` / `Demo@1234`.

More detail: [KAROBIX_OCR_GUIDE.md](KAROBIX_OCR_GUIDE.md), [KAROBIX_ONBOARDING_PLAYBOOK.md](KAROBIX_ONBOARDING_PLAYBOOK.md), [KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md](KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md), [KAROBIX_DOCUMENT_SECURITY.md](KAROBIX_DOCUMENT_SECURITY.md).

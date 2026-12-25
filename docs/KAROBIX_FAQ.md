# KAROBIX FAQ

Straight answers about the live KAROBIX app at **https://karobix.prod.page**.
Every answer matches what the app does today. Planned items are marked as planned.

---

## 1. General

### What is KAROBIX?

KAROBIX is a restaurant point-of-sale (POS) and kitchen system that runs in a web browser.
Waiters take orders on a phone. The kitchen sees tickets on a screen. The cashier makes the bill and records the payment. The owner sees sales, stock and staff activity on a dashboard.

### Which apps make up KAROBIX?

Four apps share one server and one login system:

- **KAROBIX Go** — waiter app on a phone (`/go/login`).
- **KAROBIX Kitchen** — kitchen display (`/kitchen/login`).
- **KAROBIX Control** — owner and manager screens (`/login`), including the **Billing counter** page (`/billing`).
- **Platform overview** (`/platform`) — for the service operator only.

### Who is KAROBIX for?

Single restaurants and small multi-branch restaurant groups.
In the demo there are two branches (Hyderabad Main Branch and Secunderabad Branch) and seven staff roles.

### Is KAROBIX live?

Yes. It is live at `https://karobix.prod.page` on a free hosting plan (blitz.cloud), with HTTPS and a valid certificate.
The source code is at `https://github.com/dhe1raj/karobix`.

### What is the free hosting limit?

- The app sleeps after about 30 minutes with no visits. The first visit after sleep can take some seconds to wake.
- Apps with no visits for 7 days may be paused.
- The kept data folder `/data` is not backed up on the free plan.
- A small banner "This app runs free on blitz.cloud" appears on pages.

For a production restaurant, move to a paid plan or a server with backups. `render.yaml` is kept in the repository for a paid Render blueprint. The free Render plan is not good for this app because its disk is temporary (SQLite data is lost on restart).

### Does it work on mobile, tablet and computer?

Yes. All screens are web pages that fit a phone, tablet and desktop browser. KAROBIX Go is designed for a phone and can be installed to the home screen as a PWA.

### Do I need to install an app?

No. Open the web address in a browser. For phones, KAROBIX Go offers **Install KAROBIX Go** ("Install app") and Android browsers can add it to the home screen.
There is no Android APK/AAB in a store. A native app is PLANNED.

---

## 2. Demo accounts and demo data

### What are the demo accounts?

All demo accounts use the public demo password **`Demo@1234`**:

| Role | Email | Login page |
|---|---|---|
| Owner (Rajesh Sharma) | `owner@demo.onepos.app` | `/login` |
| Branch Manager (Priya Reddy) | `manager@demo.onepos.app` | `/login` |
| Cashier (Kavya Nair) | `cashier@demo.onepos.app` | `/login` |
| Waiter 1 (Arjun Kumar) | `waiter1@demo.onepos.app` | `/go/login` |
| Waiter 2 (Sneha Patel) | `waiter2@demo.onepos.app` | `/go/login` |
| Waiter 3 (Vikram Singh) | `waiter3@demo.onepos.app` | `/go/login` |
| Waiter 4 (Mohammed Ali) | `waiter4@demo.onepos.app` | `/go/login` |
| Kitchen 1 (Chef Suresh) | `kitchen1@demo.onepos.app` | `/kitchen/login` |
| Kitchen 2 (Chef Ananya) | `kitchen2@demo.onepos.app` | `/kitchen/login` |
| Inventory Manager (Ramesh Iyer) | `inventory@demo.onepos.app` | `/login` |
| Platform Admin | `platform@demo.onepos.app` | `/login` |

The Platform Admin is a separate demo account. It is not shown on the login page demo buttons. After login it goes to `/platform`.

### Are these real customers or real passwords?

No. These are public demo credentials for the sample restaurant "Demo Restaurant". Do not use these passwords or emails in a real restaurant. The demo accounts are for learning and demonstration only.

### What sample data is in the demo?

- Organisation "Demo Restaurant" with two branches: HYD (Hyderabad Main Branch) and SEC (Secunderabad Branch).
- HYD: tables T01–T10 (Main Hall) and T11–T15 (Garden). SEC: S01–S05.
- 5 menu categories, 20 products. Some have variants and add-ons. 14 products have recipes.
- 16 ingredients, 4 kitchen stations, 3 suppliers, purchase orders `PO-00001` (RECEIVED) and `PO-00002` (ORDERED).
- 6 seeded customers (Ananya Rao, Karthik Reddy, Fatima Begum, Rohit Verma, Sneha Iyer, Mohammed Imran). A "Live Check" customer was added during a live test.
- 14 days of order, invoice and payment history for both branches.
- Employees EMP001–EMP010 with shifts, attendance and login history.
- Devices POS-1, KDS-1, GO-1 (HYD) and POS-2 (SEC).

### How do I reset the demo data?

Sign in as owner or admin. Go to **Settings → Demo data → Reset demo data**, then confirm **Reset everything**.

**Warning:** this deletes **every** organisation, user, order, invoice and payment in the database and loads fresh demo data. It signs you out. It does not keep any new business account you created.

Use it only on a separate demo copy of the app. Never press it on a live restaurant database. For a safe reset, run a second demo deployment (for example a second app on the host) or a local copy with its own database.

### Can I try a real new business account?

Yes. Open `/register` and click **Create a business account**. After three onboarding steps the app creates a new organisation with its own owner account, default stations, a main area and a first branch. The new workspace starts empty; it does not get the demo menu or history.
Do not do this on a shared demo database if you do not want the data changed.

---

## 3. Orders, tables and kitchen

### How does a waiter take an order?

Sign in at `/go/login`. Tap a free table (or **New takeaway order**). Pick dishes, choose size or variant, add extras, type special instructions, set quantity, then **Add to order**.
Open the cart, check guests and items, then tap **SEND TO KITCHEN**.

### Why did one order make three kitchen tickets?

Each dish is linked to a kitchen station (Main Kitchen, Beverages, Desserts, Bakery). The kitchen gets one ticket per station that has items in the order.
Example: Chicken Biryani → Main Kitchen, Butter Naan → Bakery, Masala Chai → Beverages gives three tickets.

### How does a table become free again?

A table becomes occupied when an order is sent. It becomes free again after the cashier settles the bill in full.
If a guest leaves without paying, the cashier can cancel the invoice with a reason (manager or owner permission). Stock is reversed.

### Can a waiter add more items later?

Yes. Open the order in KAROBIX Go and tap **Add items** (or start another round). This sends a new ticket with a "Round" badge to the kitchen. Adding a round needs internet.

### How does the waiter ask for the bill?

In the order detail, tap **Request bill**. The order moves to the cashier's **Bill requests** list in Billing. The button then becomes "Bill requested".

### How does the kitchen use the board?

Open `/kitchen/login` and sign in. Tickets appear within about 3 seconds (the board refreshes itself). For a ticket, click **Accept ticket** → **Start preparing** → **Mark ready** → **Mark served**.
The timer shows how long a ticket has waited. It turns red at 10 minutes or more.
Use the station chips to see only one station, and the status chips to filter New, Accepted, Preparing or Ready.

### Can the kitchen print tickets automatically?

No. **Print KOT** opens the browser print window. You can print or save as PDF from there.
Silent printing on a thermal printer needs a local print agent. That agent is not included in this build (PLANNED).

---

## 4. Billing, tax and discounts

### How is the bill calculated?

The bill takes item prices (excluding tax), applies each product's GST rate, adds an optional service charge, applies any approved discount, and rounds to the rupee.
All money is stored as whole paise to avoid rounding errors.

### What is the tax rate?

GST is set per product. In the demo the default rate is 5%. The system supports 0%, 5%, 12% and 18% rates. Tax components can be added in Settings → Billing & tax.
A tax invoice shows the GST rate lines and amounts.

### What does the invoice number look like?

`INV-<branch code>-00001`, for example `INV-HYD-00001`. Each branch has its own series.

### Who can give a discount?

A cashier can **request** a discount but cannot approve it. When a cashier adds a percent or flat discount with a reason, the invoice is created at full price and a pending request goes to a manager or owner.
A manager or owner sees the request in **Billing → Needs approval** and clicks **Approve** or **Reject**. After approval the invoice total is recalculated.

### Can an invoice be cancelled?

Yes. Open the invoice and click **Cancel invoice**. A reason of at least 3 characters is required. The cancel creates a credit note and reverses stock. Only manager or owner roles have the cancel permission.

### Can a bill be printed or saved as PDF?

Yes. The invoice page has **Print / Save PDF**, which uses the browser print window. Choose "Save as PDF" in the print window for a PDF file.

---

## 5. Payments, sandbox and refunds

### Does KAROBIX collect real money online?

**No. Not in this build.**
- **Counter payments** (cash, or UPI/card collected at the counter) are records that staff enter after they receive the money. KAROBIX does not touch that money.
- **Sandbox (simulated) gateway payments** are a test mode. No real money moves. No card data is stored.
- Razorpay, Cashfree and PayU are listed on the Integrations page, but live mode is disabled/awaiting certification. Live online collection is PLANNED.

### How do I record a counter payment?

Open the invoice, use the **Record payment** card. Type the amount or click **Use full balance due**, choose Cash (or UPI/Card/Other with **Collected at counter**), add a reference if you like, and click **Record payment**.
The invoice status becomes PAID or PARTIALLY_PAID.

### How does the sandbox simulator work?

On the invoice, pick UPI or Card, choose **Simulated gateway**, and click **Start sandbox payment**. The payment appears as PENDING under **Pending simulated payments**. Click **Simulate success** or **Simulate failure** to set the result.
You can also do this from the payment detail window on the Payments page.
The label "Creates a PENDING sandbox payment. No real money moves." is shown on the screen.

### What do the payment modes mean?

- **COUNTER** — recorded by staff at the counter.
- **SANDBOX** — simulated test payment.
- **LIVE gateway** — real gateway payment. The filter exists; live payments are not enabled in this build.

### Can I take part payment or split a bill?

Yes, in a simple way. You can record more than one payment on one invoice (for example part cash and part UPI). The invoice shows PARTIALLY_PAID until the balance is zero.
A split-by-seat or split-by-item screen is not built (PARTIALLY IMPLEMENTED).

### How do refunds work?

On a paid invoice or payment, click **Refund**. The cashier sees **Send for approval**; a manager or owner sees **Process refund** (and can approve in Payments → Refunds & approvals).
A refund can be full or partial. It creates a credit note on the invoice and reverses stock proportionally. The payment status shows PARTIALLY_REFUNDED or REFUNDED.

### What is the Reconciliation tab for?

It helps the counter check the day. **Run reconciliation** shows provider totals. You can record a settlement or cash deposit with a reference, period and amount. The page also shows settlement records and refunds by mode.

---

## 6. Inventory and suppliers

### When does stock go down?

Stock goes down when the **first payment on a bill is confirmed**, not when the invoice is generated.
Only dishes with a recipe reduce stock. A dish with "No recipe" does not move stock.

### How do I correct stock?

Inventory → **Stock** → **Adjust**. Choose a movement type (Stock correction, Wastage / spoilage, Opening stock), enter the quantity and a required reason, then **Save movement**.
Every movement goes into the Stock ledger with the staff name and time.

### Can stock move between branches?

Yes. Inventory → **Transfers**. Pick the source branch, the destination branch, the ingredient, the quantity and a reason, then **Transfer stock**. The ledger shows Transfer out and Transfer in rows.

### How do recipes work?

Inventory → **Recipes**. Pick a product and **Edit recipe**. Link the dish to ingredients and quantities for one portion. For variants, the recipe editor maps the ingredients to the dish.
If a recipe is missing, the product shows "No recipe".

### How do purchase orders work?

Suppliers & purchases → **New purchase order**. The order starts as DRAFT, then ORDERED. When goods arrive, use the receive action to make a goods receipt (GRN). Receiving adds stock with the ledger type "Purchase received".

---

## 7. Customers, loyalty and staff

### How does loyalty work?

Loyalty is enabled in the demo: 5 points per ₹100 spent, and 1 point = ₹1.
Points are added when a payment is confirmed on an invoice with a linked customer. A points ledger stores each change. Staff with customer manage permission can also add or deduct points manually.

### What are the customer segments?

- **VIP** — spend of ₹5,000 or more, or a VIP tag.
- **Regular** — 2 or more visits.
- **New** — new customer.
- **Inactive** — 60 or more days since the last visit.

### Can KAROBIX send offers on WhatsApp or SMS?

No. There is no WhatsApp or SMS connection in this build. The customer consent field is stored, but no message is sent. Messaging is PLANNED.

### What can a cashier not do?

A cashier cannot approve discounts, approve refunds, cancel invoices, manage tables, change settings or use KAROBIX Go access (waiter app). A cashier who tries gets "403 You do not have permission to do this".

### What can a kitchen user see?

Kitchen staff see only KAROBIX Kitchen (tickets and menu). They cannot open the dashboard, billing, customers or inventory. The server returns 403 on those API calls.

### How do I reset an employee's password?

Employees → open the employee → reset password. This also signs out that employee's open sessions.

### Can a manager move an employee to another branch?

Only the owner or company admin can move staff between branches or assign company-wide roles. The owner and platform admin roles cannot be given to other people.

---

## 8. Offline use and installation

### Does KAROBIX Go work without internet?

Partly. The app shell, tables and menu are cached on the phone. If the network drops, an order is saved in a local queue and shows "Not yet in the kitchen · N" with a **Sync** button. When the network returns, the queued order is sent with its client ID so it is not duplicated.
The app never says a queued order reached the kitchen. Payments are never marked paid offline. Adding a round to an existing order needs internet.

### Was offline mode tested on a phone?

The sync API was tested. Physical offline behaviour with the service worker, and the install prompt, were **not** verified in a real browser or phone in this build. Test it on your own device before you depend on it in service.

### Can I install KAROBIX Go on a phone?

Yes, as a PWA. On Android Chrome, use the browser menu "Add to Home screen" or the **Install KAROBIX Go** button in the Profile tab. On iPhone Safari, use Share → Add to Home Screen. The live site serves the manifest, service worker and icons.

### Why do screens update with a small delay?

The app checks for changes on a timer (polling): KAROBIX Kitchen every 3 seconds, KAROBIX Go about every 10 seconds. Real-time push (WebSockets) is not included. Use the Refresh button if you want an update at once.

---

## 9. Reports and data

### Which reports are available?

14 reports: Daily Sales, Weekly Sales, Monthly Sales, Product Sales, Category Sales, Tax, Payment Breakdown, Refunds, Discounts, Employee Performance, Inventory, Stock Movements, Branch, and Expense.

### Can I export data for my accountant?

Yes. Each report has **Export CSV** (a file download) and **Print**. CSVs open in Excel or Google Sheets. A direct Tally or Zoho connection is PLANNED.

### Is there an audit trail?

Yes. **Activity log** (`/audit`) has an Audit log and a Business events tab with filters. Entries are append-only. The stock ledger also records every stock change with the staff member.

---

## 10. Security and data safety

### How are passwords stored?

Passwords are hashed with Argon2id. The server never stores or shows the plain password.

### How do sessions work?

After login the server sets a cookie named `onepos_session`. It is HttpOnly (not readable by page scripts), SameSite=Lax, Secure in production (HTTPS only), and lasts 7 days. Session tokens are stored hashed in the database.

### What protects the app from attacks?

- Server-side permission checks and branch scoping on every API call.
- Organisation isolation: another organisation's records return 404.
- Cross-origin request check: login or write requests from another site origin are rejected with 403.
- Login rate limiting.
- Security headers on responses.
- Payment webhook endpoints verify signatures when a live gateway is configured.
- No card data is stored.

### What security items are still missing?

- A Content Security Policy (CSP) header.
- Two-factor sign-in.
- Automated dependency scanning and browser security tests.

### Where is the data stored?

In one SQLite database file. On the live host it is `/data/onepos.db`. On the free host the `/data` folder is kept across restarts, but it is not backed up.

### How do I back up the data?

Today, the operator must copy the database file. On a local server, stop the app and copy `data/onepos.db` (and the `-wal` and `-shm` files if they exist), or use the SQLite backup command. On the live host, use the host tools or ask the host provider. In-app scheduled backup and restore is not built. A simple backup and restore is the top recommended next improvement.

### Can I keep several businesses on one server?

Yes. The data model is multi-tenant: every record belongs to an organisation, and each organisation has its own users, branches and data. A user of one organisation cannot see another organisation's data. The Platform Admin can see only totals and the list of organisations.

### What happens if the internet or server fails in the middle of service?

- The waiter app can queue new orders locally (see above).
- Counter billing and payments need the server. Keep a paper backup plan (manual bill book) for long outages.
- The free host can sleep after about 30 minutes idle. Open the app at the start of service so it wakes.

---

## 11. Plans, pricing and business

### What plans does KAROBIX show?

Settings → Plan shows the current plan and plan cards. The plan limits shown are informational only. Upgrades, downgrades and payments are **not** processed in this build because no billing provider is connected.

### Is there a real subscription price?

No real subscription billing is connected. Any plan name shown in the app is for display only. For commercial pricing, agree a separate offer with the KAROBIX team.

### How many branches can one business have?

The demo has two branches. The system supports more branches, each with its own tables, devices, staff, stock and invoice series. The owner sees "All branches" or one branch.

### Can two branches have different menu prices?

The database supports branch-level prices, but there is no screen for it yet (PARTIALLY IMPLEMENTED). Today a product has one price for the organisation.

### Does KAROBIX help with GST compliance?

It creates GST tax invoices with GSTIN, tax rate lines and totals, and has a Tax Report. It is not a filing service. Check your invoice format and tax settings with your accountant.

---

## 12. Problems and quick fixes

| Problem | Likely cause | What to do |
|---|---|---|
| First page is slow | Free host was sleeping | Wait 10–20 seconds and refresh |
| "Please sign in" (401) | Session expired or cookie blocked | Sign in again. Use HTTPS and allow cookies. |
| "You do not have permission to do this" (403) | The role does not have that permission | Use the correct role, or ask the owner or manager. |
| "Not found" (404) on a record | The record belongs to another branch or organisation | Open records from your own branch list. |
| Table is not free | Order still open or bill not settled | Settle the bill. A table frees after full payment. |
| Kitchen ticket is missing | Network gap or wrong station filter | Check the Go success screen. Click Refresh. Set station filter to All stations. |
| Payment button says "Start sandbox payment" | UPI/Card with Simulated gateway selected | Choose "Collected at counter" for a counter record. |
| CSV did not download | Browser blocked it | Allow downloads for the site and try again. |
| Discount did not reduce the total | Discount is pending approval | Approve it as manager or owner in Billing → Needs approval. |
| Stock did not go down after billing | Payment not confirmed yet, or no recipe | Confirm a payment. Check the product has a recipe. |

---

## 13. Roadmap

Planned in this order (see [KAROBIX_FEATURE_GUIDE.md](KAROBIX_FEATURE_GUIDE.md) for the full list):

1. Database backup and restore.
2. Live payment gateway with certification.
3. Silent thermal print agent.
4. Split bill by seat or item.
5. Branch-specific prices screen.
6. WhatsApp/SMS bill and offer messages.
7. Online ordering connectors.
8. Accounting export.
9. Automated browser tests and CSP header.
10. Android app wrapper for KAROBIX Go.

---

## Related guides (upgrade)

- [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md) — full user manual including Smart Import, Document Centre, white-glove onboarding and Help Centre
- [KAROBIX_OCR_GUIDE.md](KAROBIX_OCR_GUIDE.md) — Smart Import Centre and OCR
- [KAROBIX_ONBOARDING_PLAYBOOK.md](KAROBIX_ONBOARDING_PLAYBOOK.md) — white-glove onboarding and launch checklist
- [KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md](KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md) — implementation specialist role and access rules
- [KAROBIX_DOCUMENT_SECURITY.md](KAROBIX_DOCUMENT_SECURITY.md) — document storage, retention and audit

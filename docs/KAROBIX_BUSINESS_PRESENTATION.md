# KAROBIX Business Presentation

An outline for presenting KAROBIX to restaurant owners, restaurant customers, partners, investors and resellers.
It uses only facts that are true of the live app today: **https://karobix.prod.page**.
It does **not** invent revenue, customer counts, market numbers or funding.

---

## 1. Who this presentation is for

| Audience | What they care about | What to show | What to leave out |
|---|---|---|---|
| Restaurant owner | Daily control, less chaos, stock, staff | Live order → kitchen → bill → payment → dashboard; stock and reports | Heavy technical detail |
| Restaurant staff as customers (waiters, cashiers, chefs) | Simple screens, less running, clear tickets | KAROBIX Go, Kitchen board, Billing counter | Architecture and plans |
| Partner (accountant, POS reseller, consultant) | Fits their clients, easy to try, referral value | Demo link, roles, CSV exports, multi-tenant onboarding | Deep code details |
| Investor | Real product, honest gap to scale, path to revenue | Working flows, what is simulated or planned, roadmap, unit of value | Unsourced market size claims |
| Reseller / channel | Can I sell and support it, what is the margin | Demo, onboarding, plan cards, gaps to close, pilot process | Claims that live payments work today |

Rule for every meeting: show the app, state limits plainly, and ask for one clear next step.

---

## 2. Slide outline (about 10 slides for 15–20 minutes)

| # | Slide | Main message | Proof to show |
|---|---|---|---|
| 1 | Title | "KAROBIX — run the restaurant from the order to the owner's view." | Live address on screen |
| 2 | The problem | Orders on paper, kitchen slips, hand-written bills, delayed owner reports | Short story of one busy dinner hour |
| 3 | What KAROBIX is | A browser-based POS and kitchen system: Go for waiters, Kitchen for chefs, Control for owners, Billing for the cashier | Live product, not a mockup |
| 4 | Live flow | One order moves through all four apps and updates dashboard, stock and loyalty | Live demo (see the 15-minute script) |
| 5 | Owner control | Dashboard, 14 reports with CSV, analytics, branch comparison, approvals for discounts and refunds | Open dashboard, Reports, Analytics |
| 6 | Stock and buying | Recipes reduce stock on payment; ledger, wastage, transfers, suppliers, purchase orders, goods receipts | Open Inventory → Stock ledger and Recipes |
| 7 | Staff and security | Role-based access, branch scope, audit log, Argon2id passwords, HttpOnly session cookie | Open Employees → Roles & permissions |
| 8 | Built honestly today | What works, what is sandbox, what is planned | Feature status table (one slide) |
| 9 | Commercial model | Plans shown in-app are informational; subscription billing is not connected; pilot offers | Plan tab, clearly described |
| 10 | Next step and roadmap | Pilot plan, then live gateway, backups, print agent, online ordering | Roadmap list and contact step |

Time plan for a 15-minute meeting: slides 1–3 in 3 minutes, live demo in 8 minutes (use the short flow), slides 8–10 and questions in 4 minutes.

---

## 3. The problem (in restaurant words)

- Orders are written on pads and walked to the kitchen. Items get missed. Handwriting is misread.
- A dish may belong to a different station (tandoor, bakery, beverages). The main kitchen has to sort slips.
- The cashier re-types the bill and applies tax by hand. Mistakes upset guests and cost money.
- Discounts and cancelled bills have no clear record. Anyone at the counter can change the amount.
- Stock is found out by counting at night, or after a dish runs out in the middle of service.
- The owner sees the day's numbers late, often from a notebook or a spreadsheet made next morning.
- Regular guests are not known to staff, so there is no simple way to reward them.

Keep this section to one minute. Ask the guest: "Which of these sounds like your restaurant?"

---

## 4. The solution (in simple words)

KAROBIX joins the steps in one web service:

1. **Waiter** taps a table on a phone and sends the order.
2. **Kitchen** sees one ticket per station and moves it New → Preparing → Ready.
3. **Cashier** makes the bill with GST, gets manager approval for discounts, records the counter payment, handles refunds with approval.
4. **Stock** goes down from recipes when the first payment is confirmed. Every change is in the ledger.
5. **Owner** sees sales, payments, busy tables, low stock, staff performance and branch comparison on one dashboard.

One server, one database, one sign-in. Waiter, kitchen, cashier and owner each get only the screens for their role.

---

## 5. Proof points from the live app

Use only these verified facts. Update them if the product changes.

| Claim | Evidence in the live app |
|---|---|
| Live on the internet with HTTPS | `https://karobix.prod.page`, valid certificate, `/api/health` returns ok |
| Four role-based apps, one login | `/login`, `/go/login`, `/kitchen/login`; platform at `/platform` |
| Role permissions are enforced by the server | Waiter token gets 403 on `/api/dashboard`; kitchen token gets 403 when creating a customer; cashier cannot approve discounts or cancel invoices |
| Branch control | Branch manager and staff are limited to their branch; owner sees All branches |
| Multi-organisation | Self sign-up at `/register` with 3-step onboarding creates a new workspace with its own data |
| Full order-to-payment flow | API test suite and live checks cover order → kitchen ticket → bill → payment → stock → refund/cancel |
| 14 reports with CSV | Reports page lists 14 report types, each with Print and Export CSV |
| GST invoices | Invoice shows GSTIN, tax rate lines, totals, payment history, credit notes |
| Real money is not handled today | Integrations page states live gateways are disabled; sandbox payment is marked "No real money moves" |
| Demo ready to try | Public demo accounts for 11 roles with shared password `Demo@1234`; 14 days of sample history for 2 branches |

Do **not** say: "hundreds of restaurants use it", "processes crores in payments", "10x faster", "fully automated". We have no measured proof for such claims.

---

## 6. Demo story for the meeting (short version)

Use the detailed steps in [KAROBIX_COMPLETE_DEMO.md](KAROBIX_COMPLETE_DEMO.md).
For a business meeting, the 8-minute path is enough:

1. Owner dashboard — "this is your morning and your evening in one screen." (1 min)
2. Waiter on phone — free table, Chicken Biryani with Extra Raita and "less spicy", naan, chai, Send to kitchen. (2 min)
3. Kitchen — three station tickets from one order; accept, prepare, ready. (1.5 min)
4. Cashier — generate bill, show GST, record cash payment; stock goes down. (2 min)
5. Back on the owner dashboard — the new order and payment are there. (0.5 min)
6. One honest slide: payments simulated; live gateway, online ordering, backup automation are planned. (1 min)

---

## 7. Business model

### 7.1 What exists today

- KAROBIX is a working multi-tenant web application.
- The Settings → Plan tab shows plan cards for information only. **No billing provider is connected. No upgrade or subscription payment is processed in the app.**
- No real price list is fixed by the product. Any commercial price is a business decision for the KAROBIX team.

### 7.2 Possible commercial shape (for discussion, not built)

These are options to discuss. They are not implemented billing features.

| Option | Idea | Status |
|---|---|---|
| Monthly subscription per branch | Fixed fee per branch per month | Not built (plans are display only) |
| Setup and menu-loading fee | One-time service to load menu, staff and tables | Service decision, not in the app |
| Reseller margin | Partner sells and supports local restaurants | Business decision |
| Paid add-ons later | Live gateway setup, print agent, delivery connectors | Roadmap items |

### 7.3 Cost side to mention honestly

- Today the demo runs on a free host with sleep time, no backup and shared resources.
- A paid restaurant needs: a host with a persistent disk, backups, a domain, and later a payment gateway fee.
- State these as costs that exist. Do not give exact rupee amounts unless you have current quotes.

### 7.4 Pricing questions to ask the owner

- How much do billing mistakes and stock loss cost you in a month?
- What would you pay to stop them, and at what price does it feel easy to say yes?
- Do you pay per branch, per month, or per year?

Let the owner answer. Write the numbers down.

---

## 8. Feature honesty table (for the meeting)

| Area | Today | For the customer this means |
|---|---|---|
| Order, kitchen, billing, stock, reports | WORKING | Can be used in daily service |
| Counter payments (cash, UPI/card collected at counter) | WORKING | Staff record money they receive. No money moves through KAROBIX. |
| Online gateway payment | SANDBOX only | Shown as a simulator. Live collection needs setup and certification. |
| Offline waiter orders | WORKING (API tested) | Queues orders; test on your own phone before relying on it |
| Printing | Browser print | Works with any printer through the browser; silent thermal printing is planned |
| Online ordering, WhatsApp/SMS, accounting sync, AI insights | PLANNED | Not in this build. Do not promise them as present. |
| Backup | Operator task today | Must be set up before serious use |

---

## 9. Roadmap (priority order)

1. Database backup and restore.
2. One live payment gateway (Razorpay, Cashfree or PayU) with certification and webhook tests.
3. Silent thermal print agent.
4. Split bill by seat or item.
5. Branch-specific menu prices screen.
6. WhatsApp/SMS bill and offer messages.
7. Online ordering connectors (own website, then delivery partners).
8. Accounting export (Tally, Zoho).
9. Automated browser tests and CSP header.
10. Android app wrapper for KAROBIX Go.

Say clearly: the roadmap is a plan, not a promise of dates.

---

## 10. Risks and honest answers

| Likely question | Honest answer |
|---|---|
| "Do you take real payments today?" | No. Counter payments are records. Gateway payments are sandbox simulation only. Live gateway is the next major step. |
| "Is my data safe?" | Passwords are hashed with Argon2id, sessions are HttpOnly cookies, permissions and branch checks are done on the server, and the audit log records actions. But the free host does not back up data, so a paid host with backups is needed for real business. |
| "What if the internet goes down?" | The waiter app can queue new orders locally. Billing needs the server. Keep a paper fallback for long outages. |
| "Can I use it on my phone?" | Yes, through the browser. KAROBIX Go can be installed to the home screen. No Play Store app yet. |
| "Can I run two branches?" | Yes. Each branch has its own tables, devices, staff, invoices and stock; the owner sees all branches and can transfer stock. |
| "Can I change the menu myself?" | Yes. Products, prices, GST, sizes, extras, stations and availability are in the Menu page. |
| "Who can give discounts?" | Cashier requests; manager or owner approves. |
| "Can it replace my accountant?" | No. It gives a Tax Report and CSV exports for 14 reports. Accounting sync is planned. |
| "What happens if a staff member leaves?" | Reset their password (signs out their sessions) or remove access. Every action stays in the audit log. |
| "Is there any AI?" | Not in this build. Analytics shows charts, tables and reports. AI insights are planned. |

---

## 11. Pilot offer (suggested, not a built feature)

Offer a small, time-boxed pilot instead of a big contract:

1. Pick one branch.
2. Load the real menu, tables and staff into a fresh workspace (use `/register` → onboarding, or do it together).
3. Run one week in parallel with the current method for dinner service only.
4. Check at the end: billing errors, kitchen ticket time, stock difference on 5 key ingredients, staff comfort.
5. Decide: continue to a paid plan on a backed-up host, or stop.

The pilot is a business arrangement. Nothing in the app enforces it.

---

## 12. Pitch scripts

### 30-second pitch (elevator)

> "KAROBIX is a restaurant POS and kitchen system that runs in a browser. Waiters order on a phone, the kitchen sees tickets by station, the cashier makes a GST bill and records payment, and the owner sees sales and stock on one dashboard. It is live today with a demo you can try in any browser. We are looking for a few restaurants to run a one-week pilot."

### 2-minute pitch (owner)

> "Let me ask you: in a busy dinner hour, how do you know which table is waiting for the bill, and how much stock you used tonight?
>
> KAROBIX answers both from the data already created by your staff. The waiter taps the table and sends the order. The kitchen gets one ticket per station. The chef marks it ready. The cashier generates a bill with GST, records the cash or UPI payment received at the counter, and stock goes down from the recipe. Discounts and refunds need manager approval, so the counter is in control.
>
> You open the dashboard and see today's sales, payments pending, busy tables, low stock, best-selling dishes and branch comparison. There are 14 reports, ready for your accountant.
>
> I will be clear about the limits: online card and UPI collection is a test simulator today, not real money. Online ordering apps and WhatsApp are not connected yet. What works is the daily operation from order to payment to stock to reports.
>
> Would you like to try the live demo for a week with your own menu at one branch?"

### 5-minute pitch (investor / partner)

> "KAROBIX is a multi-tenant restaurant operating system built as one web service: Bun server, React web app, SQLite database, Docker deployment.
>
> The product is live. It covers waiter ordering with an offline queue, a kitchen display with per-station tickets, billing with GST and discount approval, counter payment records, stock with recipes and a full stock ledger, suppliers and purchase orders, customers and loyalty, staff roles with server-enforced permissions, 14 reports with CSV, analytics and an audit log. A new restaurant can sign up and onboard itself in three steps.
>
> The wedge is small restaurants and small groups in India who still run on paper and WhatsApp. What is working today is the operating loop. What is not yet built is live payment collection (the gateway flow is currently a simulator), automated backups, silent printing, delivery platform connectors and accounting sync. The roadmap starts with backups and one live gateway.
>
> Today there is no subscription billing in the product. Plan cards are informational. Our task now is to validate the pilot with real restaurants, measure the value, and then connect billing.
>
> I can show the full flow in 8 minutes and answer questions on the technology, the security model and the roadmap."

---

## 13. One-page leave-behind (text to copy)

**KAROBIX — Every order, every ticket, every bill, in one place.**

- **Waiter (KAROBIX Go, phone):** table status, order with sizes and extras, send to kitchen, request bill, offline queue.
- **Kitchen (KAROBIX Kitchen):** one ticket per station, status flow, timer, browser print.
- **Cashier (Billing):** GST bill, discount approval, counter payments, sandbox gateway simulator, refunds with approval, reconciliation.
- **Owner (Control):** live dashboard, 14 reports with CSV, analytics, inventory with recipes and ledger, suppliers, customers and loyalty, staff roles, multi-branch, audit log.
- **Ready to try:** `https://karobix.prod.page` — demo accounts in [KAROBIX_DEMO_GUIDE.md](KAROBIX_DEMO_GUIDE.md) (public demo password only).
- **Today's limits:** no live online payment collection, no delivery app connectors, no WhatsApp/SMS, browser printing only, free host may sleep, no automatic backup.
- **Next step:** a one-week pilot at one branch with your real menu.

---

## 14. Do and do not list for presenters

Do:

- Show the live app, not only slides.
- Use the exact screen names from the app.
- State the status of payments clearly at least twice.
- Ask the guest which problem hurts most.
- Agree one next step with a date.

Do not:

- Quote customer counts, revenue or funding numbers that are not verified.
- Say "live payments" or "real UPI collection" for the sandbox.
- Promise delivery app, WhatsApp or Tally connections now.
- Press "Reset demo data" on a shared demo.
- Show real gateway keys or any secret on screen.

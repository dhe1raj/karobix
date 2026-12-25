# KAROBIX Demo Checklist

Print this page or keep it open on a second screen during the demo.
Tick each box as you go.

---

## 1. Before the demo (the day before / 10 minutes before)

- [ ] The live address opens: `https://karobix.prod.page`
- [ ] The free host can sleep after about 30 minutes idle. Open the site 5 minutes before the demo so it wakes.
- [ ] Owner login works: `owner@demo.onepos.app` / `Demo@1234`
- [ ] The login page shows "Demo mode — sample accounts"
- [ ] You have a **second browser window** ready in private / incognito mode (for waiter and kitchen logins)
- [ ] You know which table is **free** in Hyderabad (check Tables page). Write it here: `T____`
- [ ] You have the demo account list in front of you:
  - Owner: `owner@demo.onepos.app`
  - Manager: `manager@demo.onepos.app`
  - Cashier: `cashier@demo.onepos.app`
  - Waiter: `waiter1@demo.onepos.app`
  - Kitchen: `kitchen1@demo.onepos.app`
  - Inventory: `inventory@demo.onepos.app`
  - All passwords: `Demo@1234`
- [ ] The screen is readable for viewers (zoom in once or twice)
- [ ] You know the demo data is shared. **Do not press "Reset demo data"** unless this is a separate demo copy
- [ ] You have the 15-minute script open: [KAROBIX_COMPLETE_DEMO.md](KAROBIX_COMPLETE_DEMO.md)

## 2. Opening line (30 seconds)

- [ ] Say what KAROBIX is: restaurant POS + kitchen system in a browser, for waiter, kitchen, cashier and owner
- [ ] Say the demo is live and uses sample data

## 3. During the demo

| Done | Step | Screen / action | Check |
|---|---|---|---|
| [ ] | 1 | `/login` as owner | Ops, Finance, Supply chain, People, Insights, Workspace visible |
| [ ] | 2 | Overview dashboard | Today's cards, "Right now on the floor", Refresh works |
| [ ] | 3 | Menu | Variants and add-ons shown on a product (e.g. Chicken Biryani); Add product window opens |
| [ ] | 4 | Tables | Plan from Step 4 is free in Hyderabad |
| [ ] | 5 | Go: take order | Table picked, dishes, add-ons, note, guests, SEND TO KITCHEN, success screen |
| [ ] | 6 | Kitchen | New tickets appear in about 3 s; one per station; Accept → Start preparing → Mark ready |
| [ ] | 7 | Billing | Waiter taps Request bill; cashier clicks Generate bill; invoice opens as FINALIZED |
| [ ] | 8 | Payment | Use full balance due; Cash; Record payment; status PAID; Paid in full banner |
| [ ] | 9 | Inventory | Stock on hand, Adjust stock, Stock ledger row, Recipes tab |
| [ ] | 10 | Customers / Employees | Customer detail with visits and loyalty; Roles & permissions window |
| [ ] | 11 | Reports / Analytics | Export CSV from Daily Sales; Last 30 days; Branch comparison |
| [ ] | 12 | Overview again | Refresh; new order and payment appear in recent lists |

## 4. Optional extras (use only if time allows)

- [ ] Discount approval: cashier requests 10%, manager approves in Billing → Needs approval
- [ ] Sandbox payment: UPI → Simulated gateway → Start sandbox payment → PENDING → Simulate success
- [ ] Payments page tabs: Payments, Refunds & approvals, Reconciliation & settlements
- [ ] Refund: request as cashier, approve as manager, credit note shown on invoice
- [ ] Invoice cancel: needs a reason of 3+ characters, creates a credit note
- [ ] Suppliers page: PO-00001 RECEIVED, PO-00002 ORDERED
- [ ] Activity log: `/audit` shows the actions from the demo
- [ ] New sign-up page `/register` and onboarding steps (show screens only; do not create data on the shared demo)

## 5. Things to say honestly

- [ ] "No real money moves here. Counter payments are records. Gateway payments are sandbox simulation."
- [ ] "Live gateways (Razorpay, Cashfree, PayU) are listed but disabled in this build."
- [ ] "Online ordering, WhatsApp/SMS and accounting sync are planned, not included."
- [ ] "Printing uses the browser. Silent thermal printing needs a print agent, not included."
- [ ] "KAROBIX Go can queue orders offline; this was tested at the API level, not on a physical phone in a dead zone."
- [ ] "The free host puts the demo to sleep after idle time. The first page load can be slow."
- [ ] "Do not use the seeded demo passwords in a real restaurant."

## 6. If something goes wrong

| Problem | What to do |
|---|---|
| Page is slow or shows an error on first load | Wait 10–20 s and refresh. The free host is waking up. |
| Login rejected | Check the email and password. Use the demo buttons on `/login`. |
| Kitchen board shows no new ticket | Confirm the waiter order showed "Order sent to kitchen". Click Refresh on the board. |
| Order not under Billing → Bill requests | Look under **Open orders** instead, or tap Request bill again in Go. |
| Table is not free | Pick another free table from the Tables page. |
| Second window logs out the first | Use a private/incognito window for the second role. |
| Payment button says "Start sandbox payment" | Method is UPI/Card and "Simulated gateway" is selected. Switch to "Collected at counter" or Cash for a counter record. |
| CSV did not download | Check the browser download bar or allow downloads for the site. |

## 7. After the demo

- [ ] Sign out from the demo accounts in both windows
- [ ] Do **not** reset demo data unless you own a separate demo deployment
- [ ] Send the follow-up: demo link `https://karobix.prod.page`, account list, and the next step (pilot, menu loading, question call)
- [ ] Write down the questions asked and the features the guest wanted most
- [ ] If a feature was missing, reply honestly and point to the roadmap in [KAROBIX_FAQ.md](KAROBIX_FAQ.md)

---

## Related guides (upgrade)

- [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md) — full user manual including Smart Import, Document Centre, white-glove onboarding and Help Centre
- [KAROBIX_OCR_GUIDE.md](KAROBIX_OCR_GUIDE.md) — Smart Import Centre and OCR
- [KAROBIX_ONBOARDING_PLAYBOOK.md](KAROBIX_ONBOARDING_PLAYBOOK.md) — white-glove onboarding and launch checklist
- [KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md](KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md) — implementation specialist role and access rules
- [KAROBIX_DOCUMENT_SECURITY.md](KAROBIX_DOCUMENT_SECURITY.md) — document storage, retention and audit

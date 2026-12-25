# KAROBIX Architecture

How KAROBIX is built, explained for non-programmers, with simple diagrams.
This describes the KAROBIX application architecture, updated for the SQLite + Supabase PostgreSQL/Storage foundation. Earlier sections describe the single-SQLite deployment; see the 2026-12-24 notes in sections 2, 9, 11 and 12 for the current cloud-ready architecture. No live Supabase deployment or production cutover has been made yet.

---

## 1. The one-paragraph version

KAROBIX is one web service. A server program (written in TypeScript and run on Bun) serves the web pages and the API. The pages are built with React and run in the staff browser. All data is saved in one SQLite database file. The live host runs the service in a Docker container and keeps the database in a folder named `/data`. Staff open the pages in a normal browser; nothing extra is installed on the counter PC.

## 2. The parts (in simple words)

| Part | What it is | What it does |
|---|---|---|
| Web app (front end) | React 18, Vite, Tailwind CSS, TypeScript | Draws the screens: dashboard, menu, tables, Go, Kitchen, billing, reports |
| Server (back end) | Bun runtime with the Hono web framework | Answers API requests, runs business rules, checks login and permissions |
| Database | **SQLite** (local fallback, `data/onepos.db`) or **Supabase PostgreSQL** via server-only `DATABASE_URL` (Postgres.js) | Stores all records: organisations, branches, users, menu, tables, orders, invoices, payments, stock, reports source data. Default driver remains SQLite until explicit development cutover. |
| Private file storage | Local `data/uploads` (development) or **Supabase Storage** private bucket | Stores documents, import originals, receipts and invoices. Server-side access only; metadata in PostgreSQL. |
| Charts | Recharts | Line, bar and pie charts on dashboard and analytics |
| Phone app | KAROBIX Go as a Progressive Web App (PWA) | Waiter screens, offline cache and order queue |
| Host | Existing hosting is separate from Supabase; `render.yaml` blueprint and root `Dockerfile` are available | Persistent restaurant data should use external Supabase PostgreSQL/Storage, not ephemeral host disk. Render Free is development/staging only. |
| Source and deploy | Git repository `dhe1raj/karobix` (local uncommitted migration work not yet pushed) | Holds the code. No deployment or production traffic switch was performed. |

Money rule: all amounts are stored as whole **paise** (₹1 = 100 paise). No floating-point rupees, so totals do not drift.

Time rule: dates shown to staff use IST (India Standard Time). The server stores timestamps in UTC.

## 3. Diagram 1 — Request path

```
  Staff browser (phone / tablet / PC)
        |
        |  HTTPS  GET / , GET /api/...
        v
  +----------------------------------------------------+
  |  blitz.cloud  (Docker container, port 3000)        |
  |                                                    |
  |  Bun + Hono server (server/index.ts)               |
  |   |- serves built web files (web/dist)             |
  |   |- /api/* route modules                          |
  |   |    auth, dashboard, menu, tables, orders,      |
  |   |    kitchen, billing, payments, customers,      |
  |   |    employees, inventory, suppliers, reports,   |
  |   |    analytics, expenses, branches, settings,    |
  |   |    audit, platform, webhooks                   |
  |   |- checks: session -> permission -> branch       |
  |   |           -> organisation                      |
  |   |- business services (billing, stock, loyalty)   |
  |   v                                                |
  |  SQLite file: /data/onepos.db   (WAL mode)         |
  +----------------------------------------------------+
```

What this means:

- The browser asks the server for data. The server decides what to send.
- The same server serves the pages and the API. The browser never talks to the database directly.
- Every API request passes four checks: Is the user signed in? Does the role have the permission? Is the record in the user's branch? Is the record in the user's organisation?

## 4. Diagram 2 — Sign-in and permission check

```
  POST /api/auth/login  (email + password)
        |
        v
  rate limit check -----> too many tries -> refuse
        |
        v
  origin check (foreign Origin header -> 403)
        |
        v
  find user by email -> verify Argon2id password hash
        |
        v
  create random session token -> store its HASH in sessions table (7 days)
        |
        v
  Set-Cookie: onepos_session=<token>; HttpOnly; SameSite=Lax; Secure; Path=/
        |
  Every later request:
        cookie -> hash -> session row -> user -> role -> permissions
        |
        +--> no session -----------> 401 "Please sign in"
        +--> missing permission ----> 403 "You do not have permission to do this"
        +--> other branch/org id ---> 404 Not found
        +--> allowed ---------------> route runs
```

Notes:

- Passwords are never stored in plain text. The server stores an Argon2id hash.
- The browser cannot read the session cookie from page scripts (HttpOnly). In production it is sent only over HTTPS (Secure).
- Login and write requests from another website origin are rejected (CSRF origin check).
- The interface hides menu items a role cannot use. The server check is the real guard.

## 5. Diagram 3 — Data model (main record groups)

```
  organisations (tenants)
     |
     +-- branches ---------------------------+-- tables / dining areas
     |      |                                +-- devices
     |      +-- invoices -- invoice_items --+-- payments -- refunds -- credit_notes
     |      |      |                        +-- orders -- order_items -- kitchen_tickets
     |      |      +-- customers -- loyalty_ledger
     |      |
     |      +-- stock (per ingredient) -- stock_movements (ledger)
     |      +-- purchase_orders -- goods_receipts
     |      +-- expenses
     |      +-- attendance / shifts
     |
     +-- users -- roles -- role_permissions -- user_branch scope
     +-- menu_categories / products / variants / addons / kitchen_stations / recipes
     +-- suppliers, ingredients, tax_rates, settings, audit_log, subscriptions
```

Rules:

- Nearly every record carries an organisation ID and most carry a branch ID. Queries filter by both.
- A user from one organisation cannot see another organisation's data. The API returns 404.
- Staff with a single branch scope see only their branch. The owner can see all branches.
- The audit log is append-only.

## 6. Diagram 4 — Billing and stock in one transaction path

```
  POST generate invoice (from order)
     |  read order items, product prices, GST rate per product
     |  apply service charge, discount (approved or pending)
     |  round to rupee, write invoice + items, status FINALIZED
     |  stock NOT changed yet
     v
  POST record payment  (or sandbox payment -> confirmed)
     |  inside a database transaction:
     |    - insert payment (mode COUNTER or SANDBOX)
     |    - update paid amount, invoice status (PAID / PARTIALLY_PAID)
     |    - if this is the FIRST confirmed payment:
     |         for each invoice item with a recipe:
     |             deduct ingredient stock (type: Sale deduction)
     |             write stock ledger rows
     |    - if customer linked: add loyalty points (ledger row)
     |    - write audit entry
     v
  Refund approved
     |    - insert refund + credit note
     |    - reverse stock in proportion
     |    - write ledger rows (Refund reversal)
     v
  Invoice cancelled (reason required)
          - credit note, reverse remaining stock (Sale reversal)
```

Why this matters: money records, stock records and loyalty records change together. A crash in the middle does not leave a half-updated bill, because SQLite applies the transaction fully or not at all.

## 7. Diagram 5 — Offline use on the waiter phone

```
  ONLINE                              OFFLINE (network lost)             BACK ONLINE
  ------                              ----------------------             -----------
  Browser loads Go app     --->       App shell from cache (service worker)
  Tables + menu cached in IndexedDB   Tables + menu from IndexedDB
  Order sent: POST /api/orders        User taps SAVE ORDER FOR SYNC
                                      Order saved in IndexedDB queue
                                      with clientUuid
                                      Banner: "Not yet in the kitchen"
                                                |
                                                v
                                      POST /api/orders/sync  --->  Server checks clientUuid:
                                                                   new -> create order
                                                                   seen -> return same order
                                                                   (no duplicates)
                                                                   Kitchen tickets appear
```

What is cached: the app shell (HTML, JS, CSS, icons), tables and menu.
What is queued: new orders only.
What is never done offline: marking a payment paid, adding a round to an existing order, approving anything.
Thin point to state honestly: the sync path is covered by server API tests. Full physical offline use in a real phone browser, and the install prompt, were not verified in this build.

## 8. Diagram 6 — Payments: what is real and what is simulated

```
                     +--------------------------- Invoice balance ---------------------------+
                     |                                                                        |
   Record payment    |  method = CASH           -> mode COUNTER   -> SUCCESS immediately     |
   (counter)         |  method = UPI/CARD/OTHER -> "Collected at counter" -> mode COUNTER    |
                     |                                                                        |
   Start sandbox     |  method = UPI/CARD       -> mode SANDBOX   -> PENDING                  |
   payment           |        then Simulate success -> SUCCESS                                 |
                     |        or  Simulate failure -> FAILED                                   |
                     |                                                                        |
   Live gateway      |  Razorpay / Cashfree / PayU -> DISABLED / SANDBOX_ONLY /               |
   (not enabled)     |  LIVE_AWAITING_CERTIFICATION -> no live checkout in this build         |
                     +------------------------------------------------------------------------+

   Webhook endpoints exist for the future:
     POST /api/webhooks/razorpay | /api/webhooks/cashfree | /api/webhooks/payu
     - verify signature with the gateway webhook secret
     - idempotent: the same event is applied once
     - completed SANDBOX payments are done only by the simulator, not by a webhook
```

Security points for payments:

- No card data is stored. Card details would stay on the gateway page in a live setup.
- Gateway keys and webhook secrets belong in server environment settings or the protected integration record. Keep real keys out of shared demo machines and code commits.

## 9. Diagram 7 — Target cloud architecture (implemented in code, live cutover pending)

```
  Browser (React/Vite/Tailwind)
        |  HTTPS /api/* (session cookie; never direct DB access)
        v
  Bun + Hono server (existing hosting)
        |-- DB_DRIVER=postgres (pending credentials) --> Postgres.js pool --> Supabase PostgreSQL (karobix-dev, development)
        |-- DB_DRIVER=sqlite   (default fallback)     --> data/onepos.db (untouched rollback source)
        |-- STORAGE_DRIVER=supabase                    --> private Supabase Storage bucket
        |-- STORAGE_DRIVER=local                       --> data/uploads (development)
```

Deployment facts as of 2026-12-24:

- `render.yaml` sets `DB_DRIVER=postgres`, `STORAGE_DRIVER=supabase`, `DEMO_MODE=false`, `ALLOW_DEMO_RESET=false`; secrets are supplied through the host dashboard. It was not deployed.
- Supabase `karobix-dev` (Mumbai) is a development project. Live apply, Storage checks and PostgreSQL integration tests are blocked until credentials are configured.
- Existing SQLite database and verified backups remain intact for rollback/comparison.
- Render Free sleeps and has free-tier limits; it is not a production host even with external PostgreSQL/Storage.
- Internal names kept for compatibility: database variable `ONEPOS_DB`, cookie `onepos_session`, local database `data/onepos.db`, IndexedDB store `onepos-go`, legacy demo emails `@demo.onepos.app`.

## 10. Security layers in plain words

| Layer | What it does | Status |
|---|---|---|
| Password hashing | Argon2id (Bun.password). Stored passwords cannot be read back. | Working |
| Session cookie | `onepos_session`, HttpOnly, SameSite=Lax, Secure in production, 7-day expiry, token stored hashed | Working |
| CSRF origin check | Blocks login/write requests that come from a foreign website | Working |
| Login rate limit | Slows repeated password guessing | Working |
| Permission check | Each API route needs a named permission | Working |
| Branch scope | Staff only see their branch data | Working |
| Tenant isolation | Other organisation's records return 404 | Working |
| Security headers | Standard protective response headers | Working |
| Webhook signatures | Verified when a live gateway is configured | Ready, unused until live |
| Audit log | Append-only record of actions | Working |
| Gateway secret encryption | AES-256-GCM at rest with server-only key; missing key fails safely | Implemented and tested |
| Database RLS | 76/76 PostgreSQL tables enabled; defence in depth only | Migrations validated on PostgreSQL engine; live Supabase apply pending |
| CSP header | Blocks injected scripts as an extra layer | Not yet included |
| Two-factor sign-in | Second login step | Not included |
| Automated browser tests | Click-through checks on every change | Not included (server API tests exist) |

## 11. Speed and size limits

- SQLite is fast for one local server; PostgreSQL with a bounded pool (default 5, `PG_POOL_MAX` 1–20) is the target for cloud/multi-tenant development.
- Screens poll the server: KAROBIX Kitchen every 3 seconds, KAROBIX Go about every 10 seconds. There are no WebSocket push connections.
- Reports are computed by SQL queries on the same database; indexes are defined in the PostgreSQL schema. Very large multi-year data will need measurement and possibly report caching.
- The frontend uses route-level lazy loading: entry JS 265.99 kB (gzip 80.43 kB); the chart chunk 409.54 kB (gzip 112.03 kB) loads only for dashboard/analytics; Go pages are separate small chunks.
- One shared PostgreSQL database serves many restaurants through `tenant_id` and branch checks; do not create one database per restaurant. RLS protects direct Data API access only; server checks are mandatory. Measure database size, Storage usage, egress, connections and query time before scaling plans.

## 12. What remains on the path to production

1. **Finish the live development cutover:** configure Supabase credentials, run `bun run migrate:pg`, apply the SQLite→PostgreSQL transfer, reconcile (`ok: true`), run `TEST_DATABASE_URL` integration tests, and test private Storage upload/download. See `KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md`.
2. **Move to an always-on host** (paid instance or small VPS) with HTTPS and persistent operations. Render Free is not production-grade even with external data.
3. **Backups and restore drills:** external `pg_dump`, private Storage export, encryption/offsite retention, tested restore. Supabase Free has limited recovery guarantees.
4. **Security hardening:** CSP, antivirus/content scanning for uploads, rotate any previously plaintext gateway secrets, review service-role key handling.
5. **Live payment gateway** with real credentials, certification and webhook tests (sandbox interface exists; no live collection claimed).
6. **Add monitoring and automated browser tests**; health check `/api/health` exists.
7. **Measure usage** (DB size, Storage, egress, connections, query latency) before choosing larger plans.

The application keeps tenant and branch isolation in server code, so one shared database can serve many restaurants safely only after the live cutover and tests above are completed.

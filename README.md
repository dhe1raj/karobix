# KAROBIX — Every Business. One Platform.

KAROBIX is a full-stack business operating system, delivered first for Indian restaurants: owner dashboard, central billing, the **KAROBIX Go** waiter app (mobile-first, installable PWA with an offline order queue), **KAROBIX Kitchen** display and KOT, sandbox payments, inventory with recipes, customers with loyalty, employees and attendance, suppliers and purchase orders, expenses, analytics, 14 reports, multiple branches, audit logs and tenant isolation.

**Product family:** KAROBIX Go (waiter and employee app), KAROBIX Dine, KAROBIX Control (owner/manager workspace), KAROBIX Kitchen (KDS), KAROBIX Insights; KAROBIX Retail and KAROBIX Business are shown as planned. KAROBIX is a product name; set the legal company name at build time with `VITE_LEGAL_NAME` (see `web/src/config.ts`). No trademark registration is claimed.

### KAROBIX palette

| Token | Value | Use |
| --- | --- | --- |
| Primary | `#E99652` | Primary buttons, active accents, focus rings, brand mark |
| Soft orange | `#FCE8D5` | Selected navigation item, soft chips, option badges |
| Background | `#FFF8F1` | App canvas |
| Surface | `#FFFFFF` | Cards, headers, sheets |
| Text | `#292521` | Headings and primary text (charcoal) |
| Secondary text | `#79716B` | Captions and helper text |
| Border | `#F0E2D5` | Dividers, card and input borders |
| Success | `#25845B` | Paid, ready, success states |
| Warning | `#D99536` | Pending, offline queue, warnings |
| Error | `#D34F4F` | Failures, dues, destructive actions |

Tokens live in `web/src/index.css` (`@theme`) and re-theme the existing Tailwind utility classes (`brand-*`, warm `slate-*`/`ink-*`, `emerald-*`, `amber-*`, `red-*`) across every screen. Named KAROBIX components (`KAROBIXButton`, `KAROBIXCard`, `KAROBIXHeader`, `KAROBIXNavigation`, `KAROBIXInput`, `KAROBIXModal`, `KAROBIXBottomSheet`, `KAROBIXTable`, `KAROBIXOrderCard`, `KAROBIXProductCard`, `KAROBIXMetricCard`, `KAROBIXStatusBadge`, `KAROBIXEmptyState`, `KAROBIXLoadingState`, `KAROBIXNotification`) are exported from `web/src/components/karobix.tsx` and built on the shared primitives in `web/src/components/ui.tsx`.

Internal identifiers are intentionally unchanged (for compatibility with existing data and deployment): env var `ONEPOS_DB`, cookie `onepos_session`, database file `data/onepos.db`, IndexedDB store `onepos-go`, legacy demo email addresses `@demo.onepos.app`, and the webhook header `x-onepos-signature`.

---

## 1. Quick start

Requirements: Bun 1.2+ (built with Bun 1.4.2). No other services are required.

```bash
bun install
bun run seed        # creates data/onepos.db with the demo restaurant (14 days of history)
bun run build       # builds the React frontend into dist/
bun run start       # serves API + built app on http://127.0.0.1:3000
```

Development with live reload:

```bash
bun run dev:api     # API on :3000
bun run dev:web     # Vite dev server, proxies /api to :3000
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` (dev) / `0.0.0.0` (production) | Bind address |
| `NODE_ENV` | — | Set to `production` on HTTPS hosting: binds `0.0.0.0`, sets `Secure` session cookies, blocks cross-origin API writes |
| `ONEPOS_DB` | `data/onepos.db` | SQLite database file (internal name kept for compatibility) |
| `DEMO_MODE` | on (`false` disables) | Seeds demo data on an empty DB and shows demo accounts / quick-fill buttons on sign-in pages |
| `RAZORPAY_WEBHOOK_SECRET` | — | Server-side webhook secret for Razorpay (optionally overridden per tenant in Integrations) |
| `VITE_BRAND_NAME` | `KAROBIX` | Build-time product name (`web/src/config.ts`) |
| `VITE_LEGAL_NAME` | — | Build-time legal entity name shown in footers instead of the generic product-name note |

Other scripts: `bun run typecheck`, `bun run test` (15 acceptance tests), `bun run reset` (drop and re-seed).

### Demo accounts (demo mode only)

Organisation: **Demo Restaurant · Hyderabad Main Branch · INR**. Every record is sample data. Shared password: `Demo@1234`.

| Role | Email |
| --- | --- |
| Owner (all branches) | `owner@demo.onepos.app` |
| Branch manager | `manager@demo.onepos.app` |
| Cashier | `cashier@demo.onepos.app` |
| Waiter (×4) | `waiter1@` … `waiter4@demo.onepos.app` |
| Kitchen (×2) | `kitchen1@`, `kitchen2@demo.onepos.app` |
| Inventory manager | `inventory@demo.onepos.app` |
| Platform administrator (separate org) | `platform@demo.onepos.app` |

Demo credentials are only shown while demo mode is on. They are never embedded in production bundles. Set `DEMO_MODE=false` and use `/register` to create real businesses.

---

## 2. Deploy online (GitHub + free hosting)

**Live now:** <https://karobix.prod.page> — GitHub repository: <https://github.com/dhe1raj/karobix> (branch `main`).

The live app runs on **blitz.cloud** (free plan, EU, HTTPS) from the public GitHub link and the root `Dockerfile`. The Dockerfile defaults already set `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=3000` and `ONEPOS_DB=/data/onepos.db`, so no dashboard environment variables are needed. `/data` is a kept folder: a customer created online was still there after **Restart**. This app was added by public git link, so a push does not redeploy by itself — open the app in `dashboard.blitz.cloud` and rebuild/update it, or connect GitHub for auto-deploy.

The repository is ready for GitHub and container hosting:

- `Dockerfile` builds the frontend and runs the Bun server on `PORT` (default 3000), bound to `0.0.0.0`, with SQLite at `/data/onepos.db` and `/data` declared as a volume (kept folder).
- `render.yaml` is a Render Blueprint (Docker runtime, free plan, health check `/api/health`).
- Health check: `GET /api/health` returns `{ "ok": true, ... }`.
- No build-time secrets are needed. `VITE_*` values are optional build arguments; the defaults are KAROBIX.

### Important: where the SQLite file lives

KAROBIX uses a local SQLite database file (`ONEPOS_DB`). A host must keep that folder between restarts and deploys:

| Host | Free plan and data | Notes |
| --- | --- | --- |
| **blitz.cloud** (recommended free option) | Free plan keeps folders (10 GB storage, 512 MB memory, no card). Dockerfile `VOLUME /data` becomes a kept folder. | GitHub deploy (new version on every push), HTTPS at `<name>.<yourname>.prod.page`, EU servers. Free apps sleep after 30 minutes without visitors; kept folders are not backed up on the free plan. |
| **Render** (Blueprint included) | Free web service is ephemeral: the database and demo data reset on every restart, deploy or spin-down. Free Postgres expires after 30 days. | For persistent data on Render, use a paid instance plus a persistent disk mounted at `/data` (the Dockerfile already writes to `/data`). |
| Any Docker host | Mount a volume at `/data`. | Works with AWS ECS, Fly.io with a volume, a VPS, etc. |

First boot creates the schema. With `DEMO_MODE=true`, it also seeds the demo restaurant and sample accounts. For a private deployment set `DEMO_MODE=false`, create the first business at `/register`, and make sure the `/data` folder is backed up (copy `/data/onepos.db` while the server is stopped, or use `sqlite3 .backup`).

### blitz.cloud (free, keeps `/data`)

1. Create an account at `dashboard.blitz.cloud` (email, GitHub or Google) and claim a free `.prod.page` address (for example `karobix` → `karobix.prod.page`).
2. Go to **Put an app online → Git** and paste the public repo link `https://github.com/dhe1raj/karobix` into *Search GitHub or paste a git link*, then press Enter (**Connect GitHub** is only needed for private repos and auto-deploy).
3. Pick the app name and address. The root `Dockerfile` is detected automatically and the app shows **Ready to go**. Optionally add environment variables `NODE_ENV=production`, `DEMO_MODE=true` (or `false`), `ONEPOS_DB=/data/onepos.db` — the Dockerfile already sets these defaults.
4. Press **Put it online** and wait for the build. `/data` is kept automatically from `VOLUME /data` (check the app's **Files** tab).
5. For a new version: push to GitHub, then use the app's **Restart / update** in blitz.cloud (or connect GitHub for auto-deploy on each push).

### Render (Blueprint)

1. Push this repository to GitHub.
2. In Render: **New → Blueprint**, pick the repository. Render reads `render.yaml` and creates the free Docker web service `karobix`.
3. Open the service URL. `DEMO_MODE=true` seeds the demo restaurant again whenever the free instance gets a fresh filesystem.
4. To persist data on Render: upgrade the instance to a paid plan, add a disk mounted at `/data`, and keep `ONEPOS_DB=/data/onepos.db`.

### Docker (local or any host)

```bash
docker build -t karobix .
docker run -p 3000:3000 -v karobix-data:/data -e DEMO_MODE=true karobix
```

---

## 3. Architecture

```
server/            Hono API (Bun) + bun:sqlite
  index.ts         app wiring, security headers, CSRF-style origin check, static + SPA fallback
  schema.sql       relational schema (60 tables, FKs, unique constraints, indexes)
  seed.ts          demo organisation seeder
  lib/             auth/RBAC, audit, money helpers, utilities
  services/        business logic (orders, kitchen, billing, payments, inventory, numbering)
  routes/          REST endpoints, one router per domain
web/               React 18 + Vite 6 + Tailwind v4 + react-router + recharts (built to dist/)
  src/lib/         api client, auth context, toast, IndexedDB offline queue, sync provider, formatters
  src/components/  design-system primitives (ui.tsx), KAROBIX components (karobix.tsx), Brand lockup
  src/layouts/     AdminLayout (desktop sidebar), GoLayout (mobile waiter shell)
  src/pages/       admin pages + go/ waiter pages + KitchenBoard + auth pages
  public/          manifest.webmanifest, sw.js (app-shell cache), logo/splash SVGs, PNG app icons (192/512/maskable/apple-touch/favicon)
data/              SQLite database (gitignored)
```

- **One server, one database.** The API and the built web app are served from the same origin. All apps (KAROBIX Control dashboard, billing counter, KAROBIX Kitchen, KAROBIX Go) share the same database and services.
- **Money** is stored and calculated as integer paise everywhere (`*_paise` columns). Tax rates are basis points (`*_bps`). UI converts to ₹ only for display.
- **Frontend and backend are separate**: the web app only talks to `/api/*`; every rule (permissions, branch scope, money rules, stock, state changes) is enforced on the server.
- **SQLite** with WAL, foreign keys ON, and `BEGIN IMMEDIATE` transactions for multi-step writes. Back up by copying `data/onepos.db` while the server is stopped (or use `.backup`).

---

## 4. Database structure (main tables)

All tenant-owned rows carry `tenant_id`; business rows also carry `branch_id` where relevant. Every query scopes by the session's tenant.

| Area | Tables |
| --- | --- |
| Organisation | `tenants`, `business_profiles`, `branches`, `devices`, `subscriptions`, `plans` |
| Users & access | `users`, `tenant_users`, `employees`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions`, `login_history` |
| Menu | `categories`, `products`, `product_variants`, `product_modifiers`, `kitchen_stations`, `product_station_mappings`, `menu_price_history` |
| Restaurant | `dining_areas`, `tables`, `reservations` |
| Orders & kitchen | `orders`, `order_items`, `order_status_history`, `kitchen_tickets`, `kitchen_ticket_items` |
| Billing | `invoices`, `invoice_items`, `tax_components`, `discounts`, `credit_notes` |
| Payments | `payments`, `payment_attempts`, `refunds`, `payment_reconciliations`, `webhook_events`, `payment_gateway_configs` |
| Inventory | `ingredients`, `recipes`, `recipe_items`, `stock_balances`, `stock_movements`, `suppliers`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items` |
| Customers | `customers`, `customer_visits`, `loyalty_transactions` |
| Operations | `expenses`, `attendance`, `shifts`, `notifications`, `audit_logs`, `business_events` |

Schema details are in `server/schema.sql`. Highlights:

- UUID text primary keys (`crypto.randomUUID()`), ISO-8601 UTC timestamps.
- Finalised financial records are never deleted: invoice cancellation creates `credit_notes` + reversal payments/refunds + stock reversals + audit entries; refunds are separate `refunds` rows with maker/approver separation.
- `order_items` and `kitchen_ticket_items` keep round numbers and ticket types (`NEW`, `ADDITION`, `MODIFICATION`, `CANCELLATION`) so original tickets are preserved.
- `stock_movements` is an append-only ledger (opening, purchase, sale deduction, reversal, wastage, adjustment, transfer in/out); `stock_balances` is the cached on-hand quantity updated in the same transaction.
- `audit_logs` (with `correlation_id`, `ip`, `metadata_json`) and `business_events` are append-only through the API; only the inventory stock movement ledger and audit views expose them.
- `webhook_events` has a unique `(provider, event_id)` constraint for idempotent webhook processing.
- Uniqueness: invoice numbers per tenant/branch, order numbers, `orders(tenant_id, client_uuid)` for idempotent order creation, table numbers per branch, category names per tenant, and more.

---

## 5. Application routes (frontend)

| Route | Purpose |
| --- | --- |
| `/login`, `/register`, `/onboarding` | Sign in, create a business, 3-step onboarding wizard (profile, branch, taxes) |
| `/platform` | Platform administrator overview (tenants, branches, invoices, GMV) |
| `/dashboard` | Owner dashboard: 8 live metric cards, hourly/daily/weekly/monthly sales, payment mix, top products, branch comparison, recent orders/transactions, employee performance, quick actions, guided demo panel, range + branch filters |
| `/orders` | All orders with filters, status history, cancel order/item (audited) |
| `/tables` | Floor plan by area, add/edit tables, reservations, table status |
| `/billing` | Cashier counter: bill requests, open orders, unpaid invoices, today's collection, approvals |
| `/invoices`, `/invoices/:id` | Invoice list and printable invoice, payments (counter or sandbox), simulate, refund, cancel |
| `/payments` | Payments, refunds (approve/reject), reconciliation |
| `/kitchen` → `/kitchen/board`, `/kitchen/login` | Full-screen KDS with station filter, 3-second refresh and print-only KOT |
| `/menu` | Categories, products, variants, modifiers, stations, availability, recipes |
| `/inventory` | Ingredients, stock ledger, adjustments, transfers, wastage, recipes |
| `/suppliers` | Suppliers, purchase orders, goods receipts (receive goods increases stock via ledger) |
| `/customers` | Customers, purchase history, loyalty ledger, consent flag, segments |
| `/employees`, `/attendance` | Staff accounts, roles, branch assignment, password reset, activity, attendance, shifts |
| `/expenses` | Expense records and categories |
| `/analytics` | Range analytics: trends, payment mix, product ranking, branch and employee comparison |
| `/reports` | 14 reports with date/branch filters, CSV export and print-to-PDF |
| `/branches` | Outlets, timings, invoice prefixes, registered devices |
| `/integrations` | Payment gateway configuration (sandbox/live), webhook details, simulator information |
| `/settings` | Business profile, billing & tax components, loyalty, plan, account/password, demo reset |
| `/audit` | Audit log and business events |
| `/go/login`, `/go/tables`, `/go/menu`, `/go/orders`, `/go/history`, `/go/profile` | KAROBIX Go waiter PWA (mobile-first, bottom navigation, shift chip, install prompt, offline queue) |

Navigation adapts to permissions: the sidebar is built from the user's permission list, and each route is guarded client-side — while the server independently rejects unauthorised API calls.

### API surface (selected)

- `POST /api/auth/register`, `/login`, `/logout`, `/switch`, `GET /api/auth/me`, `POST /api/auth/change-password`, `GET /api/demo/accounts`, `POST /api/demo/reset` (demo mode + owner only)
- `/api/onboarding`, `/api/organisation`, `/api/tax-components`, `/api/branches`, `/api/devices`, `/api/platform/overview`
- `/api/menu`, `/api/menu/bootstrap`, `/api/categories`, `/api/products`, `/api/products/:id/availability`, `/api/stations`, `/api/products/:id/recipe`
- `/api/tables`, `/api/areas`, `/api/reservations`
- `/api/orders`, `/api/orders/:id`, `/api/orders/:id/rounds`, `/api/orders/:id/request-bill`, `/api/orders/:id/cancel`, `/api/orders/:id/items/:itemId/cancel`, `/api/orders/sync`
- `/api/kitchen/board`, `/api/kitchen/tickets/:id`
- `/api/invoices`, `/api/invoices/:id`, `/api/invoices/:id/payments`, `POST /api/invoices/:id/cancel`, `/api/discounts/:id/approve|reject`, `/api/billing/summary`
- `/api/payments`, `/api/payments/:id`, `/api/payments/:id/simulate`, `/api/payments/:id/refunds`, `/api/refunds`, `/api/refunds/:id/approve|reject`, `/api/payments/reconciliation`, `POST /api/payments/reconciliations`, `/api/integrations/gateways`, `/api/webhooks/:provider`
- `/api/inventory`, `/api/ingredients`, `/api/inventory/adjustments`, `/api/inventory/transfers`, `/api/inventory/movements`, `/api/suppliers`, `/api/purchase-orders`, `PATCH /api/purchase-orders/:id/order|cancel`, `POST /api/purchase-orders/:id/receive`, `/api/goods-receipts`
- `/api/customers`, `/api/customers/:id`, `/api/customers/:id/loyalty`
- `/api/employees`, `/api/roles`, `/api/employees/:id/activity`, `/api/employees/:id/reset-password`, `/api/attendance`, `/api/shifts`, `/api/login-history`, `GET /api/go/shift` (read-only: today's shift and attendance for the signed-in employee; used by the KAROBIX Go header)
- `/api/expenses`
- `/api/dashboard`, `/api/reports`, `/api/reports/:type` (`?format=csv`), `/api/audit-logs`, `/api/business-events`, `/api/notifications`

Standard error shape: `{ "error": "message", "code": "CODE", "details": {...} }`. Every response carries `x-correlation-id`, which is also written to audit entries created by that request.

---

## 6. Authentication and permissions

- **Email + password** with Argon2id hashing via `Bun.password` (never reversible, never logged). Minimum 8 characters with letters and numbers.
- **Sessions**: random 256-bit tokens stored as SHA-256 hashes in `sessions` with expiry (7 days) and revocation on logout / password change. Delivered as an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when `NODE_ENV=production` over HTTPS).
- **CSRF defence**: state-changing `/api/*` requests with an `Origin` header must match the host; login is rate-limited per email + IP.
- **Security headers** on responses: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`, and an `x-correlation-id` header. A Content-Security-Policy is not configured yet (add one at the reverse proxy or in the app before a public launch).
- **RBAC**: `roles` (scope `platform`, `tenant`, or `branch`) ↔ `permissions` ↔ `user_roles` (per branch). Roles: platform admin; owner & company admin (tenant scope, all branches); branch manager, cashier, waiter, kitchen staff, inventory manager, accountant, auditor (branch scope, pinned to their branch). Owners/managers can switch between assigned roles when they hold more than one membership (`POST /api/auth/switch`).
- **Server-side enforcement**: every route declares required permission(s) via `perm(...)`; tenant scope always comes from the session, never from request input. Branch-scoped users are pinned to their branch; a `branchId` in the request is validated against the tenant. Waiters can only read their own orders. The owner and platform-admin roles cannot be assigned through employee management, and only owners or company administrators can assign company-wide roles or transfer staff between branches.
- **Tenant isolation**: every query includes `tenant_id = session.tenantId` (plus branch scope). Cross-tenant IDs return 404/403. Acceptance test 12 verifies this, including the owner of another organisation being unable to read this tenant's orders, invoices, customers or dashboard.
- **Audit**: logins (success and failure), invoice create/cancel, discounts (request/approve/reject), payments (success/failure/refund), stock movements, menu changes, permission/employee changes, order and KOT events — each with tenant, branch, user, event type, entity, metadata, IP and correlation ID. Append-only for business users.

Permission set (examples): `dashboard.view`, `orders.view|create|manage`, `tables.view|manage`, `billing.view|create|cancel`, `billing.discount.request|approve`, `kot.view|update|access`, `menu.view|manage`, `inventory.view|manage`, `suppliers.view|manage`, `customers.view|manage`, `employees.view|manage`, `attendance.view|manage`, `expenses.view|manage`, `payments.view|create|refund|refund.approve`, `analytics.view`, `reports.view`, `branches.view|manage`, `integrations.view|manage`, `settings.view|manage`, `audit.view`, `notifications.view`, `go.access`.

---

## 7. Order → kitchen → bill → payment workflow

1. Waiter signs in on **KAROBIX Go**, picks a free table, adds items (variants, add-ons, notes), reviews the estimated total and confirms.
2. `POST /api/orders` (or `/api/orders/sync` for queued offline orders) validates table availability, builds priced items with tax, creates the order and splits `kitchen_tickets` per station (Main Kitchen, Beverages, Desserts, Bakery) in one transaction. Each order carries a `clientUuid`; retries return the original order (`duplicate: true`).
3. Kitchen staff use `/kitchen/board` to move tickets **NEW → ACCEPTED → PREPARING → READY → SERVED**; item statuses and the waiter's order screen update by polling.
4. The waiter requests the bill → order status `BILL_REQUESTED`; the cashier sees it under bill requests, picks discount (above-limit discounts need manager approval), generates a `FINALIZED` invoice with the next sequential number for the branch's invoice prefix (e.g. `INV-HYD-00150`).
5. The cashier records a payment: counter cash, or counter UPI/Card reference (mode `COUNTER`), or **simulated gateway** (mode `SANDBOX`, PENDING until the simulator marks it success/failure). On first confirmation, recipe ingredients are deducted from stock via the ledger. Invoice becomes `PAID` or `PARTIALLY_PAID`; loyalty points are credited on full payment when a customer is attached.
6. Refunds (maker/checker: cashier requests, manager/owner approves) and invoice cancellations create credit notes, refund rows, payment reversals and proportional stock reversals, and mark the table free. Nothing is deleted.

---

## 8. Offline-first waiter app (KAROBIX Go)

- Installable PWA (`manifest.webmanifest`, `sw.js` service worker caching the app shell in production builds; API responses are never cached). The manifest sets name KAROBIX, theme `#E99652`, background `#FFF8F1`, and shortcuts to Go, Control and Kitchen. Icons: `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon-32.png`.
- No native Android APK/AAB is built or packaged. The mobile app is the installable PWA served by the same server.
- Menu bootstrap data and the floor plan are cached in IndexedDB (`onepos-go` → `cache`).
- Orders taken without a connection are stored in IndexedDB (`pendingOrders`) with a client UUID and shown as **unsynced** in the header chip, the Orders tab badge and the Profile screen. The app never claims a queued KOT reached the kitchen.
- When connectivity returns (or every 15 s while pending exist), `POST /api/orders/sync` sends queued orders in batches; per-order results remove successes from the queue, and failures stay with a readable reason (for example `TABLE_OCCUPIED`) plus a "remove from device" option. The same `clientUuid` guarantees no duplicates even if a response was lost.
- Payments are never marked as paid offline. Adding a round to an existing order requires connectivity (the cart is kept locally until then).
- **Install on Android (Chrome):** open the site → tap the three-dot menu → **Install app** or **Add to Home screen** → confirm. The in-app install banner (KAROBIX Go) can also trigger the browser prompt. **iOS Safari:** Share → *Add to Home Screen*. Open the installed app once while online so the app shell is cached.

---

## 9. Integrations

| Integration | Status |
| --- | --- |
| Payments — Razorpay, Cashfree, PayU | **Interface + sandbox simulator only.** No live provider SDK/checkout is built. Each gateway has a configuration record (mode, enabled, key ID, key secret, webhook secret) stored server-side and never returned to the browser; status is clearly shown as DISABLED / SANDBOX_ONLY / LIVE_AWAITING_CERTIFICATION. Sandbox payments are labelled SIMULATED everywhere. |
| Webhook receiver `POST /api/webhooks/:provider` | **Implemented and tested.** Verifies HMAC signatures server-side (Razorpay `X-Razorpay-Signature` hex; Cashfree `x-webhook-signature` base64 over timestamp+body; PayU `x-payu-signature` hex), rejects bad signatures with 400, stores events in `webhook_events` with a unique `(provider, event_id)` and processes duplicates idempotently. Only affects LIVE payments; without a configured secret events are refused. Sandbox payments are completed only by the simulator. |
| Database | SQLite file on the server (built-in, no external service). |
| Hosting / deployment | Not deployed. Runs locally or on any Bun-capable host. |
| Online ordering (Zomato/Swiggy), WhatsApp/SMS, accounting export, AI insights | **Not included.** Shown as planned only; no fake controls. Use report CSV exports in the meantime. |
| Printing | KOT and invoices print through the browser print dialog (Save as PDF works). Silent thermal/ESC-POS printing is not integrated. |

**Awaiting credentials / certification to go live with payments:** provider merchant onboarding and certification, test/live key ID + key secret, webhook secret, and implementing the hosted checkout flow for each provider. Until then KAROBIX must not be described as processing live payments, and it never holds merchant funds or stores card data.

---

## 10. Tests and checks performed

- `bun run test` (`bun test server/tests`) — **15 acceptance tests, 361 assertions, all passing** against an isolated temporary database. Coverage includes: onboarding/login, branch + staff + permissions, menu creation, waiter table selection and order submission, KOT appearance, kitchen status progression, invoice generation, counter and sandbox payments, duplicate-submission prevention, owner dashboard and report reconciliation, cross-tenant denial, refunds/cancellations with audit + stock reversal, webhook signature verification and idempotency, purchase-order receiving, reconciliation, settings, and demo reset gating.
- `bun run typecheck` (server and web TypeScript, strict) — passes.
- `bun run build` — passes (Vite production build; the only warning is the chart bundle size).
- KAROBIX browser checks (Chromium, production build served by `bun run start`, signed in as demo owner, waiter Arjun Kumar and kitchen Chef Suresh):
  - KAROBIX Go (`/go/login`, `/go/tables`, `/go/menu` with product options bottom sheet and cart sheet, `/go/orders` list and detail, `/go/history`, `/go/profile`) at 360×800 and 390×844 — no page-level horizontal scroll, console clean.
  - KAROBIX Control `/dashboard` at 390×844 and 1366×768; `/billing`, `/orders`, `/invoices`, `/menu`, `/inventory`, `/payments`, `/analytics`, `/settings` at 360×800 with the mobile header and bottom navigation — no page-level horizontal scroll; mobile card lists on Billing, Orders and Invoices; drawer branch selector on small screens.
  - KAROBIX Kitchen `/kitchen/board` at 390×844 and 768×1024; `/login` at 1366×768.
  - PWA assets served correctly: manifest, icons and service worker respond 200; the service worker caches only the app shell (never `/api/*`).
- KAROBIX transformation backup (pre-change database + source): `backup/pre-karobix-2026-12-22.tar.gz`.

Not verified in a real browser/device: true offline behaviour (service worker + IndexedDB queue while the network is physically off, and the browser install prompt), the exact 375×812 and 412×915 viewports (checked at 360, 390, 768 and 1366 instead), printing on paper/PDF, install on a real Android phone, and any live gateway flow (none exists). No APK/AAB was built.

---

## 11. Known limitations and next steps

KAROBIX transformation limits:

- Mobile is the primary target; inventory, attendance, payroll-adjacent and back-office screens remain denser on phones (tables fit the card and scroll internally where needed).
- The PWA needs a secure origin (HTTPS or `localhost`) for service-worker installation; install prompts are browser-controlled.

Existing platform limitations:

- This build is a single-process server with SQLite — appropriate for one outlet or a pilot; for scale move to PostgreSQL and a process-per-region deployment. The schema is relational and portable.
- Polling (10 s in GO, 3 s on KDS) is used instead of WebSockets.
- Live payment collection, online-ordering connectors, messaging and accounting sync are not implemented (interfaces/sandbox only).
- Branch-specific menu prices are supported by the schema (`products.branch_id`) but there is no UI to create branch-only products yet.
- Service charge applies to dine-in bills when enabled; split-bill support is partial (multiple payments per invoice are supported, but a formal split-by-seat UI is not built).
- Demo mode shows sample credentials by design; run with `DEMO_MODE=false` in any real deployment and change the seeded passwords.
- The frontend is one ~1.1 MB JS bundle (gzip ~290 kB) because charts and all pages are bundled together; route-level code splitting is an easy next optimisation.
- No automated UI end-to-end test suite is included; the 15 acceptance tests are API-level.

Suggested next steps: live provider checkout flow + certification, WebSocket/live updates, split-by-seat billing UI, branch-specific menus, deployment pipeline with managed PostgreSQL and object storage, automated browser tests, and a real backup schedule.

---

## 12. Security notes

- Passwords are hashed with Argon2id; no password is ever hardcoded outside the demo seeder (sample credentials come from the seed and are only displayed while demo mode is enabled). Rotate/remove demo users before production use.
- Secrets (gateway key/webhook secrets) are stored in the database for configuration only and are never serialised back to clients; provide webhook secrets through environment variables where possible.
- No card numbers, CVVs or card credentials are collected or stored anywhere.
- File uploads are not supported (product images are URLs); keep that in mind when adding upload features (validate type/size, store outside the web root).
- Security headers and the same-origin check are set in `server/index.ts`. When deploying behind a reverse proxy, terminate TLS there, add a Content-Security-Policy, and keep `NODE_ENV=production` so session cookies carry the `Secure` flag.

---

## 13. Continuing development

1. Read `server/services/*` for business rules before changing routes — routes stay thin and delegate to services.
2. Add a migration in `server/schema.sql` (or a versioned migration runner) plus a permission and role mapping in `server/seed.ts` (`PERMISSIONS`, `ROLE_PERMISSIONS`) if a new capability is introduced, then declare it on routes with `perm(...)`.
3. Add a page under `web/src/pages` and register it in `web/src/App.tsx` behind `<RequirePerm perm="...">`, and add a sidebar entry in `web/src/layouts/AdminLayout.tsx` only if the permission list allows it.
4. Extend `server/tests/acceptance.test.ts` (or add a new test file) — tests run against an isolated temporary DB.
5. Run `bun run typecheck`, `bun run test`, `bun run build` before shipping.
6. For a hosted deployment, push to GitHub; hosts with a persistent `/data` folder keep the SQLite database between deploys.

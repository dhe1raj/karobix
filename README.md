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

Requirements: Bun 1.2+ (built with Bun 1.4.2). Local development works with SQLite only; Supabase PostgreSQL and private Supabase Storage are optional cloud services configured by environment variables.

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
| `DB_DRIVER` | `sqlite` | `sqlite` (local fallback) or `postgres` (Supabase PostgreSQL). Cutover is explicit. |
| `ONEPOS_DB` | `data/onepos.db` | SQLite database file (internal name kept for compatibility) |
| `DATABASE_URL` | — | Server-only PostgreSQL connection string (Supabase Session Pooler recommended). Never expose to Vite/browser. |
| `PG_POOL_MAX` | `5` | Bounded PostgreSQL pool size (1–20). |
| `STORAGE_DRIVER` | `local` | `local` (`data/uploads`) or `supabase` (private bucket). |
| `SUPABASE_URL` | — | Supabase project URL (server-only). |
| `SUPABASE_SECRET_KEY` | — | **Preferred** server-only Supabase Secret API key (`sb_secret_...`) for Storage. Never expose to browser or use a `VITE_` name. |
| `SUPABASE_SERVICE_ROLE_KEY` | — | Optional legacy fallback only when `SUPABASE_SECRET_KEY` is not set. Never required when the preferred key is present. |
| `SUPABASE_STORAGE_BUCKET` | `karobix-documents` | Private Storage bucket name. |
| `PAYMENT_SECRETS_ENCRYPTION_KEY` | — | Required to encrypt gateway secrets at rest with AES-256-GCM. Exact format: 64 hexadecimal characters (32 bytes) or 44-character standard base64 (32 bytes, ending with `=`). |
| `DEMO_MODE` | on (`false` disables) | Seeds demo data on an empty DB and shows demo accounts / quick-fill buttons on sign-in pages. Set `false` for public deployments. |
| `ALLOW_DEMO_RESET` | `false` | Reset endpoint stays disabled unless this is `true`, `DEMO_MODE=true`, `NODE_ENV` is not `production`, and the caller is a platform admin. |
| `RAZORPAY_WEBHOOK_SECRET` | — | Server-side webhook secret for Razorpay (optionally overridden per tenant in Integrations) |
| `VITE_BRAND_NAME` | `KAROBIX` | Build-time product name (`web/src/config.ts`) |
| `VITE_LEGAL_NAME` | — | Build-time legal entity name shown in footers instead of the generic product-name note |

Other scripts: `bun run typecheck`, `bun run test` (all server tests), `bun run reset` (SQLite drop and re-seed only), `bun run migrate` (SQLite migrations with backup), `bun run migrate:pg` (PostgreSQL migrations), `bun run migrate:pg-data` (SQLite→PostgreSQL transfer), `bun run migrate:payment-secrets` (encrypt legacy plaintext gateway secrets).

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

## 2. Deployment and cloud databases

**Development status:** Supabase PostgreSQL and Supabase Storage support is implemented in code, but live cloud apply and deployment have **not** been performed because server credentials are not configured. `karobix-dev` is a development database only. No production readiness is claimed.

The repository is ready for container hosting:

- `Dockerfile` builds the frontend and runs the Bun server on `PORT` (default 3000). It can use SQLite on a mounted volume for local development, or external Supabase PostgreSQL/Storage with no persistent local data dependency.
- `render.yaml` is a Render Blueprint (Docker runtime, free plan, health check `/api/health`) that sets `DB_DRIVER=postgres`, `STORAGE_DRIVER=supabase`, `DEMO_MODE=false`, `ALLOW_DEMO_RESET=false`. Configure the secret environment variables in the host dashboard. **Render Free sleeps and is suitable for development/staging only, not production.**
- Health check: `GET /api/health` returns `{ "ok": true, ... }`.
- No build-time secrets are needed. `VITE_*` values are optional build arguments; the defaults are KAROBIX.

### Database and storage options

| Mode | Configuration | Notes |
| --- | --- | --- |
| Local SQLite (default) | `DB_DRIVER=sqlite`, `ONEPOS_DB=data/onepos.db`, `STORAGE_DRIVER=local` | Simple local development/rollback. A host must keep the database and uploads folder between restarts and deploys. |
| Supabase PostgreSQL + Storage (development cloud) | `DB_DRIVER=postgres`, `DATABASE_URL=...`, `STORAGE_DRIVER=supabase`, `SUPABASE_URL=...`, `SUPABASE_SECRET_KEY=...` (or legacy `SUPABASE_SERVICE_ROLE_KEY` fallback), `PAYMENT_SECRETS_ENCRYPTION_KEY=...` | Persistent restaurant data lives in Supabase PostgreSQL and private Storage, not on the app host filesystem. Use one Supabase server key, never both required. Render Free is still not production-grade. |

### Render (Blueprint)

1. Push this repository to GitHub.
2. In Render: **New → Blueprint**, pick the repository. Render reads `render.yaml` and creates the free Docker web service `karobix`.
3. Add server-side environment variables in the Render dashboard: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (preferred, `sb_secret_...`; legacy `SUPABASE_SERVICE_ROLE_KEY` is optional fallback only), `PAYMENT_SECRETS_ENCRYPTION_KEY` (plus optional `SUPABASE_STORAGE_BUCKET`). Use the Supabase Session Pooler connection string for `DATABASE_URL`.
4. Run the data migration/cutover steps in `KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md` before expecting persistent data. Do not enable demo reset on a public deployment.

### Docker (local or any host)

```bash
# SQLite local development
docker build -t karobix .
docker run -p 3000:3000 -v karobix-data:/data -e DEMO_MODE=true karobix

# External Supabase PostgreSQL + Storage (pass secrets through a protected env file, never commit)
docker run -p 3000:3000 --env-file .env.production karobix
```

See `KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md`, `KAROBIX_SUPABASE_MIGRATION_PLAN.md` and `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md`.

---

## 3. Architecture

```
server/            Hono API (Bun)
  index.ts         app wiring, security headers, CSRF-style origin check, static + SPA fallback
  schema.sql       SQLite relational schema (76 tables, FKs, unique constraints, indexes)
  db.ts            database adapter switch (DB_DRIVER sqlite|postgres)
  db/              SQLite adapter, Postgres.js adapter, types and versioned PostgreSQL migrations
  seed.ts          demo organisation seeder
  lib/             auth/RBAC, audit, crypto (AES-256-GCM secrets), tax engine, storage, money helpers
  services/        business logic (orders, kitchen, billing, payments, inventory, numbering)
  routes/          REST endpoints, one router per domain
scripts/           migration runners, payment-secret encryption, SQLite→PostgreSQL transfer
web/               React 18 + Vite 6 + Tailwind v4 + react-router + recharts (built to dist/)
  src/lib/         api client, auth context, toast, IndexedDB offline queue, sync provider, formatters
  src/components/  design-system primitives (ui.tsx), KAROBIX components (karobix.tsx), Brand lockup
  src/layouts/     AdminLayout (desktop sidebar), GoLayout (mobile waiter shell)
  src/pages/       admin pages + go/ waiter pages + KitchenBoard + auth pages (route-level lazy loading)
  public/          manifest.webmanifest, sw.js (app-shell cache), logo/splash SVGs, PNG app icons (192/512/maskable/apple-touch/favicon)
data/              SQLite database and local dev uploads (gitignored)
backup/            verified SQLite backups (never delete; do not commit customer data)
```

- **One server, one application API.** The API and the built web app are served from the same origin. All apps (KAROBIX Control dashboard, billing counter, KAROBIX Kitchen, KAROBIX Go) share the same API, services and database.
- **Database portability:** SQLite stays available for local development/comparison/rollback, while `DB_DRIVER=postgres` uses Supabase PostgreSQL through Postgres.js. The default remains `sqlite` until an explicit development cutover. No direct browser database access.
- **Money** is stored and calculated as integer paise everywhere (`*_paise` columns). Tax rates are basis points (`*_bps`). Tax-inclusive and tax-exclusive prices are both supported; invoice final totals round to the nearest rupee with explicit `round_off_paise`. UI converts to ₹ only for display.
- **Frontend and backend are separate**: the web app only talks to `/api/*`; every rule (permissions, branch scope, money rules, stock, state changes) is enforced on the server.
- **Transactions:** SQLite uses WAL, foreign keys ON and `BEGIN IMMEDIATE`; PostgreSQL uses Postgres.js transactions with the same service boundaries. Backups: see `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md`.
- **Private files:** local provider stores under `data/uploads/<tenantId>/`; Supabase provider uses a private bucket with backend-mediated downloads/short-lived signed URLs.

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
| `/imports` | Smart Import Centre: 9 import types, file/OCR/paste, draft review, approve/reject, job history |
| `/documents` | Document Centre: private uploads, authenticated download, access history, retention purge |
| `/onboarding-tracker` | Owner white-glove onboarding tracker (standalone route; also in the sidebar) |
| `/implementation` | KAROBIX Implementation Specialist workspace (claim requests, sessions, setup, tasks, checklist) |
| `/help` | Help & Support centre: articles search, screen context help, full guides |
| `/invite/:token` | Public staff invitation page (set a password once, signs the employee in) |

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
- **Smart Import:** `GET /api/imports/types` (also returns OCR engine status), `GET/POST /api/imports`, `GET /api/imports/:id`, `PATCH /api/imports/:id/rows/:rowId`, `POST /api/imports/:id/reject-row|cancel|approve`
- **Documents:** `GET/POST /api/documents`, `GET /api/documents/:id`, `GET /api/documents/:id/download`, `POST /api/documents/:id/view`, `POST /api/documents/purge-expired`
- **Staff onboarding extras:** `POST /api/employees/:id/invite`, `GET /api/employees/invitations`, `PATCH /api/employees/bulk`; public `GET/POST /api/invites/:token`
- **White-glove onboarding (owner):** `POST /api/onboarding-requests`, `GET /api/onboarding-requests/mine`, `GET /api/onboarding-requests/:id`, `POST /api/onboarding-requests/:id/authorise|revoke|ready-for-launch|feedback|launch|cancel|documents`, `PATCH /api/onboarding-tasks/:id`, `POST /api/onboarding-tasks/:id/comment`, `POST /api/onboarding-approvals/:id/decide`
- **Implementation Specialist (`implementation.access`):** `GET /api/impl/overview`, `POST /api/impl/requests/:id/claim`, `GET /api/impl/assignments/:id`, `POST /api/impl/assignments/:id/session`, `POST /api/impl/sessions/:id/end`, `POST /api/impl/assignments/:id/organisation|approvals|documents|ready-for-launch|release`, `GET /api/impl/assignments/:id/setup`, `PATCH /api/impl/tasks/:id`, `POST /api/impl/tasks/:id/comment`, `PATCH /api/impl/assignments/:id/checklist/:key`
- **Help:** `GET /api/help/articles`, `GET /api/help/articles/:slug`, `GET /api/help/context/:key`

Standard error shape: `{ "error": "message", "code": "CODE", "details": {...} }`. Every response carries `x-correlation-id`, which is also written to audit entries created by that request.

---

## 6. Authentication and permissions

- **Email + password** with Argon2id hashing via `Bun.password` (never reversible, never logged). Minimum 8 characters with letters and numbers.
- **Sessions**: random 256-bit tokens stored as SHA-256 hashes in `sessions` with expiry (7 days) and revocation on logout / password change. Delivered as an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when `NODE_ENV=production` over HTTPS).
- **CSRF defence**: state-changing `/api/*` requests with an `Origin` header must match the host; login is rate-limited per email + IP.
- **Security headers** on responses: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`, `Permissions-Policy`, and an `x-correlation-id` header. App/demo responses include a Content-Security-Policy with a per-response nonce for server-injected JSON-LD; the static marketing build embeds a hashed meta Content-Security-Policy.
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
| Database | SQLite local fallback or **Supabase PostgreSQL** via server-only `DATABASE_URL` (Postgres.js). Cloud migration implemented; live apply pending credentials. |
| File storage | Local uploads for development or **Supabase Storage private bucket** via server-only service key. |
| Hosting / deployment | No deployment was performed for this migration. `render.yaml` is configured for external Supabase services but Render Free is development/staging only. |
| OCR / document parsing | Local Tesseract.js (`eng`) for images, Excel (`xlsx`), CSV, and PDF text (`unpdf`) on the server. Optional external OCR provider via server env `OCR_PROVIDER` + `OCR_API_KEY`. No fake OCR; draft review is mandatory. See `docs/KAROBIX_OCR_GUIDE.md`. |
| Online ordering (Zomato/Swiggy), WhatsApp/SMS, accounting export, AI insights | **Not included.** Shown as planned only; no fake controls. Use report CSV exports in the meantime. |
| Printing | KOT and invoices print through the browser print dialog (Save as PDF works). Silent thermal/ESC-POS printing is not integrated. |

**Awaiting credentials / certification to go live with payments:** provider merchant onboarding and certification, test/live key ID + key secret, webhook secret, and implementing the hosted checkout flow for each provider. Until then KAROBIX must not be described as processing live payments, and it never holds merchant funds or stores card data.

---

## 10. Tests and checks performed

Latest run (2026-12-24, local SQLite test databases):

- `bun run typecheck` (server and web TypeScript, strict) — **PASS**.
- `bun test server/tests` — **52 passed, 8 skipped, 0 failed**, 846 assertions across 5 files:
  - Existing `acceptance.test.ts` (15 tests) and `upgrade.test.ts` (20 tests): all pass (OCR/imports/documents/onboarding/help/migrations included).
  - New `security.test.ts` (17 tests, 138 assertions): tax inclusive/exclusive paise arithmetic, multi-rate/rounding, AES-256-GCM round trip/tamper/missing key, API encryption-at-rest and redaction, legacy plaintext migration + idempotency, fully refunded cancellation/audit trail, branch isolation for documents and refund approve/reject, view-only reconciliation denial, demo reset gating (anonymous/owner/confirmation/production/local success).
  - `postgres.integration.test.ts` (7 tests) and `supabase.storage.test.ts` (1 test) **skipped** because `TEST_DATABASE_URL`, `SUPABASE_URL`, a Supabase server key (`SUPABASE_SECRET_KEY` preferred, or legacy `SUPABASE_SERVICE_ROLE_KEY`) and opt-in test flags are not configured. They are not counted as passed. PostgreSQL tests are non-destructive by default; schema reset requires explicit opt-in on a dedicated test database.
- Config-only suite added after the full local run: `bun test server/tests/supabase-config.test.ts server/tests/supabase.storage.test.ts` — **13 passed, 1 skipped, 0 failed**, 75 assertions. Covers preferred/legacy key selection, Storage config resolution, invalid preferred key fail-safe, no key values in errors, and exact AES-256-GCM key encodings. No database or network connection.
- `bun run build` — **PASS**. Route-level lazy loading reduced the entry JS from 1,244.15 kB to **265.99 kB** (gzip 80.43 kB); CSS 70.68 kB (gzip 13.58 kB); chart chunk 409.54 kB (gzip 112.03 kB) loads only with dashboard/analytics; Go pages are separate chunks. Production `dist/` scan found no privileged variable names or `sb_secret_` values.
- PostgreSQL migrations validated on the PGlite PostgreSQL engine: 5 migrations, 76 tables, 123 FKs, 149 indexes, 76/76 RLS-enabled, 64 policies.
- SQLite→PostgreSQL preflight on PGlite: 2,938 rows inserted, 0 errors, 0 count mismatches, 30/30 sums matched.
- SQLite-to-PostgreSQL dry-run script passed; live Supabase apply is blocked (no `DATABASE_URL`).
- SQLite backup verified and restore-drilled (`backup/onepos.db.verified-2026-12-24T19-45-00Z.sqlite`).

Code-splitting smoke check (local production build on a temporary copy of the verified backup): `/go/login` loaded the lazy login chunk; signing in as waiter Arjun Kumar navigated to `/go/tables` and loaded `GoTablesPage` plus `/api/tables` (200) with tables rendered. The initial signed-out `/api/auth/me` 401 is expected; no page errors appeared. Other screens were not rechecked after splitting. Earlier prior-session checks covered other Go/Control/Kitchen screens at 360×800/390×844 and PWA assets. True offline behaviour on a physical device, paper printing, live payment gateways and an Android APK/AAB remain unverified.

Required migration reports: [KAROBIX_SUPABASE_MIGRATION_PLAN.md](KAROBIX_SUPABASE_MIGRATION_PLAN.md), [KAROBIX_SUPABASE_MIGRATION_REPORT.md](KAROBIX_SUPABASE_MIGRATION_REPORT.md), [KAROBIX_SECURITY_REMEDIATION_REPORT.md](KAROBIX_SECURITY_REMEDIATION_REPORT.md), [KAROBIX_DATABASE_SCHEMA_MAPPING.md](KAROBIX_DATABASE_SCHEMA_MAPPING.md), [KAROBIX_DATABASE_RECONCILIATION_REPORT.md](KAROBIX_DATABASE_RECONCILIATION_REPORT.md), [KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md](KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md), [KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md](KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md).

---

## 11. Known limitations and next steps

KAROBIX transformation limits:

- Mobile is the primary target; inventory, attendance, payroll-adjacent and back-office screens remain denser on phones (tables fit the card and scroll internally where needed).
- The PWA needs a secure origin (HTTPS or `localhost`) for service-worker installation; install prompts are browser-controlled.

Upgrade limitations (Smart Import, white-glove onboarding, Document Centre):

- PDF import reads the text layer only; scanned PDFs must be uploaded as images (OCR) or pasted as text. OCR is English only and one image per job.
- OCR accuracy depends on photo quality; low-confidence rows are flagged and must be reviewed.
- Notifications for white-glove requests, tasks and invitations are in-app only (no email/SMS/WhatsApp).
- Specialist accounts are seeded for the demo; there is no admin screen to create them yet. One assignment per request.
- Documents have size/type checks but no antivirus scanning, and no per-file encryption beyond host disk protection. Retention purge is manual.
- The upgrade UI (new pages and bulk toolbar) was built and typechecked, but not visually checked in a browser in this session.

Existing platform limitations:

- PostgreSQL/Supabase cloud migration is implemented in code but live apply, Storage operations and PostgreSQL integration tests are blocked until credentials are configured. RLS is defence in depth only; the backend service role bypasses RLS, so server-side authorization is mandatory.
- Supabase Free is a development tier: limited backup/recovery guarantees, possible inactivity pausing and usage limits. Render Free sleeps and is not a production host.
- Polling (10 s in GO, 3 s on KDS) is used instead of WebSockets.
- Live payment collection, online-ordering connectors, messaging and accounting sync are not implemented (interfaces/sandbox only).
- Branch-specific menu prices are supported by the schema (`products.branch_id`) but there is no UI to create branch-only products yet.
- Service charge applies to dine-in bills when enabled; split-bill support is partial (multiple payments per invoice are supported, but a formal split-by-seat UI is not built).
- Demo mode shows sample credentials by design; run with `DEMO_MODE=false` in any real deployment and change the seeded passwords.
- Frontend routes are now lazy-loaded (entry 265.99 kB; charts load only for dashboard/analytics). A local browser smoke check verified the lazy `/go/login` → `/go/tables` flow; other screens were not rechecked after splitting.
- No automated UI end-to-end test suite is included; tests are API-level (SQLite runtime + gated PostgreSQL integration tests).

Suggested next steps: configure `karobix-dev` credentials and finish the live development cutover checklist; run PostgreSQL integration and Storage tests; visually verify lazy-loaded Go/Control screens in a browser; live provider checkout flow + certification, WebSocket/live updates, split-by-seat billing UI, branch-specific menus, CSP, antivirus scanning, automated browser tests, email/WhatsApp notifications, and a tested backup/restore schedule.

---

## 12. Security notes

- Passwords are hashed with Argon2id; no password is ever hardcoded outside the demo seeder (sample credentials come from the seed and are only displayed while demo mode is enabled). Rotate/remove demo users before production use.
- Secrets (gateway key/webhook secrets) are encrypted at rest with AES-256-GCM (`enc:v1:`) using server-side `PAYMENT_SECRETS_ENCRYPTION_KEY`, never serialised back to clients or logged. Missing/invalid key fails safely. The key must be exactly 64 hexadecimal characters (32 bytes) or 44-character standard base64 (32 bytes, ending with `=`); use `randomBytes(32).toString("hex")` or `.toString("base64")`. Legacy plaintext rows migrate with `bun run migrate:payment-secrets`. Sandbox/live certification status is unchanged by encryption.
- Supabase privileged access uses `SUPABASE_SECRET_KEY` (`sb_secret_...`, preferred) or the optional legacy `SUPABASE_SERVICE_ROLE_KEY` fallback, only when the preferred key is absent. Only backend code reads these names. Never use `VITE_SUPABASE_SECRET_KEY`, `VITE_SUPABASE_SERVICE_ROLE_KEY` or `VITE_DATABASE_URL`. `.env` and `.env.*` are excluded from Git (`.env.example` is the safe template).
- No card numbers, CVVs or card credentials are collected or stored anywhere.
- File uploads: product images remain URLs. Documents and import files are validated (type, extension, size ≤ 10 MB), stored locally under `data/uploads/<tenantId>/` or in a **private** Supabase Storage bucket (`tenants/<tenantId>/<shared|branchId>/<random-name>`), served only through authenticated tenant/branch-scoped downloads or short-lived signed URLs, and logged. Public Storage buckets are refused. See `docs/KAROBIX_DOCUMENT_SECURITY.md`. Uploaded files are not virus-scanned.
- OCR provider keys (`OCR_API_KEY`), gateway secrets and session tokens stay server-side. Employee imports never read password, Aadhaar/PAN, bank, UPI or card columns; specialists never receive password hashes or financial/employee data without the owner's explicit time-limited flags.
- Security headers, the Content-Security-Policy and the same-origin check are set in `server/index.ts`. When deploying behind a reverse proxy, terminate TLS there and keep `NODE_ENV=production` so session cookies carry the `Secure` flag and HSTS is sent. For the static marketing slot, add HSTS/frame headers at the host or CDN if its panel supports response headers.

---

## 13. Continuing development

1. Read `server/services/*` for business rules before changing routes — routes stay thin and delegate to services. All database calls are awaited via `server/db.ts`; do not add driver-specific SQL in routes/services.
2. Add schema changes to **both** `server/schema.sql` (SQLite compatibility) and a new numbered PostgreSQL migration in `server/db/migrations/`. Never edit an applied migration. Add permissions/role mappings in `server/seed.ts` and declare them on routes with `perm(...)`.
3. Add a page under `web/src/pages`, register it as a lazy route in `web/src/App.tsx` behind `<RequirePerm perm="...">`, and add a sidebar entry in `web/src/layouts/AdminLayout.tsx` only if the permission list allows it.
4. Add tests under `server/tests/` using isolated temporary databases. PostgreSQL tests use `TEST_DATABASE_URL` and must never touch the main SQLite database.
5. Run `bun run typecheck`, `bun run test`, `bun run build` before shipping. Run PostgreSQL integration tests when `TEST_DATABASE_URL` is available.
6. Follow `KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md` for migrations, data transfer, Storage and rollback. Never deploy or switch production automatically.

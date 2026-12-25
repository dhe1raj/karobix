# KAROBIX — Final Launch Report

**Date:** 2026-12-25 (UTC)
**Repository:** https://github.com/dhe1raj/karobix — branch `main`
**Verified release code:** `d2193804f0dbed3b37afd0d5d125047d6f0921c1` (this is the commit deployed on `karobix.in`; local `main` and `origin/main` matched it at verification time)
**Reports commit:** these five final reports are added in the next commit on `main`, without force-push.
**Verification tools:** Bun 1.4.2, local Chromium preview panel, `curl`, Hostinger connector (read-only), Supabase dashboard facts recorded earlier in this launch cycle.

Companion reports:

- `KAROBIX_THREE_ENVIRONMENT_REPORT.md`
- `KAROBIX_THREE_WEBSITE_DEPLOYMENT_REPORT.md`
- `KAROBIX_PRODUCTION_SECURITY_REPORT.md`
- `KAROBIX_FIRST_FIVE_CLIENT_READINESS_REPORT.md`

## 1. Launch verdict — three separate statuses

| # | Launch surface | Verdict | What is actually true |
| --- | --- | --- | --- |
| 1 | Public marketing website — `https://karobix.in` | **LIVE — static site verified; lead capture NOT FUNCTIONAL** | The static React/Vite marketing site is deployed from `main` on Hostinger, serving all 13 routes, assets, images, robots, sitemap, canonical URLs and the `www` → apex redirect over HTTPS. The Contact and Book a Demo forms render and validate input, but `app.karobix.in` does not resolve yet, so submissions fail with “Cannot reach the server”. No enquiry is stored anywhere yet. |
| 2 | Safe interactive demo — `https://demo.karobix.in` | **NOT LIVE** | Not deployed; hostname does not resolve. `karobix-demo` does not exist and no demo credentials or storage exist. Demo isolation hardening exists in code and passes local tests only. |
| 3 | Commercial production application — `https://app.karobix.in` | **NOT READY** | Not deployed; hostname does not resolve. `karobix-prod` does not exist; no production database, Storage, secrets, platform administrator, backup arrangement or live workflow verification exists. Code-level tests pass; production operations are not verified. |

These statuses must not be merged. A live marketing site does not make the demo or production application live.

## 2. Required per-website launch facts

| Item | Website 1 — Marketing | Website 2 — Production application | Website 3 — Public demo |
| --- | --- | --- | --- |
| Exact URL | `https://karobix.in` | `https://app.karobix.in` (planned; unresolved) | `https://demo.karobix.in` (planned; unresolved) |
| Hosting website slot | Hostinger website **1 of 3**: `karobix.in`, type `nodejs` (static Vite build), root `/home/u239319076/domains/karobix.in/public_html` | **Not created / not assigned.** Needs a Hostinger website slot; only 1 of 3 is currently free | **Not created / not assigned.** Needs a second free slot; only 1 of 3 is currently free |
| Repository and branch | `dhe1raj/karobix`, `main`; deployed commit `d2193804` | `dhe1raj/karobix`, `main` | `dhe1raj/karobix`, `main` |
| Build configuration | Framework preset Vite; build Node 22.x; package manager bun; build `bun run build:marketing`; output `dist-marketing`; environment None | Planned: Hono preset, Bun runtime, build Node 22.x, package manager bun, build `bun run build`, entry `server/index.ts`, start `bun run start`, output blank | Planned: same as production application; same repository and build |
| Runtime configuration | Static CDN (`hcdn`) serving `dist-marketing`; Bun used for build | Planned: one Bun process using `@hono/node-server` on Hostinger-provided `PORT`; no WebSockets, no background worker | Planned: same, with `DEMO_MODE=true` and `NODE_ENV=production` to activate public-demo guards |
| Database environment | None (static site). Forms call the production API at `https://app.karobix.in/api/public/enquiries` and `/api/public/demo-requests` | Required: `karobix-prod` via `DB_DRIVER=postgres`, `DATABASE_URL` (production only) — **not provisioned** | Required: `karobix-demo` via `DB_DRIVER=postgres`, `DATABASE_URL` (demo only) — **not provisioned** |
| Storage environment | None | Required: `STORAGE_DRIVER=supabase`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, private bucket `karobix-documents` on `karobix-prod` — **not provisioned** | Required: separate `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, private bucket on `karobix-demo` — **not provisioned** |
| HTTPS verification | Verified: apex 200; `www.karobix.in` 301 → `https://karobix.in` (path and query preserved) | **Not verified** — hostname does not resolve; no site slot or certificate | **Not verified** — hostname does not resolve; no site slot or certificate |
| Health check | No API health route on the static site; homepage and all 13 routes return 200. Production API health `https://app.karobix.in/api/health` is unreachable | Planned `GET /api/health` → 200 with `ok:true`, `demoMode:false`, `publicDemo:false` — **not reachable** | Planned `GET /api/health` → 200 with `demoMode:true`, `publicDemo:true` — **not reachable** |
| Test results | Live verifier 0 failures; 13 routes, assets, robots, sitemap, images pass; 104/104 route × viewport checks pass; mobile menu pass; form validation pass, contact submit fails closed | Code checks pass (95 pass, 11 skip, 0 fail); no live application checks possible | Demo isolation tests pass locally (5 multi-site tests plus demo-reset security test); no live demo checks possible |

## 3. What was completed in this launch phase

1. **Separated static marketing deployment.** `karobix.in` now runs the Vite marketing build from the shared repository and `main` branch. Hostinger auto-deployed commit `d2193804` successfully. The application stays a single shared codebase with an environment-specific marketing build.
2. **Canonical URL alignment.** Static marketing route HTML, canonical tags, Open Graph URLs and sitemap entries use the trailing-slash URLs that Hostinger serves (`/about/`, `/product/`, etc.).
3. **`www` canonical redirect.** A `.htaccess` file was created in the live web root (`/domains/karobix.in/public_html/.htaccess`) because Hostinger’s domain settings do not offer a host-only `www` redirect without a subdomain/DNS change. Live verification confirms `http(s)://www.karobix.in/*` returns 301 to `https://karobix.in/*` with path and query preserved.
4. **Three-website code preparation.** Exact-origin CORS for `https://karobix.in` and `https://www.karobix.in` limited to `/api/public/*`; CSRF exception limited to those endpoints; public-demo hardening; marketing site URL handling; Hono Node adapter; queued file imports; CSP with per-response nonce; and checklist evidence requirement are in `main`.
5. **Account, slot and DNS inspection.** Hostinger Premium is active with 3 website slots, 2 currently used and 1 free. DNS nameservers and all email records (MX, SPF, DKIM, DMARC, autodiscover, autoconfig) are unchanged. No new hosting, VPS, domain or paid Supabase plan was purchased.
6. **Environment inspection.** Only `karobix-dev` exists. Supabase Free allows 2 active projects per organisation; `karobix-dev` uses 1. Two more projects (`karobix-demo`, `karobix-prod`) are needed, so the Free allowance is one project short. No project was created, deleted or upgraded.
7. **Full verification of the current code.** Typecheck, backend tests, both builds, secret scan, live marketing checks, responsive checks and form behaviour checks were executed (details below).

## 4. Verification results (actually executed)

### 4.1 Code checks — current code at `d219380`

| Check | Command | Actual result |
| --- | --- | --- |
| Typecheck | `bun run typecheck` | **PASS**, exit 0 (server and web TypeScript) |
| Backend tests | `bun test server/tests` | **95 pass, 11 skip, 0 fail**; 106 tests across 9 files; 1,677 `expect()` calls; 21.28 s. The 11 skipped tests are opt-in PostgreSQL integration tests (10) and a live Supabase Storage test (1) that require test env flags. |
| Refund regression tests | Included in the backend run above (`server/tests/refund.regression.test.ts`) | **10 pass, 0 fail** (sequence, over-refund, concurrency, idempotency, branch/tenant permissions, failed refunds, cancellation, audit trail) |
| PostgreSQL integration (earlier run) | `TEST_DATABASE_URL` = `karobix-dev` development database with opt-in flags | **9 pass, 0 fail, 270 assertions**, ~211 s, recorded in `KAROBIX_PARTIAL_REFUND_REMEDIATION_REPORT.md` (2026-12-25). Not re-run in the final backend run above because `TEST_DATABASE_URL` was not set; no PostgreSQL tests ran against any production or demo project. |
| Frontend tests | No frontend unit/E2E suite exists in `package.json` | **Not run — suite absent.** Frontend was checked through builds and live browser probe (below). |
| Marketing build | `bun run build:marketing` | **PASS**, exit 0, Vite 6.4.6, 7.97 s; entry JS 270.62 kB (81.91 kB gzip), CSS 87.59 kB (16.41 kB gzip) |
| Application build | `bun run build` | **PASS**, exit 0, Vite 6.4.6, 8.19 s; entry JS 270.59 kB (81.90 kB gzip), chart chunk 409.54 kB (112.03 kB gzip) |
| Secret scan | `bun tmp/secret-scan.mjs` | **PASS**, 0 findings; `tracked_files=269`, `scanned_text_files=211`, `env_secret_values_checked=3`; no secret values printed |

### 4.2 Live marketing website checks — `https://karobix.in`

Command `bun tmp/verify-marketing-live.mjs` exited **0** with `FAILURES=0`:

- All 13 public routes return **200**: `/`, `/about`, `/book-demo`, `/contact`, `/cookies`, `/faq`, `/features`, `/how-it-works`, `/privacy`, `/product`, `/resources`, `/solutions`, `/terms`.
- Each route has a trailing-slash canonical, JSON-LD with a CSP hash matching the response nonce policy, API base `https://app.karobix.in`, `robots=index`, and a meta Content-Security-Policy.
- `/about` returns **301 → `/about/`** (Hostinger trailing-slash behaviour); the canonical URLs match the final URLs.
- `robots.txt` returns 200 and points to `https://karobix.in/sitemap.xml`; `sitemap.xml` returns 200 with 13 URLs; manifest, logo, favicon, apple-touch-icon, OG image, hashed JS and CSS all return 200.
- All 11 image assets referenced across the 13 pages return 200 (`logo.svg`, `product/dashboard.webp`, `billing.webp`, `kitchen.webp`, `go-tables.webp`, `go-menu.webp`, `tables.webp`, `inventory.webp`, `reports.webp`, `smart-import.webp`, `branches.webp`).
- `https://www.karobix.in/` → **301** `https://karobix.in/`; `www.karobix.in/about/` → 301 `https://karobix.in/about/`; `www.karobix.in/about?x=1` → 301 `https://karobix.in/about?x=1`.
- Apex and `/about/` remain **200** after the redirect rule was deployed.

Headers observed on the static site: `Content-Security-Policy: upgrade-insecure-requests` from Hostinger and the page’s meta CSP. These response headers are **absent/null**: `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`. The application server sets them when `NODE_ENV=production`, but this static deployment cannot.

### 4.3 Browser, responsive and form checks — local Chromium, live site

- **Responsive probe:** 13 routes × 8 widths (`320, 360, 390, 430, 768, 1024, 1366, 1920`) = **104 checks, 0 failures**. Every page had no horizontal page overflow (`scrollWidth <= innerWidth`), an `h1`, and a canonical link.
- **Header/navigation:** desktop `Main navigation` visible at 1024, 1366 and 1920; hidden below with an “Open menu” button at 320–768. At 390×844, opening the menu showed all 10 links inside the viewport, no horizontal overflow, and the “Close menu” button restored the menu button.
- **Contact form** (`/contact/`, 390 px): rendered 7 visible fields + honeypot, `Send enquiry` button. Empty submit showed client-side validation for 6 required fields. A synthetic test submission was attempted; it failed with the visible message **“Cannot reach the server. Check your internet connection.”** and no success state was shown. No data was saved because `app.karobix.in` does not resolve.
- **Book a Demo form** (`/book-demo/`, 390 px): rendered name, business, phone, email, business type, branch count, preferred date, preferred time and optional message; empty submit showed the 5 required-field validation messages. No successful submission is possible while the API is offline.
- These forms are therefore **not functional end-to-end** and no enquiry/demo-request storage, audit log or platform-admin view has been verified live.

## 5. Exact blockers and owner approvals required

| # | Blocker | Exact action required | Why it cannot be done by the agent now |
| --- | --- | --- | --- |
| 1 | Supabase project allowance | Owner must choose one safe option: **(A)** approve a paid Supabase upgrade so the organisation can hold 3 active projects (Pro pricing was estimated at about US$25/month; confirm in the Supabase dashboard), or **(B)** create/approve a second Supabase organisation under the owner’s account and place one of the new projects there under Free terms. Then create `karobix-prod` and `karobix-demo` as separate projects (suggested region `ap-south-1`). | Free organisations allow 2 active projects; `karobix-dev` already uses 1, leaving 1 slot for 2 required projects. No Supabase management token/access exists in this session, and paid upgrades need explicit owner approval. Do not combine demo and production databases. |
| 2 | Production and demo Supabase credentials | Put the new `karobix-prod` and `karobix-demo` values directly into the matching Hostinger environment settings: `DATABASE_URL` (Session Pooler), `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and a newly generated `PAYMENT_SECRETS_ENCRYPTION_KEY` for each environment. Do not reuse `karobix-dev` values and do not paste secrets into chat or Git. | The projects do not exist; no credentials are available. |
| 3 | Hostinger website slots | Owner approval to remove the empty auto-created placeholder `dapper-silver-jay-58.hostingersite.com` (currently occupying website 2 of 3) so slots 2 and 3 can host `app.karobix.in` and `demo.karobix.in`. | Only 1 slot is free; 2 new Web Apps are needed. The placeholder was moved from `karobix.in` and not deleted; deletion needs explicit approval. |
| 4 | Production database setup | After `karobix-prod` exists: apply migrations `0001`–`0007` with `DB_DRIVER=postgres DATABASE_URL=<karobix-prod> bun run migrate:pg`; do not run `seed`, `reset` or `migrate:pg-data` against production; create the real platform administrator through an approved procedure; verify the private bucket and enable a tested backup process. | Production project does not exist. |
| 5 | Business and launch gates | Approve the backup/restore arrangement and retention; confirm legal/contact details (`PUBLIC_LEGAL_NAME`, contact fields are still unset); keep live payment gateway disabled unless separately approved and certified; complete production verification and first-five readiness gates in the companion reports. | These are owner/business decisions, not code changes. |

## 6. Not claimed / not verified

- `https://app.karobix.in` is **not live**; DNS does not resolve (`curl`: `Could not resolve host`), no Hostinger site record exists, no HTTPS certificate or health check exists, and no production workflow (registration, billing, payments, refunds, kitchen, waiter, inventory, reports, documents) has been run against production.
- `https://demo.karobix.in` is **not live**; DNS does not resolve, no demo project/storage exists, and live demo isolation, demo role access and denial of cross-tenant/platform access were not tested over HTTPS.
- Lead capture from `karobix.in` is **not operational**; no lead is stored in production PostgreSQL and no production platform-admin lead view exists to verify.
- Production backup/restore has **not** been verified. The 2026-12-24 drill proved a logical export and isolated PGlite + local temp-storage restore of `karobix-dev`; it did not restore into a live Supabase project.
- Live payment gateway processing is **not enabled**; only counter-recorded and sandbox-simulated payment/refund modes are verified. Do not claim live gateway processing.
- Kitchen polling (~3-second display refresh, ~10-second waiter polling) and OCR latency under Hostinger’s 120-second request limit were **not measured on Hostinger**; no app is deployed.
- No frontend unit/E2E test suite exists. No full responsive/keyboard sweep of all application screens was run in this launch phase. Marketing responsive checks are complete for the 13 public pages at the 8 requested widths.
- Combined Hostinger resource usage, application processes, database connections, startup and restart persistence on Hostinger were **not measured** because app/demo are not deployed. Only the static marketing site is running.
- Automatic emails, WhatsApp messages, antivirus scanning, scanned-PDF OCR, Indian-language OCR, and a one-click retry for failed import jobs are not implemented and are not claimed.

## 7. Git and release hygiene

- `origin/main` matched `d2193804f0dbed3b37afd0d5d125047d6f0921c1` before this reports commit; local working tree was clean.
- No force-push, branch deletion, Supabase project deletion, backup deletion or paid purchase was performed.
- `.env`, database backups, customer documents, temporary exports and build outputs are not committed; the secret scan found 0 findings.
- `.htaccess` is a manual hosting file (not in Git) and contains only the 5-line `www` redirect rule. Hostinger documentation says such a file persists across Git deploys unless the repository supplies its own `.htaccess`; the repository has none. Verify the redirect after any future deploy.

## 8. Route to launch (in order)

1. Owner resolves the Supabase project allowance (paid upgrade approval or second organisation), then creates `karobix-prod` and `karobix-demo` with separate credentials and private Storage.
2. Owner approves removal of the temporary Hostinger placeholder so two slots are free.
3. Configure and deploy `app.karobix.in` from `main` with the production env values; apply migrations `0001`–`0007`; verify `/api/health`, HTTPS, headers, cookies, migrations, private Storage, backup/restore, and a synthetic production test tenant.
4. Configure and deploy `demo.karobix.in` from the same `main` with `karobix-demo` and `DEMO_MODE=true`, `NODE_ENV=production`, `ALLOW_DEMO_RESET=false`; seed synthetic demo data only; verify demo roles and denial of cross-tenant, platform-admin and production access.
5. Verify live lead capture from `karobix.in` into production PostgreSQL and platform-admin-only access.
6. Complete the pre-onboarding gates in `KAROBIX_FIRST_FIVE_CLIENT_READINESS_REPORT.md` before onboarding any real restaurant.

Until steps 1–6 are complete, **only the public marketing website (static pages) is live**. The safe interactive demo is **not live** and commercial production is **not ready**.

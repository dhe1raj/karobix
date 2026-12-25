# KAROBIX — Three Website Deployment Report

**Date:** 2026-12-25 (UTC)
**Hosting:** Hostinger Premium Web Hosting, subscription `169q0tVenDZFM3eva` (active)
**Repository:** https://github.com/dhe1raj/karobix — branch `main`
**Verified release code:** `d2193804f0dbed3b37afd0d5d125047d6f0921c1` (marketing deployment matches; reports added in the next commit)

## 1. Deployment status — three separate statuses

| Website | URL | Status | Summary |
| --- | --- | --- | --- |
| 1 — Marketing | `https://karobix.in` | **LIVE** | Static marketing build deployed from `main` and verified. Lead capture is not functional until the production API exists. |
| 2 — Production app | `https://app.karobix.in` | **NOT DEPLOYED** | DNS unresolved; no website slot assigned; no production Supabase environment. |
| 3 — Public demo | `https://demo.karobix.in` | **NOT DEPLOYED** | DNS unresolved; no website slot assigned; no demo Supabase environment. |

## 2. Hostinger account state (connector read, 2026-12-25 ~08:11 UTC)

| Item | Verified state |
| --- | --- |
| Plan | Premium Web Hosting, subscription `169q0tVenDZFM3eva`, active; billing period annual; no additional hosting, VPS, domain or paid add-on purchased |
| Website limit | **3** websites |
| Website 1 | `karobix.in` — enabled, type `nodejs` (Web App), order `1010604762`, root `/home/u239319076/domains/karobix.in/public_html`, created 2026-12-25T07:49:49Z. Hosts the static marketing build. |
| Website 2 | `dapper-silver-jay-58.hostingersite.com` — enabled, type `other`, root `/home/u239319076/domains/dapper-silver-jay-58.hostingersite.com/public_html`, created 2026-12-25T06:27:03Z. This is the old auto-created placeholder moved off `karobix.in`; it is temporary and not deleted. |
| Website 3 | **Free.** Only one free slot remains, but two new Web Apps are required. |
| Resource limits | 1 CPU core, 2 GB RAM, 20 GB disk, 400,000 inodes, I/O 12,288 KB/s, 10 databases, 80 processes (NPROC), 40 entry processes; shared across all hosted websites |
| Observed resource usage | Hostinger dashboard displayed 13% resource usage for the marketing site; no combined measurement exists because app/demo are not deployed |
| DNS nameservers | `nova.dns-parking.com`, `cosmos.dns-parking.com` (unchanged) |
| DNS records | Apex ALIAS `karobix.in.cdn.hstgr.net`; `www` CNAME `www.karobix.in.cdn.hstgr.net`; MX `mx1.hostinger.com` (5), `mx2.hostinger.com` (10); SPF TXT `v=spf1 include:_spf.mail.hostinger.com ~all`; DMARC TXT `v=DMARC1; p=none`; DKIM CNAMEs `hostingermail-a/b/c._domainkey`; `autodiscover`/`autoconfig` CNAMEs. **All preserved; no DNS edits were made.** |
| `app.karobix.in` / `demo.karobix.in` DNS | No records exist; both hostnames return `curl: (6) Could not resolve host` |

## 3. Website 1 — `https://karobix.in` (Marketing)

### 3.1 Deployment facts

| Field | Value |
| --- | --- |
| Exact URL | `https://karobix.in` (also reachable via `www.karobix.in`, which redirects) |
| Hosting website slot | Hostinger website 1 of 3 — `karobix.in`, type `nodejs`, root `/home/u239319076/domains/karobix.in/public_html` |
| Repository and branch | `https://github.com/dhe1raj/karobix`, branch `main`; auto-deploy via Hostinger GitHub integration |
| Deployed release | `d2193804f0dbed3b37afd0d5d125047d6f0921c1` (“Align static marketing canonicals and sitemap with Hostinger trailing-slash URLs”); Hostinger last deployment confirmed `d2193804`, branch `main`, completed |
| Build configuration | Framework preset **Vite**; runtime **Bun**; build Node **22.x**; package manager **bun**; build command **`bun run build:marketing`**; output directory **`dist-marketing`**; environment variables **None** |
| Runtime configuration | Static files served by Hostinger CDN (`hcdn`); no server process for marketing. The build is a separate Vite mode from the same codebase (`vite.config.ts`, `--mode marketing`). |
| Database environment | **None.** Static site has no database or server secrets. |
| Storage environment | **None** |
| Public API target | `https://app.karobix.in` — default `VITE_API_BASE_URL` baked into marketing build; meta CSP `connect-src 'self' https://app.karobix.in` |
| Canonical URL | `https://karobix.in` with trailing-slash route canonicals (`/about/`, `/product/`, etc.) |
| `www` redirect | Manual `.htaccess` in `/domains/karobix.in/public_html/.htaccess` (`RewriteEngine On; RewriteCond %{HTTP_HOST} ^www\.karobix\.in$ [NC]; RewriteRule ^ https://karobix.in%{REQUEST_URI} [R=301,L,NE]`). Verified live: `/`, `/about/` and `/about?x=1` all return 301 to `https://karobix.in` with path/query preserved. |
| HTTPS verification | **PASS.** Valid HTTPS on apex and `www`; apex routes return 200; `www` 301 to apex; `/about` 301 to `/about/` |
| Health check | No application health endpoint. Homepage returns 200; all 13 routes and required assets return 200. `https://app.karobix.in/api/health` is unreachable (API not deployed). |

### 3.2 Live verification results

- `bun tmp/verify-marketing-live.mjs`: **exit 0, `FAILURES=0`**.
- **13/13 routes 200:** `/`, `/about`, `/book-demo`, `/contact`, `/cookies`, `/faq`, `/features`, `/how-it-works`, `/privacy`, `/product`, `/resources`, `/solutions`, `/terms`.
- Each route: trailing-slash canonical, JSON-LD hash valid under the nonce policy, `connect-src 'self' https://app.karobix.in`, `robots=index`, meta CSP present.
- **robots.txt** 200 with `Sitemap: https://karobix.in/sitemap.xml`; **sitemap.xml** 200 with 13 URLs from `https://karobix.in/` to `https://karobix.in/cookies/`.
- **Assets 200:** manifest, `logo.svg`, `favicon-32.png`, `apple-touch-icon.png`, `og/og-home.png`, hashed JS (`/assets/index-DSjRqAlU.js`) and CSS (`/assets/index-DfZVpHzj.css`) derived from the live homepage. All 11 images referenced across all pages return 200 (logo + 10 product WebP images).
- **Headers:** `Content-Security-Policy: upgrade-insecure-requests` from Hostinger plus the HTML meta CSP. Response headers `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` are absent (null).
- **Responsive (Chromium):** 13 routes × 8 widths (`320, 360, 390, 430, 768, 1024, 1366, 1920`) = **104 checks, 0 failures** (no horizontal overflow, `h1` and canonical present on every page). Desktop navigation visible at 1024/1366/1920; mobile menu button at 320–768. At 390 px the opened mobile menu showed all 10 links within the viewport and closed cleanly.
- **Forms:** Contact and Book a Demo render all fields and show validation errors on empty submit. A synthetic enquiry submit failed with **“Cannot reach the server. Check your internet connection.”** because `app.karobix.in` is unresolved. **No leads were saved; lead capture is not verified.**

### 3.3 Build evidence

- Local `bun run build:marketing`: PASS (Vite 6.4.6, 7.97 s); entry JS 270.62 kB (81.91 kB gzip), CSS 87.59 kB (16.41 kB gzip).
- Hostinger auto-deploy of `d219380` completed per the Hostinger UI; live assets match the new build.

## 4. Website 2 — `https://app.karobix.in` (Production application)

**Status: NOT DEPLOYED — blocked by missing production Supabase project and Hostinger website slot.**

| Field | Required configuration (not yet live) |
| --- | --- |
| Exact URL | `https://app.karobix.in` — currently unresolved (`Could not resolve host`) |
| Hosting website slot | **Not created.** Needs one Hostinger website slot; only 1 of 3 is free. Recommended: free the temporary placeholder slot and use two slots for app and demo. |
| Repository and branch | `https://github.com/dhe1raj/karobix`, branch `main` |
| Build configuration | Framework preset **Hono**; runtime **Bun**; build Node **22.x**; package manager **bun**; build `bun run build`; entry file `server/index.ts`; start `bun run start`; output directory blank; repository root `/` |
| Runtime configuration | One Bun process using `@hono/node-server`, binding Hostinger’s `PORT`; serves built `dist/` and API from the same origin; no WebSockets; no always-running background worker |
| Database environment | **`karobix-prod` required — not created.** Env names: `DB_DRIVER=postgres`, `DATABASE_URL` (production Session Pooler), `DEMO_MODE=false`, `ALLOW_DEMO_RESET=false`, `NODE_ENV=production`, `PUBLIC_SITE_URL=https://app.karobix.in`, `MARKETING_ALLOWED_ORIGINS=https://karobix.in,https://www.karobix.in` |
| Storage environment | **Requires `karobix-prod` private Storage — not created.** Env names: `STORAGE_DRIVER=supabase`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, optional `SUPABASE_STORAGE_BUCKET` (default `karobix-documents`, must remain private) |
| Encryption key | New production-only `PAYMENT_SECRETS_ENCRYPTION_KEY` (64 hex chars or 44-char standard base64). Do not reuse dev key. |
| HTTPS verification | **Not verified** — hostname does not resolve; no certificate or site |
| Health check | Planned `GET /api/health` → 200 `{ok:true, demoMode:false, publicDemo:false}`. Currently unreachable; no live health check possible. |
| Database setup before start | After the project exists: apply migrations `0001`–`0007` via `bun run migrate:pg`; do not seed/reset/import dev data; provision a real production platform administrator separately. |
| Tests | Code checks apply and pass (95 pass, 11 skip, 0 fail; builds pass). **No live production deployment tests were possible.** |

## 5. Website 3 — `https://demo.karobix.in` (Public interactive demo)

**Status: NOT DEPLOYED — blocked by missing demo Supabase project and Hostinger website slot.**

| Field | Required configuration (not yet live) |
| --- | --- |
| Exact URL | `https://demo.karobix.in` — currently unresolved (`Could not resolve host`) |
| Hosting website slot | **Not created.** Needs a second Hostinger website slot; only 1 of 3 is free. |
| Repository and branch | Same repository and `main` branch; same application build and runtime as Website 2 (no divergent codebase) |
| Build configuration | Hono preset; Bun runtime; build Node 22.x; package manager bun; build `bun run build`; entry `server/index.ts`; start `bun run start`; output blank |
| Runtime configuration | One Bun process; `NODE_ENV=production`, `DEMO_MODE=true`, `ALLOW_DEMO_RESET=false`, `PUBLIC_SITE_URL=https://demo.karobix.in`; polling-based kitchen and waiter UX; no WebSockets; no background worker |
| Database environment | **`karobix-demo` required — not created.** Separate `DATABASE_URL`; synthetic demo data only; never copy dev/prod/QA data. Public-demo guards activate only with `NODE_ENV=production` and `DEMO_MODE=true`. |
| Storage environment | **Separate demo private Storage — not created.** Env names: `STORAGE_DRIVER=supabase`, own `SUPABASE_URL`, own `SUPABASE_SECRET_KEY`, bucket `karobix-documents` (private) |
| Encryption key | New demo-only `PAYMENT_SECRETS_ENCRYPTION_KEY` |
| Demo restrictions | No real payments; no platform administrator credentials; registration, new organisations, invitations, password changes/resets, demo reset, `/api/platform/*` and `/api/impl/*` blocked; each demo tenant isolated on the server. Seed must exclude platform administrator and implementation-specialist accounts. |
| HTTPS verification | **Not verified** — hostname does not resolve |
| Health check | Planned `GET /api/health` → 200 with `demoMode:true, publicDemo:true`. Currently unreachable. |
| Tests | Local tests: 5 public-demo isolation tests pass plus demo-reset security test. **No live demo deployment, demo flows, or cross-tenant denial tests over HTTPS were possible.** |

## 6. Hostinger limits and compatibility

| Hostinger limit (Node.js Web App) | KAROBIX compatibility | Verified / not verified |
| --- | --- | --- |
| 120-second request limit | Normal API traffic is short. Uploaded file imports return 202 `UPLOADED` immediately and OCR/extraction runs in explicit `POST /api/imports/:id/process` with a processing lease and 150 s stale reclaim; uploads are not blocked by OCR. Single OCR/excel/PDF processing request must still finish under 120 s; row cap 1,000. | **Not measured on Hostinger.** No live OCR or large import timing test. If an image exceeds the limit, external OCR or an async redesign would be needed; no VPS purchased. |
| No inbound WebSockets | Kitchen Display uses ~3-second HTTP polling; KAROBIX Go uses ~10-second polling and retries queued sync every 15 s. No WebSocket/SSE server code. | **Not measured through Hostinger proxy.** |
| No always-running background workers | No background worker/cron. Import processing is claim-based via HTTP; rate limits are in-memory and reset on restart/deploy. | Compatible by code inspection; live restart persistence not tested. |
| One process per Web App | App uses one Bun process, `process.env.PORT`, no Redis/Docker/custom ports. | Planned; not deployed. |
| Shared resources (1 CPU, 2 GB RAM, 80 processes, 40 entry processes) | Static marketing site runs with low usage (dashboard showed 13%). App/demo combined usage must be measured after deployment. | **Combined usage, memory, CPU, DB connections, startup and restart behaviour are not measured.** |

## 7. Exact deployment blockers and owner approvals

1. **Hostinger slot approval:** approve deletion/removal of the empty temporary placeholder `dapper-silver-jay-58.hostingersite.com` so website slots 2 and 3 are free for `app.karobix.in` and `demo.karobix.in`. No deletion has been done. No additional hosting purchase is needed once the placeholder is removed.
2. **Supabase capacity approval:** approve a paid upgrade or a second organisation (see `KAROBIX_THREE_ENVIRONMENT_REPORT.md`) so `karobix-prod` and `karobix-demo` can both be separate projects. No paid action was taken.
3. **Production and demo env values:** set the required env names directly in each Hostinger Web App after project creation. Do not use `karobix-dev` values, SQLite, local storage or shared buckets.
4. **Migrations and admin:** apply `0001`–`0007` to `karobix-prod`; provision the real platform administrator; enable and test production backups.
5. **Post-deploy verification:** verify HTTPS and headers on both hosts, `/api/health`, live login/roles/tenant isolation, demo restrictions, lead capture from `karobix.in`, kitchen polling, restart persistence, OCR timing and combined resource usage. These are required before any production readiness claim.

## 8. Not verified (do not claim)

- `app.karobix.in` and `demo.karobix.in` are not live; their DNS does not resolve, no certificates exist, and no Hostinger site records exist for them.
- No production or demo Hostinger deployment, health check, restart check, resource measurement, polling measurement or OCR timing was run.
- Lead capture from `karobix.in` is not functional; the API is unreachable.
- Email DNS records and nameservers are preserved as shown by the connector read; no DNS write was performed.
- The `.htaccess` redirect is currently verified live on `karobix.in`; it is a manual hosting file outside Git and should be rechecked after future deployments.

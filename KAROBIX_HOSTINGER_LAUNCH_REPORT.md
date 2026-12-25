# KAROBIX Hostinger Launch Report

Status date: 2026-12-25 (UTC)
Overall status: **NOT DEPLOYED — blocked until a separate production Supabase project and its server-side secrets exist.**

This report records the verified Hostinger state and the exact production configuration to use in the Hostinger Node.js Web App form. No deployment, DNS edit, email change, paid purchase, or production secret was created by this work.

## 1. Hostinger verification

| Check | Verified result |
| --- | --- |
| Hosting plan | **Premium Web Hosting** subscription `169q0tVenDZFM3eva` is **active**, annual billing, created 2026-12-25, next billing 2027-12-11. Order `1010604762` (`hostinger_premium_v8`) is active. |
| Domain | **karobix.in** is active, expires 2027-12-25. |
| Websites | One existing website record for `karobix.in`: enabled, order `1010604762`, root `/home/u239319076/domains/karobix.in/public_html`, setup completed 2026-12-25 06:27:37 UTC, type `other`. Current public root shows a **“Coming soon”** placeholder. No Node.js app, build settings, deployment, or GitHub connection exists yet. |
| Plan website limit | 3 websites. Only 1 is used. Use the existing `karobix.in` slot for the single combined marketing + application deployment. Do not add separate `www`, demo, or app websites yet. |
| Resource limits | 1 CPU core, 2 GB RAM, 20 GB disk, 400,000 inodes, I/O 12,288 KB/s, 10 databases. Node.js process limit (NPROC) 80; entry processes 40. |
| Node.js Web Apps | **Available on Premium Web Hosting.** Each Web App uses one website slot. One long-running process per website. |
| Bun runtime | **Supported** on web and cloud plans and in Hostinger's API, CLI, and MCP. Builds install dependencies and run the build with the chosen Node version unless Bun is also selected as the package manager. |
| GitHub integration | **Available** through the Hostinger GitHub App during **Add Website → Push your code, we host it**. Not connected yet. Pushing to the connected branch auto-deploys. |
| Existing email DNS | Present and unchanged: MX `mx1.hostinger.com` (5) and `mx2.hostinger.com` (10); SPF TXT includes `_spf.mail.hostinger.com`; three DKIM CNAMEs (`hostingermail-a/b/c._domainkey`); DMARC TXT `v=DMARC1; p=none`; autodiscover and autoconfig CNAMEs. No DNS edits were made. |
| HTTPS | `https://karobix.in/` and `https://www.karobix.in/` both return HTTP 200 through Hostinger CDN (`hcdn`). A public `www` → apex canonical redirect is not configured yet. |
| Additional purchases | **None.** No VPS, extra hosting plan, domain, website builder, or paid Supabase plan was purchased. |

Hostinger limits that apply to the Node.js Web App:

- A request is stopped after **120 seconds**.
- **Inbound WebSockets are not supported.**
- **Always-running background workers are not supported.** They stop on restart or deploy.
- Custom ports, Docker, Redis, and extra Python services are not supported. The app must use the port Hostinger provides in `process.env.PORT`.
- Dependency installation and build each have a **15-minute** limit.

Sources: Hostinger Node.js build settings, Hono preset, GitHub deployments, environment variables, and Node.js limits documentation (docs.hostinger.com/node.js and hostinger.com/support, accessed 2026-12-25).

## 2. GitHub and code status

| Item | Value |
| --- | --- |
| Repository | `https://github.com/dhe1raj/karobix` |
| Branch | `main` |
| Previous release commit | `0bde867fb0ed5209709e2593baf6ba526b4eb1d8` |
| Hostinger compatibility commit | `7175a1ca0a724fa2d0090ef84c8f6bb0b578cc5e` — “Add Hostinger-compatible Hono server adapter” |
| Push | Fast-forward `0bde867..7175a1c` to `origin/main`; no force push. `git ls-remote origin refs/heads/main` matched `7175a1c…` before this report was added. |
| Working tree | Clean before this report was written. |

### Hono preset compatibility fix

Hostinger's Hono preset requires `hono` **and** `@hono/node-server`, and says a Bun runtime must still use the adapter entry. The repository previously used Bun's native default-export server (`Bun.serve` style), which Hostinger's Hono preset does not recognise.

Change made in commit `7175a1c`:

- Added dependency `@hono/node-server@2.2.0` (also updated `bun.lock`).
- `server/index.ts` now starts with `serve({ fetch: app.fetch, port, hostname })` from `@hono/node-server`.
- The Bun runtime is still required because the app uses Bun-specific APIs and a TypeScript entry file.
- `package.json` `start` script remains `bun run server/index.ts`.

No KAROBIX feature was removed or replaced.

### Security scan (before the code commit)

- Scanned 381 files: all tracked files, untracked non-ignored files, and all 116 files in `dist/`.
- Loaded the local `.env` in memory and checked for its actual values without printing them: **0 hits** for `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `PAYMENT_SECRETS_ENCRYPTION_KEY`, or the database password.
- Secret-pattern scan: **0 hits** (private key blocks, Supabase secret keys, GitHub/AWS/Google/Stripe/Razorpay/Slack tokens, Postgres URLs with credentials).
- Tracked sensitive files: **0**. Only `.env.example` is tracked; it has blank placeholders.
- Ignored and untracked: `.env`, `.env.*`, `data/` (including SQLite files), `backup/`, `tmp/`, `dist/`, `node_modules/`, and `package-lock.json`.
- Built frontend scan: **0** privileged environment variable names (`DATABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PAYMENT_SECRETS_ENCRYPTION_KEY`) and **0** `sb_secret_` strings.
- The local `.env` contains **`karobix-dev` development values only**. Never import or upload that file to Hostinger and never reuse those values in the production app.

## 3. Hostinger deployment form settings

Use these values for the existing `karobix.in` website. Do not use a template or WordPress.

| Field | Correct value | Notes |
| --- | --- | --- |
| Source | GitHub repository `https://github.com/dhe1raj/karobix` | Use the Hostinger GitHub App, not a generic Git copy. |
| Branch | `main` | Production branch. |
| Framework preset | **Hono** | Select Hono, not Vite or React. The repository now includes `@hono/node-server` so Hono is detected. |
| Root directory | `/` (or leave empty) | `package.json` is at the repository root. |
| Runtime | **Bun** | Required. Node.js cannot run the TypeScript entry and Bun APIs used by the app. |
| Build Node version | **22** | Local build uses Node 22.19.0. Harmless when package manager is Bun, but keep LTS 22. |
| Package manager | **bun** | Detected from the tracked `bun.lock` (lockfile version 2). Do not use npm with the ignored `package-lock.json`. |
| Build command / script | `build` — Hostinger runs `bun run build` | Actual script: `vite build`. It only builds and exits; it does not start the server. |
| Output directory | **Leave blank** | Hono is a server app and deploys the repository root. Vite still writes the frontend to `dist/`; the Bun server reads and serves `dist/` itself. Setting `dist` would conflict with the Hono preset. |
| Entry file | `server/index.ts` | Relative to the repository root. Do not accept `dist/index.js`; `.ts` entry requires the Bun runtime. |
| Start command | No separate Hostinger field; if asked, use `bun run start` | `package.json` `start` is `bun run server/index.ts`, the same entry file. Hostinger starts the entry file with Bun. |
| Health check | `GET /api/health` | No dedicated Hostinger field is documented. Use this path after deployment; it must return 200 with `{"ok":true,...,"demoMode":false}`. |
| Existing `karobix.in` site | Reuse/replace the existing placeholder site slot | If the form refuses because the domain is already added, remove the empty placeholder site in hPanel first; do not create a second site or touch DNS/email. |

Notes:

- `bun.lock` is the only lockfile tracked in Git. The local `package-lock.json` is ignored.
- The build serves the React/Vite marketing website and the Hono API from the same origin and the same process. Deploy one app only.
- Do not create separate subdomains (for example `app.karobix.in`) before measuring the Premium 3-website limit and actual traffic. The architecture supports one origin.

## 4. Environment variables

Hostinger reads the root `.env.example`, which produces the **22 detected keys** below. Hostinger injects variables into both build and runtime, but Vite exposes only `VITE_` variables to the browser. No build-time secret is needed.

Legend: **Required** = needed for a safe production start; **Optional** = has a safe default or disabled feature; **Build-time** = Vite build value; **Runtime** = server value.

| # | Variable | Class | Production action |
| --- | --- | --- | --- |
| 1 | `PORT` | Runtime, platform-managed | **Remove from Hostinger app environment.** Hostinger provides the port at runtime; the app already reads `process.env.PORT`. |
| 2 | `NODE_ENV` | **Required — runtime** | Set `production` (secure cookies, production host binding, CSRF checks). |
| 3 | `DB_DRIVER` | **Required — runtime** | Set `postgres`. Default would be SQLite. |
| 4 | `ONEPOS_DB` | Runtime, unused with Postgres | **Remove.** SQLite file path is irrelevant when `DB_DRIVER=postgres`. |
| 5 | `DATABASE_URL` | **Required — runtime secret** | Set the **production** Supabase Session Pooler connection string (port 5432). **Still required — production project not created.** Never use `karobix-dev`. |
| 6 | `STORAGE_DRIVER` | **Required — runtime** | Set `supabase`. Default would be local ephemeral disk. |
| 7 | `SUPABASE_URL` | **Required — runtime, server-side** | Set the **production** Supabase project URL. **Still required — production project not created.** |
| 8 | `SUPABASE_SECRET_KEY` | **Required — runtime secret** | Set the **production** Supabase Secret API key (starts with `sb_secret_`). Server-side only; never add a `VITE_` prefix. **Still required.** |
| 9 | `SUPABASE_STORAGE_BUCKET` | Optional — runtime | **Remove.** Defaults to `karobix-documents`; the app creates it as a private bucket when missing. |
| 10 | `PAYMENT_SECRETS_ENCRYPTION_KEY` | **Required — runtime secret** | Set a **new production** key: exactly 64 hex characters or 44-character standard base64 (32 bytes, ending with `=`). Do not reuse the development key. **Still required.** |
| 11 | `DEMO_MODE` | **Required — runtime** | Set `false`. Default/empty would enable demo mode. |
| 12 | `ALLOW_DEMO_RESET` | Optional — runtime safety | **Remove, or explicitly set `false`.** Never set `true`. Production mode also blocks demo reset. |
| 13 | `VITE_BRAND_NAME` | Optional — build-time | **Remove.** Default is `KAROBIX`. |
| 14 | `VITE_LEGAL_NAME` | Optional — build-time | **Remove until an approved legal name exists.** Empty fallback is generic product-name copy. |
| 15 | `PUBLIC_SITE_URL` | **Required — runtime** | Set `https://karobix.in` (no trailing slash). Used for canonical tags, Open Graph URLs, sitemap, and public site config. |
| 16 | `PUBLIC_LEGAL_NAME` | Optional — runtime | **Remove until approved.** No value was invented. |
| 17 | `PUBLIC_CONTACT_EMAIL` | Optional — runtime | **Remove until approved.** No value was invented. |
| 18 | `PUBLIC_CONTACT_PHONE` | Optional — runtime | **Remove until approved.** No value was invented. |
| 19 | `PUBLIC_CONTACT_ADDRESS` | Optional — runtime | **Remove until approved.** No value was invented. |
| 20 | `RAZORPAY_WEBHOOK_SECRET` | Optional — runtime | **Remove.** Live payment integration is disabled; no invented value. |
| 21 | `CASHFREE_WEBHOOK_SECRET` | Optional — runtime | **Remove.** Live payment integration is disabled; no invented value. |
| 22 | `PAYU_WEBHOOK_SECRET` | Optional — runtime | **Remove.** Live payment integration is disabled; no invented value. |

### Values to enter in Hostinger

Enter only these 9 required values, plus the optional safety flag if you want it explicit:

```text
NODE_ENV=production
DEMO_MODE=false
DB_DRIVER=postgres
STORAGE_DRIVER=supabase
PUBLIC_SITE_URL=https://karobix.in
ALLOW_DEMO_RESET=false
DATABASE_URL=<replace with production Supabase Session Pooler URL>
SUPABASE_URL=<replace with production Supabase project URL>
SUPABASE_SECRET_KEY=<replace with production Supabase secret key>
PAYMENT_SECRETS_ENCRYPTION_KEY=<replace with newly generated production key>
```

**Remove these 12 keys from the Hostinger environment list rather than filling invented values:**

`PORT`, `ONEPOS_DB`, `SUPABASE_STORAGE_BUCKET`, `VITE_BRAND_NAME`, `VITE_LEGAL_NAME`, `PUBLIC_LEGAL_NAME`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_CONTACT_PHONE`, `PUBLIC_CONTACT_ADDRESS`, `RAZORPAY_WEBHOOK_SECRET`, `CASHFREE_WEBHOOK_SECRET`, `PAYU_WEBHOOK_SECRET`.

**Still required before deployment:** the four production-only values `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `PAYMENT_SECRETS_ENCRYPTION_KEY`. All other required values are non-secret and known above. No production secret has been set yet because the production Supabase project does not exist.

### Code-referenced variables not detected by Hostinger

These are not in the 22 detected keys and must **not** be added for this deployment: `HOST` (production default `0.0.0.0`), `PG_POOL_MAX` (default 5), `KAROBIX_UPLOAD_DIR` (unused with Supabase storage), `DOCUMENT_RETENTION_DAYS` (default 365), `WEBSITE_LEAD_RATE_10MIN` / `WEBSITE_LEAD_RATE_DAY` (defaults 8 / 40), `WEBSITE_LEAD_IP_SALT` (optional), `OCR_PROVIDER` / `OCR_API_KEY` / `OCR_API_ENDPOINT` (optional; local Tesseract is the default), and `SUPABASE_SERVICE_ROLE_KEY` (optional legacy fallback; do not use alongside the preferred secret key).

## 5. Production Supabase project

### Current state

- Separate production project: **NOT CREATED**.
- Existing development project: `karobix-dev` (development/QA only). It must not serve public visitors or paying customers.
- Available Supabase management access in this session cannot create a new project. No paid Supabase plan or add-on was purchased or approved.

### Required setup before deployment

1. In the Supabase dashboard, create a second project under the existing organisation on the **Free plan ($0)**. Suggested name: `karobix-production`; region: Mumbai `ap-south-1`. Confirm the Free project limit (2 active projects) is not exceeded. Do not upgrade to a paid plan without owner approval.
2. From **Project Settings → Database**, copy the **Session Pooler** connection string (port 5432, IPv4-compatible) and set a strong database password. This becomes the Hostinger secret `DATABASE_URL`.
3. From **Project Settings → API**, copy the project URL (`SUPABASE_URL`) and create/copy the **Secret API key** starting with `sb_secret_` (`SUPABASE_SECRET_KEY`). Do not use the anon/publishable key for backend storage and do not expose either key to Vite.
4. Generate a new `PAYMENT_SECRETS_ENCRYPTION_KEY` for production only, for example with `openssl rand -hex 32`. Store it only in Hostinger's environment settings.
5. Ensure the private Storage bucket `karobix-documents` exists, or let the app create it as private on first upload. It must never be public. The app enforces private access.
6. Before the first deploy, apply the repository's seven PostgreSQL migrations to the new production database only:

   ```bash
   DB_DRIVER=postgres DATABASE_URL="<production Session Pooler URL>" bun run migrate:pg
   ```

   Verify all seven versions `0001`–`0007` are recorded in `schema_migrations`. This command applies schema only; it transfers no data. Do **not** run `migrate:pg-data`, `seed`, or `reset` against production, and do not copy `karobix-dev` data.
7. With `DEMO_MODE=false`, startup seeds roles, permissions, plans, and help articles only. It creates no demo restaurant and no platform administrator. Before customer onboarding or lead management, create a real platform administrator through an approved procedure (register a real account, then set its `is_platform_admin` flag directly in the production database under controlled access). Never reuse the demo platform account.
8. Backups: Supabase Free has **no automatic backups** and pauses projects after **7 days of low activity**. Before paying customers are onboarded, set up and test a manual/off-site backup and restore process, or obtain owner approval for a paid backup plan later.

The local `.env` (development values) must never be uploaded to Hostinger or committed.

## 6. Hostinger compatibility checks

| Requirement | Result | Notes |
| --- | --- | --- |
| No inbound WebSockets | **Compatible** | No inbound WebSocket or SSE server code is present. Kitchen and waiter updates use HTTP polling. |
| Kitchen polling | **Compatible by code inspection; live test pending** | Kitchen Display polls `/api/kitchen/board` about every 3 seconds; KAROBIX Go polls around 10 seconds and retries queued order sync every 15 seconds while items are pending. Each poll is a short HTTP request, well under 120 seconds. Must be verified through Hostinger's proxy after deployment. |
| No always-running background workers | **Compatible** | No background queue, cron, or permanent worker is used. In-memory rate limiters rely on one process; Hostinger runs one process per website and resets memory on deploy/restart. |
| No unsupported custom ports/services | **Compatible** | One Bun HTTP server binds `process.env.HOST` (production default `0.0.0.0`) and `process.env.PORT`. No Docker, Redis, Python service, or second port. |
| Request under 120 seconds | **Compatible for normal API and page traffic; OCR risk** | Smart Import OCR runs local Tesseract inside the upload request, not as a background job. Typical single-image OCR should finish well under 120 seconds, but this has not been measured on Hostinger. If a large image exceeds the limit, Hostinger will stop the request. External OCR (`OCR_PROVIDER` + key) or an async-job redesign would be needed; neither is configured now. Other file parsers handle one uploaded file up to 10 MB in-request. |
| Build within 15 minutes | **Compatible** | Local production build takes about 4 seconds after dependencies are installed. `bun install` plus Vite build fits comfortably. |
| Plan resources | **Usable for an initial launch; monitor** | 1 CPU core, 2 GB RAM, 80 processes, 40 entry processes. OCR can raise CPU/thread use. Monitor CPU, RAM, and 503 process-limit errors after launch. |
| Website slots | **1 of 3 used** | Deploy one combined website at `karobix.in`. Do not add a second app or www deployment slot. |

No core feature was found that requires a VPS today. The unsupported features (inbound WebSockets, background workers, custom ports) are not used. The main compatibility item to test after deployment is OCR latency under Hostinger's 120-second request limit.

## 7. Domain and canonical configuration

- `karobix.in` and `www.karobix.in` currently resolve over HTTPS and return the Hostinger placeholder.
- Keep nameservers and all email DNS records unchanged.
- After deployment, configure the canonical redirect so `https://www.karobix.in/*` redirects to `https://karobix.in/*` (or the chosen approved canonical), and confirm that the marketing pages, `/robots.txt`, `/sitemap.xml`, and application routes return the correct origin. No DNS change is needed for this if the redirect is configured in Hostinger's website/domain settings.
- Public contact/legal fields remain placeholders until approved values are supplied.

## 8. Checks performed

| Check | Result |
| --- | --- |
| `bun run typecheck` | **PASS** (exit 0; server and web TypeScript). |
| `bun test server/tests` | **83 pass, 11 skip, 0 fail**; 94 tests across 8 files, 1,544 `expect()` calls, 9.41 s. |
| Skipped tests | 10 PostgreSQL integration tests need `TEST_DATABASE_URL` and explicit opt-in flags; 1 live Supabase Storage test needs `SUPABASE_STORAGE_TESTS=true`. Not counted as passed. |
| `bun run build` | **PASS** (exit 0, Vite 6.4.6, built in 4.07 s). Entry chunk `index-CFHPOyna.js` is 269.86 kB (81.61 kB gzip); 116 files in `dist/`. |
| Production-mode smoke test | **PASS on temporary SQLite database only**: started with `NODE_ENV=production`, `DEMO_MODE=false`, `PUBLIC_SITE_URL=https://karobix.in`; `/api/health` returned 200 with `demoMode:false`; `/` returned 200 HTML; `/api/public/site-config` returned site URL `https://karobix.in` with null contact fields; `/robots.txt` pointed to `https://karobix.in/sitemap.xml`; unknown `/api/*` returned 404. This did not touch `data/onepos.db` or any Supabase database. |
| Security scan | **PASS** (see section 2). |
| Hostinger deployment / production DB / live OCR / live polling | **NOT TESTED — not deployed; production Supabase is not created.** |

## 9. Remaining limitations and launch blockers

**Blocks deployment now:**

1. Separate production Supabase project is not created, and the four production values `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `PAYMENT_SECRETS_ENCRYPTION_KEY` do not exist yet.
2. Do not deploy with `karobix-dev` credentials, empty secrets, SQLite, local storage, or demo mode.

**Blocks paid customer onboarding after website launch:**

1. Production backup and restore arrangement is not verified. Supabase Free has no automatic backups and pauses after inactivity; upgrading requires separate approval.
2. Real production platform administrator account must be provisioned safely for lead management.
3. Official legal name and contact details are not approved; public pages use placeholders. Live payment integration remains disabled/sandbox only by request.

**Post-deployment verification still required:**

- HTTPS and `www` canonical redirect on the deployed app.
- All 13 public routes listed in `web/seo.json` (marketing, legal, and conversion pages), form submissions (`/api/public/enquiries`, `/api/public/demo-requests`), production Supabase connectivity, `/api/health`, secure login cookies, role access, and demo isolation.
- Kitchen 3-second polling and Go 10-second polling through Hostinger's proxy.
- Smart Import OCR timing under the 120-second limit.
- No QA/demo tenants or platform administrator demo credentials exposed. With `DEMO_MODE=false`, demo accounts are disabled; confirm in production.
- Mobile responsiveness on the live domain.

Until the blockers in this section are cleared, KAROBIX is **not production-ready for paying restaurant customers**.

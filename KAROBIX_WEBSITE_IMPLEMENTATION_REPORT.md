# KAROBIX Website Implementation Report

**Scope:** Public KAROBIX company website and product landing pages, plus the website lead backend, database migration, platform-admin lead screen and supporting reports.

**Status:** Implemented and verified locally on 25 December 2026. All changes are uncommitted. No public deployment, domain purchase, analytics install or external CRM was added.

**Prerequisite work:** The critical partial-refund defect and its regression tests were completed before this website work. `KAROBIX_PARTIAL_REFUND_REMEDIATION_REPORT.md` is preserved, and the 10-test SQLite partial-refund regression suite passed again in the final backend run.

---

## 1. Architecture delivered

- One existing React + Vite single-page application, served by the existing Bun/Hono server. No new frontend framework or SSR runtime was added.
- Public marketing pages live under `/` inside `MarketingLayout` and lazy-loaded route chunks. The authenticated POS application keeps its own layouts, routes and navigation.
- `/app` is the signed-in landing resolver: platform administrators go to `/platform`, restaurant users go to their operational app, and signed-out visitors go to `/login`.
- `/login` and `/register` remain standalone authentication screens; they now redirect signed-in users to `/app` and include a "Back to KAROBIX website" link.
- Shared marketing primitives use the approved palette and editorial visual system documented in `KAROBIX_WEBSITE_DESIGN_GUIDE.md`; POS components do not import the marketing layout.
- Website leads are KAROBIX-internal, tenant-independent rows in the existing database (Supabase PostgreSQL in the configured environment, with SQLite parity for local tests).
- SEO metadata is served in the initial HTML `<head>` by server-side injection, with client-side updates during SPA navigation. See `KAROBIX_WEBSITE_SEO_REPORT.md`.
- Copy, claim boundaries and owner-approval placeholders are recorded in `KAROBIX_WEBSITE_CONTENT.md`.
- QA method, results and unverified areas are recorded in `KAROBIX_WEBSITE_QA_REPORT.md`.

### Main files

| Area | Files |
|---|---|
| Marketing shell and shared UI | `web/src/marketing/MarketingLayout.tsx`, `components.tsx`, `LeadForm.tsx`, `site-config.tsx`, `seo.ts`, `content.ts`, `modules.ts` |
| Public pages | `web/src/pages/website/HomePage.tsx`, `ProductPage.tsx`, `FeaturesPage.tsx`, `SolutionsPage.tsx`, `AboutPage.tsx`, `HowItWorksPage.tsx`, `ResourcesPage.tsx`, `FaqPage.tsx`, `ContactPage.tsx`, `BookDemoPage.tsx`, `LegalPage.tsx` |
| Routing and auth entry | `web/src/App.tsx`, `web/src/pages/LoginPage.tsx`, `web/src/pages/RegisterPage.tsx` |
| Platform admin lead UI | `web/src/pages/PlatformPage.tsx` (Website leads tab) |
| Lead API and metadata server code | `server/routes/leads.ts`, `server/lib/website-meta.ts`, `server/index.ts` |
| Database schema | `server/db/migrations/0007_website_leads.sql`, `server/migrations/004_website_leads.sql`, `server/schema.sql` |
| SEO and public assets | `web/seo.json`, `vite.config.ts`, `web/index.html`, `web/public/robots.txt`, `web/public/og/*`, `web/public/product/*`, `web/src/index.css` |
| Tests and verification | `server/tests/website-leads.test.ts`, `server/tests/postgres.integration.test.ts`, `tmp/verify_site.ts` (temporary QA helper, not shipped) |
| Documentation | the five `KAROBIX_WEBSITE_*.md` files |

---

## 2. Pages created and updated

| Route | Page / component | Content delivered |
|---|---|---|
| `/` | `HomePage.tsx` | All 14 required sections: hero with primary "Book a demo" and secondary "Explore KAROBIX" CTAs; disconnected-system problems; Meet KAROBIX; one connected restaurant operating system flow; four alternating product overview rows; 16-module ledger; how KAROBIX works; role experiences for owners, cashiers, waiters and kitchen; business benefits; mobile and desktop experience with KAROBIX Go screens; onboarding; six-question FAQ; final dark CTA band; full footer. |
| `/product` | `ProductPage.tsx` | Connected restaurant operating system story, shared-record explanation, jump index and 16 module articles (Owner Control Centre, POS and Billing, Orders and KOT, Table Management, Menu Management, KAROBIX Go, Kitchen Display System, Inventory, Suppliers and Purchasing, Expenses, Employees and Attendance, Customer Management, Reports and Analytics, Smart Import and OCR, Multi-Branch Management, Onboarding and Support), data-flow steps, module hand-off ledger and a clear "not in this build" boundary list. |
| `/features` | `FeaturesPage.tsx` | 10 feature groups with 47 individual features. Each feature states what it does, the problem it solves and the benefit, with bespoke flat SVG glyphs; groups use actual product screens or clearly labelled design-note panels. |
| `/solutions` | `SolutionsPage.tsx` | Restaurants, cafés, quick-service restaurants, cloud kitchens and multi-outlet food businesses, each with day-to-day needs, fit list, "Reality check" limits and a relevant real screen; common-ground band and CTA. |
| `/about` | `AboutPage.tsx` | Who we are, why the platform is being built, six product principles, long-term vision with an "Ambition is not availability" note, and company-facts placeholders (legal name, address, contact, biographies, registrations) that say "Pending approval" until owner-approved. No invented founders, years, customers, awards or registrations. |
| `/how-it-works` | `HowItWorksPage.tsx` | Eight-step customer journey (discover → request demo → workspace → branches/tables → menu/employees → training → operate → monitor), implementation help with owner-controlled specialist access, and a preparation checklist. States that a demo request is not an instant booking. |
| `/resources` | `ResourcesPage.tsx` | Six original, ungated guides: launch checklist, module adoption order, KAROBIX Go offline behaviour, payments and refunds, Smart Import, and roles/branches/audit. |
| `/faq` | `FaqPage.tsx` | Four groups and 21 questions/answers based on actual implemented behaviour: KAROBIX basics (4), billing and payments (6), daily operations (7), setup/imports/security (4). Native `<details>` accordions, section anchors, boundary links and CTA. |
| `/contact` | `ContactPage.tsx` | Enquiry form (name, restaurant/business name, phone, email, business type, branch count, message), configurable official-contact placeholders, "what happens next" steps and an honest no-automatic-email note. |
| `/book-demo` | `BookDemoPage.tsx` | Demo request form with the same business fields plus optional message, preferred date and preferred time slot; walkthrough agenda; preparation checklist; honest limits; placeholders for approved contact details. No fake calendar and no claim that a meeting is booked. |
| `/privacy` | `LegalPage.tsx` (privacy) | Draft Privacy Policy with a prominent legal-review placeholder, configurable identity/contact table and 12 sections covering collection, use, sharing, retention, security, rights and grievance contact. |
| `/terms` | `LegalPage.tsx` (terms) | Draft Terms of Service with legal-review placeholder, identity placeholder and 12 sections covering website use, enquiries, workspaces, product limits, IP, disclaimers, liability and governing-law placeholder. |
| `/cookies` | `LegalPage.tsx` (cookies) | Draft Cookie Policy with 7 sections covering the session cookie, security/rate-limit information, KAROBIX Go local storage, no advertising/tracking pixels and browser controls. |
| `*` | `NotFound` in `App.tsx` | Marketing-layout 404 for unknown paths with links to home, product and workspace sign-in. |
| `/platform` | `PlatformPage.tsx` (updated) | Keeps the existing Organisations tab and adds a "Website leads" tab for platform administrators: status count pills, search, type filter, paginated-style list (limit 50), lead detail modal, status/internal-notes editor, and audit trail. No delete action. |

Product screenshots in `web/public/product/` were captured from the running KAROBIX application with demo sample data and labelled in the UI as "Actual KAROBIX screen". Empty bottom canvas was trimmed and images were converted to WebP.

---

## 3. Working links and navigation

- **Desktop header:** logo → `/`; links Home, Product, Features, Solutions, About, Resources, FAQ, Contact; secondary "Explore KAROBIX" → `/product` (from `xl`); primary "Book a demo" → `/book-demo` (from `lg`). "Sign in" is intentionally omitted from the desktop header for spacing at 1024–1440 px and remains in the mobile menu and footer.
- **Mobile header / panel:** menu button at `<lg` opens the panel with Home, Product, Features, Solutions, About, Resources, FAQ, Contact, "Book a demo", "Explore KAROBIX" and "Sign in to your workspace" (`/login`); closes on route change or Escape.
- **Footer (all marketing pages):** Product column (Product overview, Features, Solutions, How it works, Book a demo), Company column (About KAROBIX, Contact, Resources, FAQ, Workspace sign in → `/login`), Legal column (Privacy Policy, Terms of Service, Cookie Policy), official contact details block (approved values or "Pending approval"), legal line and bottom legal links.
- **In-page links:** Product module index (`/product#module-01` … `#module-16`), data-flow and clear-boundaries anchors; Features group jump links (`#billing`, `#kitchen`, `#floor-menu`, `#inventory`, `#employees`, `#customers-insights`, `#smart-import`, `#branches`, `#mobile`, `#security`); Solutions segment anchors; FAQ section anchors and links to Product boundaries/Contact; How It Works and Resources cross-links.
- **Conversion links:** every page ends with or includes a clear `Book a demo` / `Contact the team` path; the homepage hero and final band repeat the primary demo CTA.
- **Verified route transitions in browser:** `/app` signed out → `/login`; `/platform` signed out → `/login`; owner sign-in → `/dashboard`; signed-in `/login` → `/dashboard`; owner visiting `/platform` → `/dashboard`; `/go/login` and `/kitchen/login` render their staff sign-in screens.

---

## 4. Functional forms and lead workflow

### Contact enquiry (`/contact`)

- Fields: name, restaurant/business name, phone, email, business type, number of branches, message.
- Client validation shows inline messages, marks fields `aria-invalid`, links hints/errors with `aria-describedby`, sets `aria-required="true"` on required controls, and moves focus to the first invalid field.
- Loading state disables submission and shows "Saving request...". Server errors are shown in an alert region; the form keeps its values for retry.
- Success state shows a real reference (prefix `ENQ-`) and states clearly that the request was saved and that no automatic email was sent. It never claims delivery of an email.
- Idempotency key and hidden off-screen honeypot are sent with the request.

### Demo request (`/book-demo`)

- Fields: the same business/contact fields, optional message, optional preferred date and preferred time slot (Morning 10 am–1 pm, Afternoon 1–5 pm, Evening 5–8 pm, Any time; IST).
- Preferred dates in the past are rejected with a specific error. No calendar widget or availability lookup exists.
- Success state shows a real reference (prefix `DEMO-`) and states clearly that the request is saved, that no automatic email or calendar invitation was sent, and that no meeting is booked until the team confirms a date and time.

### Public and platform endpoints

| Method and path | Purpose | Access |
|---|---|---|
| `GET /api/public/site-config` | Non-secret public config: `siteUrl`, `legalName`, `contact.email/phone/address` (null when blank), `demo.selfServiceBooking: false` and demo note. | Public |
| `POST /api/public/enquiries` | Create an enquiry lead. Returns reference/duplicate flag only; never returns stored rows or other leads. | Public |
| `POST /api/public/demo-requests` | Create a demo request lead. Same response shape. | Public |
| `GET /api/platform/leads` | List/search/filter leads (`type`, `status`, `q`, `limit` ≤100) with status counts and total. | Platform administrator only (401 anonymous, 403 non-platform roles) |
| `GET /api/platform/leads/:id` | Lead detail plus up to 30 audit events. | Platform administrator only |
| `PATCH /api/platform/leads/:id` | Update status and/or internal notes; records audit event with before/after status and notes-changed flag. | Platform administrator only |

There is no public read, search, update or delete endpoint for stored leads. There is no separate CRM.

### Validation, spam and duplicate protection

- **Honeypot:** hidden `website` field; any non-empty value returns 400 `SPAM_REJECTED` without storing a record.
- **Rate limit:** in-memory per-IP limiter, default 8 submissions per 10 minutes and 40 per day; overridable with `WEBSITE_LEAD_RATE_10MIN` / `WEBSITE_LEAD_RATE_DAY`. Exceeding returns 429 `RATE_LIMITED`.
- **Field validation:** name 2–100 chars; business name 2–140; phone 7–20 chars and 7–15 digits with `0-9 + - space ( )`; email validated and lowercased; business type must be one of the six listed options; branches whole number 1–500; enquiry message 10–2000 chars (demo message optional up to 2000); demo date `YYYY-MM-DD`, not before today in IST, time within the four allowed slots; source page must start with `/` and not `//`.
- **Idempotency:** client-supplied key (8–90 chars, safe charset) is unique; a retry with the same key and same type/email returns the original reference with `duplicate: true`; reuse for a different request returns 409 `IDEMPOTENCY_CONFLICT`.
- **Dedupe:** SHA-256 of type, email, phone digits, lowercased business name and business type; a matching non-spam lead from the last 24 hours returns the original reference with `duplicate: true`. Unique-constraint races are handled by re-reading and returning the existing lead.
- **Spam scoring:** URL count and a small keyword list produce a stored `spam_score` (0–100) visible to platform admins; scoring itself does not silently drop a valid submission.
- **Metadata:** IP is stored only as a salted SHA-256 hash; user agent is truncated to 240 chars; references use `ENQ-`/`DEMO-` + IST date `YYMMDD` + 3 random bytes in uppercase hex.
- **Audit:** creation writes `WEBSITE_ENQUIRY_RECEIVED` or `WEBSITE_DEMO_REQUESTED` (tenant/branch null, user name = submitter) with reference, type, business type, branch count, source page and spam score. Platform updates write `WEBSITE_LEAD_UPDATED` with reference, from/to status and notes-changed flag. Status editor stores `status_updated_by` and `status_updated_at`.

### Lead statuses

`NEW`, `CONTACTED`, `QUALIFIED`, `CLOSED`, `SPAM`. Status pills and counts appear in the platform admin UI; the API validates updates against this list.

---

## 5. Backend, API and database changes

- **`server/routes/leads.ts` (new):** public site-config, enquiry and demo request endpoints; platform lead list/detail/update endpoints; validation, honeypot, rate limiting, dedupe, idempotency, audit recording and reference generation.
- **`server/index.ts`:** registers the lead routes; SPA HTML rewriting with route metadata; fixed static handling so `/` and `/index.html` pass through metadata injection; `/faq` JSON-LD includes `FAQPage`; `/robots.txt` and `/sitemap.xml` generated from `web/seo.json`; `noindex,nofollow` for app and unknown paths.
- **`server/lib/website-meta.ts` (new):** loads/validates the SEO manifest, resolves the public origin from `PUBLIC_SITE_URL` or request headers, and injects/replaces title, description, robots, canonical, Open Graph, Twitter and JSON-LD tags.
- **PostgreSQL migration `server/db/migrations/0007_website_leads.sql` (new, applied to the configured Supabase dev database):**
  - `website_leads` table with `id`, `reference` (unique), `lead_type` (`ENQUIRY` / `DEMO_REQUEST`), `name`, `business_name`, `phone`, `email`, `business_type`, `branch_count` (1–500), `message`, `preferred_date`, `preferred_time`, `source_page`, `status` (default `NEW`; check list), `spam_score`, `ip_hash`, `user_agent`, `dedupe_hash`, `idempotency_key` (unique index), `internal_notes`, `status_updated_by`, `status_updated_at`, `created_at`, `updated_at`.
  - Indexes on idempotency key (unique), created_at, (status, created_at), (lead_type, created_at) and (dedupe_hash, created_at).
  - Row Level Security enabled with a `platform_admin_only_policy` restricted to sessions where `app.is_platform_admin = 'true'`; API access additionally enforces the platform-admin middleware.
  - Applied to the Supabase dev database; `schema_migrations` contains version `0007` with its checksum.
- **SQLite parity:** `server/migrations/004_website_leads.sql` (idempotent) and the table/indices added to `server/schema.sql`; used by local SQLite runs and the isolated lead test databases.
- **`.env.example`:** documents `PUBLIC_SITE_URL`, `PUBLIC_LEGAL_NAME`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_CONTACT_PHONE`, `PUBLIC_CONTACT_ADDRESS` and optional `WEBSITE_LEAD_RATE_10MIN` / `WEBSITE_LEAD_RATE_DAY`. No secrets are exposed to Vite.
- **No email provider is configured or called.** The UI and docs state that leads are stored only and that no automatic email is sent. No payment gateway, booking system or external CRM was added.

---

## 6. SEO implementation summary

- Single metadata manifest `web/seo.json` with 13 public routes; copied byte-identically to `dist/seo.json` by a Vite plugin.
- Server-injected route `<title>`, description, robots, canonical, Open Graph, Twitter and JSON-LD tags; client `usePageMeta()` mirrors them on SPA navigation.
- JSON-LD: `Organization` on public pages; `WebSite` on home; `BreadcrumbList` on non-home routes; `SoftwareApplication` on Product and Features; `FAQPage` on FAQ with all 21 questions.
- Dynamic `/robots.txt` and `/sitemap.xml` (13 public URLs, no app/API URLs); app and unknown paths receive `noindex,nofollow`.
- Four 1200×630 OG images in `web/public/og/`; all 11 product WebP files total 384 KB; hero screenshot eager, other product/phone images lazy with intrinsic dimensions.
- Full details and verification evidence are in `KAROBIX_WEBSITE_SEO_REPORT.md`.

---

## 7. Verification performed

| Check | Result |
|---|---|
| `bun run typecheck` | Exit 0 (server and web TypeScript projects). |
| `bun run build` | Exit 0; 2069 modules transformed, built in ~5 s on final run; entry ~269.86 kB minified / ~81.61 kB gzip; `dist/seo.json` and public assets present. |
| `bun test server/tests` (SQLite / isolated tests, no `TEST_DATABASE_URL`) | **83 pass, 11 skip, 0 fail**, 1544 `expect()` calls across 8 files, 14.81 s. Includes 8/8 website-lead tests and 10/10 partial-refund regression tests. The 11 skips are the PostgreSQL integration tests, the PostgreSQL/Supabase Storage live tests that require credentials. |
| `bun test server/tests/postgres.integration.test.ts -t "public website leads"` against Supabase dev | **1 pass, 9 filtered, 0 fail**, 49 `expect()` calls; test duration 14.51 s, total wall time 63.55 s including slow seed/startup. Covers validation, spam honeypot, idempotency, dedupe, past-date rejection, no public read endpoints, platform-only access, status/notes update and audit trail on PostgreSQL. |
| `bun tmp/verify_site.ts` | Exit 0, `ALL_SITE_CHECKS_PASSED`: 13 routes' server-injected metadata and JSON-LD, `noindex` on app/unknown paths, robots.txt, sitemap (13 URLs), OG images (1200×630), referenced product assets, and placeholder site config. |
| Browser responsive QA | All 13 public routes checked at 320, 360, 390, 430, 768, 1024, 1366, 1440 and 1920 px: 0 px horizontal overflow, one H1, no unintended off-screen elements, no header overlap at tested desktop widths. Details in `KAROBIX_WEBSITE_QA_REPORT.md`. |
| Browser functional QA | Contact validation + real enquiry saved (`ENQ-261225-8DF65E`); demo request saved (`DEMO-261225-71F5A1`); honest success messages observed; mobile menu open/Escape close; skip link keyboard focus; FAQ accordion; platform admin login, Website leads tab, lead detail, status changes with saved audit trail; owner login → `/dashboard`; owner `/platform` → `/dashboard`; signed-out `/app` and `/platform` → `/login`; `/go/login` and `/kitchen/login` render. |
| PostgreSQL full suite | **Not completed as one 10-test run in this change**: Supabase dev cold-start/seed made the full file exceed the local command time budget. Earlier runs completed 8 tests before the tool limit; the new website-leads PG test passes filtered (above). Do not read this as a 10/10 full-suite pass. |

**Unverified / not performed:** visual screenshot inspection of every page at every width (layout was measured programmatically; see QA report for the screens reviewed), full WCAG audit with assistive technology, real-device/Safari/Firefox testing, production hosting/proxy testing, live email delivery (no provider), live payment gateway refunds (out of scope/disabled), and a full 10-test PostgreSQL run in one pass.

---

## 8. Outstanding content and owner approvals

The site consistently displays "Pending approval" or explanatory placeholder copy until these are supplied:

1. **Official company identity:** legal entity name, registered address, official email, official phone/WhatsApp (if any), support hours, grievance contact. Set `PUBLIC_LEGAL_NAME`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_CONTACT_PHONE`, `PUBLIC_CONTACT_ADDRESS`.
2. **Verified company facts (only if approved):** founder/team names and biographies, founding year, incorporation/registration numbers, certifications, offices, milestones. None are invented today.
3. **Legal review:** Privacy Policy, Terms of Service and Cookie Policy are marked "Working draft · Legal review pending"; qualified counsel must confirm governing law, jurisdiction, retention, liability and grievance wording.
4. **Commercial content:** pricing/plans are not published; customer logos, testimonials, case studies, awards, partner badges and statistics are absent until verified and approved.
5. **Lead handling:** decision on whether to configure a real email provider for notifications (current workflow stores leads only), and a documented data-retention period for website leads.
6. **Social/SEO extras:** official social profile URLs for Organization `sameAs`; a dedicated OG image for `/resources` if desired (currently reuses `og-product.png`).
7. **Domain:** final domain name and `PUBLIC_SITE_URL`; no domain purchase or DNS change has been made.

---

## 9. Remaining domain, hosting and launch requirements

No deployment or domain purchase was performed. Before launch, the owner/hosting operator must:

1. Register/confirm the official domain and point DNS at the hosting platform; terminate HTTPS and configure any CDN/reverse proxy so client IPs reach the app correctly for rate limiting (`x-forwarded-for`).
2. Set production environment variables: `NODE_ENV=production`, `PUBLIC_SITE_URL=https://<official-domain>`, approved `PUBLIC_*` contact/legal values, `DB_DRIVER=postgres`, `DATABASE_URL` (server-only), `STORAGE_DRIVER` and Supabase storage keys if documents are used, `PAYMENT_SECRETS_ENCRYPTION_KEY`, and `DEMO_MODE=false` / `ALLOW_DEMO_RESET=false` for a non-demo deployment.
3. Apply migration `0007_website_leads.sql` to the production PostgreSQL database (it is already applied to the dev database). Verify the RLS policy and application DB role. If the hosting platform resets or seeds demo data, make sure it does not reset production leads.
4. Ensure a real platform administrator account exists for lead follow-up; do not rely on the seeded demo platform account in production.
5. Run `bun run build` and start the Bun server (`bun run server/index.ts` or the platform process manager), with persistent process supervision and backups for the database.
6. Confirm `https://<domain>/robots.txt`, `https://<domain>/sitemap.xml`, canonical/OG URLs, one metadata set per route and `noindex` on `/app` routes after deployment. Submit the sitemap to Google Search Console and Bing Webmaster Tools if the owner approves.
7. Optional follow-up for fuller crawler HTML: add build-time prerendering of the 13 marketing routes while keeping the current head injection (approach documented in `KAROBIX_WEBSITE_SEO_REPORT.md` §9).
8. A separate marketing subdomain is not required by the current app; if the owner prefers `www.` or a marketing subdomain, route it to the same Bun server and set `PUBLIC_SITE_URL` accordingly so canonicals/sitemap use that origin.

---

## 10. Notes and cleanup

- QA lead records created during testing exist in the dev database with `@qa.onepos.test` addresses (UI enquiry `ENQ-261225-8DF65E` closed through the platform UI after a NEW → CONTACTED → CLOSED check; UI demo request `DEMO-261225-71F5A1` and PG-test QA rows are labelled QA). There is intentionally no delete endpoint; no existing business data was reset.
- Earlier PostgreSQL QA iterations left a few QA lead rows whose business names ended in "undefined" because the test string referenced an undefined variable; the test now uses the defined `leadTag` and the final filtered PG run created clean names (`PG Lead Kitchen <stamp>`, `PG Demo Kitchen <stamp>`).
- Temporary helper scripts/logs used for QA (`tmp/verify_site.ts`, `tmp/make_og.py`, `tmp/crop_products.py`, build/test logs) are not part of the application; remove `tmp/` artifacts if they are not wanted in the working tree.
- `KAROBIX_WEBSITE_QA_REPORT.md` records what was actually observed versus what remains visually unverified.

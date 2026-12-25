# KAROBIX Website QA Report

**Scope:** Functional, responsive, accessibility-basics, SEO/head and POS-regression checks for the public KAROBIX website and website-lead workflow.

**Test date:** 25 December 2026.

**Environment:** Local production build (`bun run build`, exit 0) served by the Bun/Hono server on `http://127.0.0.1:3210` with the configured Supabase dev database and `DEMO_MODE=true`. Browser checks used a desktop Chromium-based preview browser (viewport controlled to 1440×900 and 390×844; Chrome UA reported in request metadata). No public deployment, real mobile device, Safari or Firefox was used.

**Rule for this report:** Only checks actually run are marked as verified. Where a page was checked by DOM/layout measurements but not visually inspected, it is called out as visually unverified.

---

## 1. Summary of results

| Area | Result |
|---|---|
| Responsive layout at 320, 360, 390, 430, 768, 1024, 1366, 1440, 1920 px across all 13 public routes | **Pass** — 117 route×width combinations checked on the final build: 0 px horizontal overflow, one H1 per route, no unintended off-screen elements, no header overlap. |
| Contact form | **Pass** — empty submit showed 6 validation errors and focused the first invalid field; a valid live submission was stored with reference `ENQ-261225-8DF65E` and an honest success state. |
| Book-a-demo form | **Pass** — valid live submission stored with reference `DEMO-261225-71F5A1`; preferred date accepted; honest "no meeting booked / no automatic email" success state. |
| Mobile navigation | **Pass** — opens at 390 px with 11 links, 46 px first row, closes on Escape; trigger exposes `aria-expanded`/`aria-controls`; no overflow while open. |
| Keyboard basics | **Pass (partial audit)** — first Tab exposes a visible "Skip to main content" link at top 12 px; FAQ uses native `<details>/<summary>`; form controls have labels, `aria-required`, error alerts and focus-first-invalid behaviour. Full tab-order and screen-reader audit not run. |
| FAQ accordion | **Pass** — 21 native `<details>` questions; clicking the first summary opened its 274-character answer and left the others closed. |
| Platform admin lead UI | **Pass** — login as platform admin, list 7 leads at check time, open `ENQ-261225-8DF65E`, save status/notes updates, audit trail showed 3 events, modal closed cleanly. |
| POS route regression | **Pass (smoke)** — signed-out `/app` → `/login`; signed-out `/platform` → `/login`; owner login → `/dashboard`; signed-in `/login` → `/dashboard`; owner `/platform` → `/dashboard`; no marketing header/footer in the POS shell; `/go/login` and `/kitchen/login` render. |
| Automated checks | `bun run typecheck` exit 0; `bun test server/tests` **83 pass, 11 skip, 0 fail**; filtered PostgreSQL website-leads test **1 pass, 0 fail, 49 expect()**; `bun tmp/verify_site.ts` **ALL_SITE_CHECKS_PASSED**. |
| Not verified | Visual review of every page at every width; full WCAG/screen-reader audit; real devices/browsers; full 10-test PostgreSQL suite in one pass; live email/booking/payment integrations (none exist/configured); production domain/hosting. |

---

## 2. Responsive layout checks (final build)

Method: in the live signed-out browser on `http://127.0.0.1:3210`, each route was loaded in same-origin iframes at the nine target widths. For each load the check waited for the H1 and footer, then measured `documentElement.scrollWidth - clientWidth`, counted H1 elements, scanned visible elements for bounding rects beyond the viewport (ignoring the intentionally off-screen `aria-hidden` honeypot), and compared header child rects for overlap. This is automated browser measurement, not visual inspection.

**Combined result: 13 routes × 9 widths = 117 checks, 0 failures.** Every route reported one H1 and `overflow = 0`.

| Route | H1 observed (start) | Widths checked | Overflow / offenders / H1 failures |
|---|---|---|---|
| `/` | Run your restaurant. Not a dozen disconnected tools. | 9 | none |
| `/product` | One connected restaurant operating system. | 9 | none |
| `/features` | Every feature, with the problem it actually solves. | 9 | none |
| `/solutions` | Built for the way Indian food businesses run. | 9 | none |
| `/about` | Business software should feel like it was made for the work. | 9 | none |
| `/how-it-works` | From first look to first bill, without the drama. | 9 | none |
| `/resources` | Practical guides for running a restaurant on one platform. | 9 | none |
| `/faq` | Questions restaurant owners actually ask. | 9 | none |
| `/contact` | Talk to the KAROBIX team. | 9 | none |
| `/book-demo` | See KAROBIX with your own menu and floor. | 9 | none |
| `/privacy` | Privacy Policy. | 9 | none |
| `/terms` | Terms of Service. | 9 | none |
| `/cookies` | Cookie Policy. | 9 | none |

**Header measurements on the final build (no overlap):**

| Width | Visible header parts (px widths) | Navigation mode |
|---|---|---|
| 1024 | logo 144, link row 464, actions 313 | Desktop links + "Book a demo" ("Explore KAROBIX" hidden below `xl`) |
| 1366 | Header overlap check passed (no child rect overlap); exact part widths not printed in the final summary | Desktop links + Explore KAROBIX + Book a demo |
| 1440 | logo 228, link row 520, actions 313 | Desktop links + Explore KAROBIX + Book a demo on one line |
| ≤768 | measured on home at all nine widths | Mobile menu button visible (`flex`), desktop nav hidden (`none`) |
| ≥1024 | measured on home at all nine widths | Desktop nav visible (`flex`), mobile menu button hidden (`none`) |

**Home detail on the final build (1440×900 and 390×844):**

- 1440: horizontal overflow 0; H1 "Run your restaurant. Not a dozen disconnected tools."; hero primary CTA top at 740 px (inside the 900 px viewport); hero dashboard image loaded as 567×351 rendered from a 938×580 file (`loading="eager"`, explicit width/height 938×580); page height 12,580 px; 0 broken images.
- 390: horizontal overflow 0; mobile menu button 44×44 px; desktop nav hidden; H1 rendered at 38.4 px in three lines; primary CTA top at 437 px; hero image and proof points visible on first screen; page rendered as a single column in the screenshot.
- Earlier width sweep on home (styling unchanged for these properties): H1 font-size 37.6 px at 320 px up to 78.4 px at 1440/1920; hero dashboard rendered width 263 px at 320 px up to 567 px at desktop; image lazy loading and a stepped scroll loaded all images with no broken images.
- After the image-crop change the home page height reduced from 13,006 px to 12,580 px at 1440 px.

**Forms at tested widths (contact and demo):**

| Property | Contact `/contact` | Book a demo `/book-demo` |
|---|---|---|
| Fields (excluding off-screen honeypot) | 7 | 9 |
| Required controls with `aria-required="true"` | 7 (all fields) | 6 (message, date and time are optional; the server still validates date/time if supplied) |
| Explicit `<label for>` for every control | yes | yes |
| Minimum input/select/textarea height | 48 px | 48 px |
| Submit button height | 48 px | 48 px |
| Form width at 320 / 390 / 768 px | 265 / 335 / 698 px | 265 / 335 / 698 px |
| Layout failure at any of the nine widths | none | none |

The off-screen honeypot wrapper (`absolute -left-[9999px]` with `aria-hidden="true"`) was correctly ignored in the final offender scan; earlier scans that did not exclude `aria-hidden` flagged only that intended hidden field.

**Visual findings from the reviewed home screens:**

- Before the final polish, desktop header actions wrapped onto two lines at 1440 px ("Sign in", "Explore KAROBIX" and "Book a demo" each broke lines). Fixed by removing the header "Sign in" link (it remains in the mobile menu and footer) and adding `whitespace-nowrap` to button tokens. Final 1440 px screenshot shows single-line actions with clear spacing.
- Product screenshots previously contained a large blank area below the app content (dashboard had 316 px blank at the bottom). Screens were trimmed; the final 1440 px home screenshot shows the dashboard framed without the empty band.

---

## 3. Functional browser tests

### 3.1 Contact enquiry form (`/contact`, 390×844)

1. **Empty submit:** clicked "Send enquiry" with all fields empty. Result: 6 inline `role="alert"` messages (name, business name, phone, email, business type, message), 6 fields marked `aria-invalid="true"`, and focus moved to `#lead-name` (first invalid control). No request was stored.
2. **Valid submission:** values were entered through native input/select/textarea setters with `input`/`change` events (exercising the actual React state and handlers, not per-keystroke typing), then the form's submit button was clicked. Data used: name "Freebuff QA Owner", business "QA Website Diner", phone `9876545122`, email `web.qa.1798176745122@qa.onepos.test`, business type "Restaurant", 2 branches, message about the QA check.
3. **Observed success state:** "Enquiry received — Your enquiry is saved. The KAROBIX team will contact you using the details you shared. REFERENCE ENQ-261225-8DF65E". The note states: "This website saves your request in the KAROBIX system. It does not send an automatic email or calendar invitation." A "Send another request" button is offered. No page overflow after success.
4. Reference `ENQ-261225-8DF65E` was later found in the platform admin Website leads tab with source page `/contact`, contact details, and message intact.

### 3.2 Book-a-demo form (`/book-demo`, 390×844)

1. Valid submission with name "Freebuff Demo QA", business "QA Demo Kitchen", phone `9876665199`, email `web.demo.1798176765199@qa.onepos.test`, business type "Cloud kitchen", 1 branch, preferred date 2026-12-29, preferred time "Morning (10 am - 1 pm)", and a short QA message.
2. **Observed success state:** "Demo request received — Your demo request is saved. The KAROBIX team will contact you to confirm a date and time. REFERENCE DEMO-261225-71F5A1". The note states that no automatic email or calendar invitation is sent and "No meeting is booked until the KAROBIX team confirms a date and time with you." A "Send another request" button is offered. Screenshot of this success card at 390 px was reviewed and shows clean stacked layout, reference box and disclaimer, followed by the "What the walkthrough covers" section.
3. Reference `DEMO-261225-71F5A1` appeared in the platform admin list with type "Demo request", preferred date, cloud-kitchen business type and 1 branch.
4. An empty-submit validation check was not repeated separately for this form in the browser; shared client validation and server-side demo validation are covered by the automated tests. The success path above was verified in the browser.

### 3.3 Mobile menu and skip link

- At 390 px the trigger was 44×44 px with `aria-expanded="false"` initially and no panel. After clicking via DOM, `aria-expanded="true"`, `#mobile-navigation` existed with height 581 px and width 375 px, and contained 11 links: Home, Product, Features, Solutions, About, Resources, FAQ, Contact, Book a demo, Explore KAROBIX, Sign in to your workspace. First row height was 46 px; horizontal overflow remained 0. Dispatching Escape on `window` closed the menu (`aria-expanded="false"`, panel removed). The same panel was earlier exercised by click/Escape on the pre-polish build with identical 11-link content.
- With focus on the page body at 390 px, one real Tab key press focused the `<a class="mk-skip">` "Skip to main content" link. Its rect was top 12 px, left 12 px, height 45 px, confirming it becomes visible on keyboard focus; its target is `#main`. Pressing Enter to follow the link and completing the remaining tab order through every nav item/footer link was not tested.

### 3.4 FAQ accordion (`/faq`, 1440×900)

- The page rendered 21 native `<details>` elements. Clicking the first `<summary>` ("01 What is KAROBIX?") set `open=true`, displayed its answer (274 characters, beginning "KAROBIX is a connected restaurant operating system for Indian restaurants...") and left all other questions closed. Native `<details>/<summary>` provides built-in keyboard behavior; explicit Space/Enter key presses on the summary were not separately sent.
- Page horizontal overflow was 0; H1 "Questions restaurant owners actually ask."; section headings included "KAROBIX basics", "Billing and payments", "Daily operations" and "Setup, imports and security".

### 3.5 Platform admin lead screen (`/platform`, 1440×900)

1. Signed out of all sessions, logged in at `/login` with the seeded platform administrator account (credentials not reproduced here). Login redirected to `/platform`, which showed "KAROBIX PLATFORM ADMINISTRATION" and tabs "Organisations" and "Website leads".
2. Opened the "Website leads" tab. At that moment the tab showed **7** leads and the table showed reference, type, contact, business, branch count, status and received date. The two new QA rows (`DEMO-261225-71F5A1`, `ENQ-261225-8DF65E`) appeared at the top with status New; older QA rows were present and clearly prefixed QA/PG.
3. Opened the `ENQ-261225-8DF65E` detail modal. Observed fields: contact name, phone, email, business name, business type, branches, preferred date/time, source page, created/updated timestamps, status updated by/at, request fingerprint (hashed IP prefix and user agent), message, status select, internal notes textarea, and audit trail. "Save changes" was disabled until a change was made.
4. Changed status from NEW to CONTACTED and added note "QA follow-up verified via platform admin UI. No email sent.", then saved. The UI displayed "Saved. The change and audit entry are recorded." and the audit trail showed a "Website lead updated" event by "Platform Admin" with `fromStatus=NEW · toStatus=CONTACTED · notesChanged=true`, alongside the original "Website enquiry received" event (with reference, lead type, business type, branch count, source page and spam score 0).
5. Changed status CONTACTED → CLOSED with note "QA verification lead - closed, no follow-up needed." and saved. Audit trail then showed three events (two updates plus the original receipt), with the latest `fromStatus=CONTACTED · toStatus=CLOSED`; the select read CLOSED. The modal footer showed "Saved. The change and audit entry are recorded."; Close closed the modal (no dialog remained).
6. No delete action was present in the UI. The final filtered PostgreSQL test later added two more closed QA leads, so the current dev DB lead count is higher than the 7 seen during this UI check.

### 3.6 POS application regression smoke tests

| Check | Observed result |
|---|---|
| `/app` while signed out | Redirected to `/login`; login page returned `noindex,nofollow` from the server. |
| `/platform` while signed out | Redirected to `/login`. |
| Owner sign-in via `/login` form | Redirected to `/dashboard`; page title "KAROBIX Workspace"; POS sidebar intact ("KAROBIX Control · Demo Restaurant", Overview, Orders, Tables, Billing, Kitchen, Menu, Finance, Invoices, Payments, Expenses, Supply chain, Inventory, Suppliers, People, Customers, Employees, Attendance, Insights, Analytics, Reports, Activity log, Workspace, Branches, Integrations, Settings, Setup & help). |
| Marketing chrome inside POS | No marketing header link to `/book-demo` and no marketing footer inside `/dashboard`. |
| Signed-in visit to `/login` | Redirected to `/dashboard`. |
| Owner visit to `/platform` | Redirected to `/dashboard`; no lead references (`ENQ-`/`DEMO-`) appeared in the page text. |
| `/go/login` while signed out | Rendered "KAROBIX GO — Waiter sign in" with email/password inputs, demo waiter buttons, staff sign-in link and no horizontal overflow. |
| `/kitchen/login` while signed out | Rendered "KAROBIX KITCHEN — Kitchen sign in" with email/password inputs, demo kitchen staff list and no horizontal overflow. |
| Logout API | `POST /api/auth/logout` returned 200; signed-in `/platform` session ended cleanly. |

Not tested in this pass: completing an order/payment/refund flow through the POS UI; waiter/kitchen sign-in and their internal screens; `/register` page rendering; onboarding screens. These were covered by the existing automated backend suites where applicable, not by browser interaction here.

### 3.7 Console and network observations

- Console capture on the signed-out marketing session showed repeated expected `401 (Unauthorized)` responses for `GET /api/auth/me` (the app's signed-out session check) and no other console messages. Network entries for the loaded home document, scripts, CSS, logo and product images were 200. A page-by-page console error sweep was not run; no uncaught JavaScript exceptions were observed in the interactive checks above.

---

## 4. Automated tests and checks

| Check | Command | Result |
|---|---|---|
| TypeScript (server + web) | `bun run typecheck` | Exit 0 |
| Production build | `bun run build` | Exit 0; 2069 modules transformed, ~5 s; `dist/seo.json`, OG and product assets copied |
| Backend/unit suite (SQLite; PG/storage tests skipped without env) | `bun test server/tests` | **83 pass, 11 skip, 0 fail**, 1544 expect() calls, 8 files, 14.81 s. Website leads: 8/8 pass. Partial refund regression: 10/10 pass. |
| PostgreSQL website-leads test against Supabase dev | filtered `postgres.integration.test.ts -t "public website leads"` with test env | **1 pass, 9 filtered, 0 fail**, 49 expect() calls; test 14.51 s, total 63.55 s |
| SEO/head/asset verification | `bun tmp/verify_site.ts` | Exit 0; `ALL_SITE_CHECKS_PASSED` (details in `KAROBIX_WEBSITE_SEO_REPORT.md` §8) |

**PostgreSQL full-suite limitation:** the 10-test PostgreSQL integration file was not completed in one run in this change. The Supabase dev pooler/seed was slow on cold start; one earlier run passed 8 tests before the tool time limit and was cut off before reaching the new leads test. The new PostgreSQL leads test passes in isolation. The pre-website full-file run was previously 9/9, but this report does not claim a new 10/10 full run.

**Non-browser checks after final build:** `web/seo.json` and `dist/seo.json` are byte-identical (`cmp` exit 0, 13 pages); `/` served one `<title>`, one `name="description"`, one `name="robots"` and one `rel="canonical"`; `/faq` server JSON-LD contained 21 Question entries.

---

## 5. Visual review status

Preview screenshots were taken through the local browser preview, which includes the Freebuff badge overlay and may crop or scale the viewport; only the visible portion was judged.

| Screen | Reviewed? | Notes |
|---|---|---|
| Home `/` at 1440×900 (final build) | Yes | Header single-line (logo, 8 links, Explore KAROBIX, Book a demo); hero headline/lead/CTAs/proof points; cropped dashboard screenshot 567×351 with caption "Actual KAROBIX Control dashboard. Demo restaurant with sample data."; warm palette and editorial typography looked correct. |
| Home `/` at 390×844 | Yes | Single-column hero, headline in three lines, full-width stacked CTAs, proof points and top of product frame visible; hamburger header. Badge partially overlaps the logo in the screenshot overlay only. |
| Book a demo success state at 390×844 | Yes | Clean bordered success card with reference, disclaimer and "Send another request", followed by the walkthrough agenda. |
| FAQ `/faq` at 1440×900 | Yes | Editorial hero, section anchors, two-column section layout, 21 question rows with plus icons (closed state); first question's open state was checked by DOM, not screenshot. |
| Platform admin "Website leads" list and lead detail modal at 1440×900 | Yes | Table, filters, status pills and modal detail panel with contact fields, message, status/notes editor, saved note and footer buttons were visible. Screenshot captured the CONTACTED saved state; CLOSED state was confirmed via DOM. |
| `/go/login` at 1440×900 | Yes | Centered staff sign-in card with demo waiter buttons and footer note. |
| Home `/` at 320, 360, 430, 768, 1024, 1366, 1920 | Layout measured; not visually reviewed | DOM/layout metrics only (overflow, H1, header, menu visibility, image widths). |
| Product, Features, Solutions, About, How It Works, Resources, Contact, Privacy, Terms, Cookies | Not visually reviewed | Checked at all nine widths with DOM/layout measurements and H1/overflow/form metrics only. Their visual polish and exact section appearance remain **unverified**. |
| Login, Register, Onboarding, 404, Platform Organisations tab, kitchen/waiter internal screens | Not visually reviewed | Login and platform DOM/functional checks only; others not exercised in this browser pass. |

---

## 6. Outstanding issues and unverified scope

- **No blocking defect observed** in the checks run. The fixes made during QA were: removing the wrapping desktop "Sign in" header link, adding `whitespace-nowrap` to button tokens, adding `aria-required` to required form controls, trimming blank bottom canvas from product screenshots, regenerating OG images, and correcting the PostgreSQL lead test's business-name interpolation.
- **Visual coverage gap:** most public pages were not individually screenshotted at each breakpoint. Before launch, a human visual pass is recommended for Product, Features, Solutions, About, How It Works, Resources, Contact form (idle/error/loading), legal pages, Register, 404, and the kitchen/waiter screens, across at least 320/390/768/1024/1440.
- **Accessibility gap:** only basics were verified (labels, `aria-required`, error alerts, focus-first-invalid, skip-link visibility, native FAQ details, mobile menu ARIA/Escape). A full keyboard traversal, focus-trap check inside the lead detail modal, contrast audit and screen-reader pass were not run.
- **Environment gap:** no physical iOS/Android device, Safari or Firefox; no slow-network/throttled test; no load/performance lab measurement beyond the build-size figures.
- **Integration gaps by design:** no email provider, calendar booking, SMS/WhatsApp, live payment gateway or CRM is configured, so delivery/booking/refund behaviour beyond the in-app database workflow was not tested.
- **Test data:** QA leads created in the dev database use `@qa.onepos.test` addresses. Manual UI QA created `ENQ-261225-8DF65E` (now CLOSED via the UI check) and `DEMO-261225-71F5A1` (left NEW at the end of UI testing), plus automated PG QA leads (test closes its own pair per run; an isolated QA owner account is created when the PG test is run filtered). Older QA iterations left a few rows with `@qa.onepos.test` addresses; no existing restaurant or customer data was reset or deleted.
- **Not run:** full 10-test PostgreSQL suite in a single pass (see §4); public deployment/HTTPS/DNS checks.

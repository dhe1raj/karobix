# KAROBIX Website Content

**Purpose:** Canonical record of the public website's content, page structure, approved wording, claim boundaries and owner-approval placeholders.

**Source of truth in code:** Page copy lives in `web/src/pages/website/*.tsx`, shared FAQ copy in `web/src/marketing/content.ts`, module copy in `web/src/marketing/modules.ts`, and SEO titles/descriptions in `web/seo.json`.

---

## 1. Brand positioning used on the site

- **Company line:** An Indian business software company building a connected restaurant operating system.
- **Primary headline:** "Run your restaurant. Not a dozen disconnected tools."
- **Supporting message:** "KAROBIX brings restaurant billing, orders, kitchen operations, inventory, staff and business insights together in one connected platform built for Indian restaurants."
- **Category:** Restaurant operating system.
- **Audience:** Indian restaurants, cafés, quick-service restaurants, cloud kitchens and multi-outlet food businesses.
- **Tone:** Calm, direct, practical, confident; short sentences; no hype, no invented metrics, no fear-based claims.

---

## 2. Page-by-page content map

### 2.1 Home (`/`)

1. **Hero** — Eyebrow "Restaurant operating system"; H1 with italic second line; lead paragraph; primary CTA **Book a demo**; secondary CTA **Explore KAROBIX**; three proof points: GST-ready billing and invoices, works on the phones staff carry, counter/kitchen/owner views. Right side: actual owner dashboard screenshot with caption.
2. **The daily friction** — Four real problems: bill not knowing what the kitchen is cooking; stock counted after loss; owner waiting for yesterday's numbers; staff learning five tools. Closing pull quote: "the order, the ticket, the bill, the stock movement and the report should all describe the same event."
3. **Meet KAROBIX** — What KAROBIX is (connected billing, waiter app, kitchen board, owner workspace; GST invoices; usable in current roles) vs what it is not (not a live payment gateway; not a generic ERP; no promises of unbuilt features). Link to About.
4. **One connected restaurant operating system** — Six-step flow: Waiter takes order → Kitchen receives KOT → Kitchen prepares/marks ready → Cashier generates bill → Payment recorded → Owner sees updated day. Note on additive refunds/cancellations and audit trail. Link to `/product#data-flow`.
5. **Product overview** — Four alternating rows, each with a real screenshot and three checks:
   - KAROBIX Control — owner dashboard.
   - POS and Billing — bill requests, GST invoices, multiple payments, refunds.
   - KAROBIX Kitchen — station tickets, statuses, KOT print.
   - KAROBIX Go — installable PWA, offline queue, table/menu flow; explicit note that no native APK is packaged.
6. **Core modules** — Linked index of all 16 modules with one-line descriptions (links to `/product#module-...`).
7. **Getting started** — Five steps from "Tell us about your restaurant" to "Start operating and review." Link to `/how-it-works`.
8. **Built for each role** — Dark band for Owners, Cashiers, Waiters, Kitchen staff; what each role sees and why.
9. **Business benefits** — Six outcomes without statistics: billing handoff without retyping, kitchen coordination, stock that follows sales, control over money actions, one view across branches, month-end without the scramble.
10. **Mobile and desktop** — Right screen for where work happens; phones for the floor; honest weak-network handling (queued orders marked unsynced; payments never paid offline; no claim of kitchen receipt until synced); desktop for depth. Phone screenshots with captions.
11. **Onboarding** — Guided start with owner-controlled specialist access (time-limited, separate financial/employee permissions, revocable, audit logged, 18-item checklist). "What to keep ready" five-item list. CTA buttons.
12. **FAQ** — Six common questions answered from the shared FAQ content.
13. **Final CTA band** — Book a demo + Contact the team.
14. **Footer** — Full site footer via `MarketingLayout`.

### 2.2 About (`/about`)

- **Hero:** "Business software should feel like it was made for the work."
- **Who we are:** Product company with one clear focus — connected restaurant operations, built in India, claims tied to the current application.
- **Why we are building it:** Five focus areas (handoffs between floor and kitchen, billing speed, stock guesswork, owners waiting for information, software that adds work). No origin story or founder claims.
- **What we believe:** Six principles: one record beats many integrations; respect the pace of service; honest software; owner stays in control; usable first, powerful next; grow in steps.
- **Vision:** Long-term ambition to support growing food businesses without stitching together more disconnected tools. Explicit "Ambition is not availability" box; no dates or milestones.
- **Company facts:** Placeholder table for legal name, registered address, official email, official phone (populated from site config when approved; otherwise "Pending approval"); founder biographies and incorporation/registrations shown as "Not published until approved."
- **CTA band.**

### 2.3 Product (`/product`)

- **Hero:** "One connected restaurant operating system." Current release box states every module listed exists and limits are listed separately.
- **What it is:** Shared record explanation with chips: One order record, One stock ledger, One audit trail.
- **Module index:** 16 anchor links.
- **16 module articles** (number, name, description, bullet capabilities, real screenshot where available):
  1. Owner Control Centre
  2. POS and Billing
  3. Orders and KOT
  4. Table Management
  5. Menu Management
  6. KAROBIX Go for Waiters
  7. Kitchen Display System
  8. Inventory Management
  9. Suppliers and Purchasing
  10. Expenses
  11. Employees and Attendance
  12. Customer Management
  13. Reports and Analytics
  14. Smart Import and OCR
  15. Multi-Branch Management
  16. Onboarding and Support

  Product copy marks practical limits inside module text where relevant (e.g. expenses has no accounting sync; contact/branch menu price screen not built; Go is a PWA; kitchen print via browser).
- **Data flow (`#data-flow`):** Six detailed steps (order created → tickets → kitchen prepares → bill/invoice → payment/stock → everything updates) and "What moves between modules" ledger (Order, Invoice, Payment, Stock movement, Employee/role). Additive refunds/cancellations note.
- **Clear boundaries (`#clear-boundaries`):** Nine "Not in this build" items — live payment gateway processing and live refunds; online ordering connectors; WhatsApp/SMS; accounting sync; AI insights; native Android package; direct thermal/ESC-POS printing; split-by-seat billing screen; branch-only menu pricing screen.
- **CTA band.**

### 2.4 Features (`/features`)

Hero: "Every feature, with the problem it actually solves." Jump nav to ten groups. Each feature row uses the same triad: **What it does / The problem it solves / The benefit**, plus a custom flat SVG glyph.

| # | Group | Anchor | Real screen / panel | Features |
|---|---|---|---|---|
| 01 | Restaurant sales and billing | `#billing` | Billing counter | GST invoices; bill requests and open orders; multiple payments per invoice; discounts with approval; refunds and credit notes; invoice cancellation |
| 02 | Orders and kitchen operations | `#kitchen` | KAROBIX Kitchen | Dine-in/takeaway/delivery; order rounds and additions; KOT routing by station; Kitchen Display System; cancellations with reasons |
| 03 | Table and menu management | `#floor-menu` | Table floor plan | Floor plan by dining area; reservations; menu with variants/add-ons/stations; availability controls |
| 04 | Inventory and purchasing | `#inventory` | Inventory screen | Append-only stock ledger; recipes and automatic deduction; suppliers and purchase orders; wastage/adjustments/transfers; low stock and reports |
| 05 | Employees and operations | `#employees` | Design note panel | Staff accounts and roles; attendance and shifts; branch-safe bulk changes; expenses |
| 06 | Customers and business insights | `#customers-insights` | Reports screen | Customer profiles and history; loyalty points ledger; owner dashboard and analytics; fourteen reports; activity log |
| 07 | Smart Import and documents | `#smart-import` | Smart Import review | Nine import types; draft review before approval; line-level approval and job history; private Document Centre |
| 08 | Multi-branch control | `#branches` | Branches screen | Separate branch workspaces; branch-scoped roles; consolidated dashboard/reports; branch devices |
| 09 | Mobile staff experience | `#mobile` | Two Go phone screens | Installable Go PWA; offline order queue; kitchen screen and responsive control; honest sync states |
| 10 | Security and administration | `#security` | Design note panel | Role-based permissions; tenant and branch isolation; sign-in and session controls; payment secrets and documents; audit trail |

Closing dark band: start with the floor, add modules as the team settles. CTA band.

### 2.5 Solutions (`/solutions`)

Hero + anchor nav. Five segments, each with subtitle, day-to-day needs, "How KAROBIX helps" and a **Reality check** box:

1. **Restaurants** — table service, KOT stations, bill requests, inventory; reality: split-by-seat screen not built, multiple payments per invoice are supported.
2. **Cafés** — quick counter, variants, simple stock; reality: no self-ordering screen, loyalty QR app or e-commerce ordering.
3. **Quick-service restaurants** — high-volume counter, kitchen tickets, availability; reality: no kiosk, token display or aggregator import.
4. **Cloud kitchens** — takeaway/delivery types, KDS, recipes, reports; reality: no Zomato/Swiggy connection and no rider tracking; third-party orders must be entered by staff.
5. **Multi-outlet food businesses** — separate branch workspaces/roles/devices, consolidated view; reality: dedicated branch-only menu pricing screen not built yet.

Dark "common ground" band + CTA band.

### 2.6 How It Works (`/how-it-works`)

Hero + "No instant booking claim" card. Eight steps, each with phase, description, detail and "what helps at this step":

1. Discover → 2. Request a demonstration → 3. Create workspace → 4. Configure branches and tables → 5. Set up menu and employees → 6. Train staff → 7. Start operating → 8. Monitor performance.

Onboarding help section: time-limited access, separate financial/employee data permissions, phased tracker, 18-point checklist, revocable access, actions logged. Preparation checklist (six items). CTA band.

### 2.7 Resources (`/resources`)

Hero + sticky guide index. Six original guides, all visible on-page (no gated PDFs):

1. **A practical launch checklist** — 18 items.
2. **Choosing modules without switching everything on at once** — three stages; explicitly "not a pricing plan."
3. **How KAROBIX Go behaves when the network drops** — cached data, queue, reconnect with client ID, payments never paid offline, rounds need connection, other screens need network, staff training note, PWA (no native APK).
4. **Payments and refunds, explained plainly** — counter payments vs sandbox simulations, refunds/partial refunds/over-refund rejection, credit notes and stock reversal.
5. **Bringing your existing data in with Smart Import** — sources, nine types, draft review, scanned-PDF tip, restricted employee import columns, private Document Centre.
6. **Who can see what: roles, branches and audit** — roles, branch scope, tenant isolation, owner-approved specialist access, audit trail.

CTA band.

### 2.8 FAQ (`/faq`)

Hero + four section anchors. 21 questions across four groups (source: `web/src/marketing/content.ts`):

- **KAROBIX basics (4):** What is KAROBIX; who can use it (notes Retail/Business are planned, not available); is it only billing; how to request a demo.
- **Billing and payments (6):** What POS includes; live gateways (no); payment modes (counter vs sandbox); refunds; card data (never stored); GST invoices.
- **Daily operations (7):** Waiters on Android (PWA, no APK); kitchen display; interrupted internet; owner monitoring (no AI predictions); multi-branch (no branch-pricing screen yet); Zomato/Swiggy/WhatsApp/accounting connectors (no); printing (browser print, no silent ESC-POS).
- **Setup, imports and security (4):** Onboarding and access; menu import; data protection; no automatic enquiry/demo emails.

Below: links to Product boundaries and Contact; CTA band.

### 2.9 Contact (`/contact`)

Hero lead: "Ask a question... Your message is saved in the KAROBIX system and the team replies using the details you share."

- **Official contact details column:** Email, Phone, Office address — each shows the configured value or "Pending approval." Text explains that phone/WhatsApp/email/office details are not invented.
- **What happens after you write:** three steps (stored with reference; team reviews and contacts; demo time confirmed personally).
- **Honesty note:** no automatic email confirmation is sent; the site never claims an email was delivered.
- **Form (`LeadForm kind="enquiry"`):** Your name*, Restaurant/business name*, Phone number*, Work email*, Business type* (select), Number of branches*, Message* (10–2000 chars). Consent note links to Privacy Policy. Button "Send enquiry"; loading "Saving request...".
- **Success state:** "Enquiry received", reference number, confirmation that the request is saved, that no automatic email was sent, and a "Send another request" button.
- CTA band.

### 2.10 Book a Demo (`/book-demo`)

Hero: "See KAROBIX with your own menu and floor." Aside "How this works" four steps ending with "You get a live walkthrough focused on your workflow"; explicit request-not-calendar note.

- **Form (`LeadForm kind="demo"`):** same required fields as enquiry; message optional ("Anything we should know before the walkthrough?"); optional Preferred date (today or later, request only) and Preferred time (Morning 10 am–1 pm, Afternoon 1–5 pm, Evening 5–8 pm, Any time; IST). Button "Request a demo". Note: "A demo request does not book a meeting automatically. The KAROBIX team will contact you to confirm a time."
- **Success state:** "Demo request received", reference (prefix `DEMO-`), explanation that no automatic email or calendar invitation was sent and no meeting is booked until the team confirms.
- **Aside:** walkthrough agenda (5 items), "Useful to keep ready" checklist, "Honest walkthrough" limits box, approved contact placeholders or "Pending approval".
- **Three honesty notes:** no instant meeting claim, no automatic email, details stay private (platform-admin-only).
- No fake calendar widget, no availability slots, no payment collection.

### 2.11 Legal pages

`/privacy`, `/terms`, `/cookies` share `LegalPage`:

- Hero with "Working draft · Updated 25 December 2026" and "Legal review pending."
- Prominent **Legal review placeholder** notice: draft prepared for the KAROBIX website; must be reviewed by qualified legal counsel once official legal entity, registered address, contact and jurisdiction are confirmed; not a certification/registration/compliance claim.
- **Contact and identity placeholders** table populated from site config or marked "Pending approval."
- **Privacy Policy (12 sections):** who we are; scope (restaurant controls its workspace data); information collected (enquiry/demo fields, request metadata for rate limiting/spam hash, workspace data, no card data); how used; consent/choices; sharing (hosting/database providers including Supabase where configured, authorised admins, owner-approved specialists, legal); retention; security; rights; children; changes; contact/grievance pending.
- **Terms of Service (12 sections):** acceptance; company identity (pending); website purpose and screens with sample data; enquiries/demo requests (not a booking, no automatic email); workspaces and acceptable use; product limits and third-party services; IP; disclaimers (no legal/tax advice); liability (subject to legal review); suspension/termination; governing law placeholder; changes/contact.
- **Cookie Policy (7 sections):** overview; what cookies/browser storage are; strictly necessary session cookie and security/rate-limit info; KAROBIX Go local storage (floor/menu cache, offline order queue, interface preferences; clearing data warning); analytics/advertising/third parties (no ad cookies/tracking pixels; future analytics updates policy); managing cookies and storage; contact placeholder.

---

## 3. Claim register — what may be said today

### Implemented and used in public copy

- Connected modules on one database: billing, orders/KOT, KDS, tables, menu, KAROBIX Go (installable PWA), inventory/stock ledger, recipes with deduction/reversal, suppliers/purchase orders/goods receipts, expenses, employees/attendance, customers/loyalty, analytics/14 reports with CSV export and browser print/PDF, Smart Import/OCR with draft approval, Document Centre, branches and branch-scoped roles, audit/activity logs, approvals, refunds/credit notes.
- GST invoices, tax-inclusive/exclusive pricing, CGST/SGST/IGST, sequential branch invoice prefixes, multiple payments per invoice.
- Refund remediation: remaining refundable balance calculated in integer paise, partial refunds allowed until fully refunded, over-refund rejection, pending refunds reserve balance, failed refunds do not change balances and can be retried, fully refunded payment/deposit locked from further refunds, credit notes and audit entries.
- Counter payment recording and clearly labelled sandbox gateway simulations only; live gateway processing/settlement/live refunds disabled.
- Offline queue in KAROBIX Go for new orders with client ID and unsynced state; no offline payment marking; rounds need connectivity; other screens need connectivity.
- Security: Argon2id password hashing, HttpOnly SameSite session cookie, server-side role/branch/tenant checks, no card data, encrypted gateway credentials never returned to browser, append-only audit entries, private document storage with logged downloads.
- White-glove onboarding tracker, 18-item launch checklist, owner-authorised time-limited specialist access with separate financial/employee data permissions.
- Browser Print / Save as PDF for invoices, credit notes and KOTs.

### Explicitly NOT claimed (listed as not built)

- Live payment gateway checkout, capture, settlement or live refunds.
- Zomato/Swiggy/own-website ordering connectors; kiosk/self-ordering; token display; rider tracking.
- WhatsApp or SMS messages; automatic email confirmations or calendar invites.
- Tally/Zoho/accounting sync.
- AI predictions/insights (analytics are deterministic totals).
- Native Android APK/AAB (Go is a PWA).
- Silent thermal/ESC-POS printer integration.
- Split-by-seat billing UI.
- Branch-only menu pricing screen.
- Separate KAROBIX Retail / KAROBIX Business products (mentioned only as planned, not available).

### Never to invent

Founder names or biographies, years of experience, founding year, customer counts, order volumes, revenue figures, ratings, awards, investor backing, registrations/CIN/GST numbers, office locations, milestones, phone/WhatsApp numbers, email addresses, customer logos or testimonials.

---

## 4. Owner-approval placeholders and how to replace them

The site reads these server environment variables (see `.env.example`). When blank, pages consistently display **"Pending approval"** or explanatory placeholder copy; no fake values are shown.

| Variable | Used for | Current placeholder behaviour |
|---|---|---|
| `PUBLIC_SITE_URL` | Canonical URLs, Open Graph URLs, sitemap/robots origin | Falls back to request origin; set the official HTTPS origin before launch |
| `PUBLIC_LEGAL_NAME` | Footer legal line, About facts, legal identity table | Shows "KAROBIX is a product name. Official legal entity and registration details are pending approval." / "Pending approval" |
| `PUBLIC_CONTACT_EMAIL` | Footer, Contact, Book a demo sidebar, legal pages | "Pending approval"; legal text says "the official email address once approved" |
| `PUBLIC_CONTACT_PHONE` | Footer, Contact, Book a demo sidebar, legal identity table | "Pending approval" |
| `PUBLIC_CONTACT_ADDRESS` | Footer, Contact, legal identity table, About facts | "Pending approval" |

**Still requiring owner approval before launch**

1. Official legal entity name, registered address, official email, official phone/WhatsApp (if any), support hours and grievance contact.
2. Founder/team biographies, founding year, incorporation/registration details and any certifications — only if the owner wants to publish verified facts.
3. Final Privacy Policy, Terms of Service, Cookie Policy and governing-law/jurisdiction wording from qualified legal counsel.
4. Any commercial claims (pricing/plans are not published on this site), customer logos/testimonials/case studies and metrics — none are published until verified and approved.
5. Domain name (e.g. final `.in`/`.com`) and hosting/proxy configuration; `PUBLIC_SITE_URL` and Google Search Console/Bing verification values.
6. Decision on whether to add a real email provider for lead notifications. The website currently stores leads only and says so.
7. Data retention period for website leads (the site currently says kept while useful for follow-up; no automated deletion job exists) and final specialist/legal policy references.
8. Social profile URLs for Organization `sameAs` (none are published today).

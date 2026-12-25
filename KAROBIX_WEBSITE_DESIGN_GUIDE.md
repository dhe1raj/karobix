# KAROBIX Website Design Guide

**Scope:** Public KAROBIX company website and product landing pages (marketing routes under `/`). The authenticated POS application keeps its own shell, navigation and visual system. Shared tokens (brand colours, body font) are reused, but marketing primitives live under the `mk-` prefix and are not imported into the POS layouts.

**Status:** Implemented and uncommitted. No public deployment or domain purchase has been done.

---

## 1. Brand intent

KAROBIX should read as a serious Indian business software company with a real, connected product, not an internal POS tool with a login page.

The visual direction is **editorial and practical**:

- Warm paper-like canvas (`#FFF8F1`) instead of generic SaaS grey/blue.
- A serif display voice (system serif stack) paired with the existing Inter-based application body font.
- Flat colour blocks and hairline rules instead of glassmorphism, blur, decorative gradients or floating card grids.
- Real KAROBIX screens with sample demo data wherever the product is shown.
- Plain, confident copy that states limits as clearly as capabilities.

No fake customer logos, testimonials, statistics, awards, partner badges or founder biographies are used anywhere on the site.

---

## 2. Colour system

The site uses the approved KAROBIX palette through existing Tailwind theme tokens.

| Role | Hex | Token / usage |
|---|---|---|
| Primary | `#E99652` | `brand-500` — primary CTA buttons, accent rules, step markers, logo tile |
| Soft | `#FCE8D5` | `brand-100` — connected-system band, icon wells, flat panels, OG panel |
| Background | `#FFF8F1` | `canvas` — page background and warm section alternation |
| White | `#FFFFFF` | Content sections, forms, cards and product screenshot frames |
| Main text | `#292521` | `ink-900` — headings, dark CTA bands, footer |
| Secondary text | `#79716B` | `ink-600` / `muted` — supporting copy, captions and metadata |
| Border | `#F0E2D5` | `line`, with `#EADBCB` section rules and `#D9C8B7` frame borders |

Supporting tints exist only as derived surface shades: `brand-50`, `brand-300` (on dark), `brand-700`/`brand-800` (accessible link and eyebrow text on light), `ink-950` (footer). Status colours are reserved for the platform admin lead badges.

**Rules**

- Do not add new decorative hues, gradient text, coloured glows or glass panels.
- Links and small brand-coloured text use `brand-800`/`brand-900` for contrast, not `brand-500`.
- Primary buttons pair `brand-500` with near-black text `#211e1b`; never white text on `brand-500`.
- Dark sections use `ink-900` with white headings and `brand-300` eyebrows.

---

## 3. Typography

Defined in `web/src/index.css` under the marketing primitives block.

| Style | Class | Family | Size | Use |
|---|---|---|---|---|
| Display XL | `.mk-display` | Iowan Old Style → Palatino Linotype → Book Antiqua → Palatino → Georgia → serif; weight 600 | `clamp(2.35rem, 1.45rem + 3.9vw, 4.9rem)` / 0.98 | Page hero H1 |
| Display section | `.mk-display-sm` | same serif | `clamp(2rem, 1.4rem + 2.3vw, 3.4rem)` / 1.02 | Section H2 |
| Heading 3 | `.mk-h3` | same serif | `clamp(1.35rem, 1.2rem + 0.7vw, 1.85rem)` / 1.12 | Sub-sections, module/feature titles |
| Lead | `.mk-lead` | body sans (Inter stack) | `clamp(1.02rem, 0.96rem + 0.3vw, 1.2rem)` / 1.65 | Hero and section intros |
| Eyebrow | `.mk-eyebrow` | body sans, 700, 11px | `letter-spacing: 0.16em`, uppercase, with 22px rule | Section labels (numbered on the home page) |
| Body | Tailwind text utilities | Inter stack | 13–15px body, 13.5–15.5px feature copy | Paragraphs, list rows |
| Caption / fine print | Tailwind text utilities | Inter stack | 11–12.5px `muted` | Screenshot captions, form notes, legal notices |
| Italic accent | `italic` on display headings | serif italic | inherited | Highlights the second half of hero/section headings; uses `brand-700` or white on dark |

**Hierarchy rules**

- One H1 per page, set through `PageIntro` or the home hero.
- Section headings are H2; modules, features and FAQ group titles are H3 where nested.
- Display headings use `text-wrap: balance`; prose is capped near `68–74ch` for readability.
- No all-caps body text. No letter-spaced paragraphs.

---

## 4. Layout and spacing

- **Container:** `.mk-wrap` — `max-width: 1220px`, centred, responsive padding `clamp(1.25rem, 3.6vw, 2.75rem)`.
- **Section rhythm:** `.mk-section` — vertical padding `clamp(3.75rem, 7vw, 7rem)`; page intros use `PageIntro` with responsive padding.
- **Alternation:** warm canvas → white → warm canvas → dark ink band, separated by 1px `#EADBCB` rules. Sections are not wrapped in repeated identical cards.
- **Editorial lists:** numbered ledger rows with serif italic numerals and bottom hairlines (problems, modules, onboarding steps, resources, legal sections) replace generic card grids.
- **Feature rows:** feature name + flat SVG glyph + "What it does" on the left, "The problem it solves" and "The benefit" on the right, separated by hairlines.
- **Hero:** split grid at `lg` (copy left, actual owner dashboard screenshot right); stacked on mobile with the screenshot after the CTAs. A flat soft-orange offset block sits behind the screenshot only from `sm` upward.
- **Dark bands:** role experiences (`HomePage`), common-ground band (`SolutionsPage`), and `CtaBand` use `ink-900` for pace and contrast.

### Breakpoints checked

The layout is designed mobile-first with Tailwind defaults: base (≤639), `sm` 640, `md` 768, `lg` 1024, `xl` 1280. The target QA widths are 320, 360, 390, 430, 768, 1024, 1366, 1440 and 1920 px; see `KAROBIX_WEBSITE_QA_REPORT.md` for measured results.

---

## 5. Header, navigation and footer

**Header (`web/src/marketing/MarketingLayout.tsx`)**

- Sticky top bar, height 68px on phones / 74px on `sm+`, canvas background with a bottom `#EADBCB` border.
- Brand lockup: `/logo.svg` tile + `KAROBIX` wordmark; small descriptor "Restaurant operating system" appears only at `xl`.
- Desktop navigation (from `lg`): Home, Product, Features, Solutions, About, Resources, FAQ, Contact. Active route gets an orange underline.
- Desktop actions: "Explore KAROBIX" secondary button appears at `xl`; "Book a demo" primary button appears from `lg`. Button labels use `whitespace-nowrap` so they never wrap; at 1280–1440px the logo, 8 links and 2 actions fit on one line without overlap (verified at 1024, 1366 and 1440). "Sign in" is intentionally not in the desktop header to protect that spacing; it remains in the mobile menu and footer (`Workspace sign in` → `/login`). Below `lg` the menu button opens the mobile panel.
- Mobile menu: 46px-tall rows, full-width "Book a demo" and "Explore KAROBIX" buttons, and a "Sign in to your workspace" link; closes on route change or Escape; trigger exposes `aria-expanded` and `aria-controls`.
- A "Skip to main content" link (`.mk-skip`) is the first focusable element and appears on keyboard focus.

**Footer**

- `ink-950` background with brand lockup, product description, and an "Official contact details" box that shows approved email/phone/address or the "Pending approval" note.
- Three link columns: Product, Company (includes Workspace sign in → `/login`), Legal (Privacy, Terms, Cookies).
- Bottom row: legal line (uses configured legal name when set, otherwise a pending-approval statement), legal links, and "Made for Indian restaurants."

**Separation from POS**

- Public navigation never appears inside the authenticated POS admin shell, KAROBIX Go or Kitchen board.
- The POS does not link back with marketing chrome except the "← Back to KAROBIX website" link on Login and Register pages.
- `/app` is the signed-in landing resolver; `/` is always the public home page.

---

## 6. Component library (`web/src/marketing/components.tsx`)

| Component | Purpose |
|---|---|
| `Container`, `Eyebrow`, `PageIntro` | Shared width, section label and hero/intro layout |
| `btnPrimary`, `btnSecondary`, `btnDark` | Button class tokens (min-height 48px, 7px radius, visible focus outline) |
| `ArrowLink`, `ArrowUpLink` | Inline text links with arrow icon and underline offset |
| `ProductShot` | Framed product window: browser bar, label, "Actual KAROBIX screen" stamp, `<img>` with width/height, lazy loading (eager for hero), caption below |
| `PhoneShot` | Rounded phone frame for KAROBIX Go screenshots (315×621 intrinsic) |
| `FaqAccordion` | Native `<details>/<summary>` disclosure with visible focus ring and rotating plus icon; no custom JS |
| `CheckRow` | Small-dot editorial list item |
| `CtaBand` | Dark closing band with Book a demo + Contact the team buttons |
| `LeadForm` (`LeadForm.tsx`) | Accessible contact/demo form with client validation, server errors, honeypot, idempotency key, loading state and honest success state |
| `SiteConfigProvider` / `useSiteConfig` (`site-config.tsx`) | Fetches `/api/public/site-config` and exposes approved site/legal/contact values or `null` placeholders |
| `usePageMeta` (`seo.ts`) | Client-side title, description, canonical, OG/Twitter, JSON-LD and robots updates |

**Feature illustrations (`FeaturesPage.tsx`)** — ten bespoke flat SVG glyphs (receipt, ticket, grid, box, people, chart, doc, branch, phone, shield) drawn as 40×40 line icons on a warm tile. They illustrate feature categories without pretending to be product screenshots.

---

## 7. Imagery and product visuals

All product imagery is saved in `web/public/product/` and was captured from the running KAROBIX application using demo sample data. The Freebuff preview badge at the top-left of raw captures was cropped out before conversion. Screens are labelled as actual KAROBIX screens in the UI and in captions.

| File | Screen | Dimensions | Used on |
|---|---|---|---|
| `dashboard.webp` | Owner Control dashboard (today) | 938×580 | Home hero, product overview, module 01, OG home |
| `billing.webp` | Billing counter | 1050×732 | Home product overview, module 02, features 01, solutions cafés |
| `kitchen.webp` | KAROBIX Kitchen board | 1050×733 | Home product overview, module 07, features 02, solutions QSR, OG product |
| `tables.webp` | Table floor plan | 938×580 | Module 04, features 03, solutions restaurants, OG solutions |
| `inventory.webp` | Inventory stock list | 938×580 | Module 08, features 04, solutions cloud kitchens |
| `reports.webp` | Reports screen | 938×580 | Module 13, features 06 |
| `branches.webp` | Branches and devices | 938×580 | Module 15, features 08, solutions multi-outlet |
| `smart-import.webp` | Smart Import review | 1050×732 | Module 14, features 07 |
| `go-tables.webp` | KAROBIX Go floor plan | 315×621 | Home overview/mobile, module 06, features 09, solutions restaurants, OG demo |
| `go-menu.webp` | KAROBIX Go menu | 315×621 | Home overview/mobile, module 06, features 09, OG demo |
| `invoice.webp` | Printable invoice | 1050×863 | Available in public assets; not used in current page layouts |

Captures were trimmed to remove the empty bottom canvas from the app viewport (for example the dashboard went from 938×866 to 938×580), so framed product shots do not show a large blank area. `ProductShot` derives intrinsic `width`/`height` from the `PRODUCT_IMAGE_SIZE` map in `components.tsx` (falling back to 938×580) and page overlays can still pass explicit sizes (the Go phone shots use 315×621). Product imagery totals 384 KB across the 11 WebP files.

**Open Graph images** (`web/public/og/`, 1200×630 PNG, generated with `tmp/make_og.py` during the build using the cropped screenshots; the script is a temporary build helper and is not part of the shipped app):

- `og-home.png` — hero headline + dashboard screenshot.
- `og-product.png` — product headline + Kitchen board screenshot.
- `og-solutions.png` — solutions headline + floor plan screenshot.
- `og-demo.png` — demo headline + two KAROBIX Go phone screens.

The OG design uses flat cream/soft-orange panels, Georgia/Segoe UI (Windows system fonts) and actual product screens. On non-Windows machines the generator falls back to PIL's default font; regenerate and compare before reuse.

**Rules for adding images**

- Use real screens or clearly labelled diagrams; never generate a fake dashboard and caption it as KAROBIX.
- Keep screenshots in WebP, set intrinsic `width`/`height`, and use `loading="lazy"` except the hero image.
- Do not use stock people photos, fabricated logos or computer-generated "customer" imagery.

---

## 8. Motion and interaction

- Transitions are limited to colour/border changes (`duration-150`) on buttons, links, table rows, and the FAQ plus icon.
- Opening the mobile menu and FAQ answers is immediate; no scroll-jacking, parallax, marquee or carousel.
- Hash links scroll to the target after route change (60ms timer in `MarketingLayout`) with `scroll-mt-24`/`scroll-mt-28` offsets to clear the sticky header.
- Route changes reset scroll to top unless a hash is present.
- No animation library is added.

---

## 9. Accessibility

- Skip link to `#main`; `main` is focusable (`tabIndex={-1}`).
- Semantic landmarks: `header`, `nav[aria-label]`, `main`, `footer`, `section` with heading hierarchy, `article` for feature rows, `ol` for ordered flows.
- Mobile menu trigger has `aria-label`, `aria-expanded`, `aria-controls`; Escape closes the menu.
- FAQ uses native `<details>`/`<summary>` so keyboard and screen-reader behaviour comes from the browser.
- Form fields have explicit `<label htmlFor>`, visible required markers plus `aria-required="true"` on required controls, hints linked by `aria-describedby`, `aria-invalid` on errors, `role="alert"` error text, visible focus styles and a focus move to the first invalid field on submit. The honeypot is off-screen, `tabIndex={-1}` and `aria-hidden`.
- Touch targets: primary/secondary buttons 48px min height; mobile menu rows 46px; platform admin controls use the existing 44px mobile controls.
- Focus outlines are explicit (`focus-visible:outline-2` with offset) on buttons, links, inputs, FAQ summaries and skip link.
- Colour contrast: brand text on cream/white uses `brand-800`/`ink-900`; muted text is reserved for supporting copy and captions; the dark bands use white/light warm grey text. Final WCAG audit has not been run; see QA report.

---

## 10. Page compositions

| Route | Composition highlights |
|---|---|
| `/` | Split hero → four daily-friction problems → Meet KAROBIX with "is / is not" lists → 6-step connected order flow on soft orange → four alternating product overview rows (Owner Control, Billing, Kitchen, KAROBIX Go) → 16-module two-column ledger → 5-step getting started → dark role experiences (owners, cashiers, waiters, kitchen) → benefits ledger → mobile/desktop with phone shots → onboarding help + "what to keep ready" → FAQ accordion → `CtaBand` |
| `/product` | Page intro with "Current release" card → what it is + three shared-record chips → jump index for 16 modules → alternating module articles with real screens where available → "How information flows" 6-step detail + "What moves between modules" ledger → "What KAROBIX does not do today" boundary list → CTA |
| `/features` | Feature-group jump nav → 10 category sections, each with intro, real screen or design-note panel, and feature rows (glyph + what / problem / benefit) → dark "start with the floor" band → CTA |
| `/solutions` | Segment jump nav → 5 segment sections (restaurants, cafés, QSR, cloud kitchens, multi-outlet) with day needs, fit list, "Reality check" panel and screenshot → dark common-ground band → CTA |
| `/about` | Page intro → who we are → why we are building it (5 focus rows) → 6 product principles → vision + "Ambition is not availability" note → company facts placeholder table → CTA |
| `/how-it-works` | Intro with "No instant booking claim" card → 8-step journey (numbered, phase, detail, help note) → implementation help cards (owner-controlled access) → preparation checklist → CTA |
| `/resources` | Sticky side index + six guides (launch checklist, module adoption order, offline Go, payments/refunds, Smart Import, access control) → CTA |
| `/faq` | Intro + section jump nav → four FAQ groups with native accordions → "not covered" link band → CTA |
| `/contact` | Intro → contact-details placeholder column with "what happens after you write" steps → inline `LeadForm` (enquiry) → CTA |
| `/book-demo` | Intro with "How this works" card (no calendar claim) → `LeadForm` (demo) + agenda, preparation list, honest limits and approved-contact placeholders → three honesty notes |
| `/privacy`, `/terms`, `/cookies` | `LegalPage` component with draft date, legal-review placeholder notice, configurable identity/contact table, sticky table of contents (desktop), numbered sections and cross-links |
| `*` | `NotFound` inside the marketing layout with links to home and workspace sign-in |

---

## 11. Platform admin lead UI (internal, not public brand)

`web/src/pages/PlatformPage.tsx` keeps the existing POS visual system (Card, Badge, Tabs, TableWrap, Modal) because it is an internal operations screen:

- Tabs: Organisations (unchanged overview) and Website leads.
- Status segmented pills with counts; search by reference/name/business/email/phone; request type filter; Reset.
- Leads table: reference, type, contact, business, branch count, status, received date, Open action.
- Detail modal: full contact/business/message details, status and internal-notes editor, and an audit trail list of lead events (`WEBSITE_ENQUIRY_RECEIVED`, `WEBSITE_DEMO_REQUESTED`, `WEBSITE_LEAD_UPDATED`).
- No delete action is exposed.

---

## 12. Design guardrails (do not regress)

1. No fabricated company facts, statistics, logos, testimonials, awards, phone numbers, emails or addresses. Use the configurable placeholders.
2. Do not present planned or disabled capabilities (live gateway processing, aggregator connectors, WhatsApp/SMS, accounting sync, AI insights, native APK, thermal ESC/POS printing, split-by-seat UI, branch menu-pricing screen) as available.
3. Keep the public marketing layout separate from `AdminLayout`, `GoLayout` and the kitchen board.
4. Keep actual screenshots tied to their "Actual KAROBIX screen" frame; do not replace them with illustrative mockups unless clearly labelled.
5. Keep copy plain and specific; avoid superlatives and unsupported performance claims.

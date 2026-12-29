# KAROBIX SEO, GEO and Search Visibility Audit and Plan

Date of baseline audit: 29 December 2026
Sites reviewed: `https://karobix.in` (public marketing), `https://app.karobix.in` (application), `https://demo.karobix.in` (public demo).

This document records the baseline before changes, the keyword map, the work completed, the checks run, and the remaining access requirements. Exact keyword volumes, ranking data and AI citation counts are not invented. Where third-party accounts are needed, the requirement is listed.

---

## 1. Baseline audit (before changes)

### 1.1 karobix.in (public marketing website)

What already worked:
- Per-page title, description, canonical, Open Graph and Twitter tags for 13 routes via `web/seo.json` and `server/lib/website-meta.ts`.
- `robots.txt`, `sitemap.xml` (13 URLs), trailing-slash 301 redirects (`/about` -> `/about/`), `www` -> non-`www` 301, HTTP -> HTTPS 301, real 404 status for unknown paths.
- Product screenshots in WebP with width/height and lazy loading; one H1 on existing pages; skip link and semantic header/footer.
- Organization, WebSite, BreadcrumbList, SoftwareApplication and FAQPage JSON-LD on existing pages.

Problems found:
1. JavaScript-only content. Every marketing route returned the same small HTML shell with a loading splash and an empty `#root`. Googlebot could render it, but Bingbot and many AI crawlers could not reliably read the page content from HTML.
2. No topic landing pages for the commercial search terms (POS, billing/GST, inventory, KOT, online orders, ordering website, cloud kitchen, multi-outlet, small-business management). One `/product` page and one `/solutions` page had to cover every intent.
3. One long `/resources` page with anchored guides; no indexable article URLs, article schema or author/dates.
4. Thin structured data: Organization had no contact point, area served, topics or brand disambiguation. No page-level FAQ schema on topic pages.
5. `robots.txt` had a single `User-agent: *` group. AI search crawlers were not explicitly addressed, and AI training crawlers were allowed by default as a side effect.
6. No Google Search Console or Bing Webmaster verification, no GA4, no IndexNow key, no conversion event hooks.
7. `/index.html` returned 200 (duplicate of `/`, mitigated by canonical but not redirected).
8. No explicit brand-confusion statement; similar-named businesses rank for "KAROBIX".

### 1.2 app.karobix.in (application)

1. Served the marketing `robots.txt` (allow-list) on the app domain, including a sitemap pointing to `karobix.in` URLs.
2. Root HTML was `noindex,nofollow` by meta tag, but there was no `X-Robots-Tag` header. Several private routes (`/pos`, `/support`, `/online-orders`, `/reset-password/`, `/forgot-password`, `/order/`) were missing from the disallow list.
3. `/sitemap.xml` returned the marketing sitemap with 13 `karobix.in` URLs.
4. Public restaurant ordering pages (`/order/:slug`) always received the generic "Sign in" noindex metadata. Published restaurants could not be indexed with useful metadata, and unpublished slugs returned a 200 sign-in shell.

### 1.3 demo.karobix.in (public demo)

1. Same marketing `robots.txt` and `sitemap.xml` were served.
2. Root HTML was noindex with a public-demo flag, but crawlers were not blocked at robots.txt level. The demo uses synthetic data and must not be indexed.

### 1.4 Brand-name conflict in search results

Verified on 29 December 2026:
- `karobix.biz` is a 360-degree business software suite from Erasoft Solution Pvt. Ltd. (Nepal) covering POS, accounting, restaurant and factory ERP. This is the closest name and category conflict.
- `karobix.com` is KAROBIX LTD (United Kingdom), an online store for home, kitchen and lifestyle products. Crunchbase lists it as `KAROBIX LTD`.
- `karobarix.com` is a commerce operations product for online sellers.
- `kariburestaurantsoftware.com` is an unrelated restaurant POS brand.
- A manual web search for "KAROBIX restaurant software" returned Karobarix, Karibu, Karobix Ltd (karobix.com) and other similar names, not `karobix.in`.

Conclusion: `karobix.in` is an independent Indian restaurant software product and is not affiliated with any of these businesses. The brand identity statement is now published on `/about`, `/faq` and in Organization JSON-LD, plus `llms.txt`, with official contact details `hello@karobix.in` and `+91 6281778146`.

### 1.5 Local business identity baseline

Verified and publishable today: brand name KAROBIX, website `karobix.in`, email `hello@karobix.in`, phone `+91 6281778146`, mobile numbers `+91 6305863738`, `+91 9391642204`, `+91 9346264542`, market India.

Not yet available: approved legal entity name, registered address, GSTIN, founder identities, social profiles. Because of this, no LocalBusiness schema, Google Business Profile or Bing Places listing was created. Creating those without a verified address or eligibility would be misleading.

---

## 2. Keyword research and page-to-keyword map

Research basis: live SERP review of Indian restaurant software terms on 29 December 2026, competitor pricing/feature pages (Petpooja, Restroworks, DotPe, Gofrugal, Zoho POS, Vyapar, LimeTray and others) and the product's actual capabilities. Exact India monthly search volumes require Google Keyword Planner access, which is not available in this session; no volumes are invented.

| Primary keyword (India) | Intent | Target page | Supporting keywords | Competition (observed) |
| --- | --- | --- | --- | --- |
| restaurant POS software India | Commercial investigation | `/restaurant-pos-software` | restaurant billing POS, POS system for restaurant | High (Petpooja, Gofrugal, Zoho POS, DotPe) |
| restaurant management software | Commercial investigation | `/restaurant-management-software` | restaurant software for small business, restaurant management system | High (Restroworks, Petpooja, DotPe) |
| restaurant billing software / GST | Commercial | `/restaurant-billing-software` | restaurant GST billing software, restaurant bill software | High (Vyapar, Zoho POS, Tally-linked tools) |
| restaurant inventory management software | Commercial | `/restaurant-inventory-management-software` | restaurant stock management, recipe costing | Medium |
| KOT software / kitchen display software | Commercial | `/kot-and-kitchen-display-software` | kitchen order ticket system, restaurant KDS | Medium |
| restaurant online order management | Commercial | `/restaurant-online-order-management-software` | online order system for restaurant | Medium-High (aggregator-linked tools) |
| restaurant ordering website software | Commercial | `/restaurant-ordering-website-software` | direct ordering page, online menu ordering | Medium (DotPe, LimeTray, POSist) |
| cloud kitchen management software | Commercial | `/cloud-kitchen-management-software` | cloud kitchen POS, cloud kitchen inventory | Medium |
| multi-outlet restaurant management | Commercial | `/multi-outlet-restaurant-management-software` | multi-branch restaurant software, chain restaurant POS | Medium-High |
| restaurant software for small businesses | Commercial | `/restaurant-management-software` (secondary) | small restaurant billing app | High |

Supporting guides (informational intent, each links to the commercial pages):
- `/resources/how-to-choose-restaurant-pos-software-india`
- `/resources/restaurant-gst-billing-guide`
- `/resources/kot-and-kitchen-display-station-routing`
- `/resources/recipe-linked-restaurant-inventory`
- `/resources/direct-ordering-website-vs-aggregators`
- `/resources/cloud-kitchen-operating-stack-india`

Core pages keep distinct roles: `/product` = product tour / operating system overview; `/features` = feature reference; `/solutions` = business format hub; landing pages = one problem keyword each. No two pages target the same primary keyword.

---

## 3. Changes implemented

### 3.1 Technical SEO
- Build-time prerendering of all 28 public marketing pages to static HTML (crawlable body content, one H1, full internal links) using `web/src/entry-server.tsx` and a Vite build plugin.
- Unique title and meta description for every public page (validated by test). Canonicals match Hostinger trailing-slash URLs. Open Graph with `og:locale=en_IN` and article type for guides.
- Keyword landing pages and article pages added to the shared manifest, static HTML generation, `sitemap.xml` (28 URLs) and internal links (header, footer, product/solutions/resources pages, in-page related links).
- Structured data: Organization (with contact point, area served, topics, brand disambiguation), WebSite, BreadcrumbList (multi-level), SoftwareApplication with feature lists, FAQPage, Article, CollectionPage. JSON-LD matches visible content. No fake ratings, reviews, offers or certifications.
- Marketing `robots.txt` rewritten: public pages allowed; private app paths, `/api/`, ordering and tracking routes disallowed; AI search crawlers explicitly allowed; AI training crawlers blocked by default.
- App and demo robots fixed: app allows only `/assets/` and `/order/` (tracking blocked by `Disallow: /order/*/track/`) and links to its own sitemap; demo is `Disallow: /`. `X-Robots-Tag: noindex, nofollow` added to app/demo HTML; `/sitemap.xml` on app lists only published direct ordering pages and returns 404 on the demo.
- Public restaurant ordering pages: published pages (active restaurant, direct ordering enabled, platform flag enabled, at least one active category with an available dish) receive indexable metadata, canonical, Restaurant + Menu + WebPage JSON-LD and appear in the app sitemap. Unpublished slugs and tracking pages stay `noindex`.
- Performance: hero image preload on home, existing WebP screenshots with dimensions, lazy loading and alt text; inline JSON-LD CSP hashed at build; external analytics domains allowed in CSP only when GA4 is configured.
- Accessibility/semantics: single H1, H2/H3 hierarchy, lists, tables, FAQ `<details>`, skip link, 44 px phone links preserved.

### 3.2 GEO
- `robots.txt` separates AI search/citation crawlers (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Perplexity-User`, `Googlebot`, `Bingbot`, `Claude-SearchBot`, `Claude-User`, `DuckDuckBot`) from training crawlers (`GPTBot`, `Google-Extended`, `CCBot`, `ClaudeBot`, `Applebot-Extended`, `Bytespider`, `meta-externalagent`, `Amazonbot`, `cohere-ai`, `Diffbot`). The owner can change the training policy in `server/lib/website-meta.ts`.
- Clear factual answers on what KAROBIX is, who it is for, what it does, how onboarding/billing/kitchen/stock connect, how to book a demo and how to contact the team. Current limits are stated on every landing page.
- `/llms.txt` generated with a plain-text factual summary and links (supplementary only; not treated as a ranking technique).
- Brand disambiguation published visibly and in structured data.

### 3.3 Local SEO
- Consistent NAP (name, email, phone, mobile numbers, website) across footer, contact, about, structured data and llms.txt.
- Service area (India) declared in Organization schema.
- No fake locations, no city pages, no LocalBusiness schema, no Google Business Profile or Bing Places listing because verified address/legal entity is not available yet.

### 3.4 Analytics, verification and IndexNow (build-ready)
- GA4 is wired behind `VITE_GA4_MEASUREMENT_ID`; no script is loaded when unset. Even when set, tracking loads only on `karobix.in` (not `www`, `app`, `demo` or preview hosts). Page views are sent manually with `send_page_view: false` on load and on in-app route changes, with query strings and hashes removed. Events: `page_view`, `demo_request` (demo form saved), `contact_form_submit` (enquiry form saved), `phone_click`, `email_click`, `whatsapp_click`, `demo_click`, `demo_cta_click`. Duplicate form responses and rapid double clicks send no extra event. The payload allowlist sends only `page_path`, `page_location`, `page_title`, `link_url`, `form_type` and `source_page`: no names, emails, phone numbers, messages, order details or reference numbers.
- In GA4 Admin, turn OFF the enhanced measurement option "Page changes based on browser history events" so route changes are not counted twice. Mark `demo_request` and `contact_form_submit` as key events. `whatsapp_click` fires only when a WhatsApp link exists on the site; none exists today.
- Google Search Console meta verification reads `GOOGLE_SITE_VERIFICATION` (or `VITE_GOOGLE_SITE_VERIFICATION`) at marketing build. Bing reads `BING_SITE_VERIFICATION` (or `VITE_BING_SITE_VERIFICATION`) and renders `<meta name="msvalidate.01">` on every marketing page. The sitemap is `https://karobix.in/sitemap.xml`.
- IndexNow key file is published at `web/public/<key>.txt`; script `scripts/indexnow-submit.ts` submits specific URLs or `--all` from the live sitemap after checking the key file is live.

---

## 4. Access still required from the owner

| Item | What is needed | Why it is blocked now |
| --- | --- | --- |
| Google Search Console | Owner/manager access to a `karobix.in` property, or the verification token for the `GOOGLE_SITE_VERIFICATION` build variable (or DNS TXT access) | No Google account access in this session; verification cannot be claimed without it |
| Bing Webmaster Tools | Owner access to add `karobix.in` (or import from GSC), the `BING_SITE_VERIFICATION` token, then submit `https://karobix.in/sitemap.xml` and confirm ownership | No Bing account access or token supplied |
| Google Analytics 4 | GA4 property Measurement ID (`G-XXXXXXXXXX`) set as `VITE_GA4_MEASUREMENT_ID` in the marketing build environment, then mark `demo_request` and `contact_form_submit` as key events and turn off history-based page changes | No GA4 property access or ID supplied |
| Google Business Profile / Bing Places | Approved legal entity name, registered address, GSTIN, eligibility confirmation (customer-facing or service-area business), owner Google/Microsoft account | Legal entity and address are still "pending approval" on the website |
| Brand profiles / backlinks | Confirmed official social profiles and any genuine partner/press pages for `sameAs` and outreach | None verified; must not be invented |
| Keyword volumes | Google Keyword Planner / Search Console query data access | Only qualitative SERP research was possible |

Public marketing identifiers can be set in the tracked `web`-root file `.env.marketing` (`VITE_GA4_MEASUREMENT_ID`, `BING_SITE_VERIFICATION`). The marketing build reads that file; shell or Hostinger build env vars win when both are present. App and demo builds ignore it. Do not put secrets in it: its values appear in public page source. After adding values, rebuild and redeploy.

---

## 5. Verification performed (local builds, 29 December 2026)

- `bun run typecheck`: pass.
- `bun test`: 178 pass, 11 skip (gated PostgreSQL/Storage tests), 0 fail, including 11 new SEO tests.
- `bun run build` and `bun run build:marketing`: pass; 28 marketing pages prerendered.
- `tmp/seo_check.py` on the production-style static build and local app server: 28/28 pages with unique title, description, canonical, index robots, CSP, one H1, prerendered content, valid JSON-LD; 33 internal links checked, 0 broken; desktop + mobile browser pass with 0 console/page errors and 0 overflow; demo form validation checked; published and unpublished direct ordering metadata checked; sitemap, robots, llms.txt and IndexNow key checked. Report: `tmp/seo_check_report.json`.
- App login page and published sample ordering page rendered in Playwright with no unexpected errors. Test data stayed in the local temp SQLite database only; production data was not modified.
- Analytics/GEO follow-up (29 December 2026): `server/tests/analytics.test.ts` (12 tests) pass; `bun run typecheck` passes; `VITE_GA4_MEASUREMENT_ID=G-TEST123456 bun run build:marketing` and `bun run build` pass. `tmp/ga4_check.py` (35 checks, 0 failed) ran against the production-style marketing build under intercepted hosts with a synthetic GA4 ID: `page_view` on load and SPA route change, `demo_request`, `contact_form_submit`, `phone_click`, `email_click`, `whatsapp_click` and `demo_click` fire once; double clicks, double form submits and duplicate server responses send no extra conversion; no customer PII appears in event params or GA4 collect requests; collect requests use the configured ID and `npa=1`; no analytics dataLayer or Google requests occur on `www`, `app`, `demo` or preview hosts; the app build has no GSC file and no analytics CSP. GA4 collect requests were captured locally, not sent to Google.
- Not verified yet: live GA4 property data/Realtime, a real `VITE_GA4_MEASUREMENT_ID`, Bing ownership and Bing sitemap submission. These need the owner's GA4 Measurement ID and Bing token/account access (section 4).
- Tracked `.env.marketing` config check: with test values in `.env.marketing`, the marketing build injected the `msvalidate.01` meta tag on pages and analytics CSP, while the app build stayed free of the test GA4 ID and meta tag. Restored to empty values before commit.

---

## 6. Measurable 30 / 60 / 90-day plan

### First 30 days — make the site discoverable
- Deploy the release and confirm live pages, robots, sitemap, llms.txt and IndexNow key.
- Get GSC and Bing Webmaster access; verify `karobix.in`; submit `https://karobix.in/sitemap.xml`; request indexing for the 9 landing pages, 6 guides and core pages.
- Run `bun run scripts/indexnow-submit.ts --all` and confirm HTTP 200/202.
- Add GA4 Measurement ID and mark `generate_lead`, `phone_click`, `demo_click` as key events. Record the first organic demo enquiry with its landing page.
- If address/entity is approved, create Google Business Profile and Bing Places with identical details.
- Run the monthly baseline test set (below) and record actual appearances in a dated log.

### Days 31–60 — improve relevance and conversion
- Review GSC queries, impressions, CTR and indexed-page report. Fix any page not indexed, canonical mismatch or soft 404.
- Rewrite titles/descriptions of pages with impressions but low CTR using real query wording.
- Add 2–3 new guides answering actual sales questions from demos; link each to its landing page.
- Improve landing pages that receive traffic but few demo clicks (copy, screenshots, FAQ). Publish 5–10 genuine directory/industry listings where a real profile is allowed.
- Check Core Web Vitals in GSC for mobile and fix any slow LCP/CLS on the most visited pages.

### Days 61–90 — build authority and compounding traffic
- Publish 2–3 more original resources (comparison checklists, operating playbooks) with real product screenshots.
- Pursue legitimate editorial mentions or partner pages; no paid spam links or link schemes.
- Review keyword map: consolidate any pages competing for the same query; add pages only where real demand and unique product coverage exist.
- Review organic conversions, branded vs non-branded queries, AI search citation checks and referring domains; set the next quarter's targets from measured data.

### Monthly visibility test set (record date, engine, query, appears yes/no, cited URL, competitors)
Search engines: Google, Bing, ChatGPT Search, Perplexity.
1. KAROBIX
2. KAROBIX restaurant software
3. KAROBIX restaurant POS India
4. restaurant POS software India
5. restaurant billing software GST India
6. restaurant management software India
7. cloud kitchen management software India
8. KOT and kitchen display software India
9. restaurant inventory management software India
10. restaurant ordering website software India

Use `docs/KAROBIX_SEO_VISIBILITY_LOG.csv` to log results. Never estimate a position or citation that was not observed; write "not seen" when absent.

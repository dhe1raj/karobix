# KAROBIX Website SEO Report

**Scope:** Technical and on-page SEO for the public KAROBIX marketing website. The authenticated POS application remains `noindex,nofollow` and is excluded from the sitemap and crawl paths.

**Status:** Implemented and uncommitted. Verification was performed against the local production build served on `127.0.0.1:3210`; results are listed in section 8. No public deployment, domain purchase or search-console submission has been made.

---

## 1. Architecture

The site keeps the existing React + Vite single-page application and Bun/Hono server; no new frontend framework or SSR runtime was added.

- **Single metadata source:** `web/seo.json` holds site name, default image and 13 public route entries (`title`, `description`, `image`, `changefreq`, `priority`).
- **Build step:** A small Vite plugin in `vite.config.ts` copies `web/seo.json` to `dist/seo.json`, and the public assets (`robots.txt`, `og/`, `product/`) are copied to `dist/`.
- **Server-side `<head>` injection:** `server/index.ts` handles SPA requests by calling `renderHtmlWithMeta()` from `server/lib/website-meta.ts` before sending `dist/index.html`. It replaces the title, description and robots meta and injects canonical, Open Graph, Twitter Card and JSON-LD tags with `data-kb-seo="1"` markers. This gives crawlers and social unfurlers the right `<head>` on first response even though the page body renders client-side.
- **Client-side navigation:** `usePageMeta()` in `web/src/marketing/seo.ts` updates the same tags (marked `data-kb-client-seo="1"`), replaces previous route JSON-LD, and sets `robots=index,follow` when users move between public pages inside the SPA.
- **Origin control:** `publicOrigin()` uses `PUBLIC_SITE_URL` when set (trimmed, no trailing slash); otherwise it derives the origin from the request (`x-forwarded-proto`/`x-forwarded-host`/`host`). Set `PUBLIC_SITE_URL` to the official HTTPS origin before launch so canonicals, OG URLs and sitemap entries are absolute and stable.
- **App route protection from indexing:** `robots.txt` disallows `/api/`, `/app`, `/login`, `/register`, `/onboarding`, `/invite/`, `/platform`, and all operational app paths (`/dashboard`, `/orders`, `/tables`, `/billing`, `/invoices`, `/payments`, `/menu`, `/inventory`, `/suppliers`, `/customers`, `/employees`, `/attendance`, `/expenses`, `/analytics`, `/reports`, `/branches`, `/integrations`, `/settings`, `/audit`, `/imports`, `/documents`, `/implementation`, `/help`, `/onboarding-tracker`, `/kitchen`, `/go`). The server injects `<meta name="robots" content="noindex,nofollow">` for any path not in `web/seo.json`.

---

## 2. Routes and metadata

All 13 public routes have a unique title, unique meta description, OG image and canonical path.

| Route | Title | OG image | Sitemap priority / changefreq |
|---|---|---|---|
| `/` | KAROBIX \| Restaurant operating system for Indian restaurants | `/og/og-home.png` | 1.0 / weekly |
| `/product` | Product \| One connected restaurant operating system \| KAROBIX | `/og/og-product.png` | 0.9 / monthly |
| `/features` | Features \| Restaurant billing, kitchen, inventory and reports \| KAROBIX | `/og/og-product.png` | 0.9 / monthly |
| `/solutions` | Solutions for restaurants, cafes, QSRs and cloud kitchens \| KAROBIX | `/og/og-solutions.png` | 0.8 / monthly |
| `/about` | About KAROBIX \| Building connected restaurant operations | `/og/og-home.png` | 0.6 / monthly |
| `/how-it-works` | How KAROBIX works \| From demo request to first bill | `/og/og-demo.png` | 0.8 / monthly |
| `/resources` | Resources \| Plan your KAROBIX rollout | `/og/og-product.png` | 0.6 / monthly |
| `/faq` | FAQ \| KAROBIX restaurant software questions answered | `/og/og-home.png` | 0.7 / monthly |
| `/contact` | Contact KAROBIX \| Talk to the team | `/og/og-demo.png` | 0.8 / monthly |
| `/book-demo` | Book a KAROBIX demo \| See the restaurant platform | `/og/og-demo.png` | 0.9 / monthly |
| `/privacy` | Privacy Policy \| KAROBIX | `/og/og-home.png` | 0.2 / yearly |
| `/terms` | Terms of Service \| KAROBIX | `/og/og-home.png` | 0.2 / yearly |
| `/cookies` | Cookie Policy \| KAROBIX | `/og/og-home.png` | 0.2 / yearly |

Titles stay under ~70 characters at the brand end (product/page descriptor first, `| KAROBIX` last); descriptions are written for clarity and stay near 150–170 characters. The about description deliberately says "current stage" and does not claim company history.

---

## 3. Open Graph, Twitter and social images

For each public route the head includes:

- `og:site_name` (`KAROBIX`), `og:type` (`website`), `og:title`, `og:description`, `og:url` (canonical), `og:image` (absolute URL), `og:image:width` 1200, `og:image:height` 630, `og:image:alt`.
- `twitter:card=summary_large_image`, `twitter:title`, `twitter:description`, `twitter:image`.
- `<link rel="canonical" href="...">`.

**Social images:** four 1200×630 PNGs were generated in `web/public/og/`:

| File | Content | Size |
|---|---|---|
| `og-home.png` | Hero headline "Run your restaurant. Not a dozen disconnected tools." + owner dashboard screenshot | ~88.5 KB (88,522 bytes) |
| `og-product.png` | "One connected restaurant operating system." + Kitchen board screenshot | ~73.7 KB (73,728 bytes) |
| `og-solutions.png` | "Built for the way Indian food businesses run." + floor plan screenshot | ~79.6 KB (79,596 bytes) |
| `og-demo.png` | "See KAROBIX with your own menu and floor." + KAROBIX Go phone screens | ~148.7 KB (148,664 bytes) |

Each uses flat cream/soft-orange panels, the KAROBIX wordmark, Georgia headlines, Segoe UI supporting text and real product screenshots. No fake logos or statistics appear.

---

## 4. Structured data (JSON-LD)

Injected server-side for public routes and mirrored/updated client-side on navigation:

- **Organization** on every public page: `@id: {origin}/#organization`, `name: KAROBIX`, `url: origin`, `logo: {origin}/icon-512.png`. No address, phone, founder, sameAs or legal name is invented; those fields are intentionally omitted until owner-approved.
- **WebSite** on `/` with name, URL and description.
- **BreadcrumbList** on every non-home public route: Home → page title segment.
- **SoftwareApplication** on `/product` and `/features`: name KAROBIX, `applicationCategory: BusinessApplication`, `operatingSystem: Web browser, Android PWA`, description, URL, image. No aggregateRating or offers (pricing is not published).
- **FAQPage** on `/faq` with all 21 questions and accepted answers, generated by `faqPageJsonLd()` from the same FAQ content rendered on the page.

No Review, AggregateRating, LocalBusiness, Person or priceOffer schema is used because the underlying facts are not verified/published.

---

## 5. Sitemap and robots

- **`/sitemap.xml`** (dynamic, `application/xml; charset=utf-8`, `cache-control: public, max-age=3600`): generated from `web/seo.json` keys, absolute `<loc>` using `publicOrigin`, `lastmod` = request date, `changefreq` and `priority` from the manifest. Contains only the 13 public routes; no app or API URLs.
- **`/robots.txt`** (dynamic, `text/plain; charset=utf-8`, cache 3600): `User-agent: *`, `Allow: /`, disallow list for API and app routes as listed in section 1, then `Sitemap: {origin}/sitemap.xml`.
- A static copy exists at `web/public/robots.txt` for preview hosting (e.g. Vite dev server) without the Bun server; at runtime the server route matches first and emits the origin-aware version.
- Static SPA fallback returns `index.html` with server-injected meta for known public paths, and `noindex,nofollow` + generic "KAROBIX Workspace" metadata for unknown/app paths. The SPA itself renders the marketing 404 page for unknown paths.

---

## 6. On-page structure and content SEO

- One H1 per page (hero headline). Section headings are H2; modules, features and FAQ group headings are H3 where nested.
- Descriptive internal anchor text (module names, feature names, guide titles) instead of "click here".
- Long-form, original copy on `/product` (16 modules + data flow + limits), `/features` (10 groups, 47 features), `/resources` (6 guides), `/faq` (21 Q&As), `/how-it-works` (8 steps) targets real restaurant-owner questions without keyword stuffing.
- Every page includes a clear conversion path (`Book a demo` header CTA, footer CTA or `CtaBand`) and links to related pages.
- Footer link columns expose Product, Company and Legal pages to crawlers.
- Honest content is treated as a trust signal: limits and placeholders are stated rather than hidden.

---

## 7. Performance and image optimisation

- Product imagery converted to WebP (11 files in `web/public/product/`, total 384 KB; individual files 21–62 KB). Captures were trimmed to remove empty bottom canvas before conversion: dashboard/tables/inventory/reports/branches 938×580; billing 1050×732; kitchen 1050×733; smart-import 1050×732; go phone screens 315×621; invoice 1050×863 (not used in current page layouts).
- Every product/phone image has explicit intrinsic `width`/`height` to prevent layout shift. Hero dashboard image is `loading="eager"` + `decoding="async"`; all other product images use `loading="lazy"` (`PhoneShot` lazy by default).
- OG PNGs are optimised and modest in size (~71–146 KB each) and only fetched by social scrapers, not page loads.
- Route-level code splitting with `React.lazy` for all marketing pages, the marketing layout, legal component and POS pages. Shared marketing components (`components.tsx`, ~6 KB gzip) and page chunks are small; main entry is ~269.9 KB minified / ~81.6 KB gzip (includes existing app shell/auth/router/UI used by POS routes). Largest marketing page chunk is FeaturesPage at ~29.8 KB minified / ~10.5 KB gzip; HomePage ~28.9 KB / ~7.9 KB gzip. The chart library (`AreaChart` chunk ~409.5 KB minified / ~112 KB gzip) is only loaded for authenticated pages that use charts, not on marketing routes.
- No external font CDN, analytics script, tag manager, icon font or animation library is loaded. System serif/sans stacks only.
- No new backend dependency; metadata injection and sitemap generation are plain Node/Bun code.

**Build note:** `bun run build` output at the time of writing: 2069 modules transformed, built in ~8s. See `KAROBIX_WEBSITE_IMPLEMENTATION_REPORT.md` for the full build/test summary.

---

## 8. Verification performed

Verified on 25 December 2026 against the local production build served on `http://127.0.0.1:3210` (built with `bun run build`, served by the Bun server). `bun tmp/verify_site.ts` exited 0 with `ALL_SITE_CHECKS_PASSED`; supplemental checks (`cmp`, `curl`) confirmed manifest identity and single meta tags.

- [x] `GET /robots.txt` → 200 `text/plain`; includes `User-agent: *`, `Allow: /`, the app/API disallow list and `Sitemap: http://127.0.0.1:3210/sitemap.xml` (origin derived from the request; set `PUBLIC_SITE_URL` for the official domain).
- [x] `GET /sitemap.xml` → 200 XML with 13 `<loc>` entries, only the 13 public routes, no app/API URLs.
- [x] All 13 public routes returned 200 with the expected server-injected `<title>`, meta description, canonical, Open Graph and Twitter tags, and JSON-LD (`Organization` + `WebSite` on `/`; `Organization` + `BreadcrumbList` + `SoftwareApplication` on `/product` and `/features`; `Organization` + `BreadcrumbList` + `FAQPage` on `/faq`; `Organization` + `BreadcrumbList` on the other routes). The expected H1 and footer rendered client-side on each route.
- [x] `/dashboard`, `/login`, `/app`, `/not-a-real-page` and `/platform` returned `noindex,nofollow` from the server.
- [x] OG image URLs resolved with 200 `image/png` at 1200×630: `og-home.png` 88,522 bytes; `og-product.png` 73,728 bytes; `og-solutions.png` 79,596 bytes; `og-demo.png` 148,664 bytes.
- [x] `web/seo.json` and `dist/seo.json` are byte-identical (`cmp` exit 0) with 13 pages.
- [x] No duplicate metadata on `/`: one `<title>`, one `name="description"`, one `name="robots"` and one `rel="canonical"` in the served HTML.
- [x] The 10 product images referenced by the site returned 200; `/api/public/site-config` returned placeholders (`legalName: null`, contact fields `null`, `demo.selfServiceBooking: false`).
- [x] Responsive layout, keyboard and form checks were run separately in the browser; see `KAROBIX_WEBSITE_QA_REPORT.md`. Screenshots were visually reviewed for Home (1440 and 390), FAQ (1440), the demo success state (390) and the platform lead modal (1440); the other pages at each width were checked with DOM/layout measurements rather than individual screenshots.

---

## 9. Search-engine rendering approach and recommendation

**Current approach:** Server injects complete route-specific `<head>` metadata and JSON-LD into the built `index.html`; body content is rendered by React in the browser. Google and Bing execute JavaScript and can index this setup, and social platforms read the server-injected Open Graph tags without executing JavaScript. This is the least invasive option compatible with the existing React/Vite architecture and was chosen to avoid adding an SSR runtime during this change.

**Limitations:** Non-JavaScript crawlers and some link-preview/SEO tools that do not execute JavaScript see only the app shell in the body, even though `<head>` metadata is complete. Rendering is not streamed or pre-rendered per route.

**Recommended next step if full HTML body rendering is required (future, compatible):**

1. Add build-time prerendering of the 13 public routes (for example `vite-prerender-plugin` / `puppeteer`/Playwright script run after `vite build`) that writes static `dist/<route>/index.html` files containing the rendered marketing HTML and reuses `renderHtmlWithMeta()` for the head. Keep the Bun server fallback for unknown paths and the POS app. This preserves the existing single React/Vite app and works without moving to Next.js/Remix.
2. Alternative: move only public marketing routes to an SSR-capable React framework (e.g. React Router framework mode/Remix) or add `@hono/vite-ssr`-style server rendering, at the cost of a larger architectural change.
3. Before launch: set `PUBLIC_SITE_URL` to the official HTTPS origin, submit `https://<domain>/sitemap.xml` in Google Search Console and Bing Webmaster Tools, verify `robots.txt`, and test social unfurls (WhatsApp/LinkedIn/X) against the live domain. No public launch or verification has been performed.

---

## 10. Outstanding SEO items requiring owner approval

- Official domain and HTTPS origin (`PUBLIC_SITE_URL`), hosting/proxy/CDN setup and forced-HTTPS/`www` vs apex decision.
- Verified legal/company identity for Organization schema (legal name, registered address, official contact points) and optional social profiles (`sameAs`).
- Search Console / Bing verification and analytics decision (no analytics are installed; if added, update the Cookie Policy and this report).
- Final legal-page review and publication of real contact details so contact/legal pages are no longer placeholders.
- A social preview image for `/resources` currently reuses `og-product.png`; a dedicated image can be created if desired.

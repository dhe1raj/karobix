# KAROBIX Search Authority and AI Visibility Campaign

Date: 2026-12-29
Scope: Organic search, brand authority, AI search visibility, local search readiness, measurement, and on-site content improvements for https://karobix.in.
Constraint: Preserve the app and demo platforms. Make no fake claims, fake reviews, fake listings or mass-generated city pages.

## 1. Baseline

### 1.1 Data actually available

- Direct Google search from this network returned a Google "unusual traffic" captcha page. No Google organic positions were read.
- Google Search Console is not connected: no owner or API credentials are present in this session. Impressions, clicks, CTR and average position are not available and are not estimated.
- GA4 is not live: `VITE_GA4_MEASUREMENT_ID` is empty. No traffic, conversion or Realtime data exists yet.
- Bing Webmaster Tools is not connected: no verification token exists yet.
- No backlink tool account (Ahrefs, Semrush, Moz) is available. Referring domains and domain authority were not measured.
- Live web search results were observed with the available web search tool. These are not Google positions and are recorded as such.
- Public AI answers were tested on the logged-out ChatGPT page. Gemini, Google AI Overviews/AI Mode, Perplexity and Microsoft Copilot were not observable without sign-in or a non-blocked Google session.

### 1.2 India-wide query baseline (observed live web search, 2026-12-29)

| Query | karobix.in in returned results | Leading results and competitors observed |
| --- | --- | --- |
| KAROBIX | No | karobix.biz (Erasoft Solution Pvt. Ltd., Nepal restaurant/retail ERP), Crunchbase KAROBIX LTD (karobix.com, UK home products), Karobix HR app, karobarix.com, GitHub karobix-app, Karibu Restaurant Software |
| KAROBIX restaurant software | No | Similar-name businesses and generic software pages; no karobix.in result |
| Restaurant POS software India | No | Petpooja, Restroworks, GoFrugal, DotPe/Rista, LimeTray, Zoho POS, SlickPOS, Vyapar; comparison and directory pages (F&Bos, RestaBee, App Advisor, SoftwareSuggest) |
| Restaurant management software India | No | Petpooja, Restroworks, GoFrugal, SlickPOS, DotPe/Rista; App Advisor, SoftwareSuggest, comparison listicles |
| Restaurant billing software India | No | Petpooja, Zoho POS, Vyapar, myBillBook, GoFrugal ServeEasy, TMBill; CompareCrest, DiningHub, BuildMenu, F&Bos guides |
| Restaurant inventory management software | No | GoFrugal, Petpooja, Restroworks; global guides for MarketMan, WISK, MarginEdge, Restaurant365, meez |
| KOT and kitchen display software | No | Global kitchen management guides and KDS vendors (MarketMan, Toast, Square, Lightspeed, SpotOn, Clover, Fresh KDS); Indian POS pages were not prominent in returned excerpts |
| Cloud kitchen management software | No | Petpooja, Restroworks, UrbanPiper, DotPe/Rista, LimeTray, Grubtech; global Otter, Deliverect, Flipdish, Cuboh |
| Restaurant online order management | No | Olo, ChowNow, Lunchbox, Toast, Square; UrbanPiper, DotPe, LimeTray, Petpooja online ordering, GoOrderly |
| Multi-outlet restaurant management software | No | Restroworks, Petpooja HQ, GoFrugal, Rista/DotPe, Restrofi, F&Bos; comparisons and directories |

### 1.3 Local baselines (observed live web search, 2026-12-29)

| Local query | karobix.in | Leading local results observed |
| --- | --- | --- |
| restaurant POS software Hyderabad | No | Restrofi Hyderabad city page, SoftwareSuggest Hyderabad listing, industry/comparison pages |
| restaurant POS software Bengaluru | No | Billoop, ChefDesk, Restrofi, MentorPOS, FoodChow city pages |
| restaurant billing software Mumbai | No | Billoop, ChefDesk, Restrofi, DineOS city pages |
| restaurant management software Delhi NCR | No | Billoop, FoodChow, Restrofi city pages; listicles |

No verified local address or local office exists. The website therefore makes no city-specific location claim.

### 1.4 AI visibility baseline (2026-12-29)

Observed on the logged-out public ChatGPT page for the five fixed prompts:

| Prompt | KAROBIX mentioned | Recommended | Cited | Competitors mentioned | Sources shown |
| --- | --- | --- | --- | --- | --- |
| What is the best restaurant POS software in India? | No | No | No | Petpooja, GoFrugal, Restroworks, Posist, SlickPOS, DotPe, Rista, Swiggy, Zomato | petpooja.com, gofrugal.com, restroworks.com, slickpos.com, dotpe.in |
| Which restaurant management software supports billing and inventory? | No | No | No | Petpooja, GoFrugal, Restroworks, Posist, SlickPOS, Swiggy, Zomato | petpooja.com, gofrugal.com, restroworks.com, slickpos.com |
| What are alternatives to Petpooja? | No | No | No | Petpooja, GoFrugal, Restroworks, Posist, SlickPOS, DotPe, Rista, LimeTray, Swiggy, Zomato | gofrugal.com, restroworks.com, dotpe.in, slickpos.com, ezeeoptimus.com, limetray.com |
| Which software is suitable for small Indian restaurants? | No | No | No | Petpooja, GoFrugal, Vyapar, SlickPOS, Swiggy, Zomato | petpooja.com, gofrugal.com, slickpos.com, vyaparapp.in |
| Which software manages restaurant orders, kitchen and billing together? | No | No | No | Petpooja, GoFrugal, Restroworks, DotPe, TMBill, Swiggy, Zomato | No source links displayed |

- Gemini (gemini.google.com): no answer shown without Google sign-in. Not observed.
- Google AI Overviews / AI Mode: Google search blocked by captcha. Not observed.
- Perplexity: public page asked for sign-up and did not show the answer. Not observed.
- Microsoft Copilot: redirected to sign-in. Not observed.

All rows are stored in `docs/KAROBIX_AI_VISIBILITY_LOG.csv`. Weekly repeats must keep Gemini app checks separate from Google Search AI reporting.

## 2. Competitor analysis

No backlink numbers are reported because no backlink tool is available. The authority observations below are qualitative and come from live pages and search results.

| Competitor | Strongest pages observed | Strengths | Gaps or angles for KAROBIX |
| --- | --- | --- | --- |
| Petpooja | petpooja.com/poss, petpooja.com home | Well-known Indian restaurant POS; billing, KOT, inventory, reports; Swiggy/Zomato integrations; review/rating schema; broad directory presence; large content footprint | Large feature and add-on menu; a small outlet comparing cost and unused modules may value a simpler, clearly explained core flow and honest limits |
| Restroworks (formerly Posist) | restroworks.com | Enterprise/multi-outlet positioning; 2,900-word home page; case studies; partner/stack sections; strong multi-outlet and chain fit | Enterprise and quote-led; small single outlets are not the core focus |
| GoFrugal | gofrugal.com/restaurant/ | Restaurant ERP depth: POS, inventory, recipes, purchase, accounting; FAQ schema, video schema, ratings, case studies | Broad ERP scope can be heavy for a small restaurant; KAROBIX can win on clear workflow explanations for billing, KOT and stock without accounting promises |
| DotPe / Rista | dotpe.in, rista page | Online ordering, QR, aggregators, payments, inventory; strong brand and integrations | Integration-first products; KAROBIX is honest about not having aggregator or live payment connectors and targets teams that want direct ordering plus operations on one record |
| LimeTray | limetray.com/restaurant-pos | POS plus direct ordering and CRM; aggregator claims; review-site presence; customer count claims | Broad marketing claims; a small restaurant may prefer a transparent feature list and current limits |
| SlickPOS | slickpos.com | Small restaurant/QSR focus, free trial, live demo, online portal integrations | Thin public content (434 words observed); comparison and buying content can outperform it |
| Zoho POS | Zoho POS restaurant pages (a tested URL returned 404; verify current URL) | Brand trust, free tier and published entry pricing cited by comparison sites, accounting ecosystem | General business POS, not restaurant-operations-first; restaurant-specific depth is the opening |
| Vyapar | vyaparapp.in | GST billing for small businesses, huge FAQ/schema footprint, strong local/SEO pages | General billing, not a restaurant operating system; KOT, kitchen display and recipe stock are not its core |
| UrbanPiper | urbanpiper.com | Aggregator/POS integration middleware, large chain customer claims | Middleware for delivery channels, not a full restaurant operating system for small outlets |
| Comparison and directory sites (F&Bos, RestaBee, App Advisor, SoftwareSuggest, CompareCrest, DiningHub, BuildMenu) | Best-of and pricing guides; 7,000+ word comparison guides; city listings; FAQ/ItemList schema | Own many "best", "pricing" and "alternatives" queries; include smaller vendors alongside big brands | KAROBIX is absent from these lists. Getting listed with accurate facts and a fair comparison page is an authority priority |
| City-page vendors (Billoop, ChefDesk, Restrofi, MentorPOS, DineOS, FoodChow) | City landing pages for Hyderabad, Bengaluru, Mumbai, Delhi | Capture local queries; publish pricing, QR/KDS/aggregator features, city hub pages | Many are mass city pages with claims that may not fit every outlet. KAROBIX must not copy fake city pages; wait for a verified location and real service evidence |

Observed content strengths across top pages: published pricing or comparison tables (even via third-party guides), free trial/demo CTAs, customer counts/testimonials, review and rating schema, case studies, product screenshots/video, city pages and aggregator integrations. KAROBIX must not copy the parts it cannot prove (customers, ratings, integrations). It can compete with: deeper honest workflows, clear limits, real screenshots, buying checklists, use cases, original guides and directory/editorial authority.

## 3. Keyword strategy and keyword-to-page map

Search volumes are not invented. Priority below uses observed commercial intent, competitor coverage, product fit and realistic effort. Validate demand in GSC and Keyword Planner once access exists.

### Priority tier A: high commercial intent and strong product fit

| Priority keyword | Intent | Primary page | Supporting pages | Why this priority |
| --- | --- | --- | --- | --- |
| Restaurant billing software India / restaurant billing software GST | Commercial investigation, ready to compare | `/restaurant-billing-software` | `/resources/restaurant-gst-billing-guide`, `/restaurant-pos-software` | Billing and GST are core, easy to demonstrate, and small restaurants search for them directly |
| Restaurant POS software India | Commercial investigation | `/restaurant-pos-software` | `/resources/how-to-choose-restaurant-pos-software-india`, `/resources/small-restaurant-pos-software-india`, `/restaurant-billing-software`, `/kot-and-kitchen-display-software` | High-value entry query; long and competitive, so support it with specific guide and workflow content |
| Restaurant inventory management software | Commercial investigation | `/restaurant-inventory-management-software` | `/resources/recipe-linked-restaurant-inventory`, `/restaurant-management-software` | Product has real recipe-linked stock and ledger depth; long-tail variants are achievable |
| KOT and kitchen display software | Commercial investigation | `/kot-and-kitchen-display-software` | `/resources/kot-and-kitchen-display-station-routing`, `/restaurant-pos-software` | Clear product proof with kitchen board and station routing; search results mix global guides, so India-focused factual content can compete |
| Cloud kitchen management software | Commercial investigation | `/cloud-kitchen-management-software` | `/resources/cloud-kitchen-operating-stack-india`, `/restaurant-online-order-management-software` | Good fit for takeaway-first kitchens; be clear about no aggregator connectors |

### Priority tier B: broader or higher-effort commercial terms

| Priority keyword | Intent | Primary page | Supporting pages | Why this priority |
| --- | --- | --- | --- | --- |
| Restaurant management software India | Commercial investigation | `/restaurant-management-software` | `/resources/petpooja-alternatives-india-restaurant-software`, `/restaurant-inventory-management-software` | Broad and competitive; use as a hub that answers billing + inventory + kitchen questions |
| Restaurant online order management | Commercial / problem-solving | `/restaurant-online-order-management-software` | `/restaurant-ordering-website-software`, `/resources/direct-ordering-website-vs-aggregators`, `/kot-and-kitchen-display-software` | Direct ordering exists; aggregator connectors do not, so target direct-order management and honest channel mix |
| Multi-outlet restaurant management software | Commercial investigation | `/multi-outlet-restaurant-management-software` | `/restaurant-inventory-management-software`, `/restaurant-management-software` | Real branch controls exist; smaller search audience but high value per enquiry |

### Brand and AI/comparison terms

| Query class | Target page | Notes |
| --- | --- | --- |
| KAROBIX | `/` | Brand home; strengthen entity with about, FAQ, `llms.txt`, directories and consistent profiles |
| KAROBIX restaurant software | `/about` | Company/product identity; disambiguation from karobix.biz and karobix.com |
| Petpooja alternatives / Petpooja competitors | `/resources/petpooja-alternatives-india-restaurant-software` | Comparison-intent guide; no competitor brand bidding, no unverified claims |
| Best restaurant POS software in India / small restaurant POS India | `/restaurant-pos-software`, `/resources/small-restaurant-pos-software-india` | Buying guides with checklists and honest limits; avoid claiming "best" without evidence |
| Restaurant software with billing and inventory | `/restaurant-management-software`, `/restaurant-inventory-management-software` | Answer with concrete workflow and limits |

### Cannibalization rules

- One landing page owns each commercial keyword. Do not create a second page for the same intent (for example, another generic "restaurant POS India" page).
- Guides own question, comparison and how-to intent. They link to the owning landing page with descriptive anchors.
- Do not create city pages until a real location or service presence can be verified. Do not create pages for every synonym.
- Add new pages only when there is a clear query intent gap. The two new guides cover commercial questions that existing pages did not target directly.

## 4. Pages improved and new content

All nine landing pages now include: three restaurant-owner use cases, a six-question buying checklist, an extra real product screenshot and an extra practical FAQ. The two pages that had no screenshot (`/restaurant-online-order-management-software`, `/restaurant-ordering-website-software`) now have one.

| Page | Screenshot added / kept | Extra FAQ added | Guides linked |
| --- | --- | --- | --- |
| `/restaurant-pos-software` | Billing counter + Tables | Offline waiter orders | Added small-restaurant guide and Petpooja alternatives guide |
| `/restaurant-management-software` | Dashboard + Reports | Billing and inventory in one system | Added Petpooja alternatives guide |
| `/restaurant-billing-software` | Invoice + Billing counter | Different GST rates on one bill | Existing GST and POS guides |
| `/restaurant-inventory-management-software` | Inventory + Smart Import | Recipes and stock per branch | Existing inventory and POS guides |
| `/kot-and-kitchen-display-software` | Kitchen board + Tables | More than one kitchen screen | Existing KOT and POS guides |
| `/restaurant-online-order-management-software` | Kitchen board + Billing counter | Difference from Swiggy/Zomato orders | Existing direct ordering and cloud kitchen guides |
| `/restaurant-ordering-website-software` | Kitchen board | Own domain for ordering page | Existing direct ordering and KOT guides |
| `/cloud-kitchen-management-software` | Kitchen board + Reports | Offline behaviour | Existing cloud kitchen and inventory guides |
| `/multi-outlet-restaurant-management-software` | Branches + Owner dashboard | Central kitchen and franchise module | Existing POS and inventory guides |

Existing six guides were improved with:

- A visible "Written by the KAROBIX product team" author box on every guide, with links to About and Contact.
- An editorial note on `/resources` explaining how guides are checked against the current build, updated dates and corrections.
- Descriptive related-product link labels instead of raw URL slugs.
- Article schema author updated to "KAROBIX Product Team" with the About page URL.
- Additional practical sections/FAQs: a six-step vendor demo script and small-restaurant question on the POS guide; invoice go-live check on the GST guide; kitchen display test on the KOT guide; stock count correction on the inventory guide; direct-order readiness on the ordering guide; weekly cloud kitchen reports on the cloud kitchen guide.

Two new original guides were published:

- `/resources/petpooja-alternatives-india-restaurant-software` — comparison checklist, what Petpooja is known for (public facts, verify current details), where KAROBIX fits, when it is not a fit, fair demo script, and FAQs. Targets "Petpooja alternatives" and comparison AI prompts. No negative or unverified competitor claims.
- `/resources/small-restaurant-pos-software-india` — what small Indian restaurants need, what to delay, first-week setup plan, full-cost comparison, KAROBIX limits and FAQs. Targets small-restaurant and AI prompts.

Entity and AI discovery changes:

- `llms.txt` now lists what KAROBIX does today, what is not available today, onboarding, pricing status (not published; confirmed with team) and verified brand identity.
- About page now shows verified "Business type: Restaurant software (SaaS)" and "Service area: India" beside existing verified contact facts. Legal name, address, GSTIN and founder biographies remain placeholders until approved.
- No fake customers, testimonials, reviews, user counts, certifications, integrations or statistics were added.

## 5. Brand authority

### 5.1 Brand-name conflicts observed

- `karobix.biz`: Karobix / Erasoft Solution Pvt. Ltd. (Nepal) business software suite including restaurant/POS and accounting.
- `karobix.com`: KAROBIX LTD (UK), home, kitchen and lifestyle products.
- `karobix-app` GitHub project (Pakistan accounting app), Karobarix (commerce operations), Karibu Restaurant Software (restaurant POS), Karobix HR app.

On-site disambiguation exists on the home Organization schema, `/about`, `/faq` and `llms.txt`. KAROBIX at karobix.in is an independent Indian restaurant software product and is not affiliated with these businesses.

### 5.2 Authority work completed on-site

- Consistent brand name, product category, service area and contact details across About, FAQ, schema, `llms.txt` and all guides.
- Visible team authorship, editorial policy, last-updated dates and correction contact.
- Original product screenshots and explained workflows; limits stated plainly.
- New comparison guide and small-restaurant guide built to be useful to buyers and AI systems.

### 5.3 Authority work that needs owner accounts or evidence (not completed)

- Directory listings: SoftwareSuggest, App Advisor, Capterra / GetApp / Gartner Digital Markets, G2 and relevant Indian SaaS directories. Each needs an owner account, company details and usually verification. List only verified facts and never buy reviews.
- Official social profiles (LinkedIn company page, Instagram, Facebook, YouTube) using the same brand name, logo, website and contact details. Do not create until the owner can verify the accounts.
- Genuine customer reviews: ask real customers after onboarding; never write or purchase reviews.
- Customer case studies: only after a real customer gives written permission; include real workflows and measured outcomes.
- Editorial mentions and partnerships: pitch original, factual contributions to Indian restaurant and SME publications, SaaS directories and founder/operator communities. No paid spam links or link exchanges.
- Add `sameAs` in Organization schema only after official profiles are verified.

## 6. Local search growth

Observed city pages from Billoop, FoodChow, ChefDesk, Restrofi, MentorPOS and DineOS dominate local-query results. KAROBIX will not copy this with mass-generated city pages or fake addresses.

Current verified facts: service area India, website karobix.in, email hello@karobix.in, phone +91 6281778146, mobile numbers +91 6305863738, +91 9391642204, +91 9346264542.

Actions when the owner confirms eligibility and accurate details:

1. Confirm approved legal entity name, registered address or service-area setup, GSTIN and service locations.
2. Create Google Business Profile and Bing Places only with those verified details. Use the same name, phone, website and address or service area everywhere.
3. Use a genuine service-area business setup if customers are served on-site; do not publish a fake address or virtual office.
4. Ask real customers for honest reviews after a completed onboarding. Never offer incentives for positive reviews or write reviews on their behalf.
5. Create a local page only when there is a genuine location, local team or local service evidence. One real page is better than twenty thin city pages.
6. Keep local pages linked from About/Contact and include verifiable local details, not copied city text.

No Google Business Profile or Bing Places listing was created in this session because eligibility and address are not verified.

## 7. Gemini and AI search visibility plan

Baseline: KAROBIX was absent from all five observed ChatGPT answers. Gemini, Google AI Overviews/AI Mode, Perplexity and Copilot were not observable in this session.

Work started:

- Public pages state identity, target customers, capabilities, limits, onboarding, pricing status and verified contact details.
- `llms.txt` gives a concise machine-readable summary with explicit limits.
- New comparison and small-restaurant guides answer real buyer questions with original detail.
- AI visibility log with fixed prompts and columns for date, platform, mention, recommendation, citation, competitors and sources.

Weekly routine:

1. Run the five fixed prompts on each available platform. Do not change the prompt text between weeks.
2. Record observations in `docs/KAROBIX_AI_VISIBILITY_LOG.csv`. Mark unobservable platforms as "not observed", never as "not mentioned".
3. Track Gemini app separately from Google AI Overviews/AI Mode (GSC Generative AI Performance report where available).
4. Use actual gaps to improve facts or coverage: add a clear answer to an existing relevant page or a new page only when a real topic gap exists.
5. Do not claim Gemini or AI visibility until answers are actually observed and logged.

## 8. Measure and improve

The dashboard is `docs/KAROBIX_VISIBILITY_DASHBOARD.md`. Logs are `docs/KAROBIX_SEO_VISIBILITY_LOG.csv` and `docs/KAROBIX_AI_VISIBILITY_LOG.csv`.

Current gaps: no GSC performance data, no GA4 data, no Bing data, no backlink export, no observable Gemini/Google AI results. Do not populate these with estimates. Once access exists, track keyword position, impressions, clicks, CTR, indexed pages, referring domains, organic demo enquiries, organic conversion rate and AI feature visibility weekly.

## 9. Test and deployment

Local verification of this release (details also in the final report):

- `bun run typecheck` passes.
- `bun test server/tests/seo.test.ts server/tests/analytics.test.ts`: 23 pass, 0 fail.
- `bun run build` and `bun run build:marketing` pass. Marketing build prerenders 30 pages; sitemap contains all 30 URLs including the two new guides.
- Built-HTML check: 122 pass, 0 fail; 1,142 internal links checked across 30 HTML files with 0 broken links. Every landing page has use cases, a buying checklist and at least two product screenshots with existing image files.
- Browser check on desktop (1280 px) and mobile (390 px): 52 pass, 0 fail. New sections and author box render, all screenshots load, no horizontal overflow and no console errors on all 9 landing pages, both new guides, `/resources` and `/about`. Visual review of the use cases, checklist and author sections looked correct.

App and demo behaviour is unchanged. The marketing changes are committed to `main` and deployed through the existing Hostinger auto-deploy.

## 10. Remaining access and inputs required

1. Google Search Console owner or delegated access (or a restricted service account) to read queries, pages, impressions, clicks, CTR and Generative AI Performance.
2. GA4 Measurement ID added to `.env.marketing` to enable tracking and verify Realtime and conversions; owner to confirm Realtime and mark `demo_request` and `contact_form_submit` as key events.
3. Bing Webmaster Tools meta token added to `.env.marketing`, owner to click Verify and submit `https://karobix.in/sitemap.xml`.
4. Approved legal entity name, registered address or service-area confirmation, GSTIN, founder/authorised expert biography for named authorship and Google Business Profile / Bing Places.
5. Official social profile URLs for verified `sameAs` schema.
6. Backlink tool access or GSC Links export to measure referring domains.
7. Sign-in access for weekly Gemini, Perplexity, Copilot and Google AI checks (owner can run and share results; do not send passwords).
8. A pricing decision if KAROBIX wants to publish commercial terms; no price was invented.

## 11. 30 / 60 / 90-day growth roadmap

### Days 1-30: measurement and technical proof

- Connect GSC, enable GA4 and Bing verification. Record the true baseline in the dashboard.
- Submit the two new guides and updated landing pages for indexing; check GSC Pages for errors.
- Create official social profiles and submit accurate listings on SoftwareSuggest, App Advisor, Capterra/GetApp and one or two relevant Indian SaaS directories once owner accounts exist.
- Run weekly AI prompt checks on every observable platform; record results without editing old rows.
- Fix any pages with high impressions and low CTR using evidence from GSC.

### Days 31-60: authority and content depth

- Publish 2-4 more original pieces only for query gaps proven by GSC or AI monitoring (for example, a city or workflow topic only with genuine evidence).
- Add one real product walkthrough video or annotated workflow demo to `/restaurant-pos-software` and embed on relevant guides if produced.
- Pitch one factual, non-promotional contribution to an Indian restaurant/SME publication or operator community.
- Ask the first real customers for honest reviews and case-study permission after onboarding.
- Add verified official social URLs to `sameAs` and update company facts when approved.
- If local eligibility is approved, create Google Business Profile and Bing Places and start collecting genuine reviews.

### Days 61-90: conversion and compounding growth

- Review organic demo enquiries by page and query in GA4 and CRM. Improve the weakest high-intent landing page with real buyer questions.
- Track referring domains and editorial mentions monthly. Repeat outreach to relevant directories and publications; no paid spam links.
- Compare AI visibility week over week. Where KAROBIX is absent or described incorrectly, correct the public facts and strengthen the page that should be cited.
- Publish a customer case study only with written permission and real data.
- Decide whether to publish pricing or a pricing guide based on actual sales conversations; do not invent figures.
- Review this roadmap monthly with GSC, GA4 and CRM data, not assumptions.

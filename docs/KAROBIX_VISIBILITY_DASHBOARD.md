# KAROBIX Visibility Dashboard

Snapshot date: 2026-12-29
Site: https://karobix.in
Market: India (English)
Log files: `docs/KAROBIX_SEO_VISIBILITY_LOG.csv`, `docs/KAROBIX_AI_VISIBILITY_LOG.csv`

Use only measured data in this dashboard. Never estimate search volume, ranking, traffic or citations. If a data source is not connected, write "not available yet".

## 1. Data source status

| Data source | Status on 2026-12-29 | What is needed |
| --- | --- | --- |
| Google Search Console performance (queries, pages, countries, devices) | Not connected. No owner or API access in this session. | Owner access or a service account with restricted property access. |
| Google Search Console Pages / indexed pages | Not connected. | Same as above. |
| Google Search Console Generative AI Performance report (AI Overviews / AI Mode, where available) | Not connected. | Same as above; report availability depends on property eligibility. |
| GA4 (page views, clicks, conversions) | Not live. `VITE_GA4_MEASUREMENT_ID` is empty. | GA4 property Measurement ID added to `.env.marketing` and redeployed. |
| Organic demo enquiries / conversion rate | Not available yet. GA4 is off and backend lead source is not exported to this dashboard. | GA4 live plus a simple weekly lead-source count from the CRM or backend. |
| Direct Google SERP positions | Not observable from this network. Automated Google search returned a captcha page. | Manual incognito checks or a rank-tracking tool; record in `KAROBIX_SEO_VISIBILITY_LOG.csv`. |
| Referring domains / backlink authority | Not measured. No backlink tool access. | Export from Ahrefs, Semrush, Moz or GSC Links report. |
| Bing Webmaster Tools data | Not connected. No Bing verification token yet. | Bing meta token added to `.env.marketing`, verified, sitemap submitted. |
| Gemini app mentions and citations | Not observable. Gemini requires Google sign-in. | Manual weekly check in the owner's Gemini account; record in `KAROBIX_AI_VISIBILITY_LOG.csv`. |
| ChatGPT mentions and citations | Observable on the logged-out public page. Baseline recorded. | Repeat weekly with the same five prompts. |
| Perplexity / Microsoft Copilot | Not observable without sign-in on 2026-12-29. | Manual weekly check in a signed-in account. |
| Google AI Overviews / AI Mode | Not observable from this network (captcha). | Manual check and, when available, GSC Generative AI Performance report. |

## 2. Metric definitions and baseline

| Metric | Definition | Source | Baseline (2026-12-29) |
| --- | --- | --- | --- |
| Keyword position | Average position for the query in Google Search, India | GSC Performance > Queries (filter India), weekly | Not measured; no GSC access |
| Search impressions | Times a KAROBIX page appeared in Google results | GSC Performance > Queries / Pages | Not measured |
| Organic clicks | Clicks from Google results to karobix.in | GSC Performance | Not measured |
| CTR | Organic clicks / impressions | GSC Performance | Not measured |
| Indexed pages | Public pages indexed and valid | GSC Pages report | Not measured; sitemap lists 30 public pages after this release |
| Referring domains | Unique domains linking to karobix.in | Backlink tool or GSC Links | Not measured |
| Organic demo enquiries | Demo requests from organic search | GA4 `demo_request` + backend CRM/source | Not measured; GA4 off |
| Organic conversion rate | Organic demo enquiries / organic sessions | GA4 + GSC | Not measured |
| AI Overview / AI Mode impressions and clicks | Google Search AI feature visibility | GSC Generative AI Performance report where available | Not measured; report not available without GSC |
| Gemini brand mentions / citations | Gemini answer mentions KAROBIX or cites karobix.in | Manual Gemini prompt log | Not observed (sign-in required) |
| ChatGPT brand mentions / citations | ChatGPT answer mentions KAROBIX or cites karobix.in | Public logged-out page, five fixed prompts | 0 of 5 prompts mentioned, recommended or cited KAROBIX |
| Web search presence | KAROBIX appears in live web search results for a query | `KAROBIX_SEO_VISIBILITY_LOG.csv` | 0 of 10 India-wide queries and 0 of 4 local queries showed karobix.in in returned results |

Note: Gemini app visibility is separate from Google Search AI reporting (AI Overviews / AI Mode). Keep them in separate rows.

## 3. Keyword baseline table

| Query | Target page | Google position | Impressions | Clicks | CTR | AI mention (ChatGPT baseline) |
| --- | --- | --- | --- | --- | --- | --- |
| KAROBIX | `/` | Not measured | Not measured | Not measured | Not measured | Not observed |
| KAROBIX restaurant software | `/about` | Not measured | Not measured | Not measured | Not measured | Not observed |
| Restaurant POS software India | `/restaurant-pos-software` | Not measured | Not measured | Not measured | Not measured | Not mentioned |
| Restaurant management software India | `/restaurant-management-software` | Not measured | Not measured | Not measured | Not measured | Not mentioned (related prompt) |
| Restaurant billing software India | `/restaurant-billing-software` | Not measured | Not measured | Not measured | Not measured | Not mentioned (related prompt) |
| Restaurant inventory management software | `/restaurant-inventory-management-software` | Not measured | Not measured | Not measured | Not measured | Not mentioned (related prompt) |
| KOT and kitchen display software | `/kot-and-kitchen-display-software` | Not measured | Not measured | Not measured | Not measured | Not mentioned (related prompt) |
| Cloud kitchen management software | `/cloud-kitchen-management-software` | Not measured | Not measured | Not measured | Not measured | Not mentioned (related prompt) |
| Restaurant online order management | `/restaurant-online-order-management-software` | Not measured | Not measured | Not measured | Not measured | Not mentioned (related prompt) |
| Multi-outlet restaurant management software | `/multi-outlet-restaurant-management-software` | Not measured | Not measured | Not measured | Not measured | Not mentioned (related prompt) |

Local baseline (0 of 4 observed): `restaurant POS software Hyderabad`, `restaurant POS software Bengaluru`, `restaurant billing software Mumbai`, `restaurant management software Delhi NCR`. No verified local office or Google Business Profile exists, so local positions are not tracked as KAROBIX rankings. See the campaign document for the local plan.

## 4. Weekly routine

1. Open GSC Performance, filter India and the last 7 days. Record impressions, clicks, CTR and average position for the ten queries and their target pages in `KAROBIX_SEO_VISIBILITY_LOG.csv` or a copy of the table above.
2. Open GSC Pages to record indexed and not-indexed public URLs.
3. Open GSC Generative AI Performance report where available. Keep AI Overviews / AI Mode data separate from Gemini app checks.
4. Open GA4 Realtime and Reports to record page views and conversions (`demo_request`, `contact_form_submit`, `phone_click`, `email_click`, `whatsapp_click`). Record organic demo enquiries and organic conversion rate.
5. Run the five AI prompts on each observable platform using the same exact wording. Log date, platform, prompt, mention, recommendation, citation, competitors and sources in `KAROBIX_AI_VISIBILITY_LOG.csv`.
6. Export referring domains monthly from a backlink tool or GSC Links report.
7. Pick one page with high impressions and low CTR or position 8-20, improve its title or content, and record the change date.

## 5. Change log

| Date | Change | Evidence / reason |
| --- | --- | --- |
| 2026-12-29 | Baseline recorded. | Live web search, competitor audit, and logged-out ChatGPT checks. Google SERP blocked; GSC and GA4 not connected. |
| 2026-12-29 | Nine landing pages expanded; six guides updated; two new guides added; `llms.txt`, author information and buying checklists added. | Competitor pages had pricing/comparison depth, reviews and city pages; KAROBIX pages had only one screenshot on two pages and no buying checklists or use cases. |

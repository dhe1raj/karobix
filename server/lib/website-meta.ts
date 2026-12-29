import { createHash } from "node:crypto";
import type { Context } from "hono";
import {
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  getArticle,
  getLandingPage,
  pageJsonLd,
  seoPageList,
  seoPageMap,
  type SeoPage,
} from "../../web/src/marketing/seo-data";
import { LANDING_PAGES } from "../../web/src/marketing/landing-pages";
import { ARTICLES } from "../../web/src/marketing/articles";

export type { SeoPage };

export function normalizeMarketingPath(pathname: string): string {
  let p = pathname.split("?")[0].split("#")[0] || "/";
  if (!p.startsWith("/")) p = `/${p}`;
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p || "/";
}

export function getSeoPage(pathname: string): SeoPage | null {
  return seoPageMap()[normalizeMarketingPath(pathname)] ?? null;
}

export function seoPages(): Array<{ path: string; page: SeoPage }> {
  return seoPageList();
}

/** Configured official origin when PUBLIC_SITE_URL is set, otherwise the request origin. */
export function publicOrigin(c: Context): string {
  const configured = (process.env.PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(configured)) return configured;
  try {
    const url = new URL(c.req.url);
    const proto = (c.req.header("x-forwarded-proto") || url.protocol.replace(":", "")).split(",")[0].trim();
    const host = (c.req.header("x-forwarded-host") || c.req.header("host") || url.host).split(",")[0].trim();
    return `${proto}://${host}`;
  } catch {
    return "";
  }
}

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function absolute(origin: string, path: string): string {
  if (!path) return origin;
  if (/^https?:\/\//i.test(path)) return path;
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

export interface MarketingUrlOptions {
  /** Static directory deployments (Hostinger) redirect /about to /about/, so canonical URLs must match. */
  trailingSlash?: boolean;
  /** Public demo runtime: serve a noindex guided-demo shell instead of marketing metadata. */
  publicDemo?: boolean;
  /** Application runtime (app.karobix.in): never inject marketing page metadata; the root is a sign-in screen. */
  appOnly?: boolean;
  /** Custom metadata for server-rendered public pages such as a published direct ordering page. */
  override?: {
    title: string;
    description: string;
    canonicalPath?: string | null;
    robots: string;
    image?: string;
    jsonLd?: Record<string, unknown>[];
  };
}

function marketingUrlPath(path: string, options?: MarketingUrlOptions): string {
  if (!options?.trailingSlash || path === "/") return path;
  return path.endsWith("/") ? path : `${path}/`;
}

export function renderHtmlWithMeta(template: string, pathname: string, origin: string, scriptNonce?: string, urlOptions?: MarketingUrlOptions): string {
  const path = normalizeMarketingPath(pathname);
  const override = urlOptions?.override;
  const isDemo = !!urlOptions?.publicDemo;
  const page = isDemo || urlOptions?.appOnly || override ? null : seoPageMap()[path] ?? null;
  const title = override
    ? override.title
    : page
      ? page.title
      : isDemo
        ? "KAROBIX Demo | Guided restaurant walkthrough"
        : urlOptions?.appOnly
          ? "Sign in | KAROBIX"
          : "KAROBIX Workspace";
  const description = override
    ? override.description
    : page
      ? page.description
      : isDemo
        ? "Try a guided sample of KAROBIX: overview, ordering, kitchen, billing and inventory. Synthetic data only."
        : "Sign in to the KAROBIX restaurant workspace.";
  const image = override?.image ?? (page ? page.image : DEFAULT_OG_IMAGE);
  const canonical = override
    ? override.canonicalPath && origin
      ? absolute(origin, override.canonicalPath)
      : ""
    : page && origin
      ? absolute(origin, marketingUrlPath(path, urlOptions))
      : "";
  const imageUrl = origin ? absolute(origin, image) : image;
  const robots = override ? override.robots : page ? "index,follow" : "noindex,nofollow";
  const isArticle = !override && !!getArticle(path);
  const isLanding = !override && !!getLandingPage(path);

  const tags: string[] = [];
  if (isDemo) tags.push(`<meta name="karobix-public-demo" content="true" />`);
  tags.push(`<meta data-kb-seo="1" name="robots" content="${esc(robots)}" />`);
  if (canonical) tags.push(`<link data-kb-seo="1" rel="canonical" href="${esc(canonical)}" />`);
  tags.push(`<meta data-kb-seo="1" property="og:site_name" content="${esc(SITE_NAME)}" />`);
  tags.push(`<meta data-kb-seo="1" property="og:type" content="${isArticle ? "article" : "website"}" />`);
  tags.push(`<meta data-kb-seo="1" property="og:locale" content="en_IN" />`);
  tags.push(`<meta data-kb-seo="1" property="og:title" content="${esc(title)}" />`);
  tags.push(`<meta data-kb-seo="1" property="og:description" content="${esc(description)}" />`);
  if (canonical) tags.push(`<meta data-kb-seo="1" property="og:url" content="${esc(canonical)}" />`);
  tags.push(`<meta data-kb-seo="1" property="og:image" content="${esc(imageUrl)}" />`);
  tags.push(`<meta data-kb-seo="1" property="og:image:width" content="1200" />`);
  tags.push(`<meta data-kb-seo="1" property="og:image:height" content="630" />`);
  tags.push(`<meta data-kb-seo="1" property="og:image:alt" content="${esc(title)}" />`);
  tags.push(`<meta data-kb-seo="1" name="twitter:card" content="summary_large_image" />`);
  tags.push(`<meta data-kb-seo="1" name="twitter:title" content="${esc(title)}" />`);
  tags.push(`<meta data-kb-seo="1" name="twitter:description" content="${esc(description)}" />`);
  tags.push(`<meta data-kb-seo="1" name="twitter:image" content="${esc(imageUrl)}" />`);

  let jsonLd: Record<string, unknown>[] = [];
  if (override?.jsonLd?.length) {
    jsonLd = override.jsonLd;
  } else if (page) {
    jsonLd = pageJsonLd(path, origin || "https://karobix.in");
  }
  if (jsonLd.length) {
    const nonceAttr = scriptNonce ? ` nonce="${esc(scriptNonce)}"` : "";
    tags.push(`<script data-kb-seo="1" type="application/ld+json"${nonceAttr}>${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`);
  }

  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`);
  html = html.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${esc(description)}" />`);
  html = html.replace(/<meta\s+name="robots"[^>]*>\s*/gi, "");
  html = html.replace(/<(?:link|meta|script)\b[^>]*data-kb-seo="1"[^>]*>(?:[\s\S]*?<\/script>)?/gi, "");
  html = html.replace(/<\/head>/i, `${tags.join("\n    ")}\n  </head>`);
  return html;
}

/** Add a build-time CSP meta tag for the static marketing site. JSON-LD is allowed by hash. */
export function addMetaCsp(html: string, connectOrigins: string[] = [], opts: { analytics?: boolean } = {}): string {
  const match = /<script data-kb-seo="1" type="application\/ld\+json">([\s\S]*?)<\/script>/i.exec(html);
  if (!match || /http-equiv="Content-Security-Policy"/i.test(html)) return html;
  const hash = createHash("sha256").update(match[1], "utf8").digest("base64");
  const connect = Array.from(
    new Set([
      "'self'",
      ...connectOrigins.filter((o) => /^https?:\/\/[^\s;]+$/i.test(o)),
      ...(opts.analytics ? ["https://*.google-analytics.com", "https://*.analytics.google.com", "https://www.googletagmanager.com"] : []),
    ]),
  ).join(" ");
  const scriptSrc = ["'self'", `'sha256-${hash}'`, ...(opts.analytics ? ["https://www.googletagmanager.com"] : [])].join(" ");
  const imgSrc = opts.analytics ? "'self' data: blob: https://*.google-analytics.com" : "'self' data: blob:";
  const policy = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc}`,
    "font-src 'self' data:",
    `connect-src ${connect}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return html.replace(/<\/head>/i, `    <meta http-equiv="Content-Security-Policy" content="${esc(policy)}" />\n  </head>`);
}

export function buildSitemapXml(origin: string, urlOptions?: MarketingUrlOptions): string {
  const base = origin.replace(/\/+$/, "");
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = seoPages()
    .map(({ path, page }) => {
      const loc = `${base}${marketingUrlPath(path, urlOptions)}`;
      return [
        "  <url>",
        `    <loc>${esc(loc)}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${page.changefreq ?? "monthly"}</changefreq>`,
        `    <priority>${page.priority ?? "0.5"}</priority>`,
        "  </url>",
      ].join("\n");
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Sitemap for published direct ordering pages only; food-aggregator or private routes are never listed. */
export function buildDirectOrderSitemapXml(origin: string, slugs: string[]): string {
  const base = origin.replace(/\/+$/, "");
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = slugs
    .map((slug) =>
      [
        "  <url>",
        `    <loc>${esc(`${base}/order/${encodeURIComponent(slug)}`)}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        "    <changefreq>weekly</changefreq>",
        "    <priority>0.5</priority>",
        "  </url>",
      ].join("\n"),
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/**
 * AI search and citation crawlers are explicitly allowed. AI model training crawlers are blocked
 * by default. The owner can change the training list in this function if they choose to permit it.
 */
const PUBLIC_SEARCH_BOTS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Googlebot",
  "Bingbot",
  "Claude-SearchBot",
  "Claude-User",
  "DuckDuckBot",
];

const AI_TRAINING_BOTS = [
  "GPTBot",
  "Google-Extended",
  "CCBot",
  "ClaudeBot",
  "Applebot-Extended",
  "Bytespider",
  "meta-externalagent",
  "Amazonbot",
  "cohere-ai",
  "Diffbot",
];

const MARKETING_DISALLOWS = [
  "/api/",
  "/index.html",
  "/app",
  "/login",
  "/register",
  "/onboarding",
  "/invite/",
  "/reset-password/",
  "/forgot-password",
  "/order/",
  "/dashboard",
  "/orders",
  "/tables",
  "/billing",
  "/invoices",
  "/payments",
  "/menu",
  "/inventory",
  "/suppliers",
  "/customers",
  "/employees",
  "/attendance",
  "/expenses",
  "/analytics",
  "/reports",
  "/branches",
  "/integrations",
  "/online-orders",
  "/settings",
  "/audit",
  "/imports",
  "/documents",
  "/implementation",
  "/help",
  "/support",
  "/onboarding-tracker",
  "/pos",
  "/kitchen",
  "/go",
  "/platform",
];

export function buildRobotsTxt(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const disallows = MARKETING_DISALLOWS.map((p) => `Disallow: ${p}`);
  return [
    "# Public marketing website: karobix.in",
    "# Search engines and AI search crawlers may crawl public content for indexing and citation.",
    "User-agent: *",
    "Allow: /",
    ...disallows,
    "",
    "# AI search and answer engines (public content only)",
    ...PUBLIC_SEARCH_BOTS.map((bot) => `User-agent: ${bot}`),
    "Allow: /",
    ...disallows,
    "",
    "# AI model training crawlers are not permitted by default.",
    "# The KAROBIX owner can change this policy if training use is approved.",
    ...AI_TRAINING_BOTS.map((bot) => `User-agent: ${bot}`),
    "Disallow: /",
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

/** Application domain: only published direct ordering pages are crawlable; everything private is blocked. */
export function buildAppRobotsTxt(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  return [
    "# KAROBIX application. Private screens are not for search engines.",
    "# Only published restaurant ordering pages under /order/ are crawlable.",
    "User-agent: *",
    "Allow: /assets/",
    "Allow: /order/",
    "Disallow: /order/*/track/",
    "Disallow: /",
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

/** Public demo instance: never indexed. */
export function buildDemoRobotsTxt(): string {
  return ["# KAROBIX public demo: synthetic data, not for indexing.", "User-agent: *", "Disallow: /", ""].join("\n");
}

/** Plain-text summary for AI systems; supplementary to crawlable HTML, not a ranking shortcut. */
export function buildLlmsTxt(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${SITE_NAME}`,
    "",
    "> KAROBIX is a connected restaurant operating system for Indian restaurants, cafes, quick-service counters, cloud kitchens and multi-outlet food businesses. It brings orders, kitchen tickets, billing, stock, staff and reports onto one shared record.",
    "",
    "Important facts:",
    "- Official website: " + base + "/",
    "- Contact: hello@karobix.in, +91 6281778146",
    "- Market: India (English)",
    "- KAROBIX at karobix.in is an independent Indian restaurant software product. It is not affiliated with karobix.biz, karobix.com or other similar-named businesses.",
    "- Fit: single-outlet and multi-outlet Indian restaurants, cafes, quick-service counters and cloud kitchens.",
    "- Onboarding: request a demo on the website; the team confirms the walkthrough personally. Guided setup checklists and Smart Import are built in. Updates are in-app; automatic email and SMS messages are not sent.",
    "- Pricing: no public price list is published on the website today. Commercial terms are confirmed directly with the KAROBIX team.",
    "",
    "What KAROBIX does today:",
    "- Billing and GST invoices: sequential invoice numbers per branch, tax-inclusive or tax-exclusive pricing, CGST/SGST/IGST breakdown, discount approvals, multiple payments per invoice, refunds with credit notes.",
    "- Orders and kitchen: table and takeaway orders, station-wise KOTs, a kitchen display board with statuses from New to Served, and KAROBIX Go waiter web app that queues orders offline.",
    "- Menu, tables and online ordering: menu with variants and add-ons, tables and reservations, a direct ordering page for pickup or delivery with a private tracking link.",
    "- Inventory: stock ledger, recipes that deduct ingredients when the first payment is confirmed, suppliers, purchase orders, goods receipts, wastage, adjustments and branch transfers.",
    "- Other modules: customers and loyalty, employees and attendance, expenses, reports with CSV export, branch-scoped roles, audit trail and Smart Import.",
    "",
    "Not available today:",
    "- No live payment gateway or online card/UPI collection. Counter payments are recorded by staff and gateway simulations are labelled sandbox.",
    "- No Swiggy, Zomato or ONDC order connectors. Direct ordering is built in; aggregator orders must be entered by staff until an official integration exists.",
    "- No WhatsApp or SMS notifications; no native Android app (KAROBIX Go installs as a web app); no silent thermal or ESC-POS printing (browser print dialog only).",
    "- No accounting software sync (Tally, Zoho Books and similar); reports export as CSV. No GST return filing or e-invoicing connection.",
    "- No rider dispatch or tracking, no central kitchen or commissary module, no dedicated branch-only menu price screen, and no guided split-by-seat bill interface.",
    "",
    "## Main pages",
    "",
  ];
  for (const { path, page } of seoPages()) {
    if (path === "/privacy" || path === "/terms" || path === "/cookies") continue;
    lines.push(`- [${page.title}](${base}${marketingUrlPath(path, { trailingSlash: true })}): ${page.description}`);
  }
  lines.push("", "## Guides", "");
  for (const article of ARTICLES) {
    lines.push(`- [${article.h1}](${base}${article.path}/): ${article.description}`);
  }
  lines.push("", "## Product topics", "");
  for (const landing of LANDING_PAGES) {
    lines.push(`- [${landing.h1}](${base}${landing.path}/): ${landing.description}`);
  }
  lines.push("");
  return lines.join("\n");
}

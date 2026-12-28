import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { Context } from "hono";
import { faqPageJsonLd } from "../../web/src/marketing/content";

export interface SeoPage {
  title: string;
  description: string;
  image: string;
  changefreq?: string;
  priority?: string;
}

interface SeoFile {
  site: { name: string; defaultImage: string };
  pages: Record<string, SeoPage>;
}

let cached: { path: string; mtimeMs: number; data: SeoFile } | null = null;

const FALLBACK: SeoFile = {
  site: { name: "KAROBIX", defaultImage: "/og/og-home.png" },
  pages: {
    "/": {
      title: "KAROBIX | Restaurant operating system for Indian restaurants",
      description: "Your restaurant, running in sync. KAROBIX brings orders, kitchen, billing, stock, staff and reports together for Indian restaurants.",
      image: "/og/og-home.png",
    },
  },
};

function loadSeo(): SeoFile {
  // Prefer the source manifest so builds never inherit a stale dist/seo.json; fall back for runtime bundles.
  const candidates = [resolve(process.cwd(), "web/seo.json"), resolve(process.cwd(), "dist/seo.json")];
  for (const path of candidates) {
    try {
      if (!existsSync(path)) continue;
      const mtimeMs = statSync(path).mtimeMs;
      if (cached && cached.path === path && cached.mtimeMs === mtimeMs) return cached.data;
      const parsed = JSON.parse(readFileSync(path, "utf8")) as SeoFile;
      if (parsed && parsed.pages && parsed.site) {
        cached = { path, mtimeMs, data: parsed };
        return parsed;
      }
    } catch {
      // Fall through to the next candidate.
    }
  }
  return FALLBACK;
}

export function normalizeMarketingPath(pathname: string): string {
  let p = pathname.split("?")[0].split("#")[0] || "/";
  if (!p.startsWith("/")) p = `/${p}`;
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p || "/";
}

export function getSeoPage(pathname: string): SeoPage | null {
  return loadSeo().pages[normalizeMarketingPath(pathname)] ?? null;
}

export function seoPages(): Array<{ path: string; page: SeoPage }> {
  return Object.entries(loadSeo().pages).map(([path, page]) => ({ path, page }));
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
}

function marketingUrlPath(path: string, options?: MarketingUrlOptions): string {
  if (!options?.trailingSlash || path === "/") return path;
  return path.endsWith("/") ? path : `${path}/`;
}

export function renderHtmlWithMeta(template: string, pathname: string, origin: string, scriptNonce?: string, urlOptions?: MarketingUrlOptions): string {
  const path = normalizeMarketingPath(pathname);
  const site = loadSeo();
  const isDemo = !!urlOptions?.publicDemo;
  const page = isDemo || urlOptions?.appOnly ? null : site.pages[path] ?? null;
  const title = page ? page.title : isDemo ? "KAROBIX Demo | Guided restaurant walkthrough" : urlOptions?.appOnly ? "Sign in | KAROBIX" : "KAROBIX Workspace";
  const description = page
    ? page.description
    : isDemo
      ? "Try a guided sample of KAROBIX: overview, ordering, kitchen, billing and inventory. Synthetic data only."
      : "Sign in to the KAROBIX restaurant workspace.";
  const image = page ? page.image : site.site.defaultImage;
  const canonical = page && origin ? absolute(origin, marketingUrlPath(path, urlOptions)) : "";
  const imageUrl = origin ? absolute(origin, image) : image;

  const tags: string[] = [];
  if (isDemo) tags.push(`<meta name="karobix-public-demo" content="true" />`);
  tags.push(`<meta data-kb-seo="1" name="robots" content="${page ? "index,follow" : "noindex,nofollow"}" />`);
  if (canonical) tags.push(`<link data-kb-seo="1" rel="canonical" href="${esc(canonical)}" />`);
  tags.push(`<meta data-kb-seo="1" property="og:site_name" content="${esc(site.site.name)}" />`);
  tags.push(`<meta data-kb-seo="1" property="og:type" content="website" />`);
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

  if (page) {
    const orgId = `${origin || "https://karobix.in"}/#organization`;
    const jsonLd: Record<string, unknown>[] = [
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        "@id": orgId,
        name: site.site.name,
        url: origin || undefined,
        logo: origin ? absolute(origin, "/icon-512.png") : "/icon-512.png",
      },
    ];
    if (path === "/") {
      jsonLd.push({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: site.site.name,
        url: origin || undefined,
        description,
      });
    } else {
      jsonLd.push({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: canonical ? absolute(origin, "/") : "/" },
          { "@type": "ListItem", position: 2, name: title.split("|")[0].trim(), item: canonical || path },
        ],
      });
    }
    if (path === "/product" || path === "/features") {
      jsonLd.push({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: site.site.name,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web browser, Android PWA",
        description,
        url: canonical || undefined,
        image: imageUrl,
      });
    }
    if (path === "/faq") {
      jsonLd.push(...faqPageJsonLd());
    }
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

/** Add a build-time CSP meta tag for the static marketing site. The inline JSON-LD block is allowed by hash. */
export function addMetaCsp(html: string, connectOrigins: string[] = []): string {
  const match = /<script data-kb-seo="1" type="application\/ld\+json">([\s\S]*?)<\/script>/i.exec(html);
  if (!match || /http-equiv="Content-Security-Policy"/i.test(html)) return html;
  const hash = createHash("sha256").update(match[1], "utf8").digest("base64");
  const connect = Array.from(new Set(["'self'", ...connectOrigins.filter((o) => /^https?:\/\/[^\s;]+$/i.test(o))])).join(" ");
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'sha256-${hash}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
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

export function buildRobotsTxt(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /app",
    "Disallow: /login",
    "Disallow: /register",
    "Disallow: /onboarding",
    "Disallow: /invite/",
    "Disallow: /dashboard",
    "Disallow: /orders",
    "Disallow: /tables",
    "Disallow: /billing",
    "Disallow: /invoices",
    "Disallow: /payments",
    "Disallow: /menu",
    "Disallow: /inventory",
    "Disallow: /suppliers",
    "Disallow: /customers",
    "Disallow: /employees",
    "Disallow: /attendance",
    "Disallow: /expenses",
    "Disallow: /analytics",
    "Disallow: /reports",
    "Disallow: /branches",
    "Disallow: /integrations",
    "Disallow: /settings",
    "Disallow: /audit",
    "Disallow: /imports",
    "Disallow: /documents",
    "Disallow: /implementation",
    "Disallow: /help",
    "Disallow: /onboarding-tracker",
    "Disallow: /kitchen",
    "Disallow: /go",
    "Disallow: /platform",
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

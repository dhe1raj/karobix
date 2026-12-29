import { describe, expect, test } from "bun:test";
import {
  buildAppRobotsTxt,
  buildDemoRobotsTxt,
  buildDirectOrderSitemapXml,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  renderHtmlWithMeta,
  seoPages,
} from "../lib/website-meta";
import { ARTICLES } from "../../web/src/marketing/articles";
import { LANDING_PAGES } from "../../web/src/marketing/landing-pages";
import { pageJsonLd, seoPageMap } from "../../web/src/marketing/seo-data";

const TEMPLATE = `<!doctype html><html lang="en-IN"><head><meta name="description" content="old" /><meta name="robots" content="index,follow" /><title>Old</title></head><body><div id="root"><!--kb-app--><div id="kb-splash">loading</div><!--/kb-app--></div></body></html>`;
const ORIGIN = "https://karobix.in";

describe("public SEO manifest", () => {
  test("every public page has a unique, complete title and description", () => {
    const pages = seoPages();
    expect(pages.length).toBeGreaterThanOrEqual(28);
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const { path, page } of pages) {
      expect(path.startsWith("/")).toBe(true);
      expect(page.title.length).toBeGreaterThanOrEqual(20);
      expect(page.title.length).toBeLessThanOrEqual(75);
      expect(page.description.length).toBeGreaterThanOrEqual(100);
      expect(page.description.length).toBeLessThanOrEqual(180);
      expect(titles.has(page.title)).toBe(false);
      expect(descriptions.has(page.description)).toBe(false);
      titles.add(page.title);
      descriptions.add(page.description);
    }
  });

  test("includes the nine topic landing pages and original guides", () => {
    expect(LANDING_PAGES.length).toBe(9);
    expect(ARTICLES.length).toBeGreaterThanOrEqual(6);
    const map = seoPageMap();
    for (const landing of LANDING_PAGES) {
      expect(map[landing.path]).toBeDefined();
      expect(landing.faqs.length).toBeGreaterThanOrEqual(3);
      expect(landing.features.length).toBeGreaterThanOrEqual(5);
      expect(landing.limits.length).toBeGreaterThanOrEqual(2);
      expect(landing.related.length).toBeGreaterThanOrEqual(2);
    }
    for (const article of ARTICLES) {
      expect(map[article.path]).toBeDefined();
      expect(article.sections.length).toBeGreaterThanOrEqual(5);
      expect(article.faqs.length).toBeGreaterThanOrEqual(2);
    }
  });

  test("structured data matches the page and disambiguates the brand", () => {
    const home = pageJsonLd("/", ORIGIN);
    const org = home.find((item) => item["@type"] === "Organization")!;
    expect(org.name).toBe("KAROBIX");
    expect(String(org.disambiguatingDescription)).toContain("not affiliated with karobix.biz");
    expect(home.some((item) => item["@type"] === "WebSite")).toBe(true);

    const landing = pageJsonLd("/restaurant-pos-software", ORIGIN);
    expect(landing.some((item) => item["@type"] === "SoftwareApplication")).toBe(true);
    expect(landing.some((item) => item["@type"] === "FAQPage")).toBe(true);
    expect(landing.some((item) => item["@type"] === "BreadcrumbList")).toBe(true);

    const article = pageJsonLd("/resources/restaurant-gst-billing-guide", ORIGIN);
    const articleNode = article.find((item) => item["@type"] === "Article")!;
    expect(articleNode.datePublished).toBe("2026-12-29");
    expect(article.some((item) => item["@type"] === "BreadcrumbList")).toBe(true);
  });
});

describe("crawl directives", () => {
  test("marketing robots.txt allows search and AI search crawlers and blocks training crawlers by default", () => {
    const robots = buildRobotsTxt(ORIGIN);
    for (const bot of ["OAI-SearchBot", "PerplexityBot", "Googlebot", "Bingbot"]) {
      expect(robots).toContain(`User-agent: ${bot}`);
    }
    expect(robots).toMatch(/User-agent: GPTBot\nUser-agent: Google-Extended[\s\S]*?Disallow: \//);
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Sitemap: https://karobix.in/sitemap.xml");
  });

  test("app and demo robots.txt keep private screens out of search", () => {
    const appRobots = buildAppRobotsTxt("https://app.karobix.in");
    expect(appRobots).toContain("Allow: /order/");
    expect(appRobots).toContain("Disallow: /order/*/track/");
    expect(appRobots).toContain("Disallow: /");
    expect(appRobots).toContain("Sitemap: https://app.karobix.in/sitemap.xml");
    expect(buildDemoRobotsTxt()).toContain("Disallow: /");
  });

  test("marketing sitemap lists every public page and no private routes", () => {
    const xml = buildSitemapXml(ORIGIN, { trailingSlash: true });
    for (const path of ["/", "/restaurant-pos-software/", "/cloud-kitchen-management-software/", "/resources/restaurant-gst-billing-guide/"]) {
      expect(xml).toContain(`<loc>https://karobix.in${path}</loc>`);
    }
    expect(xml).not.toContain("/login");
    expect(xml).not.toContain("/dashboard");
    expect(xml).not.toContain("app.karobix.in");
    expect((xml.match(/<url>/g) ?? []).length).toBe(seoPages().length);
  });

  test("direct order sitemap only lists published slugs", () => {
    const xml = buildDirectOrderSitemapXml("https://app.karobix.in", ["sample-kitchen"]);
    expect(xml).toContain("<loc>https://app.karobix.in/order/sample-kitchen</loc>");
    expect(xml).not.toContain("/track/");
    expect(buildDirectOrderSitemapXml("https://app.karobix.in", [])).not.toContain("<url>");
  });
});

describe("HTML metadata injection", () => {
  test("marketing pages get canonical, Open Graph and matching JSON-LD", () => {
    const html = renderHtmlWithMeta(TEMPLATE, "/restaurant-billing-software", ORIGIN, undefined, { trailingSlash: true });
    expect(html).toContain('rel="canonical" href="https://karobix.in/restaurant-billing-software/"');
    expect(html).toContain('<meta data-kb-seo="1" name="robots" content="index,follow" />');
    expect(html).toContain('property="og:locale" content="en_IN"');
    const ld = JSON.parse(/<script data-kb-seo="1" type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]);
    expect(ld.some((item: any) => item["@type"] === "FAQPage")).toBe(true);
    expect(html).toContain("<!--kb-app-->");
  });

  test("app and demo runtimes never expose marketing metadata", () => {
    const app = renderHtmlWithMeta(TEMPLATE, "/", "https://app.karobix.in", "nonce", { appOnly: true });
    expect(app).toContain('<meta data-kb-seo="1" name="robots" content="noindex,nofollow" />');
    expect(app).toContain("<title>Sign in | KAROBIX</title>");
    expect(app).not.toContain('rel="canonical"');
    expect(app).not.toContain("FAQPage");

    const demo = renderHtmlWithMeta(TEMPLATE, "/", "https://demo.karobix.in", "nonce", { publicDemo: true });
    expect(demo).toContain('<meta name="karobix-public-demo" content="true" />');
    expect(demo).toContain("noindex,nofollow");
  });

  test("published direct order pages get indexable custom metadata and no private data", () => {
    const html = renderHtmlWithMeta(TEMPLATE, "/order/sample-kitchen", "https://app.karobix.in", "nonce", {
      override: {
        title: "Sample Kitchen | Order online | KAROBIX",
        description: "Order online from Sample Kitchen.",
        canonicalPath: "/order/sample-kitchen",
        robots: "index,follow",
        jsonLd: [{ "@context": "https://schema.org", "@type": "Restaurant", name: "Sample Kitchen" }],
      },
    });
    expect(html).toContain('rel="canonical" href="https://app.karobix.in/order/sample-kitchen"');
    expect(html).toContain('name="robots" content="index,follow"');
    expect(html).toContain('"@type":"Restaurant"');
  });

  test("llms.txt is a factual plain-text summary", () => {
    const txt = buildLlmsTxt(ORIGIN);
    expect(txt).toContain("# KAROBIX");
    expect(txt).toContain("not affiliated with karobix.biz");
    expect(txt).toContain("https://karobix.in/restaurant-pos-software/");
  });
});

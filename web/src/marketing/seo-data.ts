import seoFile from "../../seo.json";
import { ALL_FAQS, type FaqItem } from "./content";
import { LANDING_PAGES, type LandingPageDef } from "./landing-pages";
import { ARTICLES, type ArticleDef } from "./articles";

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

const CORE = seoFile as SeoFile;

export const SITE_NAME = CORE.site.name;
export const DEFAULT_OG_IMAGE = CORE.site.defaultImage;

function toSeoPage(landing: LandingPageDef): SeoPage {
  return {
    title: landing.title,
    description: landing.description,
    image: "/og/og-product.png",
    changefreq: "monthly",
    priority: landing.priority,
  };
}

function articleSeoPage(article: ArticleDef): SeoPage {
  return {
    title: article.title,
    description: article.description,
    image: "/og/og-product.png",
    changefreq: "monthly",
    priority: "0.7",
  };
}

const PAGES: Record<string, SeoPage> = {
  ...CORE.pages,
  ...Object.fromEntries(LANDING_PAGES.map((p) => [p.path, toSeoPage(p)])),
  ...Object.fromEntries(ARTICLES.map((a) => [a.path, articleSeoPage(a)])),
};

export function seoPageMap(): Record<string, SeoPage> {
  return PAGES;
}

export function seoPageList(): Array<{ path: string; page: SeoPage }> {
  return Object.entries(PAGES).map(([path, page]) => ({ path, page }));
}

export function getLandingPage(pathname: string): LandingPageDef | null {
  return LANDING_PAGES.find((p) => p.path === pathname) ?? null;
}

export function getArticle(pathname: string): ArticleDef | null {
  return ARTICLES.find((a) => a.path === pathname) ?? null;
}

export function canonicalUrl(origin: string, path: string): string {
  const base = origin.replace(/\/+$/, "");
  if (!path || path === "/") return `${base}/`;
  return `${base}${path.replace(/\/+$/, "")}/`;
}

type JsonLd = Record<string, unknown>;

export const ORG_ID_PATH = "/#organization";

export function organizationJsonLd(origin: string): JsonLd {
  const base = origin.replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${base}/#organization`,
    name: SITE_NAME,
    alternateName: "KAROBIX Restaurant Operating System",
    url: `${base}/`,
    logo: {
      "@type": "ImageObject",
      url: `${base}/icon-512.png`,
      width: 512,
      height: 512,
    },
    description:
      "KAROBIX is a connected restaurant operating system for Indian restaurants, cafes, quick-service counters, cloud kitchens and multi-outlet food businesses.",
    disambiguatingDescription:
      "KAROBIX at karobix.in is an independent Indian restaurant software product. It is not affiliated with karobix.biz, karobix.com or any other business with a similar name.",
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "sales",
        email: "hello@karobix.in",
        telephone: "+91-6305863738",
        areaServed: "IN",
        availableLanguage: ["en", "hi"],
      },
    ],
    areaServed: { "@type": "Country", name: "India" },
    knowsAbout: [
      "Restaurant POS software",
      "Restaurant billing and GST invoices",
      "Kitchen order tickets and kitchen display systems",
      "Restaurant inventory management",
      "Restaurant online ordering",
      "Multi-outlet restaurant operations",
    ],
  };
}

export function breadcrumbJsonLd(origin: string, crumbs: Array<{ name: string; path: string }>): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: canonicalUrl(origin, crumb.path),
    })),
  };
}

export function faqJsonLd(items: FaqItem[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

function softwareApplicationJsonLd(origin: string, page: SeoPage, path: string, featureList?: string[]): JsonLd {
  const base = origin.replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Restaurant management software",
    operatingSystem: "Web browser (desktop and mobile), installable web app",
    description: page.description,
    url: canonicalUrl(origin, path),
    image: `${base}${page.image}`,
    publisher: { "@id": `${base}${ORG_ID_PATH}` },
    areaServed: { "@type": "Country", name: "India" },
    ...(featureList && featureList.length ? { featureList } : {}),
  };
}

/** Structured data that matches the visible content of a public marketing page. */
export function pageJsonLd(path: string, origin: string): JsonLd[] {
  const base = origin.replace(/\/+$/, "");
  const clean = path === "/" ? "/" : path.replace(/\/+$/, "");
  const page = PAGES[clean];
  const graph: JsonLd[] = [organizationJsonLd(origin)];
  if (!page) return graph;

  if (clean === "/") {
    graph.push({
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${base}/#website`,
      name: SITE_NAME,
      url: `${base}/`,
      description: page.description,
      inLanguage: "en-IN",
      publisher: { "@id": `${base}${ORG_ID_PATH}` },
    });
    return graph;
  }

  const landing = getLandingPage(clean);
  const article = getArticle(clean);

  if (landing) {
    graph.push(
      breadcrumbJsonLd(origin, [
        { name: "Home", path: "/" },
        { name: landing.eyebrow, path: landing.path },
      ]),
    );
    graph.push(softwareApplicationJsonLd(origin, page, clean, landing.features.slice(0, 12)));
    graph.push(faqJsonLd(landing.faqs));
    return graph;
  }

  if (article) {
    graph.push(
      breadcrumbJsonLd(origin, [
        { name: "Home", path: "/" },
        { name: "Resources", path: "/resources" },
        { name: article.h1, path: article.path },
      ]),
    );
    graph.push({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: article.h1,
      description: article.description,
      datePublished: article.datePublished,
      dateModified: article.dateModified,
      inLanguage: "en-IN",
      author: { "@type": "Organization", name: `${SITE_NAME} Product Team`, url: `${base}/about` },
      publisher: { "@id": `${base}${ORG_ID_PATH}` },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl(origin, clean) },
      image: `${base}${page.image}`,
    });
    if (article.faqs.length) graph.push(faqJsonLd(article.faqs));
    return graph;
  }

  const titleLead = page.title.split("|")[0].trim();
  const crumbs: Array<{ name: string; path: string }> = [{ name: "Home", path: "/" }];
  if (clean.startsWith("/resources/")) crumbs.push({ name: "Resources", path: "/resources" });
  crumbs.push({ name: titleLead, path: clean });
  graph.push(breadcrumbJsonLd(origin, crumbs));

  if (clean === "/product" || clean === "/features") {
    graph.push(softwareApplicationJsonLd(origin, page, clean));
  }
  if (clean === "/resources") {
    graph.push({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: titleLead,
      description: page.description,
      url: canonicalUrl(origin, "/resources"),
      inLanguage: "en-IN",
      hasPart: ARTICLES.map((a) => ({
        "@type": "Article",
        headline: a.h1,
        url: canonicalUrl(origin, a.path),
      })),
    });
  }
  if (clean === "/faq") graph.push(faqJsonLd(ALL_FAQS));
  return graph;
}

export { LANDING_PAGES, ARTICLES };

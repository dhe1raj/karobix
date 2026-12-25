import { useEffect } from "react";
import seoFile from "../../seo.json";
import { IS_MARKETING_SITE, MARKETING_SITE_ORIGIN } from "../config";

export interface SeoPage {
  title: string;
  description: string;
  image: string;
  changefreq?: string;
  priority?: string;
}

const PAGES = seoFile.pages as Record<string, SeoPage>;
const SITE_NAME = seoFile.site.name;
const DEFAULT_IMAGE = seoFile.site.defaultImage;

function upsertMeta(attr: "name" | "property", key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    el.setAttribute("data-kb-client-seo", "1");
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    el.setAttribute("data-kb-client-seo", "1");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

/**
 * Update public-page metadata during client-side navigation.
 * Initial HTML metadata is injected by the server from the same web/seo.json manifest.
 */
export function usePageMeta(path: string, extraJsonLd: Record<string, unknown>[] = []): void {
  const ldKey = JSON.stringify(extraJsonLd);
  useEffect(() => {
    const page = PAGES[path] ?? PAGES["/"];
    const origin = IS_MARKETING_SITE ? MARKETING_SITE_ORIGIN : typeof window !== "undefined" ? window.location.origin : "";
    const canonicalPath = path === "/" ? "/" : IS_MARKETING_SITE ? `${path.replace(/\/+$/, "")}/` : path;
    const canonical = `${origin}${canonicalPath}`;
    const image = `${origin}${page.image || DEFAULT_IMAGE}`;

    document.title = page.title;
    upsertMeta("name", "description", page.description);
    upsertMeta("name", "robots", "index,follow");
    upsertCanonical(canonical);
    upsertMeta("property", "og:site_name", SITE_NAME);
    upsertMeta("property", "og:type", "website");
    upsertMeta("property", "og:title", page.title);
    upsertMeta("property", "og:description", page.description);
    upsertMeta("property", "og:url", canonical);
    upsertMeta("property", "og:image", image);
    upsertMeta("property", "og:image:width", "1200");
    upsertMeta("property", "og:image:height", "630");
    upsertMeta("property", "og:image:alt", page.title);
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", page.title);
    upsertMeta("name", "twitter:description", page.description);
    upsertMeta("name", "twitter:image", image);

    // Replace server/previous route structured data with the current route's graph.
    document.head.querySelectorAll('script[data-kb-seo="1"], script[data-kb-client-seo="1"]').forEach((node) => node.remove());
    const jsonLd: Record<string, unknown>[] = [
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        "@id": `${origin}/#organization`,
        name: SITE_NAME,
        url: origin,
        logo: `${origin}/icon-512.png`,
      },
    ];
    if (path === "/") {
      jsonLd.push({ "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: origin, description: page.description });
    } else {
      jsonLd.push({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
          { "@type": "ListItem", position: 2, name: page.title.split("|")[0].trim(), item: canonical },
        ],
      });
    }
    if (path === "/product" || path === "/features") {
      jsonLd.push({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: SITE_NAME,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web browser, Android PWA",
        description: page.description,
        url: canonical,
        image,
      });
    }
    try {
      jsonLd.push(...(JSON.parse(ldKey) as Record<string, unknown>[]));
    } catch {
      // Ignore malformed page-level structured data.
    }
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-kb-client-seo", "1");
    script.textContent = JSON.stringify(jsonLd);
    document.head.appendChild(script);
  }, [path, ldKey]);
}

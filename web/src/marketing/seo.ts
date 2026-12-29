import { useEffect } from "react";
import { IS_MARKETING_SITE, MARKETING_SITE_ORIGIN } from "../config";
import { DEFAULT_OG_IMAGE, SITE_NAME, canonicalUrl, getArticle, pageJsonLd, seoPageMap, type SeoPage } from "./seo-data";

export type { SeoPage };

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
 * Initial HTML metadata and structured data are injected at build time from the same shared manifest.
 */
export function usePageMeta(path: string, extraJsonLd: Record<string, unknown>[] = []): void {
  const ldKey = JSON.stringify(extraJsonLd);
  useEffect(() => {
    const pages = seoPageMap();
    const clean = path === "/" ? "/" : path.replace(/\/+$/, "");
    const page = pages[clean] ?? pages["/"];
    const origin = (IS_MARKETING_SITE ? MARKETING_SITE_ORIGIN : typeof window !== "undefined" ? window.location.origin : "").replace(/\/+$/, "");
    const canonical = IS_MARKETING_SITE
      ? canonicalUrl(origin, clean)
      : `${origin}${clean === "/" ? "/" : clean}`;
    const image = `${origin}${page.image || DEFAULT_OG_IMAGE}`;
    const article = getArticle(clean);

    document.title = page.title;
    upsertMeta("name", "description", page.description);
    upsertMeta("name", "robots", "index,follow");
    upsertCanonical(canonical);
    upsertMeta("property", "og:site_name", SITE_NAME);
    upsertMeta("property", "og:type", article ? "article" : "website");
    upsertMeta("property", "og:locale", "en_IN");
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

    // Replace server/previous-route structured data with the current route's graph.
    document.head.querySelectorAll('script[data-kb-seo="1"], script[data-kb-client-seo="1"]').forEach((node) => node.remove());
    const jsonLd: Record<string, unknown>[] = pageJsonLd(clean, origin);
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

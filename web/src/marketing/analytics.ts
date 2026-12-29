/**
 * Optional GA4 measurement for the public marketing site.
 * It loads only when VITE_GA4_MEASUREMENT_ID is set at build time; otherwise every call is a no-op.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID = ((import.meta.env.VITE_GA4_MEASUREMENT_ID as string | undefined) ?? "").trim();

export function analyticsEnabled(): boolean {
  return /^G-[A-Z0-9]{4,}$/i.test(GA_ID);
}

export function trackEvent(name: string, params: Record<string, unknown> = {}): void {
  if (typeof window === "undefined" || !analyticsEnabled()) return;
  if (typeof window.gtag !== "function") return;
  window.gtag("event", name, params);
}

function onDocumentClick(event: MouseEvent): void {
  const target = event.target as Element | null;
  const link = target?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!link) return;
  const href = link.getAttribute("href") ?? "";
  if (href.startsWith("tel:")) {
    trackEvent("phone_click", { link_url: href, link_text: (link.textContent ?? "").trim().slice(0, 80) });
  } else if (href.startsWith("mailto:")) {
    trackEvent("email_click", { link_url: href });
  } else if (href.includes("demo.karobix.in")) {
    trackEvent("demo_click", { link_url: href });
  } else if (href === "/book-demo" || href === "/book-demo/") {
    trackEvent("demo_cta_click", { link_url: href });
  }
}

export function initAnalytics(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  document.addEventListener("click", onDocumentClick, { passive: true });
  if (!analyticsEnabled()) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer!.push(args);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, { anonymize_ip: true });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(script);
}

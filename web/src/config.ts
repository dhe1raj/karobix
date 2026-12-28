/**
 * KAROBIX brand configuration.
 * Change the brand name or legal entity at build time with VITE_BRAND_NAME and VITE_LEGAL_NAME.
 * Internal identifiers (database file, cookie, env names) stay unchanged for compatibility.
 */
export type SiteMode = "app" | "marketing";
const rawSiteMode = (import.meta.env.VITE_SITE_MODE as string | undefined)?.trim().toLowerCase();
export const SITE_MODE: SiteMode = rawSiteMode === "marketing" ? "marketing" : "app";
export const IS_MARKETING_SITE = SITE_MODE === "marketing";
/**
 * Public demo runtime (demo.karobix.in). The server injects a meta flag so the same app build
 * can serve the small guided demo journey on the demo domain and the full product on the app domain.
 */
const metaPublicDemo =
  typeof document !== "undefined" && document.querySelector('meta[name="karobix-public-demo"]')?.getAttribute("content") === "true";
export const IS_PUBLIC_DEMO_SITE = !IS_MARKETING_SITE && metaPublicDemo;

function cleanOrigin(value: unknown, fallback: string): string {
  const raw = typeof value === "string" ? value.trim().replace(/\/+$/, "") : "";
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    if (url.pathname !== "/" && url.pathname !== "") return fallback;
    return url.origin;
  } catch {
    return fallback;
  }
}

/** Static marketing builds call the production application API; app/demo builds must stay same-origin. */
export const API_BASE_URL = IS_MARKETING_SITE
  ? cleanOrigin(import.meta.env.VITE_API_BASE_URL, "https://app.karobix.in")
  : "";
export const APP_LOGIN_URL = IS_MARKETING_SITE ? `${API_BASE_URL}/login` : "/login";
/** Canonical origin for the static marketing site's SEO metadata. */
export const MARKETING_SITE_ORIGIN = cleanOrigin(import.meta.env.VITE_SITE_URL, "https://karobix.in");

const brandName = (import.meta.env.VITE_BRAND_NAME as string | undefined)?.trim() || "KAROBIX";
const legalName = (import.meta.env.VITE_LEGAL_NAME as string | undefined)?.trim() || "";

export const BRAND = {
  name: brandName,
  tagline: "Every Business. One Platform.",
  shortTagline: "Billing, payments, stock and staff for Indian restaurants and small businesses.",
  /** Legal entity and trademark details are configurable. No registration is claimed. */
  legalName,
  /** Product ecosystem names. */
  goName: `${brandName} Go`,
  dineName: `${brandName} Dine`,
  controlName: `${brandName} Control`,
  kitchenName: `${brandName} Kitchen`,
  insightsName: `${brandName} Insights`,
  retailName: `${brandName} Retail`,
  businessName: `${brandName} Business`,
  products: [
    { name: `${brandName} Go`, text: "Mobile waiter and employee app" },
    { name: `${brandName} Dine`, text: "Restaurant management" },
    { name: `${brandName} Control`, text: "Owner and cashier management" },
    { name: `${brandName} Kitchen`, text: "Kitchen display and KOT" },
    { name: `${brandName} Insights`, text: "Analytics and business intelligence" },
    { name: `${brandName} Retail`, text: "Retail platform (future)" },
    { name: `${brandName} Business`, text: "Universal business OS (future)" },
  ],
};

/** Approved public contact details and site links. */
export const CONTACT_EMAIL = "hello@karobix.in";
export const CONTACT_PHONE = "+91 6281778146";
export const CONTACT_PHONE_HREF = "tel:+916281778146";
/** Public mobile numbers for the KAROBIX team. Use only on public contact surfaces. */
export const CONTACT_MOBILE_NUMBERS = ["+91 6305863738", "+91 9391642204", "+91 9346264542"] as const;
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
export const DEMO_SITE_URL = "https://demo.karobix.in";

/** Short legal footer. Legal name stays configurable, so we never claim registration. */
export function legalFooter(): string {
  const year = new Date().getFullYear();
  if (legalName) return `© ${year} ${legalName}. ${brandName} is a product name.`;
  return `${brandName} is a product name.`;
}

/**
 * Pure GA4 helpers for the public marketing site.
 * No browser APIs here, so the same rules run in the build config and in unit tests.
 */

export const TRACKED_HOST = "karobix.in";
export const MARKETING_ORIGIN = "https://karobix.in";
export const GA4_ID_PATTERN = /^G-[A-Z0-9]{4,}$/i;

/** Tracking runs only on the apex marketing domain. www redirects to it. */
export function isTrackedHost(hostname: string | undefined | null): boolean {
  const host = String(hostname ?? "").trim().toLowerCase().replace(/\.$/, "");
  return host === TRACKED_HOST;
}

export function isValidMeasurementId(value: string | undefined | null): boolean {
  return GA4_ID_PATTERN.test(String(value ?? "").trim());
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Keep only the path. Remove query strings, hashes and repeated slashes. */
export function sanitizePath(value: string | undefined | null, fallback = "/"): string {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;
  try {
    const url = new URL(raw, MARKETING_ORIGIN);
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    const path = url.pathname.replace(/\/{2,}/g, "/") || "/";
    return path.slice(0, 200);
  } catch {
    return fallback;
  }
}

/** Strip query strings, hashes and user data before a URL goes to analytics. */
export function sanitizeLinkUrl(value: string | undefined | null): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (lower.startsWith("tel:")) {
    const number = raw.slice(4).replace(/[^\d+]/g, "").slice(0, 20);
    return number ? `tel:${number}` : "";
  }
  if (lower.startsWith("mailto:")) {
    const address = raw.slice(7).split(/[?#]/)[0].trim().slice(0, 120);
    return address ? `mailto:${address}` : "";
  }
  if (lower.startsWith("whatsapp:")) {
    return raw.split(/[?#]/)[0].slice(0, 200);
  }
  try {
    const url = new URL(raw, MARKETING_ORIGIN);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return `${url.origin}${url.pathname}`.slice(0, 200);
  } catch {
    return "";
  }
}

/** Keep the page location on the canonical https marketing origin with no query string. */
export function sanitizePageLocation(value: string | undefined | null): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw, MARKETING_ORIGIN);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (!isTrackedHost(url.hostname)) return "";
    const path = url.pathname.replace(/\/{2,}/g, "/") || "/";
    return `${MARKETING_ORIGIN}${path}`.slice(0, 220);
  } catch {
    return "";
  }
}

const WHATSAPP_HOSTS = ["wa.me", "whatsapp.com", "api.whatsapp.com", "web.whatsapp.com", "chat.whatsapp.com"];

export function isWhatsAppHref(value: string | undefined | null): boolean {
  const raw = String(value ?? "").trim();
  if (!raw) return false;
  if (/^whatsapp:/i.test(raw)) return true;
  try {
    const url = new URL(raw, MARKETING_ORIGIN);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    const host = url.hostname.toLowerCase();
    return WHATSAPP_HOSTS.some((candidate) => host === candidate || host.endsWith(`.${candidate}`));
  } catch {
    return false;
  }
}

export type ClickEventName = "phone_click" | "email_click" | "whatsapp_click" | "demo_click" | "demo_cta_click";

export function classifyClick(href: string | undefined | null): ClickEventName | null {
  const raw = String(href ?? "").trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.startsWith("tel:")) return "phone_click";
  if (lower.startsWith("mailto:")) return "email_click";
  if (isWhatsAppHref(raw)) return "whatsapp_click";
  try {
    const url = new URL(raw, MARKETING_ORIGIN);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.hostname.toLowerCase() === "demo.karobix.in") return "demo_click";
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (path === "/book-demo") return "demo_cta_click";
  } catch {
    return null;
  }
  return null;
}

/** Only these fields can go to GA4. Form values and customer details are dropped. */
const ALLOWED_PARAM_KEYS = new Set(["page_path", "page_location", "page_title", "link_url", "form_type", "source_page"]);

export function sanitizeEventParams(params: Record<string, unknown> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of Object.keys(params)) {
    if (!ALLOWED_PARAM_KEYS.has(key)) continue;
    const value = params[key];
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") continue;
    const text = String(value);
    if (key === "page_path" || key === "source_page") {
      const path = sanitizePath(text);
      if (path) out[key] = path;
    } else if (key === "page_location") {
      const location = sanitizePageLocation(text);
      if (location) out[key] = location;
    } else if (key === "link_url") {
      const link = sanitizeLinkUrl(text);
      if (link) out[key] = link;
    } else if (key === "page_title") {
      const title = cleanText(text, 200);
      if (title) out[key] = title;
    } else if (key === "form_type") {
      const form = text.trim().toLowerCase();
      if (/^[a-z_]{1,40}$/.test(form)) out[key] = form;
    }
  }
  return out;
}

export function buildPageViewParams(
  pathname: string,
  title: string,
  origin: string = MARKETING_ORIGIN,
): Record<string, string> {
  return sanitizeEventParams({
    page_path: sanitizePath(pathname),
    page_location: `${origin}${sanitizePath(pathname)}`,
    page_title: cleanText(title, 200),
  });
}

export function buildClickParams(href: string, pagePath: string): Record<string, string> {
  return sanitizeEventParams({
    link_url: sanitizeLinkUrl(href),
    page_path: sanitizePath(pagePath),
  });
}

export interface EventGate {
  /** Returns true when this key has not been sent inside the cooldown window. */
  shouldSend(key: string, now?: number): boolean;
  reset(): void;
}

/** Cooldown gate. A very large cooldown keeps one event per key for the page session. */
export function createEventGate(cooldownMs: number): EventGate {
  const last = new Map<string, number>();
  return {
    shouldSend(key: string, now = Date.now()): boolean {
      const cleaned = String(key ?? "").slice(0, 240);
      if (!cleaned) return false;
      const previous = last.get(cleaned);
      if (previous !== undefined && now - previous < cooldownMs) return false;
      last.set(cleaned, now);
      if (last.size > 200) {
        for (const [entry, time] of last) {
          if (now - time >= cooldownMs) last.delete(entry);
        }
      }
      return true;
    },
    reset(): void {
      last.clear();
    },
  };
}

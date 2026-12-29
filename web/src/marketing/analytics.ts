/**
 * Optional GA4 measurement for the public marketing site.
 * It loads only when VITE_GA4_MEASUREMENT_ID is set at build time AND the page host is karobix.in.
 * On every other host, and when no valid ID exists, every call is a no-op.
 */

import {
  buildClickParams,
  buildPageViewParams,
  classifyClick,
  createEventGate,
  isTrackedHost,
  isValidMeasurementId,
  sanitizeEventParams,
  sanitizePath,
} from "./analytics-core";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID = String((import.meta.env.VITE_GA4_MEASUREMENT_ID as string | undefined) ?? "").trim();

let initialized = false;
let pendingPageView: number | undefined;

const clickGate = createEventGate(1500);
const pageViewGate = createEventGate(1000);
const conversionGate = createEventGate(Number.POSITIVE_INFINITY);

export function analyticsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return isValidMeasurementId(GA_ID) && isTrackedHost(window.location.hostname);
}

export function trackEvent(name: string, params: Record<string, unknown> = {}): boolean {
  if (!name || typeof name !== "string") return false;
  if (typeof window === "undefined" || !analyticsEnabled()) return false;
  if (typeof window.gtag !== "function") return false;
  window.gtag("event", name, sanitizeEventParams(params));
  return true;
}

/** Send one conversion event per form attempt. Duplicate server responses are filtered by the caller. */
export function trackConversion(name: string, key: string, params: Record<string, unknown> = {}): boolean {
  if (!name || typeof name !== "string") return false;
  if (typeof window === "undefined" || !analyticsEnabled()) return false;
  const cleanKey = String(key ?? "").trim().slice(0, 140);
  if (!cleanKey) return false;
  if (!conversionGate.shouldSend(`${name}|${cleanKey}`)) return false;
  return trackEvent(name, params);
}

/** Send a page_view for the current path only once inside the cooldown window. */
export function trackPageView(pathname?: string, title?: string): boolean {
  if (typeof window === "undefined" || !analyticsEnabled()) return false;
  const path = sanitizePath(pathname ?? window.location.pathname);
  if (!pageViewGate.shouldSend(path)) return false;
  const params = buildPageViewParams(path, title ?? document.title);
  return trackEvent("page_view", params);
}

function queuePageView(): void {
  if (typeof window === "undefined" || !analyticsEnabled()) return;
  if (pendingPageView !== undefined) window.clearTimeout(pendingPageView);
  // Wait briefly so the route effect can update document.title before the page_view is sent.
  pendingPageView = window.setTimeout(() => {
    pendingPageView = undefined;
    trackPageView();
  }, 100);
}

function onDocumentClick(event: MouseEvent): void {
  if (!analyticsEnabled()) return;
  const target = event.target as Element | null;
  const link = target?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!link) return;
  const href = link.getAttribute("href") ?? "";
  const name = classifyClick(href);
  if (!name) return;
  const params = buildClickParams(href, window.location.pathname);
  if (!clickGate.shouldSend(`${name}|${params.link_url ?? ""}|${params.page_path ?? ""}`)) return;
  trackEvent(name, params);
}

function patchHistory(): void {
  const originalPush = window.history.pushState;
  const originalReplace = window.history.replaceState;
  window.history.pushState = function patchedPushState(this: History, data: unknown, unused: string, url?: string | URL | null) {
    originalPush.call(this, data, unused, url);
    queuePageView();
  };
  window.history.replaceState = function patchedReplaceState(this: History, data: unknown, unused: string, url?: string | URL | null) {
    originalReplace.call(this, data, unused, url);
    queuePageView();
  };
  window.addEventListener("popstate", queuePageView);
}

export function initAnalytics(): void {
  if (initialized || typeof window === "undefined" || typeof document === "undefined") return;
  initialized = true;
  if (!analyticsEnabled()) return;

  window.dataLayer = window.dataLayer || [];
  // gtag.js reads the arguments object, not a plain array. An array here silently drops network hits.
  window.gtag = function gtag() {
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, {
    // Page views are sent manually so SPA route changes are counted and query strings are stripped.
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(script);

  document.addEventListener("click", onDocumentClick, { passive: true });
  patchHistory();
  queuePageView();
}

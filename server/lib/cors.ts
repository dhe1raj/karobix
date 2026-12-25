/**
 * Exact-origin CORS allowlist for the public marketing website.
 * Approved origins come from MARKETING_ALLOWED_ORIGINS, or are derived from PUBLIC_SITE_URL when unset.
 */
export function normalizeHttpOrigin(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw || raw === "null") return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (url.pathname !== "/" && url.pathname !== "") return null;
    if (url.search || url.hash) return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
}

function isLocalHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
}

export function approvedMarketingOrigins(env: Record<string, string | undefined> = process.env): Set<string> {
  const explicit = (env.MARKETING_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((entry) => normalizeHttpOrigin(entry))
    .filter((entry): entry is string => !!entry);
  if (explicit.length) return new Set(explicit);

  const origins = new Set<string>();
  const site = normalizeHttpOrigin(env.PUBLIC_SITE_URL);
  if (!site) return origins;
  origins.add(site);
  try {
    const url = new URL(site);
    if (!isLocalHostname(url.hostname)) {
      const alternate = new URL(site);
      alternate.hostname = url.hostname.startsWith("www.") ? url.hostname.slice(4) : `www.${url.hostname}`;
      origins.add(alternate.origin.toLowerCase());
    }
  } catch {
    // Ignore malformed variants; the normalized origin above is already approved.
  }
  return origins;
}

export function isApprovedMarketingOrigin(origin: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const normalized = normalizeHttpOrigin(origin);
  return !!normalized && approvedMarketingOrigins(env).has(normalized);
}

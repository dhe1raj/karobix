import { approvedMarketingOrigins, normalizeHttpOrigin } from "./cors";
import { resolveSupabaseSecretKey } from "./supabase-config";

/**
 * Fail-closed runtime identity guard.
 *
 * A domain name or frontend flag is not an isolation boundary. Before the server
 * opens the database or starts listening, production runtimes must prove that:
 * - DB_DRIVER and STORAGE_DRIVER are the production drivers;
 * - DATABASE_URL and SUPABASE_URL identify the same Supabase project;
 * - that project is the exact project assigned to this runtime role;
 * - PUBLIC_SITE_URL, the CORS allowlist, the Supabase server key and payment key are valid.
 *
 * Non-production runtimes may use local SQLite or local PostgreSQL, and may target
 * development/demo Supabase projects, but are always blocked from the production project.
 * Never include URLs, keys or passwords in errors or logs.
 */
export const KAROBIX_PROJECT_REFS = {
  production: "htlyeripsnvmhlbgaodo",
  demo: "ojzxoamcymaylshnyxoa",
  development: "pvskzbawxhvmwwfvvgoi",
} as const;

export type RuntimeRole = "production" | "demo" | "development" | "local-test";

export interface RuntimeIdentity {
  role: RuntimeRole;
  projectRef: string | null;
  supabaseRef: string | null;
  siteOrigin: string | null;
  dbDriver: "postgres" | "sqlite" | "none";
  storageDriver: "supabase" | "local" | "none";
}

export class RuntimeIdentityError extends Error {
  readonly code = "RUNTIME_IDENTITY_ERROR";
  constructor(message: string) {
    super(message);
    this.name = "RuntimeIdentityError";
  }
}

function reject(message: string): never {
  throw new RuntimeIdentityError(message);
}

function normalizedDbDriver(env: Record<string, string | undefined>): "postgres" | "sqlite" | "none" {
  const raw = (env.DB_DRIVER ?? "").trim().toLowerCase();
  if (raw === "postgres" || raw === "postgresql" || raw === "pg") return "postgres";
  if (raw === "sqlite" || raw === "") return "sqlite";
  reject('Unsupported DB_DRIVER. Use "postgres" or "sqlite".');
}

function normalizedStorageDriver(env: Record<string, string | undefined>): "supabase" | "local" | "none" {
  const raw = (env.STORAGE_DRIVER ?? "").trim().toLowerCase();
  if (raw === "supabase") return "supabase";
  if (raw === "local" || raw === "") return "local";
  reject('Unsupported STORAGE_DRIVER. Use "supabase" or "local".');
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

/** Extract the Supabase project reference from a Supabase URL or return null if it is not a standard project URL. */
export function projectRefFromSupabaseUrl(raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password || url.port || url.search || url.hash) return null;
    if (url.pathname !== "/" && url.pathname !== "") return null;
    const match = /^([a-z0-9-]+)\.supabase\.co$/i.exec(url.hostname);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Extract the Supabase project reference from a direct or pooler database URL. Never returns credentials. */
export function projectRefFromDatabaseUrl(raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["postgres:", "postgresql:"].includes(url.protocol)) return null;
    const host = url.hostname.toLowerCase();
    const direct = /^db\.([a-z0-9-]+)\.supabase\.co$/i.exec(host);
    if (direct) return direct[1].toLowerCase();
    if (/^[a-z0-9-]+\.pooler\.supabase\.com$/i.test(host)) {
      const username = decodeURIComponent(url.username || "");
      const match = /^postgres\.([a-z0-9-]+)$/i.exec(username);
      return match ? match[1].toLowerCase() : null;
    }
    return null;
  } catch {
    return null;
  }
}

function isLocalDatabaseUrl(raw: string | undefined): boolean {
  const value = (raw ?? "").trim();
  if (!value) return false;
  try {
    const url = new URL(value);
    return ["postgres:", "postgresql:"].includes(url.protocol) && isLocalHost(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function validPaymentKey(value: string | undefined): boolean {
  const key = (value ?? "").trim();
  return /^[0-9a-fA-F]{64}$/.test(key) || /^[A-Za-z0-9+/]{43}=$/.test(key);
}

export function assertRuntimeIdentity(env: Record<string, string | undefined> = process.env): RuntimeIdentity {
  const nodeEnv = (env.NODE_ENV ?? "").trim();
  const dbDriver = normalizedDbDriver(env);
  const storageDriver = normalizedStorageDriver(env);

  // Local test servers deliberately run production-mode code paths against temporary SQLite/local storage.
  // This exception never applies to a PostgreSQL/Supabase runtime, so it cannot weaken a real deployment.
  if (nodeEnv === "production" && env.KAROBIX_ALLOW_LOCAL_TEST_RUNTIME === "true") {
    if (dbDriver === "postgres" || storageDriver === "supabase") {
      reject("KAROBIX_ALLOW_LOCAL_TEST_RUNTIME is only allowed with SQLite and local storage.");
    }
    return {
      role: "local-test",
      projectRef: null,
      supabaseRef: null,
      siteOrigin: normalizeHttpOrigin(env.PUBLIC_SITE_URL),
      dbDriver,
      storageDriver,
    };
  }

  const databaseUrl = (env.DATABASE_URL ?? "").trim();
  const dbRef = projectRefFromDatabaseUrl(databaseUrl);
  const supabaseRef = projectRefFromSupabaseUrl(env.SUPABASE_URL);

  if (nodeEnv === "production") {
    const demoFlag = (env.DEMO_MODE ?? "").trim().toLowerCase();
    if (demoFlag !== "true" && demoFlag !== "false") {
      reject('DEMO_MODE must be explicitly set to "true" (public demo) or "false" (commercial production) in production.');
    }
    const role: "production" | "demo" = demoFlag === "true" ? "demo" : "production";
    const expectedRef = role === "production" ? KAROBIX_PROJECT_REFS.production : KAROBIX_PROJECT_REFS.demo;
    const expectedOrigin = role === "production" ? "https://app.karobix.in" : "https://demo.karobix.in";

    if (dbDriver !== "postgres") reject("DB_DRIVER must be postgres in production.");
    if (storageDriver !== "supabase") reject("STORAGE_DRIVER must be supabase in production.");
    if (!databaseUrl) reject("DATABASE_URL is required in production.");
    if (dbDriver === "postgres" && !dbRef) {
      reject("DATABASE_URL must identify a Supabase project (direct db.<ref>.supabase.co host or pooler user postgres.<ref>).");
    }
    if (!supabaseRef) reject("SUPABASE_URL must be a valid https://<project-ref>.supabase.co project URL.");
    if (dbRef !== supabaseRef) {
      reject("Runtime identity mismatch: DATABASE_URL and SUPABASE_URL belong to different Supabase projects.");
    }
    if (dbRef !== expectedRef) {
      reject(`Runtime identity mismatch: this ${role} runtime is not configured for its assigned Supabase project.`);
    }

    const siteOrigin = normalizeHttpOrigin(env.PUBLIC_SITE_URL);
    if (siteOrigin !== expectedOrigin) {
      reject(`PUBLIC_SITE_URL must be exactly ${expectedOrigin} for this ${role} runtime.`);
    }

    const key = resolveSupabaseSecretKey(env);
    if (!key.key) reject(key.error ?? "A Supabase server key is required in production.");

    const allowed = approvedMarketingOrigins(env);
    if (role === "production") {
      const required = ["https://karobix.in", "https://www.karobix.in"];
      const forbidden = ["https://app.karobix.in", "https://demo.karobix.in", "https://www.app.karobix.in", "https://www.demo.karobix.in"];
      if (allowed.size !== required.length || !required.every((origin) => allowed.has(origin)) || forbidden.some((origin) => allowed.has(origin))) {
        reject("MARKETING_ALLOWED_ORIGINS must contain exactly https://karobix.in and https://www.karobix.in for the commercial production runtime.");
      }
      if (!validPaymentKey(env.PAYMENT_SECRETS_ENCRYPTION_KEY)) {
        reject("PAYMENT_SECRETS_ENCRYPTION_KEY must be exactly 64 hexadecimal characters or 44-character standard base64 in production.");
      }
    } else {
      // The demo must never accept cross-origin calls intended for the commercial/marketing sites.
      const forbidden = ["https://karobix.in", "https://www.karobix.in", "https://app.karobix.in", "https://www.app.karobix.in"];
      if (!allowed.has("https://demo.karobix.in") || forbidden.some((origin) => allowed.has(origin))) {
        reject("Demo CORS origins must be limited to the demo site, with no commercial or marketing origins.");
      }
      const paymentKey = (env.PAYMENT_SECRETS_ENCRYPTION_KEY ?? "").trim();
      if (paymentKey && !validPaymentKey(paymentKey)) {
        reject("PAYMENT_SECRETS_ENCRYPTION_KEY is set but is not a valid 32-byte key.");
      }
    }

    return { role, projectRef: dbRef, supabaseRef, siteOrigin, dbDriver, storageDriver };
  }

  // Non-production runtimes may use local databases or the development/demo projects, never production.
  if (dbRef === KAROBIX_PROJECT_REFS.production || supabaseRef === KAROBIX_PROJECT_REFS.production) {
    reject("Refusing to connect a non-production runtime to the production Supabase project.");
  }
  if (dbRef && supabaseRef && dbRef !== supabaseRef) {
    reject("Runtime identity mismatch: DATABASE_URL and SUPABASE_URL belong to different Supabase projects.");
  }
  if (databaseUrl && !dbRef && !isLocalDatabaseUrl(databaseUrl)) {
    reject("DATABASE_URL must target a local database, a development/demo Supabase project, or be unset.");
  }

  return {
    role: "development",
    projectRef: dbRef,
    supabaseRef,
    siteOrigin: normalizeHttpOrigin(env.PUBLIC_SITE_URL),
    dbDriver,
    storageDriver,
  };
}

/**
 * Fail-closed runtime identity guard regressions.
 * These tests use fake local values only and never connect to a database.
 */
import { describe, expect, test } from "bun:test";
import {
  assertRuntimeIdentity,
  KAROBIX_PROJECT_REFS,
  projectRefFromDatabaseUrl,
  projectRefFromSupabaseUrl,
  RuntimeIdentityError,
} from "../lib/environment";

const PAYMENT_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const PG_URL_PREFIX = "postgresql:" + "//";
const TEST_SUPABASE_KEY = "sb_secret_" + "test-only-not-a-real-key";

function poolerUrl(ref: string, password = "fake-password", username = `postgres.${ref}`): string {
  return `${PG_URL_PREFIX}${username}:${password}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`;
}

function productionEnv(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    NODE_ENV: "production",
    DEMO_MODE: "false",
    DB_DRIVER: "postgres",
    STORAGE_DRIVER: "supabase",
    DATABASE_URL: poolerUrl(KAROBIX_PROJECT_REFS.production),
    SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.production}.supabase.co`,
    SUPABASE_SECRET_KEY: TEST_SUPABASE_KEY,
    PAYMENT_SECRETS_ENCRYPTION_KEY: PAYMENT_KEY,
    PUBLIC_SITE_URL: "https://app.karobix.in",
    MARKETING_ALLOWED_ORIGINS: "https://karobix.in,https://www.karobix.in",
    ...overrides,
  };
}

function demoEnv(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    NODE_ENV: "production",
    DEMO_MODE: "true",
    DB_DRIVER: "postgres",
    STORAGE_DRIVER: "supabase",
    DATABASE_URL: poolerUrl(KAROBIX_PROJECT_REFS.demo),
    SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.demo}.supabase.co`,
    SUPABASE_SECRET_KEY: TEST_SUPABASE_KEY,
    PAYMENT_SECRETS_ENCRYPTION_KEY: PAYMENT_KEY,
    PUBLIC_SITE_URL: "https://demo.karobix.in",
    ...overrides,
  };
}

function expectIdentityError(fn: () => unknown, pattern?: RegExp): void {
  let caught: unknown;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(RuntimeIdentityError);
  if (pattern) expect(String((caught as Error).message)).toMatch(pattern);
}

describe("runtime project identity parsing", () => {
  test("extracts direct and pooler references without exposing credentials", () => {
    expect(projectRefFromDatabaseUrl(`${PG_URL_PREFIX}postgres:pw@db.abcdefghijklmnopqrst.supabase.co:5432/postgres`)).toBe("abcdefghijklmnopqrst");
    expect(projectRefFromDatabaseUrl(poolerUrl("abcdefghijklmnopqrst", "pw"))).toBe("abcdefghijklmnopqrst");
    expect(projectRefFromDatabaseUrl(`${PG_URL_PREFIX}postgres.abcdefghijklmnopqrst%40:pw@aws-0-ap-south-1.pooler.supabase.com/postgres`)).toBeNull();
    expect(projectRefFromDatabaseUrl(`${PG_URL_PREFIX}postgres:pw@evil.example/db`)).toBeNull();
    expect(projectRefFromDatabaseUrl("not-a-url")).toBeNull();
    expect(projectRefFromSupabaseUrl("https://abcdefghijklmnopqrst.supabase.co")).toBe("abcdefghijklmnopqrst");
    expect(projectRefFromSupabaseUrl("http://abcdefghijklmnopqrst.supabase.co")).toBeNull();
    expect(projectRefFromSupabaseUrl("https://abcdefghijklmnopqrst.supabase.co/storage/v1")).toBeNull();
    expect(projectRefFromSupabaseUrl("https://user:pw@abcdefghijklmnopqrst.supabase.co")).toBeNull();
  });
});

describe("production and demo startup identity guard", () => {
  test("accepts the exact production and demo identities", () => {
    const prod = assertRuntimeIdentity(productionEnv());
    expect(prod).toMatchObject({ role: "production", projectRef: KAROBIX_PROJECT_REFS.production, supabaseRef: KAROBIX_PROJECT_REFS.production, dbDriver: "postgres", storageDriver: "supabase" });
    const demo = assertRuntimeIdentity(demoEnv());
    expect(demo).toMatchObject({ role: "demo", projectRef: KAROBIX_PROJECT_REFS.demo, supabaseRef: KAROBIX_PROJECT_REFS.demo, dbDriver: "postgres", storageDriver: "supabase" });
  });

  test("rejects production app pointed at the demo project and demo pointed at production", () => {
    expectIdentityError(
      () => assertRuntimeIdentity(productionEnv({
        DATABASE_URL: poolerUrl(KAROBIX_PROJECT_REFS.demo),
        SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.demo}.supabase.co`,
      })),
      /not configured for its assigned Supabase project/,
    );
    expectIdentityError(
      () => assertRuntimeIdentity(demoEnv({
        DATABASE_URL: poolerUrl(KAROBIX_PROJECT_REFS.production),
        SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.production}.supabase.co`,
      })),
      /not configured for its assigned Supabase project/,
    );
  });

  test("rejects mismatched DATABASE_URL and SUPABASE_URL references and unrecognised targets", () => {
    expectIdentityError(
      () => assertRuntimeIdentity(productionEnv({
        SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.demo}.supabase.co`,
      })),
      /different Supabase projects/,
    );
    expectIdentityError(
      () => assertRuntimeIdentity(productionEnv({
        DATABASE_URL: `${PG_URL_PREFIX}postgres:fake-password@db.example.com:5432/postgres`,
      })),
      /must identify a Supabase project/,
    );
    expectIdentityError(
      () => assertRuntimeIdentity(demoEnv({ SUPABASE_URL: "https://evil.example" })),
      /SUPABASE_URL must be a valid/,
    );
  });

  test("rejects production with missing or wrong role, driver, storage, site, key and CORS configuration", () => {
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ DEMO_MODE: undefined })), /DEMO_MODE must be explicitly/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ DEMO_MODE: "maybe" })), /DEMO_MODE must be explicitly/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ DB_DRIVER: "sqlite" })), /DB_DRIVER must be postgres/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ STORAGE_DRIVER: "local" })), /STORAGE_DRIVER must be supabase/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ PUBLIC_SITE_URL: "https://demo.karobix.in" })), /PUBLIC_SITE_URL must be exactly/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ PUBLIC_SITE_URL: "http://app.karobix.in" })), /PUBLIC_SITE_URL must be exactly/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ SUPABASE_SECRET_KEY: undefined })), /Supabase server key/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ SUPABASE_SECRET_KEY: "sb_publishable_not-a-secret" })), /not a valid sb_secret/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ PAYMENT_SECRETS_ENCRYPTION_KEY: "too-short" })), /PAYMENT_SECRETS_ENCRYPTION_KEY/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ MARKETING_ALLOWED_ORIGINS: "https://karobix.in" })), /MARKETING_ALLOWED_ORIGINS must contain exactly/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ MARKETING_ALLOWED_ORIGINS: "https://karobix.in,https://www.karobix.in,https://demo.karobix.in" })), /MARKETING_ALLOWED_ORIGINS must contain exactly/);
    expectIdentityError(() => assertRuntimeIdentity(productionEnv({ MARKETING_ALLOWED_ORIGINS: undefined })), /MARKETING_ALLOWED_ORIGINS must contain exactly/);
  });

  test("rejects demo with commercial site/origin or invalid configured keys", () => {
    expectIdentityError(() => assertRuntimeIdentity(demoEnv({ PUBLIC_SITE_URL: "https://app.karobix.in" })), /PUBLIC_SITE_URL must be exactly/);
    expectIdentityError(() => assertRuntimeIdentity(demoEnv({ MARKETING_ALLOWED_ORIGINS: "https://karobix.in,https://www.karobix.in" })), /Demo CORS origins/);
    expectIdentityError(() => assertRuntimeIdentity(demoEnv({ MARKETING_ALLOWED_ORIGINS: "https://karobix.in,https://demo.karobix.in" })), /Demo CORS origins/);
    expectIdentityError(() => assertRuntimeIdentity(demoEnv({ MARKETING_ALLOWED_ORIGINS: "https://evil.example" })), /Demo CORS origins/);
    expectIdentityError(() => assertRuntimeIdentity(demoEnv({ PAYMENT_SECRETS_ENCRYPTION_KEY: "bad" })), /PAYMENT_SECRETS_ENCRYPTION_KEY/);
  });

  test("does not include credentials in errors", () => {
    const secretDbUrl = poolerUrl(KAROBIX_PROJECT_REFS.demo, "do-not-print-this-password");
    const secretKey = "sb_secret_" + "do-not-print-this-key";
    let message = "";
    try {
      assertRuntimeIdentity(productionEnv({ DATABASE_URL: secretDbUrl, SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.demo}.supabase.co`, SUPABASE_SECRET_KEY: secretKey }));
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).not.toContain("do-not-print-this-password");
    expect(message).not.toContain("do-not-print-this-key");
    expect(message).not.toContain("postgresql://");
  });
});

describe("non-production and local test runtime guard", () => {
  test("blocks non-production runtimes from the production project", () => {
    expectIdentityError(
      () => assertRuntimeIdentity({
        NODE_ENV: "development", DEMO_MODE: "true", DB_DRIVER: "postgres", STORAGE_DRIVER: "supabase",
        DATABASE_URL: poolerUrl(KAROBIX_PROJECT_REFS.production, "pw"),
        SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.production}.supabase.co`,
      }),
      /Refusing to connect a non-production runtime to the production Supabase project/,
    );
    expectIdentityError(
      () => assertRuntimeIdentity({
        NODE_ENV: "test", DB_DRIVER: "postgres", STORAGE_DRIVER: "supabase",
        DATABASE_URL: `${PG_URL_PREFIX}postgres:pw@127.0.0.1:5432/karobix_test`,
        SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.production}.supabase.co`,
      }),
      /Refusing to connect a non-production runtime to the production Supabase project/,
    );
  });

  test("allows the development/demo projects and local PostgreSQL only outside production", () => {
    const dev = assertRuntimeIdentity({
      NODE_ENV: "development", DB_DRIVER: "postgres", STORAGE_DRIVER: "supabase",
      DATABASE_URL: poolerUrl(KAROBIX_PROJECT_REFS.development, "pw"),
      SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.development}.supabase.co`,
    });
    expect(dev).toMatchObject({ role: "development", projectRef: KAROBIX_PROJECT_REFS.development, supabaseRef: KAROBIX_PROJECT_REFS.development });
    const demoTest = assertRuntimeIdentity({
      NODE_ENV: "test", DB_DRIVER: "postgres", STORAGE_DRIVER: "supabase",
      DATABASE_URL: poolerUrl(KAROBIX_PROJECT_REFS.demo, "pw"),
      SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.demo}.supabase.co`,
    });
    expect(demoTest.projectRef).toBe(KAROBIX_PROJECT_REFS.demo);
    const local = assertRuntimeIdentity({ NODE_ENV: "test", DB_DRIVER: "postgres", STORAGE_DRIVER: "local", DATABASE_URL: `${PG_URL_PREFIX}postgres:pw@127.0.0.1:5432/karobix_test`, SUPABASE_URL: "" });
    expect(local).toMatchObject({ role: "development", projectRef: null, dbDriver: "postgres" });
    const sqlite = assertRuntimeIdentity({ NODE_ENV: "development", DB_DRIVER: "sqlite", STORAGE_DRIVER: "local" });
    expect(sqlite).toMatchObject({ role: "development", dbDriver: "sqlite", storageDriver: "local" });
  });

  test("local-test exception is limited to SQLite/local storage and cannot relax a real Supabase runtime", () => {
    const localTest = assertRuntimeIdentity({
      NODE_ENV: "production", DEMO_MODE: "false", DB_DRIVER: "sqlite", STORAGE_DRIVER: "local",
      KAROBIX_ALLOW_LOCAL_TEST_RUNTIME: "true", PUBLIC_SITE_URL: "https://app.karobix.in",
    });
    expect(localTest.role).toBe("local-test");
    expectIdentityError(
      () => assertRuntimeIdentity({
        NODE_ENV: "production", DEMO_MODE: "false", DB_DRIVER: "postgres", STORAGE_DRIVER: "local",
        KAROBIX_ALLOW_LOCAL_TEST_RUNTIME: "true",
      }),
      /only allowed with SQLite and local storage/,
    );
    expectIdentityError(
      () => assertRuntimeIdentity({
        NODE_ENV: "production", DEMO_MODE: "false", DB_DRIVER: "sqlite", STORAGE_DRIVER: "supabase",
        KAROBIX_ALLOW_LOCAL_TEST_RUNTIME: "true",
      }),
      /only allowed with SQLite and local storage/,
    );
  });

  test("server process exits before listening when production uses another environment's database", async () => {
    const secretPassword = "do-not-print-this-password";
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (value !== undefined) env[key] = value;
    }
    Object.assign(env, {
      NODE_ENV: "production",
      DEMO_MODE: "false",
      DB_DRIVER: "postgres",
      STORAGE_DRIVER: "supabase",
      PORT: "3299",
      HOST: "127.0.0.1",
      DATABASE_URL: poolerUrl(KAROBIX_PROJECT_REFS.demo, secretPassword),
      SUPABASE_URL: `https://${KAROBIX_PROJECT_REFS.demo}.supabase.co`,
      SUPABASE_SECRET_KEY: TEST_SUPABASE_KEY,
      PAYMENT_SECRETS_ENCRYPTION_KEY: PAYMENT_KEY,
      PUBLIC_SITE_URL: "https://app.karobix.in",
      MARKETING_ALLOWED_ORIGINS: "https://karobix.in,https://www.karobix.in",
    });
    delete env.KAROBIX_ALLOW_LOCAL_TEST_RUNTIME;
    const proc = Bun.spawn(["bun", "run", "server/index.ts"], { env, stdout: "pipe", stderr: "pipe" });
    const timer = setTimeout(() => proc.kill(), 10000);
    const [exitCode, stdout, stderr] = await Promise.all([
      proc.exited,
      new Response(proc.stdout as any).text(),
      new Response(proc.stderr as any).text(),
    ]);
    clearTimeout(timer);
    expect(exitCode).not.toBe(0);
    expect(stderr + stdout).toMatch(/Runtime identity mismatch|not configured for its assigned Supabase project/);
    expect(stderr + stdout).not.toContain(secretPassword);
    expect(stderr + stdout).not.toContain("listening on");
  }, 15000);
});

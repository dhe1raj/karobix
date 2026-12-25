/**
 * Three-website deployment regressions:
 * - static marketing site CORS + CSRF on /api/public/* only;
 * - public demo instance isolation (no platform admin, registration, invitations, password changes, reset).
 * Runs against temporary SQLite databases and never touches data/onepos.db.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { Database } from "bun:sqlite";

const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const CORS_PORT = 3211;
const CORS_BASE = `http://127.0.0.1:${CORS_PORT}`;
const CORS_DB = "data/test-multisite-cors.db";
const DEMO_PORT = 3212;
const DEMO_BASE = `http://127.0.0.1:${DEMO_PORT}`;
const DEMO_DB = "data/test-multisite-demo.db";

function cleanDb(path: string) {
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      rmSync(`${path}${suffix}`, { force: true });
    } catch {}
  }
}

async function waitForServer(url: string) {
  for (let i = 0; i < 250; i++) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {}
    await Bun.sleep(200);
  }
  throw new Error(`Server did not start: ${url}`);
}

async function login(email: string, password: string) {
  const res = await fetch(`${DEMO_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cookie = (res.headers.getSetCookie?.() ?? [])
    .map((value) => value.split(";")[0])
    .filter((value) => value.startsWith("onepos_session="))
    .join("; ");
  const body: any = await res.json().catch(() => null);
  return { res, cookie, body };
}

function leadPayload(suffix: string) {
  return {
    name: "Website Tester",
    businessName: "Test Restaurant",
    phone: "+919876543210",
    email: `site-${suffix}-${Date.now()}@example.test`,
    businessType: "Restaurant",
    branchCount: 1,
    message: "Testing the marketing website enquiry flow.",
    idempotencyKey: crypto.randomUUID(),
    sourcePage: "/contact",
  };
}

describe("marketing website API CORS and CSRF boundaries", () => {
  let proc: ReturnType<typeof Bun.spawn>;

  beforeAll(async () => {
    cleanDb(CORS_DB);
    proc = Bun.spawn(["bun", "run", "server/index.ts"], {
      env: {
        ...process.env,
        PORT: String(CORS_PORT),
        ONEPOS_DB: CORS_DB,
        DB_DRIVER: "sqlite",
        STORAGE_DRIVER: "local",
        NODE_ENV: "production",
        DEMO_MODE: "false",
        ALLOW_DEMO_RESET: "false",
        PUBLIC_SITE_URL: "https://app.karobix.in",
        MARKETING_ALLOWED_ORIGINS: "https://karobix.in,https://www.karobix.in",
        KAROBIX_ALLOW_LOCAL_TEST_RUNTIME: "true",
        PAYMENT_SECRETS_ENCRYPTION_KEY: SECRET_KEY,
        WEBSITE_LEAD_RATE_10MIN: "1000",
        WEBSITE_LEAD_RATE_DAY: "5000",
      },
      stdout: "ignore",
      stderr: "ignore",
    });
    await waitForServer(CORS_BASE);
  }, 45000);

  afterAll(async () => {
    proc?.kill();
    await Bun.sleep(200);
    cleanDb(CORS_DB);
  });

  test("marks the production application as non-demo", async () => {
    const res = await fetch(`${CORS_BASE}/api/health`);
    expect(res.status).toBe(200);
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/script-src 'self' 'nonce-[a-f0-9]+'/);
    expect(csp).toContain("object-src 'none'");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(body.demoMode).toBe(false);
    expect(body.publicDemo).toBe(false);
  });

  test("allows exact-origin CORS for both approved marketing origins on public read endpoints", async () => {
    for (const origin of ["https://karobix.in", "https://www.karobix.in"]) {
      const res = await fetch(`${CORS_BASE}/api/public/site-config`, { headers: { origin } });
      expect(res.status).toBe(200);
      expect(res.headers.get("access-control-allow-origin")).toBe(origin);
      expect(res.headers.get("vary") ?? "").toContain("Origin");
      expect(res.headers.get("access-control-allow-credentials")).toBeNull();
    }
  });

  test("does not grant CORS to unapproved or lookalike origins", async () => {
    for (const origin of [
      "https://evil.example",
      "https://karobix.in.evil.example",
      "https://app.karobix.in",
      "https://demo.karobix.in",
      "http://karobix.in",
      "null",
    ]) {
      const res = await fetch(`${CORS_BASE}/api/public/site-config`, { headers: { origin } });
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  test("answers approved preflight requests and rejects other preflight origins", async () => {
    const allowed = await fetch(`${CORS_BASE}/api/public/enquiries`, {
      method: "OPTIONS",
      headers: {
        origin: "https://karobix.in",
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type",
      },
    });
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get("access-control-allow-origin")).toBe("https://karobix.in");
    expect(allowed.headers.get("access-control-allow-methods") ?? "").toContain("POST");
    expect((allowed.headers.get("access-control-allow-headers") ?? "").toLowerCase()).toContain("content-type");

    const denied = await fetch(`${CORS_BASE}/api/public/enquiries`, {
      method: "OPTIONS",
      headers: { origin: "https://evil.example", "access-control-request-method": "POST" },
    });
    expect(denied.status).toBe(403);
    expect(denied.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("accepts a lead from the approved marketing origin and returns CORS headers", async () => {
    const res = await fetch(`${CORS_BASE}/api/public/enquiries`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://karobix.in" },
      body: JSON.stringify(leadPayload("allowed")),
    });
    expect(res.status).toBe(201);
    expect(res.headers.get("access-control-allow-origin")).toBe("https://karobix.in");
    const body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(body.reference).toMatch(/^ENQ-/);
  });

  test("blocks cross-origin lead posts from unapproved origins", async () => {
    const res = await fetch(`${CORS_BASE}/api/public/demo-requests`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify(leadPayload("blocked")),
    });
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    const body: any = await res.json();
    expect(body.code).toBe("CSRF");
  });

  test("keeps the marketing-origin CSRF exception limited to /api/public/*", async () => {
    const res = await fetch(`${CORS_BASE}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://karobix.in" },
      body: JSON.stringify({ email: "nobody@example.test", password: "WrongPass123" }),
    });
    expect(res.status).toBe(403);
    const body: any = await res.json();
    expect(body.code).toBe("CSRF");
  });
});

describe("public demo instance isolation", () => {
  let proc: ReturnType<typeof Bun.spawn>;

  beforeAll(async () => {
    cleanDb(DEMO_DB);
    proc = Bun.spawn(["bun", "run", "server/index.ts"], {
      env: {
        ...process.env,
        PORT: String(DEMO_PORT),
        ONEPOS_DB: DEMO_DB,
        DB_DRIVER: "sqlite",
        STORAGE_DRIVER: "local",
        NODE_ENV: "production",
        DEMO_MODE: "true",
        // Deliberately misconfigured to prove the public demo never enables reset.
        ALLOW_DEMO_RESET: "true",
        PUBLIC_SITE_URL: "https://demo.karobix.in",
        KAROBIX_ALLOW_LOCAL_TEST_RUNTIME: "true",
        PAYMENT_SECRETS_ENCRYPTION_KEY: SECRET_KEY,
      },
      stdout: "ignore",
      stderr: "ignore",
    });
    await waitForServer(DEMO_BASE);
  }, 90000);

  afterAll(async () => {
    proc?.kill();
    await Bun.sleep(200);
    cleanDb(DEMO_DB);
  });

  test("identifies itself as a public demo with synthetic data and no platform admin", async () => {
    const health: any = await (await fetch(`${DEMO_BASE}/api/health`)).json();
    expect(health.demoMode).toBe(true);
    expect(health.publicDemo).toBe(true);

    const accountsRes = await fetch(`${DEMO_BASE}/api/demo/accounts`);
    expect(accountsRes.status).toBe(200);
    const accounts: any = await accountsRes.json();
    expect(accounts.enabled).toBe(true);
    expect(accounts.publicDemo).toBe(true);
    expect(accounts.resetEnabled).toBe(false);
    const roles = new Set(accounts.accounts.map((a: any) => a.role));
    for (const role of ["owner", "cashier", "waiter", "kitchen"]) expect(roles.has(role)).toBe(true);
    expect(accounts.accounts.some((a: any) => /platform|specialist/i.test(a.email))).toBe(false);

    const db = new Database(DEMO_DB, { readonly: true });
    try {
      const privileged = db.query(
        `SELECT COUNT(*) AS c FROM users WHERE is_platform_admin = 1 OR lower(email) IN ('platform@demo.onepos.app', 'specialist@demo.onepos.app')`,
      ).get() as { c: number };
      expect(privileged.c).toBe(0);
      const counts = db.query(
        `SELECT (SELECT COUNT(*) FROM tenants) AS tenants,
                (SELECT COUNT(*) FROM products) AS products,
                (SELECT COUNT(*) FROM tables) AS tables_count,
                (SELECT COUNT(*) FROM orders) AS orders_count,
                (SELECT COUNT(*) FROM invoices) AS invoices`,
      ).get() as { tenants: number; products: number; tables_count: number; orders_count: number; invoices: number };
      expect(counts.tenants).toBe(1);
      expect(counts.products).toBeGreaterThan(10);
      expect(counts.tables_count).toBeGreaterThan(10);
      expect(counts.orders_count).toBeGreaterThan(0);
      expect(counts.invoices).toBeGreaterThan(0);
    } finally {
      db.close();
    }
  });

  test("rejects platform administrator credentials and allows the demo owner", async () => {
    const platform = await login("platform@demo.onepos.app", "Demo@1234");
    expect(platform.res.status).toBe(401);
    expect(platform.cookie).toBe("");

    const owner = await login("owner@demo.onepos.app", "Demo@1234");
    expect(owner.res.status).toBe(200);
    expect(owner.body.isPlatformAdmin).toBe(false);
    expect(owner.body.tenant.slug).toBe("demo-restaurant");
    expect(owner.body.permissions.includes("platform.manage")).toBe(false);
  });

  test("allows demo cashier, waiter and kitchen accounts to sign in", async () => {
    for (const email of ["cashier@demo.onepos.app", "waiter1@demo.onepos.app", "kitchen1@demo.onepos.app"]) {
      const result = await login(email, "Demo@1234");
      expect(result.res.status).toBe(200);
      expect(result.body.isPlatformAdmin).toBe(false);
      expect(result.body.tenant.slug).toBe("demo-restaurant");
    }
  });

  test("blocks registration, onboarding, password changes and platform/implementer APIs", async () => {
    const register = await fetch(`${DEMO_BASE}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Real User", email: "real@example.test", password: "StrongPass123" }),
    });
    expect(register.status).toBe(403);
    expect(((await register.json()) as any).code).toBe("DEMO_INSTANCE");

    const owner = await login("owner@demo.onepos.app", "Demo@1234");
    expect(owner.res.status).toBe(200);

    const onboarding = await fetch(`${DEMO_BASE}/api/onboarding`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: owner.cookie },
      body: JSON.stringify({ businessName: "Another Restaurant", ownerName: "Real User" }),
    });
    expect(onboarding.status).toBe(403);
    expect(((await onboarding.json()) as any).code).toBe("DEMO_INSTANCE");

    for (const path of ["/api/platform/overview", "/api/platform/leads", "/api/impl/overview"]) {
      const res = await fetch(`${DEMO_BASE}${path}`, { headers: { cookie: owner.cookie } });
      expect(res.status).toBe(403);
      expect(((await res.json()) as any).code).toBe("DEMO_INSTANCE");
    }

    const change = await fetch(`${DEMO_BASE}/api/auth/change-password`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: owner.cookie },
      body: JSON.stringify({ currentPassword: "Demo@1234", newPassword: "ChangedPass123" }),
    });
    expect(change.status).toBe(403);
    expect(((await change.json()) as any).code).toBe("DEMO_INSTANCE");
    // Old demo password still works because the change was blocked.
    expect((await login("owner@demo.onepos.app", "Demo@1234")).res.status).toBe(200);
  });

  test("blocks demo reset, employee invitations, staff password resets and login creation", async () => {
    const owner = await login("owner@demo.onepos.app", "Demo@1234");
    expect(owner.res.status).toBe(200);
    const branchId = owner.body.branches?.[0]?.id;
    expect(branchId).toBeTruthy();

    const dbBefore = new Database(DEMO_DB, { readonly: true });
    const invoicesBefore = (dbBefore.query(`SELECT COUNT(*) AS c FROM invoices`).get() as { c: number }).c;
    dbBefore.close();

    const reset = await fetch(`${DEMO_BASE}/api/demo/reset`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: owner.cookie },
      body: JSON.stringify({ confirm: "RESET_DEMO_DATABASE" }),
    });
    expect(reset.status).toBe(403);
    expect(((await reset.json()) as any).code).toBe("DEMO_INSTANCE");

    const dbAfter = new Database(DEMO_DB, { readonly: true });
    const invoicesAfter = (dbAfter.query(`SELECT COUNT(*) AS c FROM invoices`).get() as { c: number }).c;
    dbAfter.close();
    expect(invoicesAfter).toBe(invoicesBefore);

    const org = await fetch(`${DEMO_BASE}/api/organisation`, { headers: { cookie: owner.cookie } });
    expect(org.status).toBe(200);
    const orgBody: any = await org.json();
    expect(orgBody.demoMode).toBe(true);
    expect(orgBody.demoResetEnabled).toBe(false);

    const employeesRes = await fetch(`${DEMO_BASE}/api/employees`, { headers: { cookie: owner.cookie } });
    expect(employeesRes.status).toBe(200);
    const employees: any = await employeesRes.json();
    const withLogin = employees.items.find((e: any) => e.user_id);
    expect(withLogin).toBeTruthy();

    const resetPassword = await fetch(`${DEMO_BASE}/api/employees/${withLogin.id}/reset-password`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: owner.cookie },
      body: JSON.stringify({ newPassword: "ChangedPass123" }),
    });
    expect(resetPassword.status).toBe(403);
    expect(((await resetPassword.json()) as any).code).toBe("DEMO_INSTANCE");

    const invite = await fetch(`${DEMO_BASE}/api/employees/${withLogin.id}/invite`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: owner.cookie },
      body: "{}",
    });
    expect(invite.status).toBe(403);
    expect(((await invite.json()) as any).code).toBe("DEMO_INSTANCE");

    const newLogin = await fetch(`${DEMO_BASE}/api/employees`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: owner.cookie },
      body: JSON.stringify({ name: "New Login", email: "newlogin@example.test", password: "StrongPass123", roleCode: "waiter", branchId }),
    });
    expect(newLogin.status).toBe(403);
    expect(((await newLogin.json()) as any).code).toBe("DEMO_INSTANCE");

    const invitationAccept = await fetch(`${DEMO_BASE}/api/invitations/not-a-real-token/accept`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "StrongPass123" }),
    });
    expect(invitationAccept.status).toBe(403);
    expect(((await invitationAccept.json()) as any).code).toBe("DEMO_INSTANCE");

    // The original demo password still works after the blocked reset-password attempt.
    expect((await login("cashier@demo.onepos.app", "Demo@1234")).res.status).toBe(200);
  });
});

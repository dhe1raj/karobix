import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { rmSync } from "node:fs";
import { BoundedRateLimiter } from "../lib/rate-limit";
import { ensureSqlitePlatformAdmin, provisionOwnerViaPlatform } from "./provision-helpers";

const PORT = 3231;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DB = "data/test-auth-abuse.db";
const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const PASSWORD = "AbuseTestPass123";

function cleanDb(path: string) {
  for (const suffix of ["", "-wal", "-shm"]) {
    try { rmSync(`${path}${suffix}`, { force: true }); } catch {}
  }
}

async function waitForServer(url: string) {
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`${url}/api/health`)).ok) return;
    } catch {}
    await Bun.sleep(200);
  }
  throw new Error("Auth abuse test server did not start");
}

async function login(email: string, password: string, ip: string) {
  return await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ email, password }),
  });
}

async function register(email: string, ip: string, extra: Record<string, unknown> = {}) {
  return await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ name: "Abuse Tester", email, password: PASSWORD, ...extra }),
  });
}

describe("bounded rate limiter unit behaviour", () => {
  test("enforces the limit and resets after the window or explicit reset", () => {
    const limiter = new BoundedRateLimiter({ limit: 2, windowMs: 1000 });
    expect(limiter.consume("a", 0).allowed).toBe(true);
    expect(limiter.consume("a", 10).allowed).toBe(true);
    const blocked = limiter.consume("a", 20);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(980);
    limiter.reset("a");
    expect(limiter.consume("a", 30).allowed).toBe(true);
    expect(limiter.consume("a", 1029).allowed).toBe(true);
    expect(limiter.consume("a", 1030).allowed).toBe(true);
    expect(limiter.consume("a", 1040).allowed).toBe(true);
    expect(limiter.consume("a", 1050).allowed).toBe(false);
  });

  test("expires entries and prunes them from the map", () => {
    const limiter = new BoundedRateLimiter({ limit: 1, windowMs: 1000 });
    limiter.consume("expired-a", 0);
    limiter.consume("expired-b", 500);
    expect(limiter.size).toBe(2);
    expect(limiter.pruneExpired(1499)).toBe(1);
    expect(limiter.size).toBe(1);
    expect(limiter.pruneExpired(1500)).toBe(1);
    expect(limiter.size).toBe(0);
    const auto = new BoundedRateLimiter({ limit: 1, windowMs: 1000 });
    auto.consume("auto-a", 0);
    auto.consume("auto-b", 500);
    auto.consume("auto-c", 1001);
    expect(auto.size).toBe(2);
  });

  test("keeps memory bounded by evicting the oldest entry at maxKeys", () => {
    const limiter = new BoundedRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });
    expect(limiter.consume("one", 0).allowed).toBe(true);
    expect(limiter.consume("two", 1).allowed).toBe(true);
    expect(limiter.consume("three", 2).allowed).toBe(true);
    expect(limiter.size).toBe(2);
    expect(limiter.consume("three", 3).allowed).toBe(false);
  });
});

describe("login and registration abuse controls", () => {
  let proc: ReturnType<typeof Bun.spawn>;
  const stamp = Date.now();
  const userEmail = `auth.legit.${stamp}@qa.onepos.test`;

  beforeAll(async () => {
    cleanDb(TEST_DB);
    proc = Bun.spawn(["bun", "run", "server/index.ts"], {
      env: {
        ...process.env,
        PORT: String(PORT),
        ONEPOS_DB: TEST_DB,
        DB_DRIVER: "sqlite",
        STORAGE_DRIVER: "local",
        NODE_ENV: "test",
        DEMO_MODE: "false",
        ALLOW_DEMO_RESET: "false",
        PAYMENT_SECRETS_ENCRYPTION_KEY: SECRET_KEY,
        AUTH_LOGIN_IP_LIMIT: "4",
        AUTH_LOGIN_EMAIL_LIMIT: "4",
        AUTH_LOGIN_PAIR_LIMIT: "2",
        AUTH_LOGIN_WINDOW_SECONDS: "60",
        AUTH_REGISTER_IP_LIMIT: "2",
        AUTH_REGISTER_IP_DAY_LIMIT: "10",
        AUTH_REGISTER_WINDOW_SECONDS: "3600",
        AUTH_REGISTER_DAY_WINDOW_SECONDS: "86400",
      },
      stdout: "ignore",
      stderr: "inherit",
    });
    await waitForServer(BASE);
    await ensureSqlitePlatformAdmin(TEST_DB);
    const prov = await provisionOwnerViaPlatform(BASE, {
      ownerName: "Abuse Tester",
      ownerEmail: userEmail,
      password: PASSWORD,
      businessName: "Abuse Test Kitchen",
      branchName: "Main Branch",
      branchCode: "ABT",
    });
    expect(prov.tenantId).toBeTruthy();
  }, 45000);

  afterAll(async () => {
    proc?.kill();
    await Bun.sleep(200);
    cleanDb(TEST_DB);
  });

  test("changing email addresses cannot bypass the per-IP login limit", async () => {
    const ip = "198.51.100.10";
    for (let i = 0; i < 4; i++) {
      const res = await login(`nobody-${stamp}-${i}@qa.onepos.test`, "WrongPass123", ip);
      expect(res.status).toBe(401);
    }
    const blocked = await login(`nobody-${stamp}-different@qa.onepos.test`, "WrongPass123", ip);
    expect(blocked.status).toBe(429);
    expect(((await blocked.json()) as any).code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  test("IP/email pair, normalized email and failed-row persistence stay bounded", async () => {
    const pairEmail = `Pair.${stamp}@QA.Onepos.Test`;
    const pairLower = pairEmail.toLowerCase();
    const ipA = "198.51.100.20";
    expect((await login(pairEmail, "WrongPass123", ipA)).status).toBe(401);
    expect((await login(pairEmail, "WrongPass123", ipA)).status).toBe(401);
    // Third attempt for the same IP + email is blocked by the pair bucket (email bucket is still below its limit).
    expect((await login(pairEmail, "WrongPass123", ipA)).status).toBe(429);

    const db = new Database(TEST_DB, { readonly: true });
    try {
      const history = db.query("SELECT COUNT(*) AS c FROM login_history WHERE email = ? AND success = 0").get(pairLower) as { c: number };
      const audits = db.query("SELECT COUNT(*) AS c FROM audit_logs WHERE event_type = 'LOGIN_FAILED' AND metadata_json LIKE ?").get(`%${pairLower}%`) as { c: number };
      expect(history.c).toBe(1);
      expect(audits.c).toBe(1);
    } finally {
      db.close();
    }

    // Distributed attempts using different IPs hit the normalized email bucket on the fifth request.
    const email = `Distributed.${stamp}@QA.Onepos.Test`;
    for (let i = 0; i < 4; i++) {
      expect((await login(email, "WrongPass123", `198.51.100.${23 + i}`)).status).toBe(401);
    }
    // Whitespace and uppercase variants normalize to the same email bucket.
    expect((await login(`  ${email.toUpperCase()}  `, "WrongPass123", "198.51.100.27")).status).toBe(429);
  });

  test("oversized auth payloads are rejected before hashing and a legitimate login still works", async () => {
    const tooLarge = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.60" },
      body: JSON.stringify({ email: "big@qa.onepos.test", password: "x".repeat(20_000) }),
    });
    expect(tooLarge.status).toBe(413);
    expect(((await tooLarge.json()) as any).code).toBe("PAYLOAD_TOO_LARGE");

    // One typo does not lock out the real account, and a valid login clears the email/pair buckets.
    expect((await login(userEmail, "WrongPass123", "198.51.100.31")).status).toBe(401);
    const ok = await login(userEmail, PASSWORD, "198.51.100.31");
    expect(ok.status).toBe(200);
    const cookie = ok.headers.getSetCookie().join(";");
    expect(cookie).toContain("onepos_session=");

    // Authenticated auth endpoints use the same bounded JSON parser.
    const sessionCookie = cookie.split(";")[0];
    const hugeChange = await fetch(`${BASE}/api/auth/change-password`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sessionCookie },
      body: JSON.stringify({ currentPassword: PASSWORD, newPassword: "x".repeat(20_000) }),
    });
    expect(hugeChange.status).toBe(413);
    expect(((await hugeChange.json()) as any).code).toBe("PAYLOAD_TOO_LARGE");
  });

  test("public registration and self-service onboarding are closed", async () => {
    const ip = "198.51.100.50";
    const reg = await register(`reg.one.${stamp}@qa.onepos.test`, ip);
    expect(reg.status).toBe(403);
    expect(((await reg.json()) as any).code).toBe("SIGNUP_DISABLED");
    // No account was created.
    expect((await login(`reg.one.${stamp}@qa.onepos.test`, PASSWORD, "198.51.100.51")).status).toBe(401);

    // Even a provisioned owner cannot create another organisation from the public onboarding endpoint.
    const ok = await login(userEmail, PASSWORD, "198.51.100.53");
    expect(ok.status).toBe(200);
    const cookie = ok.headers.getSetCookie().map((v) => v.split(";")[0]).join("; ");
    const onboarding = await fetch(`${BASE}/api/onboarding`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ businessName: "Another Restaurant" }),
    });
    expect(onboarding.status).toBe(403);
    expect(((await onboarding.json()) as any).code).toBe("SIGNUP_DISABLED");
  });

  test("registration endpoint does not parse or create accounts", async () => {
    const huge = await fetch(`${BASE}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.70" },
      body: JSON.stringify({ name: "Big", email: "bigreg@qa.onepos.test", password: "x".repeat(20_000) }),
    });
    expect(huge.status).toBe(403);

    const weakEmail = `weak.${stamp}@qa.onepos.test`;
    expect((await register(weakEmail, "198.51.100.71", { password: "short1" })).status).toBe(403);
    expect((await login(weakEmail, "short1", "198.51.100.72")).status).toBe(401);
  });
});

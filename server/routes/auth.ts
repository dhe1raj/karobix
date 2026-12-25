import { Hono } from "hono";
import { all, get, run } from "../db";
import { logAudit } from "../lib/audit";
import {
  SESSION_COOKIE, actorFrom, attachAuth, authed, clearSessionCookie, createSession, hashToken, listBranchesFor, setSessionCookie,
  type AppEnv, type Auth,
} from "../lib/auth";
import { demoEnabled, publicDemoInstance } from "../lib/instance";
import { fail, isEmail, now, optStr, reqStr, uid } from "../lib/util";
import { DEMO_ACCOUNTS, resetDatabase, seedBase, seedDemo } from "../seed";
import { getCookie } from "hono/cookie";
import { readJsonWithLimit } from "../lib/body";
import { BoundedRateLimiter, positiveIntEnv, type RateLimitResult } from "../lib/rate-limit";

const authRoutes = new Hono<AppEnv>();

// Bounded fixed-window abuse limits. State expires automatically and the maps cannot grow without limit.
const LOGIN_WINDOW_MS = positiveIntEnv(process.env, "AUTH_LOGIN_WINDOW_SECONDS", 15 * 60, 24 * 60 * 60) * 1000;
const loginIpLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_LOGIN_IP_LIMIT", 60, 10_000), windowMs: LOGIN_WINDOW_MS });
const loginEmailLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_LOGIN_EMAIL_LIMIT", 20, 10_000), windowMs: LOGIN_WINDOW_MS });
const loginPairLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_LOGIN_PAIR_LIMIT", 8, 10_000), windowMs: LOGIN_WINDOW_MS });
const REGISTER_WINDOW_MS = positiveIntEnv(process.env, "AUTH_REGISTER_WINDOW_SECONDS", 60 * 60, 7 * 24 * 60 * 60) * 1000;
const REGISTER_DAY_WINDOW_MS = positiveIntEnv(process.env, "AUTH_REGISTER_DAY_WINDOW_SECONDS", 24 * 60 * 60, 7 * 24 * 60 * 60) * 1000;
const registerBurstLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_REGISTER_IP_LIMIT", 8, 10_000), windowMs: REGISTER_WINDOW_MS });
const registerDayLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_REGISTER_IP_DAY_LIMIT", 25, 10_000), windowMs: REGISTER_DAY_WINDOW_MS });

function rateLimited(c: any, result: RateLimitResult, message: string): never {
  c.header("retry-after", String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))));
  fail(429, message, "RATE_LIMITED");
}

export function assertPasswordPolicy(pw: string, field = "Password"): void {
  if (typeof pw !== "string" || pw.length < 8) fail(400, `${field} must be at least 8 characters`, "WEAK_PASSWORD");
  if (pw.length > 128) fail(400, `${field} is too long`, "VALIDATION");
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) fail(400, `${field} must contain at least one letter and one number`, "WEAK_PASSWORD");
}

function clientIp(c: any): string {
  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  const incoming = (c.env as any)?.incoming;
  const remote = incoming?.socket?.remoteAddress ?? incoming?.connection?.remoteAddress;
  return typeof remote === "string" && remote ? remote.slice(0, 64) : "unknown";
}

export async function mePayload(auth: Auth): Promise<any> {
  const tenant = auth.tenantId
    ? await get<any>(`SELECT t.id, t.name, t.slug, t.is_demo, t.status, bp.trade_name, bp.currency_symbol, bp.onboarding_complete FROM tenants t LEFT JOIN business_profiles bp ON bp.tenant_id = t.id WHERE t.id = ?`, auth.tenantId)
    : null;
  const memberships = auth.tenantId
    ? await all<any>(
        `SELECT ur.id, ur.role_id, r.code AS role_code, r.name AS role_name, r.scope, ur.branch_id, b.name AS branch_name
           FROM user_roles ur JOIN roles r ON r.id = ur.role_id LEFT JOIN branches b ON b.id = ur.branch_id
          WHERE ur.user_id = ? AND ur.tenant_id = ? ORDER BY ur.created_at`,
        auth.user.id,
        auth.tenantId,
      )
    : [];
  return {
    user: auth.user,
    isPlatformAdmin: auth.isPlatformAdmin,
    tenant: tenant ?? null,
    role: auth.roleCode ? { code: auth.roleCode, name: auth.roleName, scope: auth.roleScope } : null,
    branchId: auth.branchId,
    employeeId: auth.employeeId,
    permissions: [...auth.permissions],
    branches: await listBranchesFor(auth),
    memberships,
  };
}

async function loginResponse(c: any, userId: string, ip: string, ua: string, tenantId: string | null, userRoleId: string | null, branchId: string | null) {
  const session = await createSession({ userId, tenantId, userRoleId, branchId, ip, userAgent: ua });
  setSessionCookie(c, session.token);
  const { loadAuthFromToken } = await import("../lib/auth");
  const auth = await loadAuthFromToken(session.token);
  return await mePayload(auth!);
}

authRoutes.post("/api/auth/register", async (c) => {
  if (publicDemoInstance()) fail(403, "Registration is disabled on the public demo instance", "DEMO_INSTANCE");
  const ip = clientIp(c);
  const burst = registerBurstLimiter.consume(`register-ip:${ip}`);
  if (!burst.allowed) rateLimited(c, burst, "Too many registration attempts. Try again later.");
  const daily = registerDayLimiter.consume(`register-day:${ip}`);
  if (!daily.allowed) rateLimited(c, daily, "Too many registration attempts. Try again later.");
  const body = await readJsonWithLimit(c);
  const name = reqStr(body, "name", { min: 2, max: 80 });
  const email = reqStr(body, "email", { max: 120 }).toLowerCase();
  const password = reqStr(body, "password", { max: 128 });
  const phone = optStr(body, "phone", { max: 20 });
  if (!isEmail(email)) fail(400, "Enter a valid email address", "VALIDATION");
  assertPasswordPolicy(password);
  if (await get(`SELECT id FROM users WHERE email = ?`, email)) fail(409, "An account with this email already exists", "EMAIL_TAKEN");
  const userId = uid();
  const ts = now();
  await run(`INSERT INTO users (id, email, name, phone, password_hash, created_at) VALUES (?,?,?,?,?,?)`, userId, email, name, phone, await Bun.password.hash(password, { algorithm: "argon2id" }), ts);
  await logAudit({ tenantId: null, userId, userName: name, eventType: "USER_REGISTERED", entityType: "user", entityId: userId, metadata: { email }, ip, correlationId: c.get("correlationId") });
  const me = await loginResponse(c, userId, ip, c.req.header("user-agent") ?? "", null, null, null);
  return c.json({ ok: true, ...me }, 201);
});

authRoutes.post("/api/auth/login", async (c) => {
  const ip = clientIp(c);
  const ipLimit = loginIpLimiter.consume(`login-ip:${ip}`);
  if (!ipLimit.allowed) rateLimited(c, ipLimit, "Too many login attempts. Try again in a few minutes.");
  const body = await readJsonWithLimit(c);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) fail(400, "Email and password are required", "VALIDATION");
  if (email.length > 254 || password.length > 128) fail(400, "Enter a valid email and password", "VALIDATION");
  const emailKey = `login-email:${email}`;
  const pairKey = `login-pair:${ip}|${email}`;
  const emailLimit = loginEmailLimiter.consume(emailKey);
  if (!emailLimit.allowed) rateLimited(c, emailLimit, "Too many login attempts for this account. Try again in a few minutes.");
  const pairLimit = loginPairLimiter.consume(pairKey);
  if (!pairLimit.allowed) rateLimited(c, pairLimit, "Too many login attempts. Try again in a few minutes.");
  const user = await get<any>(`SELECT * FROM users WHERE email = ?`, email);
  const ts = now();
  const ok = user && user.is_active ? await Bun.password.verify(password, user.password_hash).catch(() => false) : false;
  // Persist only the first failed attempt in each bounded pair window. This keeps a useful audit trail
  // without allowing failed logins to fill login_history or audit_logs without limit.
  const persistFailure = pairLimit.count === 1;
  if (!ok) {
    if (persistFailure) {
      await run(`INSERT INTO login_history (id, user_id, email, ip, success, reason, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), user?.id ?? null, email, ip, 0, "Invalid credentials", ts);
      await logAudit({ tenantId: null, userId: user?.id ?? null, userName: email, eventType: "LOGIN_FAILED", entityType: "user", entityId: user?.id ?? null, metadata: { email }, ip, correlationId: c.get("correlationId") });
    }
    fail(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }
  if (publicDemoInstance() && user.is_platform_admin) {
    if (persistFailure) {
      await run(`INSERT INTO login_history (id, user_id, email, ip, success, reason, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), user.id, email, ip, 0, "Platform administrator disabled on public demo", ts);
    }
    fail(403, "Platform administrator sign-in is disabled on the public demo instance", "DEMO_INSTANCE");
  }
  loginEmailLimiter.reset(emailKey);
  loginPairLimiter.reset(pairKey);
  // Pick the primary membership: tenant-wide roles first, then earliest assignment.
  const ur = await get<any>(
    `SELECT ur.id, ur.tenant_id, ur.branch_id, ur.role_id, r.scope
       FROM user_roles ur JOIN roles r ON r.id = ur.role_id
       JOIN tenant_users tu ON tu.tenant_id = ur.tenant_id AND tu.user_id = ur.user_id AND tu.status = 'active'
      WHERE ur.user_id = ? ORDER BY (r.scope = 'tenant') DESC, ur.created_at LIMIT 1`,
    user.id,
  );
  const tenantId = ur?.tenant_id ?? null;
  const userRoleId = ur?.id ?? null;
  const branchId = ur && ur.scope === "branch" ? ur.branch_id : null;
  await run(`UPDATE users SET last_login_at = ? WHERE id = ?`, ts, user.id);
  await run(`INSERT INTO login_history (id, user_id, tenant_id, email, ip, success, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), user.id, tenantId, email, ip, 1, ts);
  await logAudit({ tenantId, branchId, userId: user.id, userName: user.name, eventType: "LOGIN", entityType: "user", entityId: user.id, metadata: { email, roleId: ur?.role_id ?? null }, ip, correlationId: c.get("correlationId") });
  const me = await loginResponse(c, user.id, ip, c.req.header("user-agent") ?? "", tenantId, userRoleId, branchId);
  return c.json({ ok: true, ...me });
});

authRoutes.post("/api/auth/logout", attachAuth, async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const auth = c.get("auth");
    if (auth) {
      await run(`UPDATE sessions SET revoked_at = ? WHERE id = ?`, now(), auth.sessionId);
      await logAudit({ tenantId: auth.tenantId, userId: auth.user.id, userName: auth.user.name, eventType: "LOGOUT", entityType: "user", entityId: auth.user.id, correlationId: c.get("correlationId") });
    } else {
      await run(`UPDATE sessions SET revoked_at = ? WHERE token_hash = ?`, now(), hashToken(token));
    }
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get("/api/auth/me", authed, async (c) => {
  return c.json({ ok: true, ...await mePayload(c.get("auth")!) });
});

authRoutes.post("/api/auth/switch", authed, async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c);
  if (!auth.tenantId) fail(400, "No organisation is linked to this account", "NO_TENANT");
  const ur = await get<any>(
    `SELECT ur.id, ur.branch_id, r.scope FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.id = ? AND ur.user_id = ? AND ur.tenant_id = ?`,
    String(body.userRoleId ?? ""),
    auth.user.id,
    auth.tenantId,
  );
  if (!ur) fail(403, "You cannot switch to that role", "FORBIDDEN");
  let branchId: string | null = null;
  if (ur.scope === "branch") {
    branchId = ur.branch_id;
  } else if (body.branchId) {
    const b = await get<{ id: string }>(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, String(body.branchId), auth.tenantId);
    if (!b) fail(404, "Branch not found", "NOT_FOUND");
    branchId = b.id;
  }
  await run(`UPDATE sessions SET user_role_id = ?, active_branch_id = ? WHERE id = ?`, ur.id, branchId, auth.sessionId);
  const { loadAuthFromToken } = await import("../lib/auth");
  const token = getCookie(c, SESSION_COOKIE);
  const next = await loadAuthFromToken(token);
  return c.json({ ok: true, ...await mePayload(next!) });
});

authRoutes.post("/api/auth/change-password", authed, async (c) => {
  const auth = c.get("auth")!;
  if (publicDemoInstance()) fail(403, "Password changes are disabled on the public demo instance", "DEMO_INSTANCE");
  const body = await readJsonWithLimit(c);
  const current = String(body.currentPassword ?? "");
  const next = String(body.newPassword ?? "");
  const user = await get<any>(`SELECT * FROM users WHERE id = ?`, auth.user.id)!;
  const ok = await Bun.password.verify(current, user.password_hash).catch(() => false);
  if (!ok) fail(400, "Current password is incorrect", "INVALID_PASSWORD");
  assertPasswordPolicy(next, "New password");
  await run(`UPDATE users SET password_hash = ? WHERE id = ?`, await Bun.password.hash(next, { algorithm: "argon2id" }), auth.user.id);
  // Revoke every other session for this user.
  await run(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL`, now(), auth.user.id, auth.sessionId);
  await logAudit({ tenantId: auth.tenantId, userId: auth.user.id, userName: auth.user.name, eventType: "PASSWORD_CHANGED", entityType: "user", entityId: auth.user.id, correlationId: c.get("correlationId") });
  return c.json({ ok: true });
});

export function demoResetAllowed(): boolean {
  if (publicDemoInstance()) return false;
  return demoEnabled() && process.env.NODE_ENV !== "production" && process.env.ALLOW_DEMO_RESET === "true";
}

// Demo helper endpoints. Accounts are returned only when DEMO_MODE is enabled and the demo tenant exists.
authRoutes.get("/api/demo/accounts", async (c) => {
  if (!demoEnabled()) return c.json({ ok: true, enabled: false, resetEnabled: false, accounts: [], publicDemo: false });
  const demo = await get<any>(`SELECT id FROM tenants WHERE slug = 'demo-restaurant'`);
  return c.json({ ok: true, enabled: !!demo, resetEnabled: demoResetAllowed(), accounts: demo ? DEMO_ACCOUNTS : [], tenantId: demo?.id ?? null, publicDemo: publicDemoInstance() });
});

authRoutes.post("/api/demo/reset", authed, async (c) => {
  if (publicDemoInstance()) fail(403, "Database reset is disabled on the public demo instance", "DEMO_INSTANCE");
  const auth = c.get("auth")!;
  if (!auth.isPlatformAdmin) {
    fail(403, "Platform administrator privileges are required to reset demo data", "FORBIDDEN");
  }
  if (!demoResetAllowed()) {
    fail(403, "Database reset is disabled in this environment (requires local non-production environment with DEMO_MODE=true and ALLOW_DEMO_RESET=true)", "DEMO_RESET_DISABLED");
  }
  const body = await readJsonWithLimit(c);
  if (body?.confirm !== "RESET_DEMO_DATABASE") {
    fail(400, "Confirmation phrase RESET_DEMO_DATABASE is required before resetting the database", "CONFIRMATION_REQUIRED");
  }
  await logAudit({ tenantId: auth.tenantId, userId: auth.user.id, userName: auth.user.name, eventType: "DEMO_DATABASE_RESET", entityType: "system", entityId: null, metadata: { ip: clientIp(c) }, ip: clientIp(c), correlationId: c.get("correlationId") });
  await resetDatabase();
  await seedBase();
  await seedDemo();
  clearSessionCookie(c);
  return c.json({ ok: true, message: "Demo data has been reset. Please sign in again." });
});

export { actorFrom };
export default authRoutes;

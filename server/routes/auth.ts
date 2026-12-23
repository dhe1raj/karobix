import { Hono } from "hono";
import { all, get, run } from "../db";
import { logAudit } from "../lib/audit";
import {
  SESSION_COOKIE, actorFrom, attachAuth, authed, clearSessionCookie, createSession, hashToken, listBranchesFor, setSessionCookie,
  type AppEnv, type Auth,
} from "../lib/auth";
import { fail, isEmail, now, optStr, reqStr, uid } from "../lib/util";
import { DEMO_ACCOUNTS, demoEnabled, resetDatabase, seedBase, seedDemo } from "../seed";
import { getCookie } from "hono/cookie";

const authRoutes = new Hono<AppEnv>();

// Simple in-memory login rate limiter (per IP + email).
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function rateLimit(key: string): void {
  const nowMs = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < nowMs) {
    loginAttempts.set(key, { count: 1, resetAt: nowMs + 5 * 60 * 1000 });
    return;
  }
  entry.count++;
  if (entry.count > 10) fail(429, "Too many login attempts. Try again in a few minutes.", "RATE_LIMITED");
}

export function assertPasswordPolicy(pw: string, field = "Password"): void {
  if (typeof pw !== "string" || pw.length < 8) fail(400, `${field} must be at least 8 characters`, "WEAK_PASSWORD");
  if (pw.length > 128) fail(400, `${field} is too long`, "VALIDATION");
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) fail(400, `${field} must contain at least one letter and one number`, "WEAK_PASSWORD");
}

function clientIp(c: any): string {
  return (c.req.header("x-forwarded-for")?.split(",")[0] ?? "local").trim();
}

export function mePayload(auth: Auth): any {
  const tenant = auth.tenantId
    ? get<any>(`SELECT t.id, t.name, t.slug, t.is_demo, t.status, bp.trade_name, bp.currency_symbol, bp.onboarding_complete FROM tenants t LEFT JOIN business_profiles bp ON bp.tenant_id = t.id WHERE t.id = ?`, auth.tenantId)
    : null;
  const memberships = auth.tenantId
    ? all<any>(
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
    branches: listBranchesFor(auth),
    memberships,
  };
}

async function loginResponse(c: any, userId: string, ip: string, ua: string, tenantId: string | null, userRoleId: string | null, branchId: string | null) {
  const session = createSession({ userId, tenantId, userRoleId, branchId, ip, userAgent: ua });
  setSessionCookie(c, session.token);
  const { loadAuthFromToken } = await import("../lib/auth");
  const auth = loadAuthFromToken(session.token);
  return mePayload(auth!);
}

authRoutes.post("/api/auth/register", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { min: 2, max: 80 });
  const email = reqStr(body, "email", { max: 120 }).toLowerCase();
  const password = reqStr(body, "password", { max: 128 });
  const phone = optStr(body, "phone", { max: 20 });
  if (!isEmail(email)) fail(400, "Enter a valid email address", "VALIDATION");
  assertPasswordPolicy(password);
  if (get(`SELECT id FROM users WHERE email = ?`, email)) fail(409, "An account with this email already exists", "EMAIL_TAKEN");
  const userId = uid();
  const ts = now();
  run(`INSERT INTO users (id, email, name, phone, password_hash, created_at) VALUES (?,?,?,?,?,?)`, userId, email, name, phone, await Bun.password.hash(password, { algorithm: "argon2id" }), ts);
  logAudit({ tenantId: null, userId, userName: name, eventType: "USER_REGISTERED", entityType: "user", entityId: userId, metadata: { email }, ip: clientIp(c), correlationId: c.get("correlationId") });
  const me = await loginResponse(c, userId, clientIp(c), c.req.header("user-agent") ?? "", null, null, null);
  return c.json({ ok: true, ...me }, 201);
});

authRoutes.post("/api/auth/login", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  const ip = clientIp(c);
  if (!email || !password) fail(400, "Email and password are required", "VALIDATION");
  rateLimit(`${ip}|${email}`);
  const user = get<any>(`SELECT * FROM users WHERE email = ?`, email);
  const ts = now();
  const ok = user && user.is_active ? await Bun.password.verify(password, user.password_hash).catch(() => false) : false;
  if (!ok) {
    run(`INSERT INTO login_history (id, user_id, email, ip, success, reason, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), user?.id ?? null, email, ip, 0, "Invalid credentials", ts);
    logAudit({ tenantId: null, userId: user?.id ?? null, userName: email, eventType: "LOGIN_FAILED", entityType: "user", entityId: user?.id ?? null, metadata: { email }, ip, correlationId: c.get("correlationId") });
    fail(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }
  loginAttempts.delete(`${ip}|${email}`);
  // Pick the primary membership: tenant-wide roles first, then earliest assignment.
  const ur = get<any>(
    `SELECT ur.id, ur.tenant_id, ur.branch_id, ur.role_id, r.scope
       FROM user_roles ur JOIN roles r ON r.id = ur.role_id
       JOIN tenant_users tu ON tu.tenant_id = ur.tenant_id AND tu.user_id = ur.user_id AND tu.status = 'active'
      WHERE ur.user_id = ? ORDER BY (r.scope = 'tenant') DESC, ur.created_at LIMIT 1`,
    user.id,
  );
  const tenantId = ur?.tenant_id ?? null;
  const userRoleId = ur?.id ?? null;
  const branchId = ur && ur.scope === "branch" ? ur.branch_id : null;
  run(`UPDATE users SET last_login_at = ? WHERE id = ?`, ts, user.id);
  run(`INSERT INTO login_history (id, user_id, tenant_id, email, ip, success, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), user.id, tenantId, email, ip, 1, ts);
  logAudit({ tenantId, branchId, userId: user.id, userName: user.name, eventType: "LOGIN", entityType: "user", entityId: user.id, metadata: { email, roleId: ur?.role_id ?? null }, ip, correlationId: c.get("correlationId") });
  const me = await loginResponse(c, user.id, ip, c.req.header("user-agent") ?? "", tenantId, userRoleId, branchId);
  return c.json({ ok: true, ...me });
});

authRoutes.post("/api/auth/logout", attachAuth, async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const auth = c.get("auth");
    if (auth) {
      run(`UPDATE sessions SET revoked_at = ? WHERE id = ?`, now(), auth.sessionId);
      logAudit({ tenantId: auth.tenantId, userId: auth.user.id, userName: auth.user.name, eventType: "LOGOUT", entityType: "user", entityId: auth.user.id, correlationId: c.get("correlationId") });
    } else {
      run(`UPDATE sessions SET revoked_at = ? WHERE token_hash = ?`, now(), hashToken(token));
    }
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get("/api/auth/me", authed, async (c) => {
  return c.json({ ok: true, ...mePayload(c.get("auth")!) });
});

authRoutes.post("/api/auth/switch", authed, async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  if (!auth.tenantId) fail(400, "No organisation is linked to this account", "NO_TENANT");
  const ur = get<any>(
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
    const b = get<{ id: string }>(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, String(body.branchId), auth.tenantId);
    if (!b) fail(404, "Branch not found", "NOT_FOUND");
    branchId = b.id;
  }
  run(`UPDATE sessions SET user_role_id = ?, active_branch_id = ? WHERE id = ?`, ur.id, branchId, auth.sessionId);
  const { loadAuthFromToken } = await import("../lib/auth");
  const token = getCookie(c, SESSION_COOKIE);
  const next = loadAuthFromToken(token);
  return c.json({ ok: true, ...mePayload(next!) });
});

authRoutes.post("/api/auth/change-password", authed, async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const current = String(body.currentPassword ?? "");
  const next = String(body.newPassword ?? "");
  const user = get<any>(`SELECT * FROM users WHERE id = ?`, auth.user.id)!;
  const ok = await Bun.password.verify(current, user.password_hash).catch(() => false);
  if (!ok) fail(400, "Current password is incorrect", "INVALID_PASSWORD");
  assertPasswordPolicy(next, "New password");
  run(`UPDATE users SET password_hash = ? WHERE id = ?`, await Bun.password.hash(next, { algorithm: "argon2id" }), auth.user.id);
  // Revoke every other session for this user.
  run(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL`, now(), auth.user.id, auth.sessionId);
  logAudit({ tenantId: auth.tenantId, userId: auth.user.id, userName: auth.user.name, eventType: "PASSWORD_CHANGED", entityType: "user", entityId: auth.user.id, correlationId: c.get("correlationId") });
  return c.json({ ok: true });
});

// Demo helper endpoints. Accounts are returned only when DEMO_MODE is enabled and the demo tenant exists.
authRoutes.get("/api/demo/accounts", (c) => {
  if (!demoEnabled()) return c.json({ ok: true, enabled: false, accounts: [] });
  const demo = get<any>(`SELECT id FROM tenants WHERE slug = 'demo-restaurant'`);
  return c.json({ ok: true, enabled: !!demo, accounts: demo ? DEMO_ACCOUNTS : [], tenantId: demo?.id ?? null });
});

authRoutes.post("/api/demo/reset", async (c) => {
  if (!demoEnabled()) fail(403, "Demo mode is disabled", "DEMO_DISABLED");
  resetDatabase();
  seedBase();
  seedDemo();
  clearSessionCookie(c);
  return c.json({ ok: true, message: "Demo data has been reset. Please sign in again." });
});

export { actorFrom };
export default authRoutes;

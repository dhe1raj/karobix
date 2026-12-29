import { Hono } from "hono";
import { randomBytes } from "node:crypto";
import { all, get, run, tx } from "../db";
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
import { mailConfigured, sendPasswordResetEmail } from "../lib/mailer";
import { publicAppBaseUrl } from "../services/provisioning";
import { generateMfaSecret, otpauthUri, verifyTotp } from "../lib/mfa";

const authRoutes = new Hono<AppEnv>();

// Bounded fixed-window abuse limits. State expires automatically and the maps cannot grow without limit.
const LOGIN_WINDOW_MS = positiveIntEnv(process.env, "AUTH_LOGIN_WINDOW_SECONDS", 15 * 60, 24 * 60 * 60) * 1000;
const loginIpLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_LOGIN_IP_LIMIT", 60, 10_000), windowMs: LOGIN_WINDOW_MS });
const loginEmailLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_LOGIN_EMAIL_LIMIT", 20, 10_000), windowMs: LOGIN_WINDOW_MS });
const loginPairLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_LOGIN_PAIR_LIMIT", 8, 10_000), windowMs: LOGIN_WINDOW_MS });
const resetIpLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_RESET_IP_LIMIT", 20, 10_000), windowMs: LOGIN_WINDOW_MS });
const resetEmailLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_RESET_EMAIL_LIMIT", 5, 10_000), windowMs: LOGIN_WINDOW_MS });
const mfaUserLimiter = new BoundedRateLimiter({ limit: positiveIntEnv(process.env, "AUTH_MFA_USER_LIMIT", 10, 10_000), windowMs: LOGIN_WINDOW_MS });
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
    platformRole: auth.platformRole,
    mfaEnabled: auth.mfaEnabled,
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

// Public self-service registration is intentionally closed. KAROBIX staff create each
// restaurant workspace and invite its owner. Existing staff invitations remain available.
authRoutes.post("/api/auth/register", async (c) => {
  if (publicDemoInstance()) fail(403, "Registration is disabled on the public demo instance", "DEMO_INSTANCE");
  fail(403, "KAROBIX workspaces are set up by the KAROBIX team. Contact hello@karobix.in to arrange onboarding.", "SIGNUP_DISABLED");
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
  // A suspended restaurant workspace cannot be used until a platform administrator reactivates it.
  if (!user.is_platform_admin) {
    const memberships = await all<any>(
      `SELECT t.status FROM tenant_users tu JOIN tenants t ON t.id = tu.tenant_id
        WHERE tu.user_id = ? AND tu.status = 'active'`,
      user.id,
    );
    if (memberships.length > 0 && memberships.every((m) => m.status === "suspended")) {
      await run(`INSERT INTO login_history (id, user_id, email, ip, success, reason, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), user.id, email, ip, 0, "Organisation suspended", ts);
      await logAudit({ tenantId: null, userId: user.id, userName: user.name, eventType: "LOGIN_BLOCKED", entityType: "user", entityId: user.id, metadata: { reason: "TENANT_SUSPENDED" }, ip, correlationId: c.get("correlationId") });
      fail(403, "This organisation is not active. Contact KAROBIX support.", "TENANT_SUSPENDED");
    }
  }
  loginEmailLimiter.reset(emailKey);
  loginPairLimiter.reset(pairKey);
  // Second factor: a correct password only opens a short-lived, single-use challenge.
  if (user.mfa_enabled && user.mfa_secret) {
    const challenge = await issueMfaChallenge(user.id);
    await logAudit({ tenantId: null, userId: user.id, userName: user.name, eventType: "LOGIN_MFA_CHALLENGE", entityType: "user", entityId: user.id, metadata: { email }, ip, correlationId: c.get("correlationId") });
    return c.json({ ok: true, mfaRequired: true, challengeToken: challenge, message: "Enter the 6-digit code from your authenticator app." });
  }
  return await completeLogin(c, user, ip, email);
});

async function issueMfaChallenge(userId: string): Promise<string> {
  const token = randomBytes(48).toString("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await run(`INSERT INTO mfa_challenges (id, user_id, token_hash, expires_at, created_at) VALUES (?,?,?,?,?)`, uid(), userId, hashToken(token), expiresAt, now());
  return token;
}

/** Finish sign-in after the password (and MFA, when enabled) has been verified. */
async function completeLogin(c: any, user: any, ip: string, email: string) {
  const ts = now();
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
  await logAudit({ tenantId, branchId, userId: user.id, userName: user.name, eventType: "LOGIN", entityType: "user", entityId: user.id, metadata: { email, roleId: ur?.role_id ?? null, mfa: !!user.mfa_enabled }, ip, correlationId: c.get("correlationId") });
  const me = await loginResponse(c, user.id, ip, c.req.header("user-agent") ?? "", tenantId, userRoleId, branchId);
  return c.json({ ok: true, ...me });
}

// ---------- Multi-factor authentication (TOTP authenticator apps) ----------

authRoutes.post("/api/auth/mfa/verify", async (c) => {
  const ip = clientIp(c);
  const ipLimit = loginIpLimiter.consume(`login-ip:${ip}`);
  if (!ipLimit.allowed) rateLimited(c, ipLimit, "Too many login attempts. Try again in a few minutes.");
  const body = await readJsonWithLimit(c);
  const challengeToken = String(body?.challengeToken ?? "");
  const code = String(body?.code ?? "").trim();
  if (!challengeToken || !code) fail(400, "Enter the 6-digit code from your authenticator app", "VALIDATION");
  const challenge = await get<any>(`SELECT * FROM mfa_challenges WHERE token_hash = ?`, hashToken(challengeToken));
  if (!challenge || challenge.used_at || challenge.expires_at <= now()) {
    fail(401, "This sign-in request has expired. Sign in again.", "MFA_CHALLENGE_INVALID");
  }
  const user = await get<any>(`SELECT * FROM users WHERE id = ?`, challenge.user_id);
  if (!user || !user.is_active || !user.mfa_enabled || !user.mfa_secret) {
    fail(401, "This sign-in request is no longer valid. Sign in again.", "MFA_CHALLENGE_INVALID");
  }
  if (publicDemoInstance() && user.is_platform_admin) {
    fail(403, "Platform administrator sign-in is disabled on the public demo instance", "DEMO_INSTANCE");
  }
  const userLimit = mfaUserLimiter.consume(`mfa-user:${user.id}`);
  if (!userLimit.allowed) rateLimited(c, userLimit, "Too many verification attempts. Try again in a few minutes.");
  const ts = now();
  if (!verifyTotp(user.mfa_secret, code)) {
    await run(`INSERT INTO login_history (id, user_id, email, ip, success, reason, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), user.id, user.email, ip, 0, "Invalid MFA code", ts);
    fail(401, "That code is not valid. Check your authenticator app and try again.", "MFA_INVALID_CODE");
  }
  if (!user.is_platform_admin) {
    const memberships = await all<any>(
      `SELECT t.status FROM tenant_users tu JOIN tenants t ON t.id = tu.tenant_id WHERE tu.user_id = ? AND tu.status = 'active'`,
      user.id,
    );
    if (memberships.length > 0 && memberships.every((m) => m.status === "suspended")) {
      fail(403, "This organisation is not active. Contact KAROBIX support.", "TENANT_SUSPENDED");
    }
  }
  const used = await run(`UPDATE mfa_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL`, ts, challenge.id);
  if (used.changes !== 1) fail(401, "This sign-in request was already used. Sign in again.", "MFA_CHALLENGE_INVALID");
  mfaUserLimiter.reset(`mfa-user:${user.id}`);
  await logAudit({ tenantId: null, userId: user.id, userName: user.name, eventType: "LOGIN_MFA_VERIFIED", entityType: "user", entityId: user.id, metadata: { email: user.email }, ip, correlationId: c.get("correlationId") });
  return await completeLogin(c, user, ip, String(user.email).toLowerCase());
});

authRoutes.post("/api/auth/mfa/setup", authed, async (c) => {
  if (publicDemoInstance()) fail(403, "MFA changes are disabled on the public demo instance", "DEMO_INSTANCE");
  const auth = c.get("auth")!;
  const user = await get<any>(`SELECT id, email, mfa_enabled FROM users WHERE id = ?`, auth.user.id);
  if (user.mfa_enabled) fail(409, "Two-factor authentication is already enabled. Disable it before setting up a new device.", "MFA_ALREADY_ENABLED");
  const secret = generateMfaSecret();
  await run(`UPDATE users SET mfa_pending_secret = ? WHERE id = ?`, secret, auth.user.id);
  await logAudit({ tenantId: auth.tenantId, userId: auth.user.id, userName: auth.user.name, eventType: "MFA_SETUP_STARTED", entityType: "user", entityId: auth.user.id, correlationId: c.get("correlationId") });
  return c.json({ ok: true, secret, otpauthUri: otpauthUri({ secret, accountName: user.email, issuer: "KAROBIX" }), message: "Add this secret to your authenticator app, then enter the 6-digit code to enable two-factor authentication." });
});

authRoutes.post("/api/auth/mfa/enable", authed, async (c) => {
  if (publicDemoInstance()) fail(403, "MFA changes are disabled on the public demo instance", "DEMO_INSTANCE");
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c);
  const code = String(body?.code ?? "").trim();
  const user = await get<any>(`SELECT mfa_enabled, mfa_pending_secret FROM users WHERE id = ?`, auth.user.id);
  if (user.mfa_enabled) fail(409, "Two-factor authentication is already enabled", "MFA_ALREADY_ENABLED");
  if (!user.mfa_pending_secret) fail(400, "Start setup again to get a new authenticator secret", "MFA_SETUP_REQUIRED");
  if (!verifyTotp(user.mfa_pending_secret, code)) fail(400, "That code is not valid. Check your authenticator app and try again.", "MFA_INVALID_CODE");
  await run(`UPDATE users SET mfa_enabled = 1, mfa_secret = mfa_pending_secret, mfa_pending_secret = NULL, mfa_enabled_at = ? WHERE id = ?`, now(), auth.user.id);
  await logAudit({ tenantId: auth.tenantId, userId: auth.user.id, userName: auth.user.name, eventType: "MFA_ENABLED", entityType: "user", entityId: auth.user.id, correlationId: c.get("correlationId") });
  return c.json({ ok: true, mfaEnabled: true });
});

authRoutes.post("/api/auth/mfa/disable", authed, async (c) => {
  if (publicDemoInstance()) fail(403, "MFA changes are disabled on the public demo instance", "DEMO_INSTANCE");
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c);
  const password = String(body?.password ?? "");
  const code = String(body?.code ?? "").trim();
  const user = await get<any>(`SELECT password_hash, mfa_enabled, mfa_secret FROM users WHERE id = ?`, auth.user.id);
  if (!user.mfa_enabled || !user.mfa_secret) fail(400, "Two-factor authentication is not enabled", "MFA_NOT_ENABLED");
  const ok = await Bun.password.verify(password, user.password_hash).catch(() => false);
  if (!ok) fail(400, "Current password is incorrect", "INVALID_PASSWORD");
  if (!verifyTotp(user.mfa_secret, code)) fail(400, "That code is not valid. Check your authenticator app and try again.", "MFA_INVALID_CODE");
  await run(`UPDATE users SET mfa_enabled = 0, mfa_secret = NULL, mfa_pending_secret = NULL, mfa_enabled_at = NULL WHERE id = ?`, auth.user.id);
  await logAudit({ tenantId: auth.tenantId, userId: auth.user.id, userName: auth.user.name, eventType: "MFA_DISABLED", entityType: "user", entityId: auth.user.id, correlationId: c.get("correlationId") });
  return c.json({ ok: true, mfaEnabled: false });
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

function passwordResetTtlMinutes(): number {
  const raw = Number((process.env.PASSWORD_RESET_TTL_MINUTES ?? "30").trim());
  if (!Number.isFinite(raw)) return 30;
  return Math.min(120, Math.max(10, Math.trunc(raw)));
}

function maskEmail(email: string): string {
  const [local = "", domain = ""] = String(email).split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

async function findPasswordResetToken(token: string) {
  if (!/^[a-f0-9]{32,128}$/i.test(token)) fail(404, "This password reset link is not valid. Request a new one.", "RESET_NOT_FOUND");
  const row = await get<any>(
    `SELECT pr.*, u.name AS user_name, u.email AS user_email, u.is_active AS user_active
       FROM password_reset_tokens pr JOIN users u ON u.id = pr.user_id WHERE pr.token_hash = ?`,
    hashToken(token),
  );
  if (!row) fail(404, "This password reset link is not valid. Request a new one.", "RESET_NOT_FOUND");
  if (row.status === "USED") fail(409, "This password reset link has already been used. Request a new one or sign in.", "RESET_USED");
  if (row.status === "REVOKED") fail(410, "This password reset link is no longer active. Request a new one.", "RESET_REVOKED");
  if (row.status === "EXPIRED" || row.expires_at <= now()) {
    if (row.status === "PENDING") await run(`UPDATE password_reset_tokens SET status = 'EXPIRED' WHERE id = ?`, row.id);
    fail(410, "This password reset link has expired. Request a new one.", "RESET_EXPIRED");
  }
  if (!row.user_active) fail(410, "This account is not active. Contact KAROBIX support.", "ACCOUNT_INACTIVE");
  return row;
}

// Public password recovery. Responses never reveal whether an email belongs to an account.
authRoutes.post("/api/auth/forgot-password", async (c) => {
  if (publicDemoInstance()) fail(403, "Password recovery is disabled on the public demo instance", "DEMO_INSTANCE");
  const ip = clientIp(c);
  const ipLimit = resetIpLimiter.consume(`reset-ip:${ip}`);
  if (!ipLimit.allowed) rateLimited(c, ipLimit, "Too many password reset requests. Try again in a few minutes.");
  const body = await readJsonWithLimit(c);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!isEmail(email) || email.length > 254) fail(400, "Enter a valid email address", "VALIDATION");
  const emailLimit = resetEmailLimiter.consume(`reset-email:${email}`);
  if (!emailLimit.allowed) rateLimited(c, emailLimit, "Too many password reset requests for this email. Try again in a few minutes.");
  const configured = mailConfigured();
  const ttlMinutes = passwordResetTtlMinutes();
  const user = await get<any>(`SELECT id, name, email, is_active FROM users WHERE lower(email) = ?`, email);
  if (user && user.is_active) {
    const ts = now();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60000).toISOString();
    const token = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
    await run(`UPDATE password_reset_tokens SET status = 'REVOKED' WHERE user_id = ? AND status = 'PENDING'`, user.id);
    await run(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, status, expires_at, requested_ip, created_at) VALUES (?,?,?,?,?,?,?)`,
      uid(), user.id, hashToken(token), "PENDING", expiresAt, ip, ts,
    );
    const resetUrl = `${publicAppBaseUrl()}/reset-password/${token}`;
    const mail = await sendPasswordResetEmail({ to: user.email, recipientName: user.name, resetUrl, expiresAt });
    await logAudit({
      tenantId: null, userId: user.id, userName: user.name,
      eventType: "PASSWORD_RESET_REQUESTED", entityType: "user", entityId: user.id,
      metadata: { configured: mail.configured, sent: mail.sent, reason: mail.sent ? undefined : mail.error },
      ip, correlationId: c.get("correlationId"),
    });
  }
  const message = configured
    ? `If an active account matches that email, a password reset link will be sent to it. Check your inbox and spam folder. The link expires in ${ttlMinutes} minutes. If the email does not arrive, contact hello@karobix.in.`
    : "Email delivery is not configured on this server, so no reset email was sent. Contact KAROBIX at hello@karobix.in to recover access.";
  return c.json({ ok: true, emailConfigured: configured, message });
});

authRoutes.get("/api/auth/reset-password/:token", async (c) => {
  if (publicDemoInstance()) fail(403, "Password recovery is disabled on the public demo instance", "DEMO_INSTANCE");
  const row = await findPasswordResetToken(c.req.param("token"));
  return c.json({
    ok: true,
    reset: { recipientName: row.user_name, emailMasked: maskEmail(row.user_email), expiresAt: row.expires_at },
  });
});

authRoutes.post("/api/auth/reset-password/:token", async (c) => {
  if (publicDemoInstance()) fail(403, "Password recovery is disabled on the public demo instance", "DEMO_INSTANCE");
  const ip = clientIp(c);
  const ipLimit = resetIpLimiter.consume(`reset-complete-ip:${ip}`);
  if (!ipLimit.allowed) rateLimited(c, ipLimit, "Too many password reset attempts. Try again in a few minutes.");
  const row = await findPasswordResetToken(c.req.param("token"));
  const body = await readJsonWithLimit(c);
  const password = String(body?.password ?? "");
  assertPasswordPolicy(password, "New password");
  const passwordHash = await Bun.password.hash(password, { algorithm: "argon2id" });
  const ts = now();
  await tx(async () => {
    const used = await run(`UPDATE password_reset_tokens SET status = 'USED', used_at = ? WHERE id = ? AND status = 'PENDING'`, ts, row.id);
    if (used.changes !== 1) fail(409, "This password reset link has already been used. Request a new one or sign in.", "RESET_USED");
    await run(`UPDATE users SET password_hash = ? WHERE id = ?`, passwordHash, row.user_id);
    await run(`UPDATE password_reset_tokens SET status = 'REVOKED' WHERE user_id = ? AND status = 'PENDING' AND id != ?`, row.user_id, row.id);
    await run(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`, ts, row.user_id);
  });
  await logAudit({
    tenantId: null, userId: row.user_id, userName: row.user_name, eventType: "PASSWORD_RESET_COMPLETED",
    entityType: "user", entityId: row.user_id, metadata: { sessionsRevoked: true }, ip, correlationId: c.get("correlationId"),
  });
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

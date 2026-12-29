import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { createHash, randomBytes } from "node:crypto";
import { all, get, run } from "../db";
import { platformPermissionsForRole, normalizePlatformRole } from "./platform-access";
import { fail, now, uid } from "./util";

export const SESSION_COOKIE = "onepos_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface Auth {
  sessionId: string;
  user: { id: string; name: string; email: string };
  tenantId: string | null;
  tenantName: string | null;
  roleCode: string | null;
  roleName: string | null;
  roleScope: string | null;
  userRoleId: string | null;
  /** Active branch filter. null for tenant-wide roles viewing all branches. */
  branchId: string | null;
  permissions: Set<string>;
  isPlatformAdmin: boolean;
  platformRole: string | null;
  mfaEnabled: boolean;
  employeeId: string | null;
}

export type AppEnv = {
  Variables: {
    auth: Auth | null;
    correlationId: string;
    cspNonce: string;
  };
};
export type AppContext = Context<AppEnv>;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(input: {
  userId: string;
  tenantId: string | null;
  userRoleId: string | null;
  branchId: string | null;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<{ token: string; sessionId: string }> {
  const token = randomBytes(32).toString("hex");
  const sessionId = uid();
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await run(
    `INSERT INTO sessions (id, user_id, tenant_id, token_hash, user_role_id, active_branch_id, ip, user_agent, expires_at, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    sessionId,
    input.userId,
    input.tenantId,
    hashToken(token),
    input.userRoleId,
    input.branchId,
    input.ip ?? null,
    input.userAgent ?? null,
    expires,
    now(),
  );
  return { token, sessionId };
}

export function setSessionCookie(c: Context, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "Lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export async function permissionsForRole(roleId: string): Promise<string[]> {
  return (await all<{ code: string }>(
    `SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?`,
    roleId,
  )).map((r) => r.code);
}

export async function loadAuthFromToken(token: string | undefined): Promise<Auth | null> {
  if (!token) return null;
  const row = await get<any>(
    `SELECT s.id AS session_id, s.user_id, s.tenant_id, s.user_role_id, s.active_branch_id, s.expires_at, s.revoked_at,
            u.name AS user_name, u.email AS user_email, u.is_platform_admin, u.platform_role, u.mfa_enabled, u.is_active
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
    hashToken(token),
  );
  if (!row) return null;
  if (row.revoked_at) return null;
  if (row.expires_at <= now()) return null;
  if (!row.is_active) return null;

  const base: Auth = {
    sessionId: row.session_id,
    user: { id: row.user_id, name: row.user_name, email: row.user_email },
    tenantId: null,
    tenantName: null,
    roleCode: null,
    roleName: null,
    roleScope: null,
    userRoleId: null,
    branchId: null,
    permissions: new Set(),
    isPlatformAdmin: !!row.is_platform_admin,
    platformRole: row.is_platform_admin ? normalizePlatformRole(row.platform_role) : null,
    mfaEnabled: !!row.mfa_enabled,
    employeeId: null,
  };
  if (row.is_platform_admin) {
    base.permissions = new Set(platformPermissionsForRole(row.platform_role));
  }
  if (!row.tenant_id) return base;

  // Tenant membership must be active.
  const member = await get<any>(
    `SELECT tu.id, t.name AS tenant_name, t.status AS tenant_status
       FROM tenant_users tu JOIN tenants t ON t.id = tu.tenant_id
      WHERE tu.tenant_id = ? AND tu.user_id = ? AND tu.status = 'active'`,
    row.tenant_id,
    row.user_id,
  );
  if (!member || member.tenant_status === "suspended") return base;

  // Pick the stored role, or the first assigned role of the user.
  let ur = row.user_role_id
    ? await get<any>(
        `SELECT ur.id, ur.role_id, ur.branch_id, r.code AS role_code, r.name AS role_name, r.scope
           FROM user_roles ur JOIN roles r ON r.id = ur.role_id
          WHERE ur.id = ? AND ur.user_id = ? AND ur.tenant_id = ?`,
        row.user_role_id,
        row.user_id,
        row.tenant_id,
      )
    : undefined;
  if (!ur) {
    ur = await get<any>(
      `SELECT ur.id, ur.role_id, ur.branch_id, r.code AS role_code, r.name AS role_name, r.scope
         FROM user_roles ur JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = ? AND ur.tenant_id = ? ORDER BY (r.scope = 'tenant') DESC, ur.created_at LIMIT 1`,
      row.user_id,
      row.tenant_id,
    );
  }
  if (!ur) return base;

  // Branch-scoped roles are always pinned to their assigned branch.
  const branchId = ur.scope === "branch" ? ur.branch_id : row.active_branch_id ?? null;
  const perms = await permissionsForRole(ur.role_id);
  const employee = await get<{ id: string }>(
    `SELECT id FROM employees WHERE tenant_id = ? AND user_id = ? AND is_active = 1 ORDER BY CASE WHEN branch_id = ? THEN 0 ELSE 1 END LIMIT 1`,
    row.tenant_id,
    row.user_id,
    branchId ?? "",
  );
  return {
    ...base,
    tenantId: row.tenant_id,
    tenantName: member.tenant_name,
    roleCode: ur.role_code,
    roleName: ur.role_name,
    roleScope: ur.scope,
    userRoleId: ur.id,
    branchId,
    permissions: new Set([...perms, ...(row.is_platform_admin ? platformPermissionsForRole(row.platform_role) : [])]),
    employeeId: employee?.id ?? null,
  };
}

/** Global middleware: attaches auth (or null) to every request. Never rejects. */
export const attachAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE) ?? c.req.header("authorization")?.replace(/^Bearer\s+/i, "");
  try {
    c.set("auth", await loadAuthFromToken(token));
  } catch {
    c.set("auth", null);
  }
  await next();
};

/** Require any signed-in user. */
export const authed: MiddlewareHandler<AppEnv> = async (c, next) => {
  const auth = c.get("auth");
  if (!auth) fail(401, "Please sign in to continue", "UNAUTHENTICATED");
  await next();
};

/** Require a tenant context (organisation selected). */
export const withTenant: MiddlewareHandler<AppEnv> = async (c, next) => {
  const auth = c.get("auth");
  if (!auth) fail(401, "Please sign in to continue", "UNAUTHENTICATED");
  if (!auth.tenantId) fail(403, "No organisation is linked to this account", "NO_TENANT");
  await next();
};

export function can(auth: Auth | null | undefined, code: string): boolean {
  if (!auth) return false;
  if (auth.permissions.has(code)) return true;
  return false;
}

/** Server-side permission gate. Accepts one or more permission codes (any of them grants access). */
export function perm(...codes: string[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const auth = c.get("auth");
    if (!auth) fail(401, "Please sign in to continue", "UNAUTHENTICATED");
    if (!auth!.tenantId) fail(403, "No organisation is linked to this account", "NO_TENANT");
    if (!codes.some((code) => auth!.permissions.has(code))) {
      fail(403, "You do not have permission to do this", "FORBIDDEN", { required: codes });
    }
    await next();
  };
}

/** Returns a branch id to filter by, or null meaning "all branches". */
export async function resolveBranchFilter(auth: Auth, requested?: string | null): Promise<string | null> {
  if (!auth.tenantId) return null;
  if (auth.roleScope === "branch") return auth.branchId;
  if (!requested) return null;
  const exists = await get<{ id: string }>(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, requested, auth.tenantId);
  if (!exists) fail(404, "Branch not found", "BRANCH_NOT_FOUND");
  return requested;
}

/** Resolve a concrete branch for a write operation. */
export async function requireBranch(auth: Auth, requested?: string | null): Promise<string> {
  if (!auth.tenantId) fail(403, "No organisation is linked to this account", "NO_TENANT");
  if (auth.roleScope === "branch") {
    if (!auth.branchId) fail(403, "No branch is assigned to your role", "NO_BRANCH");
    if (requested && requested !== auth.branchId) fail(403, "This branch is not available to your role", "FORBIDDEN");
    return auth.branchId!;
  }
  if (requested) {
    const b = await get<{ id: string }>(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, requested, auth.tenantId);
    if (!b) fail(404, "Branch not found", "BRANCH_NOT_FOUND");
    return b.id;
  }
  const branches = await all<{ id: string }>(`SELECT id FROM branches WHERE tenant_id = ? AND is_active = 1`, auth.tenantId);
  if (branches.length === 1) return branches[0].id;
  fail(400, "Select a branch to continue", "BRANCH_REQUIRED");
}

/** Load a tenant-owned row or fail with 404 (never leaks rows from another tenant). */
export async function tenantRow<T = any>(table: string, id: string, tenantId: string, cols = "*"): Promise<T> {
  if (!/^[a-z_]+$/.test(table)) fail(500, "Invalid table");
  const row = await get<T>(`SELECT ${cols} FROM ${table} WHERE id = ? AND tenant_id = ?`, id, tenantId);
  if (!row) fail(404, "Record not found", "NOT_FOUND");
  return row;
}

/** Build a service-layer actor from an authenticated request context. */
export function actorFrom(c: AppContext) {
  const a = c.get("auth")!;
  return {
    tenantId: a.tenantId as string,
    branchId: a.branchId,
    userId: a.user.id,
    userName: a.user.name,
    employeeId: a.employeeId,
    correlationId: c.get("correlationId") || null,
  };
}

export async function listBranchesFor(auth: Auth): Promise<{ id: string; name: string; code: string }[]> {
  if (!auth.tenantId) return [];
  if (auth.roleScope === "branch") {
    return await all(`SELECT id, name, code FROM branches WHERE tenant_id = ? AND id = ? ORDER BY name`, auth.tenantId, auth.branchId ?? "");
  }
  return await all(`SELECT id, name, code FROM branches WHERE tenant_id = ? ORDER BY name`, auth.tenantId);
}

import { Hono } from "hono";
import { get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import { createSession, loadAuthFromToken, setSessionCookie, type AppEnv } from "../lib/auth";
import { publicDemoInstance } from "../lib/instance";
import { fail, now, optStr, uid } from "../lib/util";
import { assertPasswordPolicy, mePayload } from "./auth";

const invitationRoutes = new Hono<AppEnv>();

function hashToken(token: string): string {
  return new Bun.CryptoHasher("sha256").update(token).digest("hex");
}

async function findInvitation(token: string) {
  const inv = await get<any>(
    `SELECT i.*, e.name AS employee_name, t.name AS tenant_name, t.status AS tenant_status, r.name AS role_name, r.code AS role_code, r.scope AS role_scope
       FROM employee_invitations i JOIN employees e ON e.id = i.employee_id JOIN tenants t ON t.id = i.tenant_id
       LEFT JOIN roles r ON r.id = i.role_id WHERE i.token_hash = ?`,
    hashToken(token),
  );
  if (!inv) fail(404, "This invitation link is not valid. Ask for a new invitation.", "INVITATION_NOT_FOUND");
  if (inv.status === "REVOKED") fail(410, "This invitation is no longer active. Ask for a new invitation.", "INVITATION_REVOKED");
  if (inv.status === "ACCEPTED") fail(409, "This invitation has already been used. Sign in instead.", "INVITATION_USED");
  if (inv.status === "EXPIRED" || inv.expires_at <= now()) {
    if (inv.status === "PENDING") await run(`UPDATE employee_invitations SET status = 'EXPIRED' WHERE id = ?`, inv.id);
    fail(410, "This invitation has expired. Ask for a new invitation.", "INVITATION_EXPIRED");
  }
  return inv;
}

invitationRoutes.get("/api/invitations/:token", async (c) => {
  if (publicDemoInstance()) fail(403, "Employee invitations are disabled on the public demo instance", "DEMO_INSTANCE");
  const inv = await findInvitation(c.req.param("token"));
  if (inv.tenant_status === "suspended") fail(403, "This organisation is not active", "TENANT_SUSPENDED");
  return c.json({
    ok: true,
    invitation: {
      email: inv.email,
      employeeName: inv.employee_name,
      tenantName: inv.tenant_name,
      roleName: inv.role_name,
      expiresAt: inv.expires_at,
      isOwner: inv.role_code === "owner" || inv.invite_kind === "OWNER",
    },
  });
});

invitationRoutes.post("/api/invitations/:token/accept", async (c) => {
  if (publicDemoInstance()) fail(403, "Employee invitations are disabled on the public demo instance", "DEMO_INSTANCE");
  const inv = await findInvitation(c.req.param("token"));
  const body = await c.req.json().catch(() => ({}));
  const password = String(body.password ?? "");
  assertPasswordPolicy(password);
  const email = String(inv.email).toLowerCase();
  const existing = await get<any>(`SELECT id FROM users WHERE email = ?`, email);
  if (existing) fail(409, "An account with this email already exists. Sign in with it, or ask the owner to resend the invitation.", "EMAIL_TAKEN");
  const name = optStr(body, "name", { max: 80 }) ?? inv.employee_name;
  const passwordHash = await Bun.password.hash(password, { algorithm: "argon2id" });
  const userId = uid();
  const role = inv.role_id
    ? await get<any>(`SELECT id, code, scope FROM roles WHERE id = ?`, inv.role_id)
    : inv.invite_kind === "OWNER"
      ? await get<any>(`SELECT id, code, scope FROM roles WHERE code = 'owner'`)
      : await get<any>(`SELECT id, code, scope FROM roles WHERE code = 'waiter'`);
  if (!role) fail(400, "The invitation has no valid role. Ask the owner to invite you again.", "VALIDATION");
  if (inv.tenant_status === "suspended") fail(403, "This organisation is not active", "TENANT_SUSPENDED");
  const ts = now();
  await tx(async () => {
    await run(`INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?,?,?,?,?)`, userId, email, name, passwordHash, ts);
    await run(`INSERT INTO tenant_users (id, tenant_id, user_id, status, created_at) VALUES (?,?,?,?,?)`, uid(), inv.tenant_id, userId, "active", ts);
    await run(
      `INSERT INTO user_roles (id, tenant_id, user_id, role_id, branch_id, created_at) VALUES (?,?,?,?,?,?)`,
      uid(), inv.tenant_id, userId, role.id, role.scope === "branch" ? inv.branch_id : null, ts,
    );
    await run(`UPDATE employees SET user_id = ?, name = ?, is_active = 1, email = ? WHERE id = ?`, userId, name, email, inv.employee_id);
    await run(`UPDATE employee_invitations SET status = 'ACCEPTED', accepted_at = ? WHERE id = ?`, ts, inv.id);
  });
  await logAudit({
    tenantId: inv.tenant_id, branchId: inv.branch_id, userId, userName: name, eventType: "EMPLOYEE_INVITATION_ACCEPTED",
    entityType: "employee", entityId: inv.employee_id, metadata: { email, roleCode: role.code, kind: inv.invite_kind ?? "STAFF" }, ip: c.req.header("x-forwarded-for") ?? null,
  });
  const session = await createSession({
    userId, tenantId: inv.tenant_id, userRoleId: (await get<any>(`SELECT id FROM user_roles WHERE user_id = ? AND tenant_id = ? ORDER BY created_at DESC LIMIT 1`, userId, inv.tenant_id))?.id ?? null,
    branchId: role.scope === "branch" ? inv.branch_id : null, ip: c.req.header("x-forwarded-for") ?? null, userAgent: c.req.header("user-agent") ?? null,
  });
  setSessionCookie(c, session.token);
  const auth = await loadAuthFromToken(session.token);
  return c.json({ ok: true, ...await mePayload(auth!) }, 201);
});

export default invitationRoutes;

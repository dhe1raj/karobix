import { Hono } from "hono";
import { randomBytes } from "node:crypto";
import { all, get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import type { AppEnv } from "../lib/auth";
import { readJsonWithLimit } from "../lib/body";
import { mailConfigured } from "../lib/mailer";
import { PLATFORM_ROLES, PLATFORM_ROLE_KEYS, normalizePlatformRole } from "../lib/platform-access";
import { fail, isEmail, now, safeJson, uid } from "../lib/util";
import { issueActivationToken, sendActivationEmail, activationTtlHours } from "../services/platform-owner";
import { setTenantStatus } from "../services/provisioning";
import { listChannels, channelReport, channelReadiness, CHANNELS, type ChannelCode } from "../services/online-orders";
import { crmReport } from "../services/crm";
import { billingSummary, listPlans, subscriptionSummaryFor } from "../services/subscriptions";
import { supportSummary } from "../services/support";
import { getCaseDetail, listCases } from "../services/onboarding-cases";
import { platformActorFrom, platformGate } from "./platform-guard";

const platformConsoleRoutes = new Hono<AppEnv>();

// ---------- SaaS customer directory ----------

platformConsoleRoutes.get("/api/platform/customers", platformGate("platform.customers"), async (c) => {
  const rawQ = (c.req.query("q") ?? "").trim().toLowerCase().slice(0, 80);
  const q = rawQ.replace(/[^a-z0-9@.+ -]/g, "");
  const status = (c.req.query("status") ?? "").trim().toLowerCase();
  const plan = (c.req.query("plan") ?? "").trim().toLowerCase();
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(c.req.query("limit") ?? 100) || 100)));
  const where = ["t.slug != 'karobix-platform'"];
  const params: any[] = [];
  if (status) {
    if (!["active", "trial", "suspended"].includes(status)) fail(400, "Invalid status filter", "VALIDATION");
    where.push("t.status = ?"); params.push(status);
  }
  if (plan) {
    if (!["starter", "growth", "pro"].includes(plan)) fail(400, "Invalid plan filter", "VALIDATION");
    where.push("EXISTS (SELECT 1 FROM subscriptions s2 JOIN plans p2 ON p2.id = s2.plan_id WHERE s2.tenant_id = t.id AND p2.code = ? AND s2.id = (SELECT s2b.id FROM subscriptions s2b WHERE s2b.tenant_id = t.id ORDER BY s2b.created_at DESC LIMIT 1))");
    params.push(plan);
  }
  if (q) {
    const like = `%${q}%`;
    where.push(`(LOWER(t.name) LIKE ? OR LOWER(t.slug) LIKE ? OR LOWER(COALESCE(bp.city,'')) LIKE ? OR LOWER(COALESCE(bp.phone,'')) LIKE ?
      OR EXISTS (SELECT 1 FROM users u JOIN tenant_users tu ON tu.user_id = u.id AND tu.tenant_id = t.id JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = t.id JOIN roles r ON r.id = ur.role_id WHERE r.code = 'owner' AND LOWER(u.email) LIKE ?))`);
    params.push(like, like, like, like, like);
  }
  const rows = await all<any>(
    `SELECT t.id, t.name, t.slug, t.status, t.is_demo, t.created_at,
            bp.trade_name, bp.city, bp.state, bp.phone, bp.email AS business_email, bp.gstin, bp.onboarding_complete,
            (SELECT COUNT(*) FROM branches b WHERE b.tenant_id = t.id) AS outlets,
            (SELECT COUNT(*) FROM tenant_users tu WHERE tu.tenant_id = t.id AND tu.status = 'active') AS users_count,
            (SELECT u.email FROM users u JOIN tenant_users tu ON tu.user_id = u.id AND tu.tenant_id = t.id AND tu.status = 'active'
               JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = t.id JOIN roles r ON r.id = ur.role_id WHERE r.code = 'owner' LIMIT 1) AS owner_email,
            (SELECT u.name FROM users u JOIN tenant_users tu ON tu.user_id = u.id AND tu.tenant_id = t.id AND tu.status = 'active'
               JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = t.id JOIN roles r ON r.id = ur.role_id WHERE r.code = 'owner' LIMIT 1) AS owner_name,
            (SELECT p.code FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS plan_code,
            (SELECT p.name FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS plan_name,
            (SELECT s.status FROM subscriptions s WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS subscription_status,
            (SELECT s.renews_at FROM subscriptions s WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS renews_at,
            (SELECT s.billing_period FROM subscriptions s WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS billing_period,
            (SELECT c.status FROM onboarding_cases c WHERE c.tenant_id = t.id ORDER BY c.created_at DESC LIMIT 1) AS onboarding_case_status,
            (SELECT COUNT(*) FROM online_channels oc WHERE oc.tenant_id = t.id AND oc.status = 'CONNECTED') AS connected_channels,
            (SELECT COUNT(*) FROM support_tickets st WHERE st.tenant_id = t.id AND st.status NOT IN ('RESOLVED','CLOSED')) AS open_tickets,
            (SELECT MAX(al.created_at) FROM audit_logs al WHERE al.tenant_id = t.id) AS last_activity_at,
            (SELECT COALESCE(SUM(i.total_paise), 0) FROM invoices i WHERE i.tenant_id = t.id AND i.status != 'CANCELLED') AS gmv_paise
       FROM tenants t LEFT JOIN business_profiles bp ON bp.tenant_id = t.id
      WHERE ${where.join(" AND ")} ORDER BY t.created_at DESC LIMIT ?`,
    ...params, limit,
  );
  const items = rows.map((r) => ({
    ...r,
    onboarding_complete: !!r.onboarding_complete,
    is_demo: !!r.is_demo,
    activated: r.status === "active",
    outlets: Number(r.outlets) || 0,
    users_count: Number(r.users_count) || 0,
    connected_channels: Number(r.connected_channels) || 0,
    open_tickets: Number(r.open_tickets) || 0,
    gmv_paise: Number(r.gmv_paise) || 0,
  }));
  return c.json({
    ok: true, items, total: items.length,
    totals: {
      customers: items.length,
      active: items.filter((i) => i.status === "active").length,
      trial: items.filter((i) => i.status === "trial").length,
      suspended: items.filter((i) => i.status === "suspended").length,
    },
  });
});

platformConsoleRoutes.get("/api/platform/customers/:tenantId", platformGate("platform.customers"), async (c) => {
  const tenantId = c.req.param("tenantId");
  const tenant = await get<any>(`SELECT * FROM tenants WHERE id = ? AND slug != 'karobix-platform'`, tenantId);
  if (!tenant) fail(404, "Restaurant customer not found", "NOT_FOUND");
  const profile = await get<any>(`SELECT * FROM business_profiles WHERE tenant_id = ?`, tenantId);
  const branches = await all<any>(`SELECT id, name, code, city, phone, open_time, close_time, is_active, created_at FROM branches WHERE tenant_id = ? ORDER BY created_at`, tenantId);
  const ownerAndContacts = await all<any>(
    `SELECT u.id, u.name, u.email, u.phone, u.is_active, u.last_login_at, tu.status AS membership_status,
            GROUP_CONCAT(DISTINCT r.name) AS role_names, GROUP_CONCAT(DISTINCT r.code) AS role_codes
       FROM users u JOIN tenant_users tu ON tu.user_id = u.id AND tu.tenant_id = ?
       LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = tu.tenant_id
       LEFT JOIN roles r ON r.id = ur.role_id
      GROUP BY u.id, tu.status ORDER BY MIN(CASE WHEN r.code = 'owner' THEN 0 ELSE 1 END), u.name`,
    tenantId,
  );
  const employees = await all<any>(`SELECT id, name, role_title, phone, email, is_active, joined_at FROM employees WHERE tenant_id = ? ORDER BY is_active DESC, name LIMIT 100`, tenantId);
  const subscription = await subscriptionSummaryFor(tenantId);
  const latestCaseRow = await get<any>(`SELECT id FROM onboarding_cases WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 1`, tenantId);
  const onboardingCase = latestCaseRow ? await getCaseDetail(latestCaseRow.id) : null;
  const channels = await listChannels(tenantId);
  const tickets = await all<any>(
    `SELECT id, ticket_number, subject, category, priority, status, created_at, updated_at, resolved_at FROM support_tickets WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT 20`,
    tenantId,
  );
  const activity = (await all<any>(
    `SELECT id, event_type, entity_type, entity_id, user_name, metadata_json, created_at FROM audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 30`,
    tenantId,
  )).map((e) => ({ id: e.id, eventType: e.event_type, entityType: e.entity_type, entityId: e.entity_id, userName: e.user_name, metadata: safeJson(e.metadata_json, {}), createdAt: e.created_at }));
  const endCustomers = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM customers WHERE tenant_id = ?`, tenantId))!.c;
  const onlineOrders = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM online_orders WHERE tenant_id = ?`, tenantId))!.c;
  const invoices = (await get<any>(`SELECT COUNT(*) AS c, COALESCE(SUM(total_paise),0) AS total FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED'`, tenantId));
  return c.json({
    ok: true,
    customer: {
      tenant: { ...tenant, is_demo: !!tenant.is_demo, activated: tenant.status === "active" },
      profile: profile ? { ...profile, onboarding_complete: !!profile.onboarding_complete, service_charge_enabled: !!profile.service_charge_enabled, loyalty_enabled: !!profile.loyalty_enabled } : null,
      branches: branches.map((b) => ({ ...b, is_active: !!b.is_active })),
      users: ownerAndContacts.map((u) => ({ ...u, is_active: !!u.is_active })),
      employees: employees.map((e) => ({ ...e, is_active: !!e.is_active })),
      subscription: subscription.subscription,
      saasInvoices: subscription.invoices,
      subscriptionEvents: subscription.events,
      onboardingCase,
      onboardingComplete: !!profile?.onboarding_complete,
      channels,
      supportTickets: tickets,
      activity,
      restaurantEndCustomers: Number(endCustomers) || 0,
      onlineOrdersCount: Number(onlineOrders) || 0,
      invoicedCount: Number(invoices?.c) || 0,
      invoicedTotalPaise: Number(invoices?.total) || 0,
    },
  });
});

platformConsoleRoutes.post("/api/platform/customers/:tenantId/suspend", platformGate("platform.customers"), async (c) => {
  const body = await readJsonWithLimit(c, 8 * 1024);
  const result = await setTenantStatus(platformActorFrom(c), c.req.param("tenantId"), "suspended");
  await logAudit({
    tenantId: c.req.param("tenantId"), userId: c.get("auth")!.user.id, userName: c.get("auth")!.user.name,
    eventType: "CUSTOMER_SUSPENDED", entityType: "tenant", entityId: c.req.param("tenantId"),
    metadata: { reason: body?.reason ? String(body.reason).slice(0, 300) : null },
    ip: platformActorFrom(c).ip ?? null, correlationId: c.get("correlationId") ?? null,
  });
  return c.json({ ok: true, ...result });
});

platformConsoleRoutes.post("/api/platform/customers/:tenantId/reactivate", platformGate("platform.customers"), async (c) => {
  const result = await setTenantStatus(platformActorFrom(c), c.req.param("tenantId"), "active");
  await logAudit({
    tenantId: c.req.param("tenantId"), userId: c.get("auth")!.user.id, userName: c.get("auth")!.user.name,
    eventType: "CUSTOMER_REACTIVATED", entityType: "tenant", entityId: c.req.param("tenantId"), metadata: {},
    ip: platformActorFrom(c).ip ?? null, correlationId: c.get("correlationId") ?? null,
  });
  return c.json({ ok: true, ...result });
});

// ---------- Platform staff and users ----------

platformConsoleRoutes.get("/api/platform/staff", platformGate(), async (c) => {
  const staff = await all<any>(`SELECT id, name, email, platform_role, is_active, mfa_enabled FROM users WHERE is_platform_admin = 1 ORDER BY name`);
  return c.json({
    ok: true,
    staff: staff.map((s) => ({ id: s.id, name: s.name, email: s.email, platformRole: normalizePlatformRole(s.platform_role), isActive: !!s.is_active, mfaEnabled: !!s.mfa_enabled })),
  });
});

platformConsoleRoutes.get("/api/platform/users", platformGate("platform.users"), async (c) => {
  const staff = await all<any>(`SELECT id, name, email, platform_role, is_active, mfa_enabled, last_login_at, created_at FROM users WHERE is_platform_admin = 1 ORDER BY name`);
  const platformRoles = Object.entries(PLATFORM_ROLES).map(([code, role]) => ({ code, name: role.name, description: role.description, permissions: role.perms }));
  const restaurantUsers = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM users WHERE is_platform_admin = 0`))!.c;
  return c.json({
    ok: true,
    platformStaff: staff.map((s) => ({
      id: s.id, name: s.name, email: s.email, platformRole: normalizePlatformRole(s.platform_role), storedRole: s.platform_role,
      isActive: !!s.is_active, mfaEnabled: !!s.mfa_enabled, lastLoginAt: s.last_login_at, createdAt: s.created_at,
    })),
    platformRoles,
    restaurantUsersCount: Number(restaurantUsers) || 0,
  });
});

platformConsoleRoutes.get("/api/platform/users/restaurant", platformGate("platform.customers", "platform.users"), async (c) => {
  const tenantId = (c.req.query("tenantId") ?? "").trim();
  const rawQ = (c.req.query("q") ?? "").trim().toLowerCase().slice(0, 80);
  const q = rawQ.replace(/[^a-z0-9@.+ -]/g, "");
  const where = ["u.is_platform_admin = 0"];
  const params: any[] = [];
  if (tenantId) { where.push("tu.tenant_id = ?"); params.push(tenantId); }
  if (q) { where.push("(LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }
  const rows = await all<any>(
    `SELECT u.id, u.name, u.email, u.is_active, u.last_login_at, tu.tenant_id, tu.status AS membership_status, t.name AS tenant_name,
            GROUP_CONCAT(DISTINCT r.name) AS role_names
       FROM users u JOIN tenant_users tu ON tu.user_id = u.id JOIN tenants t ON t.id = tu.tenant_id
       LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = tu.tenant_id LEFT JOIN roles r ON r.id = ur.role_id
      WHERE ${where.join(" AND ")} GROUP BY u.id, tu.tenant_id, t.name ORDER BY u.name LIMIT 200`,
    ...params,
  );
  return c.json({ ok: true, users: rows.map((u) => ({ ...u, is_active: !!u.is_active })) });
});

platformConsoleRoutes.post("/api/platform/users", platformGate("platform.users"), async (c) => {
  const actor = platformActorFrom(c);
  const actorAuth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 16 * 1024);
  const name = String(body?.name ?? "").trim();
  if (name.length < 2 || name.length > 80) fail(400, "Enter the staff member name (2 to 80 characters)", "VALIDATION");
  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!isEmail(email) || email.length > 254) fail(400, "Enter a valid email address", "VALIDATION");
  const role = String(body?.platformRole ?? "").trim();
  if (!PLATFORM_ROLE_KEYS.includes(role)) fail(400, "Select a valid platform role", "VALIDATION");
  if (role === "platform_owner" && normalizePlatformRole(actorAuth.platformRole) !== "platform_owner") {
    fail(403, "Only a Platform Owner can create another Platform Owner", "FORBIDDEN");
  }
  if (await get(`SELECT id FROM users WHERE lower(email) = ?`, email)) fail(409, "An account with this email already exists", "EMAIL_TAKEN");
  const userId = uid();
  const ts = now();
  const unguessable = await Bun.password.hash(randomBytes(48).toString("hex"), { algorithm: "argon2id" });
  await run(
    `INSERT INTO users (id, email, name, password_hash, is_platform_admin, platform_role, is_active, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    userId, email, name, unguessable, 1, role, 1, ts,
  );
  const token = await issueActivationToken(userId, { ttlHours: activationTtlHours() });
  const mail = await sendActivationEmail({ userId, email, name, url: token.url, expiresAt: token.expiresAt });
  await logAudit({
    tenantId: null, userId: actor.userId, userName: actor.userName, eventType: "PLATFORM_STAFF_CREATED",
    entityType: "user", entityId: userId, metadata: { email, platformRole: role, activationEmailSent: mail.sent },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return c.json({
    ok: true,
    user: { id: userId, name, email, platformRole: role, isActive: true, mfaEnabled: false },
    activation: { expiresAt: token.expiresAt, emailConfigured: mail.configured, emailSent: mail.sent, activationUrl: token.url },
  }, 201);
});

platformConsoleRoutes.patch("/api/platform/users/:id", platformGate("platform.users"), async (c) => {
  const actorAuth = c.get("auth")!;
  const target = await get<any>(`SELECT * FROM users WHERE id = ? AND is_platform_admin = 1`, c.req.param("id"));
  if (!target) fail(404, "Platform staff member not found", "NOT_FOUND");
  const body = await readJsonWithLimit(c, 16 * 1024);
  const actorIsOwner = normalizePlatformRole(actorAuth.platformRole) === "platform_owner";
  const targetRole = normalizePlatformRole(target.platform_role);
  const nextRole = body?.platformRole !== undefined ? String(body.platformRole) : targetRole;
  if (!PLATFORM_ROLE_KEYS.includes(nextRole)) fail(400, "Select a valid platform role", "VALIDATION");
  const nextActive = body?.isActive !== undefined ? body.isActive !== false : !!target.is_active;
  const nextName = body?.name !== undefined ? String(body.name).trim() : target.name;
  if (nextName.length < 2 || nextName.length > 80) fail(400, "Enter the staff member name (2 to 80 characters)", "VALIDATION");
  if (!actorIsOwner && (targetRole === "platform_owner" || nextRole === "platform_owner")) {
    fail(403, "Only a Platform Owner can change a Platform Owner account", "FORBIDDEN");
  }
  if (target.id === actorAuth.user.id && (nextRole !== targetRole || !nextActive)) {
    fail(400, "You cannot change your own role or deactivate your own account", "VALIDATION");
  }
  if (targetRole === "platform_owner" && (nextRole !== "platform_owner" || !nextActive)) {
    const otherOwners = (await all<any>(
      `SELECT id FROM users WHERE is_platform_admin = 1 AND is_active = 1 AND id != ? AND (platform_role = 'platform_owner' OR platform_role IS NULL)`,
      target.id,
    )).length;
    if (otherOwners < 1) fail(409, "Keep at least one active Platform Owner account", "LAST_OWNER");
  }
  await run(`UPDATE users SET name = ?, platform_role = ?, is_active = ? WHERE id = ?`, nextName, nextRole, nextActive ? 1 : 0, target.id);
  if (!nextActive) await run(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`, now(), target.id);
  await logAudit({
    tenantId: null, userId: actorAuth.user.id, userName: actorAuth.user.name, eventType: "PLATFORM_STAFF_UPDATED",
    entityType: "user", entityId: target.id, metadata: { email: target.email, fromRole: targetRole, toRole: nextRole, fromActive: !!target.is_active, toActive: nextActive },
    ip: platformActorFrom(c).ip ?? null, correlationId: c.get("correlationId") ?? null,
  });
  return c.json({ ok: true, user: { id: target.id, name: nextName, email: target.email, platformRole: nextRole, isActive: nextActive } });
});

platformConsoleRoutes.post("/api/platform/users/:id/activation", platformGate("platform.users"), async (c) => {
  const target = await get<any>(`SELECT id, email, name, is_active FROM users WHERE id = ? AND is_platform_admin = 1`, c.req.param("id"));
  if (!target) fail(404, "Platform staff member not found", "NOT_FOUND");
  if (!target.is_active) fail(409, "Activate this staff account before sending an activation link", "ACCOUNT_INACTIVE");
  const token = await issueActivationToken(target.id, { ttlHours: activationTtlHours() });
  const mail = await sendActivationEmail({ userId: target.id, email: target.email, name: target.name, url: token.url, expiresAt: token.expiresAt });
  await logAudit({
    tenantId: null, userId: c.get("auth")!.user.id, userName: c.get("auth")!.user.name, eventType: "PLATFORM_STAFF_ACTIVATION_SENT",
    entityType: "user", entityId: target.id, metadata: { email: target.email, emailConfigured: mail.configured, emailSent: mail.sent },
    ip: platformActorFrom(c).ip ?? null, correlationId: c.get("correlationId") ?? null,
  });
  return c.json({ ok: true, activation: { expiresAt: token.expiresAt, emailConfigured: mail.configured, emailSent: mail.sent, activationUrl: token.url } });
});

// ---------- Platform settings and feature flags ----------

const SETTING_DEFAULTS: Record<string, unknown> = {
  platformName: "KAROBIX",
  supportEmail: "hello@karobix.in",
  supportPhone: "+91 6281778146",
  defaultTrialDays: 14,
  defaultPlanCode: "starter",
  defaultBillingPeriod: "monthly",
};

async function readSettings(): Promise<{ settings: Record<string, unknown>; featureFlags: Record<string, { enabled: boolean; source: string }> }> {
  const rows = await all<any>(`SELECT key, value_json FROM platform_settings`);
  const settings: Record<string, unknown> = { ...SETTING_DEFAULTS };
  for (const row of rows) {
    if (row.key.startsWith("feature.")) continue;
    if (row.key in SETTING_DEFAULTS) {
      try { settings[row.key] = JSON.parse(row.value_json); } catch {}
    }
  }
  const featureFlags: Record<string, { enabled: boolean; source: string }> = {};
  for (const channel of CHANNELS) {
    const r = await channelReadiness(channel as ChannelCode);
    featureFlags[channel] = { enabled: r.featureEnabled, source: r.featureSource };
  }
  return { settings, featureFlags };
}

platformConsoleRoutes.get("/api/platform/settings", platformGate("platform.settings"), async (c) => {
  const data = await readSettings();
  const readiness = [];
  for (const channel of CHANNELS) readiness.push(await channelReadiness(channel as ChannelCode));
  return c.json({ ok: true, ...data, mailConfigured: mailConfigured(), channelReadiness: readiness });
});

const FEATURE_ENV: Record<string, string> = {
  DIRECT: "DIRECT_ORDERING_ENABLED",
  SWIGGY: "SWIGGY_ENABLED",
  ZOMATO: "ZOMATO_ENABLED",
  ONDC: "ONDC_ENABLED",
};

platformConsoleRoutes.put("/api/platform/settings", platformGate("platform.settings"), async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 16 * 1024);
  if (!body || typeof body !== "object") fail(400, "Invalid request body", "VALIDATION");
  const updates: [string, unknown][] = [];
  if (body.platformName !== undefined) {
    const v = String(body.platformName).trim();
    if (v.length < 2 || v.length > 60) fail(400, "Platform name must be 2 to 60 characters", "VALIDATION");
    updates.push(["platformName", v]);
  }
  if (body.supportEmail !== undefined) {
    const v = String(body.supportEmail).trim().toLowerCase();
    if (!isEmail(v)) fail(400, "Enter a valid support email address", "VALIDATION");
    updates.push(["supportEmail", v]);
  }
  if (body.supportPhone !== undefined) {
    const v = String(body.supportPhone).trim();
    if (v.replace(/\D/g, "").length < 7 || v.length > 20) fail(400, "Enter a valid support phone number", "VALIDATION");
    updates.push(["supportPhone", v]);
  }
  if (body.defaultTrialDays !== undefined) {
    const n = Number(body.defaultTrialDays);
    if (!Number.isInteger(n) || n < 0 || n > 90) fail(400, "Default trial days must be between 0 and 90", "VALIDATION");
    updates.push(["defaultTrialDays", n]);
  }
  if (body.defaultPlanCode !== undefined) {
    const v = String(body.defaultPlanCode).trim().toLowerCase();
    if (!["starter", "growth", "pro"].includes(v)) fail(400, "Select a valid default plan", "VALIDATION");
    updates.push(["defaultPlanCode", v]);
  }
  if (body.defaultBillingPeriod !== undefined) {
    const v = String(body.defaultBillingPeriod).trim().toLowerCase();
    if (!["monthly", "yearly"].includes(v)) fail(400, "Default billing period must be monthly or yearly", "VALIDATION");
    updates.push(["defaultBillingPeriod", v]);
  }
  if (body.features !== undefined) {
    if (!body.features || typeof body.features !== "object") fail(400, "features must be an object", "VALIDATION");
    for (const [channel, envKey] of Object.entries(FEATURE_ENV)) {
      if (body.features[channel] === undefined) continue;
      updates.push([`feature.${envKey}`, body.features[channel] === true]);
    }
  }
  if (!updates.length) fail(400, "Provide at least one setting to update", "VALIDATION");
  const ts = now();
  await tx(async () => {
    for (const [key, value] of updates) {
      const existing = await get(`SELECT key FROM platform_settings WHERE key = ?`, key);
      if (existing) await run(`UPDATE platform_settings SET value_json = ?, updated_by = ?, updated_at = ? WHERE key = ?`, JSON.stringify(value), auth.user.name, ts, key);
      else await run(`INSERT INTO platform_settings (key, value_json, updated_by, updated_at) VALUES (?,?,?,?)`, key, JSON.stringify(value), auth.user.name, ts);
    }
  });
  await logAudit({
    tenantId: null, userId: auth.user.id, userName: auth.user.name, eventType: "PLATFORM_SETTINGS_UPDATED",
    entityType: "platform_settings", entityId: null, metadata: { keys: updates.map(([k]) => k) },
    ip: platformActorFrom(c).ip ?? null, correlationId: c.get("correlationId") ?? null,
  });
  const data = await readSettings();
  const readiness = [];
  for (const channel of CHANNELS) readiness.push(await channelReadiness(channel as ChannelCode));
  return c.json({ ok: true, ...data, mailConfigured: mailConfigured(), channelReadiness: readiness });
});

// ---------- Integrations overview ----------

platformConsoleRoutes.get("/api/platform/integrations", platformGate("platform.integrations", "platform.reports"), async (c) => {
  const channels = await channelReport();
  const connected = await all<any>(
    `SELECT oc.tenant_id, oc.channel, oc.status, oc.external_account_id, oc.connected_at, t.name AS tenant_name,
            (SELECT COUNT(*) FROM online_outlet_mappings m WHERE m.channel_id = oc.id) AS mapped_outlets,
            (SELECT COUNT(*) FROM online_menu_items mi WHERE mi.channel_id = oc.id) AS mapped_items
       FROM online_channels oc JOIN tenants t ON t.id = oc.tenant_id
      WHERE oc.channel != 'DIRECT' AND oc.status != 'NOT_CONNECTED' ORDER BY t.name, oc.channel`,
  );
  return c.json({ ok: true, channels, channelAccounts: connected });
});

// ---------- Reports and audit ----------

platformConsoleRoutes.get("/api/platform/reports", platformGate("platform.reports"), async (c) => {
  const tenants = await all<any>(`SELECT status, created_at FROM tenants WHERE slug != 'karobix-platform'`);
  const byStatus: Record<string, number> = { active: 0, trial: 0, suspended: 0 };
  let newLast30 = 0;
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString();
  for (const t of tenants) {
    byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
    if (t.created_at >= cutoff) newLast30 += 1;
  }
  const billing = await billingSummary();
  const plans = await listPlans();
  const onboarding = await listCases({ limit: 1 });
  const online = await channelReport();
  const support = await supportSummary();
  const crm = await crmReport();
  const totals = await get<any>(
    `SELECT (SELECT COUNT(*) FROM branches) AS branches, (SELECT COUNT(*) FROM invoices WHERE status != 'CANCELLED') AS invoices,
            (SELECT COALESCE(SUM(total_paise),0) FROM invoices WHERE status != 'CANCELLED') AS gmv_paise,
            (SELECT COUNT(*) FROM customers) AS restaurant_customers,
            (SELECT COUNT(*) FROM orders WHERE source LIKE 'ONLINE_%') AS online_pos_orders`,
  );
  return c.json({
    ok: true,
    report: {
      generatedAt: now(),
      customers: { total: tenants.length, byStatus, newLast30 },
      operations: {
        branches: Number(totals?.branches) || 0, invoices: Number(totals?.invoices) || 0, gmvPaise: Number(totals?.gmv_paise) || 0,
        restaurantEndCustomers: Number(totals?.restaurant_customers) || 0, onlinePosOrders: Number(totals?.online_pos_orders) || 0,
      },
      billing: {
        counts: billing.counts, mrrPaise: billing.mrrPaise, arrPaise: billing.arrPaise, trialingValuePaise: billing.trialingValuePaise,
        outstandingPaise: billing.outstandingPaise, overdueInvoices: billing.overdueInvoices, collectedThisYearPaise: billing.collectedThisYearPaise,
        plans: plans.map((p) => ({ code: p.code, name: p.name, pricePaise: p.price_paise, yearlyPricePaise: p.yearly_price_paise, activeSubscribers: p.active_subscribers })),
      },
      crm,
      onboarding: { counts: onboarding.counts, total: onboarding.total },
      online: online.map((ch: any) => ({
        channel: ch.channel, label: ch.label, ready: ch.readiness.ready, featureEnabled: ch.readiness.featureEnabled,
        blocker: ch.readiness.blocker, connectedTenants: ch.connectedTenants, orders: ch.orders, gmvPaise: ch.gmvPaise,
        pendingAcceptance: ch.pendingAcceptance, completed: ch.completed,
      })),
      support,
    },
  });
});

platformConsoleRoutes.get("/api/platform/audit", platformGate("platform.audit"), async (c) => {
  const where = ["1 = 1"];
  const params: any[] = [];
  const eventType = (c.req.query("eventType") ?? "").trim().toUpperCase();
  if (eventType) { where.push("a.event_type LIKE ?"); params.push(`%${eventType.replace(/[^A-Z0-9_]/g, "")}%`); }
  const entityType = (c.req.query("entityType") ?? "").trim().toLowerCase();
  if (entityType) { where.push("LOWER(COALESCE(a.entity_type,'')) = ?"); params.push(entityType.replace(/[^a-z0-9_]/g, "")); }
  const tenantId = (c.req.query("tenantId") ?? "").trim();
  if (tenantId) { where.push("a.tenant_id = ?"); params.push(tenantId); }
  const from = (c.req.query("from") ?? "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) { where.push("a.created_at >= ?"); params.push(`${from}T00:00:00.000Z`); }
  const to = (c.req.query("to") ?? "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) { where.push("a.created_at <= ?"); params.push(`${to}T23:59:59.999Z`); }
  const rawQ = (c.req.query("q") ?? "").trim().toLowerCase().slice(0, 80);
  const q = rawQ.replace(/[^a-z0-9@.+_ -]/g, "");
  if (q) { where.push("(LOWER(COALESCE(a.user_name,'')) LIKE ? OR LOWER(a.event_type) LIKE ? OR LOWER(COALESCE(a.entity_id,'')) LIKE ?)"); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(c.req.query("limit") ?? 100) || 100)));
  const offset = Math.max(0, Math.trunc(Number(c.req.query("offset") ?? 0) || 0));
  const total = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM audit_logs a WHERE ${where.join(" AND ")}`, ...params))!.c;
  const rows = await all<any>(
    `SELECT a.id, a.tenant_id, a.branch_id, a.user_id, a.user_name, a.event_type, a.entity_type, a.entity_id, a.metadata_json, a.created_at, t.name AS tenant_name
       FROM audit_logs a LEFT JOIN tenants t ON t.id = a.tenant_id WHERE ${where.join(" AND ")} ORDER BY a.created_at DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  return c.json({
    ok: true, total, limit, offset,
    items: rows.map((r) => ({ ...r, metadata: safeJson(r.metadata_json, {}), metadata_json: undefined })),
  });
});

export default platformConsoleRoutes;

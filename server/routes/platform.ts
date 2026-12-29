import { Hono, type MiddlewareHandler } from "hono";
import { get } from "../db";
import { logAudit } from "../lib/audit";
import type { AppEnv, Auth } from "../lib/auth";
import { readJsonWithLimit } from "../lib/body";
import { assertRuntimeIdentity, KAROBIX_PROJECT_REFS, projectRefFromDatabaseUrl } from "../lib/environment";
import { demoEnabled, publicDemoInstance } from "../lib/instance";
import { mailConfigured, sendMail } from "../lib/mailer";
import { BoundedRateLimiter } from "../lib/rate-limit";
import { platformRoleHas } from "../lib/platform-access";
import { fail, now } from "../lib/util";
import {
  completeTenantOnboarding,
  createBranchForTenant,
  listPlatformTenants,
  parseProvisionInput,
  provisionRestaurant,
  resendOwnerInvitation,
  revokeOwnerInvitations,
  setTenantStatus,
  updateTenantSettings,
  type PlatformActor,
} from "../services/provisioning";

const platformRoutes = new Hono<AppEnv>();

// The test-email action is platform-only and rate-limited to stop accidental or abusive sends.
const testEmailLimiter = new BoundedRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000, maxKeys: 500 });

const platformOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (publicDemoInstance()) fail(403, "Platform administration is not available on the public demo instance", "DEMO_INSTANCE");
  const auth = c.get("auth");
  if (!auth) fail(401, "Please sign in to continue", "UNAUTHENTICATED");
  if (!auth.isPlatformAdmin) fail(403, "Platform administrator access required", "FORBIDDEN");
  // Tenant provisioning and customer operations need a platform role that includes them.
  const allowed = ["platform.customers", "platform.onboarding", "platform.billing", "platform.integrations", "platform.settings"].some((p) => platformRoleHas(auth.platformRole, p));
  if (!allowed) fail(403, "Your platform role does not include customer administration", "FORBIDDEN");
  await next();
};

function actorFromRequest(c: any, auth: Auth): PlatformActor {
  return {
    userId: auth.user.id,
    userName: auth.user.name,
    correlationId: c.get("correlationId") ?? null,
    ip: (c.req.header("x-forwarded-for") ?? "").split(",")[0]?.trim() || null,
  };
}

const platformReadOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (publicDemoInstance()) fail(403, "Platform administration is not available on the public demo instance", "DEMO_INSTANCE");
  const auth = c.get("auth");
  if (!auth) fail(401, "Please sign in to continue", "UNAUTHENTICATED");
  if (!auth.isPlatformAdmin) fail(403, "Platform administrator access required", "FORBIDDEN");
  const allowed = ["platform.customers", "platform.onboarding", "platform.billing", "platform.integrations", "platform.settings", "platform.leads", "platform.support", "platform.reports"].some((p) => platformRoleHas(auth.platformRole, p));
  if (!allowed) fail(403, "Your platform role does not include customer administration", "FORBIDDEN");
  await next();
};

platformRoutes.get("/api/platform/tenants", platformReadOnly, async (c) => {
  const tenants = await listPlatformTenants();
  return c.json({
    ok: true,
    tenants,
    emailConfigured: mailConfigured(),
  });
});

platformRoutes.post("/api/platform/tenants", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 32 * 1024);
  const input = parseProvisionInput(body);
  const result = await provisionRestaurant(actorFromRequest(c, auth), input);
  return c.json({ ok: true, ...result }, 201);
});

platformRoutes.post("/api/platform/tenants/:id/invitations/resend", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const result = await resendOwnerInvitation(actorFromRequest(c, auth), c.req.param("id"));
  return c.json({ ok: true, ...result });
});

platformRoutes.post("/api/platform/tenants/:id/invitations/revoke", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const result = await revokeOwnerInvitations(actorFromRequest(c, auth), c.req.param("id"));
  return c.json({ ok: true, ...result });
});

platformRoutes.post("/api/platform/tenants/:id/status", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c);
  const status = String(body.status ?? "");
  const result = await setTenantStatus(actorFromRequest(c, auth), c.req.param("id"), status);
  return c.json({ ok: true, ...result });
});

platformRoutes.post("/api/platform/tenants/:id/complete-onboarding", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const result = await completeTenantOnboarding(actorFromRequest(c, auth), c.req.param("id"));
  return c.json({ ok: true, ...result });
});

platformRoutes.post("/api/platform/tenants/:id/branches", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c);
  const branch = await createBranchForTenant(actorFromRequest(c, auth), c.req.param("id"), body);
  return c.json({ ok: true, branch }, 201);
});

platformRoutes.patch("/api/platform/tenants/:id/settings", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c);
  const result = await updateTenantSettings(actorFromRequest(c, auth), c.req.param("id"), body);
  return c.json({ ok: true, ...result });
});

/**
 * Send one clearly labelled SMTP delivery test to a mailbox chosen by a platform administrator.
 * Returns the real configured/sent state, never claims delivery, and records an audit event.
 */
platformRoutes.post("/api/platform/test-email", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 4 * 1024);
  const to = String(body.to ?? "").trim().toLowerCase();
  if (!to || to.length > 254 || /[\r\n]/.test(to) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    fail(400, "Enter a valid recipient email address", "VALIDATION");
  }
  const limit = testEmailLimiter.consume(`test-email:${auth.user.id}`);
  if (!limit.allowed) {
    fail(429, "Too many test emails. Wait a few minutes before trying again.", "RATE_LIMITED");
  }
  const checkedAt = now();
  const result = await sendMail({
    to,
    subject: "KAROBIX email delivery test",
    text: [
      "Hello,",
      "",
      "This is a delivery test from KAROBIX.",
      `A KAROBIX platform administrator asked the server to send this message to ${to} at ${checkedAt}.`,
      "",
      "If this message reached your inbox, invitation and account emails can be sent from this mailbox.",
      "If you did not expect this test, you can ignore it.",
      "",
      "KAROBIX · hello@karobix.in · +91 6281778146",
    ].join("\n"),
    html: [
      "<p>Hello,</p>",
      "<p>This is a delivery test from KAROBIX.</p>",
      `<p>A KAROBIX platform administrator asked the server to send this message to ${to.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] as string))} at ${checkedAt}.</p>`,
      "<p>If this message reached your inbox, invitation and account emails can be sent from this mailbox.</p>",
      "<p>If you did not expect this test, you can ignore it.</p>",
      "<p>KAROBIX · hello@karobix.in · +91 6281778146</p>",
    ].join(""),
  });
  await logAudit({
    tenantId: auth.tenantId,
    userId: auth.user.id,
    userName: auth.user.name,
    eventType: result.sent ? "PLATFORM_TEST_EMAIL_SENT" : "PLATFORM_TEST_EMAIL_NOT_SENT",
    entityType: "system",
    entityId: null,
    metadata: { to, configured: result.configured, sent: result.sent, reason: result.sent ? undefined : result.error },
    ip: (c.req.header("x-forwarded-for") ?? "").split(",")[0]?.trim() || null,
    correlationId: c.get("correlationId") ?? null,
  });
  return c.json({
    ok: true,
    to,
    configured: result.configured,
    sent: result.sent,
    error: result.sent ? undefined : result.error,
    checkedAt,
  });
});

/**
 * Protected runtime identity report for platform administrators.
 * Shows project references parsed from server-only configuration and a live database probe.
 * Never returns connection strings, keys, passwords or tokens.
 */
platformRoutes.get("/api/platform/diagnostics", platformOnly, async (c) => {
  const auth = c.get("auth")!;
  const env = process.env;
  const identity = assertRuntimeIdentity(env);
  let databaseProbe: { ok: boolean; database?: string; error?: string } = { ok: false };
  try {
    const row = await get<any>(`SELECT current_database() AS database_name`);
    databaseProbe = { ok: true, database: row?.database_name ?? null };
  } catch {
    // SQLite has no current_database(); treat a simple query as the live probe instead.
    try {
      await get<any>(`SELECT 1 AS ok`);
      databaseProbe = { ok: true, database: "sqlite" };
    } catch {
      databaseProbe = { ok: false, error: "Database probe failed" };
    }
  }
  const expectedRef = identity.role === "production" ? KAROBIX_PROJECT_REFS.production : identity.role === "demo" ? KAROBIX_PROJECT_REFS.demo : null;
  const databaseUrl = (env.DATABASE_URL ?? "").trim();
  const dbProjectRef = identity.dbDriver === "postgres" ? projectRefFromDatabaseUrl(databaseUrl) : null;
  const storageProjectRef = identity.supabaseRef;
  const configurationMatches = identity.role === "production" || identity.role === "demo"
    ? identity.projectRef === expectedRef && identity.supabaseRef === expectedRef
    : true;
  await logAudit({
    tenantId: auth.tenantId,
    userId: auth.user.id,
    userName: auth.user.name,
    eventType: "PLATFORM_DIAGNOSTICS_VIEWED",
    entityType: "system",
    entityId: null,
    metadata: { role: identity.role, databaseOk: databaseProbe.ok },
    correlationId: c.get("correlationId") ?? null,
  });
  return c.json({
    ok: true,
    diagnostics: {
      runtimeRole: identity.role,
      expectedProjectRef: expectedRef,
      databaseProjectRef: dbProjectRef,
      storageProjectRef,
      databaseDriver: identity.dbDriver,
      storageDriver: identity.storageDriver,
      configurationMatches,
      secretKeyConfigured: !!((env.SUPABASE_SECRET_KEY ?? "").trim() || (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim()),
      demoMode: demoEnabled(),
      publicDemo: publicDemoInstance(),
      siteOrigin: identity.siteOrigin,
      storageBucket: (env.SUPABASE_STORAGE_BUCKET ?? "").trim() || null,
      mailConfigured: mailConfigured(),
      databaseProbe,
      checkedAt: now(),
    },
  });
});

export default platformRoutes;

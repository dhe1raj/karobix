/**
 * KAROBIX business operations platform tests (isolated SQLite server).
 * Covers: platform owner provisioning + activation, MFA, platform staff roles/permissions,
 * CRM pipeline + reminders + conversion, guided onboarding with activation guard,
 * customer 360, subscriptions/invoices/payment failure handling, support tickets,
 * direct online ordering, online channel mapping, partner webhook idempotency + retry,
 * POS/KOT linkage and tenant isolation.
 *
 * Run: bun test server/tests/business-operations.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac, randomUUID } from "node:crypto";
import { Database } from "bun:sqlite";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { ensureSqlitePlatformAdmin, provisionOwnerViaPlatform } from "./provision-helpers";
import { totp } from "../lib/mfa";

const PORT = 3197;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DB = "data/test-business-operations.db";
const PG_TEST_URL = (process.env.BUSINESS_OPS_TEST_DATABASE_URL ?? "").trim();
const USE_PG = PG_TEST_URL.length > 0;
let pgSql: ReturnType<typeof postgres> | null = null;

async function dbGet<T = any>(query: string, ...params: any[]): Promise<T | undefined> {
  if (USE_PG) {
    let i = 0;
    const text = query.replace(/\?/g, () => `$${++i}`);
    const rows = await pgSql!.unsafe(text, params);
    return rows[0] as T | undefined;
  }
  const db = new Database(TEST_DB, { readonly: true });
  try { return db.query(query).get(...params) as T | undefined; } finally { db.close(); }
}

async function ensureTestPlatformAdmin(email: string, password: string, name: string): Promise<void> {
  if (!USE_PG) { await ensureSqlitePlatformAdmin(TEST_DB, email, password, name); return; }
  const existing = await pgSql!`SELECT id FROM users WHERE lower(email) = ${email.toLowerCase()}`;
  if (existing.length) {
    await pgSql!`UPDATE users SET is_platform_admin = 1, platform_role = 'platform_owner', is_active = 1 WHERE id = ${existing[0].id}`;
    return;
  }
  const hash = await Bun.password.hash(password, { algorithm: "argon2id" });
  await pgSql!`INSERT INTO users (id, email, name, password_hash, is_platform_admin, platform_role, is_active, created_at)
    VALUES (${crypto.randomUUID()}, ${email.toLowerCase()}, ${name}, ${hash}, 1, 'platform_owner', 1, ${new Date().toISOString()})`;
}
const UPLOAD_DIR = join(tmpdir(), `kb-ops-uploads-${Date.now()}`);
const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const ADMIN_PASSWORD = `Test-${randomUUID()}`;
const OWNER_EMAIL = "dasaridheerajdheeraj@gmail.com";
const OWNER_PASSWORD = `Owner-${randomUUID()}-1`;
const SWIGGY_WEBHOOK_SECRET = "test-webhook-secret";
let proc: ReturnType<typeof Bun.spawn>;

class Client {
  cookie = "";
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const m = /onepos_session=([^;]*)/.exec(sc);
      if (m) this.cookie = m[1] ? `onepos_session=${m[1]}` : "";
    }
    const ct = res.headers.get("content-type") ?? "";
    const data: any = ct.includes("json") ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  }
  get(p: string, headers: Record<string, string> = {}) { return this.call("GET", p, undefined, headers); }
  post(p: string, b?: unknown, headers: Record<string, string> = {}) { return this.call("POST", p, b ?? {}, headers); }
  patch(p: string, b?: unknown, headers: Record<string, string> = {}) { return this.call("PATCH", p, b ?? {}, headers); }
  put(p: string, b?: unknown, headers: Record<string, string> = {}) { return this.call("PUT", p, b ?? {}, headers); }
  del(p: string, headers: Record<string, string> = {}) { return this.call("DELETE", p, undefined, headers); }
}

async function waitForServer(url: string) {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${url}/api/health`)).ok) return; } catch {}
    await Bun.sleep(250);
  }
  throw new Error("Business operations test server did not start");
}

async function login(email: string, password: string): Promise<Client> {
  const c = new Client();
  const r = await c.post("/api/auth/login", { email, password });
  expect(r.status).toBe(200);
  return c;
}

function tokenFromResetUrl(url: string): string {
  const m = /\/reset-password\/([a-f0-9]+)/.exec(url);
  if (!m) throw new Error(`No reset token in ${url}`);
  return m[1];
}

async function activateStaffAccount(activationUrl: string, password: string): Promise<void> {
  const token = tokenFromResetUrl(activationUrl);
  const anon = new Client();
  expect((await anon.get(`/api/auth/reset-password/${token}`)).status).toBe(200);
  expect((await anon.post(`/api/auth/reset-password/${token}`, { password })).status).toBe(200);
}

async function postWebhook(channel: string, payload: unknown, signature?: string): Promise<{ status: number; data: any }> {
  const raw = JSON.stringify(payload);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signature !== undefined) headers["x-karobix-signature"] = signature;
  const res = await fetch(`${BASE}/api/webhooks/channels/${channel}`, { method: "POST", headers, body: raw });
  const ct = res.headers.get("content-type") ?? "";
  const data: any = ct.includes("json") ? await res.json() : await res.text();
  return { status: res.status, data };
}
function signWebhook(raw: string): string {
  return createHmac("sha256", SWIGGY_WEBHOOK_SECRET).update(raw).digest("hex");
}

const state: any = {};

beforeAll(async () => {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${TEST_DB}${suffix}`, { force: true });
  if (USE_PG) {
    const u = new URL(PG_TEST_URL);
    if (!["127.0.0.1", "localhost", "::1"].includes(u.hostname)) {
      throw new Error("BUSINESS_OPS_TEST_DATABASE_URL must be a local isolated PostgreSQL database");
    }
    pgSql = postgres(PG_TEST_URL, { max: 2, prepare: false, connect_timeout: 20, idle_timeout: 10, ssl: false });
    await pgSql.unsafe("DROP SCHEMA IF EXISTS public CASCADE");
    await pgSql.unsafe("CREATE SCHEMA public");
  }
  proc = Bun.spawn(["bun", "run", "server/index.ts"], {
    env: {
      ...process.env,
      PORT: String(PORT),
      ...(USE_PG
        ? { DB_DRIVER: "postgres", DATABASE_URL: PG_TEST_URL, ONEPOS_DB: "data/test-business-operations-pg-unused.db" }
        : { DB_DRIVER: "sqlite", ONEPOS_DB: TEST_DB }),
      STORAGE_DRIVER: "local",
      KAROBIX_UPLOAD_DIR: UPLOAD_DIR,
      DEMO_MODE: "false",
      ALLOW_DEMO_RESET: "false",
      NODE_ENV: "test",
      PAYMENT_SECRETS_ENCRYPTION_KEY: SECRET_KEY,
      PUBLIC_SITE_URL: "",
      PUBLIC_LEGAL_NAME: "",
      PUBLIC_CONTACT_EMAIL: "",
      PUBLIC_CONTACT_PHONE: "",
      PUBLIC_CONTACT_ADDRESS: "",
      SMTP_HOST: "",
      SMTP_PASS: "",
      PLATFORM_OWNER_EMAIL: OWNER_EMAIL,
      DIRECT_ORDERING_ENABLED: "true",
      SWIGGY_ENABLED: "true",
      SWIGGY_CLIENT_ID: "test-client-id",
      SWIGGY_CLIENT_SECRET: "test-client-secret",
      SWIGGY_WEBHOOK_SECRET,
      ZOMATO_ENABLED: "false",
      ONDC_ENABLED: "false",
      PUBLIC_ORDER_IP_LIMIT_10MIN: "60",
      PUBLIC_ORDER_IP_LIMIT_DAY: "200",
      WEBSITE_LEAD_RATE_10MIN: "50",
      WEBSITE_LEAD_RATE_DAY: "200",
    },
    stdout: "ignore",
    stderr: "inherit",
  });
  await waitForServer(BASE);
}, 45000);

afterAll(async () => {
  proc?.kill();
  if (pgSql) { try { await pgSql.end({ timeout: 5 }); } catch {} }
  for (const suffix of ["", "-wal", "-shm"]) {
    try { rmSync(`${TEST_DB}${suffix}`, { force: true }); } catch {}
  }
  try { rmSync("data/test-business-operations-pg-unused.db", { force: true }); } catch {}
  try { rmSync(UPLOAD_DIR, { recursive: true, force: true }); } catch {}
});

const stamp = Date.now();
const tag = stamp.toString(36).slice(-5).toUpperCase();

describe("KAROBIX business operations platform (isolated database)", () => {
  test("setup: platform owner account exists with global role and activates through a single-use link", async () => {
    state.adminEmail = `platform.ops.${stamp}@qa.onepos.test`;
    await ensureTestPlatformAdmin(state.adminEmail, ADMIN_PASSWORD, "Ops Platform Admin");
    state.admin = await login(state.adminEmail, ADMIN_PASSWORD);
    expect((await state.admin.get("/api/auth/me")).data.isPlatformAdmin).toBe(true);

    // The initial Platform Owner account was provisioned by startup seeding, with no reusable password.
    const row = await dbGet<any>("SELECT id, email, is_platform_admin, platform_role, is_active, mfa_enabled FROM users WHERE lower(email) = ?", OWNER_EMAIL);
    expect(row).toBeTruthy();
    expect(Number(row.is_platform_admin)).toBe(1);
    expect(row.platform_role).toBe("platform_owner");
    expect(Number(row.is_active)).toBe(1);
    expect(Number(row.mfa_enabled)).toBe(0);
    state.seededOwnerId = row.id;

    // No known password works before activation.
    expect((await new Client().post("/api/auth/login", { email: OWNER_EMAIL, password: "Demo@1234" })).status).toBe(401);
    expect((await new Client().post("/api/auth/login", { email: OWNER_EMAIL, password: ADMIN_PASSWORD })).status).toBe(401);

    // A Platform Owner can re-issue a secure single-use activation link; it is never returned to non-platform users.
    const users = await state.admin.get("/api/platform/users");
    expect(users.status).toBe(200);
    const staffRow = users.data.platformStaff.find((s: any) => s.email === OWNER_EMAIL);
    expect(staffRow.platformRole).toBe("platform_owner");
    const act = await state.admin.post(`/api/platform/users/${row.id}/activation`);
    expect(act.status).toBe(200);
    expect(act.data.activation.emailConfigured).toBe(false);
    expect(act.data.activation.emailSent).toBe(false);
    expect(act.data.activation.activationUrl).toContain("/reset-password/");

    await activateStaffAccount(act.data.activation.activationUrl, OWNER_PASSWORD);
    // Single use: the same link cannot set the password again.
    expect((await new Client().post(`/api/auth/reset-password/${tokenFromResetUrl(act.data.activation.activationUrl)}`, { password: "Another@12345" })).status).toBe(409);

    state.owner = await login(OWNER_EMAIL, OWNER_PASSWORD);
    const me = await state.owner.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.data.isPlatformAdmin).toBe(true);
    expect(me.data.platformRole).toBe("platform_owner");
    expect(me.data.permissions).toContain("platform.users");
    expect(me.data.permissions).toContain("platform.settings");
    expect(me.data.permissions).toContain("platform.billing");
    expect(me.data.tenant).toBeNull();
    // Platform staff cannot use restaurant business APIs.
    expect((await state.owner.get("/api/customers")).status).toBe(403);
    expect((await state.owner.get("/api/online-orders")).status).toBe(403);
  }, 60000);

  test("MFA: TOTP setup, challenge on login, replay protection and disable", async () => {
    const c = state.owner;
    const setup = await c.post("/api/auth/mfa/setup");
    expect(setup.status).toBe(200);
    expect(setup.data.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(setup.data.otpauthUri).toStartWith("otpauth://totp/");
    const secret = setup.data.secret;

    const wrongEnable = await c.post("/api/auth/mfa/enable", { code: "000000" });
    expect(wrongEnable.status).toBe(400);
    const enable = await c.post("/api/auth/mfa/enable", { code: totp(secret) });
    expect(enable.status).toBe(200);
    expect(enable.data.mfaEnabled).toBe(true);
    expect((await c.get("/api/auth/me")).data.mfaEnabled).toBe(true);

    // Password alone no longer creates a session.
    const pending = new Client();
    const first = await pending.post("/api/auth/login", { email: OWNER_EMAIL, password: OWNER_PASSWORD });
    expect(first.status).toBe(200);
    expect(first.data.mfaRequired).toBe(true);
    expect(first.data.challengeToken).toBeTruthy();
    expect(pending.cookie).toBe("");
    expect((await pending.get("/api/auth/me")).status).toBe(401);

    // Wrong code is rejected and the challenge stays open.
    expect((await pending.post("/api/auth/mfa/verify", { challengeToken: first.data.challengeToken, code: "123456" === totp(secret) ? "654321" : "123456" })).status).toBe(401);
    const verified = await pending.post("/api/auth/mfa/verify", { challengeToken: first.data.challengeToken, code: totp(secret) });
    expect(verified.status).toBe(200);
    expect(verified.data.user.email).toBe(OWNER_EMAIL);
    expect((await pending.get("/api/auth/me")).status).toBe(200);

    // Replaying the same challenge is rejected.
    const replay = new Client().post("/api/auth/mfa/verify", { challengeToken: first.data.challengeToken, code: totp(secret) });
    expect((await replay).status).toBe(401);

    // Disable requires the password and a valid code.
    expect((await pending.post("/api/auth/mfa/disable", { password: "wrong-password", code: totp(secret) })).status).toBe(400);
    expect((await pending.post("/api/auth/mfa/disable", { password: OWNER_PASSWORD, code: totp(secret) })).status).toBe(200);
    state.owner = await login(OWNER_EMAIL, OWNER_PASSWORD);
    expect((await state.owner.get("/api/auth/me")).data.mfaEnabled).toBe(false);
  }, 30000);

  test("platform staff roles: sales can work leads and customers but cannot manage staff, billing or settings", async () => {
    const create = await state.owner.post("/api/platform/users", { name: "Sales Person", email: `sales.${stamp}@qa.onepos.test`, platformRole: "sales" });
    expect(create.status).toBe(201);
    expect(create.data.activation.emailSent).toBe(false);
    state.salesId = create.data.user.id;

    // Validation and duplicate guards.
    expect((await state.owner.post("/api/platform/users", { name: "Bad Role", email: `bad.${stamp}@qa.onepos.test`, platformRole: "superuser" })).status).toBe(400);
    expect((await state.owner.post("/api/platform/users", { name: "Dup", email: `sales.${stamp}@qa.onepos.test`, platformRole: "sales" })).status).toBe(409);

    await activateStaffAccount(create.data.activation.activationUrl, ADMIN_PASSWORD);
    state.sales = await login(`sales.${stamp}@qa.onepos.test`, ADMIN_PASSWORD);
    const me = await state.sales.get("/api/auth/me");
    expect(me.data.platformRole).toBe("sales");
    expect(me.data.permissions).toContain("platform.leads");
    expect(me.data.permissions).not.toContain("platform.billing");
    expect(me.data.permissions).not.toContain("platform.users");

    expect((await state.sales.get("/api/platform/leads")).status).toBe(200);
    expect((await state.sales.get("/api/platform/customers")).status).toBe(200);
    expect((await state.sales.get("/api/platform/settings")).status).toBe(403);
    expect((await state.sales.get("/api/platform/staff")).status).toBe(200);
    expect((await state.sales.get("/api/platform/users")).status).toBe(403);
    expect((await state.sales.get("/api/platform/billing/summary")).status).toBe(403);
    expect((await state.sales.get("/api/platform/audit")).status).toBe(403);
    expect((await state.sales.post("/api/platform/users", { name: "Nope", email: `nope.${stamp}@qa.onepos.test`, platformRole: "support" })).status).toBe(403);
    expect((await state.sales.put("/api/platform/settings", { platformName: "X" })).status).toBe(403);
    // Sales cannot grant itself a higher role.
    expect((await state.sales.patch(`/api/platform/users/${state.salesId}`, { platformRole: "platform_owner" })).status).toBe(403);

    // A Platform Owner cannot lock themselves out or remove the last owner.
    const ownerMe = await state.owner.get("/api/auth/me");
    expect((await state.owner.patch(`/api/platform/users/${ownerMe.data.user.id}`, { isActive: false })).status).toBe(400);
    expect((await state.owner.patch(`/api/platform/users/${ownerMe.data.user.id}`, { platformRole: "support" })).status).toBe(400);
    // Creating another owner is allowed for an owner only.
    const secondOwner = await state.owner.post("/api/platform/users", { name: "Second Owner", email: `owner2.${stamp}@qa.onepos.test`, platformRole: "platform_owner" });
    expect(secondOwner.status).toBe(201);
    expect((await state.owner.patch(`/api/platform/users/${secondOwner.data.user.id}`, { isActive: false })).status).toBe(200);
    // A restaurant user can never call platform routes.
    const ownerProv = await provisionOwnerViaPlatform(BASE, {
      ownerName: "Second Restaurant Owner", ownerEmail: `second.owner.${stamp}@qa.onepos.test`, password: ADMIN_PASSWORD,
      businessName: `Second QA Kitchen ${tag}`, addressLine1: "4 Park Road", city: "Hyderabad", state: "Telangana", stateCode: "36", pincode: "500002",
      branchName: "Second Main", branchCode: "SMA", initialMenu: "Starters, Veg Soup, 90, 5, yes", planCode: "starter",
    }, state.owner.cookie);
    state.owner2 = new Client();
    state.owner2.cookie = ownerProv.cookie;
    state.tenant2 = ownerProv;
    expect((await state.owner2.get("/api/platform/customers")).status).toBe(403);
    expect((await state.owner2.get("/api/platform/leads")).status).toBe(403);
  }, 60000);

  test("CRM: website enquiry, manual lead, duplicate detection, pipeline, reminder, assignment and conversion", async () => {
    // Public website enquiry flows into the CRM pipeline.
    const anon = new Client();
    const websiteLead = await anon.post("/api/public/enquiries", {
      name: "Website Lead", businessName: `Website Kitchen ${tag}`, phone: "9876501111", email: `web.${stamp}@qa.onepos.test`,
      businessType: "Restaurant", branchCount: 2, message: "We need billing, KOT and online orders for two outlets.", sourcePage: "/contact",
    });
    expect(websiteLead.status).toBe(201);
    const list = await state.sales.get(`/api/platform/leads?q=${encodeURIComponent(websiteLead.data.reference)}`);
    expect(list.status).toBe(200);
    const webRow = list.data.items.find((i: any) => i.reference === websiteLead.data.reference);
    expect(webRow.crm_stage).toBe("NEW");
    expect(webRow.lead_source).toBe("WEBSITE_CONTACT");
    expect(list.data.stageCounts.NEW).toBeGreaterThanOrEqual(1);

    // Manual lead with duplicate detection.
    const future = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const manualBody = {
      businessName: `Lead Kitchen ${tag}`, contactName: "Asha Owner", phone: "9876502222", email: `lead.owner.${stamp}@qa.onepos.test`,
      location: "Hyderabad", branchCount: 2, leadSource: "REFERRAL", interestedPlan: "growth", assignedTo: state.salesId,
      nextFollowUpAt: future, notes: "Referred by an existing customer.",
    };
    const created = await state.sales.post("/api/platform/leads", manualBody);
    expect(created.status).toBe(201);
    expect(created.data.duplicate).toBe(false);
    expect(created.data.lead.crm_stage).toBe("NEW");
    expect(created.data.lead.assigned_to).toBe(state.salesId);
    expect(created.data.lead.next_follow_up_at).toBeTruthy();
    state.leadId = created.data.lead.id;

    const dup = await state.sales.post("/api/platform/leads", manualBody);
    expect(dup.status).toBe(200);
    expect(dup.data.duplicate).toBe(true);
    expect(dup.data.lead.id).toBe(state.leadId);
    const forced = await state.sales.post("/api/platform/leads", { ...manualBody, force: true, email: `lead2.owner.${stamp}@qa.onepos.test`, contactName: "Second Contact" });
    expect(forced.status).toBe(201);
    expect((await state.sales.post("/api/platform/leads", { businessName: "", contactName: "X", phone: "1", email: "bad" })).status).toBe(400);

    // Pipeline progression.
    const toDemo = await state.sales.patch(`/api/platform/leads/${state.leadId}`, { crmStage: "DEMO" });
    expect(toDemo.status).toBe(200);
    expect(toDemo.data.lead.crm_stage).toBe("DEMO");
    expect(toDemo.data.lead.status).toBe("QUALIFIED");
    expect((await state.sales.patch(`/api/platform/leads/${state.leadId}`, { crmStage: "CONVERTED" })).status).toBe(400);
    expect((await state.sales.patch(`/api/platform/leads/${state.leadId}`, { crmStage: "BOGUS" })).status).toBe(400);
    expect((await state.sales.patch(`/api/platform/leads/${state.leadId}`, { crmStage: "PROPOSAL" })).status).toBe(200);
    expect((await state.sales.patch(`/api/platform/leads/${state.leadId}`, { crmStage: "NEGOTIATION" })).status).toBe(200);

    // Activity + follow-up reminder.
    const activity = await state.sales.post(`/api/platform/leads/${state.leadId}/activities`, {
      kind: "CALL", summary: "Demo completed", details: "Owner liked inventory and KOT.", dueAt: new Date(Date.now() - 3600000).toISOString(), assignedTo: state.salesId,
    });
    expect(activity.status).toBe(201);
    const detail = await state.sales.get(`/api/platform/leads/${state.leadId}`);
    expect(detail.status).toBe(200);
    expect(detail.data.lead.assigned_to).toBe(state.salesId);
    expect(detail.data.activities.length).toBeGreaterThanOrEqual(4);
    const assignedList = await state.sales.get("/api/platform/leads?q=9876502222");
    expect(assignedList.data.items.find((i: any) => i.id === state.leadId).assigned_to_name).toBe("Sales Person");
    expect(detail.data.reminders.length).toBeGreaterThanOrEqual(1);
    const pendingReminder = detail.data.reminders.find((r: any) => r.status === "PENDING");
    expect(pendingReminder).toBeTruthy();
    // Overdue filter finds the lead after the reminder due time passed.
    const overdue = await state.sales.get("/api/platform/leads?followUp=overdue");
    expect(overdue.status).toBe(200);
    expect(overdue.data.items.some((i: any) => i.id === state.leadId)).toBe(true);
    const done = await state.sales.post(`/api/platform/crm/reminders/${pendingReminder.id}/complete`);
    expect(done.status).toBe(200);
    expect(done.data.reminder.status).toBe("DONE");
    expect((await state.sales.post(`/api/platform/crm/reminders/${pendingReminder.id}/complete`)).status).toBe(409);

    // Conversion creates the onboarding case with all lead information.
    const convert = await state.sales.post(`/api/platform/leads/${state.leadId}/convert`, { ownerName: "Asha Owner", city: "Hyderabad", state: "Telangana", stateCode: "36" });
    expect(convert.status).toBe(201);
    expect(convert.data.onboardingCase.case.lead_id).toBe(state.leadId);
    expect(convert.data.onboardingCase.case.business_name).toBe(`Lead Kitchen ${tag}`);
    expect(convert.data.onboardingCase.case.owner_email).toBe(manualBody.email);
    expect(convert.data.onboardingCase.case.plan_code).toBe("growth");
    expect(convert.data.onboardingCase.case.branch_count).toBe(2);
    expect(convert.data.onboardingCase.case.phone).toBe("9876502222");
    expect(convert.data.lead.crm_stage).toBe("CONVERTED");
    expect(convert.data.lead.status).toBe("CLOSED");
    state.caseId = convert.data.onboardingCase.case.id;
    // Idempotent: no duplicate case for the same lead.
    const again = await state.sales.post(`/api/platform/leads/${state.leadId}/convert`, {});
    expect(again.status).toBe(200);
    expect(again.data.existing).toBe(true);
    expect(again.data.onboardingCase.case.id).toBe(state.caseId);
    const lost = await state.sales.patch(`/api/platform/leads/${forced.data.lead.id}`, { crmStage: "LOST" });
    expect(lost.status).toBe(200);
    expect(lost.data.lead.status).toBe("CLOSED");
    // Lost leads cannot be converted.
    expect((await state.sales.post(`/api/platform/leads/${forced.data.lead.id}/convert`, {})).status).toBe(409);

    const report = await state.sales.get("/api/platform/crm/report");
    expect(report.status).toBe(200);
    expect(report.data.report.total).toBeGreaterThanOrEqual(2);
    expect(report.data.report.converted).toBeGreaterThanOrEqual(1);
    expect(report.data.report.byAssignee.some((a: any) => a.name === "Sales Person")).toBe(true);
    expect(report.data.report.bySource.some((s: any) => s.source === "REFERRAL")).toBe(true);
  }, 60000);

  test("guided onboarding: tenant + owner + outlet provisioning, configuration, step guards and activation", async () => {
    const detail0 = await state.owner.get(`/api/platform/onboarding/${state.caseId}`);
    expect(detail0.status).toBe(200);
    expect(detail0.data.onboardingCase.steps.length).toBe(13);
    expect(detail0.data.onboardingCase.progress.readyForGoLive).toBe(false);
    // Cannot activate or complete later steps before the restaurant account exists.
    expect((await state.owner.post(`/api/platform/onboarding/${state.caseId}/activate`)).status).toBe(409);
    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/MENU`, { status: "DONE" })).status).toBe(409);
    // Auto-managed steps cannot be flipped by hand.
    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/CUSTOMER_CREATED`, { status: "PENDING" })).status).toBe(409);
    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/GO_LIVE`, { status: "DONE" })).status).toBe(400);

    // Provision from the case. Starter menu seeds real menu items for the tenant.
    const provision = await state.owner.post(`/api/platform/onboarding/${state.caseId}/provision`, {
      branchName: "Main Outlet", branchCode: "MAIN", addressLine1: "12 MG Road", city: "Hyderabad", state: "Telangana", stateCode: "36", pincode: "500001",
      initialMenu: "Starters, Paneer Tikka, 280, 5, yes\nStarters, Veg Spring Roll, 120, 5, yes",
    });
    expect(provision.status).toBe(201);
    state.tenantId = provision.data.provision.tenantId;
    state.branchId = provision.data.provision.branchId;
    state.inviteUrl = provision.data.provision.invitation.inviteUrl;
    expect(provision.data.case.case.tenant_id).toBe(state.tenantId);
    const stepStatus = (key: string) => provision.data.case.steps.find((s: any) => s.key === key).status;
    expect(stepStatus("RESTAURANT_CREATED")).toBe("DONE");
    expect(stepStatus("OWNER_CREATED")).toBe("DONE");
    expect(stepStatus("OUTLET_SETUP")).toBe("DONE");
    expect(stepStatus("MENU")).toBe("IN_PROGRESS");
    expect(provision.data.case.progress.missingRequired).toEqual(["CONFIGURATION", "MENU", "KITCHEN_KOT", "EMPLOYEES", "TESTING"]);
    // Duplicate provisioning is blocked.
    expect((await state.owner.post(`/api/platform/onboarding/${state.caseId}/provision`, {})).status).toBe(409);
    // The new restaurant is not active yet.
    const tenantRow = await dbGet<any>("SELECT status FROM tenants WHERE id = ?", state.tenantId);
    expect(tenantRow.status).toBe("trial");
    expect((await state.owner.post(`/api/platform/onboarding/${state.caseId}/activate`)).status).toBe(409);
    const incomplete = await state.owner.post(`/api/platform/onboarding/${state.caseId}/activate`);
    expect(incomplete.data.code).toBe("ONBOARDING_INCOMPLETE");

    // Configuration writes real business profile and outlet hours.
    const config = await state.owner.patch(`/api/platform/onboarding/${state.caseId}/configuration`, {
      phone: "9000000001", legal_name: `Lead Kitchen ${tag} Pvt Ltd`, city: "Hyderabad", pincode: "500001",
      open_time: "09:30", close_time: "23:30", serviceChargeEnabled: false, invoice_prefix: "LK",
    });
    expect(config.status).toBe(200);
    expect(config.data.onboardingCase.outlets[0].open_time).toBe("09:30");
    expect(config.data.onboardingCase.outlets[0].close_time).toBe("23:30");
    expect(config.data.onboardingCase.tenant.phone).toBe("9000000001");
    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/configuration`, { open_time: "25:99" })).status).toBe(400);

    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/CONFIGURATION`, { status: "DONE" })).status).toBe(200);
    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/MENU`, { status: "DONE" })).status).toBe(200);
    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/KITCHEN_KOT`, { status: "DONE" })).status).toBe(200);
    // Testing step requires explicit confirmation.
    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/TESTING`, { status: "DONE" })).status).toBe(400);
    expect((await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/TESTING`, { status: "DONE", confirmedTestOrder: true })).status).toBe(200);

    // The owner accepts the invitation and sets their own password.
    const token = /\/invite\/([A-Za-z0-9_-]+)/.exec(state.inviteUrl)![1];
    const ownerClient = new Client();
    const tenantPassword = `Tenant-${randomUUID()}-1`;
    const accept = await ownerClient.post(`/api/invitations/${token}/accept`, { password: tenantPassword, name: "Asha Owner" });
    expect(accept.status).toBe(201);
    state.leadOwner = ownerClient;
    state.leadOwnerPassword = tenantPassword;
    const ownerMe = await ownerClient.get("/api/auth/me");
    expect(ownerMe.data.tenant.id).toBe(state.tenantId);
    expect(ownerMe.data.tenant.status).toBe("trial");
    expect(ownerMe.data.role.code).toBe("owner");

    // Once the owner is active, the employees step needs at least one staff invitation.
    const noStaff = await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/EMPLOYEES`, { status: "DONE" });
    expect(noStaff.status).toBe(409);
    expect(noStaff.data.code).toBe("EMPLOYEES_EMPTY");
    // Owner invites a staff member; then the employees step can be completed.
    const staff = await ownerClient.post("/api/employees", { name: "Ravi Steward", roleCode: "waiter", email: `staff.${stamp}@qa.onepos.test`, phone: "9000000002" });
    expect(staff.status).toBe(201);
    const invite = await ownerClient.post(`/api/employees/${staff.data.id}/invite`);
    expect(invite.status).toBe(201);
    const empStep = await state.owner.patch(`/api/platform/onboarding/${state.caseId}/steps/EMPLOYEES`, { status: "DONE" });
    expect(empStep.status).toBe(200);
    expect(empStep.data.onboardingCase.progress.readyForGoLive).toBe(true);
    expect(empStep.data.onboardingCase.case.status).toBe("READY_FOR_GO_LIVE");

    // Go live activates the tenant and completes onboarding.
    const activated = await state.owner.post(`/api/platform/onboarding/${state.caseId}/activate`);
    expect(activated.status).toBe(200);
    expect(activated.data.onboardingCase.case.status).toBe("ACTIVE");
    expect(activated.data.onboardingCase.tenant.status).toBe("active");
    expect(activated.data.onboardingCase.tenant.onboarding_complete).toBe(true);
    expect(activated.data.onboardingCase.steps.find((s: any) => s.key === "GO_LIVE").status).toBe("DONE");
    expect((await ownerClient.get("/api/auth/me")).data.tenant.status).toBe("active");
    expect((await ownerClient.get("/api/auth/me")).data.tenant.onboarding_complete).toBe(1);
    // Activation is idempotent.
    expect((await state.owner.post(`/api/platform/onboarding/${state.caseId}/activate`)).status).toBe(200);

    // A second case without an activated owner cannot go live; menu and testing guards are enforced.
    const case2 = await state.owner.post("/api/platform/onboarding", {
      businessName: `Second Onboard ${tag}`, ownerName: "Second Onboard Owner", ownerEmail: `onboard2.${stamp}@qa.onepos.test`,
      phone: "9000000003", city: "Warangal", planCode: "starter",
    });
    expect(case2.status).toBe(201);
    // Duplicate open case for the same owner email is blocked.
    expect((await state.owner.post("/api/platform/onboarding", { businessName: "Dup", ownerName: "Second Onboard Owner", ownerEmail: `onboard2.${stamp}@qa.onepos.test` })).status).toBe(409);
    state.case2Id = case2.data.onboardingCase.case.id;
    expect((await state.owner.post(`/api/platform/onboarding/${state.case2Id}/provision`, { initialMenu: "Starters, Veg Soup, 90, 5, yes" })).status).toBe(201);
    for (const key of ["CONFIGURATION", "MENU", "KITCHEN_KOT", "EMPLOYEES", "TESTING"]) {
      const r = await state.owner.patch(`/api/platform/onboarding/${state.case2Id}/steps/${key}`, key === "TESTING" ? { status: "DONE", confirmedTestOrder: true } : { status: "DONE" });
      expect(r.status).toBe(200);
    }
    const noOwner = await state.owner.post(`/api/platform/onboarding/${state.case2Id}/activate`);
    expect(noOwner.status).toBe(409);
    expect(noOwner.data.code).toBe("OWNER_NOT_ACTIVATED");
    expect((await state.owner.post(`/api/platform/onboarding/${state.case2Id}/cancel`, { reason: "Owner deferred" })).status).toBe(200);

    // A case without any menu items cannot complete the menu step.
    const case3 = await state.owner.post("/api/platform/onboarding", { businessName: `Empty Menu ${tag}`, ownerName: "Empty Menu Owner", ownerEmail: `onboard3.${stamp}@qa.onepos.test` });
    expect(case3.status).toBe(201);
    expect((await state.owner.post(`/api/platform/onboarding/${case3.data.onboardingCase.case.id}/provision`, {})).status).toBe(201);
    const menuEmpty = await state.owner.patch(`/api/platform/onboarding/${case3.data.onboardingCase.case.id}/steps/MENU`, { status: "DONE" });
    expect(menuEmpty.status).toBe(409);
    expect(menuEmpty.data.code).toBe("MENU_EMPTY");
    expect((await state.owner.post(`/api/platform/onboarding/${case3.data.onboardingCase.case.id}/cancel`, {})).status).toBe(200);

    const cases = await state.owner.get("/api/platform/onboarding?limit=20");
    expect(cases.status).toBe(200);
    expect(cases.data.items.some((c: any) => c.id === state.caseId && c.status === "ACTIVE")).toBe(true);
  }, 90000);

  test("SaaS customer management: 360 view, restaurant end-customers stay separate, suspension and reactivation", async () => {
    const list = await state.sales.get(`/api/platform/customers?q=${encodeURIComponent("Lead Kitchen")}`);
    expect(list.status).toBe(200);
    const row = list.data.items.find((c: any) => c.id === state.tenantId);
    expect(row).toBeTruthy();
    expect(row.status).toBe("active");
    expect(row.owner_email).toBe(`lead.owner.${stamp}@qa.onepos.test`);
    expect(row.plan_code).toBe("growth");
    expect(row.outlets).toBe(1);
    expect(row.onboarding_case_status).toBe("ACTIVE");
    const allCustomers = await state.sales.get("/api/platform/customers?limit=100");
    expect(allCustomers.status).toBe(200);
    expect(allCustomers.data.items.some((c: any) => c.id === state.tenant2.tenantId)).toBe(true);
    expect((await state.sales.get("/api/platform/customers?plan=pro")).data.items.every((c: any) => c.plan_code === "pro")).toBe(true);

    const detail = await state.sales.get(`/api/platform/customers/${state.tenantId}`);
    expect(detail.status).toBe(200);
    const customer = detail.data.customer;
    expect(customer.profile.trade_name).toBe(`Lead Kitchen ${tag}`);
    expect(customer.branches.length).toBe(1);
    expect(customer.users.some((u: any) => u.email === `lead.owner.${stamp}@qa.onepos.test` && String(u.role_codes).includes("owner"))).toBe(true);
    expect(customer.subscription).toBeTruthy();
    expect(customer.onboardingCase.case.id).toBe(state.caseId);
    expect(customer.channels.length).toBe(4);
    expect(customer.activity.length).toBeGreaterThanOrEqual(3);
    expect(customer.restaurantEndCustomers).toBe(0);

    // Restaurant end-customers are tenant-owned and do not appear in KAROBIX's SaaS customer directory.
    const endCustomer = await state.leadOwner.post("/api/customers", { name: "Walk-in Guest", phone: "9876543210" });
    expect(endCustomer.status).toBe(201);
    const after = await state.sales.get(`/api/platform/customers/${state.tenantId}`);
    expect(after.data.customer.restaurantEndCustomers).toBe(1);
    const endList = await state.leadOwner.get("/api/customers");
    expect(endList.status).toBe(200);
    expect(endList.data.items.some((c: any) => c.name === "Walk-in Guest")).toBe(true);
    // The platform sales user cannot read any restaurant's end-customer list.
    expect((await state.sales.get("/api/customers")).status).toBe(403);

    // Suspension cuts sessions and blocks login until reactivation.
    const suspend = await state.sales.post(`/api/platform/customers/${state.tenantId}/suspend`, { reason: "Test suspension" });
    expect(suspend.status).toBe(200);
    expect((await new Client().post("/api/auth/login", { email: `lead.owner.${stamp}@qa.onepos.test`, password: state.leadOwnerPassword })).status).toBe(403);
    const reactivate = await state.sales.post(`/api/platform/customers/${state.tenantId}/reactivate`);
    expect(reactivate.status).toBe(200);
  }, 60000);

  test("subscriptions and billing: plan change, renewal invoice, failed payment, suspension and payment recording", async () => {
    const before = await state.owner.get(`/api/platform/subscriptions/${state.tenantId}`);
    expect(before.status).toBe(200);
    expect(before.data.subscription.status).toBe("trialing");
    expect(before.data.subscription.plan_code).toBe("growth");

    // Change to annual billing and issue the invoice.
    const change = await state.owner.post(`/api/platform/subscriptions/${state.tenantId}/change-plan`, { planCode: "growth", billingPeriod: "yearly", issueInvoice: true });
    expect(change.status).toBe(200);
    expect(change.data.subscription.billing_period).toBe("yearly");
    expect(change.data.invoice).toBeTruthy();
    expect(change.data.invoice.billing_period).toBe("yearly");
    expect(change.data.invoice.total_paise).toBe(999000);
    expect(change.data.invoice.status).toBe("ISSUED");
    const firstInvoiceId = change.data.invoice.id;
    // Same plan and period is rejected.
    expect((await state.owner.post(`/api/platform/subscriptions/${state.tenantId}/change-plan`, { planCode: "growth", billingPeriod: "yearly" })).status).toBe(409);

    // Renewal invoice, failed payment, then successful payment.
    const renew1 = await state.owner.post(`/api/platform/subscriptions/${state.tenantId}/renew`, {});
    expect(renew1.status).toBe(201);
    const invoice2 = renew1.data.invoice;
    expect(invoice2.plan_code).toBe("growth");
    expect(invoice2.total_paise).toBe(999000);

    const failedPay = await state.owner.post(`/api/platform/saas-invoices/${invoice2.id}/payments`, { method: "UPI", status: "FAILED", failureReason: "Insufficient funds" });
    expect(failedPay.status).toBe(201);
    expect(failedPay.data.invoice.status).toBe("ISSUED");
    expect(failedPay.data.subscription.status).toBe("past_due");

    const mismatch = await state.owner.post(`/api/platform/saas-invoices/${invoice2.id}/payments`, { method: "BANK", amountPaise: 100 });
    expect(mismatch.status).toBe(400);
    const paid = await state.owner.post(`/api/platform/saas-invoices/${invoice2.id}/payments`, { method: "BANK", reference: "NEFT-0001", amountPaise: invoice2.total_paise });
    expect(paid.status).toBe(201);
    expect(paid.data.invoice.status).toBe("PAID");
    expect(paid.data.payment.status).toBe("SUCCESS");
    expect(paid.data.subscription.status).toBe("active");
    expect(paid.data.subscription.renews_at).toBe(invoice2.period_end);
    expect((await state.owner.post(`/api/platform/saas-invoices/${invoice2.id}/payments`, { method: "CASH" })).status).toBe(409);

    // Void an unpaid invoice; payments on void invoices are rejected.
    const renew2 = await state.owner.post(`/api/platform/subscriptions/${state.tenantId}/renew`, {});
    expect(renew2.status).toBe(201);
    const voided = await state.owner.post(`/api/platform/saas-invoices/${renew2.data.invoice.id}/void`, { reason: "Issued by mistake" });
    expect(voided.status).toBe(200);
    expect(voided.data.invoice.status).toBe("VOID");
    expect((await state.owner.post(`/api/platform/saas-invoices/${renew2.data.invoice.id}/payments`, { method: "CASH" })).status).toBe(409);

    // Failed payment handling with suspension, then reactivation.
    const renew3 = await state.owner.post(`/api/platform/subscriptions/${state.tenantId}/renew`, {});
    expect(renew3.status).toBe(201);
    const pastDue = await state.owner.post(`/api/platform/subscriptions/${state.tenantId}/payment-failed`, { invoiceId: renew3.data.invoice.id, reason: "NEFT returned", suspendTenant: true });
    expect(pastDue.status).toBe(200);
    expect(pastDue.data.subscription.status).toBe("past_due");
    expect(pastDue.data.tenantStatus).toBe("suspended");
    expect((await new Client().post("/api/auth/login", { email: `lead.owner.${stamp}@qa.onepos.test`, password: state.leadOwnerPassword })).status).toBe(403);
    expect((await state.sales.post(`/api/platform/customers/${state.tenantId}/reactivate`)).status).toBe(200);
    state.leadOwner = await login(`lead.owner.${stamp}@qa.onepos.test`, state.leadOwnerPassword);
    expect((await state.leadOwner.get("/api/auth/me")).data.tenant.status).toBe("active");
    // Settling the overdue invoice clears past_due and returns the subscription to active.
    const recovered = await state.owner.post(`/api/platform/saas-invoices/${renew3.data.invoice.id}/payments`, { method: "UPI", reference: "UPI-RECOVER-1", amountPaise: renew3.data.invoice.total_paise });
    expect(recovered.status).toBe(201);
    expect(recovered.data.invoice.status).toBe("PAID");
    expect(recovered.data.subscription.status).toBe("active");

    const summary = await state.owner.get("/api/platform/billing/summary");
    expect(summary.status).toBe(200);
    expect(summary.data.summary.counts.active).toBeGreaterThanOrEqual(1);
    expect(summary.data.summary.mrrPaise).toBeGreaterThanOrEqual(0);
    const invoices = await state.owner.get(`/api/platform/saas-invoices?tenantId=${state.tenantId}`);
    expect(invoices.status).toBe(200);
    expect(invoices.data.invoices.some((i: any) => i.status === "PAID")).toBe(true);
    expect(invoices.data.invoices.some((i: any) => i.id === firstInvoiceId)).toBe(true);

    // Plans are editable by the platform owner only.
    const plans = await state.owner.get("/api/platform/plans");
    expect(plans.data.plans.length).toBeGreaterThanOrEqual(3);
    const patchPlan = await state.owner.patch("/api/platform/plans/pro", { description: "Multi-outlet chains with consolidated reporting and priority support." });
    expect(patchPlan.status).toBe(200);
    expect((await state.owner.patch("/api/platform/plans/pro", { pricePaise: -5 })).status).toBe(400);
    expect((await state.sales.patch("/api/platform/plans/pro", { pricePaise: 100 })).status).toBe(403);
  }, 60000);

  test("customer support: ticket lifecycle, internal notes, assignment and resolution", async () => {
    const created = await state.leadOwner.post("/api/support/tickets", {
      subject: "Printer not printing KOT", description: "The kitchen printer stopped printing tickets after the power cut.", category: "PRINTER", priority: "HIGH",
    });
    expect(created.status).toBe(201);
    const ticket = created.data.ticket;
    expect(ticket.status).toBe("OPEN");
    expect(ticket.messages.length).toBe(1);
    expect(ticket.messages[0].author_type).toBe("CUSTOMER");
    state.ticketId = ticket.id;
    expect((await state.leadOwner.post("/api/support/tickets", { subject: "x", description: "short" })).status).toBe(400);

    const tenantList = await state.leadOwner.get("/api/support/tickets");
    expect(tenantList.status).toBe(200);
    expect(tenantList.data.items.some((t: any) => t.id === state.ticketId)).toBe(true);

    const desk = await state.sales.get("/api/platform/support/tickets");
    expect(desk.status).toBe(403);
    const platformList = await state.owner.get("/api/platform/support/tickets?status=OPEN");
    expect(platformList.status).toBe(200);
    const deskTicket = platformList.data.items.find((t: any) => t.id === state.ticketId);
    expect(deskTicket.tenant_name).toBe(`Lead Kitchen ${tag}`);

    const reply = await state.owner.post(`/api/platform/support/tickets/${state.ticketId}/messages`, { body: "Please restart the printer and share the device code.", isInternal: false });
    expect(reply.status).toBe(201);
    expect(reply.data.ticket.status).toBe("IN_PROGRESS");
    const internal = await state.owner.post(`/api/platform/support/tickets/${state.ticketId}/messages`, { body: "Internal: known driver issue on device batch 7.", isInternal: true });
    expect(internal.status).toBe(201);

    const tenantView = await state.leadOwner.get(`/api/support/tickets/${state.ticketId}`);
    expect(tenantView.status).toBe(200);
    expect(tenantView.data.ticket.messages.length).toBe(2);
    expect(tenantView.data.ticket.messages.some((m: any) => String(m.body).includes("Internal:"))).toBe(false);

    const ownerMe = await state.owner.get("/api/auth/me");
    const updated = await state.owner.patch(`/api/platform/support/tickets/${state.ticketId}`, { assignedTo: ownerMe.data.user.id, priority: "URGENT", status: "WAITING_CUSTOMER" });
    expect(updated.status).toBe(200);
    expect(updated.data.ticket.assigned_to_name).toBe("Platform Owner");
    expect(updated.data.ticket.priority).toBe("URGENT");

    const replyCustomer = await state.leadOwner.post(`/api/support/tickets/${state.ticketId}/messages`, { message: "Restarted. It works now, thank you." });
    expect(replyCustomer.status).toBe(201);
    expect(replyCustomer.data.ticket.status).toBe("OPEN");

    const resolved = await state.owner.patch(`/api/platform/support/tickets/${state.ticketId}`, { status: "RESOLVED", resolutionSummary: "Printer restarted successfully." });
    expect(resolved.status).toBe(200);
    expect(resolved.data.ticket.resolved_at).toBeTruthy();
    const closed = await state.leadOwner.post(`/api/support/tickets/${state.ticketId}/close`);
    expect(closed.status).toBe(200);
    expect(closed.data.ticket.status).toBe("CLOSED");
    expect((await state.owner.post(`/api/platform/support/tickets/${state.ticketId}/messages`, { body: "Late reply" })).status).toBe(409);
    expect((await state.owner.patch(`/api/platform/support/tickets/${state.ticketId}`, { status: "OPEN" })).status).toBe(200);

    const summary = await state.owner.get("/api/platform/support/summary");
    expect(summary.status).toBe(200);
    expect(summary.data.summary.byStatus.OPEN).toBeGreaterThanOrEqual(1);
  }, 60000);

  test("online integrations: channel readiness, direct ordering page, unified orders dashboard and POS/KOT linkage", async () => {
    // Channel rows + readiness/blockers.
    const channels0 = await state.leadOwner.get("/api/online-channels");
    expect(channels0.status).toBe(200);
    const byChannel = Object.fromEntries(channels0.data.channels.map((c: any) => [c.channel, c]));
    expect(byChannel.DIRECT.status).toBe("NOT_CONNECTED");
    expect(byChannel.SWIGGY.ready).toBe(true);
    expect(byChannel.SWIGGY.status).toBe("NOT_CONNECTED");
    expect(byChannel.ZOMATO.ready).toBe(false);
    expect(byChannel.ZOMATO.blocker).toContain("Zomato partner approval");
    expect(byChannel.ONDC.ready).toBe(false);
    expect(byChannel.ONDC.blocker).toContain("ONDC");

    // Enable direct online ordering.
    const direct = await state.leadOwner.patch("/api/online-channels/DIRECT", {
      enabled: true, acceptOrders: true, deliveryEnabled: true, pickupEnabled: true, deliveryFeePaise: 2000, minOrderPaise: 10000, prepMinutes: 30,
    });
    expect(direct.status).toBe(200);
    expect(direct.data.channel.status).toBe("CONNECTED");
    expect(direct.data.channel.directSettings.deliveryFeePaise).toBe(2000);
    expect((await state.leadOwner.patch("/api/online-channels/DIRECT", { deliveryEnabled: false, pickupEnabled: false })).status).toBe(400);

    // Swiggy: approved partner credentials are present in this test environment.
    const swiggy = await state.leadOwner.patch("/api/online-channels/SWIGGY", { enabled: true, externalAccountId: "SW-ACC-1" });
    expect(swiggy.status).toBe(200);
    expect(swiggy.data.channel.status).toBe("CONNECTED");
    // Zomato: feature disabled and credentials missing -> stays pending approval with a clear blocker.
    const zomato = await state.leadOwner.patch("/api/online-channels/ZOMATO", { enabled: true, externalAccountId: "ZM-ACC-1" });
    expect(zomato.status).toBe(200);
    expect(zomato.data.channel.status).toBe("PENDING_APPROVAL");
    expect(zomato.data.channel.blocker).toBeTruthy();

    // Outlet mapping.
    const outlet = await state.leadOwner.post("/api/online-channels/SWIGGY/outlets", { branchId: state.branchId, externalOutletId: "SW-OUT-1" });
    expect(outlet.status).toBe(201);
    expect(outlet.data.mapping.branch_id).toBe(state.branchId);
    const outlets = await state.leadOwner.get("/api/online-channels/outlets");
    expect(outlets.data.mappings.some((m: any) => m.external_outlet_id === "SW-OUT-1")).toBe(true);

    // Menu mapping with channel-specific price.
    const menu = await state.leadOwner.get("/api/menu");
    expect(menu.status).toBe(200);
    const products = menu.data.products;
    expect(products.length).toBe(2);
    const productA = products.find((p: any) => p.name === "Paneer Tikka");
    const productB = products.find((p: any) => p.name === "Veg Spring Roll");
    expect(productA && productB).toBeTruthy();
    const mapA = await state.leadOwner.post("/api/online-channels/menu/SWIGGY", { productId: productA.id, externalItemId: "SW-ITEM-1", channelPricePaise: 35000, isAvailable: true });
    expect(mapA.status).toBe(201);
    expect(mapA.data.product.mappings[0].channelPricePaise).toBe(35000);
    expect(mapA.data.product.mappings[0].externalItemId).toBe("SW-ITEM-1");
    expect((await state.leadOwner.post("/api/online-channels/menu/SWIGGY", { productId: productB.id, externalItemId: "SW-ITEM-1" })).status).toBe(409);
    const mapB = await state.leadOwner.post("/api/online-channels/menu/SWIGGY", { productId: productB.id, externalItemId: "SW-ITEM-2" });
    expect(mapB.status).toBe(201);
    state.productB = productB;
    state.swiggyMappingA = mapA.data.product.mappings[0];

    // Public direct ordering page.
    const me = await state.leadOwner.get("/api/auth/me");
    state.slug = me.data.tenant.slug;
    const publicMenu = await new Client().get(`/api/public/order/${state.slug}`);
    expect(publicMenu.status).toBe(200);
    expect(publicMenu.data.restaurant.name).toBe(`Lead Kitchen ${tag}`);
    expect(publicMenu.data.ordering.deliveryFeePaise).toBe(2000);
    expect(publicMenu.data.ordering.paymentMethods).toContain("COD");
    expect(publicMenu.data.menu.flatMap((c: any) => c.items).some((i: any) => i.name === "Paneer Tikka")).toBe(true);

    const orderBody = {
      items: [{ productId: productA.id, quantity: 2 }],
      fulfilment: "DELIVERY",
      customer: { name: "Meera Guest", phone: "9876503333", address: "Flat 3, Lake View, Hyderabad", instructions: "Ring the bell twice" },
      paymentMethod: "COD",
      idempotencyKey: "direct-key-0001",
    };
    const placed = await new Client().post(`/api/public/order/${state.slug}/orders`, orderBody);
    expect(placed.status).toBe(201);
    expect(placed.data.reference).toMatch(/^ORD-MAIN-/);
    expect(placed.data.publicToken).toBeTruthy();
    expect(placed.data.totals).toEqual({ subtotalPaise: 56000, taxPaise: 2800, deliveryFeePaise: 2000, totalPaise: 60800 });
    const directOrderRef = placed.data.reference;
    const directOrderOnlineId = placed.data.onlineOrderId;
    // Same idempotency key returns the same order; different phone is rejected.
    const retry = await new Client().post(`/api/public/order/${state.slug}/orders`, orderBody);
    expect(retry.status).toBe(200);
    expect(retry.data.duplicate).toBe(true);
    expect(retry.data.reference).toBe(directOrderRef);
    expect((await new Client().post(`/api/public/order/${state.slug}/orders`, { ...orderBody, customer: { ...orderBody.customer, phone: "9876504444" } })).status).toBe(409);

    // Validation: address, payment method, product, minimum order.
    expect((await new Client().post(`/api/public/order/${state.slug}/orders`, { ...orderBody, idempotencyKey: "direct-key-bad1", customer: { name: "A", phone: "9876503333" } })).status).toBe(400);
    expect((await new Client().post(`/api/public/order/${state.slug}/orders`, { ...orderBody, idempotencyKey: "direct-key-bad2", paymentMethod: "CARD" })).status).toBe(400);
    expect((await new Client().post(`/api/public/order/${state.slug}/orders`, { ...orderBody, idempotencyKey: "direct-key-bad3", items: [{ productId: "missing", quantity: 1 }] })).status).toBe(404);
    await state.leadOwner.patch("/api/online-channels/DIRECT", { minOrderPaise: 1000000 });
    const belowMin = await new Client().post(`/api/public/order/${state.slug}/orders`, { ...orderBody, idempotencyKey: "direct-key-min1" });
    expect(belowMin.status).toBe(400);
    expect(belowMin.data.code).toBe("MIN_ORDER");
    await state.leadOwner.patch("/api/online-channels/DIRECT", { minOrderPaise: 10000 });

    // Order tracking.
    const track = await new Client().get(`/api/public/order/${state.slug}/track/${placed.data.publicToken}`);
    expect(track.status).toBe(200);
    expect(track.data.order.reference).toBe(directOrderRef);
    expect(track.data.order.status).toBe("PENDING_ACCEPTANCE");
    expect(track.data.order.timeline.length).toBeGreaterThanOrEqual(1);
    expect((await new Client().get(`/api/public/order/${state.slug}/track/deadbeef`)).status).toBe(404);

    // Unified online orders dashboard + POS/KOT linkage.
    const inbox = await state.leadOwner.get("/api/online-orders");
    expect(inbox.status).toBe(200);
    expect(inbox.data.items.some((o: any) => o.order_number === directOrderRef && o.channel === "DIRECT")).toBe(true);
    expect(inbox.data.counts.PENDING_ACCEPTANCE).toBeGreaterThanOrEqual(1);
    const detail = await state.leadOwner.get(`/api/online-orders/${directOrderOnlineId}`);
    expect(detail.status).toBe(200);
    expect(detail.data.onlineOrder.items.length).toBe(1);
    expect(detail.data.onlineOrder.posOrder).toBeTruthy();
    expect(detail.data.onlineOrder.posOrder.tickets.length).toBeGreaterThanOrEqual(1);
    expect(detail.data.onlineOrder.posOrder.tickets[0].status).toBe("NEW");
    expect(detail.data.onlineOrder.kot_status).toBe("NEW");

    // Accept -> KOT accepted; invalid transitions rejected; preparing -> ready; payment recorded.
    const accepted = await state.leadOwner.post(`/api/online-orders/${directOrderOnlineId}/accept`);
    expect(accepted.status).toBe(200);
    expect(accepted.data.onlineOrder.status).toBe("ACCEPTED");
    expect(accepted.data.onlineOrder.kot_status).toBe("ACCEPTED");
    expect(accepted.data.onlineOrder.posOrder.tickets[0].status).toBe("ACCEPTED");
    const badTransition = await state.leadOwner.post(`/api/online-orders/${directOrderOnlineId}/status`, { status: "COMPLETED" });
    expect(badTransition.status).toBe(409);
    expect((await state.leadOwner.post(`/api/online-orders/${directOrderOnlineId}/status`, { status: "PREPARING" })).status).toBe(200);
    const ready = await state.leadOwner.post(`/api/online-orders/${directOrderOnlineId}/status`, { status: "READY" });
    expect(ready.status).toBe(200);
    expect(ready.data.onlineOrder.kot_status).toBe("READY");
    expect(ready.data.onlineOrder.posOrder.tickets[0].status).toBe("READY");
    const paid = await state.leadOwner.post(`/api/online-orders/${directOrderOnlineId}/payment`, { paymentMethod: "CASH" });
    expect(paid.status).toBe(200);
    expect(paid.data.onlineOrder.payment_status).toBe("PAID");

    // Reject flow cancels the POS order and KOT.
    const placed2 = await new Client().post(`/api/public/order/${state.slug}/orders`, { ...orderBody, idempotencyKey: "direct-key-0002" });
    expect(placed2.status).toBe(201);
    expect((await state.leadOwner.post(`/api/online-orders/${placed2.data.onlineOrderId}/reject`, { reason: "" })).status).toBe(400);
    const rejected = await state.leadOwner.post(`/api/online-orders/${placed2.data.onlineOrderId}/reject`, { reason: "Item just sold out" });
    expect(rejected.status).toBe(200);
    expect(rejected.data.onlineOrder.status).toBe("CANCELLED");
    expect(rejected.data.onlineOrder.kot_status).toBe("CANCELLED");
    expect(rejected.data.onlineOrder.posOrder.status).toBe("CANCELLED");

    // Full completion flow + settlement.
    const placed3 = await new Client().post(`/api/public/order/${state.slug}/orders`, { ...orderBody, idempotencyKey: "direct-key-0003", fulfilment: "PICKUP", customer: { name: "Pickup Guest", phone: "9876505555" } });
    expect(placed3.status).toBe(201);
    expect(placed3.data.totals.deliveryFeePaise).toBe(0);
    const id3 = placed3.data.onlineOrderId;
    expect((await state.leadOwner.post(`/api/online-orders/${id3}/accept`)).status).toBe(200);
    expect((await state.leadOwner.post(`/api/online-orders/${id3}/status`, { status: "PREPARING" })).status).toBe(200);
    expect((await state.leadOwner.post(`/api/online-orders/${id3}/status`, { status: "READY" })).status).toBe(200);
    const completed = await state.leadOwner.post(`/api/online-orders/${id3}/status`, { status: "COMPLETED" });
    expect(completed.status).toBe(200);
    expect(completed.data.onlineOrder.status).toBe("COMPLETED");
    expect(completed.data.onlineOrder.kot_status).toBe("SERVED");
    expect(completed.data.onlineOrder.posOrder.tickets[0].status).toBe("SERVED");
    expect((await state.leadOwner.post(`/api/online-orders/${id3}/status`, { status: "COMPLETED" })).status).toBe(200);
    const settled = await state.leadOwner.post(`/api/online-orders/${id3}/settlement`, { reference: "SET-001" });
    expect(settled.status).toBe(200);
    expect(settled.data.onlineOrder.settlement_status).toBe("SETTLED");
    expect((await state.leadOwner.post(`/api/online-orders/${id3}/settlement`, { reference: "SET-002" })).status).toBe(409);
    const statement = await state.leadOwner.post("/api/online-orders/settlements", { channel: "DIRECT", periodStart: "2026-12-01", periodEnd: "2026-12-31", grossPaise: 100000, commissionPaise: 5000, reference: "STMT-1" });
    expect(statement.status).toBe(201);
    expect(statement.data.settlement.net_paise).toBe(95000);
    const statements = await state.leadOwner.get("/api/online-orders/settlements");
    expect(statements.data.settlements.length).toBeGreaterThanOrEqual(1);
  }, 90000);

  test("partner webhooks: signature verification, idempotency, unmapped-item failure and retry, status sync", async () => {
    const payload = {
      eventId: "sw-evt-001", eventType: "order.created", restaurantId: "SW-ACC-1", outletId: "SW-OUT-1",
      order: {
        id: "SW-ORD-1", orderType: "DELIVERY", paymentMethod: "PREPAID", paymentStatus: "PAID",
        customer: { name: "Swiggy Guest", phone: "9876506666", address: "9 Lake Road, Hyderabad", instructions: "No onion" },
        items: [{ externalItemId: "SW-ITEM-1", quantity: 2 }],
        totals: { subtotalPaise: 70000, taxPaise: 3500, deliveryFeePaise: 3000, discountPaise: 5000, totalPaise: 71500 },
      },
    };
    const raw = JSON.stringify(payload);
    // Signature checks.
    expect((await postWebhook("swiggy", payload)).status).toBe(401);
    expect((await postWebhook("swiggy", payload, "deadbeef")).status).toBe(401);
    const ok = await postWebhook("swiggy", payload, signWebhook(raw));
    expect(ok.status).toBe(200);
    expect(ok.data.duplicate).toBe(false);
    expect(ok.data.event.status).toBe("PROCESSED");
    expect(ok.data.event.onlineOrderId).toBeTruthy();
    const swiggyOnlineId = ok.data.event.onlineOrderId;

    // Duplicate event id is absorbed; the order is created once.
    const dupEvent = await postWebhook("swiggy", payload, signWebhook(raw));
    expect(dupEvent.status).toBe(200);
    expect(dupEvent.data.duplicate).toBe(true);
    const swiggyList = await state.leadOwner.get("/api/online-orders?channel=SWIGGY");
    expect(swiggyList.status).toBe(200);
    expect(swiggyList.data.items.length).toBe(1);
    const swiggyOrder = await state.leadOwner.get(`/api/online-orders/${swiggyOnlineId}`);
    expect(swiggyOrder.status).toBe(200);
    const oo = swiggyOrder.data.onlineOrder;
    expect(oo.channel).toBe("SWIGGY");
    expect(oo.external_order_id).toBe("SW-ORD-1");
    expect(oo.payment_status).toBe("PAID");
    expect(oo.total_paise).toBe(71500);
    expect(oo.subtotal_paise).toBe(70000);
    expect(oo.posOrder.items[0].unit_price_paise).toBe(35000); // channel-specific price applied to the POS order
    expect(oo.posOrder.tickets.length).toBe(1);

    // A different event id for the same external order is still idempotent at order level.
    const secondEvent = await postWebhook("swiggy", { ...payload, eventId: "sw-evt-001-dup-order" }, signWebhook(JSON.stringify({ ...payload, eventId: "sw-evt-001-dup-order" })));
    expect(secondEvent.status).toBe(200);
    expect(secondEvent.data.event.status).toBe("PROCESSED");
    expect((await state.leadOwner.get("/api/online-orders?channel=SWIGGY")).data.items.length).toBe(1);

    // Unmapped menu item -> event FAILED, then map item and retry -> PROCESSED.
    const unmappedPayload = {
      eventId: "sw-evt-002", eventType: "order.created", restaurantId: "SW-ACC-1", outletId: "SW-OUT-1",
      order: { id: "SW-ORD-X", orderType: "PICKUP", customer: { name: "Retry Guest", phone: "9876507777" }, items: [{ externalItemId: "SW-ITEM-X", quantity: 1 }] },
    };
    const unmappedRaw = JSON.stringify(unmappedPayload);
    const failed = await postWebhook("swiggy", unmappedPayload, signWebhook(unmappedRaw));
    expect(failed.status).toBe(202);
    expect(failed.data.event.status).toBe("FAILED");
    expect(failed.data.event.error).toContain("UNMAPPED_ITEM");
    const failedEventId = failed.data.event.id;
    // Remap product B to SW-ITEM-X then retry the event.
    await state.leadOwner.post("/api/online-channels/menu/SWIGGY", { productId: state.productB.id, externalItemId: "SW-ITEM-X" });
    const retried = await state.leadOwner.post(`/api/online-orders/events/${failedEventId}/retry`);
    expect(retried.status).toBe(200);
    expect(retried.data.event.status).toBe("PROCESSED");
    expect(retried.data.event.attempts).toBe(2);
    expect(retried.data.event.online_order_id).toBeTruthy();
    expect((await state.leadOwner.post(`/api/online-orders/events/${failedEventId}/retry`)).status).toBe(409);

    // Status updates and cancellation from the channel.
    const acceptedPayload = { eventId: "sw-evt-003", eventType: "order.status_updated", restaurantId: "SW-ACC-1", order: { id: "SW-ORD-1", status: "ACCEPTED" } };
    const acc = await postWebhook("swiggy", acceptedPayload, signWebhook(JSON.stringify(acceptedPayload)));
    expect(acc.status).toBe(200);
    expect(acc.data.event.status).toBe("PROCESSED");
    expect((await state.leadOwner.get(`/api/online-orders/${swiggyOnlineId}`)).data.onlineOrder.status).toBe("ACCEPTED");
    const cancelledPayload = { eventId: "sw-evt-004", eventType: "order.cancelled", restaurantId: "SW-ACC-1", order: { id: "SW-ORD-1", cancelReason: "Customer cancelled" } };
    const cancelled = await postWebhook("swiggy", cancelledPayload, signWebhook(JSON.stringify(cancelledPayload)));
    expect(cancelled.status).toBe(200);
    expect(cancelled.data.event.status).toBe("PROCESSED");
    const cancelledOrder = await state.leadOwner.get(`/api/online-orders/${swiggyOnlineId}`);
    expect(cancelledOrder.data.onlineOrder.status).toBe("CANCELLED");
    expect(cancelledOrder.data.onlineOrder.posOrder.status).toBe("CANCELLED");

    // Zomato has no approved webhook secret configured -> honest 503, never a fake accept.
    const zm = await postWebhook("zomato", { eventId: "zm-1", eventType: "order.created" }, "whatever");
    expect(zm.status).toBe(503);
    expect(zm.data.code).toBe("WEBHOOK_NOT_CONFIGURED");

    // Event history for the restaurant.
    const events = await state.leadOwner.get("/api/online-orders/events");
    expect(events.status).toBe(200);
    expect(events.data.events.some((e: any) => e.event_id === "sw-evt-001")).toBe(true);
    expect((await state.sales.get("/api/online-orders/events")).status).toBe(403);
  }, 90000);

  test("tenant isolation, platform setting feature flags, audit trail and reports", async () => {
    // Second restaurant cannot see the first restaurant's online orders or support tickets.
    const o2 = state.owner2;
    const orders2 = await o2.get("/api/online-orders");
    expect(orders2.status).toBe(200);
    expect(orders2.data.items.length).toBe(0);
    expect((await o2.get(`/api/online-orders/${state.ticketId}`)).status).toBe(404);
    const detail = await state.leadOwner.get("/api/online-orders?channel=SWIGGY");
    const someOrderId = detail.data.items[0].id;
    expect((await o2.get(`/api/online-orders/${someOrderId}`)).status).toBe(404);
    expect((await o2.post(`/api/online-orders/${someOrderId}/accept`)).status).toBe(404);
    expect((await o2.get("/api/online-orders/events")).data.events.length).toBe(0);
    expect((await o2.get("/api/support/tickets")).data.items.length).toBe(0);
    // Direct ordering is not enabled for the second restaurant.
    const me2 = await o2.get("/api/auth/me");
    expect((await new Client().get(`/api/public/order/${me2.data.tenant.slug}`)).status).toBe(404);
    // The second restaurant's channel settings do not affect the first.
    await o2.patch("/api/online-channels/DIRECT", { enabled: true });
    expect((await state.leadOwner.get("/api/online-channels")).data.channels.find((c: any) => c.channel === "DIRECT").status).toBe("CONNECTED");

    // Feature flags are platform-owner controlled; restaurant owners cannot change them.
    const disable = await state.owner.put("/api/platform/settings", { features: { DIRECT: false } });
    expect(disable.status).toBe(200);
    expect(disable.data.featureFlags.DIRECT).toEqual({ enabled: false, source: "setting" });
    expect((await new Client().get(`/api/public/order/${state.slug}`)).status).toBe(404);
    expect((await state.leadOwner.get("/api/online-channels")).data.channels.find((c: any) => c.channel === "DIRECT").status).toBe("PENDING_APPROVAL");
    const enable = await state.owner.put("/api/platform/settings", { features: { DIRECT: true }, platformName: "KAROBIX", defaultTrialDays: 14 });
    expect(enable.status).toBe(200);
    expect(enable.data.featureFlags.DIRECT.enabled).toBe(true);
    expect((await new Client().get(`/api/public/order/${state.slug}`)).status).toBe(200);
    expect((await state.owner.put("/api/platform/settings", { supportEmail: "not-an-email" })).status).toBe(400);
    expect((await state.leadOwner.put("/api/platform/settings", { platformName: "Hacked" })).status).toBe(403);

    // Platform audit covers new modules and is readable only by platform roles with audit permission.
    const audit = await state.owner.get("/api/platform/audit?limit=100");
    expect(audit.status).toBe(200);
    expect(audit.data.items.length).toBeGreaterThan(0);
    expect(audit.data.items[0].metadata).toBeDefined();
    for (const expected of ["PLATFORM_OWNER_CREATED", "CRM_LEAD_CONVERTED", "ONBOARDING_CASE_ACTIVATED", "ONLINE_ORDER_RECEIVED", "SUPPORT_TICKET_CREATED", "SUBSCRIPTION_CHANGED"]) {
      const filtered = await state.owner.get(`/api/platform/audit?eventType=${expected}`);
      expect(filtered.status).toBe(200);
      expect(filtered.data.items.some((e: any) => e.event_type === expected)).toBe(true);
    }
    const byEntity = await state.owner.get("/api/platform/audit?entityType=saas_invoice");
    expect(byEntity.data.items.some((e: any) => e.event_type === "SAAS_PAYMENT_RECORDED")).toBe(true);
    expect((await state.sales.get("/api/platform/audit")).status).toBe(403);
    expect((await state.leadOwner.get("/api/platform/audit")).status).toBe(403);

    // Platform reports aggregate every module.
    const reports = await state.owner.get("/api/platform/reports");
    expect(reports.status).toBe(200);
    const report = reports.data.report;
    expect(report.customers.total).toBeGreaterThanOrEqual(2);
    expect(report.customers.byStatus.active).toBeGreaterThanOrEqual(1);
    expect(report.crm.total).toBeGreaterThanOrEqual(2);
    expect(report.onboarding.counts.ACTIVE).toBeGreaterThanOrEqual(1);
    expect(report.online.length).toBe(4);
    expect(report.online.find((c: any) => c.channel === "DIRECT").orders).toBeGreaterThanOrEqual(2);
    expect(report.online.find((c: any) => c.channel === "SWIGGY").orders).toBeGreaterThanOrEqual(2);
    expect(report.billing.counts).toBeTruthy();
    expect(report.support.byStatus.OPEN).toBeGreaterThanOrEqual(1);
    expect((await state.sales.get("/api/platform/reports")).status).toBe(200);
    expect((await state.leadOwner.get("/api/platform/reports")).status).toBe(403);

    // Integrations overview shows partner readiness and connected accounts.
    const integrations = await state.owner.get("/api/platform/integrations");
    expect(integrations.status).toBe(200);
    expect(integrations.data.channels.length).toBe(4);
    expect(integrations.data.channelAccounts.some((a: any) => a.channel === "SWIGGY" && a.tenant_id === state.tenantId)).toBe(true);
    expect((await state.sales.get("/api/platform/integrations")).status).toBe(200);
    expect((await state.leadOwner.get("/api/platform/integrations")).status).toBe(403);
  }, 60000);
});

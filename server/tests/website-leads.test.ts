/**
 * KAROBIX public website lead workflow tests (isolated SQLite server).
 * Covers public config, validation, honeypot spam rejection, rate limiting,
 * idempotency and dedupe, public no-read, platform-admin-only management,
 * status/notes updates and the audit trail.
 *
 * Run: bun test server/tests/website-leads.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { Database } from "bun:sqlite";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3196;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DB = "data/test-website-leads.db";
const UPLOAD_DIR = join(tmpdir(), `kb-leads-uploads-${Date.now()}`);
const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const TEST_PASSWORD = `Test-${randomUUID()}`;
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
}

async function waitForServer(url: string) {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${url}/api/health`)).ok) return;
    } catch {}
    await Bun.sleep(250);
  }
  throw new Error("Website leads test server did not start");
}

async function login(email: string, password: string): Promise<Client> {
  const c = new Client();
  const r = await c.post("/api/auth/login", { email, password });
  expect(r.status).toBe(200);
  return c;
}

beforeAll(async () => {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${TEST_DB}${suffix}`, { force: true });
  proc = Bun.spawn(["bun", "run", "server/index.ts"], {
    env: {
      ...process.env,
      PORT: String(PORT),
      ONEPOS_DB: TEST_DB,
      DB_DRIVER: "sqlite",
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
      WEBSITE_LEAD_RATE_10MIN: "3",
      WEBSITE_LEAD_RATE_DAY: "40",
      WEBSITE_LEAD_IP_SALT: "leads-test-salt",
    },
    stdout: "ignore",
    stderr: "inherit",
  });
  await waitForServer(BASE);
}, 45000);

afterAll(() => {
  proc?.kill();
  for (const suffix of ["", "-wal", "-shm"]) {
    try { rmSync(`${TEST_DB}${suffix}`, { force: true }); } catch {}
  }
  try { rmSync(UPLOAD_DIR, { recursive: true, force: true }); } catch {}
});

const stamp = Date.now();
const tag = stamp.toString(36).slice(-5).toUpperCase();
const state: any = {};
let ipSeq = 0;
function nextIp() {
  ipSeq += 1;
  return `203.0.113.${(ipSeq % 240) + 1}`;
}

function enquiryBody(overrides: Record<string, unknown> = {}): Record<string, any> {
  return {
    name: "Asha Lead",
    businessName: `Lead Test Kitchen ${tag}`,
    phone: "9876501234",
    email: `lead.${state.seq = (state.seq ?? 0) + 1}.${stamp}@qa.onepos.test`,
    businessType: "Restaurant",
    branchCount: 2,
    message: "We run two restaurants and want billing, KOT and stock in one system.",
    sourcePage: "/contact",
    ...overrides,
  };
}

function demoBody(overrides: Record<string, unknown> = {}): Record<string, any> {
  const future = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  return {
    name: "Rohan Demo",
    businessName: `Demo Lead Cafe ${tag}`,
    phone: "9876505678",
    email: `demo.${state.seq = (state.seq ?? 0) + 1}.${stamp}@qa.onepos.test`,
    businessType: "Café",
    branchCount: 1,
    preferredDate: future,
    preferredTime: "Morning (10 am - 1 pm)",
    sourcePage: "/book-demo",
    ...overrides,
  };
}

async function submit(client: Client, path: string, body: unknown, ip = nextIp()) {
  return client.post(path, body, { "x-forwarded-for": ip });
}

describe("KAROBIX website leads workflow (isolated SQLite)", () => {
  test("setup: platform administrator and restaurant owner accounts", async () => {
    state.platformEmail = `platform.leads.${stamp}@qa.onepos.test`;
    const anon = new Client();
    expect((await anon.post("/api/auth/register", { name: "Lead Platform Admin", email: state.platformEmail, password: TEST_PASSWORD })).status).toBe(201);

    // Promote the isolated test user to platform administrator in the test database only.
    const db = new Database(TEST_DB);
    db.exec("PRAGMA busy_timeout = 5000");
    db.query("UPDATE users SET is_platform_admin = 1 WHERE email = ?").run(state.platformEmail);
    db.close();

    state.platform = await login(state.platformEmail, TEST_PASSWORD);
    const me = await state.platform.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.data.isPlatformAdmin).toBe(true);

    const owner = new Client();
    state.ownerEmail = `leads.owner.${stamp}@qa.onepos.test`;
    expect((await owner.post("/api/auth/register", { name: "Leads QA Owner", email: state.ownerEmail, password: TEST_PASSWORD })).status).toBe(201);
    const ob = await owner.post("/api/onboarding", {
      businessName: `Leads QA Kitchen ${tag}`,
      legalName: "Leads QA Kitchen Pvt Ltd",
      addressLine1: "1 Lead Road",
      city: "Hyderabad",
      state: "Telangana",
      stateCode: "36",
      pincode: "500001",
      phone: "9000077777",
      email: state.ownerEmail,
      branchName: "Leads Main",
      branchCode: "LMA",
      invoicePrefix: "LD",
      taxRateBps: 500,
    });
    expect(ob.status).toBe(201);
    expect(ob.data.tenant?.id).toBeTruthy();
    state.owner = owner;
    state.schemaColumns = (() => {
      const conn = new Database(TEST_DB, { readonly: true });
      const cols = conn.query("PRAGMA table_info(website_leads)").all().map((c: any) => c.name);
      conn.close();
      return cols;
    })();
    expect(state.schemaColumns).not.toContain("tenant_id");
  }, 60000);

  test("public site config exposes approved contact details and no self-service booking", async () => {
    const res = await new Client().get("/api/public/site-config");
    expect(res.status).toBe(200);
    expect(res.data.ok).toBe(true);
    expect(res.data.legalName).toBeNull();
    expect(res.data.contact).toEqual({ email: "hello@karobix.in", phone: "+91 6281778146", address: null });
    expect(res.data.demo.selfServiceBooking).toBe(false);
    expect(String(res.data.demo.note)).toContain("confirmed personally");
    expect(res.data.siteUrl).toBe(BASE);
  });

  test("input validation rejects bad fields, bad dates and spam honeypot", async () => {
    const anon = new Client();
    const cases: [string, Record<string, unknown>, string?][] = [
      ["/api/public/enquiries", enquiryBody({ name: "A" })],
      ["/api/public/enquiries", enquiryBody({ businessName: "" })],
      ["/api/public/enquiries", enquiryBody({ phone: "12345" })],
      ["/api/public/enquiries", enquiryBody({ phone: "call-me-now" })],
      ["/api/public/enquiries", enquiryBody({ email: "not-an-email" })],
      ["/api/public/enquiries", enquiryBody({ businessType: "Space station" })],
      ["/api/public/enquiries", enquiryBody({ branchCount: 0 })],
      ["/api/public/enquiries", enquiryBody({ branchCount: 501 })],
      ["/api/public/enquiries", enquiryBody({ branchCount: 1.5 })],
      ["/api/public/enquiries", enquiryBody({ message: "Too short" })],
      ["/api/public/enquiries", enquiryBody({ message: "x".repeat(2001) })],
      ["/api/public/enquiries", enquiryBody({ idempotencyKey: "short" })],
      ["/api/public/demo-requests", demoBody({ preferredDate: "2020-01-01" }), "PREFERRED_DATE_PAST"],
      ["/api/public/demo-requests", demoBody({ preferredDate: "25-12-2026" })],
      ["/api/public/demo-requests", demoBody({ preferredTime: "Midnight" })],
      ["/api/public/demo-requests", demoBody({ website: "http://spam.example" }), "SPAM_REJECTED"],
    ];
    for (const [path, body, code] of cases) {
      const res = await submit(anon, path, body);
      expect(res.status).toBe(400);
      if (code) expect(res.data.code).toBe(code);
      expect(JSON.stringify(res.data)).not.toContain("lead.1.");
    }

    // Honeypot submissions must not create records.
    const list = await state.platform.get("/api/platform/leads?limit=100");
    expect(list.status).toBe(200);
    expect(list.data.total).toBe(0);
  });

  test("enquiry creation, idempotency, dedupe and conflict", async () => {
    const anon = new Client();
    const body = enquiryBody({ idempotencyKey: `web-enq-${stamp}-a` });
    const email = body.email as string;

    const first = await submit(anon, "/api/public/enquiries", body);
    expect(first.status).toBe(201);
    expect(first.data.ok).toBe(true);
    expect(first.data.duplicate).toBe(false);
    expect(first.data.reference).toMatch(/^ENQ-\d{6}-[0-9A-F]{6}$/);
    expect(String(first.data.message)).toContain("saved");
    // The public response must not expose stored lead fields.
    expect(JSON.stringify(first.data)).not.toContain(email);
    expect(first.data.lead).toBeUndefined();
    expect(first.data.items).toBeUndefined();
    state.enquiryRef = first.data.reference;

    // Retry with the same idempotency key returns the original reference.
    const retry = await submit(anon, "/api/public/enquiries", body);
    expect(retry.status).toBe(200);
    expect(retry.data.duplicate).toBe(true);
    expect(retry.data.reference).toBe(first.data.reference);

    // Same key with different email is an idempotency conflict.
    const conflict = await submit(anon, "/api/public/enquiries", enquiryBody({ idempotencyKey: body.idempotencyKey }));
    expect(conflict.status).toBe(409);
    expect(conflict.data.code).toBe("IDEMPOTENCY_CONFLICT");

    // Same key used for a different lead type is also a conflict.
    const typeConflict = await submit(anon, "/api/public/demo-requests", demoBody({ email, phone: body.phone, businessName: body.businessName, businessType: body.businessType, idempotencyKey: body.idempotencyKey }));
    expect(typeConflict.status).toBe(409);
    expect(typeConflict.data.code).toBe("IDEMPOTENCY_CONFLICT");

    // A fresh key with the same business details is deduped within 24 hours.
    const dedupe = await submit(anon, "/api/public/enquiries", enquiryBody({ email, phone: body.phone, businessName: body.businessName, businessType: body.businessType }));
    expect(dedupe.status).toBe(200);
    expect(dedupe.data.duplicate).toBe(true);
    expect(dedupe.data.reference).toBe(first.data.reference);

    // Concurrent requests with the same new key create one lead and return one duplicate.
    const concurrent = enquiryBody({ idempotencyKey: `web-concurrent-${stamp}` });
    const [c1, c2] = await Promise.all([
      submit(anon, "/api/public/enquiries", concurrent),
      submit(anon, "/api/public/enquiries", concurrent),
    ]);
    expect([c1.status, c2.status].sort()).toEqual([200, 201]);
    expect(c1.data.reference).toBe(c2.data.reference);
    expect([c1.data.duplicate, c2.data.duplicate].sort()).toEqual([false, true]);
    state.concurrentRef = c1.data.reference;

    const list = await state.platform.get(`/api/platform/leads?q=${encodeURIComponent(first.data.reference)}`);
    expect(list.status).toBe(200);
    expect(list.data.items.length).toBe(1);
    state.enquiryId = list.data.items[0].id;
  });

  test("demo request creation with preferred date and idempotent retry", async () => {
    const anon = new Client();
    const body = demoBody({ idempotencyKey: `web-demo-${stamp}-a` });
    const created = await submit(anon, "/api/public/demo-requests", body);
    expect(created.status).toBe(201);
    expect(created.data.reference).toMatch(/^DEMO-\d{6}-[0-9A-F]{6}$/);
    expect(created.data.duplicate).toBe(false);
    expect(String(created.data.message)).toContain("confirm a date and time");
    state.demoRef = created.data.reference;

    const retry = await submit(anon, "/api/public/demo-requests", body);
    expect(retry.status).toBe(200);
    expect(retry.data.duplicate).toBe(true);
    expect(retry.data.reference).toBe(created.data.reference);

    const list = await state.platform.get(`/api/platform/leads?q=${encodeURIComponent(created.data.reference)}`);
    expect(list.status).toBe(200);
    expect(list.data.items.length).toBe(1);
    const lead = list.data.items[0];
    expect(lead.lead_type).toBe("DEMO_REQUEST");
    expect(lead.preferred_date).toBe(body.preferredDate);
    expect(lead.preferred_time).toBe(body.preferredTime);
    expect(lead.source_page).toBe("/book-demo");
    state.demoId = lead.id;
  });

  test("no public read endpoints; platform lead routes reject anonymous and restaurant users", async () => {
    const anon = new Client();
    for (const path of [
      "/api/public/enquiries",
      "/api/public/demo-requests",
      `/api/public/enquiries/${state.enquiryId}`,
      `/api/public/demo-requests/${state.demoId}`,
      "/api/public/leads",
    ]) {
      const res = await anon.get(path);
      expect([401, 403, 404]).toContain(res.status);
      expect(JSON.stringify(res.data)).not.toContain(state.enquiryRef);
    }

    expect((await anon.get("/api/platform/leads")).status).toBe(401);
    expect((await anon.get(`/api/platform/leads/${state.enquiryId}`)).status).toBe(401);
    expect((await anon.patch(`/api/platform/leads/${state.enquiryId}`, { status: "CONTACTED" })).status).toBe(401);

    expect((await state.owner.get("/api/platform/leads")).status).toBe(403);
    expect((await state.owner.get(`/api/platform/leads/${state.enquiryId}`)).status).toBe(403);
    expect((await state.owner.patch(`/api/platform/leads/${state.enquiryId}`, { status: "CONTACTED", internalNotes: "Owner should not write" })).status).toBe(403);
    expect((await state.owner.get("/api/platform/overview")).status).toBe(403);
  });

  test("platform admin list filters, detail, audit events and status/notes updates", async () => {
    const platform: Client = state.platform;
    const all = await platform.get("/api/platform/leads");
    expect(all.status).toBe(200);
    expect(all.data.items.length).toBeGreaterThanOrEqual(3);
    expect(all.data.total).toBeGreaterThanOrEqual(3);
    expect(all.data.counts.NEW).toBe(all.data.total);
    expect(all.data.items.map((i: any) => i.reference)).toContain(state.enquiryRef);
    expect(all.data.items.map((i: any) => i.reference)).toContain(state.demoRef);

    const demos = await platform.get("/api/platform/leads?type=DEMO_REQUEST");
    expect(demos.status).toBe(200);
    expect(demos.data.items.every((i: any) => i.lead_type === "DEMO_REQUEST")).toBe(true);
    expect(demos.data.items.map((i: any) => i.reference)).toContain(state.demoRef);
    expect(demos.data.items.map((i: any) => i.reference)).not.toContain(state.enquiryRef);

    const enquiries = await platform.get("/api/platform/leads?type=ENQUIRY&status=NEW");
    expect(enquiries.status).toBe(200);
    expect(enquiries.data.items.every((i: any) => i.lead_type === "ENQUIRY" && i.status === "NEW")).toBe(true);

    const search = await platform.get(`/api/platform/leads?q=${encodeURIComponent(state.enquiryRef.toLowerCase())}`);
    expect(search.status).toBe(200);
    expect(search.data.items.length).toBe(1);
    expect(search.data.items[0].id).toBe(state.enquiryId);

    expect((await platform.get("/api/platform/leads?type=BOGUS")).status).toBe(400);
    expect((await platform.get("/api/platform/leads?status=BOGUS")).status).toBe(400);

    const detail = await platform.get(`/api/platform/leads/${state.enquiryId}`);
    expect(detail.status).toBe(200);
    expect(detail.data.lead.reference).toBe(state.enquiryRef);
    expect(detail.data.lead.status).toBe("NEW");
    expect(detail.data.lead.internal_notes).toBeNull();
    expect(detail.data.lead.ip_hash).toBeTruthy();
    expect(JSON.stringify(detail.data.lead)).not.toContain("203.0.113.");
    const received = detail.data.events.find((e: any) => e.eventType === "WEBSITE_ENQUIRY_RECEIVED");
    expect(received).toBeTruthy();
    expect(received.userName).toBe("Asha Lead");
    expect(received.metadata.reference).toBe(state.enquiryRef);

    const demoDetail = await platform.get(`/api/platform/leads/${state.demoId}`);
    expect(demoDetail.status).toBe(200);
    expect(demoDetail.data.events.some((e: any) => e.eventType === "WEBSITE_DEMO_REQUESTED")).toBe(true);

    // Missing body / invalid values are rejected without changing the lead.
    expect((await platform.patch(`/api/platform/leads/${state.enquiryId}`, {})).status).toBe(400);
    expect((await platform.patch(`/api/platform/leads/${state.enquiryId}`, { status: "NOT_A_STATUS" })).status).toBe(400);
    expect((await platform.patch(`/api/platform/leads/${state.enquiryId}`, { internalNotes: "x".repeat(4001) })).status).toBe(400);
    expect((await platform.patch(`/api/platform/leads/does-not-exist`, { status: "CONTACTED" })).status).toBe(404);

    const updated = await platform.patch(`/api/platform/leads/${state.enquiryId}`, { status: "CONTACTED", internalNotes: "Called owner; demo slot to be confirmed." });
    expect(updated.status).toBe(200);
    expect(updated.data.lead.status).toBe("CONTACTED");
    expect(updated.data.lead.internal_notes).toBe("Called owner; demo slot to be confirmed.");
    expect(updated.data.lead.status_updated_by).toBe("Lead Platform Admin");
    expect(updated.data.lead.status_updated_at).toBeTruthy();
    const updateEvent = updated.data.events.find((e: any) => e.eventType === "WEBSITE_LEAD_UPDATED");
    expect(updateEvent).toBeTruthy();
    expect(updateEvent.userName).toBe("Lead Platform Admin");
    expect(updateEvent.metadata.fromStatus).toBe("NEW");
    expect(updateEvent.metadata.toStatus).toBe("CONTACTED");
    expect(updateEvent.metadata.notesChanged).toBe(true);

    // Notes-only update appends another audit entry and can clear notes.
    const notesOnly = await platform.patch(`/api/platform/leads/${state.enquiryId}`, { internalNotes: "" });
    expect(notesOnly.status).toBe(200);
    expect(notesOnly.data.lead.internal_notes).toBeNull();
    expect(notesOnly.data.lead.status).toBe("CONTACTED");
    expect(notesOnly.data.events.filter((e: any) => e.eventType === "WEBSITE_LEAD_UPDATED").length).toBe(2);

    const refreshed = await platform.get("/api/platform/leads");
    expect(refreshed.status).toBe(200);
    expect(refreshed.data.counts.CONTACTED).toBe(1);
    expect(refreshed.data.counts.NEW).toBe(refreshed.data.total - 1);

    // Mark test leads closed so the isolated summary is tidy.
    expect((await platform.patch(`/api/platform/leads/${state.enquiryId}`, { status: "CLOSED", internalNotes: "QA lead closed." })).status).toBe(200);
    expect((await platform.patch(`/api/platform/leads/${state.demoId}`, { status: "SPAM", internalNotes: "QA dedupe marker." })).status).toBe(200);
    // A SPAM lead no longer participates in dedupe, so the same details can submit again.
    const again = await submit(new Client(), "/api/public/demo-requests", demoBody({ email: demoDetail.data.lead.email, phone: demoDetail.data.lead.phone, businessName: demoDetail.data.lead.business_name, businessType: demoDetail.data.lead.business_type }));
    expect(again.status).toBe(201);
    expect(again.data.reference).not.toBe(state.demoRef);
  });

  test("rate limit blocks the fourth request from one IP in the ten-minute window", async () => {
    const anon = new Client();
    const fixedIp = "198.51.100.77";
    for (let i = 0; i < 3; i++) {
      const res = await submit(anon, "/api/public/enquiries", enquiryBody(), fixedIp);
      expect(res.status).toBe(201);
    }
    const blocked = await submit(anon, "/api/public/enquiries", enquiryBody(), fixedIp);
    expect(blocked.status).toBe(429);
    expect(blocked.data.code).toBe("RATE_LIMITED");
    // A different IP is unaffected.
    const other = await submit(anon, "/api/public/enquiries", enquiryBody(), "198.51.100.78");
    expect(other.status).toBe(201);
  });
});

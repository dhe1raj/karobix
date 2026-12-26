/**
 * PostgreSQL integration tests.
 *
 * Gated on TEST_DATABASE_URL. This runs the real Hono server with DB_DRIVER=postgres.
 *
 *   # Dedicated empty local/test database (safe opt-in reset):
 *   TEST_DATABASE_URL="postgres://.../karobix_test" ALLOW_TEST_SCHEMA_RESET=true bun test server/tests/postgres.integration.test.ts
 *
 *   # Shared Supabase development project (NON-destructive, creates isolated QA tenants):
 *   TEST_DATABASE_URL="postgres://..." ALLOW_SUPABASE_DEV_TESTS=true bun test server/tests/postgres.integration.test.ts
 *
 * Safety:
 *  - Never resets a schema unless ALLOW_TEST_SCHEMA_RESET=true AND the database is local or its name contains test or ci.
 *  - Shared Supabase dev mode requires ALLOW_SUPABASE_DEV_TESTS=true and refuses production-looking hosts/names.
 *  - Tests create unique QA tenants (emails @qa.onepos.test) and run ordinary API calls; they never drop tables.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { provisionOwnerViaPlatform } from "./provision-helpers";

const TEST_URL = (process.env.TEST_DATABASE_URL ?? "").trim();
const TEST_PASSWORD = `PgTest-${randomUUID()}`;
const PORT = 3198;
const BASE = `http://127.0.0.1:${PORT}`;
const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const UPLOAD_DIR = join(tmpdir(), `kb-pg-uploads-${Date.now()}`);
const isLocal = /^postgres(?:ql)?:\/\/(?:[^@/]+@)?(localhost|127\.0\.0\.1|::1)(?::\d+)?\//.test(TEST_URL);
let dbName = "";
let dbHost = "";
try { const u = new URL(TEST_URL); dbName = u.pathname.replace(/^\//, ""); dbHost = u.hostname.toLowerCase(); } catch {}
const isSupabaseDevHost = /\.supabase\.co$|\.pooler\.supabase\.com$/.test(dbHost) && !/prod/i.test(dbHost) && !/prod/i.test(dbName);
const dedicatedTestDb = isLocal || /test|ci/i.test(dbName);
const allowSharedDev = process.env.ALLOW_SUPABASE_DEV_TESTS === "true" && isSupabaseDevHost;
const allowed = !!TEST_URL && (dedicatedTestDb || allowSharedDev);
// Destructive schema reset requires explicit opt-in and a dedicated test/local database.
const allowReset = process.env.ALLOW_TEST_SCHEMA_RESET === "true" && dedicatedTestDb;
const pgTest = allowed ? test : test.skip;

let proc: ReturnType<typeof Bun.spawn> | null = null;
let pgClient: any = null;

class Client {
  cookie = "";
  async call(method: string, path: string, body?: any, extraHeaders: Record<string, string> = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const m = /onepos_session=([^;]*)/.exec(sc);
      if (m) this.cookie = m[1] ? `onepos_session=${m[1]}` : "";
    }
    const ct = res.headers.get("content-type") ?? "";
    const data: any = ct.includes("json") ? await res.json() : await res.text();
    return { status: res.status, data };
  }
  get(p: string, headers: Record<string, string> = {}) { return this.call("GET", p, undefined, headers); }
  post(p: string, b?: any, headers: Record<string, string> = {}) { return this.call("POST", p, b ?? {}, headers); }
  put(p: string, b?: any) { return this.call("PUT", p, b ?? {}); }
  patch(p: string, b?: any) { return this.call("PATCH", p, b ?? {}); }
  async postForm(path: string, form: FormData) {
    const res = await fetch(BASE + path, { method: "POST", headers: this.cookie ? { cookie: this.cookie } : {}, body: form });
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const m = /onepos_session=([^;]*)/.exec(sc);
      if (m) this.cookie = m[1] ? `onepos_session=${m[1]}` : "";
    }
    const ct = res.headers.get("content-type") ?? "";
    const data: any = ct.includes("json") ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  }
}

const stamp = Date.now();
const state: any = {};

describe("PostgreSQL integration (TEST_DATABASE_URL)", () => {
  beforeAll(async () => {
    if (!allowed) return;
    if (allowReset) {
      pgClient = postgres(TEST_URL, { max: 1, connect_timeout: 15, prepare: false, ssl: isLocal ? false : "require" });
      // Explicit opt-in, dedicated local/test database only.
      await pgClient.unsafe("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
      await pgClient.end({ timeout: 5 });
    }
    proc = Bun.spawn(["bun", "run", "server/index.ts"], {
      env: {
        ...process.env,
        PORT: String(PORT),
        DB_DRIVER: "postgres",
        DATABASE_URL: TEST_URL,
        ONEPOS_DB: "data/test-pg-unused.db",
        KAROBIX_UPLOAD_DIR: UPLOAD_DIR,
        // Dedicated non-production test database: seed the demo accounts used by the platform/specialist checks.
        DEMO_MODE: "true",
        ALLOW_DEMO_RESET: "false",
        NODE_ENV: "test",
        PAYMENT_SECRETS_ENCRYPTION_KEY: SECRET_KEY,
      },
      stdout: "ignore",
      stderr: "inherit",
    });
    // Shared Supabase poolers can be slow on a cold start (idempotent base seed runs on boot).
    for (let i = 0; i < 640; i++) {
      try { if ((await fetch(`${BASE}/api/health`)).ok) return; } catch {}
      await Bun.sleep(250);
    }
    throw new Error("PostgreSQL test server did not start");
  }, 200000);

  afterAll(async () => {
    if (proc) proc.kill();
    await Bun.sleep(200);
    try { rmSync(UPLOAD_DIR, { recursive: true, force: true }); } catch {}
    try { rmSync("data/test-pg-unused.db", { force: true }); } catch {}
  });

  pgTest("full restaurant workflow: auth, order, KOT, invoice, payment, stock, report", async () => {
    const owner = new Client();
    state.ownerEmail = `pg.owner.${stamp}@qa.onepos.test`;
    const shortTag = stamp.toString(36).slice(-5).toUpperCase();
    state.tag = shortTag;
    const prov = await provisionOwnerViaPlatform(BASE, {
      ownerName: "PG Owner",
      ownerEmail: state.ownerEmail,
      password: TEST_PASSWORD,
      businessName: `PG Kitchen ${shortTag}`,
      legalName: "PG Kitchen Pvt Ltd",
      addressLine1: "1 Postgres Way",
      city: "Mumbai",
      state: "Maharashtra",
      stateCode: "27",
      pincode: "400001",
      phone: "9000033333",
      branchName: "PG Main",
      branchCode: `P${shortTag}`,
      invoicePrefix: "PG",
      taxRateBps: 500,
    });
    owner.cookie = prov.cookie;
    state.tenantId = prov.tenantId;
    state.branchA = prov.branchId;
    state.owner = owner;
    state.owner = owner;
    expect((await owner.put("/api/organisation", {
      trade_name: "PG Kitchen", legal_name: "PG Kitchen Pvt Ltd", tax_inclusive: true, service_charge_enabled: false, loyalty_enabled: false,
    })).status).toBe(200);

    const b = await owner.post("/api/branches", { name: "PG Second", code: `S${shortTag}` });
    expect(b.status).toBe(201);
    state.branchB = b.data.id;
    const cat = await owner.post("/api/categories", { name: "PG Mains", sortOrder: 1 });
    const prod = await owner.post("/api/products", { name: "PG Thali", categoryId: cat.data.id, pricePaise: 21000, taxRateBps: 500, hsn: "996331" });
    expect(prod.status).toBe(201);
    state.productId = prod.data.id;
    const tab = await owner.post("/api/tables", { tableNumber: "PG1", capacity: 4, branchId: state.branchA });
    expect(tab.status).toBe(201);

    const ing = await owner.post("/api/ingredients", { name: "PG Rice", unit: "g", costPerUnitPaise: 2, openingQty: 1000, branchId: state.branchA });
    expect(ing.status).toBe(201);
    state.ingredientId = ing.data.id;
    expect((await owner.put(`/api/products/${state.productId}/recipe`, { yieldQty: 1, items: [{ ingredientId: state.ingredientId, quantity: 200 }] })).status).toBe(200);

    const order = await owner.post("/api/orders", {
      branchId: state.branchA, tableId: tab.data.id, orderType: "DINE_IN", clientUuid: `pg-order-${stamp}`,
      items: [{ productId: state.productId, quantity: 1 }],
    });
    expect(order.status).toBe(201);
    expect(order.data.order.total_paise).toBe(21000);
    state.orderId = order.data.order.id;

    // KOT exists, kitchen completes it.
    const board = await owner.get(`/api/kitchen/board?branchId=${state.branchA}`);
    expect(board.status).toBe(200);
    const ticket = board.data.tickets.find((t: any) => t.order_id === state.orderId);
    expect(ticket).toBeTruthy();
    for (const status of ["ACCEPTED", "PREPARING", "READY", "SERVED"]) {
      const up = await owner.call("PATCH", `/api/kitchen/tickets/${ticket.id}`, { status });
      expect(up.status).toBe(200);
    }

    const inv = await owner.post("/api/invoices", { orderId: state.orderId });
    expect(inv.status).toBe(201);
    expect(inv.data.invoice.subtotal_paise).toBe(20000);
    expect(inv.data.invoice.tax_paise).toBe(1000);
    expect(inv.data.invoice.total_paise).toBe(21000);
    state.invoiceId = inv.data.invoice.id;

    const pay = await owner.post(`/api/invoices/${state.invoiceId}/payments`, { method: "CASH", amountPaise: 21000, idempotencyKey: `pg-pay-${stamp}` });
    expect(pay.status).toBe(201);
    // Idempotent retry returns the same payment and does not double-charge.
    const payRetry = await owner.post(`/api/invoices/${state.invoiceId}/payments`, { method: "CASH", amountPaise: 21000, idempotencyKey: `pg-pay-${stamp}` });
    expect(payRetry.status).toBe(200);
    expect(payRetry.data.payment.id).toBe(pay.data.payment.id);
    // Payment on a fully paid invoice (overpayment) is rejected without creating a payment row.
    expect([400, 409]).toContain((await owner.post(`/api/invoices/${state.invoiceId}/payments`, { method: "CASH", amountPaise: 1, idempotencyKey: `pg-over-${stamp}` })).status);

    // Stock deducted by the approved recipe (1000 - 200).
    const invView = await owner.get(`/api/inventory?branchId=${state.branchA}`);
    expect(invView.status).toBe(200);
    expect(invView.data.items.find((i: any) => i.id === state.ingredientId).quantity).toBe(800);

    // Sales report sees the paid invoice.
    const report = await owner.get(`/api/reports/daily-sales?branchId=${state.branchA}`);
    expect(report.status).toBe(200);
    expect(report.data.summary.find((s: any) => s.label === "Gross sales")?.value).toBe(21000);
  }, 120000);

  pgTest("human-approved Smart Import works and duplicate rows are flagged", async () => {
    const owner = state.owner as Client;
    const text = "Category,Item name,Price (₹),Tax %,Veg\nPG Imports,PG Imported Dosa,120,5,Yes";
    const job = await owner.post("/api/imports", { importType: "menu", text, branchId: state.branchA, title: "PG menu import" });
    expect(job.status).toBe(201);
    expect(job.data.job.status).toBe("NEEDS_REVIEW");
    const jobId = job.data.job.id;
    const menuBefore = await owner.get(`/api/menu?branchId=${state.branchA}`);
    expect(JSON.stringify(menuBefore.data)).not.toContain("PG Imported Dosa");
    const approve = await owner.post(`/api/imports/${jobId}/approve`, {});
    expect(approve.status).toBe(200);
    expect(approve.data.approved).toBe(1);
    const menuAfter = await owner.get(`/api/menu?branchId=${state.branchA}`);
    expect(JSON.stringify(menuAfter.data)).toContain("PG Imported Dosa");
    const dup = await owner.post("/api/imports", { importType: "menu", text, branchId: state.branchA });
    expect(dup.status).toBe(201);
    expect(dup.data.job.summary.duplicateRows).toBe(1);
  }, 120000);

  pgTest("RBAC, branch isolation and tenant isolation hold on PostgreSQL", async () => {
    const owner = state.owner as Client;
    const mgrEmail = `pg.mgr.${stamp}@qa.onepos.test`;
    expect((await owner.post("/api/employees", { name: "PG Branch Manager", email: mgrEmail, password: TEST_PASSWORD, roleCode: "branch_manager", branchId: state.branchB })).status).toBe(201);
    const mgr = new Client();
    expect((await mgr.post("/api/auth/login", { email: mgrEmail, password: TEST_PASSWORD })).status).toBe(200);
    const inv = await mgr.get(`/api/invoices/${state.invoiceId}`);
    expect([403, 404]).toContain(inv.status);
    const pay = await mgr.post(`/api/invoices/${state.invoiceId}/payments`, { method: "CASH", amountPaise: 100 });
    expect([403, 404]).toContain(pay.status);
    // Branch-scoped manager cannot force another branch in a report request; branch B has no sales.
    const report = await mgr.get(`/api/reports/daily-sales?branchId=${state.branchA}`);
    expect(report.status).toBe(200);
    expect(report.data.summary.find((s: any) => s.label === "Gross sales")?.value).toBe(0);

    const other = new Client();
    state.otherEmail = `pg.other.${stamp}@qa.onepos.test`;
    const otherProv = await provisionOwnerViaPlatform(BASE, {
      ownerName: "PG Other",
      ownerEmail: state.otherEmail,
      password: TEST_PASSWORD,
      businessName: "PG Other Kitchen",
      addressLine1: "2 Other Way",
      city: "Mumbai",
      state: "Maharashtra",
      stateCode: "27",
      pincode: "400002",
      phone: "9000044444",
      branchName: "Other PG",
      branchCode: `O${state.tag}`,
    });
    other.cookie = otherProv.cookie;
    state.other = other;
    expect((await other.get(`/api/invoices/${state.invoiceId}`)).status).toBe(404);
    expect((await other.get(`/api/orders/${state.orderId}`)).status).toBe(404);
    if (state.docId) {
      expect((await mgr.get(`/api/documents/${state.docId}`)).status).toBe(403);
      expect((await mgr.get(`/api/documents/${state.docId}/download`)).status).toBe(403);
      expect((await other.get(`/api/documents/${state.docId}`)).status).toBe(404);
    }

    // Logout invalidates the session cookie.
    expect((await other.post("/api/auth/logout")).status).toBe(200);
    expect((await other.get("/api/auth/me")).status).toBe(401);
  }, 120000);

  pgTest("failed financial mutation rolls back as one transaction", async () => {
    const owner = state.owner as Client;
    const before = await owner.get(`/api/payments?invoiceId=${state.invoiceId}`);
    expect(before.status).toBe(200);
    const countBefore = before.data.items.length;
    const bad = await owner.post(`/api/invoices/${state.invoiceId}/payments`, { method: "CARD", amountPaise: 0.5, idempotencyKey: `pg-bad-${stamp}` });
    expect([400, 422]).toContain(bad.status);
    const after = await owner.get(`/api/payments?invoiceId=${state.invoiceId}`);
    expect(after.data.items.length).toBe(countBefore);
  }, 120000);

  pgTest("Documents metadata/download and OCR import work on PostgreSQL", async () => {
    const owner = state.owner as Client;
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
    const form = new FormData();
    form.append("branchId", state.branchA);
    form.append("title", "PG private supplier invoice");
    form.append("category", "supplier_invoice");
    form.append("file", new File([pdf], "pg-private.pdf", { type: "application/pdf" }));
    const up = await owner.postForm("/api/documents", form);
    expect(up.status).toBe(201);
    state.docId = up.data.document.id;
    const meta = await owner.get(`/api/documents/${state.docId}`);
    expect(meta.status).toBe(200);
    const dl = await owner.get(`/api/documents/${state.docId}/download`);
    expect(dl.status).toBe(200);
    expect(String(dl.data)).toContain("%PDF-1.4");

    const ocrForm = new FormData();
    ocrForm.append("importType", "menu");
    ocrForm.append("title", "PG OCR menu photo");
    ocrForm.append("branchId", state.branchA);
    ocrForm.append("file", new File([readFileSync("server/tests/fixtures/menu-ocr.png")], "menu-ocr.png", { type: "image/png" }));
    const ocr = await owner.postForm("/api/imports", ocrForm);
    expect(ocr.status).toBe(202);
    const ocrProcessed = await owner.post(`/api/imports/${ocr.data.job.id}/process`);
    expect(ocrProcessed.status).toBe(200);
    expect(ocrProcessed.data.job.engine).toBe("tesseract-local");
    expect(ocrProcessed.data.job.status).toBe("NEEDS_REVIEW");
    expect(ocrProcessed.data.job.rows.map((r: any) => r.data.name)).toContain("Paneer Tikka");
    expect(ocrProcessed.data.job.document_id).toBeTruthy();
    expect((await owner.post(`/api/imports/${ocr.data.job.id}/cancel`)).status).toBe(200);
  }, 120000);

  pgTest("white-glove onboarding request flow works on PostgreSQL", async () => {
    const owner = state.owner as Client;
    const req = await owner.post("/api/onboarding-requests", { businessName: `PG White Glove ${state.tag}`, city: "Mumbai", notes: "PostgreSQL integration check" });
    expect(req.status).toBe(201);
    const id = req.data.request.id;
    expect(Array.isArray(req.data.tasks) && req.data.tasks.length > 0).toBe(true);
    const mine = await owner.get("/api/onboarding-requests/mine");
    expect(mine.status).toBe(200);
    expect(mine.data.request.id).toBe(id);
    expect((await owner.post(`/api/onboarding-requests/${id}/cancel`)).status).toBe(200);
  }, 120000);

  pgTest("full refund and cancellation of a fully refunded invoice work on PostgreSQL", async () => {
    const owner = state.owner as Client;
    const order = await owner.post("/api/orders", {
      branchId: state.branchA, orderType: "TAKEAWAY", clientUuid: `pg-refund-order-${stamp}`,
      items: [{ productId: state.productId, quantity: 1 }],
    });
    expect(order.status).toBe(201);
    const inv = await owner.post("/api/invoices", { orderId: order.data.order.id });
    expect(inv.status).toBe(201);
    const invoiceId = inv.data.invoice.id;
    expect(inv.data.invoice.total_paise).toBe(21000);
    const pay = await owner.post(`/api/invoices/${invoiceId}/payments`, { method: "CASH", amountPaise: 21000, idempotencyKey: `pg-refund-pay-${stamp}` });
    expect(pay.status).toBe(201);
    const refund = await owner.post(`/api/payments/${pay.data.payment.id}/refunds`, { amountPaise: 21000, reason: "PG full refund", idempotencyKey: `pg-refund-${stamp}` });
    expect(refund.status).toBe(201);
    expect(refund.data.refund.status).toBe("PROCESSED");
    const afterRefund = await owner.get(`/api/invoices/${invoiceId}`);
    expect(afterRefund.data.invoice.refunded_paise).toBe(21000);
    const cancel = await owner.post(`/api/invoices/${invoiceId}/cancel`, { reason: "PG fully refunded cancellation" });
    expect(cancel.status).toBe(200);
    expect(cancel.data.invoice.status).toBe("CANCELLED");
  }, 120000);

  pgTest("partial refund remediation on PostgreSQL: sequence, concurrency, idempotency, failure retry and isolation", async () => {
    const owner = state.owner as Client;
    const cat = await owner.post("/api/categories", { name: `PG Refund ${state.tag}`, sortOrder: 2 });
    expect(cat.status).toBe(201);
    const prod = await owner.post("/api/products", { name: "PG Refund Meal", categoryId: cat.data.id, pricePaise: 50000, taxRateBps: 0, hsn: "996331" });
    expect(prod.status).toBe(201);
    let seq = 0;
    const paidInvoice = async (client: Client, branchId: string, opts: { sandbox?: boolean } = {}) => {
      const order = await client.post("/api/orders", {
        branchId, orderType: "TAKEAWAY", clientUuid: `pg-refund-seq-${++seq}-${stamp}`,
        items: [{ productId: prod.data.id, quantity: 1 }],
      });
      expect(order.status).toBe(201);
      const inv = await client.post("/api/invoices", { orderId: order.data.order.id });
      expect(inv.status).toBe(201);
      expect(inv.data.invoice.total_paise).toBe(50000);
      const pay = await client.post(`/api/invoices/${inv.data.invoice.id}/payments`, {
        method: opts.sandbox ? "UPI" : "CASH", provider: opts.sandbox ? "SANDBOX" : undefined,
        amountPaise: 50000, idempotencyKey: `pg-refund-pay-${++seq}-${stamp}`,
      });
      expect(pay.status).toBe(201);
      return { invoice: inv.data.invoice, payment: pay.data.payment };
    };
    const payDetail = async (id: string) => {
      const r = await owner.get(`/api/payments/${id}`);
      expect(r.status).toBe(200);
      return r.data.payment;
    };
    const invDetail = async (id: string) => {
      const r = await owner.get(`/api/invoices/${id}`);
      expect(r.status).toBe(200);
      return r.data.invoice;
    };

    const mkStaff = async (label: string, roleCode: string, branchId: string) => {
      const email = `pg.refund.${label}.${stamp}@qa.onepos.test`;
      const created = await owner.post("/api/employees", { name: `PG Refund ${label}`, email, password: TEST_PASSWORD, roleCode, branchId });
      expect(created.status).toBe(201);
      const client = new Client();
      expect((await client.post("/api/auth/login", { email, password: TEST_PASSWORD })).status).toBe(200);
      return client;
    };
    const cashierA = await mkStaff("cashier.a", "cashier", state.branchA);
    const managerA = await mkStaff("manager.a", "branch_manager", state.branchA);

    // Exact ₹500 -> ₹100 -> ₹150 -> ₹250 sequence, then ₹1 rejected.
    const first = await paidInvoice(owner, state.branchA);
    const r1 = await owner.post(`/api/payments/${first.payment.id}/refunds`, { amountPaise: 10000, reason: "PG refund 100", idempotencyKey: `pg-r1-${stamp}` });
    expect(r1.status).toBe(201);
    expect(r1.data.refund.status).toBe("PROCESSED");
    let p = await payDetail(first.payment.id);
    expect([p.status, p.refunded_paise, p.refundable_paise]).toEqual(["PARTIALLY_REFUNDED", 10000, 40000]);
    const r2 = await owner.post(`/api/payments/${first.payment.id}/refunds`, { amountPaise: 15000, reason: "PG refund 150", idempotencyKey: `pg-r2-${stamp}` });
    expect(r2.status).toBe(201);
    expect(r2.data.refund.status).toBe("PROCESSED");
    p = await payDetail(first.payment.id);
    expect([p.status, p.refunded_paise, p.refundable_paise]).toEqual(["PARTIALLY_REFUNDED", 25000, 25000]);
    const r3 = await owner.post(`/api/payments/${first.payment.id}/refunds`, { amountPaise: 25000, reason: "PG refund 250", idempotencyKey: `pg-r3-${stamp}` });
    expect(r3.status).toBe(201);
    p = await payDetail(first.payment.id);
    expect([p.status, p.refunded_paise, p.refundable_paise, p.refund_status]).toEqual(["REFUNDED", 50000, 0, "REFUNDED"]);
    const extra = await owner.post(`/api/payments/${first.payment.id}/refunds`, { amountPaise: 100, reason: "PG refund 1 rejected" });
    expect(extra.status).toBe(409);
    expect(extra.data.code).toBe("ALREADY_REFUNDED");
    p = await payDetail(first.payment.id);
    expect(p.refunds.filter((r: any) => r.status === "PROCESSED").length).toBe(3);
    let inv = await invDetail(first.invoice.id);
    expect([inv.refunded_paise, inv.refund_status, inv.status]).toEqual([50000, "REFUNDED", "PAID"]);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").reduce((s: number, n: any) => s + n.amount_paise, 0)).toBe(50000);

    // Duplicate idempotency key returns the same refund and does not create another row.
    const idem = await paidInvoice(owner, state.branchA);
    const key = `pg-refund-idem-${stamp}`;
    const i1 = await owner.post(`/api/payments/${idem.payment.id}/refunds`, { amountPaise: 10000, reason: "PG idempotent", idempotencyKey: key });
    expect(i1.status).toBe(201);
    const i2 = await owner.post(`/api/payments/${idem.payment.id}/refunds`, { amountPaise: 10000, reason: "PG idempotent", idempotencyKey: key });
    expect(i2.status).toBe(200);
    expect(i2.data.duplicate).toBe(true);
    expect(i2.data.refund.id).toBe(i1.data.refund.id);
    p = await payDetail(idem.payment.id);
    expect(p.refunded_paise).toBe(10000);
    expect(p.refunds.filter((r: any) => r.status === "PROCESSED").length).toBe(1);

    // Two simultaneous refunds cannot exceed the refundable amount (row lock).
    const race = await paidInvoice(owner, state.branchA);
    const [c1, c2] = await Promise.all([
      owner.post(`/api/payments/${race.payment.id}/refunds`, { amountPaise: 30000, reason: "PG race A" }),
      owner.post(`/api/payments/${race.payment.id}/refunds`, { amountPaise: 30000, reason: "PG race B" }),
    ]);
    expect([c1.status, c2.status].sort()).toEqual([201, 400]);
    p = await payDetail(race.payment.id);
    expect([p.status, p.refunded_paise, p.refundable_paise]).toEqual(["PARTIALLY_REFUNDED", 30000, 20000]);
    expect(p.refunds.filter((r: any) => r.status === "PROCESSED").length).toBe(1);
    const finish = await owner.post(`/api/payments/${race.payment.id}/refunds`, { amountPaise: 20000, reason: "PG race remaining" });
    expect(finish.status).toBe(201);
    p = await payDetail(race.payment.id);
    expect([p.status, p.refunded_paise, p.refundable_paise]).toEqual(["REFUNDED", 50000, 0]);

    // Concurrent approvals of one pending refund create only one credit note.
    const approveRace = await paidInvoice(owner, state.branchA);
    const pending = await cashierA.post(`/api/payments/${approveRace.payment.id}/refunds`, { amountPaise: 20000, reason: "PG double approve" });
    expect(pending.status).toBe(201);
    expect(pending.data.refund.status).toBe("PENDING");
    expect((await cashierA.post(`/api/refunds/${pending.data.refund.id}/approve`)).status).toBe(403);
    const [ap1, ap2] = await Promise.all([
      managerA.post(`/api/refunds/${pending.data.refund.id}/approve`),
      owner.post(`/api/refunds/${pending.data.refund.id}/approve`),
    ]);
    expect([ap1.status, ap2.status].sort()).toEqual([200, 409]);
    inv = await invDetail(approveRace.invoice.id);
    expect(inv.refunded_paise).toBe(20000);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(1);

    // Sandbox refund failure leaves balances unchanged; retry succeeds.
    const sandbox = await paidInvoice(owner, state.branchA, { sandbox: true });
    const simOk = await owner.post(`/api/payments/${sandbox.payment.id}/simulate`, { outcome: "SUCCESS" });
    expect(simOk.status).toBe(200);
    const reqFail = await cashierA.post(`/api/payments/${sandbox.payment.id}/refunds`, { amountPaise: 20000, reason: "PG sandbox failed refund" });
    expect(reqFail.status).toBe(201);
    const failed = await owner.post(`/api/refunds/${reqFail.data.refund.id}/approve`, { simulateOutcome: "FAILURE" });
    expect(failed.status).toBe(409);
    expect(failed.data.code).toBe("REFUND_FAILED");
    expect(failed.data.refund.status).toBe("FAILED");
    p = await payDetail(sandbox.payment.id);
    expect([p.status, p.refunded_paise, p.refundable_paise]).toEqual(["SUCCESS", 0, 50000]);
    inv = await invDetail(sandbox.invoice.id);
    expect(inv.refunded_paise).toBe(0);
    const retryReq = await cashierA.post(`/api/payments/${sandbox.payment.id}/refunds`, { amountPaise: 20000, reason: "PG sandbox retry" });
    expect(retryReq.status).toBe(201);
    const retryOk = await owner.post(`/api/refunds/${retryReq.data.refund.id}/approve`, { simulateOutcome: "SUCCESS" });
    expect(retryOk.status).toBe(200);
    expect(retryOk.data.refund.status).toBe("PROCESSED");
    p = await payDetail(sandbox.payment.id);
    expect([p.status, p.refunded_paise, p.refundable_paise]).toEqual(["PARTIALLY_REFUNDED", 20000, 30000]);

    // Cross-tenant refund isolation on PostgreSQL (branch isolation is covered by the role-matrix test).
    const other = new Client();
    expect((await other.post("/api/auth/login", { email: state.otherEmail, password: TEST_PASSWORD })).status).toBe(200);
    expect((await other.post(`/api/payments/${sandbox.payment.id}/refunds`, { amountPaise: 1000, reason: "PG cross tenant refund" })).status).toBe(404);
    const otherRefunds = await other.get("/api/refunds?status=ALL");
    expect(otherRefunds.status).toBe(200);
    expect(otherRefunds.data.items.some((r: any) => r.payment_id === sandbox.payment.id)).toBe(false);
    expect((await other.post(`/api/refunds/${reqFail.data.refund.id}/approve`)).status).toBe(404);
  }, 180000);

  pgTest("role matrix and branch/tenant isolation across business modules on PostgreSQL", async () => {
    const owner = state.owner as Client;
    const mkStaff = async (label: string, roleCode: string) => {
      const email = `pg.${label}.${stamp}@qa.onepos.test`;
      const created = await owner.post("/api/employees", { name: `PG ${label}`, email, password: TEST_PASSWORD, roleCode, branchId: state.branchA });
      expect(created.status).toBe(201);
      const client = new Client();
      expect((await client.post("/api/auth/login", { email, password: TEST_PASSWORD })).status).toBe(200);
      expect((await client.get("/api/auth/me")).data.role.code).toBe(roleCode);
      return { client, email, id: created.data.id as string };
    };
    const waiter = await mkStaff("waiter", "waiter");
    const cashier = await mkStaff("cashier", "cashier");
    const kitchen = await mkStaff("kitchen", "kitchen");
    const invMgr = await mkStaff("inventory", "inventory_manager");

    const mgr = new Client();
    expect((await mgr.post("/api/auth/login", { email: `pg.mgr.${stamp}@qa.onepos.test`, password: TEST_PASSWORD })).status).toBe(200);
    const other = new Client();
    expect((await other.post("/api/auth/login", { email: state.otherEmail, password: TEST_PASSWORD })).status).toBe(200);

    const table = await owner.post("/api/tables", { tableNumber: `PGW${state.tag}`, capacity: 2, branchId: state.branchA });
    expect(table.status).toBe(201);
    const waiterOrder = await waiter.client.post("/api/orders", {
      branchId: state.branchA, tableId: table.data.id, orderType: "DINE_IN", clientUuid: `pg-waiter-${stamp}`,
      items: [{ productId: state.productId, quantity: 1 }],
    });
    expect(waiterOrder.status).toBe(201);
    const orderId = waiterOrder.data.order.id;

    // Waiter: own branch floor access; no billing, cash, stock, reports, staff, documents or imports.
    expect((await waiter.client.get("/api/tables")).status).toBe(200);
    expect((await waiter.client.get(`/api/orders/${orderId}`)).status).toBe(200);
    expect((await waiter.client.post("/api/invoices", { orderId })).status).toBe(403);
    expect((await waiter.client.get("/api/inventory")).status).toBe(403);
    expect((await waiter.client.get("/api/reports/daily-sales")).status).toBe(403);
    expect((await waiter.client.get("/api/employees")).status).toBe(403);
    expect((await waiter.client.get("/api/documents")).status).toBe(403);
    expect((await waiter.client.get("/api/imports")).status).toBe(403);

    // Customer and supplier records for isolation checks.
    const customer = await owner.post("/api/customers", { name: `PG Customer ${state.tag}`, phone: `9${String(stamp).slice(-9)}` });
    expect(customer.status).toBe(201);
    const customerId = customer.data.id;
    const supplier = await owner.post("/api/suppliers", { name: `PG Supplier ${state.tag}` });
    expect(supplier.status).toBe(201);
    const supplierId = supplier.data.id;

    // Cashier: billing and payment on own branch; no stock, reports, branch admin or refund approval.
    const inv = await cashier.client.post("/api/invoices", { orderId, customerId });
    expect(inv.status).toBe(201);
    expect(inv.data.invoice.total_paise).toBe(21000);
    const invoiceId = inv.data.invoice.id;
    const pay = await cashier.client.post(`/api/invoices/${invoiceId}/payments`, { method: "CASH", amountPaise: 21000, idempotencyKey: `pg-role-pay-${stamp}` });
    expect(pay.status).toBe(201);
    const paymentId = pay.data.payment.id;
    expect((await cashier.client.get(`/api/payments/${paymentId}`)).status).toBe(200);
    expect((await cashier.client.post("/api/branches", { name: "No Branch", code: `N${state.tag}` })).status).toBe(403);
    expect((await cashier.client.get("/api/inventory")).status).toBe(403);
    expect((await cashier.client.get("/api/reports/daily-sales")).status).toBe(403);
    const refund = await cashier.client.post(`/api/payments/${paymentId}/refunds`, { amountPaise: 500, reason: "PG cashier refund request" });
    expect(refund.status).toBe(201);
    const refundId = refund.data.refund.id;
    expect((await cashier.client.post(`/api/refunds/${refundId}/approve`)).status).toBe(403);

    // Kitchen: KOT board and status only.
    const board = await kitchen.client.get(`/api/kitchen/board?branchId=${state.branchA}`);
    expect(board.status).toBe(200);
    const ticket = board.data.tickets.find((t: any) => t.order_id === orderId);
    expect(ticket).toBeTruthy();
    expect((await kitchen.client.call("PATCH", `/api/kitchen/tickets/${ticket.id}`, { status: "ACCEPTED" })).status).toBe(200);
    expect((await kitchen.client.get("/api/orders")).status).toBe(403);
    expect((await kitchen.client.get("/api/invoices")).status).toBe(403);
    expect((await kitchen.client.get("/api/payments")).status).toBe(403);

    // Inventory manager: stock, suppliers and reports; no payments or staff admin.
    const invA = await invMgr.client.get(`/api/inventory?branchId=${state.branchA}`);
    expect(invA.status).toBe(200);
    expect(invA.data.items.find((i: any) => i.id === state.ingredientId).quantity).toBeGreaterThan(0);
    expect((await invMgr.client.get("/api/suppliers")).status).toBe(200);
    expect((await invMgr.client.post("/api/suppliers", { name: `PG Managed Supplier ${state.tag}` })).status).toBe(201);
    expect((await invMgr.client.get("/api/payments")).status).toBe(403);
    expect((await invMgr.client.get("/api/employees")).status).toBe(403);
    expect((await invMgr.client.get("/api/reports/daily-sales")).status).toBe(200);

    // Smart Import job at branch A for cross-branch/cross-tenant checks.
    const importJob = await owner.post("/api/imports", {
      importType: "menu", title: "PG isolation import", branchId: state.branchA,
      text: "Category,Item name,Price (₹),Tax %,Veg\nPG Isolated,PG Isolated Dish,150,5,Yes",
    });
    expect(importJob.status).toBe(201);
    const importId = importJob.data.job.id;

    // Branch B manager cannot read or change branch A records.
    expect((await mgr.get(`/api/orders/${orderId}`)).status).toBe(403);
    expect((await mgr.post(`/api/orders/${orderId}/request-bill`)).status).toBe(403);
    expect((await mgr.post(`/api/orders/${orderId}/cancel`, { reason: "PG cross branch cancel" })).status).toBe(403);
    expect((await mgr.get(`/api/invoices/${invoiceId}`)).status).toBe(403);
    const mgrInvoices = await mgr.get(`/api/invoices?branchId=${state.branchA}`);
    expect(mgrInvoices.status).toBe(200);
    expect(mgrInvoices.data.items.some((i: any) => i.id === invoiceId)).toBe(false);
    expect((await mgr.get(`/api/payments/${paymentId}`)).status).toBe(403);
    expect((await mgr.post(`/api/invoices/${invoiceId}/payments`, { method: "CASH", amountPaise: 100 })).status).toBe(403);
    expect((await mgr.post(`/api/payments/${paymentId}/refunds`, { amountPaise: 100, reason: "PG cross branch refund" })).status).toBe(403);
    expect((await mgr.post(`/api/refunds/${refundId}/approve`)).status).toBe(403);
    const mgrEmployees = await mgr.get(`/api/employees?branchId=${state.branchA}`);
    expect(mgrEmployees.status).toBe(200);
    expect(mgrEmployees.data.items.some((e: any) => e.login_email === waiter.email)).toBe(false);
    expect((await mgr.put(`/api/employees/${waiter.id}`, { name: "Cross Branch Edit" })).status).toBe(403);
    expect((await mgr.post(`/api/employees/${waiter.id}/reset-password`, { newPassword: `${TEST_PASSWORD}-hacked` })).status).toBe(403);
    expect((await mgr.get(`/api/employees/${waiter.id}/activity`)).status).toBe(403);
    const mgrCustomer = await mgr.get(`/api/customers/${customerId}`);
    expect(mgrCustomer.status).toBe(200);
    expect(mgrCustomer.data.invoices.some((i: any) => i.id === invoiceId)).toBe(false);
    // A branch-scoped manager cannot force another branch: explicit foreign branch is rejected.
    expect((await mgr.get(`/api/inventory?branchId=${state.branchA}`)).status).toBe(403);
    const mgrInv = await mgr.get("/api/inventory");
    expect(mgrInv.status).toBe(200);
    expect(mgrInv.data.branchId).toBe(state.branchB);
    expect(mgrInv.data.items.find((i: any) => i.id === state.ingredientId).quantity).toBe(0);
    const mgrReport = await mgr.get(`/api/reports/daily-sales?branchId=${state.branchA}`);
    expect(mgrReport.status).toBe(200);
    expect(mgrReport.data.summary.find((s: any) => s.label === "Gross sales")?.value).toBe(0);
    expect(state.docId).toBeTruthy();
    expect((await mgr.get(`/api/documents/${state.docId}`)).status).toBe(403);
    expect((await mgr.get(`/api/documents/${state.docId}/download`)).status).toBe(403);
    expect((await mgr.get(`/api/imports/${importId}`)).status).toBe(403);
    expect((await mgr.post(`/api/imports/${importId}/cancel`)).status).toBe(403);
    const mgrImports = await mgr.get("/api/imports");
    expect(mgrImports.status).toBe(200);
    expect(mgrImports.data.items.some((j: any) => j.id === importId)).toBe(false);
    // A branch-scoped manager cannot create an import for another branch.
    expect((await mgr.post("/api/imports", {
      importType: "menu", title: "PG cross branch import", branchId: state.branchA,
      text: "Category,Item name,Price (₹),Tax %,Veg\nPG A,PG A Dish,120,5,Yes",
    })).status).toBe(403);
    const mgrImport = await mgr.post("/api/imports", {
      importType: "menu", title: "PG branch B import", branchId: state.branchB,
      text: "Category,Item name,Price (₹),Tax %,Veg\nPG B,PG B Dish,120,5,Yes",
    });
    expect(mgrImport.status).toBe(201);
    expect(mgrImport.data.job.branch_id).toBe(state.branchB);
    expect((await mgr.post(`/api/imports/${mgrImport.data.job.id}/cancel`)).status).toBe(200);

    // Another tenant cannot see or mutate any of these records.
    expect((await other.get(`/api/orders/${orderId}`)).status).toBe(404);
    expect((await other.get(`/api/invoices/${invoiceId}`)).status).toBe(404);
    expect((await other.get(`/api/payments/${paymentId}`)).status).toBe(404);
    expect((await other.post(`/api/payments/${paymentId}/refunds`, { amountPaise: 100, reason: "PG cross tenant refund" })).status).toBe(404);
    expect((await other.post(`/api/refunds/${refundId}/approve`)).status).toBe(404);
    const otherEmployees = await other.get("/api/employees");
    expect(otherEmployees.status).toBe(200);
    expect(otherEmployees.data.items.some((e: any) => e.login_email === waiter.email)).toBe(false);
    expect((await other.get(`/api/employees/${waiter.id}/activity`)).status).toBe(404);
    expect((await other.get(`/api/customers/${customerId}`)).status).toBe(404);
    expect((await other.put(`/api/suppliers/${supplierId}`, { name: "Hacked Supplier" })).status).toBe(404);
    const otherSuppliers = await other.get("/api/suppliers");
    expect(otherSuppliers.status).toBe(200);
    expect(otherSuppliers.data.items.some((s: any) => s.id === supplierId)).toBe(false);
    const otherInv = await other.get("/api/inventory");
    expect(otherInv.status).toBe(200);
    expect(otherInv.data.items.some((i: any) => i.id === state.ingredientId)).toBe(false);
    const otherReport = await other.get("/api/reports/daily-sales");
    expect(otherReport.status).toBe(200);
    expect(otherReport.data.summary.find((s: any) => s.label === "Gross sales")?.value).toBe(0);
    expect((await other.get(`/api/documents/${state.docId}`)).status).toBe(404);
    expect((await other.get(`/api/documents/${state.docId}/download`)).status).toBe(404);
    expect((await other.get(`/api/imports/${importId}`)).status).toBe(404);
    expect((await other.post(`/api/imports/${importId}/cancel`)).status).toBe(404);

    // Owner approves the pending refund in the correct branch.
    const approved = await owner.post(`/api/refunds/${refundId}/approve`);
    expect(approved.status).toBe(200);

    // Implementation specialist and platform administrator boundaries.
    const specialist = new Client();
    expect((await specialist.post("/api/auth/login", { email: "specialist@demo.onepos.app", password: "Demo@1234" })).status).toBe(200);
    expect((await specialist.get("/api/auth/me")).data.role.code).toBe("implementation_specialist");
    expect((await specialist.get("/api/impl/overview")).status).toBe(200);
    expect((await specialist.get("/api/organisation")).status).toBe(403);
    expect((await specialist.get("/api/employees")).status).toBe(403);
    expect((await specialist.get("/api/platform/overview")).status).toBe(403);
    const platform = new Client();
    expect((await platform.post("/api/auth/login", { email: "platform@demo.onepos.app", password: "Demo@1234" })).status).toBe(200);
    const platformOverview = await platform.get("/api/platform/overview");
    expect(platformOverview.status).toBe(200);
    expect(Array.isArray(platformOverview.data.tenants)).toBe(true);
    expect((await owner.get("/api/platform/overview")).status).toBe(403);
  }, 180000);

  pgTest("public website leads: validation, spam protection, dedupe, idempotency and platform-only access on PostgreSQL", async () => {
    const anon = new Client();
    const cfg = await anon.get("/api/public/site-config");
    expect(cfg.status).toBe(200);
    expect(cfg.data.demo.selfServiceBooking).toBe(false);
    expect(cfg.data.contact).toHaveProperty("email");

    const leadTag = `${stamp}`;
    const phone = `98${String(stamp).slice(-8)}`;
    const email = `pg.lead.${leadTag}@qa.onepos.test`;
    const base = {
      name: "PG Lead Owner",
      businessName: `PG Lead Kitchen ${leadTag}`,
      phone,
      email,
      businessType: "Restaurant",
      branchCount: 2,
      message: "PostgreSQL integration website enquiry with enough characters.",
    };
    let ipN = 0;
    const ip = () => ({ "x-forwarded-for": `203.0.113.${100 + ((ipN++) % 100)}` });

    // Honeypot and validation reject spam without storing records.
    const spam = await anon.post("/api/public/enquiries", { ...base, website: "http://spam.example" }, ip());
    expect(spam.status).toBe(400);
    expect(spam.data.code).toBe("SPAM_REJECTED");
    const invalid = await anon.post("/api/public/enquiries", { ...base, email: "not-an-email" }, ip());
    expect(invalid.status).toBe(400);

    // Enquiry create, idempotent retry, dedupe and idempotency conflict.
    const key = `pg-web-${stamp}-enq`;
    const created = await anon.post("/api/public/enquiries", { ...base, idempotencyKey: key, sourcePage: "/contact" }, ip());
    expect(created.status).toBe(201);
    expect(created.data.reference).toMatch(/^ENQ-/);
    expect(created.data.duplicate).toBe(false);
    expect(JSON.stringify(created.data)).not.toContain(email);
    const retry = await anon.post("/api/public/enquiries", { ...base, idempotencyKey: key, sourcePage: "/contact" }, ip());
    expect(retry.status).toBe(200);
    expect(retry.data.duplicate).toBe(true);
    expect(retry.data.reference).toBe(created.data.reference);
    const dedupe = await anon.post("/api/public/enquiries", { ...base, sourcePage: "/contact" }, ip());
    expect(dedupe.status).toBe(200);
    expect(dedupe.data.duplicate).toBe(true);
    expect(dedupe.data.reference).toBe(created.data.reference);
    const conflict = await anon.post("/api/public/enquiries", { ...base, email: `pg.lead.conflict.${leadTag}@qa.onepos.test`, message: "Different request using the same key.", idempotencyKey: key }, ip());
    expect(conflict.status).toBe(409);
    expect(conflict.data.code).toBe("IDEMPOTENCY_CONFLICT");

    // Demo request: past preferred date rejected; valid request stored.
    const future = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const demoEmail = `pg.demo.${leadTag}@qa.onepos.test`;
    const demoPhone = `97${String(stamp).slice(-8)}`;
    const past = await anon.post("/api/public/demo-requests", { ...base, email: demoEmail, phone: demoPhone, preferredDate: "2020-01-01" }, ip());
    expect(past.status).toBe(400);
    expect(past.data.code).toBe("PREFERRED_DATE_PAST");
    const demo = await anon.post("/api/public/demo-requests", {
      name: "PG Demo Owner",
      businessName: `PG Demo Kitchen ${leadTag}`,
      phone: demoPhone,
      email: demoEmail,
      businessType: "Cloud kitchen",
      branchCount: 1,
      preferredDate: future,
      preferredTime: "Morning (10 am - 1 pm)",
      idempotencyKey: `pg-web-${stamp}-demo`,
    }, ip());
    expect(demo.status).toBe(201);
    expect(demo.data.reference).toMatch(/^DEMO-/);

    // No public read endpoints; restaurant owner cannot access platform leads.
    expect((await anon.get("/api/platform/leads")).status).toBe(401);
    expect((await anon.get("/api/public/enquiries")).status).toBe(404);
    expect((await anon.get("/api/public/enquiries/" + encodeURIComponent(created.data.reference))).status).toBe(404);
    // Use the suite owner when the full file runs; when filtered, create an isolated QA owner for the 403 check.
    let owner = state.owner as Client | undefined;
    if (!owner) {
      owner = new Client();
      const ownerEmail = `pg.leadowner.${leadTag}@qa.onepos.test`;
      const leadProv = await provisionOwnerViaPlatform(BASE, {
        ownerName: "PG Lead Owner Account",
        ownerEmail,
        password: TEST_PASSWORD,
        businessName: `PG Lead Owner Kitchen ${leadTag}`,
        addressLine1: "1 Lead Way",
        city: "Mumbai",
        state: "Maharashtra",
        stateCode: "27",
        pincode: "400001",
        phone: "9000055555",
        branchName: "Lead Main",
        branchCode: `WL${leadTag.slice(-4)}`,
        invoicePrefix: "WL",
      });
      owner.cookie = leadProv.cookie;
      state.owner = owner;
    }
    expect((await owner.get("/api/platform/leads")).status).toBe(403);
    expect((await owner.get(`/api/platform/leads/${encodeURIComponent(created.data.reference)}`)).status).toBe(403);
    expect((await owner.patch(`/api/platform/leads/${encodeURIComponent(created.data.reference)}`, { status: "CONTACTED" })).status).toBe(403);

    // Platform administrator lists, filters, reads detail, updates status/notes and sees the audit trail.
    const platform = new Client();
    expect((await platform.post("/api/auth/login", { email: "platform@demo.onepos.app", password: "Demo@1234" })).status).toBe(200);
    const list = await platform.get(`/api/platform/leads?q=${encodeURIComponent(created.data.reference)}`);
    expect(list.status).toBe(200);
    expect(list.data.items.length).toBe(1);
    const lead = list.data.items[0];
    expect(lead.email).toBe(email);
    expect(lead.status).toBe("NEW");
    const byType = await platform.get(`/api/platform/leads?q=${encodeURIComponent(demoEmail)}&type=DEMO_REQUEST&status=NEW`);
    expect(byType.status).toBe(200);
    expect(byType.data.items.length).toBe(1);
    expect(byType.data.items[0].reference).toBe(demo.data.reference);
    const detail = await platform.get(`/api/platform/leads/${lead.id}`);
    expect(detail.status).toBe(200);
    expect(detail.data.events.some((e: any) => e.eventType === "WEBSITE_ENQUIRY_RECEIVED")).toBe(true);
    const updated = await platform.patch(`/api/platform/leads/${lead.id}`, { status: "CONTACTED", internalNotes: "PG integration QA lead; follow-up logged." });
    expect(updated.status).toBe(200);
    expect(updated.data.lead.status).toBe("CONTACTED");
    expect(updated.data.lead.internal_notes).toBe("PG integration QA lead; follow-up logged.");
    expect(updated.data.lead.status_updated_by).toBe("Platform Admin");
    expect(updated.data.events.some((e: any) => e.eventType === "WEBSITE_LEAD_UPDATED" && e.metadata?.toStatus === "CONTACTED")).toBe(true);
    expect((await platform.patch(`/api/platform/leads/${lead.id}`, { status: "NOT_A_STATUS" })).status).toBe(400);

    // Close the two QA leads so they do not appear as new business enquiries; no existing data is touched.
    expect((await platform.patch(`/api/platform/leads/${lead.id}`, { status: "CLOSED", internalNotes: "QA integration lead - closed, no follow-up needed." })).status).toBe(200);
    const demoLeadId = byType.data.items[0].id;
    expect((await platform.patch(`/api/platform/leads/${demoLeadId}`, { status: "CLOSED", internalNotes: "QA integration lead - closed, no follow-up needed." })).status).toBe(200);
    expect([403, 404]).toContain((await platform.get("/api/invoices")).status);
  }, 120000);
});

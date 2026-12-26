/**
 * KAROBIX security, tax and isolation regression tests.
 * Uses an isolated temporary SQLite database and temporary upload folder.
 * Never touches data/onepos.db.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { provisionOwnerViaPlatform } from "./provision-helpers";
import { randomUUID } from "node:crypto";
import { Database } from "bun:sqlite";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { computeLineTax } from "../lib/tax";
import { decryptSecret, encryptSecret } from "../lib/crypto";
import { HttpError } from "../lib/util";
import { MAX_MULTIPART_BYTES, MAX_UPLOAD_BYTES } from "../lib/upload";

const PORT = 3197;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DB = "data/test-security.db";
const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const TEST_PASSWORD = `Test-${randomUUID()}`;
const UPLOAD_DIR = join(tmpdir(), `kb-security-uploads-${Date.now()}`);
let proc: ReturnType<typeof Bun.spawn>;

class Client {
  cookie = "";
  token = "";
  last: any = null;
  async call(method: string, path: string, body?: any, headers: Record<string, string> = {}) {
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined && !isForm ? { "content-type": "application/json" } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const m = /onepos_session=([^;]*)/.exec(sc);
      if (m) {
        this.cookie = m[1] ? `onepos_session=${m[1]}` : "";
        this.token = m[1] ?? "";
      }
    }
    const ct = res.headers.get("content-type") ?? "";
    const data: any = ct.includes("json") ? await res.json() : await res.text();
    this.last = data;
    return { status: res.status, data, headers: res.headers };
  }
  get(p: string) { return this.call("GET", p); }
  post(p: string, b?: any) { return this.call("POST", p, b ?? {}); }
  put(p: string, b?: any) { return this.call("PUT", p, b ?? {}); }
  postForm(p: string, form: FormData) { return this.call("POST", p, form); }
}

async function login(email: string, password: string): Promise<Client> {
  const c = new Client();
  const r = await c.post("/api/auth/login", { email, password });
  expect(r.status).toBe(200);
  return c;
}

async function waitForServer(url: string) {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {}
    await Bun.sleep(250);
  }
  throw new Error("Test server did not start");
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
      DEMO_MODE: "true",
      ALLOW_DEMO_RESET: "true",
      NODE_ENV: "test",
      PAYMENT_SECRETS_ENCRYPTION_KEY: SECRET_KEY,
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
const state: any = {};

function tableForm(fields: Record<string, string>, file?: { name: string; content: Buffer | string; type: string }) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  if (file) form.append("file", new File([file.content], file.name, { type: file.type }));
  return form;
}

describe("Tax arithmetic (independent checks in paise)", () => {
  test("tax-exclusive line adds GST on top with CGST/SGST split", () => {
    const r = computeLineTax(10500, 500, false);
    expect(r.taxablePaise).toBe(10500);
    expect(r.taxPaise).toBe(525);
    expect(r.cgstPaise).toBe(262);
    expect(r.sgstPaise).toBe(263);
    expect(r.igstPaise).toBe(0);
    expect(r.grossPaise).toBe(11025);
  });

  test("tax-inclusive line backs out GST with zero rounding drift", () => {
    const r = computeLineTax(10500, 500, true);
    expect(r.taxablePaise).toBe(10000);
    expect(r.taxPaise).toBe(500);
    expect(r.cgstPaise).toBe(250);
    expect(r.sgstPaise).toBe(250);
    expect(r.grossPaise).toBe(10500);
    expect(r.taxablePaise + r.taxPaise).toBe(10500);
  });

  test("different rates, discount amount and rounding stay accurate to the paise", () => {
    const a = computeLineTax(9000, 500, true); // discounted net on an inclusive 5% item
    expect(a.taxablePaise).toBe(8571);
    expect(a.taxPaise).toBe(429);
    expect(a.taxablePaise + a.taxPaise).toBe(9000);
    const b = computeLineTax(999, 1200, true);
    expect(b.taxablePaise + b.taxPaise).toBe(999);
    expect(b.cgstPaise + b.sgstPaise).toBe(b.taxPaise);
    const c = computeLineTax(18000, 1800, false);
    expect(c.taxPaise).toBe(3240);
    expect(c.grossPaise).toBe(21240);
    expect(computeLineTax(10000, 0, true).taxPaise).toBe(0);
  });
});

describe("Payment gateway secret encryption", () => {
  test("AES-256-GCM round trip and tamper detection", () => {
    const prev = process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
    process.env.PAYMENT_SECRETS_ENCRYPTION_KEY = SECRET_KEY;
    try {
      const enc = encryptSecret("super_secret_value");
      expect(enc.startsWith("enc:v1:")).toBe(true);
      expect(enc).not.toContain("super_secret_value");
      expect(decryptSecret(enc)).toBe("super_secret_value");
      const parts = enc.split(":");
      const tampered = `${parts.slice(0, 3).join(":")}:${parts[3].slice(0, -2)}AA`;
      let threw = false;
      try { decryptSecret(tampered); } catch (err) { threw = true; expect((err as any).status).toBe(500); }
      expect(threw).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
      else process.env.PAYMENT_SECRETS_ENCRYPTION_KEY = prev;
    }
  });

  test("missing encryption key fails safely instead of storing plaintext", () => {
    const prev = process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
    delete process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
    try {
      let err: any = null;
      try { encryptSecret("cannot_store_this"); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(HttpError);
      expect(err.code).toBe("CRYPTO_CONFIG_ERROR");
      expect(String(err.message)).not.toContain("cannot_store_this");
    } finally {
      if (prev !== undefined) process.env.PAYMENT_SECRETS_ENCRYPTION_KEY = prev;
    }
  });

});

describe("KAROBIX API security and financial regression", () => {
  test("setup: register owner, create two branches, menu and staff", async () => {
    const owner = new Client();
    state.ownerEmail = `sec.owner.${stamp}@qa.onepos.test`;
    const prov = await provisionOwnerViaPlatform(BASE, {
      ownerName: "Security Owner",
      ownerEmail: state.ownerEmail,
      password: TEST_PASSWORD,
      businessName: "Security Spice Co",
      legalName: "Security Spice Co Pvt Ltd",
      addressLine1: "10 Audit Street",
      city: "Hyderabad",
      state: "Telangana",
      stateCode: "36",
      pincode: "500001",
      phone: "9000011111",
      branchName: "Branch Alpha",
      branchCode: "ALP",
      invoicePrefix: "SEC",
      taxRateBps: 500,
    });
    owner.cookie = prov.cookie;
    state.owner = owner;
    state.tenantId = prov.tenantId;
    state.branchA = prov.branchId;
    const b = await owner.post("/api/branches", { name: "Branch Beta", code: "BET", city: "Secunderabad" });
    expect(b.status).toBe(201);
    state.branchB = b.data.id;
    const cat = await owner.post("/api/categories", { name: "Meals", sortOrder: 1 });
    expect(cat.status).toBe(201);
    state.categoryId = cat.data.id;
    const pInc = await owner.post("/api/products", { name: "Inclusive Thali", categoryId: state.categoryId, pricePaise: 10500, taxRateBps: 500, hsn: "996331" });
    const pExc = await owner.post("/api/products", { name: "Exclusive Thali", categoryId: state.categoryId, pricePaise: 10500, taxRateBps: 500, hsn: "996331" });
    expect([pInc.status, pExc.status]).toEqual([201, 201]);
    state.productInc = pInc.data.id;
    state.productExc = pExc.data.id;
    state.tableA1 = (await owner.post("/api/tables", { tableNumber: "A1", capacity: 4, branchId: state.branchA })).data.id;
    state.tableA2 = (await owner.post("/api/tables", { tableNumber: "A2", capacity: 4, branchId: state.branchA })).data.id;
    state.tableB1 = (await owner.post("/api/tables", { tableNumber: "B1", capacity: 4, branchId: state.branchB })).data.id;
  });

  test("tax-inclusive price flows through order, invoice and HSN with paise accuracy", async () => {
    const setProfile = await state.owner.put("/api/organisation", {
      trade_name: "Security Spice Co", legal_name: "Security Spice Co Pvt Ltd", tax_inclusive: true, service_charge_enabled: false, loyalty_enabled: false,
    });
    expect(setProfile.status).toBe(200);
    const order = await state.owner.post("/api/orders", {
      branchId: state.branchA, tableId: state.tableA1, orderType: "DINE_IN", clientUuid: `sec-inc-${stamp}`,
      items: [{ productId: state.productInc, quantity: 1 }],
    });
    expect(order.status).toBe(201);
    expect(order.data.order.subtotal_paise).toBe(10000);
    expect(order.data.order.tax_paise).toBe(500);
    expect(order.data.order.total_paise).toBe(10500);
    const inv = await state.owner.post("/api/invoices", { orderId: order.data.order.id });
    expect(inv.status).toBe(201);
    const invoice = inv.data.invoice;
    state.inclusiveInvoice = invoice;
    expect(invoice.subtotal_paise).toBe(10000);
    expect(invoice.tax_paise).toBe(500);
    expect(invoice.cgst_paise).toBe(250);
    expect(invoice.sgst_paise).toBe(250);
    expect(invoice.igst_paise).toBe(0);
    expect(invoice.total_paise).toBe(10500);
    expect(invoice.tax_inclusive).toBe(1);
    expect(invoice.items[0].tax_paise).toBe(500);
    expect(invoice.items[0].cgst_paise).toBe(250);
    expect(invoice.items[0].sgst_paise).toBe(250);
    expect(invoice.items[0].hsn).toBe("996331");
  });

  test("tax-exclusive price adds GST on top through order and invoice", async () => {
    const setProfile = await state.owner.put("/api/organisation", {
      trade_name: "Security Spice Co", legal_name: "Security Spice Co Pvt Ltd", tax_inclusive: false, service_charge_enabled: false, loyalty_enabled: false,
    });
    expect(setProfile.status).toBe(200);
    const order = await state.owner.post("/api/orders", {
      branchId: state.branchA, tableId: state.tableA2, orderType: "DINE_IN", clientUuid: `sec-exc-${stamp}`,
      items: [{ productId: state.productExc, quantity: 1 }],
    });
    expect(order.status).toBe(201);
    expect(order.data.order.subtotal_paise).toBe(10500);
    expect(order.data.order.tax_paise).toBe(525);
    expect(order.data.order.total_paise).toBe(11025);
    const inv = await state.owner.post("/api/invoices", { orderId: order.data.order.id });
    expect(inv.status).toBe(201);
    const invoice = inv.data.invoice;
    expect(invoice.subtotal_paise).toBe(10500);
    expect(invoice.tax_paise).toBe(525);
    expect(invoice.cgst_paise).toBe(262);
    expect(invoice.sgst_paise).toBe(263);
    expect(invoice.round_off_paise).toBe(-25);
    expect(invoice.total_paise).toBe(11000);
    expect(invoice.subtotal_paise + invoice.tax_paise + invoice.round_off_paise).toBe(invoice.total_paise);
    expect(invoice.tax_inclusive).toBe(0);
  });

  test("fully refunded invoice can be cancelled with a complete audit trail", async () => {
    const invoice = state.inclusiveInvoice;
    const pay = await state.owner.post(`/api/invoices/${invoice.id}/payments`, { method: "CASH", amountPaise: 10500, idempotencyKey: `sec-full-pay-${stamp}` });
    expect(pay.status).toBe(201);
    expect(pay.data.payment.status).toBe("SUCCESS");
    const refund = await state.owner.post(`/api/payments/${pay.data.payment.id}/refunds`, { amountPaise: 10500, reason: "Full refund test" });
    expect(refund.status).toBe(201);
    expect(refund.data.refund.status).toBe("PROCESSED");
    let after = (await state.owner.get(`/api/invoices/${invoice.id}`)).data.invoice;
    expect(after.refunded_paise).toBe(10500);
    expect(after.payments.find((p: any) => p.id === pay.data.payment.id).status).toBe("REFUNDED");

    const cancel = await state.owner.post(`/api/invoices/${invoice.id}/cancel`, { reason: "Fully refunded order" });
    expect(cancel.status).toBe(200);
    expect(cancel.data.invoice.status).toBe("CANCELLED");
    expect(cancel.data.invoice.credit_notes.some((n: any) => n.kind === "CANCELLATION" && n.amount_paise === 0)).toBe(true);
    expect(cancel.data.invoice.credit_notes.some((n: any) => n.kind === "REFUND" && n.amount_paise === 10500)).toBe(true);
    // Invalid state: payment cannot be recorded again on the cancelled invoice.
    expect((await state.owner.post(`/api/invoices/${invoice.id}/payments`, { method: "CASH", amountPaise: 100 })).status).toBe(409);

    const logs = (await state.owner.get("/api/audit-logs?limit=200")).data.items.map((l: any) => l.event_type);
    expect(logs).toContain("REFUND_PROCESSED");
    expect(logs).toContain("INVOICE_CANCELLED");
  });

  test("gateway secrets are encrypted in the database and never returned by the API", async () => {
    const saved = await state.owner.put("/api/integrations/gateways/razorpay", {
      mode: "SANDBOX", enabled: false, keyId: "rzp_test_abc", keySecret: "plain_secret_should_not_store", webhookSecret: "whsec_should_not_store",
    });
    expect(saved.status).toBe(200);
    expect(saved.data.gateway.hasKeySecret).toBe(true);
    expect(JSON.stringify(saved.data)).not.toContain("plain_secret_should_not_store");
    expect(JSON.stringify(saved.data)).not.toContain("whsec_should_not_store");
    const db = new Database(TEST_DB, { readonly: true });
    const row = db.query("SELECT key_secret, webhook_secret FROM payment_gateway_configs WHERE tenant_id = ? AND provider = 'RAZORPAY'").get(state.tenantId) as any;
    db.close();
    expect(row.key_secret.startsWith("enc:v1:")).toBe(true);
    expect(row.webhook_secret.startsWith("enc:v1:")).toBe(true);
    expect(row.key_secret).not.toContain("plain_secret_should_not_store");
    const prev = process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
    process.env.PAYMENT_SECRETS_ENCRYPTION_KEY = SECRET_KEY;
    try {
      expect(decryptSecret(row.key_secret)).toBe("plain_secret_should_not_store");
      expect(decryptSecret(row.webhook_secret)).toBe("whsec_should_not_store");
    } finally {
      if (prev === undefined) delete process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
      else process.env.PAYMENT_SECRETS_ENCRYPTION_KEY = prev;
    }
  });

  test("legacy plaintext gateway rows are encrypted by the migration script and retries are idempotent", async () => {
    const db = new Database(TEST_DB);
    db.exec("PRAGMA busy_timeout = 5000;");
    expect(state.tenantId).toBeTruthy();
    db.query(
      `INSERT INTO payment_gateway_configs (id, tenant_id, provider, mode, key_id, key_secret, webhook_secret, enabled, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`,
    ).run("legacy_gw_1", state.tenantId, "CASHFREE", "SANDBOX", "cf_test", "legacy_plain_secret", "legacy_plain_webhook", 0, new Date().toISOString());
    db.close();
    const run = () =>
      Bun.spawnSync(["bun", "run", "scripts/migrate-payment-secrets.ts"], {
        env: { ...process.env, ONEPOS_DB: TEST_DB, DB_DRIVER: "sqlite", STORAGE_DRIVER: "local", PAYMENT_SECRETS_ENCRYPTION_KEY: SECRET_KEY },
        stdout: "pipe",
        stderr: "pipe",
      });
    const r1 = run();
    expect(r1.exitCode).toBe(0);
    const check = new Database(TEST_DB, { readonly: true });
    const row = check.query("SELECT key_secret, webhook_secret FROM payment_gateway_configs WHERE id = 'legacy_gw_1'").get() as any;
    check.close();
    expect(row.key_secret.startsWith("enc:v1:")).toBe(true);
    expect(row.webhook_secret.startsWith("enc:v1:")).toBe(true);
    expect(row.key_secret).not.toContain("legacy_plain_secret");
    const r2 = run();
    expect(r2.exitCode).toBe(0);
    expect(String(r2.stdout)).toContain('"migrated":0');
  });

  test("branch managers cannot read or download another branch's document", async () => {
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
    const up = await state.owner.postForm(
      "/api/documents",
      tableForm({ branchId: state.branchB, title: "Branch B private invoice", category: "supplier_invoice" }, { name: "branch-b.pdf", content: pdf, type: "application/pdf" }),
    );
    expect(up.status).toBe(201);
    state.branchBDoc = up.data.document.id;

    const email = `sec.manager.a.${stamp}@qa.onepos.test`;
    const mgr = await state.owner.post("/api/employees", { name: "Alpha Manager", email, password: TEST_PASSWORD, roleCode: "branch_manager", branchId: state.branchA });
    expect(mgr.status).toBe(201);
    state.managerA = await login(email, TEST_PASSWORD);

    expect((await state.managerA.get(`/api/documents/${state.branchBDoc}`)).status).toBe(403);
    expect((await state.managerA.get(`/api/documents/${state.branchBDoc}/download`)).status).toBe(403);
    expect((await state.managerA.get(`/api/documents/${state.branchBDoc}/access`)).status).toBe(403);
    expect((await state.managerA.post(`/api/documents/${state.branchBDoc}/view`)).status).toBe(403);
    const listB = await state.managerA.get(`/api/documents?branchId=${state.branchB}`);
    expect(listB.status).toBe(200);
    expect(listB.data.items.some((d: any) => d.id === state.branchBDoc)).toBe(false);
    // Tenant isolation: another organisation gets 404, not 403 or data.
    const other = new Client();
    state.otherEmail = `sec.other.${stamp}@qa.onepos.test`;
    const otherProv = await provisionOwnerViaPlatform(BASE, {
      ownerName: "Other Owner",
      ownerEmail: state.otherEmail,
      password: TEST_PASSWORD,
      businessName: "Other Spice",
      addressLine1: "20 Other Road",
      city: "Hyderabad",
      state: "Telangana",
      stateCode: "36",
      pincode: "500002",
      phone: "9000022222",
      branchName: "Other Main",
      branchCode: "OTH",
    });
    other.cookie = otherProv.cookie;
    state.other = other;
    expect((await other.get(`/api/documents/${state.branchBDoc}`)).status).toBe(404);
    expect((await other.get(`/api/documents/${state.branchBDoc}/download`)).status).toBe(404);
  });

  test("refund reject and approve enforce branch ownership", async () => {
    const cashierEmail = `sec.cashier.b.${stamp}@qa.onepos.test`;
    const cashierEmp = await state.owner.post("/api/employees", {
      name: "Beta Cashier", email: cashierEmail, password: TEST_PASSWORD, roleCode: "cashier", branchId: state.branchB,
    });
    expect(cashierEmp.status).toBe(201);
    const cashierB = await login(cashierEmail, TEST_PASSWORD);
    state.cashierB = cashierB;
    state.cashierBEmail = cashierEmail;

    const order = await cashierB.post("/api/orders", {
      branchId: state.branchB, tableId: state.tableB1, orderType: "DINE_IN", clientUuid: `sec-beta-${stamp}`,
      items: [{ productId: state.productExc, quantity: 1 }],
    });
    expect(order.status).toBe(201);
    const inv = await cashierB.post("/api/invoices", { orderId: order.data.order.id });
    expect(inv.status).toBe(201);
    const pay = await cashierB.post(`/api/invoices/${inv.data.invoice.id}/payments`, { method: "CASH", amountPaise: inv.data.invoice.total_paise, idempotencyKey: `sec-beta-pay-${stamp}` });
    expect(pay.status).toBe(201);
    const req = await cashierB.post(`/api/payments/${pay.data.payment.id}/refunds`, { amountPaise: 1000, reason: "Wrong dish" });
    expect(req.status).toBe(201);
    expect(req.data.refund.status).toBe("PENDING");
    state.pendingRefundB = req.data.refund.id;

    // Branch A manager must not be able to reject or approve branch B's refund.
    expect((await state.managerA.post(`/api/refunds/${state.pendingRefundB}/reject`, { reason: "Not mine" })).status).toBe(403);
    expect((await state.managerA.post(`/api/refunds/${state.pendingRefundB}/approve`)).status).toBe(403);
    // Still pending after the rejected cross-branch attempts.
    const pending = await state.owner.get("/api/refunds?status=PENDING");
    expect(pending.data.items.some((r: any) => r.id === state.pendingRefundB && r.status === "PENDING")).toBe(true);
    // Owner (tenant-wide) resolves it.
    const rejected = await state.owner.post(`/api/refunds/${state.pendingRefundB}/reject`, { reason: "Resolved by owner" });
    expect(rejected.status).toBe(200);
    expect(rejected.data.refund.status).toBe("REJECTED");
  });

  test("view-only auditor cannot create reconciliations or record payments", async () => {
    const auditorEmail = `sec.auditor.${stamp}@qa.onepos.test`;
    const emp = await state.owner.post("/api/employees", {
      name: "Read Only Auditor", email: auditorEmail, password: TEST_PASSWORD, roleCode: "auditor", branchId: state.branchA,
    });
    expect(emp.status).toBe(201);
    const auditor = await login(auditorEmail, TEST_PASSWORD);
    expect((await auditor.get(`/api/payments/reconciliation?branchId=${state.branchA}`)).status).toBe(200);
    expect((await auditor.post("/api/payments/reconciliations", { provider: "CASH", settlementRef: "AUD-1", branchId: state.branchA })).status).toBe(403);
    expect((await auditor.post(`/api/invoices/${state.inclusiveInvoice.id}/payments`, { method: "CASH", amountPaise: 100 })).status).toBe(403);
  });

  test("onboarding tracker request creation is owner/company-admin only", async () => {
    // state.managerA and state.cashierB already exist; auditor is created below in this file.
    for (const client of [state.managerA, state.cashierB]) {
      const res = await client.post("/api/onboarding-requests", { businessName: "Should Not Exist" });
      expect(res.status).toBe(403);
    }
    const count = new Database(TEST_DB, { readonly: true });
    const n = (count.query("SELECT COUNT(*) AS c FROM onboarding_requests WHERE lower(business_name) = 'should not exist'").get() as any).c;
    count.close();
    expect(n).toBe(0);
  });

  test("expenses default to the first branch when All branches is selected", async () => {
    const res = await state.owner.post("/api/expenses", { category: "Rent", description: "QA default branch expense", amountPaise: 5000, paymentMethod: "CASH", paidAt: new Date().toISOString() });
    expect(res.status).toBe(201);
    const db = new Database(TEST_DB, { readonly: true });
    const row = db.query("SELECT branch_id FROM expenses WHERE id = ?").get(res.data.id) as any;
    db.close();
    expect(row.branch_id).toBe(state.branchA);
  });

  test("company admin, accountant and auditor permissions are enforced by the API", async () => {
    const adminEmail = `sec.admin.${stamp}@qa.onepos.test`;
    const accountantEmail = `sec.accountant.${stamp}@qa.onepos.test`;
    const auditorEmail = `sec.auditor2.${stamp}@qa.onepos.test`;
    for (const [name, email, roleCode] of [
      ["QA Company Admin", adminEmail, "admin"],
      ["QA Accountant", accountantEmail, "accountant"],
      ["QA Auditor", auditorEmail, "auditor"],
    ]) {
      const created = await state.owner.post("/api/employees", { name, email, password: TEST_PASSWORD, roleCode, branchId: state.branchA });
      expect(created.status).toBe(201);
    }
    const admin = await login(adminEmail, TEST_PASSWORD);
    const accountant = await login(accountantEmail, TEST_PASSWORD);
    const auditor = await login(auditorEmail, TEST_PASSWORD);
    const expense = { category: "Utilities", description: "QA power bill", amountPaise: 12550, paymentMethod: "CASH", paidAt: new Date().toISOString(), branchId: state.branchA };

    // Company admin: tenant-wide business permissions, never platform routes or other tenants.
    expect((await admin.get("/api/organisation")).status).toBe(200);
    expect((await admin.get("/api/audit-logs")).status).toBe(200);
    const adminExpense = await admin.post("/api/expenses", expense);
    expect(adminExpense.status).toBe(201);
    expect((await admin.post("/api/categories", { name: `QA Admin Cat ${stamp}` })).status).toBe(201);
    expect((await admin.get("/api/platform/tenants")).status).toBe(403);
    expect((await admin.get(`/api/invoices/${state.inclusiveInvoice.id}`)).status).toBe(200);
    expect((await state.other.get(`/api/invoices/${state.inclusiveInvoice.id}`)).status).toBe(404);

    // Accountant: manages expenses and views financial records; no payments, staff, menu or settings changes.
    expect((await accountant.get("/api/expenses")).status).toBe(200);
    expect((await accountant.get("/api/audit-logs")).status).toBe(200);
    expect((await accountant.post("/api/expenses", { ...expense, description: "QA accountant expense" })).status).toBe(201);
    expect((await accountant.post(`/api/invoices/${state.inclusiveInvoice.id}/payments`, { method: "CASH", amountPaise: 100 })).status).toBe(403);
    expect((await accountant.post("/api/categories", { name: `QA Accountant Cat ${stamp}` })).status).toBe(403);
    expect((await accountant.post("/api/employees", { name: "Nope", email: `nope.acc.${stamp}@qa.onepos.test`, password: TEST_PASSWORD, roleCode: "waiter", branchId: state.branchA })).status).toBe(403);
    expect((await accountant.put("/api/organisation", { tradeName: "Hacked" })).status).toBe(403);
    expect((await accountant.get("/api/platform/tenants")).status).toBe(403);

    // Auditor: read-only; cannot modify money, expenses, documents, staff or settings.
    expect((await auditor.get("/api/expenses")).status).toBe(200);
    expect((await auditor.get("/api/audit-logs")).status).toBe(200);
    expect((await auditor.get("/api/employees")).status).toBe(200);
    expect((await auditor.post("/api/expenses", expense)).status).toBe(403);
    expect((await auditor.post("/api/categories", { name: `QA Auditor Cat ${stamp}` })).status).toBe(403);
    expect((await auditor.post("/api/employees", { name: "Nope", email: `nope.aud.${stamp}@qa.onepos.test`, password: TEST_PASSWORD, roleCode: "waiter", branchId: state.branchA })).status).toBe(403);
    expect((await auditor.post("/api/onboarding-requests", { businessName: "Auditor Request" })).status).toBe(403);
    expect((await auditor.get("/api/platform/tenants")).status).toBe(403);

    // Cross-tenant isolation for every new tenant-wide role.
    expect((await state.other.get(`/api/invoices/${state.inclusiveInvoice.id}`)).status).toBe(404);
    expect((await state.other.get(`/api/documents/${state.branchBDoc}`)).status).toBe(404);
  });

  test("branch managers cannot reconcile another branch but can reconcile their own", async () => {
    const cross = await state.managerA.post("/api/payments/reconciliations", {
      branchId: state.branchB, provider: "CASH", settlementRef: `CROSS-${stamp}`, periodStart: "2026-01-01", periodEnd: "2026-01-02", settledAmountPaise: 0,
    });
    expect(cross.status).toBe(403);
    expect(cross.data.code).toBe("FORBIDDEN");

    const own = await state.managerA.post("/api/payments/reconciliations", {
      branchId: state.branchA, provider: "CASH", settlementRef: `OWN-${stamp}`, periodStart: "2026-01-01", periodEnd: "2026-01-02", settledAmountPaise: 0,
    });
    expect(own.status).toBe(201);

    const branchB = await state.owner.get(`/api/payments/reconciliation?branchId=${state.branchB}`);
    expect(branchB.status).toBe(200);
    expect(branchB.data.settlements.some((s: any) => s.settlement_ref === `CROSS-${stamp}`)).toBe(false);
    const branchA = await state.owner.get(`/api/payments/reconciliation?branchId=${state.branchA}`);
    expect(branchA.data.settlements.some((s: any) => s.settlement_ref === `OWN-${stamp}` && s.branch_id === state.branchA)).toBe(true);
  });

  test("oversized and chunked uploads are rejected before full buffering", async () => {
    const countDocs = () => {
      const db = new Database(TEST_DB, { readonly: true });
      try { return (db.query("SELECT COUNT(*) AS c FROM documents WHERE tenant_id = ?").get(state.tenantId) as { c: number }).c; }
      finally { db.close(); }
    };
    const before = countDocs();

    const form = new FormData();
    form.append("title", "Too big");
    form.append("file", new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], "too-big.txt", { type: "text/plain" }));
    const tooBig = await state.owner.postForm("/api/documents", form);
    expect(tooBig.status).toBe(413);
    expect(["FILE_TOO_LARGE", "PAYLOAD_TOO_LARGE"]).toContain(tooBig.data.code);

    const boundary = "----karobixchunked";
    const prefix = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="huge.txt"\r\nContent-Type: text/plain\r\n\r\n`);
    const suffix = Buffer.from(`\r\n--${boundary}--\r\n`);
    const raw = Buffer.concat([prefix, Buffer.alloc(MAX_MULTIPART_BYTES + 1024, 0x42), suffix]);
    let offset = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (offset >= raw.length) { controller.close(); return; }
        const end = Math.min(raw.length, offset + 64 * 1024);
        controller.enqueue(new Uint8Array(raw.subarray(offset, end)));
        offset = end;
      },
    });
    const chunked = await fetch(`${BASE}/api/documents`, {
      method: "POST",
      headers: { cookie: state.owner.cookie, "content-type": `multipart/form-data; boundary=${boundary}` },
      body,
      duplex: "half",
    } as any);
    expect(chunked.status).toBe(413);
    expect(((await chunked.json()) as any).code).toBe("PAYLOAD_TOO_LARGE");
    expect(countDocs()).toBe(before);
  });

  test("branch managers cannot read or mutate another branch's tables, shifts, purchase orders or branch lists", async () => {
    // Branch list and organisation view stay scoped to the manager's own branch.
    const branches = await state.managerA.get("/api/branches");
    expect(branches.status).toBe(200);
    expect(branches.data.items.map((b: any) => b.id)).toEqual([state.branchA]);
    const org = await state.managerA.get("/api/organisation");
    expect(org.status).toBe(200);
    expect(org.data.branches.map((b: any) => b.id)).toEqual([state.branchA]);

    // Tables, dining areas and reservations in branch B are off limits.
    expect((await state.managerA.call("PUT", `/api/tables/${state.tableB1}`, { tableNumber: "HACK" })).status).toBe(403);
    expect((await state.managerA.call("DELETE", `/api/tables/${state.tableB1}`, undefined)).status).toBe(403);
    const areasB = await state.owner.get(`/api/areas?branchId=${state.branchB}`);
    const areaB = areasB.data.items[0];
    expect(areaB).toBeTruthy();
    expect((await state.managerA.call("DELETE", `/api/areas/${areaB.id}`, undefined)).status).toBe(403);
    const reservation = await state.owner.post("/api/reservations", { branchId: state.branchB, tableId: state.tableB1, customerName: "Branch B Guest", reservedAt: "2026-12-31T19:00:00.000Z" });
    expect(reservation.status).toBe(201);
    expect((await state.managerA.call("PATCH", `/api/reservations/${reservation.data.id}`, { status: "CANCELLED" })).status).toBe(403);

    // A branch manager can create orders only for their own branch.
    expect((await state.managerA.post("/api/orders", {
      branchId: state.branchB, orderType: "TAKEAWAY", clientUuid: `foreign-order-${stamp}`, items: [{ productId: state.productExc, quantity: 1 }],
    })).status).toBe(403);

    // Purchase orders in branch B cannot be read or changed by branch A's manager.
    const supplier = await state.owner.post("/api/suppliers", { name: `Cross Branch Supplier ${stamp}` });
    expect(supplier.status).toBe(201);
    const ingredient = await state.owner.post("/api/ingredients", { name: `Cross Branch Ingredient ${stamp}`, unit: "g", costPerUnitPaise: 2 });
    expect(ingredient.status).toBe(201);
    const po = await state.owner.post("/api/purchase-orders", {
      branchId: state.branchB, supplierId: supplier.data.id, items: [{ ingredientId: ingredient.data.id, quantity: 10, unitCostPaise: 200 }],
    });
    expect(po.status).toBe(201);
    expect((await state.managerA.get(`/api/purchase-orders/${po.data.id}`)).status).toBe(403);
    expect((await state.managerA.call("PATCH", `/api/purchase-orders/${po.data.id}/order`, {})).status).toBe(403);
    expect((await state.managerA.call("PATCH", `/api/purchase-orders/${po.data.id}/cancel`, {})).status).toBe(403);
    expect((await state.managerA.post(`/api/purchase-orders/${po.data.id}/receive`, { receipts: [] })).status).toBe(403);
    expect((await state.managerA.post("/api/purchase-orders", {
      branchId: state.branchB, supplierId: supplier.data.id, items: [{ ingredientId: ingredient.data.id, quantity: 1, unitCostPaise: 200 }],
    })).status).toBe(403);

    // Shifts in branch B cannot be removed, and login history does not reveal other branch staff.
    const employeesB = await state.owner.get(`/api/employees?branchId=${state.branchB}`);
    const cashierEmp = employeesB.data.items.find((e: any) => e.login_email === state.cashierBEmail);
    expect(cashierEmp).toBeTruthy();
    const shift = await state.owner.post("/api/shifts", { employeeId: cashierEmp.id, shiftDate: "2026-12-31", startTime: "10:00", endTime: "18:00" });
    expect(shift.status).toBe(201);
    expect((await state.managerA.call("DELETE", `/api/shifts/${shift.data.id}`, undefined)).status).toBe(403);
    const shiftsB = await state.owner.get(`/api/shifts?branchId=${state.branchB}&from=2026-12-31&to=2026-12-31`);
    expect(shiftsB.data.items.some((s: any) => s.id === shift.data.id)).toBe(true);
    const loginHistory = await state.managerA.get("/api/login-history?limit=200");
    expect(loginHistory.status).toBe(200);
    expect(loginHistory.data.items.some((h: any) => h.email === state.cashierBEmail)).toBe(false);
  });

  test("branch-specific products and order idempotency do not cross branch boundaries", async () => {
    const productB = await state.owner.post("/api/products", {
      name: `Branch B Only ${stamp}`, categoryId: state.categoryId, pricePaise: 5000, taxRateBps: 500, branchId: state.branchB,
    });
    expect(productB.status).toBe(201);
    expect((await state.managerA.call("PUT", `/api/products/${productB.data.id}`, { name: "Cross Edit" })).status).toBe(403);
    expect((await state.managerA.call("PATCH", `/api/products/${productB.data.id}/availability`, { isAvailable: false })).status).toBe(403);
    expect((await state.managerA.call("DELETE", `/api/products/${productB.data.id}`, undefined)).status).toBe(403);
    expect((await state.managerA.get(`/api/products/${productB.data.id}/recipe`)).status).toBe(403);
    expect((await state.managerA.call("PUT", `/api/products/${productB.data.id}/recipe`, { yieldQty: 1, items: [] })).status).toBe(403);
    expect((await state.managerA.post("/api/products", {
      name: "Cross Branch Product", categoryId: state.categoryId, pricePaise: 1000, taxRateBps: 500, branchId: state.branchB,
    })).status).toBe(403);

    const ownProduct = await state.managerA.post("/api/products", { name: `Branch A Created ${stamp}`, categoryId: state.categoryId, pricePaise: 1000, taxRateBps: 500 });
    expect(ownProduct.status).toBe(201);
    const db = new Database(TEST_DB, { readonly: true });
    try {
      const row = db.query("SELECT branch_id FROM products WHERE id = ?").get(ownProduct.data.id) as { branch_id: string };
      expect(row.branch_id).toBe(state.branchA);
    } finally {
      db.close();
    }

    // A branch-specific product from branch B cannot be sold in branch A.
    const tableA3 = await state.owner.post("/api/tables", { tableNumber: "A3", capacity: 4, branchId: state.branchA });
    expect(tableA3.status).toBe(201);
    const crossSale = await state.managerA.post("/api/orders", {
      branchId: state.branchA, tableId: tableA3.data.id, orderType: "DINE_IN", clientUuid: `cross-product-${stamp}`, items: [{ productId: productB.data.id, quantity: 1 }],
    });
    expect(crossSale.status).toBe(409);
    expect(crossSale.data.code).toBe("PRODUCT_UNAVAILABLE");

    // Reusing another branch's offline clientUuid must not reveal or overwrite that order.
    const ownUuid = `idem-own-${stamp}`;
    const first = await state.managerA.post("/api/orders", {
      branchId: state.branchA, tableId: tableA3.data.id, orderType: "DINE_IN", clientUuid: ownUuid, items: [{ productId: state.productExc, quantity: 1 }],
    });
    expect(first.status).toBe(201);
    const retry = await state.managerA.post("/api/orders", {
      branchId: state.branchA, tableId: tableA3.data.id, orderType: "DINE_IN", clientUuid: ownUuid, items: [{ productId: state.productExc, quantity: 1 }],
    });
    expect(retry.status).toBe(200);
    expect(retry.data.order.id).toBe(first.data.order.id);
    const foreignAttempt = await state.cashierB.post("/api/orders", {
      branchId: state.branchB, orderType: "TAKEAWAY", clientUuid: ownUuid, items: [{ productId: state.productExc, quantity: 1 }],
    });
    expect(foreignAttempt.status).toBe(409);
    expect(foreignAttempt.data.code).toBe("IDEMPOTENCY_CONFLICT");
  });

  test("demo reset requires authentication, platform admin, local environment and confirmation", async () => {
    const anon = new Client();
    expect((await anon.post("/api/demo/reset", { confirm: "RESET_DEMO_DATABASE" })).status).toBe(401);
    expect((await state.owner.post("/api/demo/reset", { confirm: "RESET_DEMO_DATABASE" })).status).toBe(403);
    const platform = await login("platform@demo.onepos.app", "Demo@1234");
    const noConfirm = await platform.post("/api/demo/reset", {});
    expect(noConfirm.status).toBe(400);
    expect(noConfirm.data.code).toBe("CONFIRMATION_REQUIRED");

    // render.yaml must keep demo mode and reset disabled for public deployments.
    const renderYaml = readFileSync("render.yaml", "utf8");
    expect(renderYaml).toMatch(/key:\s*DEMO_MODE\s*\n\s*value:\s*"false"/);
    expect(renderYaml).toMatch(/key:\s*ALLOW_DEMO_RESET\s*\n\s*value:\s*"false"/);
  });

  test("public production demo blocks platform admin and database reset even if reset flags are on", async () => {
    const PORT2 = 3196;
    const BASE2 = `http://127.0.0.1:${PORT2}`;
    const db2 = "data/test-security-prod.db";
    for (const s of ["", "-wal", "-shm"]) rmSync(`${db2}${s}`, { force: true });
    const p2 = Bun.spawn(["bun", "run", "server/index.ts"], {
      env: { ...process.env, PORT: String(PORT2), ONEPOS_DB: db2, DB_DRIVER: "sqlite", STORAGE_DRIVER: "local", DEMO_MODE: "true", ALLOW_DEMO_RESET: "true", NODE_ENV: "production", KAROBIX_ALLOW_LOCAL_TEST_RUNTIME: "true" },
      stdout: "ignore",
      stderr: "ignore",
    });
    try {
      await waitForServer(BASE2);
      // The public demo never seeds platform administrator credentials.
      const platformLogin = await fetch(`${BASE2}/api/auth/login`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "platform@demo.onepos.app", password: "Demo@1234" }),
      });
      expect(platformLogin.status).toBe(401);
      // Demo owner can sign in, but database reset is blocked even with ALLOW_DEMO_RESET=true.
      const ownerLogin = await fetch(`${BASE2}/api/auth/login`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "owner@demo.onepos.app", password: "Demo@1234" }),
      });
      expect(ownerLogin.status).toBe(200);
      const cookie = (ownerLogin.headers.getSetCookie?.() ?? []).map((s) => s.split(";")[0]).filter((s) => s.startsWith("onepos_session=")).join("; ");
      expect(cookie).toContain("onepos_session=");
      const reset = await fetch(`${BASE2}/api/demo/reset`, {
        method: "POST", headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ confirm: "RESET_DEMO_DATABASE" }),
      });
      expect(reset.status).toBe(403);
      const body: any = await reset.json();
      expect(body.code).toBe("DEMO_INSTANCE");
    } finally {
      p2.kill();
      await Bun.sleep(150);
      for (const s of ["", "-wal", "-shm"]) { try { rmSync(`${db2}${s}`, { force: true }); } catch {} }
    }
  }, 45000);

  test("local demo reset works for the platform admin with confirmation and re-seeds demo data", async () => {
    const platform = await login("platform@demo.onepos.app", "Demo@1234");
    const reset = await platform.post("/api/demo/reset", { confirm: "RESET_DEMO_DATABASE" });
    expect(reset.status).toBe(200);
    const accounts = await new Client().get("/api/demo/accounts");
    expect(accounts.data.enabled).toBe(true);
    expect(accounts.data.accounts.length).toBeGreaterThan(0);
    // The temporary test tenant was removed by the local reset.
    expect((await new Client().post("/api/auth/login", { email: state.ownerEmail, password: TEST_PASSWORD })).status).toBe(401);
  });
});

/**
 * KAROBIX partial refund regression tests (isolated SQLite server).
 * Covers the critical PAY-00002 defect: PARTIALLY_REFUNDED payments must stay refundable
 * until the full original payment has been returned. All amounts are integer paise.
 *
 * Run: bun test server/tests/refund.regression.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ensureSqlitePlatformAdmin, provisionOwnerViaPlatform } from "./provision-helpers";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3195;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DB = "data/test-refund-regression.db";
const UPLOAD_DIR = join(tmpdir(), `kb-refund-uploads-${Date.now()}`);
const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const TEST_PASSWORD = `Test-${randomUUID()}`;
let proc: ReturnType<typeof Bun.spawn>;

class Client {
  cookie = "";
  last: any = null;
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const m = /onepos_session=([^;]*)/.exec(sc);
      if (m) this.cookie = m[1] ? `onepos_session=${m[1]}` : "";
    }
    const ct = res.headers.get("content-type") ?? "";
    const data: any = ct.includes("json") ? await res.json() : await res.text();
    this.last = data;
    return { status: res.status, data, headers: res.headers };
  }
  get(p: string) { return this.call("GET", p); }
  post(p: string, b?: unknown) { return this.call("POST", p, b ?? {}); }
  put(p: string, b?: unknown) { return this.call("PUT", p, b ?? {}); }
}

async function waitForServer(url: string) {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${url}/api/health`)).ok) return;
    } catch {}
    await Bun.sleep(250);
  }
  throw new Error("Refund regression test server did not start");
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
    },
    stdout: "ignore",
    stderr: "inherit",
  });
  await waitForServer(BASE);
  await ensureSqlitePlatformAdmin(TEST_DB);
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
let seq = 0;

async function paidInvoice(client: Client, branchId: string, opts: { sandbox?: boolean } = {}) {
  const order = await client.post("/api/orders", {
    branchId,
    orderType: "TAKEAWAY",
    clientUuid: `rf-order-${++seq}-${stamp}`,
    items: [{ productId: state.productId, quantity: 1 }],
  });
  expect(order.status).toBe(201);
  const inv = await client.post("/api/invoices", { orderId: order.data.order.id });
  expect(inv.status).toBe(201);
  expect(inv.data.invoice.total_paise).toBe(50000);
  const pay = await client.post(`/api/invoices/${inv.data.invoice.id}/payments`, {
    method: opts.sandbox ? "UPI" : "CASH",
    provider: opts.sandbox ? "SANDBOX" : undefined,
    amountPaise: 50000,
    idempotencyKey: `rf-pay-${++seq}-${stamp}`,
  });
  expect(pay.status).toBe(201);
  let payment = pay.data.payment;
  if (opts.sandbox) {
    expect(payment.status).toBe("PENDING");
    expect(payment.mode).toBe("SANDBOX");
  } else {
    expect(payment.status).toBe("SUCCESS");
    expect(payment.mode).toBe("COUNTER");
  }
  return { invoice: inv.data.invoice, payment };
}

async function invoiceDetail(client: Client, invoiceId: string) {
  const res = await client.get(`/api/invoices/${invoiceId}`);
  expect(res.status).toBe(200);
  return res.data.invoice;
}

async function paymentDetail(client: Client, paymentId: string) {
  const res = await client.get(`/api/payments/${paymentId}`);
  expect(res.status).toBe(200);
  return res.data.payment;
}

async function allRefunds(client: Client) {
  const res = await client.get("/api/refunds?status=ALL");
  expect(res.status).toBe(200);
  return res.data.items as any[];
}

describe("KAROBIX partial refund remediation (isolated SQLite)", () => {
  test("setup: isolated QA tenants, branches, product and staff roles", async () => {
    const owner = new Client();
    state.ownerEmail = `refund.owner.${stamp}@qa.onepos.test`;
    const prov = await provisionOwnerViaPlatform(BASE, {
      ownerName: "Refund QA Owner",
      ownerEmail: state.ownerEmail,
      password: TEST_PASSWORD,
      businessName: `Refund QA Kitchen ${tag}`,
      legalName: "Refund QA Kitchen Pvt Ltd",
      addressLine1: "1 Refund Road",
      city: "Hyderabad",
      state: "Telangana",
      stateCode: "36",
      pincode: "500001",
      phone: "9000055555",
      branchName: "Refund Main",
      branchCode: "RMA",
      invoicePrefix: "RF",
      taxRateBps: 500,
    });
    owner.cookie = prov.cookie;
    state.owner = owner;
    state.tenantId = prov.tenantId;
    state.branchA = prov.branchId;

    const branchB = await owner.post("/api/branches", { name: "Refund Second", code: "RMB", city: "Secunderabad" });
    expect(branchB.status).toBe(201);
    state.branchB = branchB.data.id;

    const cat = await owner.post("/api/categories", { name: "Refund Meals", sortOrder: 1 });
    expect(cat.status).toBe(201);
    const prod = await owner.post("/api/products", { name: "Refund Test Meal", categoryId: cat.data.id, pricePaise: 50000, taxRateBps: 0, hsn: "996331" });
    expect(prod.status).toBe(201);
    state.productId = prod.data.id;

    const mkStaff = async (label: string, roleCode: string, branchId: string) => {
      const email = `refund.${label}.${stamp}@qa.onepos.test`;
      const created = await owner.post("/api/employees", { name: `Refund ${label}`, email, password: TEST_PASSWORD, roleCode, branchId });
      expect(created.status).toBe(201);
      const client = await login(email, TEST_PASSWORD);
      const me = await client.get("/api/auth/me");
      expect(me.status).toBe(200);
      expect(me.data.role.code).toBe(roleCode);
      return { client, email };
    };
    state.cashierA = (await mkStaff("cashier.a", "cashier", state.branchA)).client;
    state.managerA = (await mkStaff("manager.a", "branch_manager", state.branchA)).client;
    state.cashierB = (await mkStaff("cashier.b", "cashier", state.branchB)).client;
    state.managerB = (await mkStaff("manager.b", "branch_manager", state.branchB)).client;
    state.waiterA = (await mkStaff("waiter.a", "waiter", state.branchA)).client;

    const ownerPerms = (await owner.get("/api/auth/me")).data.permissions;
    expect(ownerPerms).toContain("payments.refund");
    expect(ownerPerms).toContain("payments.refund.approve");
    const cashierPerms = (await state.cashierA.get("/api/auth/me")).data.permissions;
    expect(cashierPerms).toContain("payments.refund");
    expect(cashierPerms).not.toContain("payments.refund.approve");
    const managerPerms = (await state.managerA.get("/api/auth/me")).data.permissions;
    expect(managerPerms).toContain("payments.refund");
    expect(managerPerms).toContain("payments.refund.approve");

    const other = new Client();
    state.otherEmail = `refund.other.${stamp}@qa.onepos.test`;
    const otherProv = await provisionOwnerViaPlatform(BASE, {
      ownerName: "Other Refund Owner",
      ownerEmail: state.otherEmail,
      password: TEST_PASSWORD,
      businessName: "Other Refund Kitchen",
      addressLine1: "2 Other Road",
      city: "Hyderabad",
      state: "Telangana",
      stateCode: "36",
      pincode: "500002",
      phone: "9000066666",
      branchName: "Other Refund Main",
      branchCode: "ORF",
    });
    other.cookie = otherProv.cookie;
    state.otherTenantId = otherProv.tenantId;
    state.other = other;
  }, 60000);

  test("exact sequence: ₹500 payment → ₹100 → ₹150 → ₹250 refunds → ₹1 rejected", async () => {
    const { invoice, payment } = await paidInvoice(state.owner, state.branchA);
    state.seqInvoice = invoice.id;
    state.seqPaymentId = payment.id;

    let inv = await invoiceDetail(state.owner, invoice.id);
    let pay = await paymentDetail(state.owner, payment.id);
    expect(pay.amount_paise).toBe(50000);
    expect(pay.status).toBe("SUCCESS");
    expect(pay.refunded_paise).toBe(0);
    expect(pay.refundable_paise).toBe(50000);
    expect(pay.pending_refund_paise).toBe(0);
    expect(pay.refund_status).toBe("NONE");
    expect(inv.refund_status).toBe("NONE");

    // Refund 1: ₹100
    const r1 = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 10000, reason: "First partial refund", idempotencyKey: `seq-r1-${stamp}` });
    expect(r1.status).toBe(201);
    expect(r1.data.refund.status).toBe("PROCESSED");
    expect(r1.data.refund.amount_paise).toBe(10000);
    expect(r1.data.refund.mode).toBe("COUNTER");
    expect(r1.data.refund.duplicate).toBeUndefined();

    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("PARTIALLY_REFUNDED");
    expect(pay.refunded_paise).toBe(10000);
    expect(pay.refundable_paise).toBe(40000);
    expect(pay.available_refund_paise).toBe(40000);
    expect(pay.refund_status).toBe("PARTIALLY_REFUNDED");
    inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(10000);
    expect(inv.refund_status).toBe("PARTIALLY_REFUNDED");
    expect(inv.status).toBe("PAID");
    expect(inv.summary.refunded).toBe(10000);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(1);

    // Refund 2: ₹150 from a PARTIALLY_REFUNDED payment (the original defect).
    const r2 = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 15000, reason: "Second partial refund", idempotencyKey: `seq-r2-${stamp}` });
    expect(r2.status).toBe(201);
    expect(r2.data.refund.status).toBe("PROCESSED");
    expect(r2.data.refund.amount_paise).toBe(15000);

    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("PARTIALLY_REFUNDED");
    expect(pay.refunded_paise).toBe(25000);
    expect(pay.refundable_paise).toBe(25000);
    expect(pay.refund_status).toBe("PARTIALLY_REFUNDED");
    inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(25000);
    expect(inv.refund_status).toBe("PARTIALLY_REFUNDED");
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(2);

    // Refund 3: remaining ₹250
    const r3 = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 25000, reason: "Final remaining refund", idempotencyKey: `seq-r3-${stamp}` });
    expect(r3.status).toBe(201);
    expect(r3.data.refund.status).toBe("PROCESSED");
    expect(r3.data.refund.amount_paise).toBe(25000);

    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("REFUNDED");
    expect(pay.refunded_paise).toBe(50000);
    expect(pay.refundable_paise).toBe(0);
    expect(pay.available_refund_paise).toBe(0);
    expect(pay.refund_status).toBe("REFUNDED");
    expect(pay.refunds.filter((r: any) => r.status === "PROCESSED").length).toBe(3);
    expect(pay.refunds.reduce((s: number, r: any) => s + (r.status === "PROCESSED" ? r.amount_paise : 0), 0)).toBe(50000);
    inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(50000);
    expect(inv.refund_status).toBe("REFUNDED");
    expect(inv.status).toBe("PAID");
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").reduce((s: number, n: any) => s + n.amount_paise, 0)).toBe(50000);

    // Attempt another ₹1 refund: must be rejected and must not create a refund row.
    const extra = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 100, reason: "Should be rejected" });
    expect(extra.status).toBe(409);
    expect(extra.data.code).toBe("ALREADY_REFUNDED");
    expect(String(extra.data.error)).toContain("fully refunded");
    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("REFUNDED");
    expect(pay.refunded_paise).toBe(50000);
    expect(pay.refunds.length).toBe(3);
    inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(50000);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(3);

    // Payment list exposes the same totals.
    const list = await state.owner.get(`/api/payments?q=${encodeURIComponent(payment.payment_number)}`);
    expect(list.status).toBe(200);
    const row = list.data.items.find((p: any) => p.id === payment.id);
    expect(row.refunded_paise).toBe(50000);
    expect(row.pending_refund_paise).toBe(0);
    expect(row.refundable_paise).toBe(0);
    expect(row.available_refund_paise).toBe(0);
  }, 60000);

  test("integer paise validation, 1-paise refund and over-refund rejection", async () => {
    const { invoice, payment } = await paidInvoice(state.owner, state.branchA);

    for (const bad of [0, -100, 100.5]) {
      const res = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: bad, reason: "Invalid amount" });
      expect(res.status).toBe(400);
    }
    // Missing reason and too-short reason are rejected.
    expect((await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 100 })).status).toBe(400);
    expect((await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 100, reason: "x" })).status).toBe(400);

    const over = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 50001, reason: "Too much" });
    expect(over.status).toBe(400);
    expect(over.data.code).toBe("OVER_REFUND");
    expect(over.data.details.remainingPaise).toBe(50000);
    expect(over.data.details.availablePaise).toBe(50000);
    let pay = await paymentDetail(state.owner, payment.id);
    expect(pay.refunded_paise).toBe(0);
    expect(pay.refunds.length).toBe(0);
    expect(pay.status).toBe("SUCCESS");

    // 1 paise partial refund leaves 49999 paise; a 50000 refund is rejected; 49999 succeeds.
    const one = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 1, reason: "One paise refund" });
    expect(one.status).toBe(201);
    expect(one.data.refund.status).toBe("PROCESSED");
    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("PARTIALLY_REFUNDED");
    expect(pay.refunded_paise).toBe(1);
    expect(pay.refundable_paise).toBe(49999);

    const over2 = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 50000, reason: "One paisa too much" });
    expect(over2.status).toBe(400);
    expect(over2.data.code).toBe("OVER_REFUND");
    expect(over2.data.details.remainingPaise).toBe(49999);

    const rest = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 49999, reason: "Return the rest" });
    expect(rest.status).toBe(201);
    expect(rest.data.refund.status).toBe("PROCESSED");
    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("REFUNDED");
    expect(pay.refunded_paise).toBe(50000);
    expect(pay.refundable_paise).toBe(0);
    expect(pay.refunds.length).toBe(2);

    const inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(50000);
    expect(inv.refund_status).toBe("REFUNDED");
  }, 60000);

  test("pending refunds reserve balance, rejection releases it, invalid transitions are rejected", async () => {
    const { invoice, payment } = await paidInvoice(state.owner, state.branchA);

    const req = await state.cashierA.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 30000, reason: "Cashier pending request", idempotencyKey: `pend-1-${stamp}` });
    expect(req.status).toBe(201);
    expect(req.data.refund.status).toBe("PENDING");
    const pendingId = req.data.refund.id;

    let pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("SUCCESS");
    expect(pay.refunded_paise).toBe(0);
    expect(pay.pending_refund_paise).toBe(30000);
    expect(pay.refundable_paise).toBe(50000);
    expect(pay.available_refund_paise).toBe(20000);
    let inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(0);
    expect(inv.refund_status).toBe("NONE");
    expect(inv.credit_notes.length).toBe(0);

    // A second request above the available amount is blocked even though the remaining refundable is still 50000.
    const tooMuch = await state.cashierA.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 25000, reason: "Exceeds available" });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.data.code).toBe("REFUND_PENDING");
    expect(tooMuch.data.details.pendingPaise).toBe(30000);
    expect(tooMuch.data.details.availablePaise).toBe(20000);

    // Cashier cannot approve or reject.
    expect((await state.cashierA.post(`/api/refunds/${pendingId}/approve`)).status).toBe(403);
    expect((await state.cashierA.post(`/api/refunds/${pendingId}/reject`, { reason: "No" })).status).toBe(403);

    // Manager rejects; balance is released.
    const rejected = await state.managerA.post(`/api/refunds/${pendingId}/reject`, { reason: "Not approved" });
    expect(rejected.status).toBe(200);
    expect(rejected.data.refund.status).toBe("REJECTED");
    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.pending_refund_paise).toBe(0);
    expect(pay.refunded_paise).toBe(0);
    expect(pay.available_refund_paise).toBe(50000);
    expect(pay.status).toBe("SUCCESS");

    // Invalid transitions on a rejected refund.
    expect((await state.managerA.post(`/api/refunds/${pendingId}/approve`)).status).toBe(409);
    expect((await state.managerA.post(`/api/refunds/${pendingId}/reject`, { reason: "Again" })).status).toBe(409);

    // New request, manager approves.
    const req2 = await state.cashierA.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 30000, reason: "Approved partial" });
    expect(req2.status).toBe(201);
    expect(req2.data.refund.status).toBe("PENDING");
    const approved = await state.managerA.post(`/api/refunds/${req2.data.refund.id}/approve`);
    expect(approved.status).toBe(200);
    expect(approved.data.refund.status).toBe("PROCESSED");
    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("PARTIALLY_REFUNDED");
    expect(pay.refunded_paise).toBe(30000);
    expect(pay.refundable_paise).toBe(20000);

    // Invalid transitions and duplicate approval must not create another credit note.
    expect((await state.managerA.post(`/api/refunds/${req2.data.refund.id}/approve`)).status).toBe(409);
    expect((await state.managerA.post(`/api/refunds/${req2.data.refund.id}/reject`, { reason: "Late reject" })).status).toBe(409);
    inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(30000);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(1);

    // Cashier requests the remaining 20000; owner approves (tenant-wide approval permission).
    const req3 = await state.cashierA.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 20000, reason: "Remaining partial" });
    expect(req3.status).toBe(201);
    expect(req3.data.refund.status).toBe("PENDING");
    const ownerApproved = await state.owner.post(`/api/refunds/${req3.data.refund.id}/approve`);
    expect(ownerApproved.status).toBe(200);
    expect(ownerApproved.data.refund.status).toBe("PROCESSED");
    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("REFUNDED");
    expect(pay.refunded_paise).toBe(50000);
    expect(pay.refundable_paise).toBe(0);
    inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refund_status).toBe("REFUNDED");
    expect(inv.refunded_paise).toBe(50000);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(2);
  }, 60000);

  test("owner, manager and cashier permissions; branch and tenant isolation", async () => {
    // Branch B payment set up by the tenant-wide owner.
    const b1 = await paidInvoice(state.owner, state.branchB);
    const bReq = await state.cashierB.post(`/api/payments/${b1.payment.id}/refunds`, { amountPaise: 10000, reason: "Branch B pending" });
    expect(bReq.status).toBe(201);
    expect(bReq.data.refund.status).toBe("PENDING");
    const bRefundId = bReq.data.refund.id;

    // Branch A manager/cashier cannot touch branch B payment or refund.
    expect((await state.managerA.get(`/api/payments/${b1.payment.id}`)).status).toBe(403);
    expect((await state.managerA.post(`/api/payments/${b1.payment.id}/refunds`, { amountPaise: 1000, reason: "Cross branch" })).status).toBe(403);
    expect((await state.managerA.post(`/api/refunds/${bRefundId}/approve`)).status).toBe(403);
    expect((await state.managerA.post(`/api/refunds/${bRefundId}/reject`, { reason: "Cross branch" })).status).toBe(403);
    expect((await state.cashierA.post(`/api/payments/${b1.payment.id}/refunds`, { amountPaise: 1000, reason: "Cross branch" })).status).toBe(403);
    expect((await state.cashierB.post(`/api/refunds/${bRefundId}/approve`)).status).toBe(403);

    // Branch B manager can refund and approve their own branch's payment; manager approval processes immediately.
    const b2 = await paidInvoice(state.managerB, state.branchB);
    const mgrRefund = await state.managerB.post(`/api/payments/${b2.payment.id}/refunds`, { amountPaise: 15000, reason: "Manager immediate refund", idempotencyKey: `mgr-b-${stamp}` });
    expect(mgrRefund.status).toBe(201);
    expect(mgrRefund.data.refund.status).toBe("PROCESSED");
    const b2Pay = await paymentDetail(state.owner, b2.payment.id);
    expect(b2Pay.status).toBe("PARTIALLY_REFUNDED");
    expect(b2Pay.refunded_paise).toBe(15000);
    expect(b2Pay.refundable_paise).toBe(35000);

    // Owner (tenant-wide) approves the pending branch B refund.
    const ownerApprove = await state.owner.post(`/api/refunds/${bRefundId}/approve`);
    expect(ownerApprove.status).toBe(200);
    expect(ownerApprove.data.refund.status).toBe("PROCESSED");

    // Waiter has no refund permission.
    const aPay = await paidInvoice(state.owner, state.branchA);
    expect((await state.waiterA.post(`/api/payments/${aPay.payment.id}/refunds`, { amountPaise: 1000, reason: "Waiter refund" })).status).toBe(403);
    expect((await state.waiterA.get(`/api/refunds?status=ALL`)).status).toBe(403);

    // Cross-tenant access is hidden as 404 and changes nothing.
    const aReq = await state.cashierA.post(`/api/payments/${aPay.payment.id}/refunds`, { amountPaise: 5000, reason: "Cross tenant target" });
    expect(aReq.status).toBe(201);
    const aRefundId = aReq.data.refund.id;
    expect((await state.other.get(`/api/payments/${aPay.payment.id}`)).status).toBe(404);
    expect((await state.other.post(`/api/payments/${aPay.payment.id}/refunds`, { amountPaise: 1000, reason: "Cross tenant" })).status).toBe(404);
    expect((await state.other.post(`/api/refunds/${aRefundId}/approve`)).status).toBe(404);
    expect((await state.other.post(`/api/refunds/${aRefundId}/reject`, { reason: "Cross tenant" })).status).toBe(404);
    expect((await state.other.get(`/api/invoices/${aPay.invoice.id}`)).status).toBe(404);
    expect((await state.other.get(`/api/payments/${b2.payment.id}`)).status).toBe(404);
    await state.managerA.post(`/api/refunds/${aRefundId}/reject`, { reason: "Cleanup pending test refund" });
    const stillPending = (await allRefunds(state.owner)).find((r) => r.id === aRefundId);
    expect(stillPending.status).toBe("REJECTED");
    const aPayAfter = await paymentDetail(state.owner, aPay.payment.id);
    expect(aPayAfter.refunded_paise).toBe(0);
    expect(aPayAfter.status).toBe("SUCCESS");
  }, 60000);

  test("duplicate idempotency key returns the same refund and never creates a second refund", async () => {
    const { invoice, payment } = await paidInvoice(state.owner, state.branchA);
    const key = `idem-owner-${stamp}`;
    const first = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 10000, reason: "Idempotent refund", idempotencyKey: key });
    expect(first.status).toBe(201);
    expect(first.data.refund.status).toBe("PROCESSED");
    expect(first.data.duplicate).toBe(false);

    const retry = await state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 10000, reason: "Idempotent refund", idempotencyKey: key });
    expect(retry.status).toBe(200);
    expect(retry.data.duplicate).toBe(true);
    expect(retry.data.refund.id).toBe(first.data.refund.id);
    let pay = await paymentDetail(state.owner, payment.id);
    expect(pay.refunded_paise).toBe(10000);
    expect(pay.refunds.filter((r: any) => r.status === "PROCESSED").length).toBe(1);
    let inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(10000);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(1);

    // Same key on a different payment is rejected.
    const other = await paidInvoice(state.owner, state.branchA);
    const conflict = await state.owner.post(`/api/payments/${other.payment.id}/refunds`, { amountPaise: 10000, reason: "Wrong payment key", idempotencyKey: key });
    expect(conflict.status).toBe(409);
    expect(conflict.data.code).toBe("IDEMPOTENCY_CONFLICT");
    const otherPay = await paymentDetail(state.owner, other.payment.id);
    expect(otherPay.refunded_paise).toBe(0);
    expect(otherPay.refunds.length).toBe(0);

    // Concurrent requests with the same new key return one refund and one duplicate.
    const concurrent = await paidInvoice(state.owner, state.branchA);
    const concurrentKey = `idem-concurrent-${stamp}`;
    const [c1, c2] = await Promise.all([
      state.owner.post(`/api/payments/${concurrent.payment.id}/refunds`, { amountPaise: 10000, reason: "Concurrent idempotent", idempotencyKey: concurrentKey }),
      state.owner.post(`/api/payments/${concurrent.payment.id}/refunds`, { amountPaise: 10000, reason: "Concurrent idempotent", idempotencyKey: concurrentKey }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    expect(statuses).toEqual([200, 201]);
    expect(c1.data.refund.id).toBe(c2.data.refund.id);
    const cPay = await paymentDetail(state.owner, concurrent.payment.id);
    expect(cPay.refunded_paise).toBe(10000);
    expect(cPay.refunds.length).toBe(1);
    expect(cPay.refunds[0].id).toBe(c1.data.refund.id);
  }, 60000);

  test("simultaneous refund requests and approvals cannot exceed the refundable balance", async () => {
    const { invoice, payment } = await paidInvoice(state.owner, state.branchA);
    const [s1, s2] = await Promise.all([
      state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 30000, reason: "Concurrent refund A" }),
      state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 30000, reason: "Concurrent refund B" }),
    ]);
    expect([s1.status, s2.status].sort()).toEqual([201, 400]);
    const failed = s1.status === 400 ? s1 : s2;
    expect(failed.data.code).toBe("OVER_REFUND");
    let pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("PARTIALLY_REFUNDED");
    expect(pay.refunded_paise).toBe(30000);
    expect(pay.refundable_paise).toBe(20000);
    expect(pay.refunds.filter((r: any) => r.status === "PROCESSED").length).toBe(1);
    let inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(30000);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(1);

    // Two simultaneous final refunds: exactly one must succeed.
    const [f1, f2] = await Promise.all([
      state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 20000, reason: "Concurrent final A" }),
      state.owner.post(`/api/payments/${payment.id}/refunds`, { amountPaise: 20000, reason: "Concurrent final B" }),
    ]);
    expect([f1.status, f2.status].sort()).toEqual([201, 409]);
    const rejected = f1.status === 409 ? f1 : f2;
    expect(["ALREADY_REFUNDED", "OVER_REFUND"]).toContain(rejected.data.code);
    pay = await paymentDetail(state.owner, payment.id);
    expect(pay.status).toBe("REFUNDED");
    expect(pay.refunded_paise).toBe(50000);
    expect(pay.refunds.filter((r: any) => r.status === "PROCESSED").length).toBe(2);
    inv = await invoiceDetail(state.owner, invoice.id);
    expect(inv.refunded_paise).toBe(50000);
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").reduce((s: number, n: any) => s + n.amount_paise, 0)).toBe(50000);

    // Two simultaneous approvals of the same pending refund: only one succeeds and one credit note is created.
    const approvalCase = await paidInvoice(state.owner, state.branchA);
    const pending = await state.cashierA.post(`/api/payments/${approvalCase.payment.id}/refunds`, { amountPaise: 20000, reason: "Double approval test" });
    expect(pending.status).toBe(201);
    const [a1, a2] = await Promise.all([
      state.managerA.post(`/api/refunds/${pending.data.refund.id}/approve`),
      state.owner.post(`/api/refunds/${pending.data.refund.id}/approve`),
    ]);
    expect([a1.status, a2.status].sort()).toEqual([200, 409]);
    const approvedPay = await paymentDetail(state.owner, approvalCase.payment.id);
    expect(approvedPay.status).toBe("PARTIALLY_REFUNDED");
    expect(approvedPay.refunded_paise).toBe(20000);
    const approvedInv = await invoiceDetail(state.owner, approvalCase.invoice.id);
    expect(approvedInv.refunded_paise).toBe(20000);
    expect(approvedInv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(1);
  }, 60000);

  test("pending/failed payments are rejected; failed refund does not change balances and retry succeeds", async () => {
    // Pending sandbox payment cannot be refunded.
    const pending = await paidInvoice(state.owner, state.branchA, { sandbox: true });
    let res = await state.owner.post(`/api/payments/${pending.payment.id}/refunds`, { amountPaise: 1000, reason: "Pending payment refund" });
    expect(res.status).toBe(409);
    expect(res.data.code).toBe("INVALID_STATE");
    expect((await paymentDetail(state.owner, pending.payment.id)).refunds.length).toBe(0);

    // Failed sandbox payment cannot be refunded.
    const failedSim = await state.owner.post(`/api/payments/${pending.payment.id}/simulate`, { outcome: "FAILURE" });
    expect(failedSim.status).toBe(200);
    expect(failedSim.data.payment.status).toBe("FAILED");
    res = await state.owner.post(`/api/payments/${pending.payment.id}/refunds`, { amountPaise: 1000, reason: "Failed payment refund" });
    expect(res.status).toBe(409);
    expect(res.data.code).toBe("INVALID_STATE");
    expect((await paymentDetail(state.owner, pending.payment.id)).refunds.length).toBe(0);

    // Successful sandbox payment: simulated refund failure leaves payment/invoice unchanged, then retry succeeds.
    const sandbox = await paidInvoice(state.owner, state.branchA, { sandbox: true });
    const simOk = await state.owner.post(`/api/payments/${sandbox.payment.id}/simulate`, { outcome: "SUCCESS" });
    expect(simOk.status).toBe(200);
    expect(simOk.data.payment.status).toBe("SUCCESS");
    expect(simOk.data.payment.mode).toBe("SANDBOX");

    const reqFail = await state.cashierA.post(`/api/payments/${sandbox.payment.id}/refunds`, { amountPaise: 20000, reason: "Sandbox failed refund" });
    expect(reqFail.status).toBe(201);
    expect(reqFail.data.refund.status).toBe("PENDING");
    const failedRefund = await state.owner.post(`/api/refunds/${reqFail.data.refund.id}/approve`, { simulateOutcome: "FAILURE" });
    expect(failedRefund.status).toBe(409);
    expect(failedRefund.data.code).toBe("REFUND_FAILED");
    expect(failedRefund.data.refund.status).toBe("FAILED");
    expect(String(failedRefund.data.refund.failure_reason)).toContain("Simulated sandbox refund failure");
    state.failedRefundId = reqFail.data.refund.id;

    let pay = await paymentDetail(state.owner, sandbox.payment.id);
    expect(pay.status).toBe("SUCCESS");
    expect(pay.refunded_paise).toBe(0);
    expect(pay.pending_refund_paise).toBe(0);
    expect(pay.refundable_paise).toBe(50000);
    expect(pay.available_refund_paise).toBe(50000);
    let inv = await invoiceDetail(state.owner, sandbox.invoice.id);
    expect(inv.refunded_paise).toBe(0);
    expect(inv.refund_status).toBe("NONE");
    expect(inv.credit_notes.length).toBe(0);
    // Approving or rejecting a FAILED refund is an invalid transition.
    expect((await state.owner.post(`/api/refunds/${reqFail.data.refund.id}/approve`)).status).toBe(409);
    expect((await state.owner.post(`/api/refunds/${reqFail.data.refund.id}/reject`, { reason: "Late" })).status).toBe(409);

    // Retry the refund after the failure.
    const retryReq = await state.cashierA.post(`/api/payments/${sandbox.payment.id}/refunds`, { amountPaise: 20000, reason: "Sandbox retry refund" });
    expect(retryReq.status).toBe(201);
    expect(retryReq.data.refund.id).not.toBe(reqFail.data.refund.id);
    const retryApproved = await state.owner.post(`/api/refunds/${retryReq.data.refund.id}/approve`, { simulateOutcome: "SUCCESS" });
    expect(retryApproved.status).toBe(200);
    expect(retryApproved.data.refund.status).toBe("PROCESSED");
    expect(retryApproved.data.refund.mode).toBe("SANDBOX");
    expect(String(retryApproved.data.refund.reference)).toMatch(/^sim_refund_/);
    pay = await paymentDetail(state.owner, sandbox.payment.id);
    expect(pay.status).toBe("PARTIALLY_REFUNDED");
    expect(pay.refunded_paise).toBe(20000);
    expect(pay.refundable_paise).toBe(30000);
    inv = await invoiceDetail(state.owner, sandbox.invoice.id);
    expect(inv.refunded_paise).toBe(20000);
    expect(inv.refund_status).toBe("PARTIALLY_REFUNDED");
    expect(inv.credit_notes.filter((n: any) => n.kind === "REFUND").length).toBe(1);
    expect(inv.credit_notes.find((n: any) => n.kind === "REFUND").amount_paise).toBe(20000);

    // Finish the sandbox payment with a normal approval (remaining 30000).
    const finalReq = await state.cashierA.post(`/api/payments/${sandbox.payment.id}/refunds`, { amountPaise: 30000, reason: "Sandbox remaining refund" });
    expect(finalReq.status).toBe(201);
    const finalApproved = await state.owner.post(`/api/refunds/${finalReq.data.refund.id}/approve`);
    expect(finalApproved.status).toBe(200);
    expect(finalApproved.data.refund.status).toBe("PROCESSED");
    pay = await paymentDetail(state.owner, sandbox.payment.id);
    expect(pay.status).toBe("REFUNDED");
    expect(pay.refunded_paise).toBe(50000);
    expect(pay.refunds.filter((r: any) => r.status === "FAILED").length).toBe(1);
    expect(pay.refunds.filter((r: any) => r.status === "PROCESSED").length).toBe(2);
    inv = await invoiceDetail(state.owner, sandbox.invoice.id);
    expect(inv.refunded_paise).toBe(50000);
    expect(inv.refund_status).toBe("REFUNDED");

    // Sandbox-only failure simulation is rejected for counter refunds; invalid outcome values are rejected.
    const counter = await paidInvoice(state.owner, state.branchA);
    const counterReq = await state.cashierA.post(`/api/payments/${counter.payment.id}/refunds`, { amountPaise: 10000, reason: "Counter refund" });
    expect(counterReq.status).toBe(201);
    const badOutcome = await state.owner.post(`/api/refunds/${counterReq.data.refund.id}/approve`, { simulateOutcome: "MAYBE" });
    expect(badOutcome.status).toBe(400);
    const notSandbox = await state.owner.post(`/api/refunds/${counterReq.data.refund.id}/approve`, { simulateOutcome: "FAILURE" });
    expect(notSandbox.status).toBe(400);
    expect(notSandbox.data.code).toBe("NOT_SANDBOX");
    const stillPending = (await allRefunds(state.owner)).find((r) => r.id === counterReq.data.refund.id);
    expect(stillPending.status).toBe("PENDING");
    const counterApproved = await state.owner.post(`/api/refunds/${counterReq.data.refund.id}/approve`);
    expect(counterApproved.status).toBe(200);
    expect(counterApproved.data.refund.status).toBe("PROCESSED");
    expect(counterApproved.data.refund.mode).toBe("COUNTER");
  }, 60000);

  test("cancelled invoice, fully refunded invoice and partially refunded invoice states", async () => {
    // Partially refunded invoice cannot be cancelled; after full refund it can be cancelled, with no further refunds allowed.
    const full = await paidInvoice(state.owner, state.branchA);
    const first = await state.owner.post(`/api/payments/${full.payment.id}/refunds`, { amountPaise: 10000, reason: "Partial before cancel" });
    expect(first.status).toBe(201);
    let inv = await invoiceDetail(state.owner, full.invoice.id);
    expect(inv.status).toBe("PAID");
    expect(inv.refund_status).toBe("PARTIALLY_REFUNDED");
    expect(inv.refunded_paise).toBe(10000);
    const earlyCancel = await state.owner.post(`/api/invoices/${full.invoice.id}/cancel`, { reason: "Not yet fully refunded" });
    expect(earlyCancel.status).toBe(409);
    expect(earlyCancel.data.code).toBe("PAYMENTS_EXIST");

    const rest = await state.owner.post(`/api/payments/${full.payment.id}/refunds`, { amountPaise: 40000, reason: "Refund rest then cancel" });
    expect(rest.status).toBe(201);
    inv = await invoiceDetail(state.owner, full.invoice.id);
    expect(inv.status).toBe("PAID");
    expect(inv.refund_status).toBe("REFUNDED");
    expect(inv.refunded_paise).toBe(50000);
    expect(inv.summary.due).toBe(0);

    const cancel = await state.owner.post(`/api/invoices/${full.invoice.id}/cancel`, { reason: "Fully refunded order" });
    expect(cancel.status).toBe(200);
    expect(cancel.data.invoice.status).toBe("CANCELLED");
    expect(cancel.data.invoice.credit_notes.some((n: any) => n.kind === "CANCELLATION" && n.amount_paise === 0)).toBe(true);
    expect(cancel.data.invoice.credit_notes.filter((n: any) => n.kind === "REFUND").reduce((s: number, n: any) => s + n.amount_paise, 0)).toBe(50000);

    // After cancellation: no payment and no refund.
    expect((await state.owner.post(`/api/invoices/${full.invoice.id}/payments`, { method: "CASH", amountPaise: 100 })).status).toBe(409);
    const extra = await state.owner.post(`/api/payments/${full.payment.id}/refunds`, { amountPaise: 100, reason: "After cancel" });
    expect(extra.status).toBe(409);
    expect(extra.data.code).toBe("ALREADY_REFUNDED");
    const pay = await paymentDetail(state.owner, full.payment.id);
    expect(pay.status).toBe("REFUNDED");
    expect(pay.refunded_paise).toBe(50000);
    expect(pay.refunds.length).toBe(2);
  }, 60000);

  test("audit trail preserves refund history, including failed and rejected attempts", async () => {
    const requested = await state.owner.get("/api/audit-logs?eventType=REFUND_REQUESTED&limit=200");
    expect(requested.status).toBe(200);
    expect(requested.data.items.length).toBeGreaterThan(10);

    const processed = await state.owner.get("/api/audit-logs?eventType=REFUND_PROCESSED&limit=200");
    expect(processed.status).toBe(200);
    const processedRefunds = (await allRefunds(state.owner)).filter((r) => r.status === "PROCESSED");
    expect(processed.data.items.length).toBe(processedRefunds.length);
    expect(processed.data.items.every((l: any) => l.metadata?.paymentStatus === "PARTIALLY_REFUNDED" || l.metadata?.paymentStatus === "REFUNDED")).toBe(true);

    const failed = await state.owner.get("/api/audit-logs?eventType=REFUND_FAILED&limit=200");
    expect(failed.status).toBe(200);
    expect(failed.data.items.some((l: any) => l.entity_id === state.failedRefundId && l.metadata?.amountPaise === 20000)).toBe(true);

    const rejected = await state.owner.get("/api/audit-logs?eventType=REFUND_REJECTED&limit=200");
    expect(rejected.status).toBe(200);
    expect(rejected.data.items.length).toBeGreaterThanOrEqual(1);

    const rejectedRefunds = (await allRefunds(state.owner)).filter((r) => r.status === "REJECTED");
    expect(rejected.data.items.length).toBe(rejectedRefunds.length);
    const failedRefunds = (await allRefunds(state.owner)).filter((r) => r.status === "FAILED");
    expect(failed.data.items.length).toBe(failedRefunds.length);
  }, 60000);
});

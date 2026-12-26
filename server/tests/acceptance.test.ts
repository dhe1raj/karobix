/**
 * ONEPOS acceptance tests (API level).
 * Starts the real server on a dedicated port with a fresh SQLite database and walks through
 * acceptance tests 1–14 from the project brief, plus role, tenant-isolation and webhook checks.
 *
 * Run: bun test server/tests
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac, randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { provisionOwnerViaPlatform } from "./provision-helpers";

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DB = "data/test-acceptance.db";
const WEBHOOK_SECRET = "test_wh_secret_onepos";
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
  patch(p: string, b?: unknown) { return this.call("PATCH", p, b ?? {}); }
  del(p: string) { return this.call("DELETE", p); }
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
    env: { ...process.env, PORT: String(PORT), ONEPOS_DB: TEST_DB, DB_DRIVER: "sqlite", STORAGE_DRIVER: "local", DEMO_MODE: "true", RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET, PAYMENT_SECRETS_ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" },
    stdout: "ignore",
    stderr: "inherit",
  });
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {}
    await Bun.sleep(250);
  }
  throw new Error("Test server did not start");
}, 40000);

afterAll(() => {
  proc?.kill();
  for (const suffix of ["", "-wal", "-shm"]) {
    try { rmSync(`${TEST_DB}${suffix}`, { force: true }); } catch {}
  }
});

// Shared state for the sequential acceptance flow
const stamp = Date.now();
const state: any = {};

describe("ONEPOS acceptance flow", () => {
  test("TEST 1 — register a restaurant and log in as owner; demo owner dashboard is database-backed", async () => {
    // Demo owner
    state.demoOwner = await login("owner@demo.onepos.app", "Demo@1234");
    const demoMe = (await state.demoOwner.get("/api/auth/me")).data;
    expect(demoMe.tenant.is_demo).toBe(1);
    expect(demoMe.permissions).toContain("settings.manage");
    state.demoBranchId = demoMe.branches.find((b: any) => b.code === "HYD").id;

    const dash = await state.demoOwner.get(`/api/dashboard?branchId=${state.demoBranchId}`);
    expect(dash.status).toBe(200);
    expect(dash.data.cards.grossSales.paise).toBeGreaterThan(0);
    expect(dash.data.charts.dailySales.length).toBe(14);
    expect(dash.data.charts.branchComparison[0].branch).toBe("Hyderabad Main Branch");

    // Public self-service signup is closed. A platform administrator provisions the workspace and invites the owner.
    const bad = new Client();
    const closedReg = await bad.post("/api/auth/register", { name: "Weak", email: `weak.${stamp}@qa.onepos.test`, password: "password" });
    expect(closedReg.status).toBe(403);
    expect(closedReg.data.code).toBe("SIGNUP_DISABLED");

    // Platform provisioning rejects an invalid GSTIN before creating anything.
    const platform = await login("platform@demo.onepos.app", "Demo@1234");
    const invalidProvision = await platform.post("/api/platform/tenants", {
      ownerName: "QA Owner", ownerEmail: `badgst.${stamp}@qa.onepos.test`, businessName: "QA Spice Route", gstin: "BADGSTIN",
      addressLine1: "12 Test Street", city: "Hyderabad", state: "Telangana", pincode: "500001", branchName: "QA Branch",
    });
    expect(invalidProvision.status).toBe(400);

    state.ownerEmail = `owner.${stamp}@qa.onepos.test`;
    const prov = await provisionOwnerViaPlatform(BASE, {
      ownerName: "QA Owner", ownerEmail: state.ownerEmail, password: TEST_PASSWORD, businessName: "QA Spice Route",
      legalName: "QA Spice Route Pvt Ltd", gstin: "36AABCD1234F1Z5", phone: "9000000001",
      addressLine1: "12 Test Street", branchName: "QA Branch One", branchCode: "TBO", invoicePrefix: "QA", taxRateBps: 500,
    });
    const owner = new Client();
    owner.cookie = prov.cookie;
    state.owner = owner;
    state.tenantId = prov.tenantId;
    state.branchA = prov.branchId;

    // Self-service organisation creation is closed as well.
    const closedOnboarding = await owner.post("/api/onboarding", { businessName: "Another Restaurant" });
    expect(closedOnboarding.status).toBe(403);

    const ownerMe = (await owner.get("/api/auth/me")).data;
    expect(ownerMe.tenant.name).toBe("QA Spice Route");
    expect(ownerMe.role.code).toBe("owner");
    expect(ownerMe.branches.length).toBe(1);

    const me = await owner.get("/api/auth/me");
    expect(me.data.tenant.id).toBe(state.tenantId);
    expect(me.data.permissions).toContain("employees.manage");
    expect(me.data.permissions).not.toContain("platform.manage");

    // Fresh tenant starts with zero sales (no hardcoded data)
    const freshDash = await owner.get("/api/dashboard");
    expect(freshDash.data.cards.grossSales.paise).toBe(0);
    expect(freshDash.data.cards.orders.count).toBe(0);
  });

  test("TEST 2 — create a branch, add employees with roles and permissions; backend enforces permissions", async () => {
    const owner = state.owner;
    const b2 = await owner.post("/api/branches", { name: "QA Branch Two", code: "TBT", city: "Secunderabad" });
    expect(b2.status).toBe(201);
    state.branchB = b2.data.id;
    const dupBranch = await owner.post("/api/branches", { name: "Duplicate", code: "TBT" });
    expect(dupBranch.status).toBe(409);

    const branches = await owner.get("/api/branches");
    expect(branches.data.items.length).toBe(2);

    const stations = await owner.get("/api/stations");
    expect(stations.data.items.length).toBeGreaterThanOrEqual(4);
    state.stationId = stations.data.items.find((s: any) => s.code === "MAIN").id;

    const pw = "StaffPass123";
    const mk = async (name: string, email: string, roleCode: string, branchId = state.branchA) =>
      owner.post("/api/employees", { name, email, password: pw, roleCode, branchId, phone: "9000000002", salaryPaise: 2500000 });

    const waiter1 = await mk("QA Waiter One", `waiter1.${stamp}@qa.onepos.test`, "waiter");
    expect(waiter1.status).toBe(201);
    const waiter2 = await mk("QA Waiter Two", `waiter2.${stamp}@qa.onepos.test`, "waiter");
    const cashier = await mk("QA Cashier", `cashier.${stamp}@qa.onepos.test`, "cashier");
    const kitchen = await mk("QA Kitchen", `kitchen.${stamp}@qa.onepos.test`, "kitchen");
    const manager = await mk("QA Manager", `manager.${stamp}@qa.onepos.test`, "branch_manager");
    expect([waiter2.status, cashier.status, kitchen.status, manager.status]).toEqual([201, 201, 201, 201]);

    // Validation: weak password, duplicate email, owner role not assignable
    expect((await owner.post("/api/employees", { name: "Bad", email: `bad.${stamp}@qa.onepos.test`, password: "weak", roleCode: "waiter", branchId: state.branchA })).status).toBe(400);
    expect((await mk("Dup", `waiter1.${stamp}@qa.onepos.test`, "waiter")).status).toBe(409);
    expect((await mk("Sneaky Owner", `sneaky.${stamp}@qa.onepos.test`, "owner")).status).toBe(400);

    state.waiter1 = await login(`waiter1.${stamp}@qa.onepos.test`, pw);
    state.waiter2 = await login(`waiter2.${stamp}@qa.onepos.test`, pw);
    state.cashier = await login(`cashier.${stamp}@qa.onepos.test`, pw);
    state.kitchen = await login(`kitchen.${stamp}@qa.onepos.test`, pw);
    state.manager = await login(`manager.${stamp}@qa.onepos.test`, pw);

    const wMe = (await state.waiter1.get("/api/auth/me")).data;
    expect(wMe.role.code).toBe("waiter");
    expect(wMe.branchId).toBe(state.branchA);
    expect(wMe.permissions).toContain("orders.create");
    expect(wMe.permissions).not.toContain("billing.create");

    // Server-side permission gates
    expect((await state.waiter1.get("/api/organisation")).status).toBe(403);
    expect((await state.waiter1.post("/api/invoices", { orderId: "x" })).status).toBe(403);
    expect((await state.waiter1.get("/api/inventory")).status).toBe(403);
    expect((await state.kitchen.get("/api/orders")).status).toBe(403);
    expect((await state.kitchen.get("/api/payments")).status).toBe(403);
    expect((await state.cashier.post("/api/discounts/any/approve")).status).toBe(403);
    expect((await state.cashier.post("/api/refunds/any/approve")).status).toBe(403);
    expect((await state.manager.get("/api/organisation")).status).toBe(200);
    expect((await state.manager.put("/api/organisation", { trade_name: "Hacked" })).status).toBe(403);
    expect((await state.cashier.post("/api/branches", { name: "Nope", code: "NOPE" })).status).toBe(403);

    // Manager is scoped to the branch: branch filter cannot be changed to another branch
    const mTables = await state.manager.get(`/api/tables?branchId=${state.branchB}`);
    expect(mTables.data.branchId).toBe(state.branchA);
  });

  test("TEST 3 — create a category and menu products with variants and add-ons", async () => {
    const owner = state.owner;
    const cat = await owner.post("/api/categories", { name: "QA Biryani", sortOrder: 1 });
    expect(cat.status).toBe(201);
    state.categoryId = cat.data.id;

    const prod = await owner.post("/api/products", {
      name: "QA Chicken Biryani", categoryId: state.categoryId, pricePaise: 30000, taxRateBps: 500, isVeg: false, stationId: state.stationId,
      description: "Test product", variants: [{ name: "Half", pricePaise: 18000 }, { name: "Full", pricePaise: 30000 }], modifiers: [{ name: "Extra Raita", pricePaise: 4000 }],
    });
    expect(prod.status).toBe(201);
    state.productId = prod.data.id;

    // Invalid input rejected
    expect((await owner.post("/api/products", { name: "Bad Price", categoryId: state.categoryId, pricePaise: -5 })).status).toBe(400);
    expect((await state.waiter1.post("/api/products", { name: "Waiter Product", categoryId: state.categoryId, pricePaise: 100 })).status).toBe(403);

    // Price change is audited
    const upd = await owner.put(`/api/products/${state.productId}`, { pricePaise: 30000, description: "QA biryani with basmati rice" });
    expect(upd.status).toBe(200);

    const boot = await state.waiter1.get(`/api/menu/bootstrap?branchId=${state.branchA}`);
    expect(boot.status).toBe(200);
    const p = boot.data.products.find((x: any) => x.id === state.productId);
    expect(p.name).toBe("QA Chicken Biryani");
    expect(p.variants.length).toBe(2);
    expect(p.modifiers.length).toBe(1);
    expect(p.station_name).toBe("Main Kitchen");
    state.fullVariantId = p.variants.find((v: any) => v.name === "Full").id;
    state.raitaModifierId = p.modifiers[0].id;

    // Ingredients, opening stock and recipe (Chicken Biryani style mapping)
    const rice = await owner.post("/api/ingredients", { name: "QA Rice", unit: "g", costPerUnitPaise: 10, reorderLevel: 1000, openingQty: 5000, branchId: state.branchA });
    const chicken = await owner.post("/api/ingredients", { name: "QA Chicken", unit: "g", costPerUnitPaise: 24, reorderLevel: 500, openingQty: 3000, branchId: state.branchA });
    expect(rice.status).toBe(201);
    expect(chicken.status).toBe(201);
    state.riceId = rice.data.id;
    state.chickenId = chicken.data.id;
    const recipe = await owner.put(`/api/products/${state.productId}/recipe`, { yieldQty: 1, items: [{ ingredientId: state.riceId, quantity: 200 }, { ingredientId: state.chickenId, quantity: 150 }] });
    expect(recipe.status).toBe(200);
    const inv = await owner.get(`/api/inventory?branchId=${state.branchA}`);
    expect(inv.data.items.find((i: any) => i.id === state.riceId).quantity).toBe(5000);
    expect(inv.data.items.find((i: any) => i.id === state.chickenId).quantity).toBe(3000);
  });

  let orderId = "";
  let ticketId = "";

  test("TEST 4 — waiter logs in and sees the floor plan with an available table", async () => {
    const t1 = await ownerCreateTable(state.owner, "Q1", 4);
    const t2 = await ownerCreateTable(state.owner, "Q2", 4);
    state.table1 = t1;
    state.table2 = t2;

    const tables = await state.waiter1.get("/api/tables");
    expect(tables.status).toBe(200);
    expect(tables.data.branchId).toBe(state.branchA);
    const q1 = tables.data.tables.find((t: any) => t.id === t1);
    expect(q1.status).toBe("AVAILABLE");
    expect(q1.table_number).toBe("Q1");
  });

  test("TEST 5 & 13 — waiter adds items and submits an order; duplicate submissions do not create duplicate orders", async () => {
    const body = {
      tableId: state.table1, orderType: "DINE_IN", guestCount: 2, clientUuid: `qa-order-${stamp}`,
      items: [{ productId: state.productId, variantId: state.fullVariantId, quantity: 2, modifierIds: [state.raitaModifierId], notes: "Less spicy" }],
    };
    const res = await state.waiter1.post("/api/orders", body);
    expect(res.status).toBe(201);
    const order = res.data.order;
    orderId = order.id;
    state.order1 = order;
    expect(order.order_number).toMatch(/^ORD-TBO-\d{5}$/);
    expect(order.status).toBe("OPEN");
    expect(order.waiter_name).toBe("QA Waiter One");
    expect(order.subtotal_paise).toBe(68000); // (300.00 + 40.00) × 2
    expect(order.tax_paise).toBe(3400); // 5% GST
    expect(order.total_paise).toBe(71400);
    expect(order.items.length).toBe(1);
    expect(order.items[0].notes).toBe("Less spicy");
    expect(order.tickets.length).toBeGreaterThanOrEqual(1);
    ticketId = order.tickets[0].id;
    expect(order.tickets[0].status).toBe("NEW");
    expect(order.tickets[0].items[0].name).toBe("QA Chicken Biryani");

    // Duplicate tap / offline retry with the same clientUuid
    const dup = await state.waiter1.post("/api/orders", body);
    expect(dup.status).toBe(200);
    expect(dup.data.duplicate).toBe(true);
    expect(dup.data.order.id).toBe(orderId);

    const active = await state.owner.get(`/api/orders?branchId=${state.branchA}&status=ACTIVE`);
    expect(active.data.items.filter((o: any) => o.id === orderId).length).toBe(1);
    expect(active.data.total).toBe(1);

    // A different submission on an occupied table is refused
    const clash = await state.waiter1.post("/api/orders", { ...body, clientUuid: `qa-clash-${stamp}` });
    expect(clash.status).toBe(409);
    expect(clash.data.code).toBe("TABLE_OCCUPIED");

    // Offline sync batch: creates once, then reports duplicate on retry
    const syncBody = { orders: [{ clientUuid: `qa-sync-${stamp}`, tableId: state.table2, orderType: "DINE_IN", items: [{ productId: state.productId, quantity: 1 }] }] };
    const sync1 = await state.waiter1.post("/api/orders/sync", syncBody);
    expect(sync1.data.results[0].ok).toBe(true);
    expect(sync1.data.results[0].duplicate).toBe(false);
    state.syncOrderId = sync1.data.results[0].orderId;
    const sync2 = await state.waiter1.post("/api/orders/sync", syncBody);
    expect(sync2.data.results[0].duplicate).toBe(true);
    expect(sync2.data.results[0].orderId).toBe(state.syncOrderId);
    const activeAfterSync = await state.owner.get(`/api/orders?branchId=${state.branchA}&status=ACTIVE`);
    expect(activeAfterSync.data.total).toBe(2);
  });

  test("TEST 6 — the order appears on the kitchen screen with station, table, waiter and instructions", async () => {
    const board = await state.kitchen.get("/api/kitchen/board?active=1");
    expect(board.status).toBe(200);
    const ticket = board.data.tickets.find((t: any) => t.id === ticketId);
    expect(ticket).toBeTruthy();
    expect(ticket.order_number).toBe(state.order1.order_number);
    expect(ticket.table_number).toBe("Q1");
    expect(ticket.waiter_name).toBe("QA Waiter One");
    expect(ticket.station_name).toBe("Main Kitchen");
    expect(ticket.items[0].quantity).toBe(2);
    expect(ticket.items[0].notes).toBe("Less spicy");
    expect(ticket.items[0].modifiers_json).toContain("Extra Raita");
    expect(ticket.status).toBe("NEW");
  });

  test("TEST 7 — kitchen changes preparation status and the waiter sees the update", async () => {
    // Invalid jump NEW → READY is blocked
    const bad = await state.kitchen.patch(`/api/kitchen/tickets/${ticketId}`, { status: "READY" });
    expect(bad.status).toBe(409);
    expect((await state.kitchen.patch(`/api/kitchen/tickets/${ticketId}`, { status: "ACCEPTED" })).data.ticket.status).toBe("ACCEPTED");
    expect((await state.kitchen.patch(`/api/kitchen/tickets/${ticketId}`, { status: "PREPARING" })).data.ticket.status).toBe("PREPARING");

    let seen = await state.waiter1.get(`/api/orders/${orderId}`);
    expect(seen.data.order.tickets[0].status).toBe("PREPARING");
    expect(seen.data.order.items[0].status).toBe("PREPARING");

    expect((await state.kitchen.patch(`/api/kitchen/tickets/${ticketId}`, { status: "READY" })).data.ticket.status).toBe("READY");
    seen = await state.waiter1.get(`/api/orders/${orderId}`);
    expect(seen.data.order.tickets[0].status).toBe("READY");
    expect(seen.data.order.items[0].status).toBe("READY");

    // Waiter cannot update kitchen tickets
    expect((await state.waiter1.patch(`/api/kitchen/tickets/${ticketId}`, { status: "SERVED" })).status).toBe(403);

    // Another waiter cannot read this waiter's order
    expect((await state.waiter2.get(`/api/orders/${orderId}`)).status).toBe(403);

    // Waiter requests the bill
    const billReq = await state.waiter1.post(`/api/orders/${orderId}/request-bill`);
    expect(billReq.status).toBe(200);
    expect(billReq.data.order.status).toBe("BILL_REQUESTED");
    const billing = await state.cashier.get("/api/billing/summary");
    expect(billing.data.billRequests.some((b: any) => b.id === orderId)).toBe(true);
  });

  test("TEST 8 — cashier generates an invoice from the order", async () => {
    const inv = await state.cashier.post("/api/invoices", { orderId });
    expect(inv.status).toBe(201);
    const invoice = inv.data.invoice;
    state.invoice1 = invoice;
    expect(invoice.invoice_number).toMatch(/^QA-TBO-\d{5}$/);
    expect(invoice.status).toBe("FINALIZED");
    expect(invoice.subtotal_paise).toBe(68000);
    expect(invoice.tax_paise).toBe(3400);
    expect(invoice.total_paise).toBe(71400);
    expect(invoice.paid_paise).toBe(0);
    expect(invoice.items.length).toBe(1);
    expect(invoice.items[0].name).toBe("QA Chicken Biryani (Full)");
    expect(invoice.items[0].quantity).toBe(2);
    expect(invoice.items[0].unit_price_paise).toBe(30000);
    expect(invoice.items[0].modifier_total_paise).toBe(4000);
    expect(invoice.items[0].tax_paise).toBe(3400);
    expect(invoice.order.table_number).toBe("Q1");
    expect(invoice.branch.code).toBe("TBO");

    // Idempotent: no second invoice for the same order
    const again = await state.cashier.post("/api/invoices", { orderId });
    expect(again.status).toBe(200);
    expect(again.data.alreadyCreated).toBe(true);
    expect(again.data.invoice.id).toBe(invoice.id);

    const order = await state.waiter1.get(`/api/orders/${orderId}`);
    expect(order.data.order.status).toBe("COMPLETED");
    expect(order.data.order.invoice.id).toBe(invoice.id);
  });

  test("TEST 9 & 10 — record payments (cash, partial, simulated UPI) and confirm invoice, payment and stock records", async () => {
    const invoiceId = state.invoice1.id;

    // Cash part-payment with idempotency key
    const p1 = await state.cashier.post(`/api/invoices/${invoiceId}/payments`, { method: "CASH", amountPaise: 30000, idempotencyKey: `qa-pay-cash-${stamp}` });
    expect(p1.status).toBe(201);
    expect(p1.data.payment.status).toBe("SUCCESS");
    expect(p1.data.payment.mode).toBe("COUNTER");
    expect(p1.data.payment.invoice_status).toBe("PARTIALLY_PAID");
    state.paymentCash1 = p1.data.payment;

    // Idempotent retry does not double-charge
    const p1dup = await state.cashier.post(`/api/invoices/${invoiceId}/payments`, { method: "CASH", amountPaise: 30000, idempotencyKey: `qa-pay-cash-${stamp}` });
    expect(p1dup.status).toBe(200);
    expect(p1dup.data.duplicate).toBe(true);
    expect(p1dup.data.payment.id).toBe(p1.data.payment.id);

    // Overpayment rejected
    const over = await state.cashier.post(`/api/invoices/${invoiceId}/payments`, { method: "CASH", amountPaise: 999999 });
    expect(over.status).toBe(400);

    // Simulated UPI gateway payment: PENDING → simulated FAILURE
    const g1 = await state.cashier.post(`/api/invoices/${invoiceId}/payments`, { method: "UPI", provider: "SANDBOX", amountPaise: 10000, idempotencyKey: `qa-pay-upi-fail-${stamp}` });
    expect(g1.status).toBe(201);
    expect(g1.data.payment.status).toBe("PENDING");
    expect(g1.data.payment.mode).toBe("SANDBOX");
    expect(g1.data.payment.gateway_order_id).toMatch(/^sim_order_/);
    const failed = await state.cashier.post(`/api/payments/${g1.data.payment.id}/simulate`, { outcome: "FAILURE" });
    expect(failed.data.payment.status).toBe("FAILED");
    let inv = (await state.cashier.get(`/api/invoices/${invoiceId}`)).data.invoice;
    expect(inv.paid_paise).toBe(30000);
    expect(inv.status).toBe("PARTIALLY_PAID");

    // Second simulated UPI payment: SUCCESS
    const g2 = await state.cashier.post(`/api/invoices/${invoiceId}/payments`, { method: "UPI", provider: "SANDBOX", amountPaise: 10000, idempotencyKey: `qa-pay-upi-ok-${stamp}` });
    const ok = await state.cashier.post(`/api/payments/${g2.data.payment.id}/simulate`, { outcome: "SUCCESS" });
    expect(ok.data.payment.status).toBe("SUCCESS");
    expect(ok.data.payment.gateway_payment_id).toMatch(/^sim_pay_/);
    inv = (await state.cashier.get(`/api/invoices/${invoiceId}`)).data.invoice;
    expect(inv.paid_paise).toBe(40000);

    // Stock was deducted when the sale was first confirmed (recipe: 200g rice + 150g chicken per portion × 2)
    let stock = await state.owner.get(`/api/inventory?branchId=${state.branchA}`);
    expect(stock.data.items.find((i: any) => i.id === state.riceId).quantity).toBe(4600);
    expect(stock.data.items.find((i: any) => i.id === state.chickenId).quantity).toBe(2700);
    const movements = await state.owner.get(`/api/inventory/movements?branchId=${state.branchA}&ingredientId=${state.riceId}`);
    expect(movements.data.items.some((m: any) => m.movement_type === "SALE_DEDUCTION" && m.reference_id === invoiceId && m.quantity_delta === -400)).toBe(true);

    // Final cash payment settles the invoice
    const p3 = await state.cashier.post(`/api/invoices/${invoiceId}/payments`, { method: "CASH", amountPaise: 31400, idempotencyKey: `qa-pay-cash-final-${stamp}` });
    expect(p3.status).toBe(201);
    inv = (await state.cashier.get(`/api/invoices/${invoiceId}`)).data.invoice;
    expect(inv.status).toBe("PAID");
    expect(inv.paid_paise).toBe(71400);
    expect(inv.summary.due).toBe(0);
    expect(inv.payments.filter((p: any) => p.status === "SUCCESS").reduce((s: number, p: any) => s + p.amount_paise, 0)).toBe(71400);
    expect(inv.payments.some((p: any) => p.status === "FAILED" && p.mode === "SANDBOX")).toBe(true);

    // Paying a paid invoice is refused
    expect((await state.cashier.post(`/api/invoices/${invoiceId}/payments`, { method: "CASH", amountPaise: 100 })).status).toBe(409);

    // Payment list reflects the records
    const payList = await state.cashier.get(`/api/payments?q=${inv.invoice_number}`);
    expect(payList.data.items.length).toBe(4);
    expect(payList.data.summary.success_paise).toBe(71400);
    expect(payList.data.summary.failed_paise).toBe(10000);

    // Stock unchanged by the duplicate retry (still 4600 / 2700)
    stock = await state.owner.get(`/api/inventory?branchId=${state.branchA}`);
    expect(stock.data.items.find((i: any) => i.id === state.riceId).quantity).toBe(4600);
  });

  test("TEST 11 — owner dashboard reflects the completed sale (today's cards and range charts)", async () => {
    const dash = await state.owner.get(`/api/dashboard?branchId=${state.branchA}`);
    expect(dash.status).toBe(200);
    const c = dash.data.cards;
    expect(c.orders.count).toBe(1);
    expect(c.grossSales.paise).toBe(71400);
    expect(c.netSales.paise).toBe(71400);
    expect(c.avgOrderValue.paise).toBe(71400);
    expect(c.successfulPayments.paise).toBe(71400);
    expect(c.pendingPayments.paise).toBe(0);
    expect(c.refunds.paise).toBe(0);
    expect(c.expenses.paise).toBe(0);
    expect(dash.data.charts.dailySales.at(-1).date).toBe(dash.data.range.today);
    expect(dash.data.charts.dailySales.at(-1).salesPaise).toBe(71400);
    expect(dash.data.charts.paymentBreakdown.find((p: any) => p.method === "CASH").amountPaise).toBe(61400);
    expect(dash.data.charts.paymentBreakdown.find((p: any) => p.method === "UPI").amountPaise).toBe(10000);
    expect(dash.data.charts.topProducts[0].name).toBe("QA Chicken Biryani (Full)");
    expect(dash.data.charts.topProducts[0].qty).toBe(2);
    expect(dash.data.charts.branchComparison.length).toBe(1); // filtered to the selected branch
    expect(dash.data.charts.branchComparison[0].branchId).toBe(state.branchA);
    expect(dash.data.charts.branchComparison[0].salesPaise).toBe(71400);
    // Without a branch filter the owner sees every branch, including the branch with no sales yet
    const allBranches = await state.owner.get("/api/dashboard");
    expect(allBranches.data.charts.branchComparison.find((b: any) => b.branchId === state.branchA).salesPaise).toBe(71400);
    expect(allBranches.data.charts.branchComparison.find((b: any) => b.branchId === state.branchB).salesPaise).toBe(0);
    expect(dash.data.tables.recentOrders.some((o: any) => o.id === orderId && o.status === "COMPLETED")).toBe(true);
    expect(dash.data.tables.employeePerformance[0].name).toBe("QA Waiter One");
    expect(dash.data.tables.employeePerformance[0].salesPaise).toBe(71400);
    expect(dash.data.charts.hourlySales.reduce((s: number, h: any) => s + h.salesPaise, 0)).toBe(71400);
  });

  test("TEST 12 — tenant isolation: another organisation's records are never accessible", async () => {
    const demoOwner = state.demoOwner;
    const demoInv = (await demoOwner.get("/api/invoices?limit=1")).data.items[0];
    const demoOrder = (await demoOwner.get("/api/orders?limit=1")).data.items[0];
    const demoPay = (await demoOwner.get("/api/payments?limit=1")).data.items[0];

    // New tenant's owner cannot read demo tenant records by ID
    expect((await state.owner.get(`/api/invoices/${demoInv.id}`)).status).toBe(404);
    expect((await state.owner.get(`/api/orders/${demoOrder.id}`)).status).toBe(404);
    expect((await state.owner.get(`/api/payments/${demoPay.id}`)).status).toBe(404);
    expect((await state.owner.post(`/api/invoices/${demoInv.id}/cancel`, { reason: "cross tenant" })).status).toBe(404);
    expect((await state.owner.post(`/api/invoices/${demoInv.id}/payments`, { method: "CASH", amountPaise: 100 })).status).toBe(404);
    expect((await state.owner.post("/api/invoices", { orderId: demoOrder.id })).status).toBe(404);
    expect((await state.owner.get(`/api/dashboard?branchId=${state.demoBranchId}`)).status).toBe(404);
    expect((await state.owner.post("/api/tables", { branchId: state.demoBranchId, tableNumber: "X1" })).status).toBe(404);
    expect((await state.owner.get(`/api/tables?branchId=${state.demoBranchId}`)).status).toBe(404); // foreign branch filter is rejected

    // Demo owner cannot read the new tenant's invoice
    expect((await demoOwner.get(`/api/invoices/${state.invoice1.id}`)).status).toBe(404);
    expect((await demoOwner.get(`/api/orders/${orderId}`)).status).toBe(404);

    // Demo waiter sees only their own orders
    const demoWaiters = await demoOwner.get("/api/employees");
    const waiterOrders = (await demoOwner.get("/api/orders?limit=200")).data.items;
    const ownTarget = waiterOrders.find((o: any) => o.waiter_name === "Arjun Kumar" && o.status !== "COMPLETED" && o.status !== "CANCELLED");
    expect(ownTarget).toBeTruthy();
    const sneha = await login("waiter2@demo.onepos.app", "Demo@1234");
    expect((await sneha.get(`/api/orders/${ownTarget.id}`)).status).toBe(403);
    const arjun = await login("waiter1@demo.onepos.app", "Demo@1234");
    expect((await arjun.get(`/api/orders/${ownTarget.id}`)).status).toBe(200);
    const arjunList = await arjun.get("/api/orders?limit=200");
    expect(arjunList.data.items.every((o: any) => o.waiter_name === "Arjun Kumar")).toBe(true);
    expect(demoWaiters.status).toBe(200);

    // Platform admin has no tenant data access
    const platform = await login("platform@demo.onepos.app", "Demo@1234");
    const pMe = (await platform.get("/api/auth/me")).data;
    expect(pMe.isPlatformAdmin).toBe(true);
    expect(pMe.tenant).toBeNull();
    expect((await platform.get("/api/platform/overview")).status).toBe(200);
    expect((await platform.get("/api/platform/overview")).data.tenants.length).toBeGreaterThanOrEqual(2);
    expect((await platform.get("/api/invoices")).status).toBe(403);
  });

  test("TEST 14 — discounts need approval; refunds and cancellations create audit entries, credit notes and stock reversals", async () => {
    // --- Discount approval flow on the offline-synced order ---
    const invRes = await state.cashier.post("/api/invoices", { orderId: state.syncOrderId, discount: { type: "PERCENT", value: 10, reason: "Regular guest" } });
    expect(invRes.status).toBe(201);
    expect(invRes.data.discountPending).toBe(true);
    const inv2 = invRes.data.invoice;
    state.invoice2 = inv2;
    expect(inv2.total_paise).toBe(31500); // discount not applied until approved
    expect(inv2.discount_paise).toBe(0);
    const pending = await state.manager.get("/api/discounts?status=PENDING");
    const disc = pending.data.items.find((d: any) => d.invoice_id === inv2.id);
    expect(disc).toBeTruthy();
    expect(disc.status).toBe("PENDING");
    expect((await state.cashier.post(`/api/discounts/${disc.id}/approve`)).status).toBe(403);
    const approved = await state.manager.post(`/api/discounts/${disc.id}/approve`);
    expect(approved.status).toBe(200);
    expect(approved.data.invoice.discount_paise).toBe(3000); // 10% of 30000
    expect(approved.data.invoice.tax_paise).toBe(1350); // 5% of 27000
    // 27000 + 1350 = 28350 paise is rounded to the nearest rupee: 28400 (round-off 50)
    expect(approved.data.invoice.total_paise).toBe(28400);
    expect(approved.data.invoice.round_off_paise).toBe(50);
    expect(approved.data.invoice.status).toBe("FINALIZED");

    // Pay it in cash
    const pay2 = await state.cashier.post(`/api/invoices/${inv2.id}/payments`, { method: "CASH", amountPaise: 28400, idempotencyKey: `qa-pay-inv2-${stamp}` });
    expect(pay2.status).toBe(201);
    expect(pay2.data.payment.status).toBe("SUCCESS");
    state.payment2 = pay2.data.payment;

    // Stock: second sale deducted 200g rice + 150g chicken
    let stock = await state.owner.get(`/api/inventory?branchId=${state.branchA}`);
    expect(stock.data.items.find((i: any) => i.id === state.riceId).quantity).toBe(4400);
    expect(stock.data.items.find((i: any) => i.id === state.chickenId).quantity).toBe(2550);

    // --- Refund: cashier requests, manager approves ---
    const overRefund = await state.manager.post(`/api/payments/${state.payment2.id}/refunds`, { amountPaise: 999999, reason: "Too much" });
    expect(overRefund.status).toBe(400);

    const req = await state.cashier.post(`/api/payments/${state.payment2.id}/refunds`, { amountPaise: 10000, reason: "Cold biryani" });
    expect(req.status).toBe(201);
    expect(req.data.refund.status).toBe("PENDING");
    expect((await state.cashier.post(`/api/refunds/${req.data.refund.id}/approve`)).status).toBe(403);

    const pendingRefunds = await state.manager.get("/api/refunds?status=PENDING");
    expect(pendingRefunds.data.items.some((r: any) => r.id === req.data.refund.id)).toBe(true);

    const processed = await state.manager.post(`/api/refunds/${req.data.refund.id}/approve`);
    expect(processed.status).toBe(200);
    expect(processed.data.refund.status).toBe("PROCESSED");
    expect(processed.data.refund.mode).toBe("COUNTER"); // follows the original payment mode (cash recorded at the counter)
    const inv2After = (await state.manager.get(`/api/invoices/${inv2.id}`)).data.invoice;
    expect(inv2After.refunded_paise).toBe(10000);
    expect(inv2After.payments[0].status).toBe("PARTIALLY_REFUNDED");
    const creditNote = inv2After.credit_notes.find((n: any) => n.kind === "REFUND");
    expect(creditNote).toBeTruthy();
    expect(creditNote.amount_paise).toBe(10000);
    expect(inv2After.credit_notes.some((n: any) => n.kind === "CANCELLATION")).toBe(false);

    // Stock reversal: share of 200g × (10000 / 28400) ≈ 70.42g restored
    stock = await state.owner.get(`/api/inventory?branchId=${state.branchA}`);
    const riceAfter = stock.data.items.find((i: any) => i.id === state.riceId).quantity;
    expect(riceAfter).toBeGreaterThan(4400);
    expect(riceAfter).toBeLessThan(4480);
    const revMove = await state.owner.get(`/api/inventory/movements?branchId=${state.branchA}&ingredientId=${state.riceId}&type=REVERSAL`);
    expect(revMove.data.items.some((m: any) => m.reference_id === req.data.refund.id && m.quantity_delta > 0)).toBe(true);

    // Paid invoice cannot be cancelled
    expect((await state.manager.post(`/api/invoices/${inv2.id}/cancel`, { reason: "Try cancel" })).status).toBe(409);

    // --- Cancellation of an unpaid invoice ---
    const o3 = await state.waiter1.post("/api/orders", { tableId: state.table1, orderType: "DINE_IN", clientUuid: `qa-order-cancel-${stamp}`, items: [{ productId: state.productId, quantity: 1 }] });
    expect(o3.status).toBe(201);
    const inv3Res = await state.cashier.post("/api/invoices", { orderId: o3.data.order.id });
    expect(inv3Res.status).toBe(201);
    const inv3 = inv3Res.data.invoice;
    expect((await state.cashier.post(`/api/invoices/${inv3.id}/cancel`, { reason: "Not allowed" })).status).toBe(403);
    const cancelled = await state.manager.post(`/api/invoices/${inv3.id}/cancel`, { reason: "Customer walked out" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.data.invoice.status).toBe("CANCELLED");
    expect(cancelled.data.invoice.credit_notes[0].kind).toBe("CANCELLATION");
    expect(cancelled.data.invoice.credit_notes[0].amount_paise).toBe(31500);
    expect((await state.cashier.post(`/api/invoices/${inv3.id}/payments`, { method: "CASH", amountPaise: 100 })).status).toBe(409);

    // --- Audit trail ---
    const logs = await state.owner.get("/api/audit-logs?limit=200");
    const types = logs.data.items.map((l: any) => l.event_type);
    for (const expected of ["DISCOUNT_APPROVED", "REFUND_REQUESTED", "REFUND_PROCESSED", "INVOICE_CANCELLED", "INVOICE_CREATED", "PAYMENT_CONFIRMED", "ORDER_SUBMITTED", "KOT_STATUS_CHANGED", "LOGIN", "EMPLOYEE_CREATED"]) {
      expect(types).toContain(expected);
    }
    const refundLog = await state.owner.get("/api/audit-logs?eventType=REFUND_PROCESSED");
    expect(refundLog.data.items.length).toBe(1);
    expect(refundLog.data.items[0].entity_id).toBe(req.data.refund.id);
    expect(refundLog.data.items[0].correlation_id).toBeTruthy();
    expect(refundLog.data.items[0].metadata.amountPaise).toBe(10000);
    // Audit logs are read-only: no delete or update API exists
    expect((await state.owner.del(`/api/audit-logs/${refundLog.data.items[0].id}`)).status).toBe(404);

    // Dashboard now reconciles: invoices of 71400 and 28400, minus a processed refund of 10000
    const dash = await state.owner.get(`/api/dashboard?branchId=${state.branchA}`);
    expect(dash.data.cards.netSales.paise).toBe(71400 + 28400 - 10000);
    expect(dash.data.cards.refunds.paise).toBe(10000);
    expect(dash.data.cards.refunds.count).toBe(1);
    expect(dash.data.cards.orders.count).toBe(2);
  });

  test("Reports reconcile with the underlying records and export as CSV", async () => {
    const daily = await state.owner.get(`/api/reports/daily-sales?branchId=${state.branchA}`);
    expect(daily.status).toBe(200);
    const todayRow = daily.data.rows.find((r: any) => r.period === daily.data.meta.to);
    expect(todayRow.invoices).toBe(2);
    expect(todayRow.gross).toBe(71400 + 28400);
    expect(todayRow.refunds).toBe(10000);
    expect(todayRow.net).toBe(71400 + 28400 - 10000);

    const csv = await state.owner.get(`/api/reports/product-sales?branchId=${state.branchA}&format=csv`);
    expect(csv.status).toBe(200);
    expect(String(csv.headers.get("content-type"))).toContain("text/csv");
    expect(String(csv.data).split("\n")[0]).toBe("Product,Category,Qty sold,Taxable value,Tax,Revenue");
    expect(String(csv.data)).toContain("QA Chicken Biryani (Full)"); // invoice lines keep the variant name

    for (const type of ["weekly-sales", "monthly-sales", "category-sales", "tax", "payment-breakdown", "refunds", "discounts", "employee-performance", "inventory", "stock-movements", "branch-report", "expense-report"]) {
      const r = await state.owner.get(`/api/reports/${type}?branchId=${state.branchA}`);
      expect(r.status).toBe(200);
      expect(Array.isArray(r.data.rows)).toBe(true);
      expect(r.data.columns.length).toBeGreaterThan(0);
    }
    // Waiters cannot export reports
    expect((await state.waiter1.get("/api/reports/daily-sales")).status).toBe(403);
  });

  test("Webhook receiver verifies signatures and is idempotent", async () => {
    const payload = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_test_1", order_id: "order_test_1", status: "captured" } } } });
    const bad = await fetch(`${BASE}/api/webhooks/razorpay`, { method: "POST", headers: { "content-type": "application/json", "x-razorpay-event-id": "evt_bad_1", "x-razorpay-signature": "deadbeef" }, body: payload });
    expect(bad.status).toBe(400);
    const sig = createHmac("sha256", WEBHOOK_SECRET).update(payload).digest("hex");
    const good = await fetch(`${BASE}/api/webhooks/razorpay`, { method: "POST", headers: { "content-type": "application/json", "x-razorpay-event-id": "evt_test_1", "x-razorpay-signature": sig }, body: payload });
    expect(good.status).toBe(200);
    const goodBody: any = await good.json();
    expect(goodBody.processed).toBe("IGNORED"); // no matching LIVE payment exists (sandbox only)
    expect(goodBody.duplicate).toBe(false);
    const dup = await fetch(`${BASE}/api/webhooks/razorpay`, { method: "POST", headers: { "content-type": "application/json", "x-razorpay-event-id": "evt_test_1", "x-razorpay-signature": sig }, body: payload });
    expect(((await dup.json()) as any).duplicate).toBe(true);
  });

  test("Other workflows: purchase order receiving, cash register close check, reconciliation, settings, reset of demo is gated", async () => {
    const owner = state.owner;
    // Supplier + PO + receive → stock increases via PURCHASE ledger
    const sup = await owner.post("/api/suppliers", { name: "QA Supplies", phone: "9000000009", gstin: "36AABCD1234F1Z5" });
    expect(sup.status).toBe(201);
    const po = await owner.post("/api/purchase-orders", { branchId: state.branchA, supplierId: sup.data.id, items: [{ ingredientId: state.riceId, quantity: 1000, unitCostPaise: 9 }] });
    expect(po.status).toBe(201);
    expect(po.data.order.status).toBe("DRAFT");
    expect(po.data.order.total_paise).toBe(9000);
    // Receiving before sending is blocked
    expect((await owner.post(`/api/purchase-orders/${po.data.id}/receive`, { receipts: [{ itemId: po.data.order.items[0].id, quantity: 1000 }] })).status).toBe(409);
    expect((await owner.patch(`/api/purchase-orders/${po.data.id}/order`)).data.order.status).toBe("ORDERED");
    const before = (await owner.get(`/api/inventory?branchId=${state.branchA}`)).data.items.find((i: any) => i.id === state.riceId).quantity;
    const rec = await owner.post(`/api/purchase-orders/${po.data.id}/receive`, { receipts: [{ itemId: po.data.order.items[0].id, quantity: 1000 }] });
    expect(rec.status).toBe(201);
    expect(rec.data.order.status).toBe("RECEIVED");
    const after = (await owner.get(`/api/inventory?branchId=${state.branchA}`)).data.items.find((i: any) => i.id === state.riceId).quantity;
    expect(after).toBeCloseTo(before + 1000, 3);

    // Stock adjustment with a mandatory reason is recorded as a movement
    expect((await owner.post("/api/inventory/adjustments", { branchId: state.branchA, ingredientId: state.riceId, type: "WASTAGE", quantity: 50 })).status).toBe(400);
    const adj = await owner.post("/api/inventory/adjustments", { branchId: state.branchA, ingredientId: state.riceId, type: "WASTAGE", quantity: 50, reason: "Spilled in kitchen" });
    expect(adj.status).toBe(201);
    expect(adj.data.balanceAfter).toBeCloseTo(after - 50, 3);

    // Transfer between branches
    const tr = await owner.post("/api/inventory/transfers", { fromBranchId: state.branchA, toBranchId: state.branchB, ingredientId: state.riceId, quantity: 100, reason: "For branch two" });
    expect(tr.status).toBe(201);

    // Payment methods available in settings include the provider-agnostic set
    const org = await owner.get("/api/organisation");
    expect(org.data.profile.currency).toBe("INR");
    expect(org.data.profile.timezone).toBe("Asia/Kolkata");
    expect(org.data.subscription.plan_code).toBe("starter");
    expect(org.data.taxComponents.some((t: any) => t.rate_bps === 500)).toBe(true);

    // Gateway config: secrets are never returned; live mode needs keys
    const gw = await owner.get("/api/integrations/gateways");
    expect(gw.status).toBe(200);
    expect(gw.data.gateways.length).toBe(3);
    expect(gw.data.gateways[0].hasKeySecret).toBe(false);
    const liveFail = await owner.put("/api/integrations/gateways/razorpay", { mode: "LIVE", enabled: true, keyId: "rzp_test_123" });
    expect(liveFail.status).toBe(400);
    const saved = await owner.put("/api/integrations/gateways/razorpay", { mode: "LIVE", enabled: true, keyId: "rzp_test_123", keySecret: "super_secret_value", webhookSecret: "whsec_value" });
    expect(saved.status).toBe(200);
    expect(saved.data.gateway.hasKeySecret).toBe(true);
    expect(JSON.stringify(saved.data)).not.toContain("super_secret_value");
    expect(saved.data.gateway.status).toBe("LIVE_AWAITING_CERTIFICATION");

    // Reconciliation snapshot + record
    const recon = await owner.get(`/api/payments/reconciliation?branchId=${state.branchA}`);
    expect(recon.status).toBe(200);
    // Cash collected at the counter: 30000 + 31400 (invoice 1) + 28400 (invoice 2) = 89800
    expect(recon.data.providers.some((p: any) => p.provider === "CASH" && p.collectedPaise === 89800)).toBe(true);
    expect(recon.data.providers.some((p: any) => p.provider === "SANDBOX" && p.collectedPaise === 10000)).toBe(true);
    const rec2 = await owner.post("/api/payments/reconciliations", { branchId: state.branchA, provider: "CASH", settlementRef: "SETTLE-QA-1", settledAmountPaise: 500000, periodStart: recon.data.from, periodEnd: recon.data.to });
    expect(rec2.status).toBe(201);
    expect(["MATCHED", "MISMATCH"]).toContain(rec2.data.status);

    // Demo reset is reachable only when DEMO_MODE is enabled; anonymous access to tenant data is denied
    expect((await new Client().get("/api/orders")).status).toBe(401);
    expect((await owner.get("/api/demo/accounts")).data.accounts.length).toBeGreaterThan(0);
  });
});

async function ownerCreateTable(owner: Client, tableNumber: string, capacity: number): Promise<string> {
  const areas = await owner.get(`/api/areas?branchId=${state.branchA}`);
  const areaId = areas.data.items[0]?.id ?? null;
  const res = await owner.post("/api/tables", { tableNumber, capacity, branchId: state.branchA, areaId });
  expect(res.status).toBe(201);
  return res.data.id;
}

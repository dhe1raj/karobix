/**
 * KAROBIX upgrade acceptance tests (20 tests).
 * Covers Smart Import Centre (9 categories, OCR, Excel, CSV, PDF text, manual fallback),
 * purchase invoice → draft PO → goods receipt, employee security and invitations,
 * Document Centre isolation and access logging, white-glove onboarding and the
 * Implementation Specialist role, launch checklist gating, Help Centre and audit logs.
 *
 * Run: bun test server/tests/upgrade.test.ts
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createTestUserWithoutTenant, provisionOwnerViaPlatform } from "./provision-helpers";
import { randomUUID } from "node:crypto";
import { Database } from "bun:sqlite";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as XLSX from "xlsx";

const PORT = 3198;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_PASSWORD = `Test-${randomUUID()}`;
const TEST_DB = "data/test-upgrade.db";
const UPLOAD_DIR = join(tmpdir(), `kb-upgrade-uploads-${Date.now()}`);
let proc: ReturnType<typeof Bun.spawn>;
let ro: Database;

function q<T = any>(sql: string, ...params: any[]): T[] {
  return ro.query(sql).all(...params) as T[];
}

class Client {
  cookie = "";
  last: any = null;
  async call(method: string, path: string, body?: any, headers: Record<string, string> = {}) {
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(body !== undefined && !isForm ? { "content-type": "application/json" } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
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
  post(p: string, b?: any) { return this.call("POST", p, b ?? {}); }
  put(p: string, b?: any) { return this.call("PUT", p, b ?? {}); }
  patch(p: string, b?: any) { return this.call("PATCH", p, b ?? {}); }
  del(p: string) { return this.call("DELETE", p); }
  postForm(p: string, form: FormData) { return this.call("POST", p, form); }
}

async function login(email: string, password: string): Promise<Client> {
  const c = new Client();
  const r = await c.post("/api/auth/login", { email, password });
  expect(r.status).toBe(200);
  return c;
}

function fileForm(fields: Record<string, string>, file?: { name: string; content: Buffer | string; type: string }) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  if (file) form.append("file", new File([file.content], file.name, { type: file.type }));
  return form;
}

beforeAll(async () => {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${TEST_DB}${suffix}`, { force: true });
  rmSync(UPLOAD_DIR, { recursive: true, force: true });
  proc = Bun.spawn(["bun", "run", "server/index.ts"], {
    env: { ...process.env, PORT: String(PORT), ONEPOS_DB: TEST_DB, DB_DRIVER: "sqlite", STORAGE_DRIVER: "local", DEMO_MODE: "true", KAROBIX_UPLOAD_DIR: UPLOAD_DIR },
    stdout: "ignore",
    stderr: "inherit",
  });
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) break;
    } catch {}
    await Bun.sleep(250);
  }
  ro = new Database(TEST_DB, { readonly: true });
}, 45000);

afterAll(() => {
  try { ro?.close(); } catch {}
  proc?.kill();
  for (const suffix of ["", "-wal", "-shm"]) {
    try { rmSync(`${TEST_DB}${suffix}`, { force: true }); } catch {}
  }
  try { rmSync(UPLOAD_DIR, { recursive: true, force: true }); } catch {}
});

const stamp = Date.now();
const state: any = {};
const anon = new Client();

describe("KAROBIX upgrade acceptance tests", () => {
  test("TEST 1 — OCR engine status, 9 import types and the Help Centre are available", async () => {
    state.owner = await login("owner@demo.onepos.app", "Demo@1234");
    const me = (await state.owner.get("/api/auth/me")).data;
    state.demoTenant = me.tenant.id;
    state.demoBranch = me.branches.find((b: any) => b.code === "HYD").id;

    const types = await state.owner.get("/api/imports/types");
    expect(types.status).toBe(200);
    expect(types.data.types.length).toBe(9);
    expect(types.data.ocr.available).toBe(true);
    expect(types.data.ocr.engine).toBe("tesseract-local");

    const help = await state.owner.get("/api/help/articles");
    expect(help.status).toBe(200);
    expect(help.data.items.some((i: any) => i.slug === "smart-import")).toBe(true);
    expect(help.data.items.some((i: any) => i.slug === "doc-karobix-user-manual")).toBe(true);

    const outsider = await login("waiter1@demo.onepos.app", "Demo@1234");
    expect((await outsider.get("/api/imports")).status).toBe(403);
    expect((await outsider.get("/api/documents")).status).toBe(403);
    expect((await outsider.get("/api/impl/overview")).status).toBe(403);
  });

  test("TEST 2 — menu CSV import creates draft rows only; approval is a separate human step", async () => {
    const csv = "Category,Name,Price,Tax %,Veg\nStarters,Paneer Tikka,280,5,yes\nQA Imported,QA Test Dish 101,199,5,yes\nQA Imported,QA Test Dish 101,199,5,yes";
    const res = await state.owner.post("/api/imports", { importType: "menu", text: csv });
    expect(res.status).toBe(201);
    const job = res.data.job;
    expect(job.status).toBe("NEEDS_REVIEW");
    expect(job.rows.length).toBe(3);
    expect(job.rows[0].duplicate_of).toBeTruthy(); // Paneer Tikka already exists
    expect(job.rows[1].duplicate_of).toBeNull();
    expect(job.rows[2].duplicate_of).toBe("row 2");
    expect(job.rows[1].confidence).toBeGreaterThan(0.8);
    // Nothing is saved to products yet.
    expect(q("SELECT COUNT(*) AS c FROM products WHERE tenant_id = ? AND name = 'QA Test Dish 101'", state.demoTenant)[0].c).toBe(0);

    const approve = await state.owner.post(`/api/imports/${job.id}/approve`, { rowIds: job.rows.map((r: any) => r.id) });
    expect(approve.status).toBe(200);
    expect(approve.data.approved).toBe(1);
    expect(approve.data.job.status).toBe("PARTIALLY_APPROVED");
    expect(q("SELECT COUNT(*) AS c FROM products WHERE tenant_id = ? AND name = 'QA Test Dish 101'", state.demoTenant)[0].c).toBe(1);
    expect(q("SELECT COUNT(*) AS c FROM categories WHERE tenant_id = ? AND name = 'QA Imported'", state.demoTenant)[0].c).toBe(1);

    // Reject the two duplicate rows -> the job closes as APPROVED.
    for (const r of job.rows.filter((x: any) => x.duplicate_of)) {
      const rej = await state.owner.post(`/api/imports/${job.id}/reject-row`, { rowId: r.id });
      expect(rej.status).toBe(200);
    }
    const after = await state.owner.get(`/api/imports/${job.id}`);
    expect(after.data.job.status).toBe("APPROVED");
    expect(after.data.job.approved_by).toBeTruthy();
    // Audit trail records the approval.
    expect(q("SELECT COUNT(*) AS c FROM audit_logs WHERE event_type = 'IMPORT_APPROVED' AND entity_id = ?", job.id)[0].c).toBe(1);
  });

  test("TEST 3 — menu photo OCR extracts real rows with confidence and keeps the original image", async () => {
    const buf = readFileSync("server/tests/fixtures/menu-ocr.png");
    const res = await state.owner.postForm("/api/imports", fileForm({ importType: "menu", title: "OCR menu photo" }, { name: "menu-ocr.png", content: buf, type: "image/png" }));
    expect(res.status).toBe(202);
    expect(res.data.job.status).toBe("UPLOADED");
    expect(res.data.job.rows.length).toBe(0);
    expect(res.data.processing).toBe(true);
    const processed = await state.owner.post(`/api/imports/${res.data.job.id}/process`);
    expect(processed.status).toBe(200);
    const job = processed.data.job;
    expect(job.engine).toBe("tesseract-local");
    expect(job.status).toBe("NEEDS_REVIEW");
    expect(job.summary.ocr).toBe(true);
    expect(job.summary.notes.some((n: string) => /OCR/.test(n))).toBe(true);
    // Processing is idempotent: a second call returns the finished job without duplicating rows.
    const replay = await state.owner.post(`/api/imports/${job.id}/process`);
    expect(replay.status).toBe(200);
    expect(replay.data.job.rows.length).toBe(job.rows.length);
    const names = job.rows.map((r: any) => r.data.name);
    expect(names).toContain("Paneer Tikka");
    expect(names).toContain("Masala Chai");
    const chai = job.rows.find((r: any) => r.data.name === "Masala Chai");
    expect(chai.data.price).toBe("40");
    expect(job.rows.every((r: any) => r.confidence > 0 && r.confidence <= 1)).toBe(true);
    expect(job.document_id).toBeTruthy();
    // Original file is stored privately and attached to the job.
    expect(q("SELECT COUNT(*) AS c FROM documents WHERE id = ? AND tenant_id = ?", job.document_id, state.demoTenant)[0].c).toBe(1);
    const cancel = await state.owner.post(`/api/imports/${job.id}/cancel`);
    expect(cancel.data.job.status).toBe("CANCELLED");
    expect(q("SELECT COUNT(*) AS c FROM products WHERE tenant_id = ? AND name = 'Masala Chai'", state.demoTenant)[0].c).toBeGreaterThanOrEqual(1);
  });

  test("TEST 4 — Excel (.xlsx) menu import creates categories and products after approval", async () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["Category", "Name", "Price", "Tax %", "Veg"],
      ["Desserts", "QA Excel Kulfi", 150, 5, "yes"],
      ["Desserts", "QA Excel Brownie", 180, 5, "yes"],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Menu");
    const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const res = await state.owner.postForm("/api/imports", fileForm({ importType: "menu" }, { name: "menu.xlsx", content: out, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    expect(res.status).toBe(202);
    const processed = await state.owner.post(`/api/imports/${res.data.job.id}/process`);
    expect(processed.status).toBe(200);
    expect(processed.data.job.engine).toBe("xlsx");
    expect(processed.data.job.rows.length).toBe(2);
    const approve = await state.owner.post(`/api/imports/${processed.data.job.id}/approve`, {});
    expect(approve.status).toBe(200);
    expect(approve.data.approved).toBe(2);
    expect(approve.data.job.status).toBe("APPROVED");
    expect(q("SELECT COUNT(*) AS c FROM products WHERE tenant_id = ? AND name IN ('QA Excel Kulfi','QA Excel Brownie')", state.demoTenant)[0].c).toBe(2);
  });

  test("TEST 5 — employee import blocks passwords and identity/bank columns and creates invitations, not logins", async () => {
    state.staffEmail = `qa.staff1.${stamp}@qa.onepos.test`;
    const csv = `Name,Phone,Email,Role,Branch,Salary,Password,Aadhaar,PAN,Bank Account\nQA Staff One,9849111001,${state.staffEmail},waiter,HYD,22000,secret123,123412341234,ABCDE1234F,1234567890\nQA Staff Two,9849111002,,kitchen,HYD,26000,,,,`;
    const res = await state.owner.post("/api/imports", { importType: "employees", text: csv });
    expect(res.status).toBe(201);
    const job = res.data.job;
    expect(job.rows.length).toBe(2);
    const skipped = job.summary.skippedColumns.map((c: string) => c.toLowerCase());
    expect(skipped).toContain("password");
    expect(skipped).toContain("aadhaar");
    expect(skipped).toContain("pan");
    expect(skipped).toContain("bank account");
    const serialized = JSON.stringify(job.rows);
    expect(serialized).not.toContain("secret123");
    expect(serialized).not.toContain("123412341234");
    expect(serialized).not.toContain("ABCDE1234F");
    expect(job.rows[0].data.password).toBeUndefined();

    const approve = await state.owner.post(`/api/imports/${job.id}/approve`, {});
    expect(approve.status).toBe(200);
    expect(approve.data.approved).toBe(2);
    expect(approve.data.invites.length).toBe(1);
    expect(approve.data.invites[0].email).toBe(state.staffEmail);
    state.inviteToken = approve.data.invites[0].token;

    const staff1 = q("SELECT * FROM employees WHERE tenant_id = ? AND email = ?", state.demoTenant, state.staffEmail)[0];
    expect(staff1).toBeTruthy();
    expect(staff1.user_id).toBeNull();
    expect(q("SELECT COUNT(*) AS c FROM users WHERE email = ?", state.staffEmail)[0].c).toBe(0);
    expect(q("SELECT COUNT(*) AS c FROM employees WHERE tenant_id = ? AND phone = '9849111002' AND user_id IS NULL", state.demoTenant)[0].c).toBe(1);
    const inv = q("SELECT * FROM employee_invitations WHERE employee_id = ?", staff1.id)[0];
    expect(inv.status).toBe("PENDING");
    state.staff1Id = staff1.id;
    state.staff2Id = q("SELECT id FROM employees WHERE tenant_id = ? AND phone = '9849111002'", state.demoTenant)[0].id;
    const list = await state.owner.get("/api/employees/invitations");
    expect(list.data.items.some((i: any) => i.email === state.staffEmail && i.status === "PENDING")).toBe(true);
  });

  test("TEST 6 — staff invitation link sets a password once and signs the employee in with their branch role", async () => {
    const info = await anon.get(`/api/invitations/${state.inviteToken}`);
    expect(info.status).toBe(200);
    expect(info.data.invitation.email).toBe(state.staffEmail);
    expect(info.data.invitation.roleName).toBe("Waiter");

    const weak = await anon.post(`/api/invitations/${state.inviteToken}/accept`, { password: "weak" });
    expect(weak.status).toBe(400);

    const staff = new Client();
    const accepted = await staff.post(`/api/invitations/${state.inviteToken}/accept`, { password: TEST_PASSWORD });
    expect(accepted.status).toBe(201);
    const me = await staff.get("/api/auth/me");
    expect(me.data.role.code).toBe("waiter");
    expect(me.data.branchId).toBe(state.demoBranch);
    expect(me.data.tenant.id).toBe(state.demoTenant);
    expect(q("SELECT user_id FROM employees WHERE id = ?", state.staff1Id)[0].user_id).toBeTruthy();
    expect(q("SELECT status FROM employee_invitations WHERE token_hash IS NOT NULL AND employee_id = ? ORDER BY created_at DESC LIMIT 1", state.staff1Id)[0].status).toBe("ACCEPTED");
    const reuse = await new Client().post(`/api/invitations/${state.inviteToken}/accept`, { password: TEST_PASSWORD });
    expect(reuse.status).toBe(409);
    state.staffClient = staff;
  });

  test("TEST 7 — bulk employee deactivate needs confirmation and signs the employee out", async () => {
    const noConfirm = await state.owner.patch("/api/employees/bulk", { ids: [state.staff1Id, state.staff2Id], action: "deactivate" });
    expect(noConfirm.status).toBe(400);
    expect(noConfirm.data.code).toBe("CONFIRM_REQUIRED");

    const ok = await state.owner.patch("/api/employees/bulk", { ids: [state.staff1Id, state.staff2Id], action: "deactivate", confirm: true });
    expect(ok.status).toBe(200);
    expect(ok.data.changed).toBe(2);
    expect(q("SELECT is_active FROM employees WHERE id = ?", state.staff1Id)[0].is_active).toBe(0);
    expect(q("SELECT is_active FROM users WHERE email = ?", state.staffEmail)[0].is_active).toBe(0);
    expect((await state.staffClient.get("/api/auth/me")).status).toBe(401);
    expect(q("SELECT COUNT(*) AS c FROM audit_logs WHERE event_type = 'EMPLOYEES_BULK_UPDATED' AND tenant_id = ?", state.demoTenant)[0].c).toBeGreaterThanOrEqual(1);

    const reactivate = await state.owner.patch("/api/employees/bulk", { ids: [state.staff1Id, state.staff2Id], action: "activate" });
    expect(reactivate.status).toBe(200);
    expect(q("SELECT is_active FROM employees WHERE id = ?", state.staff1Id)[0].is_active).toBe(1);
  });

  test("TEST 8 — purchase invoice import creates a DRAFT purchase order only and keeps the original bill attached", async () => {
    const csv = `Supplier Name,Invoice No,Invoice Date,Item,Quantity,Unit,Rate\nQA Fresh Vendor,QA-INV-${stamp},2026-12-20,QA Paneer Block,2000,g,0.35\nQA Fresh Vendor,QA-INV-${stamp},2026-12-20,QA Basmati Pack,5000,g,0.12\n`;
    const res = await state.owner.postForm("/api/imports", fileForm({ importType: "purchase_invoices", title: `Vendor bill QA-INV-${stamp}` }, { name: "invoice.csv", content: csv, type: "text/csv" }));
    expect(res.status).toBe(202);
    const processed = await state.owner.post(`/api/imports/${res.data.job.id}/process`);
    expect(processed.status).toBe(200);
    const job = processed.data.job;
    expect(job.rows.length).toBe(2);
    expect(job.document_id).toBeTruthy();
    const approve = await state.owner.post(`/api/imports/${job.id}/approve`, {});
    expect(approve.status).toBe(200);
    expect(approve.data.approved).toBe(2);
    const poId = approve.data.job.target_id;
    expect(poId).toBeTruthy();
    state.poId = poId;
    const po = q("SELECT * FROM purchase_orders WHERE id = ? AND tenant_id = ?", poId, state.demoTenant)[0];
    expect(po.status).toBe("DRAFT");
    expect(po.total_paise).toBe(2000 * 35 + 5000 * 12);
    expect(po.notes).toContain(job.document_id);
    expect(po.notes.toLowerCase()).toContain("confirmed".slice(0, 0) + "draft");
    // Stock has NOT changed and no PURCHASE movement exists yet.
    const ing = q("SELECT id FROM ingredients WHERE tenant_id = ? AND name = 'QA Paneer Block'", state.demoTenant)[0];
    expect(ing).toBeTruthy();
    state.paneerIng = ing.id;
    expect(q("SELECT COUNT(*) AS c FROM stock_movements WHERE tenant_id = ? AND ingredient_id = ? AND movement_type = 'PURCHASE'", state.demoTenant, ing.id)[0].c).toBe(0);
    expect(q("SELECT COALESCE(quantity, 0) AS quantity FROM stock_balances WHERE branch_id = ? AND ingredient_id = ?", state.demoBranch, ing.id)[0]?.quantity ?? 0).toBe(0);

    // Re-importing the same invoice number is flagged as a duplicate.
    const again = await state.owner.post("/api/imports", { importType: "purchase_invoices", text: csv });
    expect(again.status).toBe(201);
    expect(again.data.job.rows[0].duplicate_of).toBeTruthy();
    await state.owner.post(`/api/imports/${again.data.job.id}/cancel`);
  });

  test("TEST 9 — stock increases only after an authorised goods receipt, with a ledger movement", async () => {
    const po = (await state.owner.get(`/api/purchase-orders/${state.poId}`)).data.order;
    expect(po.status).toBe("DRAFT");
    expect(po.items.length).toBe(2);
    const receipts = po.items.map((it: any) => ({ itemId: it.id, quantity: it.quantity }));
    // A draft purchase order cannot be received until it is sent to the supplier.
    const tooEarly = await state.owner.post(`/api/purchase-orders/${state.poId}/receive`, { receipts });
    expect(tooEarly.status).toBe(409);
    expect(tooEarly.data.code).toBe("INVALID_STATE");
    const sent = await state.owner.patch(`/api/purchase-orders/${state.poId}/order`);
    expect(sent.status).toBe(200);
    expect(sent.data.order.status).toBe("ORDERED");
    const received = await state.owner.post(`/api/purchase-orders/${state.poId}/receive`, { receipts });
    expect(received.status).toBe(201);
    const after = q("SELECT status FROM purchase_orders WHERE id = ?", state.poId)[0];
    expect(after.status).toBe("RECEIVED");
    expect(q("SELECT quantity FROM stock_balances WHERE branch_id = ? AND ingredient_id = ?", state.demoBranch, state.paneerIng)[0].quantity).toBe(2000);
    const mv = q("SELECT * FROM stock_movements WHERE tenant_id = ? AND ingredient_id = ? AND movement_type = 'PURCHASE'", state.demoTenant, state.paneerIng);
    expect(mv.length).toBe(1);
    expect(mv[0].quantity_delta).toBe(2000);
    expect(mv[0].reference_type).toBe("GOODS_RECEIPT");
    expect(q("SELECT COUNT(*) AS c FROM goods_receipts WHERE purchase_order_id = ?", state.poId)[0].c).toBe(1);
  });

  test("TEST 10 — supplier and customer imports validate data and skip duplicate phone numbers", async () => {
    const sup = await state.owner.post("/api/imports", { importType: "suppliers", text: "Supplier Name,Contact Person,Phone,Email,GSTIN,Address\nQA Spice Traders,Ravi,9849222001,spice@qa.test,36AABCD1234E1Z2,Hyderabad" });
    expect(sup.status).toBe(201);
    const supApprove = await state.owner.post(`/api/imports/${sup.data.job.id}/approve`, {});
    expect(supApprove.data.approved).toBe(1);
    expect(q("SELECT COUNT(*) AS c FROM suppliers WHERE tenant_id = ? AND name = 'QA Spice Traders' AND gstin = '36AABCD1234E1Z2'", state.demoTenant)[0].c).toBe(1);

    const cust = await state.owner.post("/api/imports", { importType: "customers", text: "Name,Phone,Email,Consent,Tags\nQA Customer One,9849333001,qa.cust@qa.test,yes,vip\nQA Customer Dup,9849333001,,no," });
    expect(cust.status).toBe(201);
    expect(cust.data.job.rows[1].duplicate_of).toBeTruthy();
    const custApprove = await state.owner.post(`/api/imports/${cust.data.job.id}/approve`, {});
    expect(custApprove.data.approved).toBe(1);
    const c = q("SELECT * FROM customers WHERE tenant_id = ? AND phone = '9849333001'", state.demoTenant);
    expect(c.length).toBe(1);
    expect(c[0].marketing_consent).toBe(1);
    expect(c[0].tags).toBe("vip");
  });

  test("TEST 11 — opening stock import creates ingredients and posts an OPENING stock movement", async () => {
    const csv = "Ingredient,Unit,Quantity,Unit Cost,Reorder Level\nQA Test Flour,g,1000,0.05,100";
    const res = await state.owner.post("/api/imports", { importType: "opening_stock", text: csv });
    expect(res.status).toBe(201);
    const approve = await state.owner.post(`/api/imports/${res.data.job.id}/approve`, {});
    expect(approve.status).toBe(200);
    expect(approve.data.approved).toBe(1);
    const ing = q("SELECT * FROM ingredients WHERE tenant_id = ? AND name = 'QA Test Flour'", state.demoTenant)[0];
    expect(ing).toBeTruthy();
    expect(ing.unit).toBe("g");
    state.flourIng = ing.id;
    expect(q("SELECT quantity FROM stock_balances WHERE branch_id = ? AND ingredient_id = ?", state.demoBranch, ing.id)[0].quantity).toBe(1000);
    const mv = q("SELECT * FROM stock_movements WHERE tenant_id = ? AND ingredient_id = ? AND movement_type = 'OPENING'", state.demoTenant, ing.id);
    expect(mv.length).toBe(1);
    expect(mv[0].reference_type).toBe("IMPORT");
    expect(mv[0].quantity_delta).toBe(1000);

    const again = await state.owner.post("/api/imports", { importType: "opening_stock", text: csv });
    expect(again.data.job.rows[0].duplicate_of).toBeTruthy();
    await state.owner.post(`/api/imports/${again.data.job.id}/cancel`);
  });

  test("TEST 12 — expense import converts rupees to paise and records the vendor", async () => {
    const res = await state.owner.post("/api/imports", { importType: "expenses", text: "Date,Category,Description,Amount,Payment Method,Vendor\n2026-12-21,Utilities,QA Electricity Bill,1234.50,UPI,QA Power" });
    expect(res.status).toBe(201);
    const approve = await state.owner.post(`/api/imports/${res.data.job.id}/approve`, {});
    expect(approve.data.approved).toBe(1);
    const e = q("SELECT * FROM expenses WHERE tenant_id = ? AND vendor = 'QA Power'", state.demoTenant);
    expect(e.length).toBe(1);
    expect(e[0].amount_paise).toBe(123450);
    expect(e[0].category).toBe("Utilities");
    expect(e[0].payment_method).toBe("UPI");
  });

  test("TEST 13 — recipe import links a product to ingredients for stock deduction", async () => {
    const res = await state.owner.post("/api/imports", { importType: "recipes", text: "Product,Ingredient,Quantity\nQA Test Dish 101,QA Test Flour,50" });
    expect(res.status).toBe(201);
    const approve = await state.owner.post(`/api/imports/${res.data.job.id}/approve`, {});
    expect(approve.data.approved).toBe(1);
    const product = q("SELECT id FROM products WHERE tenant_id = ? AND name = 'QA Test Dish 101'", state.demoTenant)[0];
    const item = q("SELECT ri.quantity FROM recipe_items ri JOIN recipes r ON r.id = ri.recipe_id WHERE r.product_id = ? AND ri.ingredient_id = ?", product.id, state.flourIng)[0];
    expect(item.quantity).toBe(50);
    const menu = await state.owner.get(`/api/menu?branchId=${state.demoBranch}`);
    expect(menu.data.products.find((p: any) => p.id === product.id).has_recipe).toBe(true);
  });

  test("TEST 14 — Document Centre: private storage, tenant isolation, authenticated non-guessable download and access log", async () => {
    const content = `QA private bill ${stamp}`;
    const upload1 = await state.owner.postForm("/api/documents", fileForm({ title: "QA Private Bill", category: "purchase-bill" }, { name: "qa-bill.txt", content, type: "text/plain" }));
    expect(upload1.status).toBe(201);
    const doc = upload1.data.document;
    expect(doc.sha256).toHaveLength(64);
    expect(doc.stored_name).not.toContain("qa-bill");
    // Same bytes -> duplicate detected, no second copy stored.
    const upload2 = await state.owner.postForm("/api/documents", fileForm({ title: "QA Private Bill copy" }, { name: "qa-bill-2.txt", content, type: "text/plain" }));
    expect(upload2.status).toBe(200);
    expect(upload2.data.duplicate).toBe(true);
    expect(upload2.data.document.id).toBe(doc.id);

    // File is stored in the private upload folder, not in the web dist folder.
    expect(existsSync(join(UPLOAD_DIR, state.demoTenant, doc.stored_name))).toBe(true);
    expect(existsSync(join(process.cwd(), "dist", doc.stored_name))).toBe(false);

    // Unsupported file types are rejected.
    const bad = await state.owner.postForm("/api/documents", fileForm({ title: "Bad file" }, { name: "virus.exe", content: "MZ", type: "application/octet-stream" }));
    expect(bad.status).toBe(400);
    expect(bad.data.code).toBe("UNSUPPORTED_FILE");

    // Anonymous download is blocked.
    expect((await anon.get(`/api/documents/${doc.id}/download`)).status).toBe(401);

    // Another tenant cannot see or download the document.
    const other = new Client();
    state.otherEmail = `qa.other.${stamp}@qa.onepos.test`;
    const otherProv = await provisionOwnerViaPlatform(BASE, {
      ownerName: "QA Other Owner",
      ownerEmail: state.otherEmail,
      password: TEST_PASSWORD,
      businessName: "QA Other Biz",
      addressLine1: "1 Other Road",
      city: "Hyderabad",
      state: "Telangana",
      stateCode: "36",
      pincode: "500002",
      branchName: "Other Main",
      branchCode: "OTH",
    });
    other.cookie = otherProv.cookie;
    state.other = other;
    expect((await other.get(`/api/documents/${doc.id}`)).status).toBe(404);
    expect((await other.get(`/api/documents/${doc.id}/download`)).status).toBe(404);
    expect((await other.get(`/api/documents/${doc.id}/access`)).status).toBe(404);

    // Owner download works and is logged.
    const dl = await state.owner.get(`/api/documents/${doc.id}/download`);
    expect(dl.status).toBe(200);
    expect(dl.data).toBe(content);
    expect(String(dl.headers.get("content-disposition"))).toContain("attachment");
    expect(String(dl.headers.get("cache-control"))).toContain("private");
    expect(q("SELECT COUNT(*) AS c FROM document_access_logs WHERE document_id = ? AND action = 'DOWNLOAD' AND user_id IS NOT NULL", doc.id)[0].c).toBe(1);
    const access = await state.owner.get(`/api/documents/${doc.id}`);
    expect(access.data.access.some((a: any) => a.action === "DOWNLOAD")).toBe(true);

    const purge = await state.owner.post("/api/documents/purge-expired");
    expect(purge.status).toBe(200);
    expect(purge.data.purged).toBe(0);
    state.docId = doc.id;
  });

  test("TEST 15 — manual text paste fallback works for every import type without OCR", async () => {
    // Manual paste for employees (no file, no OCR).
    const email = `qa.manual.${stamp}@qa.onepos.test`;
    const res = await state.owner.post("/api/imports", { importType: "employees", text: `Name,Phone,Email,Role\nQA Manual Staff,9849555001,${email},cashier` });
    expect(res.status).toBe(201);
    expect(res.data.job.source_type).toBe("text");
    expect(res.data.job.engine).toBe("manual-csv");
    const approve = await state.owner.post(`/api/imports/${res.data.job.id}/approve`, {});
    expect(approve.data.approved).toBe(1);
    expect(q("SELECT COUNT(*) AS c FROM employees WHERE tenant_id = ? AND email = ? AND user_id IS NULL", state.demoTenant, email)[0].c).toBe(1);

    // Empty input is rejected clearly.
    const empty = await state.owner.post("/api/imports", { importType: "menu", text: "   " });
    expect(empty.status).toBe(400);
    // Unsupported file type reports a clear error and records a failed job.
    const bad = await state.owner.postForm("/api/imports", fileForm({ importType: "menu" }, { name: "sheet.exe", content: "MZ", type: "application/octet-stream" }));
    expect(bad.status).toBe(422);
    expect(String(bad.data.error).toLowerCase()).toContain("not allowed");
    expect(bad.data.details?.jobId).toBeTruthy();
    expect(q("SELECT status FROM import_jobs WHERE id = ?", bad.data.details.jobId)[0].status).toBe("FAILED");
    // Plain OCR-style lines work for menu too.
    const lines = await state.owner.post("/api/imports", { importType: "menu", text: "QA LINE SECTION\nQA Line Dish 77 149" });
    expect(lines.status).toBe(201);
    expect(lines.data.job.rows.length).toBe(1);
    expect(lines.data.job.rows[0].data.category).toBe("QA LINE SECTION");
    expect(lines.data.job.rows[0].data.price).toBe("149");
    await state.owner.post(`/api/imports/${lines.data.job.id}/cancel`);
  });

  test("TEST 16 — white-glove onboarding request, specialist claim and no access before owner authorisation", async () => {
    // White-glove prospects are created by KAROBIX staff (test seeds the account directly); public signup is closed.
    state.wgEmail = `qa.wg.${stamp}@qa.onepos.test`;
    await createTestUserWithoutTenant(TEST_DB, state.wgEmail, "WG Owner", TEST_PASSWORD);
    const owner = await login(state.wgEmail, TEST_PASSWORD);
    state.wgOwner = owner;

    const req = await owner.post("/api/onboarding-requests", { businessName: "QA White Glove Cafe", city: "Hyderabad", notes: "Need help before go-live" });
    expect(req.status).toBe(201);
    const request = req.data.request;
    expect(request.status).toBe("REQUESTED");
    expect(req.data.tasks.length).toBe(22);
    expect(req.data.checklist.length).toBe(18);
    expect(req.data.checklist.every((c: any) => !c.is_done)).toBe(true);
    expect([...new Set(req.data.tasks.map((t: any) => t.phase))].length).toBe(10);
    state.wgRequestId = request.id;

    const dup = await owner.post("/api/onboarding-requests", { businessName: "Duplicate" });
    expect(dup.status).toBe(409);

    state.specialist = await login("specialist@demo.onepos.app", "Demo@1234");
    const sme = (await state.specialist.get("/api/auth/me")).data;
    expect(sme.role.code).toBe("implementation_specialist");
    expect(sme.role.name).toBe("KAROBIX Implementation Specialist");
    expect(sme.permissions).toContain("implementation.access");
    expect(sme.permissions).not.toContain("settings.manage");

    const overview = await state.specialist.get("/api/impl/overview");
    expect(overview.status).toBe(200);
    expect(overview.data.openRequests.some((r: any) => r.id === state.wgRequestId)).toBe(true);

    const claim = await state.specialist.post(`/api/impl/requests/${state.wgRequestId}/claim`);
    expect(claim.status).toBe(201);
    state.wgAssignmentId = claim.data.assignmentId;
    expect(claim.data.assignment.status).toBe("PENDING_OWNER_AUTHORISATION");
    expect((await state.specialist.post(`/api/impl/requests/${state.wgRequestId}/claim`)).status).toBe(409);

    // Blocked before the owner authorises.
    expect((await state.specialist.get(`/api/impl/assignments/${state.wgAssignmentId}/setup`)).status).toBe(403);
    expect((await state.specialist.post(`/api/impl/assignments/${state.wgAssignmentId}/session`)).status).toBe(403);
    const taskId = claim.data.tasks[0].id;
    state.wgTask1 = taskId;
    const blockedTask = await state.specialist.patch(`/api/impl/tasks/${taskId}`, { status: "IN_PROGRESS" });
    expect(blockedTask.status).toBe(403);
    expect(blockedTask.data.code).toBe("NOT_AUTHORISED");

    // Another specialist account (or any non-specialist) cannot open the assignment.
    expect((await state.owner.get(`/api/impl/assignments/${state.wgAssignmentId}`)).status).toBe(403);

    const mine = await owner.get("/api/onboarding-requests/mine");
    expect(mine.data.assignment.specialist_name).toBe("Meera Krishnan");
    expect(mine.data.assignment.status).toBe("PENDING_OWNER_AUTHORISATION");

    const early = await owner.post(`/api/onboarding-requests/${state.wgRequestId}/ready-for-launch`);
    expect(early.status).toBe(409);
    expect(early.data.code).toBe("CHECKLIST_INCOMPLETE");
    expect(early.data.details.missing.length).toBe(18);
  });

  test("TEST 17 — owner authorisation is time-limited; specialist session is visible; organisation is created for the owner", async () => {
    const auth = await state.wgOwner.post(`/api/onboarding-requests/${state.wgRequestId}/authorise`, { days: 2, financialAccess: false, employeeAccess: false });
    expect(auth.status).toBe(200);
    const a = auth.data.assignment;
    expect(a.status).toBe("ACTIVE");
    expect(a.financial_access).toBe(false);
    expect(a.employee_access).toBe(false);
    const daysLeft = (new Date(a.access_expires_at).getTime() - Date.now()) / 86400000;
    expect(daysLeft).toBeGreaterThan(1.5);
    expect(daysLeft).toBeLessThanOrEqual(2.01);

    const sess = await state.specialist.post(`/api/impl/assignments/${state.wgAssignmentId}/session`);
    expect(sess.status).toBe(201);
    state.wgSession1 = sess.data.session.id;
    const sessEnd = new Date(sess.data.session.expires_at).getTime();
    expect(sessEnd).toBeLessThanOrEqual(new Date(a.access_expires_at).getTime());

    // The owner sees the active session.
    const mine = await state.wgOwner.get("/api/onboarding-requests/mine");
    expect(mine.data.sessions.some((s: any) => s.id === state.wgSession1 && s.active)).toBe(true);

    // Specialist creates the customer's organisation under the owner's account.
    const org = await state.specialist.post(`/api/impl/assignments/${state.wgAssignmentId}/organisation`, {
      legalName: "QA White Glove Cafe Pvt Ltd", addressLine1: "12 MG Road", city: "Hyderabad", state: "Telangana", stateCode: "36", pincode: "500001",
      branchName: "White Glove Main", branchCode: "WGM", invoicePrefix: "WGC", taxRateBps: 500,
    });
    expect(org.status).toBe(201);
    state.wgTenantId = org.data.tenantId;
    expect(org.data.tenantId).toBeTruthy();
    expect(q("SELECT tenant_id FROM onboarding_requests WHERE id = ?", state.wgRequestId)[0].tenant_id).toBe(state.wgTenantId);
    expect(q("SELECT user_id FROM tenant_users WHERE tenant_id = ?", state.wgTenantId)[0].user_id).toBeTruthy();

    // Owner's session now points at the new workspace with the owner role.
    const ownerMe = await state.wgOwner.get("/api/auth/me");
    expect(ownerMe.data.tenant.id).toBe(state.wgTenantId);
    expect(ownerMe.data.role.code).toBe("owner");

    // Scoped setup view works, but financial and employee data are hidden without flags.
    const setup = await state.specialist.get(`/api/impl/assignments/${state.wgAssignmentId}/setup`);
    expect(setup.status).toBe(200);
    expect(setup.data.organisationCreated).toBe(true);
    expect(setup.data.counts.branches).toBe(1);
    expect(setup.data.financial).toBeNull();
    expect(setup.data.employees).toBeNull();
    expect(setup.data.restricted.financial).toBeTruthy();
    expect(setup.data.restricted.employee).toBeTruthy();
    const raw = JSON.stringify(setup.data);
    expect(raw).not.toContain("password_hash");
    expect(raw).not.toContain("$argon2");
  });

  test("TEST 18 — owner revokes access; re-authorisation with flags exposes financial and employee data; specialists have no other permissions", async () => {
    const revoke = await state.wgOwner.post(`/api/onboarding-requests/${state.wgRequestId}/revoke`, { reason: "Pause for the day" });
    expect(revoke.status).toBe(200);
    expect(revoke.data.assignment.status).toBe("REVOKED");
    expect(q("SELECT COUNT(*) AS c FROM onboarding_sessions WHERE assignment_id = ? AND ended_at IS NULL", state.wgAssignmentId)[0].c).toBe(0);

    const blocked = await state.specialist.get(`/api/impl/assignments/${state.wgAssignmentId}/setup`);
    expect(blocked.status).toBe(403);
    expect(blocked.data.code).toBe("ACCESS_REVOKED");
    expect(q("SELECT COUNT(*) AS c FROM audit_logs WHERE event_type = 'ONBOARDING_ACCESS_REVOKED' AND entity_id = ?", state.wgAssignmentId)[0].c).toBe(1);

    // Owner authorises again with both data flags.
    const reauth = await state.wgOwner.post(`/api/onboarding-requests/${state.wgRequestId}/authorise`, { days: 1, financialAccess: true, employeeAccess: true });
    expect(reauth.status).toBe(200);
    expect(reauth.data.assignment.status).toBe("ACTIVE");
    expect(reauth.data.assignment.financial_access).toBe(true);
    expect(reauth.data.assignment.employee_access).toBe(true);

    const sess = await state.specialist.post(`/api/impl/assignments/${state.wgAssignmentId}/session`);
    expect(sess.status).toBe(201);
    const setup = await state.specialist.get(`/api/impl/assignments/${state.wgAssignmentId}/setup`);
    expect(setup.status).toBe(200);
    expect(setup.data.financial).toBeTruthy();
    expect(setup.data.financial.invoicesCount).toBe(0);
    expect(Array.isArray(setup.data.employees)).toBe(true);
    expect(setup.data.employees.length).toBe(1);
    const raw = JSON.stringify(setup.data);
    expect(raw).not.toContain("password_hash");
    expect(raw).not.toContain("$argon2");
    expect(raw).not.toContain("password");

    // Specialist role has no ordinary business permissions.
    expect((await state.specialist.get("/api/organisation")).status).toBe(403);
    expect((await state.specialist.get("/api/documents")).status).toBe(403);
    expect((await state.specialist.get("/api/invoices")).status).toBe(403);
    expect((await state.specialist.get("/api/employees")).status).toBe(403);
    expect((await state.specialist.get(`/api/impl/assignments/${state.wgAssignmentId}/setup`)).status).toBe(200);
    expect(q("SELECT COUNT(*) AS c FROM audit_logs WHERE event_type = 'SPECIALIST_SETUP_VIEWED' AND tenant_id = ?", state.wgTenantId)[0].c).toBeGreaterThanOrEqual(2);

    // Shared onboarding documents (owner and specialist) are stored in the customer Document Centre.
    const od1 = await state.wgOwner.postForm(`/api/onboarding-requests/${state.wgRequestId}/documents`, fileForm({ title: "Owner menu draft", kind: "menu" }, { name: "menu-draft.txt", content: "Paneer Tikka 280", type: "text/plain" }));
    expect(od1.status).toBe(201);
    const od2 = await state.specialist.postForm(`/api/impl/assignments/${state.wgAssignmentId}/documents`, fileForm({ title: "Setup notes", kind: "handover" }, { name: "setup-notes.txt", content: "Go-live notes", type: "text/plain" }));
    expect(od2.status).toBe(201);
    const mine = await state.wgOwner.get("/api/onboarding-requests/mine");
    expect(mine.data.documents.length).toBe(2);
    expect(mine.data.documents.some((d: any) => d.uploaded_by_role === "specialist")).toBe(true);
    expect(q("SELECT COUNT(*) AS c FROM onboarding_documents WHERE request_id = ? AND tenant_id = ?", state.wgRequestId, state.wgTenantId)[0].c).toBe(2);
  });

  test("TEST 19 — task workflow, comments, history, 18-item checklist gating, feedback and launch", async () => {
    const detail = (await state.specialist.get(`/api/impl/assignments/${state.wgAssignmentId}`)).data;
    const ownerTask = detail.tasks.find((t: any) => t.owner_required);
    const normalTask = detail.tasks.find((t: any) => !t.owner_required);

    // Owner cannot change a specialist task; specialist can.
    expect((await state.wgOwner.patch(`/api/onboarding-tasks/${normalTask.id}`, { status: "IN_PROGRESS" })).status).toBe(403);
    const s1 = await state.specialist.patch(`/api/impl/tasks/${normalTask.id}`, { status: "IN_PROGRESS", note: "Kick-off call done" });
    expect(s1.status).toBe(200);
    expect(s1.data.tasks.find((t: any) => t.id === normalTask.id).status).toBe("IN_PROGRESS");
    expect(s1.data.request.status).toBe("IN_PROGRESS");

    // Owner can update an owner-required task.
    const o1 = await state.wgOwner.patch(`/api/onboarding-tasks/${ownerTask.id}`, { status: "COMPLETED", note: "Shared the files" });
    expect(o1.status).toBe(200);
    expect(o1.data.tasks.find((t: any) => t.id === ownerTask.id).status).toBe("COMPLETED");

    // Comments from both sides.
    expect((await state.specialist.post(`/api/impl/tasks/${normalTask.id}/comment`, { body: "Please share the menu file." })).status).toBe(201);
    expect((await state.wgOwner.post(`/api/onboarding-tasks/${normalTask.id}/comment`, { body: "Uploaded it today." })).status).toBe(201);
    const withComments = (await state.wgOwner.get("/api/onboarding-requests/mine")).data;
    const cs = withComments.comments.filter((c: any) => c.task_id === normalTask.id);
    expect(cs.some((c: any) => c.author_type === "specialist")).toBe(true);
    expect(cs.some((c: any) => c.author_type === "owner")).toBe(true);
    const hist = q("SELECT * FROM onboarding_task_history WHERE task_id = ? ORDER BY created_at", normalTask.id);
    expect(hist.some((h: any) => h.from_status && h.to_status === "IN_PROGRESS" && h.actor_role === "specialist")).toBe(true);
    expect(hist.some((h: any) => h.action === "STATUS_CHANGED")).toBe(true);

    // Invalid status is rejected.
    expect((await state.specialist.patch(`/api/impl/tasks/${normalTask.id}`, { status: "DONE" })).status).toBe(400);

    // READY_FOR_LAUNCH is gated by all 18 checklist items.
    const blocked = await state.specialist.post(`/api/impl/assignments/${state.wgAssignmentId}/ready-for-launch`);
    expect(blocked.status).toBe(409);
    expect(blocked.data.details.missing.length).toBe(18);
    const firstItem = detail.checklist[0];
    const noEvidence = await state.specialist.patch(`/api/impl/assignments/${state.wgAssignmentId}/checklist/${firstItem.item_key}?done=true`);
    expect(noEvidence.status).toBe(400);
    expect(noEvidence.data.code).toBe("EVIDENCE_REQUIRED");
    for (const item of detail.checklist) {
      const r = await state.specialist.patch(`/api/impl/assignments/${state.wgAssignmentId}/checklist/${item.item_key}?done=true&evidence=${encodeURIComponent(`QA verified: ${item.label}`)}`);
      expect(r.status).toBe(200);
      expect(r.data.checklist.find((c: any) => c.item_key === item.item_key)?.evidence).toBe(`QA verified: ${item.label}`);
    }
    const ready = await state.specialist.post(`/api/impl/assignments/${state.wgAssignmentId}/ready-for-launch`);
    expect(ready.status).toBe(200);
    expect(ready.data.request.status).toBe("READY_FOR_LAUNCH");

    // Owner approval request flow.
    const approval = await state.specialist.post(`/api/impl/assignments/${state.wgAssignmentId}/approvals`, { kind: "go_live", title: "Approve go-live date", description: "Go live on Monday" });
    expect(approval.status).toBe(201);
    const approvalId = approval.data.approvals[0].id;
    const decide = await state.wgOwner.post(`/api/onboarding-approvals/${approvalId}/decide`, { decision: "APPROVED", note: "Go ahead" });
    expect(decide.status).toBe(200);
    expect(decide.data.approvals.find((a: any) => a.id === approvalId).status).toBe("APPROVED");

    // Feedback, then launch. Launch closes the assignment and ends sessions.
    expect((await state.wgOwner.post(`/api/onboarding-requests/${state.wgRequestId}/feedback`, { rating: 5, comment: "Smooth setup" })).status).toBe(201);
    const launch = await state.wgOwner.post(`/api/onboarding-requests/${state.wgRequestId}/launch`);
    expect(launch.status).toBe(200);
    expect(launch.data.request.status).toBe("LAUNCHED");
    expect(launch.data.assignment.status).toBe("COMPLETED");
    expect(q("SELECT COUNT(*) AS c FROM onboarding_sessions WHERE assignment_id = ? AND ended_at IS NULL", state.wgAssignmentId)[0].c).toBe(0);
    expect(q("SELECT COUNT(*) AS c FROM audit_logs WHERE event_type = 'ONBOARDING_LAUNCHED' AND entity_id = ?", state.wgRequestId)[0].c).toBe(1);
    expect((await state.specialist.get(`/api/impl/assignments/${state.wgAssignmentId}/setup`)).status).toBe(403);
  });

  test("TEST 20 — Help Centre search and context help, audit coverage and the migration runner with backup", async () => {
    const search = await state.owner.get("/api/help/articles?q=purchase%20invoice");
    expect(search.status).toBe(200);
    expect(search.data.items.some((i: any) => i.slug === "purchase-invoice")).toBe(true);
    const ctx = await state.owner.get("/api/help/context/menu");
    expect(ctx.status).toBe(200);
    expect(ctx.data.article.slug).toBe("menu-import");
    const doc = await state.owner.get("/api/help/articles/doc-karobix-user-manual");
    expect(doc.status).toBe(200);
    expect(doc.data.article.body.length).toBeGreaterThan(1000);
    const docSearch = await state.owner.get("/api/help/articles?q=white-glove");
    expect(docSearch.data.items.length).toBeGreaterThan(0);

    // Audit log coverage for the new flows (tenant-scoped and onboarding-scoped).
    for (const ev of ["IMPORT_APPROVED", "DOCUMENT_UPLOADED", "DOCUMENT_DOWNLOADED", "ONBOARDING_SPECIALIST_ASSIGNED", "ONBOARDING_ACCESS_AUTHORISED", "ONBOARDING_ACCESS_REVOKED", "SPECIALIST_SETUP_VIEWED", "ONBOARDING_ORGANISATION_CREATED"]) {
      expect(q("SELECT COUNT(*) AS c FROM audit_logs WHERE event_type = ?", ev)[0].c).toBeGreaterThanOrEqual(1);
    }
    // Document downloads are logged with the user.
    expect(q("SELECT COUNT(*) AS c FROM document_access_logs WHERE document_id = ? AND action = 'DOWNLOAD'", state.docId)[0].c).toBeGreaterThanOrEqual(1);

    // Migration runner: backs up an existing DB, applies idempotent DDL and works twice.
    const migDb = "data/test-migrate.db";
    for (const s of ["", "-wal", "-shm"]) rmSync(`${migDb}${s}`, { force: true });
    try {
      // Create a pre-migration DB with only the old core table to prove the migration is additive.
      const pre = new Database(migDb, { create: true });
      pre.exec("CREATE TABLE tenants (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', is_demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL); INSERT INTO tenants VALUES ('t1','t1','Existing Biz','active',0,'2026-01-01');");
      pre.close();
      const backupDir = "backup";
      const beforeBackups = existsSync(backupDir) ? readdirSync(backupDir).filter((f) => f.startsWith("test-migrate.db.")).length : 0;
      const run1 = Bun.spawnSync(["bun", "run", "scripts/migrate.ts"], { env: { ...process.env, ONEPOS_DB: migDb, DB_DRIVER: "sqlite", STORAGE_DRIVER: "local" }, stdout: "pipe", stderr: "pipe" });
      expect(run1.exitCode).toBe(0);
      const run2 = Bun.spawnSync(["bun", "run", "scripts/migrate.ts", "--no-backup"], { env: { ...process.env, ONEPOS_DB: migDb, DB_DRIVER: "sqlite", STORAGE_DRIVER: "local" }, stdout: "pipe", stderr: "pipe" });
      expect(run2.exitCode).toBe(0);
      const afterBackups = readdirSync(backupDir).filter((f) => f.startsWith("test-migrate.db.")).length;
      expect(afterBackups).toBe(beforeBackups + 1);
      const check = new Database(migDb, { readonly: true });
      const tables = (check.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name);
      for (const t of ["documents", "document_access_logs", "import_jobs", "import_rows", "employee_invitations", "onboarding_requests", "onboarding_assignments", "onboarding_tasks", "onboarding_task_history", "onboarding_task_comments", "onboarding_documents", "onboarding_approvals", "onboarding_sessions", "onboarding_feedback", "onboarding_checklist", "help_articles"]) {
        expect(tables).toContain(t);
      }
      // Existing data is preserved by the migration.
      expect((check.query("SELECT name FROM tenants WHERE id = 't1'").get() as any).name).toBe("Existing Biz");
      check.close();
    } finally {
      for (const s of ["", "-wal", "-shm"]) rmSync(`${migDb}${s}`, { force: true });
      const backupDir = "backup";
      if (existsSync(backupDir)) for (const f of readdirSync(backupDir).filter((f) => f.startsWith("test-migrate.db."))) rmSync(join(backupDir, f), { force: true });
    }
  });
});

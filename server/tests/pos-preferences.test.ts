/**
 * Owner-preferred POS operating profile: provisioning, owner updates, role permissions and
 * channel-to-order-guard synchronization. Isolated SQLite + no external services.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ensureSqlitePlatformAdmin,
  httpCall,
  loginWithCookie,
  PLATFORM_EMAIL,
  PLATFORM_PASSWORD,
  provisionOwnerViaPlatform,
} from "./provision-helpers";
import { defaultPosPreferences, normalizePosPreferences } from "../services/pos-preferences";

const PORT = 3239;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DB = "data/test-pos-preferences.db";
const UPLOAD_DIR = join(tmpdir(), `kb-pos-prefs-uploads-${Date.now()}`);
const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const PASSWORD = `Test-${randomUUID()}`;
const stamp = randomUUID().slice(0, 8);
let proc: ReturnType<typeof Bun.spawn>;

function cleanDb() {
  for (const suffix of ["", "-wal", "-shm"]) {
    try { rmSync(`${TEST_DB}${suffix}`, { force: true }); } catch {}
  }
}

async function waitForServer() {
  for (let i = 0; i < 160; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) return; } catch {}
    await Bun.sleep(250);
  }
  throw new Error("POS preferences test server did not start");
}

function readProfileJson(tenantId: string): { service_modes_json: string; pos_preferences_json: string } {
  const db = new Database(TEST_DB);
  try {
    return db.query("SELECT service_modes_json, pos_preferences_json FROM business_profiles WHERE tenant_id = ?").get(tenantId) as any;
  } finally { db.close(); }
}

beforeAll(async () => {
  cleanDb();
  proc = Bun.spawn(["bun", "run", "server/index.ts"], {
    env: {
      ...process.env,
      PORT: String(PORT),
      ONEPOS_DB: TEST_DB,
      DB_DRIVER: "sqlite",
      STORAGE_DRIVER: "local",
      NODE_ENV: "test",
      DEMO_MODE: "true",
      ALLOW_DEMO_RESET: "false",
      KAROBIX_UPLOAD_DIR: UPLOAD_DIR,
      PAYMENT_SECRETS_ENCRYPTION_KEY: SECRET_KEY,
      PUBLIC_SITE_URL: "https://app.karobix.in",
    },
    stdout: "ignore",
    stderr: "inherit",
  });
  await waitForServer();
  await ensureSqlitePlatformAdmin(TEST_DB, PLATFORM_EMAIL, PLATFORM_PASSWORD);
}, 60000);

afterAll(() => {
  proc?.kill();
  cleanDb();
  try { rmSync(UPLOAD_DIR, { recursive: true, force: true }); } catch {}
});

describe("POS owner preferences", () => {
  test("pure validation defaults, rejects QR, bad width and empty choices", () => {
    const base = defaultPosPreferences(["TABLE"]);
    expect(base.orderChannels).toEqual(["WAITER"]);
    expect(base.billing.billCreator).toBe("OWNER_MANAGER");
    expect(() => normalizePosPreferences({ orderChannels: ["QR"] }, base)).toThrow();
    expect(() => normalizePosPreferences({ printer: { width: 60 } }, base)).toThrow();
    expect(() => normalizePosPreferences({ orderChannels: [] }, base)).toThrow();
    expect(() => normalizePosPreferences({ fulfilment: [] }, base)).toThrow();
    const custom = normalizePosPreferences({
      orderChannels: ["COUNTER"],
      fulfilment: ["TAKEAWAY"],
      kitchenProcess: "SINGLE",
      billing: { billCreator: "OWNER_MANAGER", paymentCollector: "COUNTER", waiterHandsBill: false, payAtTable: false },
      staff: { dedicatedCashier: false, staffModel: "FLEXIBLE" },
      printer: { width: 58, connection: "USB", customerReceipt: true, kitchenTicket: true, kitchenPrinters: 2 },
    }, base);
    expect(custom.orderChannels).toEqual(["COUNTER"]);
    expect(custom.printer.width).toBe(58);
    expect(custom.printer.kitchenPrinters).toBe(2);
  });

  test("platform provisioning stores owner preferences and syncs counter-only service mode", async () => {
    const pc = await loginWithCookie(BASE, PLATFORM_EMAIL, PLATFORM_PASSWORD);
    const ownerEmail = `pos.owner.${stamp}@qa.onepos.test`;
    const res = await httpCall(BASE, "POST", "/api/platform/tenants", {
      ownerName: "Counter Owner",
      ownerEmail,
      businessName: `Counter Kitchen ${stamp}`,
      addressLine1: "1 Counter Road",
      city: "Hyderabad",
      state: "Telangana",
      stateCode: "36",
      pincode: "500001",
      branchName: "Counter Branch",
      branchCode: "CTR",
      serviceModes: ["TABLE", "COUNTER"],
      posPreferences: {
        orderChannels: ["COUNTER"],
        fulfilment: ["TAKEAWAY", "DINE_IN"],
        kitchenProcess: "SINGLE",
        billing: { billCreator: "OWNER_MANAGER", paymentCollector: "COUNTER", waiterHandsBill: false, payAtTable: false },
        staff: { dedicatedCashier: false, dedicatedManager: false, staffModel: "FLEXIBLE" },
        printer: { width: 58, connection: "BROWSER", customerReceipt: true, kitchenTicket: true, kitchenPrinters: 1 },
      },
      initialMenu: "Category,Name,Price,Tax %,Veg\nSnacks,Vada Pav,35,5,yes",
      planCode: "starter",
    }, pc);
    expect(res.status).toBe(201);
    expect(res.data.posPreferences.orderChannels).toEqual(["COUNTER"]);
    expect(res.data.posPreferences.printer.width).toBe(58);
    expect(res.data.serviceModes).toEqual(["COUNTER"]);
    expect(res.data.menuItemsCreated).toBe(1);
    const stored = readProfileJson(res.data.tenantId);
    expect(JSON.parse(stored.service_modes_json)).toEqual(["COUNTER"]);
    expect(JSON.parse(stored.pos_preferences_json).printer.width).toBe(58);

    const token = /\/invite\/([A-Za-z0-9_-]+)/.exec(res.data.invitation.inviteUrl)![1];
    const accept = await httpCall(BASE, "POST", `/api/invitations/${token}/accept`, { password: PASSWORD });
    expect(accept.status).toBe(201);
    const owner = accept.cookie;

    // Counter-only restaurant: counter order succeeds; table order is rejected by the existing service-mode guard.
    const menu = await httpCall(BASE, "GET", "/api/menu/bootstrap", undefined, owner);
    expect(menu.status).toBe(200);
    const product = menu.data.products[0];
    const orderNoTable = await httpCall(BASE, "POST", "/api/orders", {
      clientUuid: randomUUID(), branchId: res.data.branchId, tableId: null, orderType: "TAKEAWAY",
      items: [{ productId: product.id, quantity: 1 }],
    }, owner);
    expect(orderNoTable.status).toBe(201);

    const tables = await httpCall(BASE, "POST", "/api/tables", { branchId: res.data.branchId, tableNumber: "C1", capacity: 2 }, owner);
    expect(tables.status).toBe(201);
    const tableOrder = await httpCall(BASE, "POST", "/api/orders", {
      clientUuid: randomUUID(), branchId: res.data.branchId, tableId: tables.data.id, orderType: "DINE_IN",
      items: [{ productId: product.id, quantity: 1 }],
    }, owner);
    expect(tableOrder.status).toBe(403);
    expect(tableOrder.data.code).toBe("SERVICE_MODE_DISABLED");

    // Counter staff without a dedicated cashier role: owner sees preferences.
    const prefs = await httpCall(BASE, "GET", "/api/pos/preferences", undefined, owner);
    expect(prefs.status).toBe(200);
    expect(prefs.data.preferences.orderChannels).toEqual(["COUNTER"]);
    expect(prefs.data.preferences.staff.dedicatedCashier).toBe(false);

    // Platform settings patch accepts owner preferences and updates service modes.
    const patch = await httpCall(BASE, "PATCH", `/api/platform/tenants/${res.data.tenantId}/settings`, {
      posPreferences: { ...prefs.data.preferences, orderChannels: ["WAITER", "COUNTER"], printer: { ...prefs.data.preferences.printer, width: 80 } },
    }, pc);
    expect(patch.status).toBe(200);
    expect(patch.data.serviceModes).toEqual(["TABLE", "COUNTER"]);
    expect(patch.data.posPreferences.printer.width).toBe(80);
  });

  test("owner updates preferences, channels sync, roles enforced, invalid values rejected", async () => {
    const provisioned = await provisionOwnerViaPlatform(BASE, {
      ownerEmail: `pos.waiter.${stamp}@qa.onepos.test`,
      password: PASSWORD,
      businessName: `Waiter Bistro ${stamp}`,
      serviceModes: ["TABLE"],
      posPreferences: {
        orderChannels: ["WAITER"],
        fulfilment: ["DINE_IN"],
        billing: { billCreator: "OWNER_MANAGER", paymentCollector: "OWNER_MANAGER", waiterHandsBill: true, payAtTable: false },
        printer: { width: 80, customerReceipt: true, kitchenTicket: true, connection: "BROWSER", kitchenPrinters: 1 },
      },
    });
    const owner = provisioned.cookie;
    const org = await httpCall(BASE, "GET", "/api/organisation", undefined, owner);
    expect(org.status).toBe(200);
    expect(org.data.profile.pos_preferences.orderChannels).toEqual(["WAITER"]);
    expect(org.data.profile.service_modes).toEqual(["TABLE"]);

    // Unauthorised values rejected.
    const qr = await httpCall(BASE, "PUT", "/api/pos/preferences", { orderChannels: ["QR"] }, owner);
    expect(qr.status).toBe(400);
    expect((await httpCall(BASE, "PUT", "/api/pos/preferences", { printer: { width: 60 } }, owner)).status).toBe(400);
    const emptyFulfilment = await httpCall(BASE, "PUT", "/api/pos/preferences", { fulfilment: [] }, owner);
    expect(emptyFulfilment.status).toBe(400);

    // Counter staff can read; waiter cannot update.
    const emp = await httpCall(BASE, "POST", "/api/employees", {
      name: "POS Waiter", email: `pos.role.waiter.${stamp}@qa.onepos.test`, password: PASSWORD, roleCode: "waiter", branchId: provisioned.branchId,
    }, owner);
    expect(emp.status).toBe(201);
    const waiter = await loginWithCookie(BASE, `pos.role.waiter.${stamp}@qa.onepos.test`, PASSWORD);
    const waiterRead = await httpCall(BASE, "GET", "/api/pos/preferences", undefined, waiter);
    expect(waiterRead.status).toBe(200);
    expect(waiterRead.data.preferences.orderChannels).toEqual(["WAITER"]);
    const waiterWrite = await httpCall(BASE, "PUT", "/api/pos/preferences", { printer: { width: 58 } }, waiter);
    expect(waiterWrite.status).toBe(403);

    // Owner switches to mixed service and 58mm; order guard and org both update.
    const upd = await httpCall(BASE, "PUT", "/api/pos/preferences", {
      orderChannels: ["WAITER", "COUNTER"],
      fulfilment: ["DINE_IN", "TAKEAWAY"],
      billing: { ...waiterRead.data.preferences.billing, billCreator: "ANY_STAFF", paymentCollector: "COUNTER" },
      printer: { ...waiterRead.data.preferences.printer, width: 58, customerReceipt: true, kitchenTicket: false },
    }, owner);
    expect(upd.status).toBe(200);
    expect(upd.data.serviceModes).toEqual(["TABLE", "COUNTER"]);
    expect(upd.data.preferences.billing.billCreator).toBe("ANY_STAFF");
    expect(upd.data.preferences.printer.width).toBe(58);
    const orgAfter = await httpCall(BASE, "GET", "/api/organisation", undefined, owner);
    expect(orgAfter.data.profile.service_modes).toEqual(["TABLE", "COUNTER"]);
    expect(orgAfter.data.profile.pos_preferences.printer.kitchenTicket).toBe(false);

    // Another tenant's preferences remain untouched; cross-tenant write denied.
    const other = await httpCall(BASE, "GET", "/api/pos/preferences", undefined, owner);
    expect(other.data.preferences.orderChannels).toEqual(["WAITER", "COUNTER"]);
    const crossTenant = await httpCall(BASE, "PUT", `/api/pos/preferences`, { orderChannels: ["COUNTER"] }, waiter);
    expect(crossTenant.status).toBe(403);
  });
});

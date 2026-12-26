/**
 * Controlled onboarding, owner invitation email delivery and service-mode regressions.
 * Runs against an isolated SQLite server and a local fake SMTP server. No real email or
 * external database is used. Invitation tokens are synthetic test values.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sendMail } from "../lib/mailer";
import {
  ensureSqlitePlatformAdmin,
  httpCall,
  loginWithCookie,
  PLATFORM_EMAIL,
  PLATFORM_PASSWORD,
  provisionOwnerViaPlatform,
  tokenFromInviteUrl,
} from "./provision-helpers";

const PORT = 3235;
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_DB = "data/test-provisioning.db";
const UPLOAD_DIR = join(tmpdir(), `kb-provision-uploads-${Date.now()}`);
const SECRET_KEY = "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
const TEST_PASSWORD = `Test-${randomUUID()}`;
const APP_ORIGIN = "https://app.karobix.in";

interface SmtpMessage {
  from: string;
  to: string[];
  raw: string;
}

const smtpMessages: SmtpMessage[] = [];
let smtpServer: any;
let proc: ReturnType<typeof Bun.spawn>;

function cleanDb() {
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      rmSync(`${TEST_DB}${suffix}`, { force: true });
    } catch {}
  }
}

function dbAll<T = any>(sql: string, ...params: any[]): T[] {
  const db = new Database(TEST_DB);
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    return db.query(sql).all(...params) as T[];
  } finally {
    db.close();
  }
}

function dbRun(sql: string, ...params: any[]): void {
  const db = new Database(TEST_DB);
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    db.query(sql).run(...params);
  } finally {
    db.close();
  }
}

async function waitForServer() {
  for (let i = 0; i < 160; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return;
    } catch {}
    await Bun.sleep(250);
  }
  throw new Error("Provisioning test server did not start");
}

async function waitForMail(count: number): Promise<SmtpMessage[]> {
  for (let i = 0; i < 80; i++) {
    if (smtpMessages.length >= count) return smtpMessages;
    await Bun.sleep(50);
  }
  throw new Error(`Expected ${count} SMTP message(s), received ${smtpMessages.length}`);
}

beforeAll(async () => {
  cleanDb();
  rmSync(UPLOAD_DIR, { recursive: true, force: true });

  // Minimal local SMTP sink: accepts EHLO, MAIL, RCPT, DATA and QUIT without STARTTLS/auth.
  smtpServer = Bun.listen<any>({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      open(socket: any) {
        socket.data = { buf: "", inData: false, dataLines: [], mailFrom: "", rcptTo: [], step: 0 };
        socket.write("220 localhost fake SMTP ready\r\n");
      },
      data(socket: any, chunk: Uint8Array) {
        const st = socket.data;
        st.buf += Buffer.from(chunk).toString("utf8");
        let idx: number;
        while ((idx = st.buf.indexOf("\r\n")) >= 0) {
          const line = st.buf.slice(0, idx);
          st.buf = st.buf.slice(idx + 2);
          if (st.inData) {
            if (line === ".") {
              st.inData = false;
              smtpMessages.push({ from: st.mailFrom, to: [...st.rcptTo], raw: st.dataLines.join("\r\n") });
              st.dataLines = [];
              st.mailFrom = "";
              st.rcptTo = [];
              socket.write("250 OK message accepted\r\n");
            } else {
              st.dataLines.push(line.startsWith("..") ? line.slice(1) : line);
            }
            continue;
          }
          const cmd = line.toUpperCase();
          if (st.step > 0) {
            st.step += 1;
            socket.write(st.step === 2 ? "334 UGFzc3dvcmQ6\r\n" : "235 Authenticated\r\n");
            if (st.step >= 3) st.step = 0;
            continue;
          }
          if (cmd.startsWith("EHLO") || cmd.startsWith("HELO")) {
            socket.write("250-localhost\r\n250 AUTH LOGIN\r\n");
          } else if (cmd.startsWith("AUTH LOGIN")) {
            st.step = 1;
            socket.write("334 VXNlcm5hbWU6\r\n");
          } else if (cmd.startsWith("MAIL FROM:")) {
            const m = /<([^>]*)>/.exec(line);
            st.mailFrom = m ? m[1] : line.slice(10).trim();
            socket.write("250 OK\r\n");
          } else if (cmd.startsWith("RCPT TO:")) {
            const m = /<([^>]*)>/.exec(line);
            st.rcptTo.push(m ? m[1] : line.slice(8).trim());
            socket.write("250 OK\r\n");
          } else if (cmd === "DATA") {
            st.inData = true;
            socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
          } else if (cmd === "QUIT") {
            socket.write("221 Bye\r\n");
            socket.end();
          } else {
            socket.write("250 OK\r\n");
          }
        }
      },
      close() {},
      error() {},
    },
  });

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
      PUBLIC_SITE_URL: APP_ORIGIN,
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(smtpServer.port),
      SMTP_SECURE: "false",
      SMTP_USER: "",
      SMTP_PASS: "",
      MAIL_FROM: "KAROBIX <hello@karobix.in>",
      INVITATION_TTL_HOURS: "2",
    },
    stdout: "ignore",
    stderr: "inherit",
  });
  await waitForServer();
  await ensureSqlitePlatformAdmin(TEST_DB, PLATFORM_EMAIL, PLATFORM_PASSWORD);
}, 60000);

afterAll(() => {
  proc?.kill();
  try {
    smtpServer?.stop(true);
  } catch {}
  cleanDb();
  try {
    rmSync(UPLOAD_DIR, { recursive: true, force: true });
  } catch {}
});

describe("controlled onboarding and owner invitations", () => {
  let platformCookie = "";
  const state: any = {};

  test("public signup is closed and platform routes reject anonymous and restaurant users", async () => {
    const reg = await httpCall(BASE, "POST", "/api/auth/register", {
      name: "Public Signup", email: `closed.${Date.now()}@qa.onepos.test`, password: "StrongPass123",
    });
    expect(reg.status).toBe(403);
    expect(reg.data.code).toBe("SIGNUP_DISABLED");
    expect(dbAll("SELECT id FROM users WHERE email LIKE 'closed.%@qa.onepos.test'").length).toBe(0);

    const anonList = await httpCall(BASE, "GET", "/api/platform/tenants");
    expect(anonList.status).toBe(401);
    const anonProvision = await httpCall(BASE, "POST", "/api/platform/tenants", {});
    expect(anonProvision.status).toBe(401);
    expect((await httpCall(BASE, "GET", "/api/platform/diagnostics")).status).toBe(401);

    const demoOwner = await loginWithCookie(BASE, "owner@demo.onepos.app", "Demo@1234");
    expect((await httpCall(BASE, "GET", "/api/platform/tenants", undefined, demoOwner)).status).toBe(403);
    expect((await httpCall(BASE, "POST", "/api/platform/tenants", { businessName: "Nope" }, demoOwner)).status).toBe(403);
    expect((await httpCall(BASE, "GET", "/api/platform/diagnostics", undefined, demoOwner)).status).toBe(403);

    platformCookie = await loginWithCookie(BASE, PLATFORM_EMAIL, PLATFORM_PASSWORD);
    const list = await httpCall(BASE, "GET", "/api/platform/tenants", undefined, platformCookie);
    expect(list.status).toBe(200);
    expect(list.data.emailConfigured).toBe(true);
  });

  test("platform provisions a restaurant, delivers the owner email and tracks invite state", async () => {
    state.ownerEmail = `owner.prov.${Date.now()}@qa.onepos.test`;
    const created = await httpCall(BASE, "POST", "/api/platform/tenants", {
      ownerName: "Ananya Rao",
      ownerEmail: state.ownerEmail,
      businessName: "Coastal Spice QA",
      gstin: "36AABCD1234F1Z5",
      addressLine1: "14 Beach Road",
      city: "Visakhapatnam",
      state: "Andhra Pradesh",
      stateCode: "37",
      pincode: "530001",
      phone: "9000099999",
      branchName: "Beach Road",
      branchCode: "BCH",
      invoicePrefix: "CS",
      taxRateBps: 500,
      serviceModes: ["TABLE", "COUNTER"],
      planCode: "growth",
    }, platformCookie);
    expect(created.status).toBe(201);
    expect(created.data.tenantId).toBeTruthy();
    expect(created.data.serviceModes).toEqual(["TABLE", "COUNTER"]);
    expect(created.data.invitation.emailConfigured).toBe(true);
    expect(created.data.invitation.emailSent).toBe(true);
    expect(created.data.invitation.inviteUrl.startsWith(`${APP_ORIGIN}/invite/`)).toBe(true);
    state.tenantId = created.data.tenantId;
    state.branchId = created.data.branchId;
    state.inviteToken = tokenFromInviteUrl(created.data.invitation.inviteUrl);

    // Invitation email actually reached the SMTP server with the correct sender, recipient and link.
    const mails = await waitForMail(1);
    const mail = mails[0];
    expect(mail.from).toBe("hello@karobix.in");
    expect(mail.to).toEqual([state.ownerEmail]);
    expect(mail.raw).toContain(`To: <${state.ownerEmail}>`);
    expect(mail.raw).toContain("Subject:");
    expect(mail.raw).toContain(`/invite/${state.inviteToken}`);
    expect(mail.raw).toContain("Coastal Spice QA");
    expect(mail.raw.toLowerCase()).not.toContain("password=");

    // The raw token is never stored in the database or audit trail.
    const invRow = dbAll("SELECT token_hash, invite_kind, status FROM employee_invitations WHERE tenant_id = ?", state.tenantId)[0];
    expect(invRow.status).toBe("PENDING");
    expect(invRow.invite_kind).toBe("OWNER");
    expect(invRow.token_hash).not.toBe(state.inviteToken);
    expect(invRow.token_hash).toMatch(/^[a-f0-9]{64}$/);
    const auditRows = dbAll("SELECT event_type, metadata_json FROM audit_logs WHERE tenant_id = ?", state.tenantId)
      .map((r: any) => `${r.event_type} ${r.metadata_json}`)
      .join(" ");
    expect(auditRows).not.toContain(state.inviteToken);
    expect(auditRows).toContain("ORGANISATION_PROVISIONED");

    // Duplicate owner email is rejected; missing/invalid configuration is validated.
    const dup = await httpCall(BASE, "POST", "/api/platform/tenants", {
      ownerName: "Duplicate", ownerEmail: state.ownerEmail, businessName: "Another Place",
      addressLine1: "1 Road", city: "Hyderabad", state: "Telangana", pincode: "500001", branchName: "Main",
    }, platformCookie);
    expect(dup.status).toBe(409);
    const qrOnly = await httpCall(BASE, "POST", "/api/platform/tenants", {
      ownerName: "QR", ownerEmail: `qr.${Date.now()}@qa.onepos.test`, businessName: "QR Place",
      addressLine1: "1 Road", city: "Hyderabad", state: "Telangana", pincode: "500001", branchName: "Main", serviceModes: ["QR"],
    }, platformCookie);
    expect(qrOnly.status).toBe(400);

    // Platform list exposes status without tokens.
    const list = await httpCall(BASE, "GET", "/api/platform/tenants", undefined, platformCookie);
    const row = list.data.tenants.find((t: any) => t.id === state.tenantId);
    expect(row.status).toBe("trial");
    expect(row.owner_invite_status).toBe("PENDING");
    expect(row.owner_activated).toBe(false);
    expect(row.serviceModes).toEqual(["TABLE", "COUNTER"]);
    expect(JSON.stringify(list.data)).not.toContain(state.inviteToken);

    // Invitation info identifies the owner invitation; invalid tokens and weak passwords are rejected.
    const anonInfo = await httpCall(BASE, "GET", `/api/invitations/${state.inviteToken}`);
    expect(anonInfo.status).toBe(200);
    expect(anonInfo.data.invitation.isOwner).toBe(true);
    expect(anonInfo.data.invitation.tenantName).toBe("Coastal Spice QA");
    expect((await httpCall(BASE, "GET", "/api/invitations/not-a-real-token")).status).toBe(404);
    expect((await httpCall(BASE, "POST", `/api/invitations/${state.inviteToken}/accept`, { password: "weak" })).status).toBe(400);

    // Owner activates the workspace.
    state.ownerPassword = TEST_PASSWORD;
    const accepted = await httpCall(BASE, "POST", `/api/invitations/${state.inviteToken}/accept`, { password: state.ownerPassword });
    expect(accepted.status).toBe(201);
    expect(accepted.data.role.code).toBe("owner");
    expect(accepted.data.tenant.id).toBe(state.tenantId);
    expect(accepted.data.tenant.status).toBe("trial");
    state.ownerCookie = accepted.cookie;

    // Reuse is rejected.
    const reuse = await httpCall(BASE, "POST", `/api/invitations/${state.inviteToken}/accept`, { password: state.ownerPassword });
    expect(reuse.status).toBe(409);
    expect(reuse.data.code).toBe("INVITATION_USED");

    // The owner has owner permissions, sees service modes, and cannot use platform routes.
    const me = await httpCall(BASE, "GET", "/api/auth/me", undefined, state.ownerCookie);
    expect(me.data.role.code).toBe("owner");
    expect(me.data.permissions).toContain("settings.manage");
    expect(me.data.permissions).not.toContain("platform.manage");
    const org = await httpCall(BASE, "GET", "/api/organisation", undefined, state.ownerCookie);
    expect(org.status).toBe(200);
    expect(org.data.profile.service_modes).toEqual(["TABLE", "COUNTER"]);
    expect((await httpCall(BASE, "GET", "/api/platform/tenants", undefined, state.ownerCookie)).status).toBe(403);

    const listAfter = await httpCall(BASE, "GET", "/api/platform/tenants", undefined, platformCookie);
    const rowAfter = listAfter.data.tenants.find((t: any) => t.id === state.tenantId);
    expect(rowAfter.owner_invite_status).toBe("ACCEPTED");
    expect(rowAfter.owner_activated).toBe(true);
  });

  test("revoke, resend, expiry, suspension and onboarding completion are enforced", async () => {
    const ownerEmail = `owner2.prov.${Date.now()}@qa.onepos.test`;
    const created = await httpCall(BASE, "POST", "/api/platform/tenants", {
      ownerName: "Second Owner", ownerEmail, businessName: "Second QA Kitchen",
      addressLine1: "5 Second Street", city: "Hyderabad", state: "Telangana", pincode: "500002", branchName: "Second Main",
    }, platformCookie);
    expect(created.status).toBe(201);
    const tenantId = created.data.tenantId;
    const token1 = tokenFromInviteUrl(created.data.invitation.inviteUrl);
    await waitForMail(2);

    // Revoke makes the first link unusable.
    const revoked = await httpCall(BASE, "POST", `/api/platform/tenants/${tenantId}/invitations/revoke`, undefined, platformCookie);
    expect(revoked.status).toBe(200);
    expect(revoked.data.revoked).toBe(1);
    expect((await httpCall(BASE, "GET", `/api/invitations/${token1}`)).status).toBe(410);

    // Resend creates a new token and revokes any previous pending token.
    const resent = await httpCall(BASE, "POST", `/api/platform/tenants/${tenantId}/invitations/resend`, undefined, platformCookie);
    expect(resent.status).toBe(200);
    expect(resent.data.invitation.emailSent).toBe(true);
    const token2 = tokenFromInviteUrl(resent.data.invitation.inviteUrl);
    expect(token2).not.toBe(token1);
    expect((await httpCall(BASE, "GET", `/api/invitations/${token1}`)).status).toBe(410);
    expect((await httpCall(BASE, "GET", `/api/invitations/${token2}`)).status).toBe(200);
    const mails = await waitForMail(3);
    expect(mails[2].raw).toContain(`/invite/${token2}`);

    // Expired invitations are rejected (simulate clock advance in the isolated test database).
    dbRun("UPDATE employee_invitations SET expires_at = ? WHERE tenant_id = ? AND status = 'PENDING'", new Date(Date.now() - 60_000).toISOString(), tenantId);
    const expired = await httpCall(BASE, "GET", `/api/invitations/${token2}`);
    expect(expired.status).toBe(410);
    expect(expired.data.code).toBe("INVITATION_EXPIRED");

    // Resend after expiry, then accept.
    const resent2 = await httpCall(BASE, "POST", `/api/platform/tenants/${tenantId}/invitations/resend`, undefined, platformCookie);
    expect(resent2.status).toBe(200);
    const token3 = tokenFromInviteUrl(resent2.data.invitation.inviteUrl);
    const accept = await httpCall(BASE, "POST", `/api/invitations/${token3}/accept`, { password: TEST_PASSWORD });
    expect(accept.status).toBe(201);
    let ownerCookie = accept.cookie;
    expect((await httpCall(BASE, "GET", "/api/organisation", undefined, ownerCookie)).status).toBe(200);

    // Suspension cuts the session and blocks login; reactivation restores access.
    const suspended = await httpCall(BASE, "POST", `/api/platform/tenants/${tenantId}/status`, { status: "suspended" }, platformCookie);
    expect(suspended.status).toBe(200);
    expect((await httpCall(BASE, "GET", "/api/organisation", undefined, ownerCookie)).status).toBe(401);
    const blockedLogin = await httpCall(BASE, "POST", "/api/auth/login", { email: ownerEmail, password: TEST_PASSWORD });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.data.code).toBe("TENANT_SUSPENDED");
    const reactivated = await httpCall(BASE, "POST", `/api/platform/tenants/${tenantId}/status`, { status: "active" }, platformCookie);
    expect(reactivated.status).toBe(200);
    ownerCookie = await loginWithCookie(BASE, ownerEmail, TEST_PASSWORD);
    expect((await httpCall(BASE, "GET", "/api/organisation", undefined, ownerCookie)).status).toBe(200);

    // Pending owner invitations cannot be sent after activation.
    const resendActive = await httpCall(BASE, "POST", `/api/platform/tenants/${tenantId}/invitations/resend`, undefined, platformCookie);
    expect(resendActive.status).toBe(409);

    // Platform adds a branch and configures service modes.
    const branch = await httpCall(BASE, "POST", `/api/platform/tenants/${tenantId}/branches`, { name: "Second Outlet", city: "Secunderabad", code: "OUT" }, platformCookie);
    expect(branch.status).toBe(201);
    const modes = await httpCall(BASE, "PATCH", `/api/platform/tenants/${tenantId}/settings`, { serviceModes: ["COUNTER"] }, platformCookie);
    expect(modes.status).toBe(200);
    expect(modes.data.serviceModes).toEqual(["COUNTER"]);
    const org = await httpCall(BASE, "GET", "/api/organisation", undefined, ownerCookie);
    expect(org.data.profile.service_modes).toEqual(["COUNTER"]);
    expect(org.data.branches.length).toBe(2);

    // Mark onboarding complete -> active and flagged complete.
    const complete = await httpCall(BASE, "POST", `/api/platform/tenants/${tenantId}/complete-onboarding`, undefined, platformCookie);
    expect(complete.status).toBe(200);
    expect(complete.data.onboardingComplete).toBe(true);
    const list = await httpCall(BASE, "GET", "/api/platform/tenants", undefined, platformCookie);
    const row = list.data.tenants.find((t: any) => t.id === tenantId);
    expect(row.status).toBe("active");
    expect(row.onboarding_complete).toBe(true);

    // Audit trail records the sensitive actions.
    const events = dbAll<{ event_type: string }>("SELECT DISTINCT event_type FROM audit_logs WHERE tenant_id = ?", tenantId).map((e) => e.event_type);
    for (const expected of [
      "ORGANISATION_PROVISIONED",
      "OWNER_INVITATION_REVOKED",
      "OWNER_INVITATION_RESENT",
      "TENANT_SUSPENDED",
      "TENANT_ACTIVATED",
      "TENANT_SETTINGS_UPDATED_BY_PLATFORM",
      "ONBOARDING_MARKED_COMPLETE",
      "BRANCH_CREATED_BY_PLATFORM",
    ]) {
      expect(events).toContain(expected);
    }
  });

  test("platform provisioning seeds an optional initial menu and rejects malformed lines", async () => {
    const ownerEmail = `menu.owner.${Date.now()}@qa.onepos.test`;
    const base = {
      ownerName: "Menu Owner", ownerEmail, businessName: "Menu QA Kitchen",
      addressLine1: "9 Menu Street", city: "Hyderabad", state: "Telangana", pincode: "500003", branchName: "Menu Main",
      taxRateBps: 500,
    };
    const badPrice = await httpCall(BASE, "POST", "/api/platform/tenants", { ...base, initialMenu: "Starters,Paneer Tikka,abc,5,yes" }, platformCookie);
    expect(badPrice.status).toBe(400);
    const badVeg = await httpCall(BASE, "POST", "/api/platform/tenants", { ...base, initialMenu: "Starters,Paneer Tikka,280,5,maybe" }, platformCookie);
    expect(badVeg.status).toBe(400);
    const badTax = await httpCall(BASE, "POST", "/api/platform/tenants", { ...base, initialMenu: "Starters,Paneer Tikka,280,99,yes" }, platformCookie);
    expect(badTax.status).toBe(400);

    const mailBefore = smtpMessages.length;
    const created = await httpCall(BASE, "POST", "/api/platform/tenants", {
      ...base,
      initialMenu: [
        "Category,Name,Price,Tax %,Veg",
        "Starters,Paneer Tikka,280,5,yes",
        "Beverages,Masala Chai,40,,yes",
        '"Chef Specials","Dal Makhani",320.50,5,no',
      ].join("\n"),
    }, platformCookie);
    expect(created.status).toBe(201);
    expect(created.data.menuItemsCreated).toBe(3);
    const tid = created.data.tenantId;
    const categories = dbAll<{ name: string }>("SELECT name FROM categories WHERE tenant_id = ? ORDER BY sort_order", tid).map((r) => r.name);
    expect(categories).toEqual(["Starters", "Beverages", "Chef Specials"]);
    const products = dbAll<any>("SELECT name, price_paise, tax_rate_bps, is_veg FROM products WHERE tenant_id = ? ORDER BY sort_order", tid);
    expect(products.map((p) => [p.name, p.price_paise, p.tax_rate_bps, p.is_veg])).toEqual([
      ["Paneer Tikka", 28000, 500, 1],
      ["Masala Chai", 4000, 500, 1],
      ["Dal Makhani", 32050, 500, 0],
    ]);
    const stations = dbAll<any>("SELECT COUNT(*) AS c FROM product_station_mappings WHERE product_id IN (SELECT id FROM products WHERE tenant_id = ?)", tid);
    expect(stations[0].c).toBe(3);
    const audit = dbAll<any>("SELECT metadata_json FROM audit_logs WHERE tenant_id = ? AND event_type = 'ORGANISATION_PROVISIONED'", tid)[0];
    expect(JSON.parse(audit.metadata_json).menuItemsCreated).toBe(3);
    await waitForMail(mailBefore + 1);
  });

  test("service modes control order entry and a restaurant works without a dedicated cashier", async () => {
    const ownerEmail = `counter.owner.${Date.now()}@qa.onepos.test`;
    const prov = await provisionOwnerViaPlatform(BASE, {
      ownerName: "Counter Owner",
      ownerEmail,
      password: TEST_PASSWORD,
      businessName: "Counter Only QA",
      serviceModes: ["COUNTER"],
      branchName: "Counter Main",
      branchCode: "CNT",
    });
    const owner = prov.cookie;
    const branchId = prov.branchId;

    const cat = await httpCall(BASE, "POST", "/api/categories", { name: "Counter Meals", sortOrder: 1 }, owner);
    expect(cat.status).toBe(201);
    const product = await httpCall(BASE, "POST", "/api/products", { name: "Counter Thali", categoryId: cat.data.id, pricePaise: 10000, taxRateBps: 0 }, owner);
    expect(product.status).toBe(201);
    const table = await httpCall(BASE, "POST", "/api/tables", { tableNumber: "T1", capacity: 4, branchId }, owner);
    expect(table.status).toBe(201);

    // Table service is off: table orders are rejected by the server.
    const tableOrder = await httpCall(BASE, "POST", "/api/orders", {
      branchId, tableId: table.data.id, orderType: "DINE_IN", items: [{ productId: product.data.id, quantity: 1 }],
    }, owner);
    expect(tableOrder.status).toBe(403);
    expect(tableOrder.data.code).toBe("SERVICE_MODE_DISABLED");

    // Walk-up counter order works with no table, and the owner (no cashier hired) can bill and record payment.
    const counterOrder = await httpCall(BASE, "POST", "/api/orders", {
      branchId, orderType: "TAKEAWAY", items: [{ productId: product.data.id, quantity: 2 }], clientUuid: `counter-${Date.now()}`,
    }, owner);
    expect(counterOrder.status).toBe(201);
    const orderId = counterOrder.data.order.id;
    const billReq = await httpCall(BASE, "POST", `/api/orders/${orderId}/request-bill`, undefined, owner);
    expect(billReq.status).toBe(200);
    const invoice = await httpCall(BASE, "POST", "/api/invoices", { orderId }, owner);
    expect(invoice.status).toBe(201);
    const inv = invoice.data.invoice;
    expect(inv.total_paise).toBe(20000);
    const pay = await httpCall(BASE, "POST", `/api/invoices/${inv.id}/payments`, { method: "CASH", amountPaise: 20000, idempotencyKey: `counter-pay-${Date.now()}` }, owner);
    expect(pay.status).toBe(201);
    expect(pay.data.payment.status).toBe("SUCCESS");
    const paidInvoice = await httpCall(BASE, "GET", `/api/invoices/${inv.id}`, undefined, owner);
    expect(paidInvoice.data.invoice.status).toBe("PAID");

    // No cashier exists in this tenant, proving the owner can run billing without a dedicated cashier role.
    const employees = await httpCall(BASE, "GET", "/api/employees", undefined, owner);
    expect(employees.data.items.some((e: any) => e.role_code === "cashier")).toBe(false);

    // Switch to table-only service: counter orders are rejected and table orders work.
    const toTable = await httpCall(BASE, "PUT", "/api/organisation", { trade_name: "Counter Only QA", service_modes: ["TABLE"] }, owner);
    expect(toTable.status).toBe(200);
    const blockedCounter = await httpCall(BASE, "POST", "/api/orders", {
      branchId, orderType: "TAKEAWAY", items: [{ productId: product.data.id, quantity: 1 }],
    }, owner);
    expect(blockedCounter.status).toBe(403);
    expect(blockedCounter.data.code).toBe("SERVICE_MODE_DISABLED");
    const okTable = await httpCall(BASE, "POST", "/api/orders", {
      branchId, tableId: table.data.id, orderType: "DINE_IN", items: [{ productId: product.data.id, quantity: 1 }],
    }, owner);
    expect(okTable.status).toBe(201);

    // QR mode is not offered and is rejected.
    const qr = await httpCall(BASE, "PUT", "/api/organisation", { trade_name: "Counter Only QA", service_modes: ["TABLE", "QR"] }, owner);
    expect(qr.status).toBe(400);
  });

  test("staff invitations use the chosen role, email the link and activate the correct role", async () => {
    const ownerEmail = `staff.owner.${Date.now()}@qa.onepos.test`;
    const prov = await provisionOwnerViaPlatform(BASE, {
      ownerName: "Staff Owner",
      ownerEmail,
      password: TEST_PASSWORD,
      businessName: "Staff Invite QA",
      branchName: "Staff Main",
      branchCode: "STF",
    });
    const owner = prov.cookie;
    const staffEmail = `cashier.staff.${Date.now()}@qa.onepos.test`;
    const beforeMails = smtpMessages.length;

    const emp = await httpCall(BASE, "POST", "/api/employees", {
      name: "Staff Cashier", roleCode: "cashier", branchId: prov.branchId, email: staffEmail, roleTitle: "Cashier",
    }, owner);
    expect(emp.status).toBe(201);
    expect(emp.data.loginEnabled).toBe(false);
    expect(dbAll("SELECT user_id FROM employees WHERE id = ?", emp.data.id)[0].user_id).toBeNull();

    // Employee cannot be invited with the owner role; invalid roles are rejected.
    const badInvite = await httpCall(BASE, "POST", `/api/employees/${emp.data.id}/invite`, { roleCode: "owner" }, owner);
    expect(badInvite.status).toBe(400);

    const invite = await httpCall(BASE, "POST", `/api/employees/${emp.data.id}/invite`, { roleCode: "cashier" }, owner);
    expect(invite.status).toBe(201);
    expect(invite.data.emailSent).toBe(true);
    expect(invite.data.emailConfigured).toBe(true);
    const token = tokenFromInviteUrl(`/invite/${invite.data.token}`);
    const mails = await waitForMail(beforeMails + 1);
    const mail = mails[mails.length - 1];
    expect(mail.to).toEqual([staffEmail]);
    expect(mail.raw).toContain(`/invite/${token}`);
    expect(mail.raw).toContain("Staff Invite QA");

    // Invitation details show the chosen role (not a hard-coded waiter role).
    const info = await httpCall(BASE, "GET", `/api/invitations/${token}`);
    expect(info.status).toBe(200);
    expect(info.data.invitation.isOwner).toBe(false);
    expect(info.data.invitation.roleName).toBe("Cashier");

    const accepted = await httpCall(BASE, "POST", `/api/invitations/${token}/accept`, { password: TEST_PASSWORD });
    expect(accepted.status).toBe(201);
    expect(accepted.data.role.code).toBe("cashier");
    expect(accepted.data.permissions).toContain("billing.create");
    expect(accepted.data.permissions).not.toContain("employees.manage");
    expect(accepted.data.branchId).toBe(prov.branchId);

    // Tokens are hashed at rest.
    const stored = dbAll("SELECT token_hash FROM employee_invitations WHERE employee_id = ? ORDER BY created_at DESC LIMIT 1", emp.data.id)[0];
    expect(stored.token_hash).not.toBe(token);
    expect(stored.token_hash).toMatch(/^[a-f0-9]{64}$/);

    // The new cashier cannot manage employees or use platform routes.
    expect((await httpCall(BASE, "POST", "/api/employees", { name: "Hack", roleCode: "waiter", branchId: prov.branchId }, accepted.cookie)).status).toBe(403);
    expect((await httpCall(BASE, "GET", "/api/platform/tenants", undefined, accepted.cookie)).status).toBe(403);
  });

  test("runtime diagnostics are platform-only and expose no secrets", async () => {
    const res = await httpCall(BASE, "GET", "/api/platform/diagnostics", undefined, platformCookie);
    expect(res.status).toBe(200);
    const diag = res.data.diagnostics;
    expect(diag.runtimeRole).toBe("development");
    expect(diag.databaseDriver).toBe("sqlite");
    expect(diag.storageDriver).toBe("local");
    expect(diag.databaseProbe.ok).toBe(true);
    expect(diag.configurationMatches).toBe(true);
    expect(diag.publicDemo).toBe(false);
    expect(diag.mailConfigured).toBe(true);

    const text = JSON.stringify(res.data);
    expect(text).not.toContain(SECRET_KEY);
    expect(text).not.toContain("DATABASE_URL");
    expect(text).not.toContain("SMTP_PASS");
    expect(text).not.toContain("onepos_session");
    expect(text).not.toContain(TEST_PASSWORD);
    expect(text).not.toContain(state.inviteToken);
    expect(dbAll("SELECT id FROM audit_logs WHERE event_type = 'PLATFORM_DIAGNOSTICS_VIEWED'").length).toBeGreaterThan(0);
  });

  test("platform test-email action is protected, rate-limited, audited and honest", async () => {
    const anon = await httpCall(BASE, "POST", "/api/platform/test-email", { to: "qa@example.test" });
    expect(anon.status).toBe(401);
    expect((await httpCall(BASE, "POST", "/api/platform/test-email", { to: "qa@example.test" }, state.ownerCookie)).status).toBe(403);

    const invalid = await httpCall(BASE, "POST", "/api/platform/test-email", { to: "not-an-email" }, platformCookie);
    expect(invalid.status).toBe(400);
    expect(invalid.data.code).toBe("VALIDATION");

    const recipient = `delivery.test.${Date.now()}@qa.onepos.test`;
    const before = smtpMessages.length;
    const sent = await httpCall(BASE, "POST", "/api/platform/test-email", { to: recipient }, platformCookie);
    expect(sent.status).toBe(200);
    expect(sent.data.configured).toBe(true);
    expect(sent.data.sent).toBe(true);
    expect(sent.data.to).toBe(recipient);
    expect(JSON.stringify(sent.data)).not.toContain("SMTP_PASS");

    const messages = await waitForMail(before + 1);
    const message = messages[messages.length - 1];
    expect(message.to).toContain(recipient);
    expect(message.raw).toContain("Subject: KAROBIX email delivery test");
    expect(message.raw.toLowerCase()).toContain("delivery test from karobix");
    expect(dbAll("SELECT id FROM audit_logs WHERE event_type = 'PLATFORM_TEST_EMAIL_SENT'").length).toBeGreaterThan(0);

    // The limiter allows 5 sends per 10 minutes for each platform administrator.
    for (let i = 0; i < 4; i++) {
      expect((await httpCall(BASE, "POST", "/api/platform/test-email", { to: recipient }, platformCookie)).status).toBe(200);
    }
    const limited = await httpCall(BASE, "POST", "/api/platform/test-email", { to: recipient }, platformCookie);
    expect(limited.status).toBe(429);
    expect(limited.data.code).toBe("RATE_LIMITED");
  });

  test("mailer reports not configured and never pretends to send", async () => {
    const result = await sendMail({ to: "qa@example.test", subject: "Test", text: "Hello" }, {});
    expect(result.sent).toBe(false);
    expect(result.configured).toBe(false);
    expect(result.error).toBe("Email delivery is not configured on this server.");
  });

  test("password recovery: emailed link, expiry, resend revocation, single use, session revocation and rate limits", async () => {
    const oldPassword = state.ownerPassword;
    const before = smtpMessages.length;
    const forgot = await httpCall(BASE, "POST", "/api/auth/forgot-password", { email: state.ownerEmail });
    expect(forgot.status).toBe(200);
    expect(forgot.data.emailConfigured).toBe(true);
    expect(forgot.data.message).not.toContain("not configured");
    const mails = await waitForMail(before + 1);
    const mail1 = mails[mails.length - 1];
    expect(mail1.to).toContain(state.ownerEmail);
    expect(mail1.raw).toContain("Subject: Reset your KAROBIX password");
    const match1 = /\/reset-password\/([a-f0-9]{32,128})/.exec(mail1.raw);
    expect(match1).toBeTruthy();
    const token1 = match1![1];

    const info = await httpCall(BASE, "GET", `/api/auth/reset-password/${token1}`);
    expect(info.status).toBe(200);
    expect(info.data.reset.emailMasked).toContain("***@");
    expect(JSON.stringify(info.data)).not.toContain(state.ownerEmail);

    // A second request revokes the first pending link.
    const before2 = smtpMessages.length;
    expect((await httpCall(BASE, "POST", "/api/auth/forgot-password", { email: state.ownerEmail })).status).toBe(200);
    const mails2 = await waitForMail(before2 + 1);
    const match2 = /\/reset-password\/([a-f0-9]{32,128})/.exec(mails2[mails2.length - 1].raw);
    expect(match2).toBeTruthy();
    const token2 = match2![1];
    expect(token2).not.toBe(token1);
    const revoked = await httpCall(BASE, "GET", `/api/auth/reset-password/${token1}`);
    expect(revoked.status).toBe(410);
    expect(revoked.data.code).toBe("RESET_REVOKED");

    // Weak passwords are rejected; a valid reset works once and revokes sessions.
    expect((await httpCall(BASE, "POST", `/api/auth/reset-password/${token2}`, { password: "weak" })).status).toBe(400);
    const newPassword = `Reset-${randomUUID()}`;
    const done = await httpCall(BASE, "POST", `/api/auth/reset-password/${token2}`, { password: newPassword });
    expect(done.status).toBe(200);
    const reuse = await httpCall(BASE, "POST", `/api/auth/reset-password/${token2}`, { password: `Again-${randomUUID()}` });
    expect(reuse.status).toBe(409);
    expect(reuse.data.code).toBe("RESET_USED");
    expect((await httpCall(BASE, "GET", `/api/auth/reset-password/${token2}`)).status).toBe(409);

    expect((await httpCall(BASE, "POST", "/api/auth/login", { email: state.ownerEmail, password: oldPassword })).status).toBe(401);
    expect((await httpCall(BASE, "GET", "/api/auth/me", undefined, state.ownerCookie)).status).toBe(401);
    const newCookie = await loginWithCookie(BASE, state.ownerEmail, newPassword);
    expect((await httpCall(BASE, "GET", "/api/auth/me", undefined, newCookie)).status).toBe(200);

    // Expired links are rejected and marked expired.
    const before3 = smtpMessages.length;
    expect((await httpCall(BASE, "POST", "/api/auth/forgot-password", { email: state.ownerEmail })).status).toBe(200);
    const mails3 = await waitForMail(before3 + 1);
    const match3 = /\/reset-password\/([a-f0-9]{32,128})/.exec(mails3[mails3.length - 1].raw);
    expect(match3).toBeTruthy();
    dbRun("UPDATE password_reset_tokens SET expires_at = ? WHERE user_id = (SELECT id FROM users WHERE email = ?) AND status = 'PENDING'", new Date(Date.now() - 60_000).toISOString(), state.ownerEmail);
    const expired = await httpCall(BASE, "GET", `/api/auth/reset-password/${match3![1]}`);
    expect(expired.status).toBe(410);
    expect(expired.data.code).toBe("RESET_EXPIRED");

    // Unknown emails get the same shape of response and no email is sent.
    const unknownEmail = `nobody.${Date.now()}@qa.onepos.test`;
    const beforeUnknown = smtpMessages.length;
    const unknown = await httpCall(BASE, "POST", "/api/auth/forgot-password", { email: unknownEmail });
    expect(unknown.status).toBe(200);
    await Bun.sleep(150);
    expect(smtpMessages.length).toBe(beforeUnknown);
    expect(JSON.stringify(unknown.data)).not.toContain(unknownEmail);

    // Per-email rate limit.
    const rateEmail = `reset.limit.${Date.now()}@qa.onepos.test`;
    for (let i = 0; i < 5; i++) expect((await httpCall(BASE, "POST", "/api/auth/forgot-password", { email: rateEmail })).status).toBe(200);
    const limited = await httpCall(BASE, "POST", "/api/auth/forgot-password", { email: rateEmail });
    expect(limited.status).toBe(429);
    expect(limited.data.code).toBe("RATE_LIMITED");

    // Audit trail records requests and completion; raw tokens are never stored.
    const events = dbAll<{ event_type: string }>("SELECT event_type FROM audit_logs WHERE event_type IN ('PASSWORD_RESET_REQUESTED','PASSWORD_RESET_COMPLETED')").map((e) => e.event_type);
    expect(events).toContain("PASSWORD_RESET_REQUESTED");
    expect(events).toContain("PASSWORD_RESET_COMPLETED");
    const stored = dbAll<{ token_hash: string }>("SELECT token_hash FROM password_reset_tokens");
    expect(stored.length).toBeGreaterThan(0);
    expect(stored.some((r) => r.token_hash === token1 || r.token_hash === token2 || r.token_hash === match3![1])).toBe(false);
    expect(stored.every((r) => /^[a-f0-9]{64}$/.test(r.token_hash))).toBe(true);
  });
});

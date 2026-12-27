/**
 * Shared test helpers for the controlled onboarding flow.
 * Owners are created by a platform administrator and activate their account from a single-use
 * invitation. These helpers use only the public HTTP API (plus a test-database seed for the
 * platform administrator on servers started with DEMO_MODE=false).
 */
import { Database } from "bun:sqlite";

export const PLATFORM_EMAIL = "platform@demo.onepos.app";
export const PLATFORM_PASSWORD = "Demo@1234";

function parseSetCookie(cookie: string, setCookies: string[]): string {
  let next = cookie;
  for (const sc of setCookies) {
    const m = /onepos_session=([^;]*)/.exec(sc);
    if (m) next = m[1] ? `onepos_session=${m[1]}` : "";
  }
  return next;
}

export async function httpCall(
  base: string,
  method: string,
  path: string,
  body?: unknown,
  cookie = "",
): Promise<{ status: number; data: any; headers: Headers; cookie: string }> {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookies = res.headers.getSetCookie?.() ?? [];
  const nextCookie = parseSetCookie(cookie, setCookies);
  const ct = res.headers.get("content-type") ?? "";
  const data: any = ct.includes("json") ? await res.json() : await res.text();
  return { status: res.status, data, headers: res.headers, cookie: nextCookie };
}

export async function loginWithCookie(base: string, email: string, password: string): Promise<string> {
  const res = await httpCall(base, "POST", "/api/auth/login", { email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: HTTP ${res.status}`);
  return res.cookie;
}

/**
 * Insert (or promote) a platform administrator directly in an isolated SQLite test database.
 * Only used by test servers started with DEMO_MODE=false, which do not seed demo accounts.
 */
export async function ensureSqlitePlatformAdmin(
  dbPath: string,
  email = PLATFORM_EMAIL,
  password = PLATFORM_PASSWORD,
  name = "Platform Admin",
): Promise<void> {
  const db = new Database(dbPath);
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    const existing = db.query("SELECT id FROM users WHERE email = ?").get(email) as { id: string } | undefined;
    if (existing) {
      db.query("UPDATE users SET is_platform_admin = 1 WHERE email = ?").run(email);
      return;
    }
    const id = crypto.randomUUID();
    const hash = await Bun.password.hash(password, { algorithm: "argon2id" });
    db.query(
      "INSERT INTO users (id, email, name, password_hash, is_platform_admin, is_active, created_at) VALUES (?,?,?,?,1,1,?)",
    ).run(id, email, name, hash, new Date().toISOString());
  } finally {
    db.close();
  }
}

/** Test-only helper: create a signed-in user with no workspace (legacy white-glove onboarding flow). */
export async function createTestUserWithoutTenant(
  dbPath: string,
  email: string,
  name: string,
  password: string,
): Promise<void> {
  const db = new Database(dbPath);
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    const existing = db.query("SELECT id FROM users WHERE email = ?").get(email.toLowerCase()) as { id: string } | undefined;
    if (existing) return;
    const hash = await Bun.password.hash(password, { algorithm: "argon2id" });
    db.query("INSERT INTO users (id, email, name, password_hash, is_platform_admin, is_active, created_at) VALUES (?,?,?,?,0,1,?)").run(
      crypto.randomUUID(),
      email.toLowerCase(),
      name,
      hash,
      new Date().toISOString(),
    );
  } finally {
    db.close();
  }
}

export interface ProvisionOwnerOptions {
  ownerEmail: string;
  password: string;
  ownerName?: string;
  businessName: string;
  legalName?: string;
  gstin?: string;
  phone?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  branchName?: string;
  branchCode?: string;
  invoicePrefix?: string;
  taxRateBps?: number;
  serviceModes?: string[];
  posPreferences?: Record<string, unknown>;
  initialMenu?: string;
  planCode?: string;
}

export interface ProvisionedOwner {
  cookie: string;
  platformCookie: string;
  tenantId: string;
  branchId: string;
  inviteToken: string;
  email: string;
  password: string;
}

export function tokenFromInviteUrl(inviteUrl: string): string {
  const match = /\/invite\/([A-Za-z0-9_-]+)/.exec(inviteUrl);
  if (!match) throw new Error(`Invite URL does not contain a token: ${inviteUrl}`);
  return match[1];
}

export async function provisionOwnerViaPlatform(
  base: string,
  opts: ProvisionOwnerOptions,
  platformCookie?: string,
): Promise<ProvisionedOwner> {
  const pc = platformCookie ?? (await loginWithCookie(base, PLATFORM_EMAIL, PLATFORM_PASSWORD));
  const provision = await httpCall(
    base,
    "POST",
    "/api/platform/tenants",
    {
      ownerName: opts.ownerName ?? "QA Owner",
      ownerEmail: opts.ownerEmail,
      businessName: opts.businessName,
      legalName: opts.legalName,
      gstin: opts.gstin,
      addressLine1: opts.addressLine1 ?? "12 Test Street",
      city: opts.city ?? "Hyderabad",
      state: opts.state ?? "Telangana",
      stateCode: opts.stateCode ?? "36",
      pincode: opts.pincode ?? "500001",
      phone: opts.phone,
      branchName: opts.branchName ?? "Main Branch",
      branchCode: opts.branchCode,
      invoicePrefix: opts.invoicePrefix,
      taxRateBps: opts.taxRateBps ?? 500,
      serviceModes: opts.serviceModes ?? ["TABLE", "COUNTER"],
      posPreferences: opts.posPreferences,
      initialMenu: opts.initialMenu,
      planCode: opts.planCode ?? "starter",
    },
    pc,
  );
  if (provision.status !== 201) {
    throw new Error(`Platform provisioning failed: HTTP ${provision.status} ${JSON.stringify(provision.data)}`);
  }
  const token = tokenFromInviteUrl(provision.data.invitation.inviteUrl);
  const accept = await httpCall(base, "POST", `/api/invitations/${token}/accept`, { password: opts.password });
  if (accept.status !== 201) {
    throw new Error(`Owner invitation acceptance failed: HTTP ${accept.status} ${JSON.stringify(accept.data)}`);
  }
  return {
    cookie: accept.cookie,
    platformCookie: pc,
    tenantId: provision.data.tenantId,
    branchId: provision.data.branchId,
    inviteToken: token,
    email: opts.ownerEmail,
    password: opts.password,
  };
}

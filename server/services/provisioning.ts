import { all, get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import { createInvitation } from "../lib/import-types";
import { sendInvitationEmail, type MailResult } from "../lib/mailer";
import { fail, isEmail, isValidGstin, now, optStr, reqBool, reqInt, reqStr, uid } from "../lib/util";
import {
  channelsForServiceModes,
  defaultPosPreferences,
  normalizePosPreferences,
  posPreferencesFromJson,
  serviceModesForPreferences,
  type PosPreferences,
} from "./pos-preferences";

export const SERVICE_MODES = ["TABLE", "COUNTER"] as const;
export type ServiceMode = (typeof SERVICE_MODES)[number];

/** Validate and normalise the configured order-entry channels. QR guest ordering is not exposed. */
export function parseServiceModes(value: unknown): ServiceMode[] {
  const list = Array.isArray(value) ? value.map((v) => String(v).toUpperCase()) : [];
  const modes = Array.from(new Set(list)).filter((v): v is ServiceMode => (SERVICE_MODES as readonly string[]).includes(v));
  return modes;
}

export function serviceModesFromJson(raw: string | null | undefined): ServiceMode[] {
  try {
    const parsed = parseServiceModes(JSON.parse(raw || "[]"));
    return parsed.length ? parsed : ["TABLE", "COUNTER"];
  } catch {
    return ["TABLE", "COUNTER"];
  }
}

export interface PlatformActor {
  userId: string;
  userName: string;
  correlationId?: string | null;
  ip?: string | null;
}

export function inviteTtlHours(env: Record<string, string | undefined> = process.env): number {
  const raw = Number((env.INVITATION_TTL_HOURS ?? "72").trim());
  if (!Number.isFinite(raw)) return 72;
  return Math.min(168, Math.max(1, Math.trunc(raw)));
}

export function publicAppBaseUrl(env: Record<string, string | undefined> = process.env): string {
  const configured = (env.PUBLIC_SITE_URL ?? env.PUBLIC_APP_URL ?? "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  if (env.NODE_ENV === "production") return "https://app.karobix.in";
  return `http://localhost:${env.PORT ?? "3000"}`;
}

export interface MenuSeedItem {
  category: string;
  name: string;
  pricePaise: number;
  taxRateBps: number;
  isVeg: boolean;
}

/** Parse the optional starter menu (Category, Name, Price, Tax %, Veg) supplied by a platform admin. */
export function parseInitialMenu(body: any, defaultTaxBps: number): MenuSeedItem[] {
  const raw = body.initialMenu;
  if (raw === undefined || raw === null) return [];
  const text = Array.isArray(raw) ? raw.map((v: unknown) => String(v)).join("\n") : typeof raw === "string" ? raw : fail(400, "initialMenu must be text", "VALIDATION");
  if (text.length > 20000) fail(400, "Initial menu is too large. Use at most 200 lines.", "VALIDATION");
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 200) fail(400, "Initial menu is too large. Use at most 200 lines.", "VALIDATION");
  const items: MenuSeedItem[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const cells: string[] = [];
    let cur = "";
    let quoted = false;
    for (let j = 0; j < lines[i].length; j++) {
      const ch = lines[i][j];
      if (quoted) {
        if (ch === '"') { if (lines[i][j + 1] === '"') { cur += '"'; j++; } else quoted = false; }
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") { cells.push(cur); cur = ""; }
      else cur += ch;
    }
    if (quoted) fail(400, `Menu line ${lineNo}: unterminated quote`, "VALIDATION");
    cells.push(cur);
    const trimmed = cells.map((c) => c.trim());
    const lower = trimmed.map((c) => c.toLowerCase());
    if (i === 0 && lower.some((c) => c === "name" || c === "item" || c === "item name") && lower.some((c) => c.startsWith("price"))) continue;
    if (trimmed.length < 3) fail(400, `Menu line ${lineNo}: use Category, Name, Price, Tax %, Veg`, "VALIDATION");
    const category = (trimmed[0] || "Menu").slice(0, 60);
    const name = trimmed[1];
    if (!name || name.length > 80) fail(400, `Menu line ${lineNo}: enter an item name up to 80 characters`, "VALIDATION");
    const priceRaw = trimmed[2];
    if (!/^\d+(?:\.\d{1,2})?$/.test(priceRaw)) fail(400, `Menu line ${lineNo}: price must be a rupee amount like 280 or 99.50`, "VALIDATION");
    const pricePaise = Math.round(Number(priceRaw) * 100);
    if (!Number.isFinite(pricePaise) || pricePaise > 10_000_000) fail(400, `Menu line ${lineNo}: price is too large`, "VALIDATION");
    const taxRaw = (trimmed[3] ?? "").replace(/%$/, "").trim();
    let taxRateBps = defaultTaxBps;
    if (taxRaw) {
      const tax = Number(taxRaw);
      if (!Number.isFinite(tax) || tax < 0 || tax > 50) fail(400, `Menu line ${lineNo}: tax must be between 0 and 50 percent`, "VALIDATION");
      taxRateBps = Math.round(tax * 100);
    }
    const vegRaw = (trimmed[4] ?? "").trim().toLowerCase();
    let isVeg = true;
    if (vegRaw) {
      if (["yes", "y", "true", "1", "veg", "vegetarian"].includes(vegRaw)) isVeg = true;
      else if (["no", "n", "false", "0", "non-veg", "nonveg", "non veg", "non_veg", "egg", "eggetarian"].includes(vegRaw)) isVeg = false;
      else fail(400, `Menu line ${lineNo}: Veg must be yes or no`, "VALIDATION");
    }
    items.push({ category, name, pricePaise, taxRateBps, isVeg });
  }
  return items;
}

export interface ProvisionInput {
  initialMenu?: MenuSeedItem[];
  ownerName: string;
  ownerEmail: string;
  businessName: string;
  legalName?: string | null;
  category?: string | null;
  gstin?: string | null;
  pan?: string | null;
  addressLine1: string;
  city: string;
  state: string;
  stateCode?: string | null;
  pincode: string;
  phone?: string | null;
  branchName: string;
  branchCode?: string | null;
  invoicePrefix?: string | null;
  taxRateBps?: number;
  taxName?: string | null;
  serviceChargeEnabled?: boolean;
  serviceChargeBps?: number;
  serviceModes: ServiceMode[];
  posPreferences: PosPreferences;
  planCode: "starter" | "growth" | "pro";
}

export function parseProvisionInput(body: any): ProvisionInput {
  const ownerName = reqStr(body, "ownerName", { min: 2, max: 80 });
  const ownerEmail = reqStr(body, "ownerEmail", { max: 120 }).toLowerCase();
  if (!isEmail(ownerEmail)) fail(400, "Enter a valid owner email address", "VALIDATION");
  const businessName = reqStr(body, "businessName", { min: 2, max: 120 });
  const gstinRaw = optStr(body, "gstin", { max: 20 });
  let gstin: string | null = null;
  if (gstinRaw) {
    const g = gstinRaw.toUpperCase();
    if (!isValidGstin(g)) fail(400, "GSTIN must be a valid 15-character GST number (e.g. 36AABCD1234F1Z5)", "VALIDATION");
    gstin = g;
  }
  const rawModes = body.serviceModes === undefined ? ["TABLE", "COUNTER"] : body.serviceModes;
  const requestedModes = parseServiceModes(rawModes);
  if (!requestedModes.length) fail(400, "Choose at least one service mode: table service or counter service", "VALIDATION");
  // Owner preferences are the source of truth: order channels drive the service-mode guard.
  const posPreferences = normalizePosPreferences(body.posPreferences, defaultPosPreferences(requestedModes));
  const serviceModes = serviceModesForPreferences(posPreferences);
  if (Array.isArray(rawModes) && rawModes.some((m: unknown) => String(m).toUpperCase() === "QR")) {
    fail(400, "Guest QR self-ordering is not available yet. Choose table service or counter service.", "VALIDATION");
  }
  const planRaw = String(body.planCode ?? "starter").toLowerCase();
  const planCode: ProvisionInput["planCode"] = planRaw === "growth" || planRaw === "pro" ? planRaw : "starter";
  const serviceChargeEnabled = reqBool(body.serviceChargeEnabled);
  const serviceChargeBps = reqInt(body, "serviceChargeBps", { min: 0, max: 2000, default: 0 });
  const taxRateBps = reqInt(body, "taxRateBps", { min: 0, max: 5000, default: 500 });
  const initialMenu = parseInitialMenu(body, taxRateBps);
  return {
    initialMenu,
    ownerName,
    ownerEmail,
    businessName,
    legalName: optStr(body, "legalName", { max: 160 }) ?? businessName,
    category: optStr(body, "category", { max: 40 }) ?? "restaurant",
    gstin,
    pan: optStr(body, "pan", { max: 12 })?.toUpperCase() ?? null,
    addressLine1: reqStr(body, "addressLine1", { max: 200 }),
    city: reqStr(body, "city", { max: 80 }),
    state: reqStr(body, "state", { max: 80 }),
    stateCode: optStr(body, "stateCode", { max: 2 }),
    pincode: reqStr(body, "pincode", { max: 10 }),
    phone: optStr(body, "phone", { max: 20 }),
    branchName: reqStr(body, "branchName", { max: 120 }),
    branchCode: optStr(body, "branchCode", { max: 6 }),
    invoicePrefix: optStr(body, "invoicePrefix", { max: 8 }),
    taxRateBps,
    taxName: optStr(body, "taxName", { max: 40 }),
    serviceChargeEnabled,
    serviceChargeBps: serviceChargeEnabled ? serviceChargeBps : 0,
    serviceModes,
    posPreferences,
    planCode,
  };
}

async function requirePlatformTenant(tenantId: string): Promise<any> {
  const tenant = await get<any>(`SELECT * FROM tenants WHERE id = ? AND slug != 'karobix-platform'`, tenantId);
  if (!tenant) fail(404, "Restaurant not found", "NOT_FOUND");
  return tenant;
}

async function ownerRoleId(): Promise<string> {
  const role = await get<{ id: string }>(`SELECT id FROM roles WHERE code = 'owner'`);
  if (!role) fail(500, "Owner role is not configured", "CONFIGURATION");
  return role.id;
}

async function latestOwnerInvitation(tenantId: string): Promise<any> {
  return await get<any>(
    `SELECT i.id, i.employee_id, i.email, i.branch_id, i.status, i.expires_at, i.created_at, i.role_id, i.invite_kind,
            e.name AS employee_name, e.user_id AS employee_user_id, r.code AS role_code, r.scope AS role_scope
       FROM employee_invitations i JOIN employees e ON e.id = i.employee_id LEFT JOIN roles r ON r.id = i.role_id
      WHERE i.tenant_id = ? AND (i.invite_kind = 'OWNER' OR r.code = 'owner')
      ORDER BY i.created_at DESC LIMIT 1`,
    tenantId,
  );
}

async function sendOwnerEmail(tenantId: string, invitation: { id: string; email: string; branch_id: string; expires_at: string }, actor: PlatformActor): Promise<MailResult & { inviteUrl: string }> {
  const tenant = await requirePlatformTenant(tenantId);
  const employee = await get<any>(`SELECT name FROM employees WHERE id = (SELECT employee_id FROM employee_invitations WHERE id = ?)`, invitation.id);
  const inviteUrl = `${publicAppBaseUrl()}/invite/${(invitation as any).token}`;
  const result = await sendInvitationEmail({
    to: invitation.email,
    recipientName: employee?.name ?? "Owner",
    organisationName: tenant.name,
    inviteUrl,
    expiresAt: invitation.expires_at,
    isOwner: true,
  });
  await logAudit({
    tenantId,
    userId: actor.userId,
    userName: actor.userName,
    eventType: result.sent ? "OWNER_INVITATION_EMAIL_SENT" : "OWNER_INVITATION_EMAIL_NOT_SENT",
    entityType: "employee_invitation",
    entityId: invitation.id,
    metadata: { configured: result.configured, sent: result.sent, reason: result.sent ? undefined : result.error },
    ip: actor.ip ?? null,
    correlationId: actor.correlationId ?? null,
  });
  return { ...result, inviteUrl };
}

export interface ProvisionResult {
  tenantId: string;
  branchId: string;
  employeeId: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  serviceModes: ServiceMode[];
  posPreferences: PosPreferences;
  menuItemsCreated: number;
  invitation: { id: string; expiresAt: string; inviteUrl: string; emailConfigured: boolean; emailSent: boolean; emailError?: string };
}

export async function provisionRestaurant(actor: PlatformActor, input: ProvisionInput): Promise<ProvisionResult> {
  if (await get(`SELECT id FROM users WHERE lower(email) = ?`, input.ownerEmail)) {
    fail(409, "An account with this owner email already exists. Use a different email or reset that account.", "EMAIL_TAKEN");
  }
  const existingInvite = await get(`SELECT id FROM employee_invitations WHERE lower(email) = ? AND status = 'PENDING' AND expires_at > ?`, input.ownerEmail, now());
  if (existingInvite) fail(409, "This email already has a pending invitation", "INVITATION_EXISTS");

  const ts = now();
  const tenantId = uid();
  const branchId = uid();
  const employeeId = uid();
  const roleId = await ownerRoleId();
  const branchCode = ((input.branchCode ?? input.branchName.replace(/[^A-Za-z]/g, "").slice(0, 3)) || "BR1").toUpperCase().replace(/[^A-Z0-9]/g, "") || "BR1";
  const invoicePrefix = (input.invoicePrefix ?? "INV").toUpperCase().replace(/[^A-Z0-9]/g, "") || "INV";
  const taxRateBps = input.taxRateBps ?? 500;
  const taxName = input.taxName ?? `GST ${(taxRateBps / 100).toFixed(taxRateBps % 100 === 0 ? 0 : 2)}%`;

  let slug = input.businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "restaurant";
  if (await get(`SELECT id FROM tenants WHERE slug = ?`, slug)) slug = `${slug}-${Math.floor(Math.random() * 9000 + 1000)}`;

  await tx(async () => {
    // 'trial' is the existing schema value used while a KAROBIX workspace is being onboarded.
    await run(`INSERT INTO tenants (id, slug, name, status, is_demo, created_at) VALUES (?,?,?,?,?,?)`, tenantId, slug, input.businessName, "trial", 0, ts);
    await run(
      `INSERT INTO business_profiles (id, tenant_id, legal_name, trade_name, gstin, pan, category, currency, currency_symbol, timezone, country, state_code, address_line1, city, state, pincode, phone, email, invoice_prefix, invoice_next_seq, service_charge_enabled, service_charge_bps, loyalty_enabled, loyalty_points_per_100_paise, loyalty_point_value_paise, payment_methods_json, service_modes_json, pos_preferences_json, onboarding_complete, updated_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid(), tenantId, input.legalName ?? input.businessName, input.businessName, input.gstin ?? null, input.pan ?? null, input.category ?? "restaurant",
      "INR", "₹", "Asia/Kolkata", "India", input.stateCode ?? null, input.addressLine1, input.city, input.state, input.pincode,
      input.phone ?? null, input.ownerEmail, invoicePrefix, 1, input.serviceChargeEnabled ? 1 : 0, input.serviceChargeBps ?? 0,
      0, 0, 0, JSON.stringify(["CASH", "UPI", "CARD"]), JSON.stringify(input.serviceModes), JSON.stringify(input.posPreferences), 0, ts, ts,
    );
    await run(
      `INSERT INTO branches (id, tenant_id, name, code, address, city, phone, gstin, state_code, open_time, close_time, invoice_prefix, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      branchId, tenantId, input.branchName, branchCode, `${input.addressLine1}, ${input.city}`, input.city, input.phone ?? null, input.gstin ?? null, input.stateCode ?? null, "10:00", "23:00", invoicePrefix, 1, ts,
    );
    let mainStationId = "";
    for (const [code, name, order] of [["MAIN", "Main Kitchen", 1], ["BEV", "Beverages", 2], ["DES", "Desserts", 3], ["BAKE", "Bakery", 4]] as [string, string, number][]) {
      const stationId = uid();
      if (code === "MAIN") mainStationId = stationId;
      await run(`INSERT INTO kitchen_stations (id, tenant_id, name, code, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?,?)`, stationId, tenantId, name, code, order, 1, ts);
    }
    await run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, uid(), tenantId, branchId, "Main Hall", 1);
    await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, taxName, taxRateBps, 1, 1);
    if (taxRateBps !== 500) await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 5%", 500, 0, 1);
    if (taxRateBps !== 1200) await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 12%", 1200, 0, 1);
    if (taxRateBps !== 1800) await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 18%", 1800, 0, 1);
    const categoryIds = new Map<string, string>();
    let categoryOrder = 0;
    let productOrder = 0;
    for (const item of input.initialMenu ?? []) {
      const key = item.category.toLowerCase();
      let categoryId = categoryIds.get(key);
      if (!categoryId) {
        categoryId = uid();
        categoryIds.set(key, categoryId);
        categoryOrder += 1;
        await run(`INSERT INTO categories (id, tenant_id, name, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?)`, categoryId, tenantId, item.category, categoryOrder, 1, ts);
      }
      productOrder += 1;
      const productId = uid();
      await run(
        `INSERT INTO products (id, tenant_id, category_id, station_id, name, sku, description, price_paise, tax_rate_bps, is_veg, is_available, color, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        productId, tenantId, categoryId, mainStationId || null, item.name, null, null, item.pricePaise, item.taxRateBps, item.isVeg ? 1 : 0, 1, item.isVeg ? "#15803d" : "#b45309", productOrder, ts, ts,
      );
      if (mainStationId) await run(`INSERT INTO product_station_mappings (product_id, station_id) VALUES (?,?)`, productId, mainStationId);
      await run(`INSERT INTO menu_price_history (id, tenant_id, product_id, old_price_paise, new_price_paise, changed_by, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, productId, null, item.pricePaise, actor.userName || "Platform provisioning", ts);
    }
    const plan = await get<{ id: string }>(`SELECT id FROM plans WHERE code = ?`, input.planCode);
    if (plan) {
      await run(`INSERT INTO subscriptions (id, tenant_id, plan_id, status, started_at, renews_at, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, plan.id, "trialing", ts, null, ts);
    }
    await run(
      `INSERT INTO employees (id, tenant_id, branch_id, user_id, code, name, role_title, phone, email, salary_paise, joined_at, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      employeeId, tenantId, branchId, null, "EMP001", input.ownerName, "Owner", input.phone ?? null, input.ownerEmail, 0, ts.slice(0, 10), 1, ts,
    );
  });

  const token = await createInvitation(tenantId, branchId, employeeId, input.ownerEmail, roleId, actor.userId, { ttlHours: inviteTtlHours(), kind: "OWNER" });
  const inv = await latestOwnerInvitation(tenantId);
  await logAudit({
    tenantId,
    branchId,
    userId: actor.userId,
    userName: actor.userName,
    eventType: "ORGANISATION_PROVISIONED",
    entityType: "tenant",
    entityId: tenantId,
    metadata: { businessName: input.businessName, branchName: input.branchName, ownerEmail: input.ownerEmail, serviceModes: input.serviceModes, orderChannels: input.posPreferences.orderChannels, printerWidth: input.posPreferences.printer.width, planCode: input.planCode, menuItemsCreated: (input.initialMenu ?? []).length },
    ip: actor.ip ?? null,
    correlationId: actor.correlationId ?? null,
  });
  const email = await sendOwnerEmail(tenantId, { ...inv, token } as any, actor);
  return {
    tenantId,
    branchId,
    employeeId,
    businessName: input.businessName,
    ownerName: input.ownerName,
    ownerEmail: input.ownerEmail,
    serviceModes: input.serviceModes,
    posPreferences: input.posPreferences,
    menuItemsCreated: (input.initialMenu ?? []).length,
    invitation: {
      id: inv.id,
      expiresAt: inv.expires_at,
      inviteUrl: email.inviteUrl,
      emailConfigured: email.configured,
      emailSent: email.sent,
      emailError: email.sent ? undefined : email.error,
    },
  };
}

export async function resendOwnerInvitation(actor: PlatformActor, tenantId: string): Promise<{ invitation: { id: string; expiresAt: string; inviteUrl: string; emailConfigured: boolean; emailSent: boolean; emailError?: string } }> {
  const tenant = await requirePlatformTenant(tenantId);
  const latest = await latestOwnerInvitation(tenantId);
  if (!latest) fail(404, "No owner invitation exists for this workspace", "NOT_FOUND");
  const employee = await get<any>(`SELECT * FROM employees WHERE id = ? AND tenant_id = ?`, latest.employee_id, tenantId);
  if (!employee) fail(404, "Owner employee record not found", "NOT_FOUND");
  if (employee.user_id) fail(409, "The owner has already activated this workspace", "ALREADY_ACTIVE");
  if (!employee.email) fail(400, "The owner record has no email address", "VALIDATION");
  const roleId = (await get<{ id: string }>(`SELECT id FROM roles WHERE code = 'owner'`))?.id ?? await ownerRoleId();
  await run(`UPDATE employee_invitations SET status = 'REVOKED' WHERE tenant_id = ? AND employee_id = ? AND status = 'PENDING'`, tenantId, employee.id);
  const token = await createInvitation(tenantId, latest.branch_id ?? employee.branch_id, employee.id, employee.email, roleId, actor.userId, { ttlHours: inviteTtlHours(), kind: "OWNER" });
  const inv = await latestOwnerInvitation(tenantId);
  await logAudit({
    tenantId,
    branchId: inv.branch_id ?? null,
    userId: actor.userId,
    userName: actor.userName,
    eventType: "OWNER_INVITATION_RESENT",
    entityType: "employee_invitation",
    entityId: inv.id,
    metadata: { businessName: tenant.name, ownerEmail: employee.email },
    ip: actor.ip ?? null,
    correlationId: actor.correlationId ?? null,
  });
  const email = await sendOwnerEmail(tenantId, { ...inv, token } as any, actor);
  return {
    invitation: {
      id: inv.id,
      expiresAt: inv.expires_at,
      inviteUrl: email.inviteUrl,
      emailConfigured: email.configured,
      emailSent: email.sent,
      emailError: email.sent ? undefined : email.error,
    },
  };
}

export async function revokeOwnerInvitations(actor: PlatformActor, tenantId: string): Promise<{ revoked: number }> {
  const tenant = await requirePlatformTenant(tenantId);
  const ts = now();
  const pending = await latestOwnerInvitation(tenantId);
  const result = await run(
    `UPDATE employee_invitations SET status = 'REVOKED'
      WHERE tenant_id = ? AND status = 'PENDING'
        AND (invite_kind = 'OWNER' OR role_id IN (SELECT id FROM roles WHERE code = 'owner'))`,
    tenantId,
  );
  await logAudit({
    tenantId,
    userId: actor.userId,
    userName: actor.userName,
    eventType: "OWNER_INVITATION_REVOKED",
    entityType: "employee_invitation",
    entityId: pending?.id ?? null,
    metadata: { businessName: tenant.name, revoked: result.changes, at: ts },
    ip: actor.ip ?? null,
    correlationId: actor.correlationId ?? null,
  });
  return { revoked: result.changes };
}

export async function setTenantStatus(actor: PlatformActor, tenantId: string, status: string): Promise<{ status: string }> {
  const tenant = await requirePlatformTenant(tenantId);
  if (!["active", "suspended", "trial"].includes(status)) fail(400, "Status must be active, suspended or trial", "VALIDATION");
  const ts = now();
  await run(`UPDATE tenants SET status = ? WHERE id = ?`, status, tenantId);
  if (status === "suspended") {
    // Cut live sessions immediately; tenant_users checks also block any new authenticated request.
    await run(`UPDATE sessions SET revoked_at = ? WHERE tenant_id = ? AND revoked_at IS NULL`, ts, tenantId);
  }
  await logAudit({
    tenantId,
    userId: actor.userId,
    userName: actor.userName,
    eventType: status === "suspended" ? "TENANT_SUSPENDED" : status === "active" ? "TENANT_ACTIVATED" : "TENANT_ONBOARDING_REOPENED",
    entityType: "tenant",
    entityId: tenantId,
    metadata: { businessName: tenant.name, from: tenant.status, to: status },
    ip: actor.ip ?? null,
    correlationId: actor.correlationId ?? null,
  });
  return { status };
}

export async function completeTenantOnboarding(actor: PlatformActor, tenantId: string): Promise<{ status: string; onboardingComplete: boolean }> {
  const tenant = await requirePlatformTenant(tenantId);
  const ts = now();
  const nextStatus = tenant.status === "trial" ? "active" : tenant.status;
  await run(`UPDATE business_profiles SET onboarding_complete = 1, updated_at = ? WHERE tenant_id = ?`, ts, tenantId);
  if (nextStatus !== tenant.status) await run(`UPDATE tenants SET status = ? WHERE id = ?`, nextStatus, tenantId);
  await logAudit({
    tenantId,
    userId: actor.userId,
    userName: actor.userName,
    eventType: "ONBOARDING_MARKED_COMPLETE",
    entityType: "tenant",
    entityId: tenantId,
    metadata: { businessName: tenant.name, status: nextStatus },
    ip: actor.ip ?? null,
    correlationId: actor.correlationId ?? null,
  });
  return { status: nextStatus, onboardingComplete: true };
}

export async function createBranchForTenant(actor: PlatformActor, tenantId: string, body: any): Promise<{ id: string; name: string; code: string }> {
  const tenant = await requirePlatformTenant(tenantId);
  const name = reqStr(body, "name", { min: 2, max: 120 });
  const city = optStr(body, "city", { max: 80 });
  const phone = optStr(body, "phone", { max: 20 });
  const rawCode = optStr(body, "code", { max: 6 }) ?? (name.replace(/[^A-Za-z]/g, "").slice(0, 3) || "BR");
  const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!code) fail(400, "Enter a branch code", "VALIDATION");
  if (await get(`SELECT id FROM branches WHERE tenant_id = ? AND code = ?`, tenantId, code)) fail(409, "A branch with this code already exists", "CODE_TAKEN");
  if (city) {
    const same = await get(`SELECT id FROM branches WHERE tenant_id = ? AND lower(name) = lower(?) AND lower(COALESCE(city,'')) = lower(?)`, tenantId, name, city);
    if (same) fail(409, "This branch already exists", "DUPLICATE");
  }
  const profile = await get<any>(`SELECT invoice_prefix, gstin, state_code FROM business_profiles WHERE tenant_id = ?`, tenantId);
  const id = uid();
  const ts = now();
  await run(
    `INSERT INTO branches (id, tenant_id, name, code, city, phone, gstin, state_code, open_time, close_time, invoice_prefix, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, tenantId, name, code, city, phone, profile?.gstin ?? null, profile?.state_code ?? null, "10:00", "23:00", profile?.invoice_prefix ?? "INV", 1, ts,
  );
  await run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, uid(), tenantId, id, "Main Hall", 1);
  await logAudit({
    tenantId,
    branchId: id,
    userId: actor.userId,
    userName: actor.userName,
    eventType: "BRANCH_CREATED_BY_PLATFORM",
    entityType: "branch",
    entityId: id,
    metadata: { businessName: tenant.name, name, code, city },
    ip: actor.ip ?? null,
    correlationId: actor.correlationId ?? null,
  });
  return { id, name, code };
}

export async function updateTenantSettings(actor: PlatformActor, tenantId: string, body: any): Promise<{ serviceModes: ServiceMode[]; posPreferences: PosPreferences }> {
  const tenant = await requirePlatformTenant(tenantId);
  const profile = await get<any>(`SELECT service_modes_json, pos_preferences_json FROM business_profiles WHERE tenant_id = ?`, tenantId);
  if (!profile) fail(404, "Business profile not found", "NOT_FOUND");
  let next = serviceModesFromJson(profile.service_modes_json);
  let prefs = posPreferencesFromJson(profile.pos_preferences_json, profile.service_modes_json);
  let changed = false;
  if (body.serviceModes !== undefined) {
    if (Array.isArray(body.serviceModes) && body.serviceModes.some((m: unknown) => String(m).toUpperCase() === "QR")) {
      fail(400, "Guest QR self-ordering is not available yet. Choose table service or counter service.", "VALIDATION");
    }
    const modes = parseServiceModes(body.serviceModes);
    if (!modes.length) fail(400, "Choose at least one service mode: table service or counter service", "VALIDATION");
    next = modes;
    prefs = { ...prefs, orderChannels: channelsForServiceModes(modes) };
    changed = true;
  }
  if (body.posPreferences !== undefined) {
    prefs = normalizePosPreferences(body.posPreferences, prefs);
    next = serviceModesForPreferences(prefs);
    changed = true;
  }
  if (changed) {
    await run(
      `UPDATE business_profiles SET service_modes_json = ?, pos_preferences_json = ?, updated_at = ? WHERE tenant_id = ?`,
      JSON.stringify(next), JSON.stringify(prefs), now(), tenantId,
    );
  }
  await logAudit({
    tenantId,
    userId: actor.userId,
    userName: actor.userName,
    eventType: "TENANT_SETTINGS_UPDATED_BY_PLATFORM",
    entityType: "tenant",
    entityId: tenantId,
    metadata: { businessName: tenant.name, serviceModes: next, orderChannels: prefs.orderChannels, printerWidth: prefs.printer.width },
    ip: actor.ip ?? null,
    correlationId: actor.correlationId ?? null,
  });
  return { serviceModes: next, posPreferences: prefs };
}

export async function listPlatformTenants(): Promise<any> {
  const rows = await all<any>(
    `SELECT t.id, t.name, t.slug, t.status, t.is_demo, t.created_at,
            bp.trade_name, bp.onboarding_complete, bp.service_modes_json, bp.pos_preferences_json, bp.gstin, bp.city, bp.phone, bp.email AS business_email,
            (SELECT COUNT(*) FROM branches b WHERE b.tenant_id = t.id) AS branches,
            (SELECT COUNT(*) FROM employees e WHERE e.tenant_id = t.id AND e.is_active = 1) AS employees,
            (SELECT COUNT(*) FROM invoices i WHERE i.tenant_id = t.id AND i.status != 'CANCELLED') AS invoices,
            (SELECT COALESCE(SUM(i.total_paise), 0) FROM invoices i WHERE i.tenant_id = t.id AND i.status != 'CANCELLED') AS gmv_paise,
            (SELECT p.name FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS plan_name,
            (SELECT i.status FROM employee_invitations i WHERE i.tenant_id = t.id AND (i.invite_kind = 'OWNER' OR i.role_id IN (SELECT id FROM roles WHERE code = 'owner')) ORDER BY i.created_at DESC LIMIT 1) AS owner_invite_status,
            (SELECT i.expires_at FROM employee_invitations i WHERE i.tenant_id = t.id AND (i.invite_kind = 'OWNER' OR i.role_id IN (SELECT id FROM roles WHERE code = 'owner')) ORDER BY i.created_at DESC LIMIT 1) AS owner_invite_expires_at,
            (SELECT i.email FROM employee_invitations i WHERE i.tenant_id = t.id AND (i.invite_kind = 'OWNER' OR i.role_id IN (SELECT id FROM roles WHERE code = 'owner')) ORDER BY i.created_at DESC LIMIT 1) AS owner_email,
            (SELECT u.email FROM users u JOIN tenant_users tu ON tu.user_id = u.id AND tu.tenant_id = t.id JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = t.id WHERE ur.role_id IN (SELECT id FROM roles WHERE code = 'owner') LIMIT 1) AS owner_active_email
       FROM tenants t LEFT JOIN business_profiles bp ON bp.tenant_id = t.id
      WHERE t.slug != 'karobix-platform' ORDER BY t.created_at DESC`,
  );
  return rows.map((t) => ({
    ...t,
    onboarding_complete: !!t.onboarding_complete,
    is_demo: !!t.is_demo,
    serviceModes: serviceModesFromJson(t.service_modes_json),
    posPreferences: posPreferencesFromJson(t.pos_preferences_json, t.service_modes_json),
    owner_email: t.owner_active_email ?? t.owner_email ?? null,
    owner_activated: !!t.owner_active_email,
  }));
}

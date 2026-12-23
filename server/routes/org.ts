import { Hono } from "hono";
import { all, get, run, tx } from "../db";
import { audit, logAudit, notify } from "../lib/audit";
import { actorFrom, authed, perm, requireBranch, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail, isEmail, isValidGstin, now, optStr, reqBool, reqInt, reqStr, uid } from "../lib/util";
import { mePayload } from "./auth";

const orgRoutes = new Hono<AppEnv>();

function validGstinOrNull(v: string | null): string | null {
  if (!v) return null;
  const g = v.toUpperCase();
  if (!isValidGstin(g)) fail(400, "GSTIN must be a valid 15-character GST number (e.g. 36AABCD1234F1Z5)", "VALIDATION");
  return g;
}

// ---------- Onboarding: create the first organisation for a signed-in user ----------
orgRoutes.post("/api/onboarding", authed, async (c) => {
  const auth = c.get("auth")!;
  if (auth.tenantId) fail(409, "Your account already belongs to an organisation", "TENANT_EXISTS");
  const body = await c.req.json().catch(() => ({}));
  const businessName = reqStr(body, "businessName", { min: 2, max: 120 });
  const legalName = optStr(body, "legalName", { max: 160 }) ?? businessName;
  const category = optStr(body, "category", { max: 40 }) ?? "restaurant";
  const gstin = validGstinOrNull(optStr(body, "gstin", { max: 20 }));
  const pan = optStr(body, "pan", { max: 12 })?.toUpperCase() ?? null;
  const addressLine1 = reqStr(body, "addressLine1", { max: 200 });
  const city = reqStr(body, "city", { max: 80 });
  const state = reqStr(body, "state", { max: 80 });
  const stateCode = optStr(body, "stateCode", { max: 2 });
  const pincode = reqStr(body, "pincode", { max: 10 });
  const phone = optStr(body, "phone", { max: 20 });
  const email = optStr(body, "email", { max: 120 });
  if (email && !isEmail(email)) fail(400, "Enter a valid business email", "VALIDATION");
  const currency = (optStr(body, "currency", { max: 3 }) ?? "INR").toUpperCase();
  const timezone = optStr(body, "timezone", { max: 60 }) ?? "Asia/Kolkata";
  const branchName = reqStr(body, "branchName", { max: 120 });
  const branchCity = optStr(body, "branchCity", { max: 80 }) ?? city;
  const branchCodeRaw = optStr(body, "branchCode", { max: 6 });
  const branchCode = ((branchCodeRaw ?? branchName.replace(/[^A-Za-z]/g, "").slice(0, 3)) || "BR1").toUpperCase().replace(/[^A-Z0-9]/g, "") || "BR1";
  const invoicePrefix = (optStr(body, "invoicePrefix", { max: 8 }) ?? "INV").toUpperCase().replace(/[^A-Z0-9]/g, "") || "INV";
  const taxRateBps = reqInt(body, "taxRateBps", { min: 0, max: 5000, default: 500 });
  const taxName = optStr(body, "taxName", { max: 40 }) ?? `GST ${(taxRateBps / 100).toFixed(taxRateBps % 100 === 0 ? 0 : 2)}%`;
  const serviceChargeEnabled = reqBool(body.serviceChargeEnabled);
  const serviceChargeBps = reqInt(body, "serviceChargeBps", { min: 0, max: 2000, default: 0 });
  const loyaltyEnabled = reqBool(body.loyaltyEnabled);
  const openTime = optStr(body, "openTime", { max: 5 }) ?? "10:00";
  const closeTime = optStr(body, "closeTime", { max: 5 }) ?? "23:00";

  const result = tx(() => {
    const ts = now();
    const tenantId = uid();
    let slug = businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "business";
    if (get(`SELECT id FROM tenants WHERE slug = ?`, slug)) slug = `${slug}-${Math.floor(Math.random() * 9000 + 1000)}`;
    run(`INSERT INTO tenants (id, slug, name, status, is_demo, created_at) VALUES (?,?,?,?,?,?)`, tenantId, slug, businessName, "trial", 0, ts);
    run(
      `INSERT INTO business_profiles (id, tenant_id, legal_name, trade_name, gstin, pan, category, currency, currency_symbol, timezone, country, state_code, address_line1, city, state, pincode, phone, email, invoice_prefix, invoice_next_seq, service_charge_enabled, service_charge_bps, loyalty_enabled, loyalty_points_per_100_paise, loyalty_point_value_paise, payment_methods_json, onboarding_complete, updated_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid(), tenantId, legalName, businessName, gstin, pan, category, currency, currency === "INR" ? "₹" : currency, timezone, "India", stateCode, addressLine1, city, state, pincode, phone, email,
      invoicePrefix, 1, serviceChargeEnabled ? 1 : 0, serviceChargeEnabled ? serviceChargeBps : 0, loyaltyEnabled ? 1 : 0, loyaltyEnabled ? 5 : 0, loyaltyEnabled ? 100 : 0,
      JSON.stringify(["CASH", "UPI", "CARD"]), 1, ts, ts,
    );
    const branchId = uid();
    run(
      `INSERT INTO branches (id, tenant_id, name, code, address, city, phone, gstin, state_code, open_time, close_time, invoice_prefix, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      branchId, tenantId, branchName, branchCode, `${addressLine1}, ${city}`, branchCity, phone, gstin, stateCode, openTime, closeTime, invoicePrefix, 1, ts,
    );
    for (const [code, name, order] of [["MAIN", "Main Kitchen", 1], ["BEV", "Beverages", 2], ["DES", "Desserts", 3], ["BAKE", "Bakery", 4]] as [string, string, number][]) {
      run(`INSERT INTO kitchen_stations (id, tenant_id, name, code, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, name, code, order, 1, ts);
    }
    run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, uid(), tenantId, branchId, "Main Hall", 1);
    run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, taxName, taxRateBps, 1, 1);
    if (taxRateBps !== 500) run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 5%", 500, 0, 1);
    if (taxRateBps !== 1200) run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 12%", 1200, 0, 1);
    if (taxRateBps !== 1800) run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 18%", 1800, 0, 1);

    run(`INSERT INTO tenant_users (id, tenant_id, user_id, status, created_at) VALUES (?,?,?,?,?)`, uid(), tenantId, auth.user.id, "active", ts);
    const userRoleId = uid();
    run(`INSERT INTO user_roles (id, tenant_id, user_id, role_id, branch_id, created_at) VALUES (?,?,?,?,?,?)`, userRoleId, tenantId, auth.user.id, "role_owner", null, ts);
    const ownerEmployeeId = uid();
    run(
      `INSERT INTO employees (id, tenant_id, branch_id, user_id, code, name, role_title, email, joined_at, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ownerEmployeeId, tenantId, branchId, auth.user.id, "EMP001", auth.user.name, "Owner", auth.user.email, ts.slice(0, 10), 1, ts,
    );
    const plan = get<any>(`SELECT id FROM plans WHERE code = 'starter'`) ?? get<any>(`SELECT id FROM plans LIMIT 1`);
    if (plan) run(`INSERT INTO subscriptions (id, tenant_id, plan_id, status, started_at, renews_at, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, plan.id, "trialing", ts, new Date(Date.now() + 30 * 86400000).toISOString(), ts);
    run(`INSERT INTO devices (id, tenant_id, branch_id, name, device_type, code, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, branchId, "Billing Counter POS-1", "POS", `POS-${Math.floor(Math.random() * 9000 + 1000)}`, ts);
    run(`INSERT INTO notifications (id, tenant_id, branch_id, title, body, type, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, branchId, `Welcome to KAROBIX, ${businessName}!`, "Add your menu, set up tables and invite your team to get started.", "success", ts);
    // Link the current session to the new tenant as owner.
    run(`UPDATE sessions SET tenant_id = ?, user_role_id = ?, active_branch_id = NULL WHERE id = ?`, tenantId, userRoleId, auth.sessionId);
    logAudit({ tenantId, branchId, userId: auth.user.id, userName: auth.user.name, eventType: "ORGANISATION_CREATED", entityType: "tenant", entityId: tenantId, metadata: { businessName, branchName, branchCode, category, taxRateBps }, correlationId: c.get("correlationId") });
    return { tenantId, branchId };
  });
  // Reload auth for this request from the session.
  const { loadAuthFromToken } = await import("../lib/auth");
  const { getCookie } = await import("hono/cookie");
  const next = loadAuthFromToken(getCookie(c, "onepos_session"));
  return c.json({ ok: true, ...mePayload(next!) }, 201);
});

// ---------- Organisation profile & settings ----------
orgRoutes.get("/api/organisation", perm("settings.view"), (c) => {
  const auth = c.get("auth")!;
  const profile = get<any>(`SELECT * FROM business_profiles WHERE tenant_id = ?`, auth.tenantId);
  if (profile) {
    profile.service_charge_enabled = !!profile.service_charge_enabled;
    profile.loyalty_enabled = !!profile.loyalty_enabled;
    profile.tax_inclusive = !!profile.tax_inclusive;
    profile.payment_methods = JSON.parse(profile.payment_methods_json || '["CASH","UPI","CARD"]');
  }
  const tenant = get<any>(`SELECT id, slug, name, status, is_demo, created_at FROM tenants WHERE id = ?`, auth.tenantId);
  const subscription = get<any>(
    `SELECT s.id, s.status, s.started_at, s.renews_at, p.code AS plan_code, p.name AS plan_name, p.price_paise, p.max_branches, p.max_employees, p.features_json
       FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = ? ORDER BY s.created_at DESC LIMIT 1`,
    auth.tenantId,
  );
  if (subscription) subscription.features = JSON.parse(subscription.features_json || "{}");
  const taxComponents = all<any>(`SELECT * FROM tax_components WHERE tenant_id = ? ORDER BY is_default DESC, rate_bps`, auth.tenantId);
  const plans = all<any>(`SELECT * FROM plans ORDER BY price_paise`).map((p) => ({ ...p, features: JSON.parse(p.features_json || "{}") }));
  const branches = all<any>(
    `SELECT b.*, (SELECT COUNT(*) FROM employees e WHERE e.branch_id = b.id AND e.is_active = 1) AS employee_count,
            (SELECT COUNT(*) FROM tables t WHERE t.branch_id = b.id AND t.is_active = 1) AS table_count
       FROM branches b WHERE b.tenant_id = ? ORDER BY b.created_at`,
    auth.tenantId,
  );
  return c.json({ ok: true, tenant, profile, subscription, taxComponents, plans, branches, demoMode: process.env.DEMO_MODE !== "false" });
});

orgRoutes.put("/api/organisation", perm("settings.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const current = get<any>(`SELECT * FROM business_profiles WHERE tenant_id = ?`, auth.tenantId);
  if (!current) fail(404, "Business profile not found", "NOT_FOUND");
  const tradeName = optStr(body, "trade_name", { max: 160 }) ?? current.trade_name;
  const legalName = optStr(body, "legal_name", { max: 160 }) ?? current.legal_name;
  const gstin = body.gstin !== undefined ? validGstinOrNull(optStr(body, "gstin", { max: 20 })) : current.gstin;
  const scBps = reqInt(body, "service_charge_bps", { min: 0, max: 2000, default: current.service_charge_bps });
  const loyaltyRate = reqInt(body, "loyalty_points_per_100_paise", { min: 0, max: 1000, default: current.loyalty_points_per_100_paise });
  const loyaltyValue = reqInt(body, "loyalty_point_value_paise", { min: 0, max: 100000, default: current.loyalty_point_value_paise });
  let methods: string[] = JSON.parse(current.payment_methods_json || '["CASH","UPI","CARD"]');
  if (Array.isArray(body.payment_methods_json)) {
    methods = body.payment_methods_json.filter((m: unknown) => ["CASH", "UPI", "CARD", "OTHER"].includes(String(m)));
    if (!methods.length) fail(400, "Enable at least one payment method", "VALIDATION");
  }
  const prefix = (optStr(body, "invoice_prefix", { max: 8 }) ?? current.invoice_prefix).toUpperCase().replace(/[^A-Z0-9]/g, "") || current.invoice_prefix;
  run(
    `UPDATE business_profiles SET legal_name = ?, trade_name = ?, gstin = ?, pan = ?, category = ?, currency = ?, currency_symbol = ?, timezone = ?, state_code = ?, address_line1 = ?, address_line2 = ?, city = ?, state = ?, pincode = ?, phone = ?, email = ?, invoice_prefix = ?, tax_inclusive = ?, service_charge_enabled = ?, service_charge_bps = ?, loyalty_enabled = ?, loyalty_points_per_100_paise = ?, loyalty_point_value_paise = ?, payment_methods_json = ?, updated_at = ? WHERE tenant_id = ?`,
    legalName, tradeName, gstin, optStr(body, "pan", { max: 12 })?.toUpperCase() ?? current.pan, optStr(body, "category", { max: 40 }) ?? current.category,
    (optStr(body, "currency", { max: 3 }) ?? current.currency).toUpperCase(), current.currency_symbol, optStr(body, "timezone", { max: 60 }) ?? current.timezone,
    optStr(body, "state_code", { max: 2 }) ?? current.state_code, optStr(body, "address_line1", { max: 200 }) ?? current.address_line1, optStr(body, "address_line2", { max: 200 }) ?? current.address_line2,
    optStr(body, "city", { max: 80 }) ?? current.city, optStr(body, "state", { max: 80 }) ?? current.state, optStr(body, "pincode", { max: 10 }) ?? current.pincode,
    optStr(body, "phone", { max: 20 }) ?? current.phone, optStr(body, "email", { max: 120 }) ?? current.email, prefix, reqBool(body.tax_inclusive) ? 1 : 0,
    reqBool(body.service_charge_enabled) ? 1 : 0, scBps, reqBool(body.loyalty_enabled) ? 1 : 0, loyaltyRate, loyaltyValue, JSON.stringify(methods), now(), auth.tenantId,
  );
  if (tradeName !== current.trade_name) run(`UPDATE tenants SET name = ? WHERE id = ?`, tradeName, auth.tenantId);
  audit(c, "SETTINGS_UPDATED", "business_profile", current.id, { tradeName, gstin, serviceCharge: reqBool(body.service_charge_enabled), loyalty: reqBool(body.loyalty_enabled), paymentMethods: methods });
  return c.json({ ok: true });
});

// ---------- Tax components ----------
orgRoutes.get("/api/tax-components", perm("settings.view", "menu.view"), (c) => {
  const auth = c.get("auth")!;
  return c.json({ ok: true, items: all(`SELECT * FROM tax_components WHERE tenant_id = ? ORDER BY is_default DESC, rate_bps`, auth.tenantId) });
});

orgRoutes.post("/api/tax-components", perm("settings.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { max: 60 });
  const rateBps = reqInt(body, "rateBps", { min: 0, max: 5000 });
  const isDefault = reqBool(body.isDefault);
  if (isDefault) run(`UPDATE tax_components SET is_default = 0 WHERE tenant_id = ?`, auth.tenantId);
  const id = uid();
  run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, id, auth.tenantId, name, rateBps, isDefault ? 1 : 0, 1);
  audit(c, "TAX_COMPONENT_CREATED", "tax_component", id, { name, rateBps });
  return c.json({ ok: true, id }, 201);
});

orgRoutes.put("/api/tax-components/:id", perm("settings.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = get<any>(`SELECT * FROM tax_components WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Tax component not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const name = optStr(body, "name", { max: 60 }) ?? row.name;
  const rateBps = reqInt(body, "rateBps", { min: 0, max: 5000, default: row.rate_bps });
  const isDefault = body.isDefault !== undefined ? reqBool(body.isDefault) : !!row.is_default;
  if (isDefault) run(`UPDATE tax_components SET is_default = 0 WHERE tenant_id = ? AND id != ?`, auth.tenantId, id);
  run(`UPDATE tax_components SET name = ?, rate_bps = ?, is_default = ?, is_active = ? WHERE id = ?`, name, rateBps, isDefault ? 1 : 0, body.isActive !== undefined ? (reqBool(body.isActive) ? 1 : 0) : row.is_active, id);
  audit(c, "TAX_COMPONENT_UPDATED", "tax_component", id, { name, rateBps });
  return c.json({ ok: true });
});

// ---------- Branches ----------
orgRoutes.get("/api/branches", perm("branches.view", "settings.view"), (c) => {
  const auth = c.get("auth")!;
  const rows = all<any>(
    `SELECT b.*,
            (SELECT COUNT(*) FROM employees e WHERE e.branch_id = b.id AND e.is_active = 1) AS employee_count,
            (SELECT COUNT(*) FROM tables t WHERE t.branch_id = b.id AND t.is_active = 1) AS table_count,
            (SELECT COUNT(*) FROM invoices i WHERE i.branch_id = b.id AND i.status != 'CANCELLED') AS invoice_count,
            (SELECT COALESCE(SUM(i.total_paise), 0) FROM invoices i WHERE i.branch_id = b.id AND i.status != 'CANCELLED') AS revenue_paise
       FROM branches b WHERE b.tenant_id = ? ORDER BY b.created_at`,
    auth.tenantId,
  );
  return c.json({ ok: true, items: rows });
});

orgRoutes.post("/api/branches", perm("branches.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { min: 2, max: 120 });
  let code = ((optStr(body, "code", { max: 8 }) ?? name.replace(/[^A-Za-z]/g, "").slice(0, 3)) || "BR").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length < 2) fail(400, "Branch code must be at least 2 characters", "VALIDATION");
  if (get(`SELECT id FROM branches WHERE tenant_id = ? AND code = ?`, auth.tenantId, code)) fail(409, `Branch code ${code} is already in use`, "CODE_TAKEN");
  const gstin = validGstinOrNull(optStr(body, "gstin", { max: 20 }));
  const id = uid();
  const ts = now();
  run(
    `INSERT INTO branches (id, tenant_id, name, code, address, city, phone, gstin, state_code, open_time, close_time, invoice_prefix, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, auth.tenantId, name, code, optStr(body, "address", { max: 240 }), optStr(body, "city", { max: 80 }), optStr(body, "phone", { max: 20 }), gstin, optStr(body, "stateCode", { max: 2 }),
    optStr(body, "openTime", { max: 5 }) ?? "10:00", optStr(body, "closeTime", { max: 5 }) ?? "23:00", (optStr(body, "invoicePrefix", { max: 8 }) ?? "INV").toUpperCase().replace(/[^A-Z0-9]/g, "") || "INV", 1, ts,
  );
  run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, uid(), auth.tenantId, id, "Main Hall", 1);
  run(`INSERT INTO devices (id, tenant_id, branch_id, name, device_type, code, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), auth.tenantId, id, "Billing Counter POS", "POS", `POS-${code}-${Math.floor(Math.random() * 900 + 100)}`, ts);
  audit(c, "BRANCH_CREATED", "branch", id, { name, code }, id);
  return c.json({ ok: true, id }, 201);
});

orgRoutes.put("/api/branches/:id", perm("branches.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = get<any>(`SELECT * FROM branches WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Branch not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const gstin = body.gstin !== undefined ? validGstinOrNull(optStr(body, "gstin", { max: 20 })) : row.gstin;
  run(
    `UPDATE branches SET name = ?, address = ?, city = ?, phone = ?, gstin = ?, state_code = ?, open_time = ?, close_time = ?, invoice_prefix = ?, is_active = ? WHERE id = ?`,
    optStr(body, "name", { max: 120 }) ?? row.name, optStr(body, "address", { max: 240 }) ?? row.address, optStr(body, "city", { max: 80 }) ?? row.city,
    optStr(body, "phone", { max: 20 }) ?? row.phone, gstin, optStr(body, "stateCode", { max: 2 }) ?? row.state_code,
    optStr(body, "openTime", { max: 5 }) ?? row.open_time, optStr(body, "closeTime", { max: 5 }) ?? row.close_time,
    (optStr(body, "invoicePrefix", { max: 8 }) ?? row.invoice_prefix ?? "INV").toUpperCase(), body.isActive !== undefined ? (reqBool(body.isActive) ? 1 : 0) : row.is_active, id,
  );
  audit(c, "BRANCH_UPDATED", "branch", id, { name: optStr(body, "name") ?? row.name }, id);
  return c.json({ ok: true });
});

// ---------- Devices ----------
orgRoutes.get("/api/devices", perm("branches.view"), (c) => {
  const auth = c.get("auth")!;
  const branchId = resolveBranchFilter(auth, c.req.query("branchId"));
  return c.json({
    ok: true,
    items: all(
      `SELECT d.*, b.name AS branch_name FROM devices d JOIN branches b ON b.id = d.branch_id
        WHERE d.tenant_id = ? AND (? IS NULL OR d.branch_id = ?) ORDER BY d.created_at DESC`,
      auth.tenantId, branchId, branchId,
    ),
  });
});

orgRoutes.post("/api/devices", perm("branches.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const branchId = requireBranch(auth, body.branchId);
  const name = reqStr(body, "name", { max: 80 });
  const deviceType = ["POS", "KITCHEN", "WAITER_APP", "TABLET"].includes(String(body.deviceType)) ? String(body.deviceType) : "POS";
  const code = optStr(body, "code", { max: 40 }) ?? `${deviceType}-${Math.floor(Math.random() * 9000 + 1000)}`;
  if (get(`SELECT id FROM devices WHERE tenant_id = ? AND code = ?`, auth.tenantId, code)) fail(409, "A device with this code already exists", "CODE_TAKEN");
  const id = uid();
  run(`INSERT INTO devices (id, tenant_id, branch_id, name, device_type, code, created_at) VALUES (?,?,?,?,?,?,?)`, id, auth.tenantId, branchId, name, deviceType, code, now());
  audit(c, "DEVICE_REGISTERED", "device", id, { name, deviceType, code }, branchId);
  return c.json({ ok: true, id }, 201);
});

orgRoutes.delete("/api/devices/:id", perm("branches.manage"), (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = get<any>(`SELECT * FROM devices WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Device not found", "NOT_FOUND");
  run(`DELETE FROM devices WHERE id = ?`, id);
  audit(c, "DEVICE_REMOVED", "device", id, { name: row.name, code: row.code }, row.branch_id);
  return c.json({ ok: true });
});

// ---------- Platform overview (platform administrators only) ----------
orgRoutes.get("/api/platform/overview", authed, (c) => {
  const auth = c.get("auth")!;
  if (!auth.isPlatformAdmin) fail(403, "Platform administrator access required", "FORBIDDEN");
  const tenants = all<any>(
    `SELECT t.id, t.name, t.slug, t.status, t.is_demo, t.created_at,
            (SELECT COUNT(*) FROM branches b WHERE b.tenant_id = t.id) AS branches,
            (SELECT COUNT(*) FROM employees e WHERE e.tenant_id = t.id AND e.is_active = 1) AS employees,
            (SELECT COUNT(*) FROM invoices i WHERE i.tenant_id = t.id AND i.status != 'CANCELLED') AS invoices,
            (SELECT COALESCE(SUM(i.total_paise), 0) FROM invoices i WHERE i.tenant_id = t.id AND i.status != 'CANCELLED') AS gmv_paise,
            (SELECT p.name FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS plan_name
       FROM tenants t ORDER BY t.created_at DESC`,
  );
  return c.json({ ok: true, tenants, totals: { tenants: tenants.length, branches: tenants.reduce((s, t) => s + t.branches, 0), invoices: tenants.reduce((s, t) => s + t.invoices, 0), gmvPaise: tenants.reduce((s, t) => s + t.gmv_paise, 0) } });
});

export default orgRoutes;

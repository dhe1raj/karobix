import { get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import { fail, isEmail, isValidGstin, now, optStr, reqBool, reqInt, reqStr, uid } from "../lib/util";

export interface OrgClient {
  id: string;
  name: string;
  email: string;
}

export interface OrgActor {
  userId: string | null;
  userName: string | null;
  correlationId?: string | null;
}

/**
 * Validate the onboarding payload and create the organisation, first branch, owner role and defaults.
 * Used by self-service onboarding (POST /api/onboarding) and by an authorised KAROBIX Implementation Specialist.
 * Throws HttpError on validation errors.
 */
export async function createOrganisationForUser(client: OrgClient, body: any, actor?: OrgActor): Promise<{ tenantId: string; branchId: string; userRoleId: string }> {
  return await tx(async () => {
    const businessName = reqStr(body, "businessName", { min: 2, max: 120 });
    const legalName = optStr(body, "legalName", { max: 160 }) ?? businessName;
    const category = optStr(body, "category", { max: 40 }) ?? "restaurant";
    const gstinRaw = optStr(body, "gstin", { max: 20 });
    let gstin: string | null = null;
    if (gstinRaw) {
      const g = gstinRaw.toUpperCase();
      if (!isValidGstin(g)) fail(400, "GSTIN must be a valid 15-character GST number (e.g. 36AABCD1234F1Z5)", "VALIDATION");
      gstin = g;
    }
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

    const ts = now();
    const tenantId = uid();
    let slug = businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "business";
    if (await get(`SELECT id FROM tenants WHERE slug = ?`, slug)) slug = `${slug}-${Math.floor(Math.random() * 9000 + 1000)}`;
    await run(`INSERT INTO tenants (id, slug, name, status, is_demo, created_at) VALUES (?,?,?,?,?,?)`, tenantId, slug, businessName, "trial", 0, ts);
    await run(
      `INSERT INTO business_profiles (id, tenant_id, legal_name, trade_name, gstin, pan, category, currency, currency_symbol, timezone, country, state_code, address_line1, city, state, pincode, phone, email, invoice_prefix, invoice_next_seq, service_charge_enabled, service_charge_bps, loyalty_enabled, loyalty_points_per_100_paise, loyalty_point_value_paise, payment_methods_json, onboarding_complete, updated_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid(), tenantId, legalName, businessName, gstin, pan, category, currency, currency === "INR" ? "₹" : currency, timezone, "India", stateCode, addressLine1, city, state, pincode, phone, email,
      invoicePrefix, 1, serviceChargeEnabled ? 1 : 0, serviceChargeEnabled ? serviceChargeBps : 0, loyaltyEnabled ? 1 : 0, loyaltyEnabled ? 5 : 0, loyaltyEnabled ? 100 : 0,
      JSON.stringify(["CASH", "UPI", "CARD"]), 1, ts, ts,
    );
    const branchId = uid();
    await run(
      `INSERT INTO branches (id, tenant_id, name, code, address, city, phone, gstin, state_code, open_time, close_time, invoice_prefix, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      branchId, tenantId, branchName, branchCode, `${addressLine1}, ${city}`, branchCity, phone, gstin, stateCode, openTime, closeTime, invoicePrefix, 1, ts,
    );
    for (const [code, name, order] of [["MAIN", "Main Kitchen", 1], ["BEV", "Beverages", 2], ["DES", "Desserts", 3], ["BAKE", "Bakery", 4]] as [string, string, number][]) {
      await run(`INSERT INTO kitchen_stations (id, tenant_id, name, code, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, name, code, order, 1, ts);
    }
    await run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, uid(), tenantId, branchId, "Main Hall", 1);
    await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, taxName, taxRateBps, 1, 1);
    if (taxRateBps !== 500) await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 5%", 500, 0, 1);
    if (taxRateBps !== 1200) await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 12%", 1200, 0, 1);
    if (taxRateBps !== 1800) await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, "GST 18%", 1800, 0, 1);

    await run(`INSERT INTO tenant_users (id, tenant_id, user_id, status, created_at) VALUES (?,?,?,?,?)`, uid(), tenantId, client.id, "active", ts);
    const userRoleId = uid();
    await run(`INSERT INTO user_roles (id, tenant_id, user_id, role_id, branch_id, created_at) VALUES (?,?,?,?,?,?)`, userRoleId, tenantId, client.id, "role_owner", null, ts);
    const ownerEmployeeId = uid();
    await run(
      `INSERT INTO employees (id, tenant_id, branch_id, user_id, code, name, role_title, email, joined_at, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ownerEmployeeId, tenantId, branchId, client.id, "EMP001", client.name, "Owner", client.email, ts.slice(0, 10), 1, ts,
    );
    const plan = (await get<any>(`SELECT id FROM plans WHERE code = 'starter'`)) ?? (await get<any>(`SELECT id FROM plans LIMIT 1`));
    if (plan) await run(`INSERT INTO subscriptions (id, tenant_id, plan_id, status, started_at, renews_at, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, plan.id, "trialing", ts, new Date(Date.now() + 30 * 86400000).toISOString(), ts);
    await run(`INSERT INTO devices (id, tenant_id, branch_id, name, device_type, code, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, branchId, "Billing Counter POS-1", "POS", `POS-${Math.floor(Math.random() * 9000 + 1000)}`, ts);
    await run(`INSERT INTO notifications (id, tenant_id, branch_id, title, body, type, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, branchId, `Welcome to KAROBIX, ${businessName}!`, "Add your menu, set up tables and invite your team to get started.", "success", ts);
    await logAudit({
      tenantId, branchId, userId: actor?.userId ?? client.id, userName: actor?.userName ?? client.name,
      eventType: "ORGANISATION_CREATED", entityType: "tenant", entityId: tenantId,
      metadata: { businessName, branchName, branchCode, category, taxRateBps, onBehalfOf: client.id }, correlationId: actor?.correlationId ?? null,
    });
    return { tenantId, branchId, userRoleId };
  });
}

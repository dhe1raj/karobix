import { Hono } from "hono";
import { all, get, run } from "../db";
import { audit } from "../lib/audit";
import { perm, type AppEnv } from "../lib/auth";
import { fail, isEmail, now, optStr, reqBool, reqInt, reqStr, uid } from "../lib/util";

const customerRoutes = new Hono<AppEnv>();

export function customerSegment(c: any): "VIP" | "Regular" | "New" | "Inactive" {
  const last = c.last_visit_at ? new Date(c.last_visit_at).getTime() : 0;
  const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
  if (days !== null && days > 60) return "Inactive";
  if (c.total_spend_paise >= 500000 || (c.tags || "").toLowerCase().includes("vip")) return "VIP";
  if (c.visit_count >= 2) return "Regular";
  return "New";
}

function validatePhone(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length < 10 || digits.length > 15) fail(400, "Enter a valid phone number (10 to 15 digits)", "VALIDATION");
  return raw.trim();
}

customerRoutes.get("/api/customers", perm("customers.view", "orders.view"), async (c) => {
  const auth = c.get("auth")!;
  const q = (c.req.query("q") ?? "").trim();
  const segment = (c.req.query("segment") ?? "").toUpperCase();
  const consentOnly = c.req.query("consent") === "1";
  const where = ["tenant_id = ?"];
  const params: any[] = [auth.tenantId];
  if (q) {
    where.push("(name LIKE ? OR phone LIKE ? OR email LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (consentOnly) where.push("marketing_consent = 1");
  const rows = (await all<any>(`SELECT * FROM customers WHERE ${where.join(" AND ")} ORDER BY last_visit_at DESC NULLS LAST, created_at DESC LIMIT 1000`, ...params)).map((c2) => ({
    ...c2,
    marketing_consent: !!c2.marketing_consent,
    segment: customerSegment(c2),
  }));
  const filtered = segment ? rows.filter((r) => r.segment === segment) : rows;
  const allCounts = { VIP: 0, Regular: 0, New: 0, Inactive: 0 } as Record<string, number>;
  // Segment counts use the search/consent filter, not the segment filter itself.
  const baseRows = await all<any>(`SELECT total_spend_paise, visit_count, last_visit_at, tags FROM customers WHERE ${where.join(" AND ")}`, ...params);
  for (const r of baseRows) allCounts[customerSegment(r)]++;
  return c.json({
    ok: true, items: filtered.slice(0, 500), total: filtered.length,
    summary: { total: baseRows.length, segments: allCounts, withConsent: baseRows.length ? rows.filter((r) => r.marketing_consent).length : 0 },
  });
});

customerRoutes.get("/api/customers/:id", perm("customers.view", "orders.view"), async (c) => {
  const auth = c.get("auth")!;
  const customer = await get<any>(`SELECT * FROM customers WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!customer) fail(404, "Customer not found", "NOT_FOUND");
  const branchId = auth.roleScope === "branch" ? auth.branchId : null;
  const visits = await all<any>(
    `SELECT v.*, b.name AS branch_name, i.invoice_number FROM customer_visits v LEFT JOIN branches b ON b.id = v.branch_id LEFT JOIN invoices i ON i.id = v.invoice_id
      WHERE v.customer_id = ? AND v.tenant_id = ? AND (? IS NULL OR v.branch_id = ?) ORDER BY v.visited_at DESC LIMIT 50`, customer.id, auth.tenantId, branchId, branchId,
  );
  const invoices = await all<any>(
    `SELECT id, invoice_number, status, total_paise, paid_paise, refunded_paise, created_at FROM invoices WHERE customer_id = ? AND tenant_id = ? AND (? IS NULL OR branch_id = ?) ORDER BY created_at DESC LIMIT 20`, customer.id, auth.tenantId, branchId, branchId,
  );
  const loyalty = await all<any>(`SELECT * FROM loyalty_transactions WHERE customer_id = ? AND tenant_id = ? ORDER BY created_at DESC LIMIT 50`, customer.id, auth.tenantId);
  return c.json({ ok: true, customer: { ...customer, marketing_consent: !!customer.marketing_consent, segment: customerSegment(customer) }, visits, invoices, loyalty });
});

customerRoutes.post("/api/customers", perm("customers.manage", "billing.create", "orders.create"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { min: 2, max: 80 });
  const phone = validatePhone(reqStr(body, "phone", { max: 20 }));
  const email = optStr(body, "email", { max: 120 });
  if (email && !isEmail(email)) fail(400, "Enter a valid email address", "VALIDATION");
  const dup = await get<any>(`SELECT id, name FROM customers WHERE tenant_id = ? AND phone = ?`, auth.tenantId, phone);
  if (dup) fail(409, `A customer with this phone number already exists (${dup.name})`, "DUPLICATE", { customerId: dup.id });
  const id = uid();
  await run(
    `INSERT INTO customers (id, tenant_id, name, phone, email, birthday, tags, marketing_consent, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    id, auth.tenantId, name, phone, email, optStr(body, "birthday", { max: 10 }), optStr(body, "tags", { max: 120 }), reqBool(body.marketingConsent) ? 1 : 0, optStr(body, "notes", { max: 300 }), now(),
  );
  await audit(c, "CUSTOMER_CREATED", "customer", id, { name, phone: phone.replace(/.(?=.{4})/g, "*") });
  return c.json({ ok: true, id }, 201);
});

customerRoutes.put("/api/customers/:id", perm("customers.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM customers WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Customer not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const phone = body.phone !== undefined ? validatePhone(String(body.phone)) : row.phone;
  if (phone !== row.phone && await get(`SELECT id FROM customers WHERE tenant_id = ? AND phone = ? AND id != ?`, auth.tenantId, phone, id)) fail(409, "Another customer already uses this phone number", "DUPLICATE");
  const email = body.email !== undefined ? optStr(body, "email", { max: 120 }) : row.email;
  if (email && !isEmail(email)) fail(400, "Enter a valid email address", "VALIDATION");
  await run(
    `UPDATE customers SET name = ?, phone = ?, email = ?, birthday = ?, tags = ?, marketing_consent = ?, notes = ? WHERE id = ?`,
    optStr(body, "name", { max: 80 }) ?? row.name, phone, email, body.birthday !== undefined ? optStr(body, "birthday", { max: 10 }) : row.birthday,
    body.tags !== undefined ? optStr(body, "tags", { max: 120 }) : row.tags, body.marketingConsent !== undefined ? (reqBool(body.marketingConsent) ? 1 : 0) : row.marketing_consent,
    body.notes !== undefined ? optStr(body, "notes", { max: 300 }) : row.notes, id,
  );
  await audit(c, "CUSTOMER_UPDATED", "customer", id, { name: optStr(body, "name") ?? row.name, marketingConsent: body.marketingConsent !== undefined ? reqBool(body.marketingConsent) : !!row.marketing_consent });
  return c.json({ ok: true });
});

customerRoutes.post("/api/customers/:id/loyalty", perm("customers.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM customers WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Customer not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const points = reqInt(body, "points", { min: -100000, max: 100000 });
  if (points === 0) fail(400, "Enter a non-zero points value", "VALIDATION");
  if (row.loyalty_points + points < 0) fail(409, "The customer does not have enough points", "INSUFFICIENT_POINTS");
  const note = optStr(body, "note", { max: 200 }) ?? "Manual adjustment";
  await run(`UPDATE customers SET loyalty_points = loyalty_points + ? WHERE id = ?`, points, id);
  await run(`INSERT INTO loyalty_transactions (id, tenant_id, customer_id, points_delta, type, note, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), auth.tenantId, id, points, "ADJUST", note, now());
  await audit(c, "LOYALTY_ADJUSTED", "customer", id, { points, note });
  return c.json({ ok: true, loyaltyPoints: row.loyalty_points + points });
});

export default customerRoutes;

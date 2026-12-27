import { Hono } from "hono";
import { all, get, run } from "../db";
import { audit } from "../lib/audit";
import { perm, requireBranch, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail, now, optStr, reqBool, reqInt, reqStr, uid } from "../lib/util";

const tableRoutes = new Hono<AppEnv>();

function assertTableBranch(auth: any, branchId: string | null, message = "This record belongs to another branch"): void {
  if (auth.roleScope === "branch" && branchId !== auth.branchId) fail(403, message, "FORBIDDEN");
}

/** Return tables for a branch with their derived live status. */
export async function listTablesWithStatus(tenantId: string, branchId: string) {
  const fromIso = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const toIso = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
  const rows = await all<any>(
    `SELECT t.*, a.name AS area_name,
            o.id AS open_order_id, o.order_number, o.status AS open_order_status, o.total_paise AS open_order_total,
            o.waiter_name, o.bill_requested_at, o.created_at AS order_created_at, o.round_count, o.order_type AS open_order_type,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id AND oi.status != 'CANCELLED') AS item_count,
            r.id AS reservation_id, r.customer_name AS reservation_name, r.reserved_at AS reservation_at, r.party_size AS reservation_party_size
       FROM tables t
       LEFT JOIN dining_areas a ON a.id = t.area_id
       LEFT JOIN orders o ON o.table_id = t.id AND o.status IN ('OPEN','BILL_REQUESTED')
       LEFT JOIN reservations r ON r.id = (
         SELECT r2.id FROM reservations r2
          WHERE r2.table_id = t.id AND r2.status = 'CONFIRMED' AND r2.reserved_at >= ? AND r2.reserved_at <= ?
          ORDER BY r2.reserved_at LIMIT 1)
      WHERE t.tenant_id = ? AND t.branch_id = ? AND t.is_active = 1
      ORDER BY COALESCE(a.sort_order, 0), t.table_number`,
    fromIso, toIso, tenantId, branchId,
  );
  return rows.map((t) => ({
    ...t,
    status: t.open_order_id ? (t.open_order_status === "BILL_REQUESTED" ? "BILL_PENDING" : "OCCUPIED") : t.reservation_id ? "RESERVED" : "AVAILABLE",
  }));
}

tableRoutes.get("/api/tables", perm("tables.view", "orders.view"), async (c) => {
  const auth = c.get("auth")!;
  let branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  if (!branchId) {
    const first = await get<any>(`SELECT id FROM branches WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at LIMIT 1`, auth.tenantId);
    if (!first) return c.json({ ok: true, branchId: null, tables: [], areas: [], summary: { total: 0, available: 0, occupied: 0, reserved: 0, billPending: 0 } });
    branchId = first.id;
  }
  const activeBranchId = branchId as string;
  const tables = await listTablesWithStatus(auth.tenantId!, activeBranchId);
  const areas = await all<any>(`SELECT * FROM dining_areas WHERE tenant_id = ? AND branch_id = ? ORDER BY sort_order, name`, auth.tenantId, activeBranchId);
  const branch = await get<any>(`SELECT id, name, code FROM branches WHERE id = ?`, activeBranchId);
  const summary = {
    total: tables.length,
    available: tables.filter((t) => t.status === "AVAILABLE").length,
    occupied: tables.filter((t) => t.status === "OCCUPIED").length,
    reserved: tables.filter((t) => t.status === "RESERVED").length,
    billPending: tables.filter((t) => t.status === "BILL_PENDING").length,
  };
  return c.json({ ok: true, branchId: activeBranchId, branch, tables, areas, summary });
});

tableRoutes.get("/api/areas", perm("tables.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const rows = branchId
    ? await all(`SELECT * FROM dining_areas WHERE tenant_id = ? AND branch_id = ? ORDER BY sort_order, name`, auth.tenantId, branchId)
    : await all(`SELECT a.*, b.name AS branch_name FROM dining_areas a JOIN branches b ON b.id = a.branch_id WHERE a.tenant_id = ? ORDER BY b.name, a.sort_order`, auth.tenantId);
  return c.json({ ok: true, items: rows });
});

tableRoutes.post("/api/areas", perm("tables.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const branchId = await requireBranch(auth, body.branchId);
  const name = reqStr(body, "name", { max: 60 });
  const id = uid();
  await run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, id, auth.tenantId, branchId, name, reqInt(body, "sortOrder", { min: 0, max: 99, default: 0 }));
  await audit(c, "AREA_CREATED", "dining_area", id, { name }, branchId);
  return c.json({ ok: true, id }, 201);
});

tableRoutes.delete("/api/areas/:id", perm("tables.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM dining_areas WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Area not found", "NOT_FOUND");
  assertTableBranch(auth, row.branch_id, "This dining area belongs to another branch");
  const count = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM tables WHERE area_id = ? AND is_active = 1`, id))!.c;
  if (count > 0) fail(409, "Move the tables in this area first", "AREA_IN_USE");
  await run(`DELETE FROM dining_areas WHERE id = ?`, id);
  await audit(c, "AREA_DELETED", "dining_area", id, { name: row.name }, row.branch_id);
  return c.json({ ok: true });
});

tableRoutes.post("/api/tables", perm("tables.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const branchId = await requireBranch(auth, body.branchId);
  const tableNumber = reqStr(body, "tableNumber", { min: 1, max: 12 });
  const areaId = optStr(body, "areaId");
  if (areaId && !(await get(`SELECT id FROM dining_areas WHERE id = ? AND tenant_id = ? AND branch_id = ?`, areaId, auth.tenantId, branchId))) fail(404, "Dining area not found", "NOT_FOUND");
  const existing = await get<any>(`SELECT * FROM tables WHERE tenant_id = ? AND branch_id = ? AND table_number = ?`, auth.tenantId, branchId, tableNumber);
  if (existing && existing.is_active) fail(409, `Table ${tableNumber} already exists in this branch`, "DUPLICATE");
  const capacity = reqInt(body, "capacity", { min: 1, max: 50, default: 4 });
  if (existing) {
    // A removed table is soft-deactivated, so its row still owns the unique (branch, table_number) slot. Re-activate it instead of inserting a duplicate.
    await run(`UPDATE tables SET area_id = ?, capacity = ?, is_active = 1 WHERE id = ?`, areaId, capacity, existing.id);
    await audit(c, "TABLE_CREATED", "table", existing.id, { tableNumber, capacity, reactivated: true }, branchId);
    return c.json({ ok: true, id: existing.id, reactivated: true }, 201);
  }
  const id = uid();
  await run(`INSERT INTO tables (id, tenant_id, branch_id, area_id, table_number, capacity, is_active, created_at) VALUES (?,?,?,?,?,?,?,?)`, id, auth.tenantId, branchId, areaId, tableNumber, capacity, 1, now());
  await audit(c, "TABLE_CREATED", "table", id, { tableNumber, capacity }, branchId);
  return c.json({ ok: true, id }, 201);
});

tableRoutes.put("/api/tables/:id", perm("tables.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM tables WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Table not found", "NOT_FOUND");
  assertTableBranch(auth, row.branch_id, "This table belongs to another branch");
  const body = await c.req.json().catch(() => ({}));
  const tableNumber = optStr(body, "tableNumber", { max: 12 }) ?? row.table_number;
  if (tableNumber !== row.table_number && await get(`SELECT id FROM tables WHERE tenant_id = ? AND branch_id = ? AND table_number = ? AND id != ?`, auth.tenantId, row.branch_id, tableNumber, id)) {
    fail(409, `Table ${tableNumber} already exists in this branch`, "DUPLICATE");
  }
  const areaId = body.areaId !== undefined ? optStr(body, "areaId") : row.area_id;
  if (areaId && !(await get(`SELECT id FROM dining_areas WHERE id = ? AND tenant_id = ? AND branch_id = ?`, areaId, auth.tenantId, row.branch_id))) fail(404, "Dining area not found", "NOT_FOUND");
  if (body.isActive !== undefined && !reqBool(body.isActive)) {
    const open = await get(`SELECT id FROM orders WHERE table_id = ? AND status IN ('OPEN','BILL_REQUESTED')`, id);
    if (open) fail(409, "This table has an open order", "TABLE_OCCUPIED");
  }
  await run(`UPDATE tables SET table_number = ?, capacity = ?, area_id = ?, is_active = ? WHERE id = ?`, tableNumber, reqInt(body, "capacity", { min: 1, max: 50, default: row.capacity }), areaId, body.isActive !== undefined ? (reqBool(body.isActive) ? 1 : 0) : row.is_active, id);
  await audit(c, "TABLE_UPDATED", "table", id, { tableNumber, capacity: body.capacity ?? row.capacity }, row.branch_id);
  return c.json({ ok: true });
});

tableRoutes.delete("/api/tables/:id", perm("tables.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM tables WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Table not found", "NOT_FOUND");
  assertTableBranch(auth, row.branch_id, "This table belongs to another branch");
  const open = await get(`SELECT id FROM orders WHERE table_id = ? AND status IN ('OPEN','BILL_REQUESTED')`, id);
  if (open) fail(409, "This table has an open order", "TABLE_OCCUPIED");
  await run(`UPDATE tables SET is_active = 0 WHERE id = ?`, id);
  await audit(c, "TABLE_REMOVED", "table", id, { tableNumber: row.table_number }, row.branch_id);
  return c.json({ ok: true });
});

// ---------- Reservations ----------
tableRoutes.get("/api/reservations", perm("tables.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const from = c.req.query("from") ? new Date(String(c.req.query("from"))).toISOString() : new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  return c.json({
    ok: true,
    items: await all(
      `SELECT r.*, t.table_number FROM reservations r LEFT JOIN tables t ON t.id = r.table_id
        WHERE r.tenant_id = ? AND (? IS NULL OR r.branch_id = ?) AND r.reserved_at >= ? AND r.status IN ('CONFIRMED','SEATED')
        ORDER BY r.reserved_at LIMIT 100`,
      auth.tenantId, branchId, branchId, from,
    ),
  });
});

tableRoutes.post("/api/reservations", perm("tables.manage", "orders.create"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const branchId = await requireBranch(auth, body.branchId);
  const tableId = optStr(body, "tableId");
  if (tableId && !(await get(`SELECT id FROM tables WHERE id = ? AND tenant_id = ? AND branch_id = ?`, tableId, auth.tenantId, branchId))) fail(404, "Table not found", "NOT_FOUND");
  const customerName = reqStr(body, "customerName", { min: 2, max: 80 });
  const reservedAtRaw = reqStr(body, "reservedAt");
  const reservedAt = new Date(reservedAtRaw);
  if (Number.isNaN(reservedAt.getTime())) fail(400, "Enter a valid reservation date and time", "VALIDATION");
  const id = uid();
  await run(
    `INSERT INTO reservations (id, tenant_id, branch_id, table_id, customer_name, phone, party_size, reserved_at, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, auth.tenantId, branchId, tableId, customerName, optStr(body, "phone", { max: 20 }), reqInt(body, "partySize", { min: 1, max: 50, default: 2 }), reservedAt.toISOString(), "CONFIRMED", optStr(body, "notes", { max: 240 }), auth.user.id, now(),
  );
  await audit(c, "RESERVATION_CREATED", "reservation", id, { customerName, tableId, reservedAt: reservedAt.toISOString() }, branchId);
  return c.json({ ok: true, id }, 201);
});

tableRoutes.patch("/api/reservations/:id", perm("tables.manage", "orders.create"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM reservations WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Reservation not found", "NOT_FOUND");
  assertTableBranch(auth, row.branch_id, "This reservation belongs to another branch");
  const body = await c.req.json().catch(() => ({}));
  const status = String(body.status ?? "");
  if (!["CONFIRMED", "SEATED", "CANCELLED", "COMPLETED"].includes(status)) fail(400, "Invalid reservation status", "VALIDATION");
  await run(`UPDATE reservations SET status = ? WHERE id = ?`, status, id);
  await audit(c, "RESERVATION_UPDATED", "reservation", id, { status }, row.branch_id);
  return c.json({ ok: true });
});

export default tableRoutes;

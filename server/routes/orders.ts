import { Hono } from "hono";
import { all, get } from "../db";
import { actorFrom, can, perm, requireBranch, resolveBranchFilter, type AppEnv, type Auth } from "../lib/auth";
import { HttpError, fail, istDayEnd, istDayStart, optStr, reqStr } from "../lib/util";
import { addRound, cancelOrder, cancelOrderItem, createOrder, getOrderDetail, requestBill, type OrderItemInput } from "../services/orders";

const orderRoutes = new Hono<AppEnv>();

/** Accept only public item fields. Internal fields such as channel price overrides are never taken from request bodies. */
function sanitizeOrderItems(raw: unknown): OrderItemInput[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 200).map((r: any) => ({
    productId: String(r?.productId ?? ""),
    variantId: r?.variantId ? String(r.variantId) : null,
    quantity: Number(r?.quantity),
    modifierIds: Array.isArray(r?.modifierIds) ? r.modifierIds.slice(0, 20).map(String) : [],
    notes: typeof r?.notes === "string" ? r.notes.slice(0, 240) : null,
  }));
}

function canSeeAllOrders(auth: Auth): boolean {
  return can(auth, "orders.manage") || can(auth, "billing.view");
}

function assertOwnOrder(auth: Auth, order: any): void {
  if (auth.roleScope === "branch" && order.branch_id !== auth.branchId) fail(403, "This order belongs to another branch", "FORBIDDEN");
  if (canSeeAllOrders(auth)) return;
  if (auth.employeeId && order.waiter_id === auth.employeeId) return;
  if (order.created_by === auth.user.id) return;
  fail(403, "You can only access your own orders", "FORBIDDEN");
}

orderRoutes.get("/api/orders", perm("orders.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const status = c.req.query("status");
  const from = c.req.query("from");
  const to = c.req.query("to");
  const q = (c.req.query("q") ?? "").trim();
  const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 50) || 50));
  const offset = Math.max(0, Number(c.req.query("offset") ?? 0) || 0);
  const where: string[] = ["o.tenant_id = ?"];
  const params: any[] = [auth.tenantId];
  if (branchId) {
    where.push("o.branch_id = ?");
    params.push(branchId);
  }
  if (status === "ACTIVE") {
    where.push("o.status IN ('OPEN','BILL_REQUESTED')");
  } else if (status) {
    const list = status.split(",").filter((s) => ["OPEN", "BILL_REQUESTED", "COMPLETED", "CANCELLED"].includes(s));
    if (list.length) {
      where.push(`o.status IN (${list.map(() => "?").join(",")})`);
      params.push(...list);
    }
  }
  if (from) {
    where.push("o.created_at >= ?");
    params.push(istDayStart(String(from)));
  }
  if (to) {
    where.push("o.created_at <= ?");
    params.push(istDayEnd(String(to)));
  }
  if (q) {
    where.push("(o.order_number LIKE ? OR t.table_number LIKE ? OR o.waiter_name LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (!canSeeAllOrders(auth)) {
    where.push("(o.waiter_id = ? OR o.created_by = ?)");
    params.push(auth.employeeId ?? "", auth.user.id);
  }
  const base = `FROM orders o LEFT JOIN tables t ON t.id = o.table_id LEFT JOIN branches b ON b.id = o.branch_id LEFT JOIN invoices i ON i.order_id = o.id AND i.status != 'CANCELLED' WHERE ${where.join(" AND ")}`;
  const total = (await get<{ c: number }>(`SELECT COUNT(*) AS c ${base}`, ...params))!.c;
  const items = await all<any>(
    `SELECT o.*, t.table_number, b.name AS branch_name, b.code AS branch_code, i.id AS invoice_id, i.invoice_number, i.status AS invoice_status,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id AND oi.status != 'CANCELLED') AS item_count,
            (SELECT GROUP_CONCAT(oi.product_name || ' ×' || oi.quantity, ', ') FROM order_items oi WHERE oi.order_id = o.id AND oi.status != 'CANCELLED') AS items_summary,
            (SELECT GROUP_CONCAT(kt.status, ',') FROM kitchen_tickets kt WHERE kt.order_id = o.id AND kt.ticket_type != 'MODIFICATION' AND kt.status != 'CANCELLED') AS ticket_statuses
     ${base} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  return c.json({ ok: true, items, total, limit, offset });
});

orderRoutes.get("/api/orders/:id", perm("orders.view"), async (c) => {
  const auth = c.get("auth")!;
  const order = await getOrderDetail(auth.tenantId!, c.req.param("id"));
  if (!order) fail(404, "Order not found", "NOT_FOUND");
  assertOwnOrder(auth, order);
  return c.json({ ok: true, order });
});

orderRoutes.post("/api/orders", perm("orders.create"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const branchId = await requireBranch(auth, body.branchId);
  const actor = { ...actorFrom(c), branchId };
  const input = {
    branchId,
    tableId: optStr(body, "tableId"),
    orderType: body.orderType,
    guestCount: body.guestCount ?? null,
    customerId: optStr(body, "customerId"),
    notes: optStr(body, "notes", { max: 400 }),
    items: sanitizeOrderItems(body.items),
    clientUuid: optStr(body, "clientUuid", { max: 80 }),
    source: auth.roleCode === "waiter" ? "WAITER" : "CASHIER",
  };
  const result = await createOrder(actor, input);
  return c.json({ ok: true, order: result.order, duplicate: result.duplicate }, result.created ? 201 : 200);
});

orderRoutes.post("/api/orders/:id/rounds", perm("orders.create"), async (c) => {
  const auth = c.get("auth")!;
  const orderId = c.req.param("id");
  const existing = await get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, orderId, auth.tenantId);
  if (!existing) fail(404, "Order not found", "NOT_FOUND");
  assertOwnOrder(auth, existing);
  const body = await c.req.json().catch(() => ({}));
  const items = sanitizeOrderItems(body.items);
  const order = await addRound({ ...actorFrom(c), branchId: existing.branch_id }, orderId, items);
  return c.json({ ok: true, order }, 201);
});

orderRoutes.post("/api/orders/:id/request-bill", perm("orders.create", "billing.create"), async (c) => {
  const auth = c.get("auth")!;
  const orderId = c.req.param("id");
  const existing = await get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, orderId, auth.tenantId);
  if (!existing) fail(404, "Order not found", "NOT_FOUND");
  assertOwnOrder(auth, existing);
  const order = await requestBill({ ...actorFrom(c), branchId: existing.branch_id }, orderId);
  return c.json({ ok: true, order });
});

orderRoutes.post("/api/orders/:id/cancel", perm("orders.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const reason = reqStr(body, "reason", { min: 3, max: 240 });
  const orderId = c.req.param("id");
  const existing = await get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, orderId, auth.tenantId);
  if (!existing) fail(404, "Order not found", "NOT_FOUND");
  assertOwnOrder(auth, existing);
  const order = await cancelOrder({ ...actorFrom(c), branchId: existing.branch_id }, orderId, reason);
  return c.json({ ok: true, order });
});

orderRoutes.post("/api/orders/:id/items/:itemId/cancel", perm("orders.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const reason = reqStr(body, "reason", { min: 3, max: 240 });
  const orderId = c.req.param("id");
  const existing = await get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, orderId, auth.tenantId);
  if (!existing) fail(404, "Order not found", "NOT_FOUND");
  assertOwnOrder(auth, existing);
  const order = await cancelOrderItem({ ...actorFrom(c), branchId: existing.branch_id }, orderId, c.req.param("itemId"), reason);
  return c.json({ ok: true, order });
});

/** Offline queue sync: accepts a batch of orders (each with a clientUuid) and returns per-order results. */
orderRoutes.post("/api/orders/sync", perm("orders.create"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const queue = Array.isArray(body.orders) ? body.orders.slice(0, 100) : [];
  if (!queue.length) return c.json({ ok: true, results: [] });
  const results: any[] = [];
  for (const raw of queue) {
    const clientUuid = String(raw?.clientUuid ?? "");
    try {
      if (!clientUuid) throw new HttpError(400, "clientUuid is required for offline orders", "VALIDATION");
      const branchId = await requireBranch(auth, raw.branchId);
      const result = await createOrder({ ...actorFrom(c), branchId }, {
        branchId, tableId: optStr(raw, "tableId"), orderType: raw.orderType, guestCount: raw.guestCount ?? null,
        customerId: optStr(raw, "customerId"), notes: optStr(raw, "notes", { max: 400 }), items: sanitizeOrderItems(raw.items),
        clientUuid, source: "OFFLINE_SYNC",
      });
      results.push({ clientUuid, ok: true, duplicate: result.duplicate, orderId: result.order.id, orderNumber: result.order.order_number });
    } catch (e: any) {
      results.push({ clientUuid, ok: false, error: e?.message ?? "Could not sync order", code: e?.code ?? "ERROR", details: e?.details ?? null });
    }
  }
  return c.json({ ok: true, results });
});

export default orderRoutes;

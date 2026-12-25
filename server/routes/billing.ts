import { Hono } from "hono";
import { all, get } from "../db";
import { actorFrom, can, perm, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail, istDate, istDayEnd, istDayStart, optStr, reqStr } from "../lib/util";
import { approveDiscount, cancelInvoice, createInvoiceFromOrder, getInvoiceDetail, listPendingDiscounts, rejectDiscount, type DiscountInput } from "../services/billing";
import { listPendingRefunds } from "../services/payments";

const billingRoutes = new Hono<AppEnv>();

billingRoutes.get("/api/invoices", perm("billing.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const status = c.req.query("status");
  const from = c.req.query("from");
  const to = c.req.query("to");
  const q = (c.req.query("q") ?? "").trim();
  const unpaidOnly = c.req.query("unpaid") === "1";
  const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 50) || 50));
  const offset = Math.max(0, Number(c.req.query("offset") ?? 0) || 0);
  const where: string[] = ["i.tenant_id = ?"];
  const params: any[] = [auth.tenantId];
  if (branchId) {
    where.push("i.branch_id = ?");
    params.push(branchId);
  }
  if (unpaidOnly) where.push("i.status IN ('DRAFT','FINALIZED','PARTIALLY_PAID')");
  if (status && status !== "ALL") {
    const list = status.split(",").filter((s) => ["DRAFT", "FINALIZED", "PARTIALLY_PAID", "PAID", "CANCELLED"].includes(s));
    if (list.length) {
      where.push(`i.status IN (${list.map(() => "?").join(",")})`);
      params.push(...list);
    }
  }
  if (from) {
    where.push("i.created_at >= ?");
    params.push(istDayStart(String(from)));
  }
  if (to) {
    where.push("i.created_at <= ?");
    params.push(istDayEnd(String(to)));
  }
  if (q) {
    where.push("(i.invoice_number LIKE ? OR i.customer_name LIKE ? OR i.customer_phone LIKE ? OR o.order_number LIKE ? OR t.table_number LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const base = `FROM invoices i LEFT JOIN orders o ON o.id = i.order_id LEFT JOIN tables t ON t.id = o.table_id LEFT JOIN branches b ON b.id = i.branch_id WHERE ${where.join(" AND ")}`;
  const summary = await get<any>(
    `SELECT COUNT(*) AS count, COALESCE(SUM(CASE WHEN i.status != 'CANCELLED' THEN i.total_paise ELSE 0 END),0) AS total_paise,
            COALESCE(SUM(CASE WHEN i.status != 'CANCELLED' THEN i.paid_paise ELSE 0 END),0) AS paid_paise,
            COALESCE(SUM(CASE WHEN i.status IN ('FINALIZED','PARTIALLY_PAID') THEN i.total_paise - i.paid_paise ELSE 0 END),0) AS due_paise,
            COALESCE(SUM(CASE WHEN i.status != 'CANCELLED' THEN i.refunded_paise ELSE 0 END),0) AS refunded_paise
     ${base}`,
    ...params,
  );
  const items = await all<any>(
    `SELECT i.*, o.order_number, t.table_number, b.name AS branch_name, b.code AS branch_code,
            (SELECT COUNT(*) FROM payments p WHERE p.invoice_id = i.id AND p.status = 'SUCCESS') AS payment_count
     ${base} ORDER BY i.created_at DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  return c.json({ ok: true, items, total: summary.count, summary, limit, offset });
});

billingRoutes.get("/api/invoices/:id", perm("billing.view"), async (c) => {
  const auth = c.get("auth")!;
  const invoice = await getInvoiceDetail(auth.tenantId!, c.req.param("id"));
  if (auth.roleScope === "branch" && invoice.branch_id !== auth.branchId) fail(403, "This invoice belongs to another branch", "FORBIDDEN");
  return c.json({ ok: true, invoice });
});

billingRoutes.post("/api/invoices", perm("billing.create"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const orderId = reqStr(body, "orderId");
  const order = await get<any>(`SELECT id, branch_id FROM orders WHERE id = ? AND tenant_id = ?`, orderId, auth.tenantId);
  if (!order) fail(404, "Order not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && order.branch_id !== auth.branchId) fail(403, "This order belongs to another branch", "FORBIDDEN");
  let discount: DiscountInput | null = null;
  if (body.discount && typeof body.discount === "object") {
    const type = body.discount.type === "FLAT" ? "FLAT" : "PERCENT";
    const value = Number(body.discount.value);
    if (!Number.isFinite(value) || value <= 0) fail(400, "Enter a valid discount value", "VALIDATION");
    discount = { type, value: type === "FLAT" ? Math.round(value) : value, reason: optStr(body.discount, "reason", { max: 120 }) };
  }
  const res = await createInvoiceFromOrder({ ...actorFrom(c), branchId: order.branch_id }, {
    orderId,
    customerId: optStr(body, "customerId"),
    notes: optStr(body, "notes", { max: 400 }),
    discount,
    canApproveDiscount: can(auth, "billing.discount.approve"),
  });
  return c.json({ ok: true, invoice: res.invoice, alreadyCreated: res.alreadyCreated, discountPending: !!res.discountPending }, res.alreadyCreated ? 200 : 201);
});

billingRoutes.post("/api/invoices/:id/cancel", perm("billing.cancel"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const reason = reqStr(body, "reason", { min: 3, max: 240 });
  const invoice = await get<any>(`SELECT id, branch_id FROM invoices WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && invoice.branch_id !== auth.branchId) fail(403, "This invoice belongs to another branch", "FORBIDDEN");
  const updated = await cancelInvoice({ ...actorFrom(c), branchId: invoice.branch_id }, invoice.id, reason);
  return c.json({ ok: true, invoice: updated });
});

billingRoutes.get("/api/discounts", perm("billing.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const status = c.req.query("status");
  if (!status || status === "PENDING") {
    return c.json({ ok: true, items: await listPendingDiscounts(auth.tenantId!, branchId) });
  }
  const items = await all<any>(
    `SELECT d.*, i.invoice_number, i.total_paise AS invoice_total_paise, u.name AS requested_by_name, a.name AS approved_by_name, t.table_number
       FROM discounts d JOIN invoices i ON i.id = d.invoice_id
       LEFT JOIN users u ON u.id = d.requested_by LEFT JOIN users a ON a.id = d.approved_by
       LEFT JOIN orders o ON o.id = i.order_id LEFT JOIN tables t ON t.id = o.table_id
      WHERE d.tenant_id = ? AND (? IS NULL OR d.branch_id = ?) AND (? = 'ALL' OR d.status = ?)
      ORDER BY d.created_at DESC LIMIT 200`,
    auth.tenantId, branchId, branchId, status, status,
  );
  return c.json({ ok: true, items });
});

billingRoutes.post("/api/discounts/:id/approve", perm("billing.discount.approve"), async (c) => {
  const auth = c.get("auth")!;
  const discount = await get<any>(`SELECT id, branch_id FROM discounts WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!discount) fail(404, "Discount request not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && discount.branch_id !== auth.branchId) fail(403, "This discount belongs to another branch", "FORBIDDEN");
  const invoice = await approveDiscount({ ...actorFrom(c), branchId: discount.branch_id }, discount.id);
  return c.json({ ok: true, invoice });
});

billingRoutes.post("/api/discounts/:id/reject", perm("billing.discount.approve"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const discount = await get<any>(`SELECT id, branch_id FROM discounts WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!discount) fail(404, "Discount request not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && discount.branch_id !== auth.branchId) fail(403, "This discount belongs to another branch", "FORBIDDEN");
  await rejectDiscount({ ...actorFrom(c), branchId: discount.branch_id }, discount.id, optStr(body, "reason", { max: 200 }));
  return c.json({ ok: true });
});

/** Snapshot for the billing counter. */
billingRoutes.get("/api/billing/summary", perm("billing.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const today = istDate();
  const dayStart = istDayStart(today);
  const dayEnd = istDayEnd(today);
  const open = await get<any>(
    `SELECT COUNT(*) AS open_orders, COALESCE(SUM(total_paise),0) AS open_value FROM orders WHERE tenant_id = ? AND status = 'OPEN' AND (? IS NULL OR branch_id = ?)`,
    auth.tenantId, branchId, branchId,
  );
  const bills = await all<any>(
    `SELECT o.id, o.order_number, o.table_id, o.waiter_name, o.total_paise, o.bill_requested_at, t.table_number
       FROM orders o LEFT JOIN tables t ON t.id = o.table_id
      WHERE o.tenant_id = ? AND o.status = 'BILL_REQUESTED' AND (? IS NULL OR o.branch_id = ?)
      ORDER BY o.bill_requested_at ASC`,
    auth.tenantId, branchId, branchId,
  );
  const pendingDiscounts = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM discounts WHERE tenant_id = ? AND status = 'PENDING' AND (? IS NULL OR branch_id = ?)`, auth.tenantId, branchId, branchId))!.c;
  const pendingRefunds = (await listPendingRefunds(auth.tenantId!, branchId)).length;
  const todayInvoices = await get<any>(
    `SELECT COUNT(*) AS count, COALESCE(SUM(total_paise),0) AS total_paise, COALESCE(SUM(paid_paise + refunded_paise),0) AS collected_paise, COALESCE(SUM(CASE WHEN status IN ('FINALIZED','PARTIALLY_PAID') THEN total_paise - paid_paise ELSE 0 END),0) AS due_paise
       FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED' AND created_at BETWEEN ? AND ? AND (? IS NULL OR branch_id = ?)`,
    auth.tenantId, dayStart, dayEnd, branchId, branchId,
  );
  const collected = await all<any>(
    `SELECT method, COUNT(*) AS count, COALESCE(SUM(amount_paise),0) AS amount_paise FROM payments
      WHERE tenant_id = ? AND status IN ('SUCCESS','PARTIALLY_REFUNDED','REFUNDED') AND created_at BETWEEN ? AND ? AND (? IS NULL OR branch_id = ?)
      GROUP BY method ORDER BY amount_paise DESC`,
    auth.tenantId, dayStart, dayEnd, branchId, branchId,
  );
  const refundedToday = (await get<{ s: number }>(
    `SELECT COALESCE(SUM(amount_paise),0) AS s FROM refunds WHERE tenant_id = ? AND status = 'PROCESSED' AND processed_at BETWEEN ? AND ? AND (? IS NULL OR branch_id = ?)`,
    auth.tenantId, dayStart, dayEnd, branchId, branchId,
  ))!.s;
  return c.json({ ok: true, openOrders: open.open_orders, openValue: open.open_value, billRequests: bills, pendingDiscounts, pendingRefunds, todayInvoices, collected, refundedToday, today });
});

export default billingRoutes;

import { Hono } from "hono";
import { all, get } from "../db";
import { perm, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { addDays, istDate, istDayEnd, istDayStart, weekStart } from "../lib/util";

const dashboardRoutes = new Hono<AppEnv>();

const IST_MS = 330 * 60 * 1000;
const hourIst = (iso: string) => new Date(new Date(iso).getTime() + IST_MS).getUTCHours();
const weekKey = (iso: string) => weekStart(istDate(iso));
const monthKey = (iso: string) => istDate(iso).slice(0, 7);

type Scope = { tenantId: string; branchId: string | null };

async function invoicePeriod(s: Scope, start: string, end: string) {
  const b = s.branchId ? " AND branch_id = ?" : "";
  const bp = s.branchId ? [s.branchId] : [];
  const row = await get<any>(
    `SELECT COUNT(*) AS orders,
            COALESCE(SUM(total_paise), 0) AS total,
            COALESCE(SUM(discount_paise), 0) AS discounts,
            COALESCE(SUM(tax_paise), 0) AS tax,
            COALESCE(SUM(service_charge_paise), 0) AS service,
            COALESCE(SUM(subtotal_paise + discount_paise + tax_paise + service_charge_paise), 0) AS gross
       FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED' AND created_at BETWEEN ? AND ?${b}`,
    s.tenantId, start, end, ...bp,
  )!;
  const refunds = (await get<{ s: number; c: number }>(
    `SELECT COALESCE(SUM(amount_paise),0) AS s, COUNT(*) AS c FROM refunds WHERE tenant_id = ? AND status = 'PROCESSED' AND processed_at BETWEEN ? AND ?${b}`,
    s.tenantId, start, end, ...bp,
  ))!;
  return {
    orders: row.orders, gross: row.gross, discounts: row.discounts, tax: row.tax, service: row.service,
    total: row.total, refunds: refunds.s, refundCount: refunds.c, net: row.total - refunds.s,
  };
}

async function paymentPeriod(s: Scope, start: string, end: string) {
  const b = s.branchId ? " AND branch_id = ?" : "";
  const bp = s.branchId ? [s.branchId] : [];
  return await get<any>(
    `SELECT COALESCE(SUM(CASE WHEN status IN ('SUCCESS','PARTIALLY_REFUNDED','REFUNDED') THEN amount_paise ELSE 0 END), 0) AS collected,
            COUNT(CASE WHEN status IN ('SUCCESS','PARTIALLY_REFUNDED','REFUNDED') THEN 1 END) AS success_count,
            COALESCE(SUM(CASE WHEN status = 'PENDING' THEN amount_paise ELSE 0 END), 0) AS pending,
            COUNT(CASE WHEN status = 'PENDING' THEN 1 END) AS pending_count
       FROM payments WHERE tenant_id = ? AND created_at BETWEEN ? AND ?${b}`,
    s.tenantId, start, end, ...bp,
  )!;
}

async function expensePeriod(s: Scope, start: string, end: string) {
  const b = s.branchId ? " AND branch_id = ?" : "";
  const bp = s.branchId ? [s.branchId] : [];
  return (await get<{ s: number }>(`SELECT COALESCE(SUM(amount_paise),0) AS s FROM expenses WHERE tenant_id = ? AND paid_at BETWEEN ? AND ?${b}`, s.tenantId, start, end, ...bp))!.s;
}

function delta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null; // null = no meaningful comparison
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function isoWeekLabel(weekStartStr: string): string {
  const d = new Date(`${weekStartStr}T00:00:00Z`);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" });
}

function monthLabel(month: string): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  return d.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
}

dashboardRoutes.get("/api/dashboard", perm("dashboard.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const s: Scope = { tenantId: auth.tenantId!, branchId };
  const today = istDate();
  let to = /^\d{4}-\d{2}-\d{2}$/.test(String(c.req.query("to") ?? "")) ? String(c.req.query("to")) : today;
  let from = /^\d{4}-\d{2}-\d{2}$/.test(String(c.req.query("from") ?? "")) ? String(c.req.query("from")) : addDays(to, -13);
  if (from > to) [from, to] = [to, from];
  if (addDays(from, 366) < to) from = addDays(to, -366);
  const yesterday = addDays(today, -1);

  // ---- Today cards (with yesterday comparison) ----
  const tStart = istDayStart(today), tEnd = istDayEnd(today);
  const yStart = istDayStart(yesterday), yEnd = istDayEnd(yesterday);
  const tInv = await invoicePeriod(s, tStart, tEnd);
  const yInv = await invoicePeriod(s, yStart, yEnd);
  const tPay = await paymentPeriod(s, tStart, tEnd);
  const dueRow = await get<any>(
    `SELECT COALESCE(SUM(total_paise - paid_paise),0) AS due, COUNT(*) AS c FROM invoices WHERE tenant_id = ? AND status IN ('FINALIZED','PARTIALLY_PAID') AND created_at BETWEEN ? AND ?${branchId ? " AND branch_id = ?" : ""}`,
    auth.tenantId, tStart, tEnd, ...(branchId ? [branchId] : []),
  )!;
  const tExpenses = await expensePeriod(s, tStart, tEnd);
  const tAov = tInv.orders > 0 ? Math.round(tInv.net / tInv.orders) : 0;
  const yAov = yInv.orders > 0 ? Math.round(yInv.net / yInv.orders) : 0;

  // ---- Charts ----
  const rangeStart = istDayStart(from), rangeEnd = istDayEnd(to);
  const bAnd = branchId ? " AND branch_id = ?" : "";
  const bP = branchId ? [branchId] : [];
  const rangeInvoices = await all<any>(
    `SELECT created_at, total_paise, discount_paise, tax_paise, branch_id, id FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED' AND created_at BETWEEN ? AND ?${bAnd}`,
    auth.tenantId, rangeStart, rangeEnd, ...bP,
  );

  // Hourly sales for today
  const todayInvoices = await all<any>(`SELECT created_at, total_paise FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED' AND created_at BETWEEN ? AND ?${bAnd}`, auth.tenantId, tStart, tEnd, ...bP);
  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, salesPaise: 0, orders: 0 }));
  for (const inv of todayInvoices) {
    const h = hourIst(inv.created_at);
    hourly[h].salesPaise += inv.total_paise;
    hourly[h].orders += 1;
  }

  // Daily sales across the range (fill gaps)
  const dailyMap = new Map<string, { salesPaise: number; orders: number }>();
  for (let d = from; d <= to; d = addDays(d, 1)) dailyMap.set(d, { salesPaise: 0, orders: 0 });
  for (const inv of rangeInvoices) {
    const key = istDate(inv.created_at);
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.salesPaise += inv.total_paise;
      bucket.orders += 1;
    }
  }
  const dailySales = [...dailyMap.entries()].map(([date, v]) => ({ date, ...v }));

  // Weekly revenue: last 8 weeks ending this week
  const thisWeek = weekStart(today);
  const weekKeys: string[] = [];
  for (let i = 7; i >= 0; i--) weekKeys.push(addDays(thisWeek, -7 * i));
  const weeklyMap = new Map(weekKeys.map((k) => [k, { weekStart: k, label: isoWeekLabel(k), salesPaise: 0 }]));
  const weeklyRows = await all<any>(
    `SELECT created_at, total_paise FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED' AND created_at >= ? AND created_at <= ?${bAnd}`,
    auth.tenantId, istDayStart(weekKeys[0]), rangeEnd, ...bP,
  );
  for (const inv of weeklyRows) {
    const bucket = weeklyMap.get(weekKey(inv.created_at));
    if (bucket) bucket.salesPaise += inv.total_paise;
  }
  const weeklyRevenue = [...weeklyMap.values()];

  // Monthly revenue: last 6 months including current
  const base = new Date(`${today}T00:00:00Z`);
  base.setUTCMonth(base.getUTCMonth() - 5, 1);
  const monthStart = base.toISOString().slice(0, 10);
  const monthKeys: string[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(base.getTime());
    d.setUTCMonth(d.getUTCMonth() + i, 1);
    monthKeys.push(d.toISOString().slice(0, 7));
  }
  const monthlyMap = new Map(monthKeys.map((m) => [m, { month: m, label: monthLabel(m), salesPaise: 0 }]));
  const monthlyRows = await all<any>(
    `SELECT created_at, total_paise FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED' AND created_at >= ? AND created_at <= ?${bAnd}`,
    auth.tenantId, istDayStart(monthStart), rangeEnd, ...bP,
  );
  for (const inv of monthlyRows) {
    const bucket = monthlyMap.get(monthKey(inv.created_at));
    if (bucket) bucket.salesPaise += inv.total_paise;
  }
  const monthlyRevenue = [...monthlyMap.values()];

  // Payment method breakdown
  const paymentBreakdown = (await all<any>(
    `SELECT method, COUNT(*) AS count, COALESCE(SUM(amount_paise),0) AS amount_paise FROM payments
      WHERE tenant_id = ? AND status IN ('SUCCESS','PARTIALLY_REFUNDED','REFUNDED') AND created_at BETWEEN ? AND ?${bAnd}
      GROUP BY method ORDER BY amount_paise DESC`,
    auth.tenantId, rangeStart, rangeEnd, ...bP,
  )).map((r) => ({ method: r.method, count: r.count, amountPaise: r.amount_paise }));

  // Best-selling products
  const topProducts = (await all<any>(
    `SELECT ii.name, COALESCE(c.name, 'Uncategorised') AS category, SUM(ii.quantity) AS qty, SUM(ii.line_total_paise + ii.tax_paise) AS revenue_paise
       FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
       LEFT JOIN products p ON p.id = ii.product_id LEFT JOIN categories c ON c.id = p.category_id
      WHERE i.tenant_id = ? AND i.status != 'CANCELLED' AND i.created_at BETWEEN ? AND ?${branchId ? " AND i.branch_id = ?" : ""}
      GROUP BY ii.name, c.name ORDER BY revenue_paise DESC LIMIT 8`,
    auth.tenantId, rangeStart, rangeEnd, ...bP,
  )).map((r) => ({ name: r.name, category: r.category, qty: r.qty, revenuePaise: r.revenue_paise }));

  // Branch comparison
  const branchRows = (await all<any>(`SELECT id, name, code FROM branches WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at`, auth.tenantId))
    .filter((b) => !branchId || b.id === branchId);
  const branchComparison = await Promise.all(branchRows.map(async (b) => {
    const inv = await invoicePeriod({ tenantId: auth.tenantId!, branchId: b.id }, rangeStart, rangeEnd);
    const exp = await expensePeriod({ tenantId: auth.tenantId!, branchId: b.id }, rangeStart, rangeEnd);
    return { branchId: b.id, branch: b.name, code: b.code, salesPaise: inv.net, grossPaise: inv.gross, orders: inv.orders, refundsPaise: inv.refunds, discountsPaise: inv.discounts, expensesPaise: exp, avgOrderPaise: inv.orders ? Math.round(inv.net / inv.orders) : 0 };
  }));

  // Employee performance (waiters)
  const employeePerformance = (await all<any>(
    `SELECT e.id, e.name, e.role_title, COUNT(i.id) AS orders_count, COALESCE(SUM(i.total_paise),0) AS sales_paise
       FROM invoices i JOIN orders o ON o.id = i.order_id JOIN employees e ON e.id = o.waiter_id
      WHERE i.tenant_id = ? AND i.status != 'CANCELLED' AND i.created_at BETWEEN ? AND ?${branchId ? " AND i.branch_id = ?" : ""}
      GROUP BY e.id, e.name, e.role_title ORDER BY sales_paise DESC LIMIT 6`,
    auth.tenantId, rangeStart, rangeEnd, ...bP,
  )).map((r) => ({ employeeId: r.id, name: r.name, role: r.role_title, orders: r.orders_count, salesPaise: r.sales_paise }));

  // Recent orders & transactions
  const recentOrders = await all<any>(
    `SELECT o.id, o.order_number, o.status, o.total_paise, o.waiter_name, o.created_at, o.order_type, t.table_number, b.name AS branch_name
       FROM orders o LEFT JOIN tables t ON t.id = o.table_id LEFT JOIN branches b ON b.id = o.branch_id
      WHERE o.tenant_id = ?${branchId ? " AND o.branch_id = ?" : ""} ORDER BY o.created_at DESC LIMIT 8`,
    auth.tenantId, ...bP,
  );
  const recentTransactions = await all<any>(
    `SELECT p.id, p.payment_number, p.method, p.provider, p.mode, p.status, p.amount_paise, p.created_at, i.invoice_number
       FROM payments p JOIN invoices i ON i.id = p.invoice_id
      WHERE p.tenant_id = ?${branchId ? " AND p.branch_id = ?" : ""} ORDER BY p.created_at DESC LIMIT 8`,
    auth.tenantId, ...bP,
  );

  const profile = await get<any>(`SELECT trade_name, currency_symbol FROM business_profiles WHERE tenant_id = ?`, auth.tenantId);

  return c.json({
    ok: true,
    range: { from, to, today },
    branchId,
    business: profile ?? null,
    cards: {
      grossSales: { paise: tInv.gross, deltaPct: delta(tInv.gross, yInv.gross), previousPaise: yInv.gross },
      netSales: { paise: tInv.net, deltaPct: delta(tInv.net, yInv.net), previousPaise: yInv.net },
      orders: { count: tInv.orders, deltaPct: delta(tInv.orders, yInv.orders), previousCount: yInv.orders },
      avgOrderValue: { paise: tAov, deltaPct: delta(tAov, yAov), previousPaise: yAov },
      successfulPayments: { paise: tPay.collected, count: tPay.success_count },
      pendingPayments: { paise: tPay.pending + dueRow.due, count: tPay.pending_count + dueRow.c, invoiceDuePaise: dueRow.due, gatewayPendingPaise: tPay.pending },
      refunds: { paise: tInv.refunds, count: tInv.refundCount },
      expenses: { paise: tExpenses },
      discounts: { paise: tInv.discounts },
      taxes: { paise: tInv.tax },
    },
    charts: { hourlySales: hourly, dailySales, weeklyRevenue, monthlyRevenue, paymentBreakdown, topProducts, branchComparison },
    tables: {
      recentOrders, recentTransactions,
      topProducts: topProducts.slice(0, 5),
      branchPerformance: branchComparison,
      employeePerformance,
    },
  });
});

export { all, istDayStart };
export default dashboardRoutes;

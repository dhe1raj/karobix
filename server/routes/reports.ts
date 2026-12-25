import { Hono } from "hono";
import { all, get } from "../db";
import { perm, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { addDays, istDate, istDayEnd, istDayStart, round3, toCsv, weekStart } from "../lib/util";

const reportRoutes = new Hono<AppEnv>();

type Kind = "money" | "number" | "text" | "percent";
interface Col { key: string; label: string; kind?: Kind }
interface SummaryItem { label: string; value: number | string; kind?: Kind }

export const REPORT_TYPES = [
  { type: "daily-sales", title: "Daily Sales Report", description: "Invoices, gross sales, discounts, tax, refunds and net sales per day.", group: "Sales" },
  { type: "weekly-sales", title: "Weekly Sales Report", description: "Sales aggregated by week (Monday to Sunday, IST).", group: "Sales" },
  { type: "monthly-sales", title: "Monthly Sales Report", description: "Sales aggregated by calendar month.", group: "Sales" },
  { type: "product-sales", title: "Product Sales Report", description: "Quantity sold, taxable value, tax and revenue per product.", group: "Sales" },
  { type: "category-sales", title: "Category Sales Report", description: "Revenue by menu category.", group: "Sales" },
  { type: "tax", title: "Tax Report", description: "Taxable value and tax collected by GST rate.", group: "Finance" },
  { type: "payment-breakdown", title: "Payment Breakdown Report", description: "Collections and refunds by payment method and mode.", group: "Finance" },
  { type: "refunds", title: "Refund Report", description: "Every refund recorded in the period with its status and reason.", group: "Finance" },
  { type: "discounts", title: "Discount Report", description: "Discounts requested, approved, pending and rejected.", group: "Finance" },
  { type: "employee-performance", title: "Employee Performance Report", description: "Orders billed and sales by waiters and counter staff.", group: "People" },
  { type: "inventory", title: "Inventory Report", description: "Current stock, reorder status and stock value by branch.", group: "Inventory" },
  { type: "stock-movements", title: "Stock Movement Report", description: "Every stock ledger entry with quantity change and resulting balance.", group: "Inventory" },
  { type: "branch-report", title: "Branch Report", description: "Revenue, refunds and expenses compared across branches.", group: "Multi-branch" },
  { type: "expense-report", title: "Expense Report", description: "Expenses recorded in the period.", group: "Finance" },
] as const;

type ReportType = (typeof REPORT_TYPES)[number]["type"];

interface Scope { tenantId: string; branchId: string | null }

function bAnd(branchId: string | null, col: string): string {
  return branchId ? ` AND ${col} = ?` : "";
}
function bParams(branchId: string | null): any[] {
  return branchId ? [branchId] : [];
}

function timeSeries(keyOf: (iso: string) => string, invRows: any[], refRows: any[], fillKeys: string[] = []) {
  const map = new Map<string, { period: string; invoices: number; gross: number; discounts: number; tax: number; refunds: number }>();
  const bucket = (k: string) => {
    if (!map.has(k)) map.set(k, { period: k, invoices: 0, gross: 0, discounts: 0, tax: 0, refunds: 0 });
    return map.get(k)!;
  };
  for (const k of fillKeys) bucket(k);
  for (const r of invRows) {
    const b = bucket(keyOf(r.created_at));
    b.invoices++;
    b.gross += r.total_paise;
    b.discounts += r.discount_paise;
    b.tax += r.tax_paise;
  }
  for (const r of refRows) bucket(keyOf(r.processed_at)).refunds += r.amount_paise;
  return [...map.values()].sort((a, b) => a.period.localeCompare(b.period)).map((r) => ({ ...r, net: r.gross - r.refunds }));
}

async function buildReport(type: string, s: Scope, from: string, to: string): Promise<{ title: string; description: string; columns: Col[]; rows: Record<string, any>[]; summary: SummaryItem[]; note?: string }> {
  const start = istDayStart(from), end = istDayEnd(to);
  const { tenantId, branchId } = s;

  switch (type) {
    case "daily-sales":
    case "weekly-sales":
    case "monthly-sales": {
      const inv = await all<any>(`SELECT created_at, total_paise, discount_paise, tax_paise FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED' AND created_at BETWEEN ? AND ?${bAnd(branchId, "branch_id")}`, tenantId, start, end, ...bParams(branchId));
      const refs = await all<any>(`SELECT processed_at, amount_paise FROM refunds WHERE tenant_id = ? AND status = 'PROCESSED' AND processed_at BETWEEN ? AND ?${bAnd(branchId, "branch_id")}`, tenantId, start, end, ...bParams(branchId));
      let series: any[];
      let periodLabel: string;
      if (type === "daily-sales") {
        const fill: string[] = [];
        for (let d = from; d <= to; d = addDays(d, 1)) fill.push(d);
        series = timeSeries((iso) => istDate(iso), inv, refs, fill);
        periodLabel = "Date";
      } else if (type === "weekly-sales") {
        series = timeSeries((iso) => weekStart(istDate(iso)), inv, refs);
        periodLabel = "Week starting";
      } else {
        series = timeSeries((iso) => istDate(iso).slice(0, 7), inv, refs);
        periodLabel = "Month";
      }
      const rows: any[] = series.map((r) => ({ period: r.period, invoices: r.invoices, gross: r.gross, discounts: r.discounts, tax: r.tax, refunds: r.refunds, net: r.net }));
      const sum = (k: string) => rows.reduce((acc, r) => acc + (r[k] as number), 0);
      return {
        title: REPORT_TYPES.find((r) => r.type === type)!.title,
        description: REPORT_TYPES.find((r) => r.type === type)!.description,
        columns: [
          { key: "period", label: periodLabel }, { key: "invoices", label: "Invoices", kind: "number" }, { key: "gross", label: "Gross sales", kind: "money" },
          { key: "discounts", label: "Discounts", kind: "money" }, { key: "tax", label: "Tax", kind: "money" }, { key: "refunds", label: "Refunds", kind: "money" }, { key: "net", label: "Net sales", kind: "money" },
        ],
        rows,
        summary: [
          { label: "Invoices", value: sum("invoices"), kind: "number" }, { label: "Gross sales", value: sum("gross"), kind: "money" },
          { label: "Discounts", value: sum("discounts"), kind: "money" }, { label: "Tax", value: sum("tax"), kind: "money" },
          { label: "Refunds", value: sum("refunds"), kind: "money" }, { label: "Net sales", value: sum("net"), kind: "money" },
        ],
        note: "Gross sales = sum of finalized invoice totals (before round-off); net sales = gross sales minus processed refunds. Cancelled invoices are excluded.",
      };
    }
    case "product-sales": {
      const rows = (await all<any>(
        `SELECT ii.name AS product, COALESCE(c.name, 'Uncategorised') AS category, SUM(ii.quantity) AS qty,
                COALESCE(SUM(ii.line_total_paise), 0) AS taxable, COALESCE(SUM(ii.tax_paise), 0) AS tax
           FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
           LEFT JOIN products p ON p.id = ii.product_id LEFT JOIN categories c ON c.id = p.category_id
          WHERE i.tenant_id = ? AND i.status != 'CANCELLED' AND i.created_at BETWEEN ? AND ?${bAnd(branchId, "i.branch_id")}
          GROUP BY ii.name, COALESCE(c.name, 'Uncategorised') ORDER BY (COALESCE(SUM(ii.line_total_paise),0) + COALESCE(SUM(ii.tax_paise),0)) DESC`,
        tenantId, start, end, ...bParams(branchId),
      )).map((r) => ({ ...r, revenue: r.taxable + r.tax }));
      const totalRevenue = rows.reduce((acc, r) => acc + r.revenue, 0);
      return {
        title: "Product Sales Report",
        description: "Quantity sold, taxable value, tax and revenue per product.",
        columns: [{ key: "product", label: "Product" }, { key: "category", label: "Category" }, { key: "qty", label: "Qty sold", kind: "number" }, { key: "taxable", label: "Taxable value", kind: "money" }, { key: "tax", label: "Tax", kind: "money" }, { key: "revenue", label: "Revenue", kind: "money" }],
        rows,
        summary: [{ label: "Products sold", value: rows.length, kind: "number" }, { label: "Units sold", value: rows.reduce((acc, r) => acc + r.qty, 0), kind: "number" }, { label: "Revenue", value: totalRevenue, kind: "money" }],
      };
    }
    case "category-sales": {
      const rows = (await all<any>(
        `SELECT COALESCE(c.name, 'Uncategorised') AS category, SUM(ii.quantity) AS qty, COALESCE(SUM(ii.line_total_paise), 0) AS taxable, COALESCE(SUM(ii.tax_paise), 0) AS tax
           FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
           LEFT JOIN products p ON p.id = ii.product_id LEFT JOIN categories c ON c.id = p.category_id
          WHERE i.tenant_id = ? AND i.status != 'CANCELLED' AND i.created_at BETWEEN ? AND ?${bAnd(branchId, "i.branch_id")}
          GROUP BY COALESCE(c.name, 'Uncategorised') ORDER BY (COALESCE(SUM(ii.line_total_paise),0) + COALESCE(SUM(ii.tax_paise),0)) DESC`,
        tenantId, start, end, ...bParams(branchId),
      )).map((r) => ({ ...r, revenue: r.taxable + r.tax }));
      return {
        title: "Category Sales Report",
        description: "Revenue by menu category.",
        columns: [{ key: "category", label: "Category" }, { key: "qty", label: "Qty sold", kind: "number" }, { key: "taxable", label: "Taxable value", kind: "money" }, { key: "tax", label: "Tax", kind: "money" }, { key: "revenue", label: "Revenue", kind: "money" }],
        rows,
        summary: [{ label: "Revenue", value: rows.reduce((acc, r) => acc + r.revenue, 0), kind: "money" }],
      };
    }
    case "tax": {
      const rows = (await all<any>(
        `SELECT ii.tax_rate_bps AS rate_bps, COALESCE(SUM(ii.line_total_paise), 0) AS taxable, COALESCE(SUM(ii.tax_paise), 0) AS tax, COUNT(DISTINCT i.id) AS invoices
           FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
          WHERE i.tenant_id = ? AND i.status != 'CANCELLED' AND i.created_at BETWEEN ? AND ?${bAnd(branchId, "i.branch_id")}
          GROUP BY ii.tax_rate_bps ORDER BY ii.tax_rate_bps`,
        tenantId, start, end, ...bParams(branchId),
      )).map((r) => ({ rate: `${(r.rate_bps / 100).toFixed(r.rate_bps % 100 === 0 ? 0 : 2)}%`, taxable: r.taxable, tax: r.tax, invoices: r.invoices }));
      return {
        title: "Tax Report",
        description: "Taxable value and tax collected by GST rate.",
        columns: [{ key: "rate", label: "Tax rate" }, { key: "taxable", label: "Taxable value", kind: "money" }, { key: "tax", label: "Tax collected", kind: "money" }, { key: "invoices", label: "Invoices", kind: "number" }],
        rows,
        summary: [{ label: "Taxable value", value: rows.reduce((acc, r) => acc + r.taxable, 0), kind: "money" }, { label: "Tax collected", value: rows.reduce((acc, r) => acc + r.tax, 0), kind: "money" }],
        note: "Prepared from finalized invoices. Confirm applicable rates and filing treatment with your tax professional before production use.",
      };
    }
    case "payment-breakdown": {
      const collected = await all<any>(
        `SELECT method, mode, COUNT(*) AS transactions, COALESCE(SUM(amount_paise), 0) AS amount
           FROM payments WHERE tenant_id = ? AND status IN ('SUCCESS','PARTIALLY_REFUNDED','REFUNDED') AND created_at BETWEEN ? AND ?${bAnd(branchId, "branch_id")}
          GROUP BY method, mode`,
        tenantId, start, end, ...bParams(branchId),
      );
      const refunds = await all<any>(
        `SELECT p.method, p.mode, COALESCE(SUM(r.amount_paise), 0) AS refunds FROM refunds r JOIN payments p ON p.id = r.payment_id
          WHERE r.tenant_id = ? AND r.status = 'PROCESSED' AND r.processed_at BETWEEN ? AND ?${bAnd(branchId, "r.branch_id")}
          GROUP BY p.method, p.mode`,
        tenantId, start, end, ...bParams(branchId),
      );
      const map = new Map<string, any>();
      for (const c of collected) map.set(`${c.method}|${c.mode}`, { method: c.method, mode: c.mode, transactions: c.transactions, collected: c.amount, refunds: 0 });
      for (const r of refunds) {
        const key = `${r.method}|${r.mode}`;
        if (!map.has(key)) map.set(key, { method: r.method, mode: r.mode, transactions: 0, collected: 0, refunds: 0 });
        map.get(key).refunds = r.refunds;
      }
      const rows = [...map.values()].map((r) => ({ ...r, net: r.collected - r.refunds })).sort((a, b) => b.collected - a.collected);
      return {
        title: "Payment Breakdown Report",
        description: "Collections and refunds by payment method and mode.",
        columns: [{ key: "method", label: "Method" }, { key: "mode", label: "Mode" }, { key: "transactions", label: "Transactions", kind: "number" }, { key: "collected", label: "Collected", kind: "money" }, { key: "refunds", label: "Refunds", kind: "money" }, { key: "net", label: "Net", kind: "money" }],
        rows,
        summary: [{ label: "Collected", value: rows.reduce((acc, r) => acc + r.collected, 0), kind: "money" }, { label: "Refunds", value: rows.reduce((acc, r) => acc + r.refunds, 0), kind: "money" }, { label: "Net", value: rows.reduce((acc, r) => acc + r.net, 0), kind: "money" }],
        note: "Mode SANDBOX = simulated gateway payment (not verified by a provider). Mode COUNTER = recorded by staff at the counter.",
      };
    }
    case "refunds": {
      const rows = await all<any>(
        `SELECT r.refund_number, r.created_at, i.invoice_number, p.method, r.mode, r.amount_paise, r.status, r.reason, COALESCE(a.name, '-') AS approved_by
           FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN invoices i ON i.id = r.invoice_id LEFT JOIN users a ON a.id = r.approved_by
          WHERE r.tenant_id = ? AND r.created_at BETWEEN ? AND ?${bAnd(branchId, "r.branch_id")} ORDER BY r.created_at DESC`,
        tenantId, start, end, ...bParams(branchId),
      );
      return {
        title: "Refund Report",
        description: "Every refund recorded in the period with its status and reason.",
        columns: [{ key: "refund_number", label: "Refund no." }, { key: "created_at", label: "Date" }, { key: "invoice_number", label: "Invoice" }, { key: "method", label: "Method" }, { key: "mode", label: "Mode" }, { key: "amount_paise", label: "Amount", kind: "money" }, { key: "status", label: "Status" }, { key: "reason", label: "Reason" }, { key: "approved_by", label: "Approved by" }],
        rows,
        summary: [{ label: "Refunds requested", value: rows.length, kind: "number" }, { label: "Processed amount", value: rows.filter((r) => r.status === "PROCESSED").reduce((acc, r) => acc + r.amount_paise, 0), kind: "money" }],
      };
    }
    case "discounts": {
      const rows = (await all<any>(
        `SELECT d.created_at, i.invoice_number, d.type, d.value, d.amount_paise, d.status, d.reason, COALESCE(u.name, '-') AS requested_by, COALESCE(a.name, '-') AS approved_by
           FROM discounts d JOIN invoices i ON i.id = d.invoice_id LEFT JOIN users u ON u.id = d.requested_by LEFT JOIN users a ON a.id = d.approved_by
          WHERE d.tenant_id = ? AND d.created_at BETWEEN ? AND ?${bAnd(branchId, "d.branch_id")} ORDER BY d.created_at DESC`,
        tenantId, start, end, ...bParams(branchId),
      )).map((r) => ({ ...r, value_label: r.type === "PERCENT" ? `${r.value / 100}%` : `₹${(r.value / 100).toFixed(2)}` }));
      return {
        title: "Discount Report",
        description: "Discounts requested, approved, pending and rejected.",
        columns: [{ key: "created_at", label: "Date" }, { key: "invoice_number", label: "Invoice" }, { key: "type", label: "Type" }, { key: "value_label", label: "Value" }, { key: "amount_paise", label: "Amount", kind: "money" }, { key: "status", label: "Status" }, { key: "reason", label: "Reason" }, { key: "requested_by", label: "Requested by" }, { key: "approved_by", label: "Approved by" }],
        rows,
        summary: [{ label: "Discounts approved", value: rows.filter((r) => r.status === "APPROVED").reduce((acc, r) => acc + r.amount_paise, 0), kind: "money" }, { label: "Pending requests", value: rows.filter((r) => r.status === "PENDING").length, kind: "number" }],
      };
    }
    case "employee-performance": {
      const rows = (await all<any>(
        `SELECT e.name AS employee, e.role_title AS role, br.name AS branch, COUNT(i.id) AS orders, COALESCE(SUM(i.total_paise), 0) AS sales
           FROM invoices i JOIN orders o ON o.id = i.order_id JOIN employees e ON e.id = o.waiter_id JOIN branches br ON br.id = i.branch_id
          WHERE i.tenant_id = ? AND i.status != 'CANCELLED' AND i.created_at BETWEEN ? AND ?${bAnd(branchId, "i.branch_id")}
          GROUP BY e.id, e.name, e.role_title, br.name ORDER BY sales DESC`,
        tenantId, start, end, ...bParams(branchId),
      )).map((r) => ({ ...r, avgOrder: r.orders ? Math.round(r.sales / r.orders) : 0 }));
      return {
        title: "Employee Performance Report",
        description: "Orders billed and sales by waiters and counter staff.",
        columns: [{ key: "employee", label: "Employee" }, { key: "role", label: "Role" }, { key: "branch", label: "Branch" }, { key: "orders", label: "Orders billed", kind: "number" }, { key: "sales", label: "Sales", kind: "money" }, { key: "avgOrder", label: "Avg order", kind: "money" }],
        rows,
        summary: [{ label: "Total sales", value: rows.reduce((acc, r) => acc + r.sales, 0), kind: "money" }, { label: "Orders billed", value: rows.reduce((acc, r) => acc + r.orders, 0), kind: "number" }],
      };
    }
    case "inventory": {
      const rows = (await all<any>(
        `SELECT b.name AS branch, i.name AS ingredient, i.unit, COALESCE(sb.quantity, 0) AS stock, i.reorder_level, i.cost_per_unit_paise AS unit_cost
           FROM ingredients i CROSS JOIN branches b
           LEFT JOIN stock_balances sb ON sb.ingredient_id = i.id AND sb.branch_id = b.id
          WHERE i.tenant_id = ? AND i.is_active = 1 AND b.is_active = 1${branchId ? " AND b.id = ?" : ""}
          ORDER BY b.name, i.name`,
        tenantId, ...bParams(branchId),
      )).map((r) => ({
        ...r,
        stock: round3(r.stock),
        status: r.reorder_level > 0 && r.stock <= r.reorder_level ? "LOW" : "OK",
        stock_value: Math.round(r.stock * r.unit_cost),
      }));
      return {
        title: "Inventory Report",
        description: "Current stock, reorder status and stock value by branch.",
        columns: [{ key: "branch", label: "Branch" }, { key: "ingredient", label: "Ingredient" }, { key: "unit", label: "Unit" }, { key: "stock", label: "Stock", kind: "number" }, { key: "reorder_level", label: "Reorder level", kind: "number" }, { key: "status", label: "Status" }, { key: "unit_cost", label: "Cost per unit", kind: "money" }, { key: "stock_value", label: "Stock value", kind: "money" }],
        rows,
        summary: [{ label: "Stock value", value: rows.reduce((acc, r) => acc + r.stock_value, 0), kind: "money" }, { label: "Low-stock items", value: rows.filter((r) => r.status === "LOW").length, kind: "number" }],
        note: "Cost per unit is stored in paise per base unit (g / ml / pcs).",
      };
    }
    case "stock-movements": {
      const rows = await all<any>(
        `SELECT m.created_at, b.name AS branch, i.name AS ingredient, m.movement_type, m.quantity_delta, m.balance_after, i.unit, COALESCE(m.reason, '') AS reason, COALESCE(u.name, 'System') AS created_by
           FROM stock_movements m JOIN ingredients i ON i.id = m.ingredient_id JOIN branches b ON b.id = m.branch_id LEFT JOIN users u ON u.id = m.created_by
          WHERE m.tenant_id = ? AND m.created_at BETWEEN ? AND ?${bAnd(branchId, "m.branch_id")}
          ORDER BY m.created_at DESC, m.rowid DESC LIMIT 2000`,
        tenantId, start, end, ...bParams(branchId),
      );
      return {
        title: "Stock Movement Report",
        description: "Every stock ledger entry with quantity change and resulting balance.",
        columns: [{ key: "created_at", label: "Date" }, { key: "branch", label: "Branch" }, { key: "ingredient", label: "Ingredient" }, { key: "movement_type", label: "Type" }, { key: "quantity_delta", label: "Qty change", kind: "number" }, { key: "balance_after", label: "Balance after", kind: "number" }, { key: "unit", label: "Unit" }, { key: "reason", label: "Reason" }, { key: "created_by", label: "By" }],
        rows,
        summary: [{ label: "Movements", value: rows.length, kind: "number" }],
        note: "Opening stock and seeded purchase receipts carry the seed timestamp. Movements are append-only.",
      };
    }
    case "branch-report": {
      const branches = await all<any>(`SELECT id, name, code FROM branches WHERE tenant_id = ? AND is_active = 1${branchId ? " AND id = ?" : ""} ORDER BY name`, tenantId, ...bParams(branchId));
      const rows: any[] = await Promise.all(branches.map(async (b) => {
        const inv = await get<any>(
          `SELECT COUNT(*) AS invoices, COALESCE(SUM(total_paise),0) AS gross, COALESCE(SUM(discount_paise),0) AS discounts, COALESCE(SUM(tax_paise),0) AS tax FROM invoices WHERE tenant_id = ? AND branch_id = ? AND status != 'CANCELLED' AND created_at BETWEEN ? AND ?`,
          tenantId, b.id, start, end,
        )!;
        const refunds = (await get<{ s: number }>(`SELECT COALESCE(SUM(amount_paise),0) AS s FROM refunds WHERE tenant_id = ? AND branch_id = ? AND status = 'PROCESSED' AND processed_at BETWEEN ? AND ?`, tenantId, b.id, start, end))!.s;
        const expenses = (await get<{ s: number }>(`SELECT COALESCE(SUM(amount_paise),0) AS s FROM expenses WHERE tenant_id = ? AND branch_id = ? AND paid_at BETWEEN ? AND ?`, tenantId, b.id, start, end))!.s;
        const net = inv.gross - refunds;
        return { branch: b.name, code: b.code, invoices: inv.invoices, gross: inv.gross, discounts: inv.discounts, tax: inv.tax, refunds, net, expenses, netAfterExpenses: net - expenses };
      }));
      const sum = (k: string) => rows.reduce((acc, r) => acc + (r[k] as number), 0);
      return {
        title: "Branch Report",
        description: "Revenue, refunds and expenses compared across branches.",
        columns: [{ key: "branch", label: "Branch" }, { key: "code", label: "Code" }, { key: "invoices", label: "Invoices", kind: "number" }, { key: "gross", label: "Gross sales", kind: "money" }, { key: "discounts", label: "Discounts", kind: "money" }, { key: "tax", label: "Tax", kind: "money" }, { key: "refunds", label: "Refunds", kind: "money" }, { key: "net", label: "Net sales", kind: "money" }, { key: "expenses", label: "Expenses", kind: "money" }, { key: "netAfterExpenses", label: "Net after expenses", kind: "money" }],
        rows,
        summary: [{ label: "Net sales", value: sum("net"), kind: "money" }, { label: "Expenses", value: sum("expenses"), kind: "money" }, { label: "Net after expenses", value: sum("netAfterExpenses"), kind: "money" }],
      };
    }
    case "expense-report": {
      const rows = await all<any>(
        `SELECT e.paid_at, e.category, COALESCE(e.description, '') AS description, COALESCE(e.vendor, '') AS vendor, b.name AS branch, e.payment_method, e.amount_paise
           FROM expenses e JOIN branches b ON b.id = e.branch_id
          WHERE e.tenant_id = ? AND e.paid_at BETWEEN ? AND ?${bAnd(branchId, "e.branch_id")} ORDER BY e.paid_at DESC`,
        tenantId, start, end, ...bParams(branchId),
      );
      const byCategory = new Map<string, number>();
      for (const r of rows) byCategory.set(r.category, (byCategory.get(r.category) || 0) + r.amount_paise);
      return {
        title: "Expense Report",
        description: "Expenses recorded in the period.",
        columns: [{ key: "paid_at", label: "Date" }, { key: "category", label: "Category" }, { key: "description", label: "Description" }, { key: "vendor", label: "Vendor" }, { key: "branch", label: "Branch" }, { key: "payment_method", label: "Method" }, { key: "amount_paise", label: "Amount", kind: "money" }],
        rows,
        summary: [{ label: "Total expenses", value: rows.reduce((acc, r) => acc + r.amount_paise, 0), kind: "money" }, ...[...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ label: k, value: v, kind: "money" as Kind }))],
      };
    }
    default:
      throw new Error("Unknown report");
  }
}

function csvValue(v: any, kind?: Kind): string {
  if (v === null || v === undefined) return "";
  if (kind === "money") return (Number(v) / 100).toFixed(2);
  return String(v);
}

reportRoutes.get("/api/reports", perm("reports.view"), (c) => {
  return c.json({ ok: true, reports: REPORT_TYPES });
});

reportRoutes.get("/api/reports/:type", perm("reports.view"), async (c) => {
  const auth = c.get("auth")!;
  const type = c.req.param("type");
  if (!REPORT_TYPES.some((r) => r.type === type)) fail(404, "Report not found", "NOT_FOUND");
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const today = istDate();
  let to = /^\d{4}-\d{2}-\d{2}$/.test(String(c.req.query("to") ?? "")) ? String(c.req.query("to")) : today;
  let from = /^\d{4}-\d{2}-\d{2}$/.test(String(c.req.query("from") ?? "")) ? String(c.req.query("from")) : addDays(to, -29);
  if (from > to) [from, to] = [to, from];
  if (addDays(from, 366) < to) from = addDays(to, -366);
  const report = await buildReport(type, { tenantId: auth.tenantId!, branchId }, from, to);

  if (c.req.query("format") === "csv") {
    const records = report.rows.map((r) => {
      const o: Record<string, unknown> = {};
      for (const col of report.columns) o[col.label] = csvValue(r[col.key], col.kind);
      return o;
    });
    // Use headers even when there are no rows.
    let csv = toCsv(records);
    if (!records.length) csv = report.columns.map((col) => col.label).join(",");
    return c.body(csv, 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="karobix-${type}-${from}_${to}.csv"`,
    });
  }
  const branch = branchId ? await get<any>(`SELECT id, name, code FROM branches WHERE id = ?`, branchId) : null;
  const tenant = await get<any>(`SELECT t.name, bp.trade_name, bp.gstin FROM tenants t LEFT JOIN business_profiles bp ON bp.tenant_id = t.id WHERE t.id = ?`, auth.tenantId);
  return c.json({ ok: true, type, ...report, meta: { from, to, branchId, branch, tenant, generatedAt: new Date().toISOString(), generatedBy: auth.user.name } });
});

import { fail } from "../lib/util";
export default reportRoutes;

import { Hono } from "hono";
import { all, get, run } from "../db";
import { audit } from "../lib/audit";
import { perm, requireBranch, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail, istDayEnd, istDayStart, now, optStr, reqInt, reqStr, uid } from "../lib/util";

const expenseRoutes = new Hono<AppEnv>();

const METHODS = ["CASH", "UPI", "CARD", "BANK", "OTHER"];

expenseRoutes.get("/api/expenses", perm("expenses.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const from = c.req.query("from");
  const to = c.req.query("to");
  const category = c.req.query("category");
  const q = (c.req.query("q") ?? "").trim();
  const where: string[] = ["e.tenant_id = ?"];
  const params: any[] = [auth.tenantId];
  if (branchId) { where.push("e.branch_id = ?"); params.push(branchId); }
  if (from) { where.push("e.paid_at >= ?"); params.push(istDayStart(String(from))); }
  if (to) { where.push("e.paid_at <= ?"); params.push(istDayEnd(String(to))); }
  if (category) { where.push("e.category = ?"); params.push(category); }
  if (q) { where.push("(e.description LIKE ? OR e.vendor LIKE ? OR e.category LIKE ?)"); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const base = `FROM expenses e LEFT JOIN branches b ON b.id = e.branch_id LEFT JOIN users u ON u.id = e.created_by WHERE ${where.join(" AND ")}`;
  const items = await all<any>(`SELECT e.*, b.name AS branch_name, u.name AS created_by_name ${base} ORDER BY e.paid_at DESC, e.rowid DESC LIMIT 500`, ...params);
  const byCategory = await all<any>(`SELECT e.category, COUNT(*) AS count, COALESCE(SUM(e.amount_paise),0) AS amount_paise ${base} GROUP BY e.category ORDER BY amount_paise DESC`, ...params);
  const total = byCategory.reduce((s, r) => s + r.amount_paise, 0);
  const categories = (await all<any>(`SELECT DISTINCT category FROM expenses WHERE tenant_id = ? ORDER BY category`, auth.tenantId)).map((r) => r.category);
  return c.json({ ok: true, items, summary: { totalPaise: total, count: items.length, byCategory }, categories });
});

function expenseInput(body: any) {
  const category = reqStr(body, "category", { max: 60 });
  const amountPaise = reqInt(body, "amountPaise", { min: 1, max: 1_000_000_000 });
  const method = String(body.paymentMethod ?? "CASH").toUpperCase();
  if (!METHODS.includes(method)) fail(400, "Invalid payment method", "VALIDATION");
  return {
    category,
    description: optStr(body, "description", { max: 240 }),
    amountPaise,
    method,
    vendor: optStr(body, "vendor", { max: 120 }),
    paidAt: body.paidAt ? new Date(String(body.paidAt)) : new Date(),
  };
}

expenseRoutes.post("/api/expenses", perm("expenses.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  // The form says "All branches" records against the first branch; honour that for tenant-wide roles.
  let branchId: string;
  if (body.branchId || auth.roleScope === "branch") {
    branchId = await requireBranch(auth, body.branchId);
  } else {
    const first = await get<{ id: string }>(`SELECT id FROM branches WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at, id LIMIT 1`, auth.tenantId);
    if (!first) fail(400, "Create a branch before recording an expense", "BRANCH_REQUIRED");
    branchId = first.id;
  }
  const input = expenseInput(body);
  if (Number.isNaN(input.paidAt.getTime())) fail(400, "Enter a valid expense date", "VALIDATION");
  const id = uid();
  await run(
    `INSERT INTO expenses (id, tenant_id, branch_id, category, description, amount_paise, payment_method, vendor, paid_at, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    id, auth.tenantId, branchId, input.category, input.description, input.amountPaise, input.method, input.vendor, input.paidAt.toISOString(), auth.user.id, now(),
  );
  await audit(c, "EXPENSE_CREATED", "expense", id, { category: input.category, amountPaise: input.amountPaise, method: input.method, vendor: input.vendor }, branchId);
  return c.json({ ok: true, id }, 201);
});

expenseRoutes.put("/api/expenses/:id", perm("expenses.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM expenses WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Expense not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id !== auth.branchId) fail(403, "This expense belongs to another branch", "FORBIDDEN");
  const body = await c.req.json().catch(() => ({}));
  const category = optStr(body, "category", { max: 60 }) ?? row.category;
  const amountPaise = reqInt(body, "amountPaise", { min: 1, max: 1_000_000_000, default: row.amount_paise });
  const method = String(body.paymentMethod ?? row.payment_method).toUpperCase();
  if (!METHODS.includes(method)) fail(400, "Invalid payment method", "VALIDATION");
  const paidAt = body.paidAt ? new Date(String(body.paidAt)) : new Date(row.paid_at);
  if (Number.isNaN(paidAt.getTime())) fail(400, "Enter a valid expense date", "VALIDATION");
  await run(
    `UPDATE expenses SET category = ?, description = ?, amount_paise = ?, payment_method = ?, vendor = ?, paid_at = ? WHERE id = ?`,
    category, body.description !== undefined ? optStr(body, "description", { max: 240 }) : row.description, amountPaise, method,
    body.vendor !== undefined ? optStr(body, "vendor", { max: 120 }) : row.vendor, paidAt.toISOString(), id,
  );
  await audit(c, "EXPENSE_UPDATED", "expense", id, { category, amountPaise, oldAmountPaise: row.amount_paise }, row.branch_id);
  return c.json({ ok: true });
});

expenseRoutes.delete("/api/expenses/:id", perm("expenses.manage"), async (c) => {
  const auth = c.get("auth")!;
  const row = await get<any>(`SELECT * FROM expenses WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!row) fail(404, "Expense not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id !== auth.branchId) fail(403, "This expense belongs to another branch", "FORBIDDEN");
  await run(`DELETE FROM expenses WHERE id = ?`, row.id);
  await audit(c, "EXPENSE_DELETED", "expense", row.id, { category: row.category, amountPaise: row.amount_paise, vendor: row.vendor }, row.branch_id);
  return c.json({ ok: true });
});

export default expenseRoutes;

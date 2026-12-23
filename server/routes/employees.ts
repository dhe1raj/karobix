import { Hono } from "hono";
import { all, get, run, tx } from "../db";
import { audit } from "../lib/audit";
import { perm, requireBranch, resolveBranchFilter, type AppEnv, type Auth } from "../lib/auth";
import { fail, isEmail, istDate, now, optStr, reqBool, reqInt, reqStr, safeJson, uid } from "../lib/util";
import { assertPasswordPolicy } from "./auth";

const employeeRoutes = new Hono<AppEnv>();

const BRANCH_ROLES = ["branch_manager", "cashier", "waiter", "kitchen", "inventory_manager"];
const TENANT_ROLES = ["admin", "accountant", "auditor"];

function assignableRole(roleCode: string, auth: Auth): { id: string; code: string; scope: string } {
  const role = get<any>(`SELECT id, code, scope FROM roles WHERE code = ?`, roleCode);
  if (!role || role.code === "owner" || role.code === "platform_admin") fail(400, "This role cannot be assigned", "VALIDATION");
  if (role.scope === "tenant" && !["owner", "admin"].includes(auth.roleCode ?? "")) {
    fail(403, "Only an owner or company administrator can assign company-wide roles", "FORBIDDEN");
  }
  return role;
}

function employeeRows(auth: Auth, branchId: string | null) {
  const today = istDate();
  return all<any>(
    `SELECT e.*, b.name AS branch_name, u.email AS login_email, u.last_login_at, u.is_active AS user_active,
            r.code AS role_code, r.name AS role_name, r.scope AS role_scope, ur.id AS user_role_id,
            (SELECT a.status FROM attendance a WHERE a.employee_id = e.id AND a.work_date = ?) AS today_status,
            (SELECT COALESCE(SUM(i.total_paise), 0) FROM invoices i JOIN orders o ON o.id = i.order_id WHERE o.waiter_id = e.id AND i.status != 'CANCELLED') AS sales_paise,
            (SELECT COUNT(*) FROM invoices i JOIN orders o ON o.id = i.order_id WHERE o.waiter_id = e.id AND i.status != 'CANCELLED') AS orders_count
       FROM employees e
       LEFT JOIN branches b ON b.id = e.branch_id
       LEFT JOIN users u ON u.id = e.user_id
       LEFT JOIN user_roles ur ON ur.user_id = e.user_id AND ur.tenant_id = e.tenant_id
       LEFT JOIN roles r ON r.id = ur.role_id
      WHERE e.tenant_id = ? AND (? IS NULL OR e.branch_id = ?)
      ORDER BY e.is_active DESC, e.name`,
    today, auth.tenantId, branchId, branchId,
  ).map((e) => ({
    ...e,
    is_active: !!e.is_active,
    sales_paise: e.sales_paise ?? 0,
    orders_count: e.orders_count ?? 0,
    has_login: !!e.user_id,
  }));
}

employeeRoutes.get("/api/employees", perm("employees.view", "attendance.view"), (c) => {
  const auth = c.get("auth")!;
  const branchId = resolveBranchFilter(auth, c.req.query("branchId"));
  const q = (c.req.query("q") ?? "").toLowerCase();
  let items = employeeRows(auth, branchId);
  if (q) items = items.filter((e) => `${e.name} ${e.code} ${e.role_title} ${e.login_email ?? ""}`.toLowerCase().includes(q));
  return c.json({ ok: true, items });
});

employeeRoutes.get("/api/roles", perm("employees.view", "employees.manage"), (c) => {
  const roles = all<any>(`SELECT * FROM roles WHERE code != 'platform_admin' ORDER BY scope DESC, name`);
  return c.json({
    ok: true,
    roles: roles.map((r) => ({
      ...r,
      assignable: r.code !== "owner",
      permissions: all<{ code: string; description: string }>(
        `SELECT p.code, p.description FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ? ORDER BY p.code`,
        r.id,
      ),
    })),
  });
});

employeeRoutes.post("/api/employees", perm("employees.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { min: 2, max: 80 });
  const roleCode = reqStr(body, "roleCode", { max: 40 });
  const role = assignableRole(roleCode, auth);
  const branchId = requireBranch(auth, body.branchId);
  const email = optStr(body, "email", { max: 120 })?.toLowerCase() ?? null;
  const password = typeof body.password === "string" ? body.password : "";
  if (email) {
    if (!isEmail(email)) fail(400, "Enter a valid email address", "VALIDATION");
    if (!password) fail(400, "A password is required when email login is enabled", "VALIDATION");
    assertPasswordPolicy(password);
  }
  const phone = optStr(body, "phone", { max: 20 });
  const salaryPaise = reqInt(body, "salaryPaise", { min: 0, max: 1_000_000_000, default: 0 });

  // Hash the password before opening the synchronous transaction.
  const existingUserRow = email ? get<any>(`SELECT id FROM users WHERE email = ?`, email) : null;
  const passwordHash = email && !existingUserRow ? await Bun.password.hash(password, { algorithm: "argon2id" }) : null;

  const result = tx(() => {
    let userId: string | null = null;
    if (email) {
      let user = existingUserRow;
      if (user) {
        if (get(`SELECT id FROM tenant_users WHERE tenant_id = ? AND user_id = ?`, auth.tenantId, user.id)) {
          fail(409, "This email already belongs to a member of your organisation", "EMAIL_TAKEN");
        }
      } else {
        userId = uid();
        run(`INSERT INTO users (id, email, name, phone, password_hash, created_at) VALUES (?,?,?,?,?,?)`, userId, email, name, phone, passwordHash, now());
        user = { id: userId };
      }
      userId = user.id;
      run(`INSERT INTO tenant_users (id, tenant_id, user_id, status, created_at) VALUES (?,?,?,?,?)`, uid(), auth.tenantId, userId, "active", now());
      run(`INSERT INTO user_roles (id, tenant_id, user_id, role_id, branch_id, created_at) VALUES (?,?,?,?,?,?)`, uid(), auth.tenantId, userId, role.id, role.scope === "branch" ? branchId : null, now());
    }
    // Sequential employee code per tenant.
    let seq = (get<{ c: number }>(`SELECT COUNT(*) AS c FROM employees WHERE tenant_id = ?`, auth.tenantId)?.c ?? 0) + 1;
    let code = optStr(body, "code", { max: 20 }) ?? `EMP${String(seq).padStart(3, "0")}`;
    while (get(`SELECT id FROM employees WHERE tenant_id = ? AND code = ?`, auth.tenantId, code)) {
      seq++;
      code = `EMP${String(seq).padStart(3, "0")}`;
    }
    const id = uid();
    run(
      `INSERT INTO employees (id, tenant_id, branch_id, user_id, code, name, role_title, phone, email, salary_paise, joined_at, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, auth.tenantId, branchId, userId, code, name, optStr(body, "roleTitle", { max: 60 }) ?? roleCode.split("_").map((s) => s[0].toUpperCase() + s.slice(1)).join(" "), phone, email, salaryPaise, optStr(body, "joinedAt", { max: 10 }) ?? istDate(), 1, now(),
    );
    return { id, code, userId };
  });
  audit(c, "EMPLOYEE_CREATED", "employee", result.id, { name, roleCode, branchId, loginEnabled: !!result.userId, code: result.code }, branchId);
  if (result.userId) audit(c, "ROLE_ASSIGNED", "employee", result.id, { roleCode, branchId }, branchId);
  return c.json({ ok: true, id: result.id, code: result.code, loginEnabled: !!result.userId }, 201);
});

employeeRoutes.put("/api/employees/:id", perm("employees.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const emp = get<any>(`SELECT * FROM employees WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!emp) fail(404, "Employee not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const branchId = body.branchId ? requireBranch(auth, String(body.branchId)) : emp.branch_id;
  const isActive = body.isActive !== undefined ? reqBool(body.isActive) : !!emp.is_active;
  const roleCode = optStr(body, "roleCode", { max: 40 });
  let role: { id: string; code: string; scope: string } | null = null;
  if (roleCode) {
    role = assignableRole(roleCode, auth);
    if (!emp.user_id) fail(400, "This employee has no login. Add an email login before changing the role.", "NO_LOGIN");
  }
  if (!isActive && emp.user_id === auth.user.id) fail(409, "You cannot deactivate your own account", "VALIDATION");

  tx(() => {
    run(
      `UPDATE employees SET name = ?, role_title = ?, phone = ?, email = ?, salary_paise = ?, branch_id = ?, is_active = ?, joined_at = ? WHERE id = ?`,
      optStr(body, "name", { max: 80 }) ?? emp.name, body.roleTitle !== undefined ? optStr(body, "roleTitle", { max: 60 }) : emp.role_title,
      body.phone !== undefined ? optStr(body, "phone", { max: 20 }) : emp.phone, body.email !== undefined ? optStr(body, "email", { max: 120 }) : emp.email,
      reqInt(body, "salaryPaise", { min: 0, max: 1_000_000_000, default: emp.salary_paise }), branchId, isActive ? 1 : 0,
      optStr(body, "joinedAt", { max: 10 }) ?? emp.joined_at, id,
    );
    if (emp.user_id) {
      const ur = get<any>(`SELECT ur.*, r.scope FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? AND ur.tenant_id = ?`, emp.user_id, auth.tenantId);
      if (ur) {
        const nextRoleId = role ? role.id : ur.role_id;
        const nextScope = role ? role.scope : ur.scope;
        run(`UPDATE user_roles SET role_id = ?, branch_id = ? WHERE id = ?`, nextRoleId, nextScope === "branch" ? branchId : null, ur.id);
        if (nextScope === "branch" && !branchId) fail(400, "Select a branch for a branch role", "VALIDATION");
      }
      run(`UPDATE tenant_users SET status = ? WHERE tenant_id = ? AND user_id = ?`, isActive ? "active" : "disabled", auth.tenantId, emp.user_id);
      run(`UPDATE users SET is_active = ? WHERE id = ?`, isActive ? 1 : 0, emp.user_id);
      if (!isActive) run(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`, now(), emp.user_id);
    }
  });
  audit(c, "EMPLOYEE_UPDATED", "employee", id, { name: optStr(body, "name") ?? emp.name, branchId, isActive }, branchId);
  if (role) audit(c, "ROLE_CHANGED", "employee", id, { roleCode: role.code, branchId }, branchId);
  return c.json({ ok: true });
});

employeeRoutes.post("/api/employees/:id/reset-password", perm("employees.manage"), async (c) => {
  const auth = c.get("auth")!;
  const emp = get<any>(`SELECT * FROM employees WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!emp) fail(404, "Employee not found", "NOT_FOUND");
  if (!emp.user_id) fail(400, "This employee does not have a login", "NO_LOGIN");
  const body = await c.req.json().catch(() => ({}));
  const pw = String(body.newPassword ?? "");
  assertPasswordPolicy(pw, "New password");
  run(`UPDATE users SET password_hash = ? WHERE id = ?`, await Bun.password.hash(pw, { algorithm: "argon2id" }), emp.user_id);
  run(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`, now(), emp.user_id);
  audit(c, "PASSWORD_RESET", "employee", emp.id, { employeeName: emp.name, byAdmin: true }, emp.branch_id);
  return c.json({ ok: true });
});

employeeRoutes.get("/api/employees/:id/activity", perm("employees.view", "audit.view"), (c) => {
  const auth = c.get("auth")!;
  const emp = get<any>(
    `SELECT e.*, b.name AS branch_name, u.email AS login_email, r.code AS role_code, r.name AS role_name
       FROM employees e LEFT JOIN branches b ON b.id = e.branch_id LEFT JOIN users u ON u.id = e.user_id
       LEFT JOIN user_roles ur ON ur.user_id = e.user_id AND ur.tenant_id = e.tenant_id LEFT JOIN roles r ON r.id = ur.role_id
      WHERE e.id = ? AND e.tenant_id = ?`, c.req.param("id"), auth.tenantId,
  );
  if (!emp) fail(404, "Employee not found", "NOT_FOUND");
  const today = istDate();
  const sales = get<any>(
    `SELECT COUNT(*) AS orders_count, COALESCE(SUM(i.total_paise),0) AS sales_paise, COALESCE(AVG(i.total_paise),0) AS avg_order_paise
       FROM invoices i JOIN orders o ON o.id = i.order_id WHERE o.waiter_id = ? AND i.status != 'CANCELLED'`, emp.id,
  );
  const logs = emp.user_id
    ? all<any>(`SELECT * FROM audit_logs WHERE tenant_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 100`, auth.tenantId, emp.user_id).map((l) => ({ ...l, metadata: safeJson(l.metadata_json, {}) }))
    : [];
  const discountsRequested = emp.user_id ? all<any>(`SELECT d.*, i.invoice_number FROM discounts d JOIN invoices i ON i.id = d.invoice_id WHERE d.tenant_id = ? AND d.requested_by = ? ORDER BY d.created_at DESC LIMIT 20`, auth.tenantId, emp.user_id) : [];
  const attendance = all<any>(`SELECT * FROM attendance WHERE employee_id = ? ORDER BY work_date DESC LIMIT 14`, emp.id);
  return c.json({
    ok: true, employee: { ...emp, is_active: !!emp.is_active },
    summary: { ordersCount: sales.orders_count, salesPaise: Math.round(sales.sales_paise), avgOrderPaise: Math.round(sales.avg_order_paise), discountsCount: discountsRequested.length, auditEvents: logs.length },
    logs, discounts: discountsRequested, attendance, today,
  });
});

// ---------- Attendance ----------
employeeRoutes.get("/api/attendance", perm("attendance.view", "employees.view"), (c) => {
  const auth = c.get("auth")!;
  const branchId = resolveBranchFilter(auth, c.req.query("branchId"));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(c.req.query("date") ?? "")) ? String(c.req.query("date")) : istDate();
  const rows = all<any>(
    `SELECT e.id AS employee_id, e.name, e.code, e.role_title, e.branch_id, b.name AS branch_name, e.is_active,
            a.id AS attendance_id, a.status, a.check_in, a.check_out, a.notes
       FROM employees e LEFT JOIN branches b ON b.id = e.branch_id
       LEFT JOIN attendance a ON a.employee_id = e.id AND a.work_date = ?
      WHERE e.tenant_id = ? AND e.is_active = 1 AND (? IS NULL OR e.branch_id = ?)
      ORDER BY b.name, e.name`,
    date, auth.tenantId, branchId, branchId,
  );
  const summary = {
    total: rows.length,
    present: rows.filter((r) => r.status === "PRESENT").length,
    absent: rows.filter((r) => r.status === "ABSENT").length,
    halfDay: rows.filter((r) => r.status === "HALF_DAY").length,
    leave: rows.filter((r) => r.status === "LEAVE").length,
    notMarked: rows.filter((r) => !r.status).length,
  };
  return c.json({ ok: true, date, items: rows, summary });
});

employeeRoutes.post("/api/attendance", perm("attendance.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const employeeId = reqStr(body, "employeeId");
  const emp = get<any>(`SELECT * FROM employees WHERE id = ? AND tenant_id = ?`, employeeId, auth.tenantId);
  if (!emp) fail(404, "Employee not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && emp.branch_id !== auth.branchId) fail(403, "This employee belongs to another branch", "FORBIDDEN");
  const workDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.workDate ?? "")) ? String(body.workDate) : istDate();
  const status = String(body.status ?? "");
  if (!["PRESENT", "ABSENT", "HALF_DAY", "LEAVE"].includes(status)) fail(400, "Invalid attendance status", "VALIDATION");
  run(
    `INSERT INTO attendance (id, tenant_id, branch_id, employee_id, work_date, check_in, check_out, status, notes) VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT(employee_id, work_date) DO UPDATE SET status = excluded.status, check_in = excluded.check_in, check_out = excluded.check_out, notes = excluded.notes`,
    uid(), auth.tenantId, emp.branch_id, employeeId, workDate, optStr(body, "checkIn", { max: 5 }), optStr(body, "checkOut", { max: 5 }), status, optStr(body, "notes", { max: 200 }),
  );
  audit(c, "ATTENDANCE_MARKED", "employee", employeeId, { workDate, status, employeeName: emp.name }, emp.branch_id);
  return c.json({ ok: true });
});

// ---------- Shifts ----------
employeeRoutes.get("/api/shifts", perm("attendance.view", "employees.view"), (c) => {
  const auth = c.get("auth")!;
  const branchId = resolveBranchFilter(auth, c.req.query("branchId"));
  const from = String(c.req.query("from") ?? istDate());
  const to = String(c.req.query("to") ?? from);
  const items = all<any>(
    `SELECT s.*, e.name AS employee_name, e.role_title, b.name AS branch_name FROM shifts s JOIN employees e ON e.id = s.employee_id JOIN branches b ON b.id = s.branch_id
      WHERE s.tenant_id = ? AND (? IS NULL OR s.branch_id = ?) AND s.shift_date BETWEEN ? AND ? ORDER BY s.shift_date, s.start_time`,
    auth.tenantId, branchId, branchId, from, to,
  );
  return c.json({ ok: true, items });
});

employeeRoutes.post("/api/shifts", perm("attendance.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const employeeId = reqStr(body, "employeeId");
  const emp = get<any>(`SELECT * FROM employees WHERE id = ? AND tenant_id = ?`, employeeId, auth.tenantId);
  if (!emp) fail(404, "Employee not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && emp.branch_id !== auth.branchId) fail(403, "This employee belongs to another branch", "FORBIDDEN");
  const shiftDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.shiftDate ?? "")) ? String(body.shiftDate) : istDate();
  const startTime = reqStr(body, "startTime", { max: 5 });
  const endTime = reqStr(body, "endTime", { max: 5 });
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) fail(400, "Use HH:MM for shift times", "VALIDATION");
  const id = uid();
  run(`INSERT INTO shifts (id, tenant_id, branch_id, employee_id, shift_date, start_time, end_time, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, id, auth.tenantId, emp.branch_id, employeeId, shiftDate, startTime, endTime, optStr(body, "notes", { max: 200 }), auth.user.id, now());
  audit(c, "SHIFT_ASSIGNED", "employee", employeeId, { shiftDate, startTime, endTime, employeeName: emp.name }, emp.branch_id);
  return c.json({ ok: true, id }, 201);
});

employeeRoutes.delete("/api/shifts/:id", perm("attendance.manage"), (c) => {
  const auth = c.get("auth")!;
  const row = get<any>(`SELECT * FROM shifts WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!row) fail(404, "Shift not found", "NOT_FOUND");
  run(`DELETE FROM shifts WHERE id = ?`, row.id);
  audit(c, "SHIFT_REMOVED", "employee", row.employee_id, { shiftDate: row.shift_date, startTime: row.start_time, endTime: row.end_time }, row.branch_id);
  return c.json({ ok: true });
});

// ---------- Login history ----------
employeeRoutes.get("/api/login-history", perm("employees.view", "audit.view"), (c) => {
  const auth = c.get("auth")!;
  const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 50) || 50));
  const items = all<any>(
    `SELECT lh.*, u.name AS user_name FROM login_history lh LEFT JOIN users u ON u.id = lh.user_id WHERE lh.tenant_id = ? ORDER BY lh.created_at DESC LIMIT ?`,
    auth.tenantId, limit,
  );
  return c.json({ ok: true, items });
});

// ---------- My shift (waiter / employee app) ----------
// Read-only: lets a signed-in employee see their own shift and attendance for today.
employeeRoutes.get("/api/go/shift", perm("go.access"), (c) => {
  const auth = c.get("auth")!;
  const date = istDate();
  if (!auth.employeeId) return c.json({ ok: true, date, shifts: [], attendance: null });
  const shifts = all<any>(
    `SELECT id, shift_date, start_time, end_time, notes FROM shifts WHERE tenant_id = ? AND employee_id = ? AND shift_date = ? ORDER BY start_time`,
    auth.tenantId, auth.employeeId, date,
  );
  const attendance = get<any>(
    `SELECT work_date, status, check_in, check_out FROM attendance WHERE tenant_id = ? AND employee_id = ? AND work_date = ?`,
    auth.tenantId, auth.employeeId, date,
  ) ?? null;
  return c.json({ ok: true, date, shifts, attendance });
});

export default employeeRoutes;

import { Hono } from "hono";
import { all, get, run } from "../db";
import { perm, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail, istDayEnd, istDayStart, safeJson } from "../lib/util";

const auditRoutes = new Hono<AppEnv>();

auditRoutes.get("/api/audit-logs", perm("audit.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const eventType = c.req.query("eventType");
  const entityType = c.req.query("entityType");
  const userId = c.req.query("userId");
  const from = c.req.query("from");
  const to = c.req.query("to");
  const q = (c.req.query("q") ?? "").trim();
  const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 50) || 50));
  const offset = Math.max(0, Number(c.req.query("offset") ?? 0) || 0);
  const where: string[] = ["tenant_id = ?"];
  const params: any[] = [auth.tenantId];
  if (branchId) { where.push("(branch_id = ? OR branch_id IS NULL)"); params.push(branchId); }
  if (eventType && eventType !== "ALL") { where.push("event_type = ?"); params.push(eventType); }
  if (entityType && entityType !== "ALL") { where.push("entity_type = ?"); params.push(entityType); }
  if (userId) { where.push("user_id = ?"); params.push(userId); }
  if (from) { where.push("created_at >= ?"); params.push(istDayStart(String(from))); }
  if (to) { where.push("created_at <= ?"); params.push(istDayEnd(String(to))); }
  if (q) { where.push("(event_type LIKE ? OR user_name LIKE ? OR entity_id LIKE ? OR metadata_json LIKE ?)"); params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
  const total = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM audit_logs WHERE ${where.join(" AND ")}`, ...params))!.c;
  const items = (await all<any>(`SELECT * FROM audit_logs WHERE ${where.join(" AND ")} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`, ...params, limit, offset)).map((r) => ({
    ...r, metadata: safeJson(r.metadata_json, {}),
  }));
  const eventTypes = (await all<{ event_type: string }>(`SELECT DISTINCT event_type FROM audit_logs WHERE tenant_id = ? ORDER BY event_type`, auth.tenantId)).map((r) => r.event_type);
  return c.json({ ok: true, items, total, limit, offset, eventTypes });
});

auditRoutes.get("/api/business-events", perm("audit.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const eventType = c.req.query("eventType");
  const where = ["tenant_id = ?"];
  const params: any[] = [auth.tenantId];
  if (branchId) { where.push("(? IS NULL OR branch_id = ?)"); params.push(branchId, branchId); }
  if (eventType && eventType !== "ALL") { where.push("event_type = ?"); params.push(eventType); }
  const items = (await all<any>(`SELECT * FROM business_events WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 100`, ...params)).map((r) => ({ ...r, payload: safeJson(r.payload_json, {}) }));
  return c.json({ ok: true, items });
});

auditRoutes.get("/api/notifications", perm("notifications.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const items = await all<any>(
    `SELECT * FROM notifications WHERE tenant_id = ? AND (? IS NULL OR branch_id IS NULL OR branch_id = ?) ORDER BY created_at DESC LIMIT 50`,
    auth.tenantId, branchId, branchId,
  );
  const unread = (await get<{ c: number }>(
    `SELECT COUNT(*) AS c FROM notifications WHERE tenant_id = ? AND is_read = 0 AND (? IS NULL OR branch_id IS NULL OR branch_id = ?)`,
    auth.tenantId, branchId, branchId,
  ))!.c;
  return c.json({ ok: true, items, unread });
});

auditRoutes.post("/api/notifications/:id/read", perm("notifications.view"), async (c) => {
  const auth = c.get("auth")!;
  const row = await get<any>(`SELECT id, branch_id FROM notifications WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!row) fail(404, "Notification not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id !== auth.branchId) fail(403, "This notification belongs to another branch", "FORBIDDEN");
  await run(`UPDATE notifications SET is_read = 1 WHERE id = ?`, row.id);
  return c.json({ ok: true });
});

auditRoutes.post("/api/notifications/read-all", perm("notifications.view"), async (c) => {
  const auth = c.get("auth")!;
  if (auth.roleScope === "branch") {
    await run(`UPDATE notifications SET is_read = 1 WHERE tenant_id = ? AND is_read = 0 AND branch_id = ?`, auth.tenantId, auth.branchId ?? "");
  } else {
    await run(`UPDATE notifications SET is_read = 1 WHERE tenant_id = ? AND is_read = 0`, auth.tenantId);
  }
  return c.json({ ok: true });
});

export default auditRoutes;

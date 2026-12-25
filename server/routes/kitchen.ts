import { Hono } from "hono";
import { all, get } from "../db";
import { actorFrom, perm, requireBranch, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail } from "../lib/util";
import { getTicket, listTickets, updateTicketStatus } from "../services/kitchen";

const kitchenRoutes = new Hono<AppEnv>();

kitchenRoutes.get("/api/kitchen/board", perm("kot.view"), async (c) => {
  const auth = c.get("auth")!;
  let branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  if (!branchId) {
    // Tenant-wide users viewing "all branches" see the first active branch on the kitchen board.
    const first = await get<any>(`SELECT id FROM branches WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at LIMIT 1`, auth.tenantId);
    branchId = first?.id ?? null;
  }
  const stationId = c.req.query("stationId") || null;
  const activeOnly = c.req.query("active") !== "0";
  const tickets = branchId ? await listTickets(auth.tenantId!, branchId, { stationId, activeOnly, limit: 300 }) : [];
  const stations = await all<any>(`SELECT * FROM kitchen_stations WHERE tenant_id = ? AND is_active = 1 ORDER BY sort_order`, auth.tenantId);
  const branch = branchId ? await get<any>(`SELECT id, name, code FROM branches WHERE id = ?`, branchId) : null;
  const counts = {
    new: tickets.filter((t) => t.status === "NEW").length,
    accepted: tickets.filter((t) => t.status === "ACCEPTED").length,
    preparing: tickets.filter((t) => t.status === "PREPARING").length,
    ready: tickets.filter((t) => t.status === "READY").length,
  };
  return c.json({ ok: true, branchId, branch, stations, tickets, counts, serverTime: new Date().toISOString() });
});

kitchenRoutes.get("/api/kitchen/tickets/:id", perm("kot.view"), async (c) => {
  const auth = c.get("auth")!;
  const ticket = await get<any>(`SELECT id, branch_id FROM kitchen_tickets WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!ticket) fail(404, "Kitchen ticket not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && ticket.branch_id !== auth.branchId) fail(403, "This kitchen ticket belongs to another branch", "FORBIDDEN");
  return c.json({ ok: true, ticket: await getTicket(auth.tenantId!, ticket.id) });
});

kitchenRoutes.patch("/api/kitchen/tickets/:id", perm("kot.update"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const status = String(body.status ?? "");
  if (!["ACCEPTED", "PREPARING", "READY", "SERVED"].includes(status)) fail(400, "Invalid kitchen status", "VALIDATION");
  const ticketRow = await get<any>(`SELECT branch_id FROM kitchen_tickets WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!ticketRow) fail(404, "Kitchen ticket not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && ticketRow.branch_id !== auth.branchId) fail(403, "This kitchen ticket belongs to another branch", "FORBIDDEN");
  const actor = { ...actorFrom(c), branchId: ticketRow.branch_id };
  const ticket = await updateTicketStatus(actor, c.req.param("id"), status);
  return c.json({ ok: true, ticket });
});

export { requireBranch };
export default kitchenRoutes;

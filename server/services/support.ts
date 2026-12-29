import { all, get, run, tx } from "../db";
import { logAudit, notify } from "../lib/audit";
import { fail, now, uid } from "../lib/util";
import type { PlatformActor } from "./provisioning";

export const SUPPORT_CATEGORIES = ["BILLING", "ORDERS", "KITCHEN", "PRINTER", "MENU", "INVENTORY", "ACCOUNT", "INTEGRATION", "ONBOARDING", "OTHER"] as const;
export const SUPPORT_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const SUPPORT_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export interface TenantTicketActor {
  tenantId: string;
  userId: string;
  userName: string;
  email?: string | null;
  correlationId?: string | null;
  ip?: string | null;
}

function oneOf(value: unknown, list: readonly string[], label: string): string {
  const v = String(value ?? "").trim().toUpperCase();
  if (!list.includes(v)) fail(400, `Select a valid ${label}`, "VALIDATION");
  return v;
}

async function ticketNumber(tenantId: string): Promise<string> {
  const short = tenantId.replace(/[^A-Za-z0-9]/g, "").slice(-6).toUpperCase();
  const prefix = `TKT-${short}-`;
  for (let i = 0; i < 30; i++) {
    const n = Number((await get<{ c: number }>(`SELECT COUNT(*) AS c FROM support_tickets WHERE ticket_number LIKE ?`, `${prefix}%`))!.c) + 1 + i;
    const candidate = `${prefix}${String(n).padStart(4, "0")}`;
    if (!(await get(`SELECT id FROM support_tickets WHERE ticket_number = ?`, candidate))) return candidate;
  }
  return `${prefix}${Date.now()}`;
}

async function auditTicket(actor: PlatformActor, tenantId: string, eventType: string, ticketId: string, metadata: Record<string, unknown>, branchId: string | null = null): Promise<void> {
  await logAudit({
    tenantId, branchId, userId: actor.userId, userName: actor.userName, eventType, entityType: "support_ticket", entityId: ticketId, metadata,
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
}

// ---------- Tenant-facing support ----------

export async function createTicket(actor: TenantTicketActor, body: any): Promise<any> {
  const subject = String(body?.subject ?? "").trim();
  const description = String(body?.description ?? "").trim();
  if (subject.length < 3 || subject.length > 140) fail(400, "Enter a subject (3 to 140 characters)", "VALIDATION");
  if (description.length < 10 || description.length > 4000) fail(400, "Describe the issue in 10 to 4000 characters", "VALIDATION");
  const category = oneOf(body?.category ?? "OTHER", SUPPORT_CATEGORIES, "category");
  const priority = oneOf(body?.priority ?? "MEDIUM", SUPPORT_PRIORITIES, "priority");
  const id = uid();
  const ts = now();
  const number = await ticketNumber(actor.tenantId);
  await tx(async () => {
    await run(
      `INSERT INTO support_tickets (id, ticket_number, tenant_id, created_by, created_by_name, created_by_email, subject, description, category, priority, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, number, actor.tenantId, actor.userId, actor.userName, actor.email ?? null, subject, description, category, priority, "OPEN", ts, ts,
    );
    await run(
      `INSERT INTO support_ticket_messages (id, ticket_id, tenant_id, author_user_id, author_name, author_type, body, is_internal, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      uid(), id, actor.tenantId, actor.userId, actor.userName, "CUSTOMER", description, 0, ts,
    );
    await auditTicket({ userId: actor.userId, userName: actor.userName, correlationId: actor.correlationId, ip: actor.ip }, actor.tenantId, "SUPPORT_TICKET_CREATED", id, {
      ticketNumber: number, category, priority, subject,
    });
  });
  return await getTenantTicket(actor.tenantId, id);
}

export async function listTenantTickets(tenantId: string, filters: { status?: string | null; limit?: number } = {}): Promise<any> {
  const where = ["t.tenant_id = ?"];
  const params: any[] = [tenantId];
  if (filters.status) {
    const s = oneOf(filters.status, SUPPORT_STATUSES, "status");
    where.push("t.status = ?"); params.push(s);
  }
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(filters.limit ?? 50) || 50)));
  const items = await all<any>(
    `SELECT t.id, t.ticket_number, t.subject, t.category, t.priority, t.status, t.created_by_name, t.assigned_to_name, t.created_at, t.updated_at, t.resolved_at, t.closed_at,
            (SELECT COUNT(*) FROM support_ticket_messages m WHERE m.ticket_id = t.id AND m.is_internal = 0) AS message_count
       FROM support_tickets t WHERE ${where.join(" AND ")} ORDER BY CASE WHEN t.status IN ('RESOLVED','CLOSED') THEN 1 ELSE 0 END, t.updated_at DESC LIMIT ?`,
    ...params, limit,
  );
  const counts = Object.fromEntries(SUPPORT_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  for (const r of await all<any>(`SELECT status, COUNT(*) AS c FROM support_tickets WHERE tenant_id = ? GROUP BY status`, tenantId)) counts[r.status] = Number(r.c) || 0;
  return { items, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}

export async function getTenantTicket(tenantId: string, id: string): Promise<any> {
  const ticket = await get<any>(`SELECT * FROM support_tickets WHERE id = ? AND tenant_id = ?`, id, tenantId);
  if (!ticket) fail(404, "Support ticket not found", "NOT_FOUND");
  const messages = await all<any>(
    `SELECT id, author_name, author_type, body, created_at FROM support_ticket_messages WHERE ticket_id = ? AND tenant_id = ? AND is_internal = 0 ORDER BY created_at ASC, rowid ASC`,
    id, tenantId,
  );
  return { ...ticket, messages };
}

export async function addCustomerMessage(actor: TenantTicketActor, ticketId: string, body: any): Promise<any> {
  const ticket = await get<any>(`SELECT * FROM support_tickets WHERE id = ? AND tenant_id = ?`, ticketId, actor.tenantId);
  if (!ticket) fail(404, "Support ticket not found", "NOT_FOUND");
  if (ticket.status === "CLOSED") fail(409, "This ticket is closed. Create a new ticket for a new issue.", "TICKET_CLOSED");
  const text = String(body?.message ?? body?.body ?? "").trim();
  if (text.length < 1 || text.length > 4000) fail(400, "Enter a message up to 4000 characters", "VALIDATION");
  const ts = now();
  await tx(async () => {
    await run(
      `INSERT INTO support_ticket_messages (id, ticket_id, tenant_id, author_user_id, author_name, author_type, body, is_internal, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      uid(), ticketId, actor.tenantId, actor.userId, actor.userName, "CUSTOMER", text, 0, ts,
    );
    const nextStatus = ticket.status === "WAITING_CUSTOMER" || ticket.status === "RESOLVED" ? "OPEN" : ticket.status;
    await run(`UPDATE support_tickets SET status = ?, updated_at = ?, resolved_at = CASE WHEN ? = 'OPEN' THEN NULL ELSE resolved_at END WHERE id = ?`, nextStatus, ts, nextStatus, ticketId);
    await auditTicket({ userId: actor.userId, userName: actor.userName, correlationId: actor.correlationId, ip: actor.ip }, actor.tenantId, "SUPPORT_TICKET_CUSTOMER_REPLY", ticketId, {
      ticketNumber: ticket.ticket_number, reopened: nextStatus !== ticket.status,
    });
  });
  return await getTenantTicket(actor.tenantId, ticketId);
}

export async function closeTenantTicket(actor: TenantTicketActor, ticketId: string): Promise<any> {
  const ticket = await get<any>(`SELECT * FROM support_tickets WHERE id = ? AND tenant_id = ?`, ticketId, actor.tenantId);
  if (!ticket) fail(404, "Support ticket not found", "NOT_FOUND");
  if (ticket.status === "CLOSED") return await getTenantTicket(actor.tenantId, ticketId);
  const ts = now();
  await run(`UPDATE support_tickets SET status = 'CLOSED', closed_at = ?, updated_at = ? WHERE id = ?`, ts, ts, ticketId);
  await auditTicket({ userId: actor.userId, userName: actor.userName, correlationId: actor.correlationId, ip: actor.ip }, actor.tenantId, "SUPPORT_TICKET_CLOSED_BY_CUSTOMER", ticketId, {
    ticketNumber: ticket.ticket_number, fromStatus: ticket.status,
  });
  return await getTenantTicket(actor.tenantId, ticketId);
}

// ---------- Platform support desk ----------

async function activeStaff(id: string): Promise<{ id: string; name: string }> {
  const staff = await get<any>(`SELECT id, name, is_active FROM users WHERE id = ? AND is_platform_admin = 1`, id);
  if (!staff || !staff.is_active) fail(400, "Select an active platform staff member", "VALIDATION");
  return staff;
}

export async function platformListTickets(filters: { status?: string | null; priority?: string | null; category?: string | null; tenantId?: string | null; q?: string | null; limit?: number; offset?: number } = {}): Promise<any> {
  const where = ["1 = 1"];
  const params: any[] = [];
  if (filters.status) { where.push("t.status = ?"); params.push(oneOf(filters.status, SUPPORT_STATUSES, "status")); }
  if (filters.priority) { where.push("t.priority = ?"); params.push(oneOf(filters.priority, SUPPORT_PRIORITIES, "priority")); }
  if (filters.category) { where.push("t.category = ?"); params.push(oneOf(filters.category, SUPPORT_CATEGORIES, "category")); }
  if (filters.tenantId) { where.push("t.tenant_id = ?"); params.push(String(filters.tenantId)); }
  const q = (filters.q ?? "").trim().toLowerCase().slice(0, 80).replace(/[^a-z0-9@.+ -]/g, "");
  if (q) {
    where.push("(LOWER(t.ticket_number) LIKE ? OR LOWER(t.subject) LIKE ? OR LOWER(COALESCE(t.created_by_name,'')) LIKE ? OR LOWER(r.name) LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(filters.limit ?? 50) || 50)));
  const offset = Math.max(0, Math.trunc(Number(filters.offset ?? 0) || 0));
  const items = await all<any>(
    `SELECT t.*, r.name AS tenant_name, r.status AS tenant_status,
            (SELECT COUNT(*) FROM support_ticket_messages m WHERE m.ticket_id = t.id) AS message_count
       FROM support_tickets t LEFT JOIN tenants r ON r.id = t.tenant_id
      WHERE ${where.join(" AND ")} ORDER BY CASE t.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END, CASE WHEN t.status IN ('RESOLVED','CLOSED') THEN 1 ELSE 0 END, t.updated_at DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  const total = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM support_tickets t LEFT JOIN tenants r ON r.id = t.tenant_id WHERE ${where.join(" AND ")}`, ...params))!.c;
  const counts = Object.fromEntries(SUPPORT_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  for (const r of await all<any>(`SELECT status, COUNT(*) AS c FROM support_tickets GROUP BY status`)) counts[r.status] = Number(r.c) || 0;
  return { items, counts, total, limit, offset };
}

export async function platformGetTicket(id: string): Promise<any> {
  const ticket = await get<any>(
    `SELECT t.*, r.name AS tenant_name, r.status AS tenant_status, r.slug AS tenant_slug FROM support_tickets t LEFT JOIN tenants r ON r.id = t.tenant_id WHERE t.id = ?`, id,
  );
  if (!ticket) fail(404, "Support ticket not found", "NOT_FOUND");
  const messages = await all<any>(`SELECT * FROM support_ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC, rowid ASC`, id);
  return { ...ticket, messages: messages.map((m) => ({ ...m, is_internal: !!m.is_internal })) };
}

export async function platformReply(actor: PlatformActor, ticketId: string, body: any): Promise<any> {
  const ticket = await get<any>(`SELECT * FROM support_tickets WHERE id = ?`, ticketId);
  if (!ticket) fail(404, "Support ticket not found", "NOT_FOUND");
  if (ticket.status === "CLOSED") fail(409, "Closed tickets cannot receive replies. Reopen the ticket first.", "TICKET_CLOSED");
  const text = String(body?.body ?? body?.message ?? "").trim();
  if (text.length < 1 || text.length > 4000) fail(400, "Enter a reply up to 4000 characters", "VALIDATION");
  const isInternal = body?.isInternal === true;
  const ts = now();
  await tx(async () => {
    await run(
      `INSERT INTO support_ticket_messages (id, ticket_id, tenant_id, author_user_id, author_name, author_type, body, is_internal, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      uid(), ticketId, ticket.tenant_id, actor.userId, actor.userName, "STAFF", text, isInternal ? 1 : 0, ts,
    );
    const nextStatus = ticket.status === "OPEN" ? "IN_PROGRESS" : ticket.status;
    await run(`UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?`, nextStatus, ts, ticketId);
    if (!isInternal) {
      await notify(ticket.tenant_id, null, `Support replied to ${ticket.ticket_number}`, `KAROBIX support answered "${ticket.subject}". Open Support to read the reply.`, "info", "support_ticket", ticketId);
    }
    await auditTicket(actor, ticket.tenant_id, "SUPPORT_TICKET_STAFF_REPLY", ticketId, { ticketNumber: ticket.ticket_number, isInternal, fromStatus: ticket.status, toStatus: nextStatus });
  });
  return await platformGetTicket(ticketId);
}

const ALLOWED_TRANSITIONS: Record<string, SupportStatus[]> = {
  OPEN: ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"],
  IN_PROGRESS: ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"],
  WAITING_CUSTOMER: ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"],
  RESOLVED: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],
  CLOSED: ["OPEN"],
};

export async function platformUpdateTicket(actor: PlatformActor, ticketId: string, body: any): Promise<any> {
  const ticket = await get<any>(`SELECT * FROM support_tickets WHERE id = ?`, ticketId);
  if (!ticket) fail(404, "Support ticket not found", "NOT_FOUND");
  if (!body || typeof body !== "object") fail(400, "Invalid request body", "VALIDATION");
  const sets: string[] = [];
  const params: any[] = [];
  let changedNote: Record<string, unknown> = { ticketNumber: ticket.ticket_number };
  let nextStatus = ticket.status;

  if (body.status !== undefined) {
    nextStatus = oneOf(body.status, SUPPORT_STATUSES, "status");
    if (!(ALLOWED_TRANSITIONS[ticket.status] ?? []).includes(nextStatus as SupportStatus)) {
      fail(409, `A ticket cannot move from ${ticket.status} to ${nextStatus}`, "INVALID_TRANSITION");
    }
    sets.push("status = ?"); params.push(nextStatus);
    changedNote = { ...changedNote, fromStatus: ticket.status, toStatus: nextStatus };
    const ts = now();
    if (nextStatus === "RESOLVED") { sets.push("resolved_at = ?", "closed_at = NULL"); params.push(ts); }
    else if (nextStatus === "CLOSED") { sets.push("closed_at = ?"); params.push(ts); }
    else if (["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER"].includes(nextStatus)) { sets.push("resolved_at = NULL", "closed_at = NULL"); }
  }
  if (body.priority !== undefined) { sets.push("priority = ?"); params.push(oneOf(body.priority, SUPPORT_PRIORITIES, "priority")); changedNote.priority = body.priority; }
  if (body.category !== undefined) { sets.push("category = ?"); params.push(oneOf(body.category, SUPPORT_CATEGORIES, "category")); changedNote.category = body.category; }
  if (body.assignedTo !== undefined) {
    if (body.assignedTo === null || body.assignedTo === "") { sets.push("assigned_to = NULL", "assigned_to_name = NULL"); changedNote.unassigned = true; }
    else {
      const staff = await activeStaff(String(body.assignedTo));
      sets.push("assigned_to = ?", "assigned_to_name = ?"); params.push(staff.id, staff.name);
      changedNote.assignedTo = staff.name;
    }
  }
  if (body.resolutionSummary !== undefined) {
    const v = body.resolutionSummary === null ? null : String(body.resolutionSummary).trim().slice(0, 2000) || null;
    sets.push("resolution_summary = ?"); params.push(v);
  }
  if (!sets.length) fail(400, "Provide a status, priority, category, assignee or resolution to update", "VALIDATION");
  sets.push("updated_at = ?"); params.push(now());
  await run(`UPDATE support_tickets SET ${sets.join(", ")} WHERE id = ?`, ...params, ticketId);
  if (nextStatus !== ticket.status) {
    await notify(ticket.tenant_id, null, `Support ticket ${ticket.ticket_number} is ${nextStatus.replace(/_/g, " ").toLowerCase()}`,
      `Your ticket "${ticket.subject}" was updated to ${nextStatus.replace(/_/g, " ").toLowerCase()}.`, nextStatus === "RESOLVED" || nextStatus === "CLOSED" ? "success" : "info", "support_ticket", ticketId);
  }
  await auditTicket(actor, ticket.tenant_id, "SUPPORT_TICKET_UPDATED", ticketId, changedNote);
  return await platformGetTicket(ticketId);
}

export async function supportSummary(): Promise<any> {
  const byStatus = Object.fromEntries(SUPPORT_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  for (const r of await all<any>(`SELECT status, COUNT(*) AS c FROM support_tickets GROUP BY status`)) byStatus[r.status] = Number(r.c) || 0;
  const byPriority = Object.fromEntries(SUPPORT_PRIORITIES.map((p) => [p, 0])) as Record<string, number>;
  for (const r of await all<any>(`SELECT priority, COUNT(*) AS c FROM support_tickets WHERE status NOT IN ('RESOLVED','CLOSED') GROUP BY priority`)) byPriority[r.priority] = Number(r.c) || 0;
  const byCategory: Record<string, number> = {};
  for (const r of await all<any>(`SELECT category, COUNT(*) AS c FROM support_tickets GROUP BY category`)) byCategory[r.category] = Number(r.c) || 0;
  const recent = await all<any>(
    `SELECT t.id, t.ticket_number, t.subject, t.priority, t.status, t.category, t.created_at, t.updated_at, r.name AS tenant_name
       FROM support_tickets t LEFT JOIN tenants r ON r.id = t.tenant_id WHERE t.status NOT IN ('RESOLVED','CLOSED') ORDER BY t.updated_at DESC LIMIT 10`,
  );
  return { byStatus, byPriority, byCategory, openCount: byStatus.OPEN + byStatus.IN_PROGRESS + byStatus.WAITING_CUSTOMER, recentOpen: recent };
}

import { all, get, run, tx } from "../db";
import { logAudit, logBusinessEvent, notify } from "../lib/audit";
import { fail, now, safeJson } from "../lib/util";
import type { Actor } from "./orders";

/** Ticket items with their modifier list parsed for the kitchen display and KOT print. */
async function ticketItems(ticketId: string): Promise<any[]> {
  return (await all<any>(`SELECT * FROM kitchen_ticket_items WHERE ticket_id = ? ORDER BY rowid`, ticketId)).map((ti) => ({
    ...ti,
    // KOT rows store modifier names as a plain string array; normalise to objects for the display and print layers.
    modifiers: safeJson<any[]>(ti.modifiers_json, []).map((m: any) => (typeof m === "string" ? { name: m } : m)),
  }));
}

const NEXT_STATUS: Record<string, string[]> = {
  NEW: ["ACCEPTED"],
  ACCEPTED: ["PREPARING"],
  PREPARING: ["READY"],
  READY: ["SERVED"],
};

const ITEM_STATUS_FOR: Record<string, string | null> = {
  ACCEPTED: null, // items stay NEW until preparation starts
  PREPARING: "PREPARING",
  READY: "READY",
  SERVED: "SERVED",
};

export async function listTickets(tenantId: string, branchId: string | null, opts: { stationId?: string | null; activeOnly?: boolean; limit?: number } = {}): Promise<any[]> {
  const where: string[] = ["kt.tenant_id = ?"];
  const params: any[] = [tenantId];
  if (branchId) {
    where.push("kt.branch_id = ?");
    params.push(branchId);
  }
  if (opts.stationId) {
    where.push("kt.station_id = ?");
    params.push(opts.stationId);
  }
  if (opts.activeOnly) where.push("kt.status IN ('NEW','ACCEPTED','PREPARING','READY')");
  const tickets = await all<any>(
    `SELECT kt.*, o.order_number, o.table_id, o.waiter_name, o.order_type, o.notes AS order_notes, t.table_number, b.code AS branch_code
       FROM kitchen_tickets kt
       JOIN orders o ON o.id = kt.order_id
       LEFT JOIN tables t ON t.id = o.table_id
       LEFT JOIN branches b ON b.id = kt.branch_id
      WHERE ${where.join(" AND ")}
      ORDER BY (kt.status = 'SERVED') ASC, kt.created_at ASC
      LIMIT ?`,
    ...params,
    opts.limit ?? 200,
  );
  if (!tickets.length) return [];
  const placeholders = tickets.map(() => "?").join(",");
  const allItems = await all<any>(
    `SELECT * FROM kitchen_ticket_items WHERE ticket_id IN (${placeholders}) ORDER BY rowid`,
    ...tickets.map((t) => t.id),
  );
  const byTicket = new Map<string, any[]>();
  for (const ti of allItems) {
    if (!byTicket.has(ti.ticket_id)) byTicket.set(ti.ticket_id, []);
    byTicket.get(ti.ticket_id)!.push({
      ...ti,
      modifiers: safeJson<any[]>(ti.modifiers_json, []).map((m: any) => (typeof m === "string" ? { name: m } : m)),
    });
  }
  return tickets.map((t) => ({
    ...t,
    items: byTicket.get(t.id) ?? [],
  }));
}

export async function getTicket(tenantId: string, ticketId: string): Promise<any> {
  const t = await get<any>(
    `SELECT kt.*, o.order_number, o.waiter_name, o.order_type, t.table_number, b.code AS branch_code
       FROM kitchen_tickets kt JOIN orders o ON o.id = kt.order_id
       LEFT JOIN tables t ON t.id = o.table_id
       LEFT JOIN branches b ON b.id = kt.branch_id
      WHERE kt.id = ? AND kt.tenant_id = ?`,
    ticketId,
    tenantId,
  );
  if (!t) fail(404, "Kitchen ticket not found", "NOT_FOUND");
  return { ...t, items: await ticketItems(ticketId) };
}

/** Advance a kitchen ticket through NEW → ACCEPTED → PREPARING → READY → SERVED. */
export async function updateTicketStatus(actor: Actor, ticketId: string, nextStatus: string): Promise<any> {
  return await tx(async () => {
    const ticket = await get<any>(`SELECT * FROM kitchen_tickets WHERE id = ? AND tenant_id = ?`, ticketId, actor.tenantId);
    if (!ticket) fail(404, "Kitchen ticket not found", "NOT_FOUND");
    if (ticket.status === nextStatus) return await getTicket(actor.tenantId, ticketId);
    if (ticket.status === "CANCELLED") fail(409, "This ticket was cancelled", "INVALID_STATE");
    const allowed = NEXT_STATUS[ticket.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      fail(409, `A ticket cannot move from ${ticket.status} to ${nextStatus}`, "INVALID_TRANSITION", { allowed });
    }
    const ts = now();
    const sets = ["status = ?"];
    const params: any[] = [nextStatus];
    // A modification ticket is informational: accepting it closes the loop.
    const effectiveStatus = ticket.ticket_type === "MODIFICATION" && nextStatus === "ACCEPTED" ? "SERVED" : nextStatus;
    if (effectiveStatus === "ACCEPTED") {
      sets.push("accepted_at = ?");
      params.push(ts);
    } else if (effectiveStatus === "READY") {
      sets.push("ready_at = ?");
      params.push(ts);
    } else if (effectiveStatus === "SERVED") {
      sets.push("served_at = ?");
      params.push(ts);
    }
    if (effectiveStatus !== nextStatus) {
      sets[0] = "status = ?";
      params[0] = effectiveStatus;
    }
    await run(`UPDATE kitchen_tickets SET ${sets.join(", ")} WHERE id = ?`, ...params, ticketId);

    const itemStatus = ITEM_STATUS_FOR[effectiveStatus];
    if (itemStatus) {
      const itemIds = await all<{ order_item_id: string }>(`SELECT order_item_id FROM kitchen_ticket_items WHERE ticket_id = ?`, ticketId);
      for (const { order_item_id } of itemIds) {
        const orderId = ticket.order_id;
        const item = await get<any>(`SELECT status FROM order_items WHERE id = ? AND order_id = ?`, order_item_id, orderId);
        if (item && item.status !== "CANCELLED") {
          await run(`UPDATE order_items SET status = ? WHERE id = ?`, itemStatus, order_item_id);
        }
      }
    }
    await run(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`,
      crypto.randomUUID(),
      ticket.order_id,
      "KITCHEN_UPDATE",
      `${ticket.ticket_number} (${ticket.station_name ?? "Kitchen"}) ${ticket.status} → ${effectiveStatus}`,
      actor.userName,
      ts,
    );
    await logAudit({
      tenantId: actor.tenantId,
      branchId: ticket.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "KOT_STATUS_CHANGED",
      entityType: "kitchen_ticket",
      entityId: ticketId,
      metadata: { ticketNumber: ticket.ticket_number, orderId: ticket.order_id, from: ticket.status, to: effectiveStatus },
      correlationId: actor.correlationId,
    });
    await logBusinessEvent(actor.tenantId, ticket.branch_id, "KOT_STATUS_CHANGED", "kitchen_ticket", ticketId, { from: ticket.status, to: effectiveStatus }, actor.correlationId);

    // When every ticket on the order is ready/served, tell the floor.
    if (effectiveStatus === "READY") {
      const pending = (await get<{ c: number }>(
        `SELECT COUNT(*) AS c FROM kitchen_tickets WHERE order_id = ? AND ticket_type != 'MODIFICATION' AND status NOT IN ('READY','SERVED','CANCELLED')`,
        ticket.order_id,
      ))!.c;
      if (pending === 0) {
        const order = await get<any>(`SELECT o.order_number, t.table_number FROM orders o LEFT JOIN tables t ON t.id = o.table_id WHERE o.id = ?`, ticket.order_id);
        await notify(
          actor.tenantId,
          ticket.branch_id,
          `Order ready · ${order?.table_number ? `Table ${order.table_number}` : order?.order_number}`,
          `All kitchen tickets for ${order?.order_number} are ready to serve.`,
          "success",
          "order",
          ticket.order_id,
        );
      }
    }
    return await getTicket(actor.tenantId, ticketId);
  });
}

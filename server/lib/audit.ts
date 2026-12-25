import { all, get, run } from "../db";
import { now, uid } from "./util";

export interface AuditEntry {
  tenantId?: string | null;
  branchId?: string | null;
  userId?: string | null;
  userName?: string | null;
  eventType: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  correlationId?: string | null;
}

/**
 * Append an entry to the audit log. Audit rows are never updated or deleted by any API.
 */
export async function logAudit(entry: AuditEntry): Promise<void> {
  await run(
    `INSERT INTO audit_logs (id, tenant_id, branch_id, user_id, user_name, event_type, entity_type, entity_id, metadata_json, correlation_id, ip, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    uid(),
    entry.tenantId ?? null,
    entry.branchId ?? null,
    entry.userId ?? null,
    entry.userName ?? null,
    entry.eventType,
    entry.entityType ?? null,
    entry.entityId ?? null,
    JSON.stringify(entry.metadata ?? {}),
    entry.correlationId ?? null,
    entry.ip ?? null,
    now(),
  );
}

/** Audit helper bound to a Hono context (reads the authenticated user and correlation id). */
export async function audit(
  c: any,
  eventType: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
  branchId?: string | null,
): Promise<void> {
  const auth = c.get("auth");
  await logAudit({
    tenantId: auth?.tenantId ?? null,
    branchId: branchId ?? auth?.branchId ?? null,
    userId: auth?.user?.id ?? null,
    userName: auth?.user?.name ?? null,
    eventType,
    entityType,
    entityId,
    metadata,
    ip: c.req.header("x-forwarded-for") ?? null,
    correlationId: c.get("correlationId") ?? null,
  });
}

export async function logBusinessEvent(
  tenantId: string,
  branchId: string | null,
  eventType: string,
  entityType: string,
  entityId: string,
  payload: Record<string, unknown> = {},
  correlationId?: string | null,
): Promise<void> {
  await run(
    `INSERT INTO business_events (id, tenant_id, branch_id, event_type, entity_type, entity_id, payload_json, correlation_id, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    uid(),
    tenantId,
    branchId,
    eventType,
    entityType,
    entityId,
    JSON.stringify(payload),
    correlationId ?? null,
    now(),
  );
}

export async function notify(
  tenantId: string,
  branchId: string | null,
  title: string,
  body: string,
  type: "info" | "success" | "warning" | "error" = "info",
  entityType?: string | null,
  entityId?: string | null,
): Promise<void> {
  await run(
    `INSERT INTO notifications (id, tenant_id, branch_id, title, body, type, entity_type, entity_id, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    uid(),
    tenantId,
    branchId,
    title,
    body,
    type,
    entityType ?? null,
    entityId ?? null,
    now(),
  );
}

export async function notificationExists(tenantId: string, entityType: string, entityId: string, title: string): Promise<boolean> {
  return !!(await get(
    `SELECT id FROM notifications WHERE tenant_id=? AND entity_type=? AND entity_id=? AND title=? LIMIT 1`,
    tenantId,
    entityType,
    entityId,
    title,
  ));
}

export { all };

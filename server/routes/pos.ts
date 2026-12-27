import { Hono } from "hono";
import { get, run } from "../db";
import { audit } from "../lib/audit";
import { authed, perm, type AppEnv } from "../lib/auth";
import { fail, now } from "../lib/util";
import {
  defaultPosPreferences,
  normalizePosPreferences,
  posPreferencesFromJson,
  serviceModesForPreferences,
  type PosPreferences,
} from "../services/pos-preferences";

const posRoutes = new Hono<AppEnv>();

/** Read the operating profile needed by the POS workspace. Available to every signed-in restaurant user. */
posRoutes.get("/api/pos/preferences", authed, async (c) => {
  const auth = c.get("auth")!;
  if (!auth.tenantId) fail(403, "A restaurant workspace is required", "FORBIDDEN");
  const profile = await get<any>(`SELECT service_modes_json, pos_preferences_json FROM business_profiles WHERE tenant_id = ?`, auth.tenantId);
  const preferences = profile
    ? posPreferencesFromJson(profile.pos_preferences_json, profile.service_modes_json)
    : defaultPosPreferences();
  return c.json({ ok: true, configured: !!(profile && profile.pos_preferences_json), preferences, serviceModes: serviceModesForPreferences(preferences) });
});

/** Owners/company administrators can adjust permitted operating preferences after handover. */
posRoutes.put("/api/pos/preferences", perm("settings.manage"), async (c) => {
  const auth = c.get("auth")!;
  const profile = await get<any>(`SELECT id, service_modes_json, pos_preferences_json FROM business_profiles WHERE tenant_id = ?`, auth.tenantId);
  if (!profile) fail(404, "Business profile not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const raw = (body as any)?.preferences ?? body;
  const current = posPreferencesFromJson(profile.pos_preferences_json, profile.service_modes_json);
  const next: PosPreferences = normalizePosPreferences(raw, current);
  const serviceModes = serviceModesForPreferences(next);
  await run(
    `UPDATE business_profiles SET pos_preferences_json = ?, service_modes_json = ?, updated_at = ? WHERE tenant_id = ?`,
    JSON.stringify(next), JSON.stringify(serviceModes), now(), auth.tenantId,
  );
  await audit(c, "POS_PREFERENCES_UPDATED", "business_profile", profile.id, {
    orderChannels: next.orderChannels,
    fulfilment: next.fulfilment,
    serviceModes,
    printerWidth: next.printer.width,
    kitchenTicket: next.printer.kitchenTicket,
  });
  return c.json({ ok: true, preferences: next, serviceModes });
});

/**
 * Record a receipt or KOT print/reprint in the audit trail. Printing is an output action only
 * and never changes the saved order, bill or payment. A failure here does not block browser printing.
 */
posRoutes.post("/api/pos/print-events", authed, async (c) => {
  const auth = c.get("auth")!;
  if (!auth.tenantId) fail(403, "A restaurant workspace is required", "FORBIDDEN");
  const body = await c.req.json().catch(() => ({}));
  const kind = String((body as any).kind ?? "").toUpperCase();
  if (!["RECEIPT", "KOT"].includes(kind)) fail(400, "kind must be RECEIPT or KOT", "VALIDATION");
  const id = String((body as any).id ?? "").trim();
  if (!id) fail(400, "Document id is required", "VALIDATION");
  const width = Number((body as any).width) === 58 ? 58 : 80;
  let entity: any;
  let label: string;
  if (kind === "RECEIPT") {
    entity = await get<any>(`SELECT id, invoice_number, branch_id FROM invoices WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
    if (!entity) fail(404, "Invoice not found", "NOT_FOUND");
    label = `Receipt ${entity.invoice_number}`;
  } else {
    entity = await get<any>(`SELECT id, kot_no, branch_id FROM kitchen_tickets WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
    if (!entity) fail(404, "Kitchen ticket not found", "NOT_FOUND");
    label = `KOT #${entity.kot_no}`;
  }
  if (auth.roleScope === "branch" && entity.branch_id !== auth.branchId) fail(403, "This document belongs to another branch", "FORBIDDEN");
  const prior = await get<any>(
    `SELECT COUNT(*) AS n FROM audit_logs WHERE tenant_id = ? AND event_type = 'DOCUMENT_PRINTED' AND entity_id = ? AND metadata_json LIKE ?`,
    auth.tenantId, id, `%"kind":"${kind}"%`,
  );
  const printCount = Number(prior?.n ?? 0) + 1;
  await audit(c, "DOCUMENT_PRINTED", kind === "RECEIPT" ? "invoice" : "kitchen_ticket", id, {
    kind, label, width, printCount, reprint: printCount > 1, channel: "BROWSER",
  }, entity.branch_id ?? null);
  return c.json({ ok: true, kind, id, width, printCount, reprint: printCount > 1 });
});

export default posRoutes;

import { randomBytes } from "node:crypto";
import { all, get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import { fail, isEmail, istDate, now, safeJson, uid } from "../lib/util";
import { createOnboardingCase, caseForLead } from "./onboarding-cases";
import type { PlatformActor } from "./provisioning";

export const CRM_STAGES = ["NEW", "CONTACTED", "QUALIFIED", "DEMO", "PROPOSAL", "NEGOTIATION", "CONVERTED", "LOST"] as const;
export type CrmStage = (typeof CRM_STAGES)[number];
export const LEGACY_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED", "SPAM"] as const;
export const LEAD_SOURCES = ["WEBSITE_CONTACT", "BOOK_DEMO", "DIRECT", "REFERRAL", "MANUAL"] as const;
export const ACTIVITY_KINDS = ["NOTE", "CALL", "EMAIL", "MEETING", "STAGE_CHANGE", "ASSIGNMENT", "FOLLOW_UP", "CONVERSION"] as const;

export function sourceFromLeadRow(row: any): string {
  if (row.lead_source && (LEAD_SOURCES as readonly string[]).includes(row.lead_source)) return row.lead_source;
  const page = String(row.source_page ?? "");
  if (page === "/contact" || page.startsWith("/contact?")) return "WEBSITE_CONTACT";
  if (page === "/book-demo" || page.startsWith("/book-demo?")) return "BOOK_DEMO";
  return "DIRECT";
}

export function legacyStatusForStage(stage: string): string {
  switch (stage) {
    case "NEW": return "NEW";
    case "CONTACTED": return "CONTACTED";
    case "QUALIFIED":
    case "DEMO":
    case "PROPOSAL":
    case "NEGOTIATION": return "QUALIFIED";
    case "CONVERTED":
    case "LOST": return "CLOSED";
    default: return "NEW";
  }
}

export function stageForLegacyStatus(status: string, currentStage?: string | null): string {
  const current = currentStage && (CRM_STAGES as readonly string[]).includes(currentStage) ? currentStage : "NEW";
  switch (status) {
    case "NEW": return "NEW";
    case "CONTACTED": return "CONTACTED";
    case "QUALIFIED": return ["DEMO", "PROPOSAL", "NEGOTIATION", "CONVERTED"].includes(current) ? current : "QUALIFIED";
    case "CLOSED": return current === "CONVERTED" ? "CONVERTED" : "LOST";
    case "SPAM": return "LOST";
    default: return current;
  }
}

function normalizeFollowUp(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") fail(400, "Follow-up date must be text", "VALIDATION");
  const raw = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T10:00:00+05:30`);
    if (Number.isNaN(d.getTime())) fail(400, "Enter a valid follow-up date", "VALIDATION");
    return d.toISOString();
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) fail(400, "Enter a valid follow-up date and time", "VALIDATION");
  return d.toISOString();
}

async function platformStaff(assignedTo: string | null | undefined): Promise<{ id: string; name: string } | null> {
  if (!assignedTo) return null;
  const staff = await get<any>(`SELECT id, name, is_active FROM users WHERE id = ? AND is_platform_admin = 1`, assignedTo);
  if (!staff || !staff.is_active) fail(400, "Select an active platform staff member", "VALIDATION");
  return { id: staff.id, name: staff.name };
}

export async function recordLeadActivity(input: {
  leadId: string;
  kind: string;
  summary: string;
  details?: string | null;
  actor: PlatformActor;
  createdAt?: string;
}): Promise<any> {
  const id = uid();
  await run(
    `INSERT INTO crm_lead_activities (id, lead_id, kind, summary, details, user_id, user_name, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    id, input.leadId, input.kind, input.summary.slice(0, 300), input.details ?? null, input.actor.userId, input.actor.userName, input.createdAt ?? now(),
  );
  return await get<any>(`SELECT * FROM crm_lead_activities WHERE id = ?`, id);
}

async function createReminder(input: {
  leadId: string;
  dueAt: string;
  note?: string | null;
  assignedTo?: string | null;
  assignedToName?: string | null;
  actor: PlatformActor;
}): Promise<any> {
  const id = uid();
  await run(
    `INSERT INTO crm_lead_reminders (id, lead_id, assigned_to, assigned_to_name, due_at, note, status, created_by, created_by_name, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    id, input.leadId, input.assignedTo ?? null, input.assignedToName ?? null, input.dueAt, input.note ?? null, "PENDING", input.actor.userId, input.actor.userName, now(),
  );
  return await get<any>(`SELECT * FROM crm_lead_reminders WHERE id = ?`, id);
}

async function duplicateLeadsFor(lead: any, excludeId: string): Promise<any[]> {
  const rows = await all<any>(
    `SELECT id, reference, name, business_name, email, phone, crm_stage, created_at
       FROM website_leads WHERE id != ? AND status != 'SPAM' AND (lower(email) = lower(?) OR phone = ? OR lower(business_name) = lower(?))
      ORDER BY created_at DESC LIMIT 5`,
    excludeId, lead.email ?? "", lead.phone ?? "", lead.business_name ?? "",
  );
  return rows;
}

function makeManualReference(): string {
  return `LEAD-${istDate().replace(/-/g, "").slice(2)}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

// ---------- Manual lead creation ----------

export async function createManualLead(actor: PlatformActor, body: any): Promise<{ lead: any; duplicate: boolean; existing?: any }> {
  if (!body || typeof body !== "object") fail(400, "Invalid request body", "VALIDATION");
  const businessName = String(body.businessName ?? "").trim();
  const contactName = String(body.contactName ?? body.name ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  if (businessName.length < 2 || businessName.length > 140) fail(400, "Enter a restaurant or business name (2 to 140 characters)", "VALIDATION");
  if (contactName.length < 2 || contactName.length > 100) fail(400, "Enter a contact person name", "VALIDATION");
  const digits = phone.replace(/\D/g, "");
  if (!/^[0-9+\-\s()]+$/.test(phone) || digits.length < 7 || digits.length > 15) fail(400, "Enter a valid phone number with 7 to 15 digits", "VALIDATION");
  if (!isEmail(email) || email.length > 160) fail(400, "Enter a valid email address", "VALIDATION");

  const leadSourceRaw = String(body.leadSource ?? "MANUAL").trim().toUpperCase();
  if (!(LEAD_SOURCES as readonly string[]).includes(leadSourceRaw)) fail(400, "Select a valid lead source", "VALIDATION");
  const leadSource = leadSourceRaw;
  const location = body.location ? String(body.location).trim().slice(0, 120) : null;
  const branchCountRaw = body.branchCount ?? body.outlets ?? 1;
  const branchCount = Number(branchCountRaw);
  if (!Number.isInteger(branchCount) || branchCount < 1 || branchCount > 500) fail(400, "Number of outlets must be a whole number between 1 and 500", "VALIDATION");
  const planRaw = body.interestedPlan === undefined || body.interestedPlan === null || body.interestedPlan === "" ? null : String(body.interestedPlan).trim().toLowerCase();
  if (planRaw && !["starter", "growth", "pro", "not_sure"].includes(planRaw)) fail(400, "Select a valid interested plan", "VALIDATION");
  const notes = body.notes ? String(body.notes).trim() : null;
  if (notes && notes.length > 4000) fail(400, "Notes are too long (maximum 4000 characters)", "VALIDATION");
  const assigned = await platformStaff(body.assignedTo ? String(body.assignedTo) : null);
  const nextFollowUpAt = normalizeFollowUp(body.nextFollowUpAt ?? body.followUpAt);

  if (!body.force) {
    const dup = await get<any>(
      `SELECT id, reference, name, business_name, email, phone, crm_stage, created_at
         FROM website_leads
        WHERE status != 'SPAM' AND crm_stage != 'LOST'
          AND (lower(email) = ? OR lower(business_name) = ? OR phone LIKE ?)
        ORDER BY created_at DESC LIMIT 1`,
      email, businessName.toLowerCase(), `%${digits.slice(-10)}%`,
    );
    if (dup) {
      return { lead: dup, duplicate: true, existing: dup };
    }
  }

  const id = uid();
  const reference = makeManualReference();
  const ts = now();
  await tx(async () => {
    await run(
      `INSERT INTO website_leads (id, reference, lead_type, name, business_name, phone, email, business_type, branch_count, message,
          preferred_date, preferred_time, source_page, status, spam_score, ip_hash, user_agent, dedupe_hash, idempotency_key,
          internal_notes, crm_stage, lead_source, location, interested_plan, assigned_to, next_follow_up_at, created_by, created_by_name, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, reference, "ENQUIRY", contactName, businessName, phone, email, String(body.businessType ?? "Restaurant").slice(0, 60) || "Restaurant",
      branchCount, body.message ? String(body.message).slice(0, 2000) : null, null, null, "/platform/crm", "NEW", 0, null, null,
      `manual|${id}`, null, notes || null, "NEW", leadSource, location, planRaw, assigned?.id ?? null, nextFollowUpAt, actor.userId, actor.userName, ts, ts,
    );
    await recordLeadActivity({
      leadId: id, kind: "NOTE", summary: `Lead added manually (${leadSource.replace(/_/g, " ").toLowerCase()})`,
      details: notes, actor,
    });
    if (nextFollowUpAt) {
      await createReminder({ leadId: id, dueAt: nextFollowUpAt, note: notes ?? "Follow up with lead", assignedTo: assigned?.id ?? null, assignedToName: assigned?.name ?? null, actor });
    }
    await logAudit({
      tenantId: null, userId: actor.userId, userName: actor.userName, eventType: "CRM_LEAD_CREATED",
      entityType: "website_lead", entityId: id,
      metadata: { reference, businessName, source: leadSource, assignedTo: assigned?.id ?? null, plan: planRaw },
      ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
    });
  });
  return { lead: await get<any>(`SELECT * FROM website_leads WHERE id = ?`, id), duplicate: false };
}

// ---------- Lead update (pipeline, assignment, follow-up, notes) ----------

export async function updateLead(actor: PlatformActor, leadId: string, body: any): Promise<{ lead: any; events: any[]; activities: any[] }> {
  const row = await get<any>(`SELECT * FROM website_leads WHERE id = ?`, leadId);
  if (!row) fail(404, "Lead not found", "NOT_FOUND");
  if (!body || typeof body !== "object") fail(400, "Invalid request body", "VALIDATION");

  const hasStatus = body.status !== undefined && body.status !== null;
  const hasStage = body.crmStage !== undefined && body.crmStage !== null;
  const hasNotes = body.internalNotes !== undefined;
  const hasSource = body.leadSource !== undefined && body.leadSource !== null;
  const hasLocation = body.location !== undefined;
  const hasPlan = body.interestedPlan !== undefined;
  const hasAssigned = body.assignedTo !== undefined;
  const hasFollowUp = body.nextFollowUpAt !== undefined || body.followUpAt !== undefined;
  const hasOutlets = body.branchCount !== undefined || body.outlets !== undefined;
  const hasContact = body.contactName !== undefined || body.phone !== undefined || body.email !== undefined;
  if (![hasStatus, hasStage, hasNotes, hasSource, hasLocation, hasPlan, hasAssigned, hasFollowUp, hasOutlets, hasContact].some(Boolean)) {
    fail(400, "Provide a pipeline stage, status, assignment, follow-up, notes or contact detail to update", "VALIDATION");
  }

  const currentStage = row.crm_stage ?? stageForLegacyStatus(row.status);
  let nextStage = currentStage;
  let nextStatus = row.status;

  if (hasStage) {
    if (typeof body.crmStage !== "string") fail(400, "Stage must be text", "VALIDATION");
    const stage = body.crmStage.trim().toUpperCase();
    if (!(CRM_STAGES as readonly string[]).includes(stage)) fail(400, "Invalid pipeline stage", "VALIDATION");
    if (stage === "CONVERTED" && currentStage !== "CONVERTED") {
      fail(400, "Use the convert action to convert a lead. It creates the onboarding case and links the customer.", "USE_CONVERT_ACTION");
    }
    nextStage = stage;
    nextStatus = legacyStatusForStage(stage);
  }
  if (hasStatus) {
    if (typeof body.status !== "string") fail(400, "Status must be text", "VALIDATION");
    const status = body.status.trim().toUpperCase();
    if (!(LEGACY_STATUSES as readonly string[]).includes(status)) fail(400, "Invalid lead status", "VALIDATION");
    nextStatus = status;
    nextStage = stageForLegacyStatus(status, currentStage);
    if (nextStage === "CONVERTED" && hasStage) nextStage = legacyStatusForStage(nextStage);
  }

  let nextNotes = row.internal_notes ?? null;
  if (hasNotes) {
    if (body.internalNotes === null || body.internalNotes === "") nextNotes = null;
    else if (typeof body.internalNotes !== "string") fail(400, "Internal notes must be text", "VALIDATION");
    else {
      nextNotes = body.internalNotes.trim();
      if (nextNotes.length > 4000) fail(400, "Internal notes are too long (maximum 4000 characters)", "VALIDATION");
      if (!nextNotes) nextNotes = null;
    }
  }

  let nextSource = row.lead_source ?? sourceFromLeadRow(row);
  if (hasSource) {
    const src = String(body.leadSource).trim().toUpperCase();
    if (!(LEAD_SOURCES as readonly string[]).includes(src)) fail(400, "Select a valid lead source", "VALIDATION");
    nextSource = src;
  }
  let nextLocation = row.location ?? null;
  if (hasLocation) {
    if (body.location === null || body.location === "") nextLocation = null;
    else if (typeof body.location !== "string") fail(400, "Location must be text", "VALIDATION");
    else nextLocation = body.location.trim().slice(0, 120) || null;
  }
  let nextPlan = row.interested_plan ?? null;
  if (hasPlan) {
    if (body.interestedPlan === null || body.interestedPlan === "") nextPlan = null;
    else {
      const plan = String(body.interestedPlan).trim().toLowerCase();
      if (!["starter", "growth", "pro", "not_sure"].includes(plan)) fail(400, "Select a valid interested plan", "VALIDATION");
      nextPlan = plan;
    }
  }
  let nextAssigned = row.assigned_to ?? null;
  let assignedName: string | null = null;
  if (hasAssigned) {
    const staff = await platformStaff(body.assignedTo ? String(body.assignedTo) : null);
    nextAssigned = staff?.id ?? null;
    assignedName = staff?.name ?? null;
  }
  let nextFollowUp = row.next_follow_up_at ?? null;
  if (hasFollowUp) nextFollowUp = normalizeFollowUp(body.nextFollowUpAt ?? body.followUpAt);
  let nextBranchCount = row.branch_count;
  if (hasOutlets) {
    const n = Number(body.branchCount ?? body.outlets);
    if (!Number.isInteger(n) || n < 1 || n > 500) fail(400, "Number of outlets must be a whole number between 1 and 500", "VALIDATION");
    nextBranchCount = n;
  }
  let nextName = row.name;
  let nextPhone = row.phone;
  let nextEmail = row.email;
  if (hasContact) {
    if (body.contactName !== undefined) {
      const v = String(body.contactName ?? "").trim();
      if (v.length < 2 || v.length > 100) fail(400, "Enter a contact person name", "VALIDATION");
      nextName = v;
    }
    if (body.phone !== undefined) {
      const v = String(body.phone ?? "").trim();
      const d = v.replace(/\D/g, "");
      if (!/^[0-9+\-\s()]+$/.test(v) || d.length < 7 || d.length > 15) fail(400, "Enter a valid phone number with 7 to 15 digits", "VALIDATION");
      nextPhone = v;
    }
    if (body.email !== undefined) {
      const v = String(body.email ?? "").trim().toLowerCase();
      if (!isEmail(v) || v.length > 160) fail(400, "Enter a valid email address", "VALIDATION");
      nextEmail = v;
    }
  }

  const ts = now();
  const stageChanged = nextStage !== currentStage;
  const statusChanged = nextStatus !== row.status;
  const notesChanged = nextNotes !== (row.internal_notes ?? null);
  const assignedChanged = nextAssigned !== (row.assigned_to ?? null);
  const followUpChanged = nextFollowUp !== (row.next_follow_up_at ?? null);
  const otherChanged = nextSource !== (row.lead_source ?? sourceFromLeadRow(row)) || nextLocation !== (row.location ?? null) ||
    nextPlan !== (row.interested_plan ?? null) || nextBranchCount !== row.branch_count || nextName !== row.name || nextPhone !== row.phone || nextEmail !== row.email;
  const changed = stageChanged || statusChanged || notesChanged || assignedChanged || followUpChanged || otherChanged;
  const shouldAudit = statusChanged || stageChanged || notesChanged || assignedChanged || followUpChanged || otherChanged;
  if (!changed) {
    return { lead: row, events: await leadAuditEvents(row.id), activities: await leadActivities(row.id) };
  }

  await tx(async () => {
    await run(
      `UPDATE website_leads SET status = ?, crm_stage = ?, internal_notes = ?, lead_source = ?, location = ?, interested_plan = ?,
          assigned_to = ?, next_follow_up_at = ?, branch_count = ?, name = ?, phone = ?, email = ?,
          status_updated_by = ?, status_updated_at = ?, updated_at = ? WHERE id = ?`,
      nextStatus, nextStage, nextNotes, nextSource, nextLocation, nextPlan, nextAssigned, nextFollowUp, nextBranchCount,
      nextName, nextPhone, nextEmail,
      statusChanged || stageChanged ? actor.userName : row.status_updated_by ?? null,
      statusChanged || stageChanged ? ts : row.status_updated_at ?? null,
      ts, row.id,
    );
    if (shouldAudit) {
      await logAudit({
        tenantId: null, userId: actor.userId, userName: actor.userName, eventType: "WEBSITE_LEAD_UPDATED",
        entityType: "website_lead", entityId: row.id,
        metadata: {
          reference: row.reference, fromStatus: row.status, toStatus: nextStatus,
          fromStage: currentStage, toStage: nextStage, notesChanged,
          ...(assignedChanged ? { assignedTo: nextAssigned } : {}),
          ...(followUpChanged ? { nextFollowUpAt: nextFollowUp } : {}),
        },
        ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
      });
    }
    if (stageChanged) {
      await recordLeadActivity({
        leadId: row.id, kind: "STAGE_CHANGE", summary: `Stage changed from ${currentStage} to ${nextStage}`,
        actor, createdAt: ts,
      });
    }
    if (assignedChanged) {
      await recordLeadActivity({
        leadId: row.id, kind: "ASSIGNMENT",
        summary: assignedName ? `Assigned to ${assignedName}` : "Lead unassigned",
        actor, createdAt: ts,
      });
    }
    if (followUpChanged && nextFollowUp) {
      await createReminder({ leadId: row.id, dueAt: nextFollowUp, note: body.followUpNote ? String(body.followUpNote).slice(0, 300) : "Follow up with lead", assignedTo: nextAssigned, assignedToName: assignedName, actor });
    }
  });

  const updated = await get<any>(`SELECT * FROM website_leads WHERE id = ?`, row.id);
  return { lead: updated, events: await leadAuditEvents(row.id), activities: await leadActivities(row.id) };
}

export async function leadAuditEvents(id: string): Promise<any[]> {
  const rows = await all<any>(
    `SELECT id, event_type, user_name, metadata_json, created_at
       FROM audit_logs WHERE entity_type = 'website_lead' AND entity_id = ?
      ORDER BY created_at DESC LIMIT 50`,
    id,
  );
  return rows.map((r) => ({
    id: r.id, eventType: r.event_type, userName: r.user_name,
    metadata: safeJson<Record<string, unknown>>(r.metadata_json, {}), createdAt: r.created_at,
  }));
}

export async function leadActivities(leadId: string): Promise<any[]> {
  return await all<any>(`SELECT * FROM crm_lead_activities WHERE lead_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100`, leadId);
}

export async function leadReminders(leadId: string): Promise<any[]> {
  return await all<any>(`SELECT * FROM crm_lead_reminders WHERE lead_id = ? ORDER BY CASE WHEN status = 'PENDING' THEN 0 ELSE 1 END, due_at ASC LIMIT 50`, leadId);
}

export async function leadDetail(leadId: string): Promise<any> {
  const lead = await get<any>(`SELECT * FROM website_leads WHERE id = ?`, leadId);
  if (!lead) fail(404, "Lead not found", "NOT_FOUND");
  return {
    lead: {
      ...lead,
      crm_stage: lead.crm_stage ?? stageForLegacyStatus(lead.status),
      lead_source: sourceFromLeadRow(lead),
    },
    events: await leadAuditEvents(lead.id),
    activities: await leadActivities(lead.id),
    reminders: await leadReminders(lead.id),
    duplicates: await duplicateLeadsFor(lead, lead.id),
    onboardingCase: lead.id ? await caseForLead(lead.id) : null,
  };
}

// ---------- Activities and reminders ----------

export async function addLeadActivity(actor: PlatformActor, leadId: string, body: any): Promise<{ activity: any; lead: any }> {
  const lead = await get<any>(`SELECT * FROM website_leads WHERE id = ?`, leadId);
  if (!lead) fail(404, "Lead not found", "NOT_FOUND");
  const kind = String(body?.kind ?? "NOTE").trim().toUpperCase();
  if (!(ACTIVITY_KINDS as readonly string[]).includes(kind) || kind === "STAGE_CHANGE" || kind === "CONVERSION") {
    fail(400, "Activity kind must be NOTE, CALL, EMAIL, MEETING or FOLLOW_UP", "VALIDATION");
  }
  const summary = String(body?.summary ?? "").trim();
  if (summary.length < 2 || summary.length > 300) fail(400, "Enter a short summary (2 to 300 characters)", "VALIDATION");
  const details = body?.details ? String(body.details).trim().slice(0, 3000) : null;
  const dueAt = normalizeFollowUp(body?.dueAt ?? body?.nextFollowUpAt);
  const assigned = await platformStaff(body?.assignedTo ? String(body.assignedTo) : lead.assigned_to ?? null);

  const ts = now();
  const activity = await recordLeadActivity({ leadId, kind, summary, details, actor });
  if (dueAt) {
    await createReminder({ leadId, dueAt, note: details ?? summary, assignedTo: assigned?.id ?? null, assignedToName: assigned?.name ?? null, actor });
    if (dueAt !== (lead.next_follow_up_at ?? null)) {
      await run(`UPDATE website_leads SET next_follow_up_at = ?, updated_at = ? WHERE id = ?`, dueAt, ts, leadId);
    }
  } else if (kind === "FOLLOW_UP") {
    await run(`UPDATE website_leads SET next_follow_up_at = NULL, updated_at = ? WHERE id = ?`, ts, leadId);
  }
  if (body?.completeFollowUp === true) {
    await run(`UPDATE website_leads SET next_follow_up_at = NULL, updated_at = ? WHERE id = ?`, ts, leadId);
    await run(`UPDATE crm_lead_reminders SET status = 'DONE', completed_at = ? WHERE lead_id = ? AND status = 'PENDING'`, ts, leadId);
  }
  await logAudit({
    tenantId: null, userId: actor.userId, userName: actor.userName, eventType: "CRM_LEAD_ACTIVITY_LOGGED",
    entityType: "website_lead", entityId: leadId, metadata: { reference: lead.reference, kind, hasFollowUp: !!dueAt },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return { activity, lead: await get<any>(`SELECT * FROM website_leads WHERE id = ?`, leadId) };
}

export async function completeLeadReminder(actor: PlatformActor, reminderId: string): Promise<{ reminder: any }> {
  const reminder = await get<any>(`SELECT * FROM crm_lead_reminders WHERE id = ?`, reminderId);
  if (!reminder) fail(404, "Reminder not found", "NOT_FOUND");
  if (reminder.status !== "PENDING") fail(409, "This reminder is already closed", "INVALID_STATE");
  const ts = now();
  await run(`UPDATE crm_lead_reminders SET status = 'DONE', completed_at = ? WHERE id = ?`, ts, reminderId);
  await recordLeadActivity({ leadId: reminder.lead_id, kind: "FOLLOW_UP", summary: `Follow-up completed${reminder.note ? `: ${reminder.note}` : ""}`, actor });
  const lead = await get<any>(`SELECT id, reference, next_follow_up_at FROM website_leads WHERE id = ?`, reminder.lead_id);
  const nextPending = await get<any>(`SELECT due_at FROM crm_lead_reminders WHERE lead_id = ? AND status = 'PENDING' ORDER BY due_at ASC LIMIT 1`, reminder.lead_id);
  await run(`UPDATE website_leads SET next_follow_up_at = ?, updated_at = ? WHERE id = ?`, nextPending?.due_at ?? null, ts, reminder.lead_id);
  await logAudit({
    tenantId: null, userId: actor.userId, userName: actor.userName, eventType: "CRM_REMINDER_COMPLETED",
    entityType: "website_lead", entityId: reminder.lead_id, metadata: { reference: lead?.reference, reminderId },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return { reminder: await get<any>(`SELECT * FROM crm_lead_reminders WHERE id = ?`, reminderId) };
}

// ---------- Conversion: lead -> customer onboarding without re-entering data ----------

export async function convertLead(actor: PlatformActor, leadId: string, body: any = {}): Promise<{ lead: any; onboardingCase: any; existing: boolean }> {
  const lead = await get<any>(`SELECT * FROM website_leads WHERE id = ?`, leadId);
  if (!lead) fail(404, "Lead not found", "NOT_FOUND");
  if (lead.crm_stage === "CONVERTED" || lead.converted_tenant_id) {
    const existingCase = await caseForLead(lead.id);
    return { lead, onboardingCase: existingCase, existing: true };
  }
  if (lead.crm_stage === "LOST" || lead.status === "SPAM") {
    fail(409, "Lost or spam leads cannot be converted. Reopen the lead first.", "LEAD_CLOSED");
  }
  if (body?.existingTenantId) {
    const tenant = await get<any>(`SELECT id, name, slug, status FROM tenants WHERE id = ? AND slug != 'karobix-platform'`, String(body.existingTenantId));
    if (!tenant) fail(404, "Restaurant customer not found", "NOT_FOUND");
    const ts = now();
    await tx(async () => {
      await run(`UPDATE website_leads SET crm_stage = 'CONVERTED', status = 'CLOSED', converted_tenant_id = ?, converted_at = ?, status_updated_by = ?, status_updated_at = ?, updated_at = ? WHERE id = ?`,
        tenant.id, ts, actor.userName, ts, ts, lead.id);
      await recordLeadActivity({ leadId: lead.id, kind: "CONVERSION", summary: `Linked to existing customer ${tenant.name}`, actor });
      await logAudit({
        tenantId: tenant.id, userId: actor.userId, userName: actor.userName, eventType: "CRM_LEAD_CONVERTED",
        entityType: "website_lead", entityId: lead.id,
        metadata: { reference: lead.reference, tenantId: tenant.id, existingTenant: true },
        ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
      });
    });
    return { lead: await get<any>(`SELECT * FROM website_leads WHERE id = ?`, lead.id), onboardingCase: null, existing: false };
  }

  const existingCase = await caseForLead(lead.id);
  if (existingCase) {
    const ts = now();
    await run(`UPDATE website_leads SET crm_stage = 'CONVERTED', status = 'CLOSED', converted_tenant_id = COALESCE(converted_tenant_id, ?), converted_at = COALESCE(converted_at, ?), updated_at = ? WHERE id = ?`,
      existingCase.case?.tenant_id ?? null, ts, ts, lead.id);
    return { lead: await get<any>(`SELECT * FROM website_leads WHERE id = ?`, lead.id), onboardingCase: existingCase, existing: true };
  }

  const created = await createOnboardingCase(actor, {
    leadId: lead.id,
    businessName: lead.business_name,
    businessType: lead.business_type,
    contactName: lead.name,
    ownerName: String(body?.ownerName ?? lead.name).trim().slice(0, 80) || lead.name,
    ownerEmail: String(body?.ownerEmail ?? lead.email).trim().toLowerCase(),
    phone: lead.phone,
    city: body?.city ? String(body.city).trim().slice(0, 80) : lead.location ?? null,
    state: body?.state ? String(body.state).trim().slice(0, 80) : null,
    stateCode: body?.stateCode ? String(body.stateCode).trim().slice(0, 2) : null,
    addressLine1: body?.addressLine1 ? String(body.addressLine1).trim().slice(0, 200) : null,
    pincode: body?.pincode ? String(body.pincode).trim().slice(0, 10) : null,
    gstin: body?.gstin ? String(body.gstin).trim().toUpperCase() : null,
    branchCount: lead.branch_count,
    planCode: body?.planCode ? String(body.planCode) : lead.interested_plan && lead.interested_plan !== "not_sure" ? lead.interested_plan : "starter",
    assignedTo: lead.assigned_to ?? actor.userId,
    fromLead: true,
  }, { allowDuplicateEmail: true });

  const ts = now();
  await run(`UPDATE website_leads SET crm_stage = 'CONVERTED', status = 'CLOSED', converted_at = ?, status_updated_by = ?, status_updated_at = ?, updated_at = ? WHERE id = ?`,
    ts, actor.userName, ts, ts, lead.id);
  await recordLeadActivity({ leadId: lead.id, kind: "CONVERSION", summary: `Converted to customer onboarding case ${created.case.case_number}`, actor });
  await logAudit({
    tenantId: null, userId: actor.userId, userName: actor.userName, eventType: "CRM_LEAD_CONVERTED",
    entityType: "website_lead", entityId: lead.id,
    metadata: { reference: lead.reference, onboardingCaseId: created.case.id, caseNumber: created.case.case_number },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return { lead: await get<any>(`SELECT * FROM website_leads WHERE id = ?`, lead.id), onboardingCase: created.case, existing: false };
}

// ---------- Pipeline reports ----------

export async function crmReport(): Promise<any> {
  const stageRows = await all<any>(`SELECT COALESCE(crm_stage, 'NEW') AS stage, COUNT(*) AS count FROM website_leads GROUP BY COALESCE(crm_stage, 'NEW')`);
  const stageCounts: Record<string, number> = Object.fromEntries(CRM_STAGES.map((s) => [s, 0]));
  for (const row of stageRows) stageCounts[row.stage in stageCounts ? row.stage : "NEW"] += Number(row.count) || 0;

  const leads = await all<any>(`SELECT crm_stage, lead_source, source_page, status, assigned_to, created_at, converted_at, next_follow_up_at FROM website_leads`);
  const sourceCounts: Record<string, { total: number; converted: number }> = {};
  for (const l of leads) {
    const src = sourceFromLeadRow(l);
    if (!sourceCounts[src]) sourceCounts[src] = { total: 0, converted: 0 };
    sourceCounts[src].total += 1;
    if (l.crm_stage === "CONVERTED" || l.converted_at) sourceCounts[src].converted += 1;
  }

  const total = leads.length;
  const converted = leads.filter((l) => l.crm_stage === "CONVERTED" || l.converted_at).length;
  const open = leads.filter((l) => !["CONVERTED", "LOST"].includes(l.crm_stage ?? "NEW") && l.status !== "CLOSED" && l.status !== "SPAM").length;
  const ts = now();
  const overdueReminders = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM crm_lead_reminders WHERE status = 'PENDING' AND due_at < ?`, ts))!.c;
  const pendingReminders = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM crm_lead_reminders WHERE status = 'PENDING'`))!.c;

  const staffRows = await all<any>(
    `SELECT u.id, u.name,
            (SELECT COUNT(*) FROM website_leads l WHERE l.assigned_to = u.id AND COALESCE(l.crm_stage, 'NEW') NOT IN ('CONVERTED','LOST')) AS open_leads,
            (SELECT COUNT(*) FROM website_leads l WHERE l.assigned_to = u.id AND l.crm_stage = 'CONVERTED') AS converted_leads
       FROM users u WHERE u.is_platform_admin = 1 AND u.is_active = 1 ORDER BY u.name`,
  );

  const byStage = CRM_STAGES.map((stage) => ({ stage, count: stageCounts[stage] ?? 0 }));
  const conversionRate = total > 0 ? Math.round((converted / total) * 1000) / 10 : 0;
  return {
    total, open, converted, conversionRate, pendingReminders, overdueReminders,
    stageCounts, byStage,
    bySource: Object.entries(sourceCounts).map(([source, v]) => ({ source, ...v })).sort((a, b) => b.total - a.total),
    byAssignee: staffRows.map((s) => ({ id: s.id, name: s.name, openLeads: Number(s.open_leads) || 0, convertedLeads: Number(s.converted_leads) || 0 })),
  };
}

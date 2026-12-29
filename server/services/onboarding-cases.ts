import { randomBytes } from "node:crypto";
import { all, get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import { fail, isEmail, istDate, isValidGstin, now, safeJson, uid } from "../lib/util";
import {
  completeTenantOnboarding,
  createBranchForTenant,
  parseProvisionInput,
  provisionRestaurant,
  type PlatformActor,
  type ProvisionResult,
} from "./provisioning";

export interface OnboardingStepDef {
  key: string;
  label: string;
  description: string;
  required: boolean;
  auto?: boolean;
}

/** Lead -> Customer -> Restaurant account -> Owner account -> Outlet -> Configuration -> Menu -> Inventory -> Kitchen/KOT -> Employees -> Printing -> Integrations -> Testing -> Go-live. */
export const ONBOARDING_STEPS: OnboardingStepDef[] = [
  { key: "CUSTOMER_CREATED", label: "Customer record", description: "The customer record exists from the lead or manual entry.", required: true, auto: true },
  { key: "RESTAURANT_CREATED", label: "Restaurant account", description: "The restaurant tenant is created in KAROBIX.", required: true, auto: true },
  { key: "OWNER_CREATED", label: "Owner account invited", description: "The primary restaurant owner has a secure invitation to set their password.", required: true, auto: true },
  { key: "OUTLET_SETUP", label: "Outlet setup", description: "The first outlet is created. Add more outlets if needed.", required: true, auto: true },
  { key: "CONFIGURATION", label: "Configuration", description: "Business information, operating hours, taxes and billing are confirmed.", required: true },
  { key: "MENU", label: "Menu", description: "Menu categories, items, variants and add-ons are added.", required: true },
  { key: "INVENTORY", label: "Inventory", description: "Ingredients, recipes and opening stock are configured.", required: false },
  { key: "KITCHEN_KOT", label: "Kitchen and KOT", description: "Kitchen stations are active and KOT printing is confirmed.", required: true },
  { key: "EMPLOYEES", label: "Employees", description: "Employees are added and invited with the right permissions.", required: true },
  { key: "PRINTING", label: "Printing", description: "Receipt and KOT printers are configured on the POS devices.", required: false },
  { key: "INTEGRATIONS", label: "Online channels", description: "Online ordering channels and menu mapping are connected.", required: false },
  { key: "TESTING", label: "Operational testing", description: "A test order was completed from order to kitchen to bill.", required: true },
  { key: "GO_LIVE", label: "Go live", description: "The restaurant is activated after every required step is complete.", required: false, auto: true },
];

const STEP_KEYS = ONBOARDING_STEPS.map((s) => s.key);
const STEP_STATUSES = ["PENDING", "IN_PROGRESS", "DONE", "BLOCKED"];
const CASE_STATUSES = ["IN_PROGRESS", "READY_FOR_GO_LIVE", "ACTIVE", "CANCELLED"];
const REQUIRED_KEYS = ONBOARDING_STEPS.filter((s) => s.required).map((s) => s.key);

function makeCaseNumber(): string {
  return `ONB-${istDate().replace(/-/g, "").slice(2)}-${randomBytes(2).toString("hex").toUpperCase()}`;
}

async function platformStaff(assignedTo: string | null | undefined): Promise<{ id: string; name: string } | null> {
  if (!assignedTo) return null;
  const staff = await get<any>(`SELECT id, name, is_active FROM users WHERE id = ? AND is_platform_admin = 1`, assignedTo);
  if (!staff || !staff.is_active) fail(400, "Select an active platform staff member", "VALIDATION");
  return { id: staff.id, name: staff.name };
}

async function stepsMap(caseId: string): Promise<Map<string, any>> {
  const rows = await all<any>(`SELECT * FROM onboarding_case_steps WHERE case_id = ?`, caseId);
  return new Map(rows.map((r) => [r.step_key, r]));
}

function expandSteps(stored: Map<string, any>) {
  return ONBOARDING_STEPS.map((def) => {
    const row = stored.get(def.key);
    return {
      key: def.key,
      label: def.label,
      description: def.description,
      required: def.required,
      auto: !!def.auto,
      status: row?.status ?? "PENDING",
      notes: row?.notes ?? null,
      detail: safeJson<Record<string, unknown>>(row?.detail_json, {}),
      updatedBy: row?.updated_by_name ?? null,
      updatedAt: row?.updated_at ?? null,
    };
  });
}

function progressFor(steps: { key: string; status: string; required: boolean }[]) {
  const done = steps.filter((s) => s.status === "DONE").length;
  const requiredDone = steps.filter((s) => s.required && s.status === "DONE").length;
  const requiredTotal = steps.filter((s) => s.required).length;
  const missing = steps.filter((s) => s.required && s.status !== "DONE").map((s) => s.key);
  return {
    done, total: steps.length, requiredDone, requiredTotal,
    percent: steps.length ? Math.round((done / steps.length) * 100) : 0,
    requiredPercent: requiredTotal ? Math.round((requiredDone / requiredTotal) * 100) : 100,
    missingRequired: missing,
    readyForGoLive: missing.length === 0,
  };
}

async function writeStep(
  caseId: string,
  stepKey: string,
  patch: { status?: string; notes?: string | null; detail?: Record<string, unknown> },
  actor: PlatformActor,
): Promise<void> {
  const existing = await get<any>(`SELECT * FROM onboarding_case_steps WHERE case_id = ? AND step_key = ?`, caseId, stepKey);
  const ts = now();
  const nextDetail = { ...safeJson<Record<string, unknown>>(existing?.detail_json, {}), ...(patch.detail ?? {}) };
  if (!existing) {
    await run(
      `INSERT INTO onboarding_case_steps (case_id, step_key, status, notes, detail_json, updated_by, updated_by_name, updated_at) VALUES (?,?,?,?,?,?,?,?)`,
      caseId, stepKey, patch.status ?? "PENDING", patch.notes ?? null, JSON.stringify(nextDetail), actor.userId, actor.userName, ts,
    );
  } else {
    await run(
      `UPDATE onboarding_case_steps SET status = ?, notes = ?, detail_json = ?, updated_by = ?, updated_by_name = ?, updated_at = ? WHERE case_id = ? AND step_key = ?`,
      patch.status ?? existing.status,
      patch.notes !== undefined ? patch.notes : existing.notes,
      JSON.stringify(nextDetail), actor.userId, actor.userName, ts, caseId, stepKey,
    );
  }
}

async function refreshCaseStatus(caseId: string): Promise<string> {
  const c = await get<any>(`SELECT status FROM onboarding_cases WHERE id = ?`, caseId);
  if (!c) fail(404, "Onboarding case not found", "NOT_FOUND");
  if (c.status === "ACTIVE" || c.status === "CANCELLED") return c.status;
  const steps = expandSteps(await stepsMap(caseId));
  const progress = progressFor(steps);
  const next = progress.readyForGoLive ? "READY_FOR_GO_LIVE" : "IN_PROGRESS";
  if (next !== c.status) await run(`UPDATE onboarding_cases SET status = ?, updated_at = ? WHERE id = ?`, next, now(), caseId);
  return next;
}

export async function caseForLead(leadId: string): Promise<any | null> {
  const row = await get<any>(`SELECT id FROM onboarding_cases WHERE lead_id = ?`, leadId);
  if (!row) return null;
  return await getCaseDetail(row.id);
}

export interface CreateCaseInput {
  leadId?: string | null;
  businessName: string;
  businessType?: string | null;
  contactName?: string | null;
  ownerName: string;
  ownerEmail: string;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  stateCode?: string | null;
  addressLine1?: string | null;
  pincode?: string | null;
  gstin?: string | null;
  branchCount?: number;
  planCode?: string;
  assignedTo?: string | null;
  fromLead?: boolean;
}

export async function createOnboardingCase(
  actor: PlatformActor,
  input: CreateCaseInput,
  opts: { allowDuplicateEmail?: boolean } = {},
): Promise<{ case: any; existing: boolean }> {
  const businessName = String(input.businessName ?? "").trim();
  if (businessName.length < 2 || businessName.length > 140) fail(400, "Enter a restaurant or business name (2 to 140 characters)", "VALIDATION");
  const ownerEmail = String(input.ownerEmail ?? "").trim().toLowerCase();
  if (!isEmail(ownerEmail) || ownerEmail.length > 160) fail(400, "Enter a valid owner email address", "VALIDATION");
  const ownerName = String(input.ownerName ?? input.contactName ?? "").trim();
  if (ownerName.length < 2 || ownerName.length > 80) fail(400, "Enter the owner name (2 to 80 characters)", "VALIDATION");
  const branchCountRaw = input.branchCount ?? 1;
  const branchCount = Number(branchCountRaw);
  if (!Number.isInteger(branchCount) || branchCount < 1 || branchCount > 500) fail(400, "Number of outlets must be between 1 and 500", "VALIDATION");
  const planCode = String(input.planCode ?? "starter").trim().toLowerCase();
  if (!["starter", "growth", "pro"].includes(planCode)) fail(400, "Select a valid plan: starter, growth or pro", "VALIDATION");
  const gstinRaw = input.gstin ? String(input.gstin).trim().toUpperCase() : null;
  if (gstinRaw && !isValidGstin(gstinRaw)) fail(400, "GSTIN must be a valid 15-character GST number", "VALIDATION");
  const phone = input.phone ? String(input.phone).trim().slice(0, 20) : null;
  if (phone && phone.replace(/\D/g, "").length < 7) fail(400, "Enter a valid phone number", "VALIDATION");
  const assigned = await platformStaff(input.assignedTo ?? null);

  if (input.leadId) {
    const lead = await get<any>(`SELECT id FROM website_leads WHERE id = ?`, input.leadId);
    if (!lead) fail(404, "Lead not found", "NOT_FOUND");
    const existing = await get<any>(`SELECT id FROM onboarding_cases WHERE lead_id = ?`, input.leadId);
    if (existing) return { case: await getCaseDetail(existing.id), existing: true };
  }
  if (!opts.allowDuplicateEmail) {
    const existingOpen = await get<any>(
      `SELECT id, case_number, status FROM onboarding_cases WHERE lower(owner_email) = ? AND status IN ('IN_PROGRESS','READY_FOR_GO_LIVE') ORDER BY created_at DESC LIMIT 1`,
      ownerEmail,
    );
    if (existingOpen) fail(409, `An open onboarding case (${existingOpen.case_number}) already exists for this owner email. Resume that case instead.`, "DUPLICATE_CASE", { caseId: existingOpen.id });
  } else {
    const existingOpen = await get<any>(
      `SELECT id, case_number FROM onboarding_cases WHERE lower(owner_email) = ? AND status IN ('IN_PROGRESS','READY_FOR_GO_LIVE') ORDER BY created_at DESC LIMIT 1`,
      ownerEmail,
    );
    if (existingOpen) return { case: await getCaseDetail(existingOpen.id), existing: true };
  }

  const id = uid();
  const ts = now();
  let caseNumber = makeCaseNumber();
  while (await get(`SELECT id FROM onboarding_cases WHERE case_number = ?`, caseNumber)) caseNumber = makeCaseNumber();

  await tx(async () => {
    await run(
      `INSERT INTO onboarding_cases (id, case_number, lead_id, tenant_id, business_name, business_type, contact_name, owner_name, owner_email,
          phone, city, state, state_code, address_line1, pincode, gstin, branch_count, plan_code, interested_plan, status,
          assigned_to, assigned_to_name, created_by, created_by_name, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, caseNumber, input.leadId ?? null, null, businessName, input.businessType ?? null, input.contactName ?? null, ownerName, ownerEmail,
      phone, input.city ?? null, input.state ?? null, input.stateCode ?? null, input.addressLine1 ?? null, input.pincode ?? null, gstinRaw,
      branchCount, planCode, planCode, "IN_PROGRESS", assigned?.id ?? null, assigned?.name ?? null, actor.userId, actor.userName, ts, ts,
    );
    for (const step of ONBOARDING_STEPS) {
      const isCustomerStep = step.key === "CUSTOMER_CREATED";
      await run(
        `INSERT INTO onboarding_case_steps (case_id, step_key, status, notes, detail_json, updated_by, updated_by_name, updated_at) VALUES (?,?,?,?,?,?,?,?)`,
        id, step.key, isCustomerStep ? "DONE" : "PENDING", null,
        JSON.stringify(isCustomerStep ? { leadId: input.leadId ?? null, source: input.fromLead ? "lead" : "manual" } : {}),
        isCustomerStep ? actor.userId : null, isCustomerStep ? actor.userName : null, ts,
      );
    }
    await logAudit({
      tenantId: null, userId: actor.userId, userName: actor.userName, eventType: "ONBOARDING_CASE_CREATED",
      entityType: "onboarding_case", entityId: id,
      metadata: { caseNumber, businessName, ownerEmail, planCode, leadId: input.leadId ?? null, fromLead: !!input.fromLead },
      ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
    });
  });
  return { case: await getCaseDetail(id), existing: false };
}

export async function listCases(filters: { status?: string | null; q?: string | null; assignedTo?: string | null; limit?: number } = {}): Promise<any> {
  const where = ["1 = 1"];
  const params: any[] = [];
  if (filters.status) {
    if (!CASE_STATUSES.includes(filters.status)) fail(400, "Invalid onboarding status filter", "VALIDATION");
    where.push("c.status = ?");
    params.push(filters.status);
  }
  if (filters.assignedTo) {
    where.push("c.assigned_to = ?");
    params.push(filters.assignedTo);
  }
  const q = (filters.q ?? "").trim().toLowerCase().slice(0, 80).replace(/[^a-z0-9@.+ -]/g, "");
  if (q) {
    where.push("(LOWER(c.case_number) LIKE ? OR LOWER(c.business_name) LIKE ? OR LOWER(c.owner_email) LIKE ? OR LOWER(c.owner_name) LIKE ? OR LOWER(COALESCE(c.phone,'')) LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(filters.limit ?? 100) || 100)));
  const rows = await all<any>(
    `SELECT c.*, t.name AS tenant_name, t.status AS tenant_status, t.slug AS tenant_slug
       FROM onboarding_cases c LEFT JOIN tenants t ON t.id = c.tenant_id
      WHERE ${where.join(" AND ")} ORDER BY c.updated_at DESC LIMIT ?`,
    ...params, limit,
  );
  const counts: Record<string, number> = Object.fromEntries(CASE_STATUSES.map((s) => [s, 0]));
  for (const row of await all<any>(`SELECT status, COUNT(*) AS c FROM onboarding_cases GROUP BY status`)) counts[row.status] = Number(row.c) || 0;
  const items = [];
  for (const row of rows) {
    const steps = expandSteps(await stepsMap(row.id));
    items.push({ ...row, business_name: row.business_name, progress: progressFor(steps), currentSteps: steps.filter((s) => s.status !== "DONE" && s.status !== "PENDING").map((s) => s.label) });
  }
  return { items, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
}

export async function getCaseDetail(caseId: string): Promise<any> {
  const c = await get<any>(`SELECT * FROM onboarding_cases WHERE id = ?`, caseId);
  if (!c) fail(404, "Onboarding case not found", "NOT_FOUND");
  const steps = expandSteps(await stepsMap(c.id));
  const progress = progressFor(steps);
  const tenant = c.tenant_id
    ? await get<any>(
      `SELECT t.id, t.name, t.slug, t.status, t.created_at, bp.onboarding_complete, bp.city, bp.phone, bp.email, bp.gstin
         FROM tenants t LEFT JOIN business_profiles bp ON bp.tenant_id = t.id WHERE t.id = ?`,
      c.tenant_id,
    )
    : null;
  const outlets = c.tenant_id ? await all<any>(`SELECT id, name, code, city, phone, open_time, close_time, is_active FROM branches WHERE tenant_id = ? ORDER BY created_at`, c.tenant_id) : [];
  const lead = c.lead_id ? await get<any>(`SELECT id, reference, lead_type, name, business_name, phone, email, crm_stage, status FROM website_leads WHERE id = ?`, c.lead_id) : null;
  const ownerActivated = c.tenant_id
    ? !!(await get<any>(
      `SELECT u.id FROM users u JOIN tenant_users tu ON tu.user_id = u.id AND tu.tenant_id = ? AND tu.status = 'active'
         JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = ? JOIN roles r ON r.id = ur.role_id
        WHERE r.code = 'owner' AND u.is_active = 1 LIMIT 1`,
      c.tenant_id, c.tenant_id,
    ))
    : false;
  const events = (await all<any>(
    `SELECT id, event_type, user_name, metadata_json, created_at FROM audit_logs WHERE entity_type = 'onboarding_case' AND entity_id = ? ORDER BY created_at DESC LIMIT 40`,
    c.id,
  )).map((e) => ({ id: e.id, eventType: e.event_type, userName: e.user_name, metadata: safeJson(e.metadata_json, {}), createdAt: e.created_at }));

  return {
    case: c,
    steps,
    progress,
    tenant: tenant ? { ...tenant, onboarding_complete: !!tenant.onboarding_complete } : null,
    outlets: outlets.map((o) => ({ ...o, is_active: !!o.is_active })),
    lead,
    ownerActivated,
    events,
  };
}

/** Create the tenant, first outlet and owner invitation from the onboarding case. Idempotent guard: one tenant per case. */
export async function provisionCase(actor: PlatformActor, caseId: string, body: any = {}): Promise<{ case: any; provision: ProvisionResult }> {
  const c = await get<any>(`SELECT * FROM onboarding_cases WHERE id = ?`, caseId);
  if (!c) fail(404, "Onboarding case not found", "NOT_FOUND");
  if (c.status === "CANCELLED") fail(409, "This onboarding case is cancelled", "CASE_CANCELLED");
  if (c.tenant_id) fail(409, "This onboarding case already has a restaurant account. Open the restaurant instead.", "ALREADY_PROVISIONED", { tenantId: c.tenant_id });

  const b = body && typeof body === "object" ? body : {};
  const rawInput: Record<string, unknown> = {
    ownerName: c.owner_name || c.contact_name || "Owner",
    ownerEmail: c.owner_email,
    businessName: b.businessName ?? c.business_name,
    legalName: b.legalName ?? c.business_name,
    category: b.category ?? "restaurant",
    gstin: b.gstin ?? c.gstin ?? undefined,
    pan: b.pan ?? undefined,
    addressLine1: b.addressLine1 ?? c.address_line1 ?? "Address to be confirmed",
    city: b.city ?? c.city ?? "City to be confirmed",
    state: b.state ?? c.state ?? "State to be confirmed",
    stateCode: b.stateCode ?? c.state_code ?? undefined,
    pincode: b.pincode ?? c.pincode ?? "000000",
    phone: b.phone ?? c.phone ?? undefined,
    branchName: b.branchName ?? "Main Outlet",
    branchCode: b.branchCode ?? undefined,
    invoicePrefix: b.invoicePrefix ?? undefined,
    taxRateBps: b.taxRateBps ?? 500,
    taxName: b.taxName ?? undefined,
    serviceChargeEnabled: b.serviceChargeEnabled ?? false,
    serviceChargeBps: b.serviceChargeBps ?? 0,
    serviceModes: b.serviceModes ?? ["TABLE", "COUNTER"],
    posPreferences: b.posPreferences,
    planCode: b.planCode ?? c.plan_code ?? "starter",
    initialMenu: b.initialMenu,
  };
  const input = parseProvisionInput(rawInput);
  const result = await provisionRestaurant(actor, input);

  const ts = now();
  await tx(async () => {
    await run(`UPDATE onboarding_cases SET tenant_id = ?, updated_at = ? WHERE id = ?`, result.tenantId, ts, c.id);
    await writeStep(c.id, "RESTAURANT_CREATED", {
      status: "DONE",
      detail: { tenantId: result.tenantId, businessName: result.businessName, planCode: input.planCode, menuItemsCreated: result.menuItemsCreated },
    }, actor);
    await writeStep(c.id, "OWNER_CREATED", {
      status: "DONE",
      detail: {
        invitationId: result.invitation.id, ownerEmail: result.ownerEmail, expiresAt: result.invitation.expiresAt,
        emailConfigured: result.invitation.emailConfigured, emailSent: result.invitation.emailSent,
      },
    }, actor);
    await writeStep(c.id, "OUTLET_SETUP", {
      status: "DONE",
      detail: { branchId: result.branchId, branchName: input.branchName, city: input.city, outlets: 1 },
    }, actor);
    if (result.menuItemsCreated > 0) {
      await writeStep(c.id, "MENU", { status: "IN_PROGRESS", detail: { menuItemsCreated: result.menuItemsCreated } }, actor);
    }
    await logAudit({
      tenantId: result.tenantId, branchId: result.branchId, userId: actor.userId, userName: actor.userName,
      eventType: "ONBOARDING_TENANT_PROVISIONED", entityType: "onboarding_case", entityId: c.id,
      metadata: {
        caseNumber: c.case_number, businessName: result.businessName, tenantId: result.tenantId,
        branchId: result.branchId, ownerEmail: result.ownerEmail, planCode: input.planCode,
        invitationEmailSent: result.invitation.emailSent,
      },
      ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
    });
  });
  await refreshCaseStatus(c.id);
  return { case: await getCaseDetail(c.id), provision: result };
}

/** Apply real restaurant configuration (profile, taxes/billing fields, operating hours) from an onboarding case. */
export async function configureCase(actor: PlatformActor, caseId: string, body: any): Promise<any> {
  const c = await get<any>(`SELECT * FROM onboarding_cases WHERE id = ?`, caseId);
  if (!c) fail(404, "Onboarding case not found", "NOT_FOUND");
  if (!c.tenant_id) fail(409, "Create the restaurant account before configuration", "TENANT_REQUIRED");
  if (!body || typeof body !== "object") fail(400, "Invalid configuration body", "VALIDATION");

  const profile = await get<any>(`SELECT * FROM business_profiles WHERE tenant_id = ?`, c.tenant_id);
  if (!profile) fail(404, "Business profile not found", "NOT_FOUND");
  const sets: string[] = [];
  const params: any[] = [];
  const strFields: [string, number][] = [
    ["legal_name", 160], ["trade_name", 160], ["phone", 20], ["email", 160], ["address_line1", 200], ["address_line2", 200],
    ["city", 80], ["state", 80], ["state_code", 2], ["pincode", 10], ["invoice_prefix", 8], ["pan", 12],
  ];
  for (const [field, max] of strFields) {
    if (body[field] === undefined) continue;
    if (body[field] === null || body[field] === "") { sets.push(`${field} = NULL`); continue; }
    const v = String(body[field]).trim().slice(0, max);
    if (field === "email" && !isEmail(v)) fail(400, "Enter a valid business email address", "VALIDATION");
    if (field === "invoice_prefix") {
      const up = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!up) fail(400, "Invoice prefix must contain letters or numbers", "VALIDATION");
      sets.push(`${field} = ?`); params.push(up); continue;
    }
    sets.push(`${field} = ?`); params.push(field === "pan" ? v.toUpperCase() : v);
  }
  if (body.gstin !== undefined) {
    if (body.gstin === null || body.gstin === "") { sets.push("gstin = NULL"); }
    else {
      const g = String(body.gstin).trim().toUpperCase();
      if (!isValidGstin(g)) fail(400, "GSTIN must be a valid 15-character GST number", "VALIDATION");
      sets.push("gstin = ?"); params.push(g);
    }
  }
  if (body.serviceChargeEnabled !== undefined) {
    sets.push("service_charge_enabled = ?"); params.push(body.serviceChargeEnabled ? 1 : 0);
  }
  if (body.serviceChargeBps !== undefined) {
    const n = Number(body.serviceChargeBps);
    if (!Number.isFinite(n) || n < 0 || n > 2000) fail(400, "Service charge must be between 0 and 20 percent", "VALIDATION");
    sets.push("service_charge_bps = ?"); params.push(Math.round(n));
  }
  if (body.tax_inclusive !== undefined) { sets.push("tax_inclusive = ?"); params.push(body.tax_inclusive ? 1 : 0); }
  if (sets.length) {
    sets.push("updated_at = ?"); params.push(now());
    await run(`UPDATE business_profiles SET ${sets.join(", ")} WHERE tenant_id = ?`, ...params, c.tenant_id);
  }

  const branchId = body.branchId ? String(body.branchId) : (await get<any>(`SELECT id FROM branches WHERE tenant_id = ? ORDER BY created_at LIMIT 1`, c.tenant_id))?.id;
  if (branchId) {
    const branch = await get<any>(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, branchId, c.tenant_id);
    if (!branch) fail(404, "Outlet not found", "NOT_FOUND");
    const bsets: string[] = [];
    const bparams: any[] = [];
    for (const field of ["open_time", "close_time"] as const) {
      if (body[field] === undefined) continue;
      const v = String(body[field]);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) fail(400, "Operating hours must use the HH:MM format", "VALIDATION");
      bsets.push(`${field} = ?`); bparams.push(v);
    }
    for (const field of ["branchName", "branchPhone", "branchAddress"] as const) {
      if (body[field] === undefined) continue;
      const col = field === "branchName" ? "name" : field === "branchPhone" ? "phone" : "address";
      bsets.push(`${col} = ?`); bparams.push(String(body[field] ?? "").trim().slice(0, 200) || null);
    }
    if (bsets.length) await run(`UPDATE branches SET ${bsets.join(", ")} WHERE id = ?`, ...bparams, branchId);
  }
  // Keep the case record in sync with configured profile details.
  await run(
    `UPDATE onboarding_cases SET phone = COALESCE(?, phone), city = COALESCE(?, city), state = COALESCE(?, state), state_code = COALESCE(?, state_code),
        address_line1 = COALESCE(?, address_line1), pincode = COALESCE(?, pincode), gstin = COALESCE(?, gstin), updated_at = ? WHERE id = ?`,
    body.phone ? String(body.phone).slice(0, 20) : null, body.city ? String(body.city).slice(0, 80) : null,
    body.state ? String(body.state).slice(0, 80) : null, body.stateCode ? String(body.stateCode).slice(0, 2) : null,
    body.addressLine1 ? String(body.addressLine1).slice(0, 200) : null, body.pincode ? String(body.pincode).slice(0, 10) : null,
    body.gstin ? String(body.gstin).toUpperCase() : null, now(), c.id,
  );
  await writeStep(c.id, "CONFIGURATION", { status: "IN_PROGRESS", detail: { configuredAt: now(), branchId: branchId ?? null } }, actor);
  await logAudit({
    tenantId: c.tenant_id, branchId: branchId ?? null, userId: actor.userId, userName: actor.userName,
    eventType: "ONBOARDING_CONFIGURATION_UPDATED", entityType: "onboarding_case", entityId: c.id,
    metadata: { caseNumber: c.case_number, fieldsUpdated: sets.map((s) => s.split(" =")[0]).filter((f) => f !== "updated_at") },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return await getCaseDetail(c.id);
}

export async function addCaseOutlet(actor: PlatformActor, caseId: string, body: any): Promise<{ branch: any; case: any }> {
  const c = await get<any>(`SELECT * FROM onboarding_cases WHERE id = ?`, caseId);
  if (!c) fail(404, "Onboarding case not found", "NOT_FOUND");
  if (!c.tenant_id) fail(409, "Create the restaurant account before adding outlets", "TENANT_REQUIRED");
  const branch = await createBranchForTenant(actor, c.tenant_id, body);
  const count = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM branches WHERE tenant_id = ?`, c.tenant_id))!.c;
  await writeStep(c.id, "OUTLET_SETUP", { status: "DONE", detail: { outlets: count } }, actor);
  await logAudit({
    tenantId: c.tenant_id, branchId: branch.id, userId: actor.userId, userName: actor.userName,
    eventType: "ONBOARDING_OUTLET_ADDED", entityType: "onboarding_case", entityId: c.id,
    metadata: { caseNumber: c.case_number, branchName: branch.name, branchCode: branch.code, outlets: count },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return { branch, case: await getCaseDetail(c.id) };
}

export async function updateCaseStep(actor: PlatformActor, caseId: string, stepKeyRaw: string, body: any): Promise<any> {
  const c = await get<any>(`SELECT * FROM onboarding_cases WHERE id = ?`, caseId);
  if (!c) fail(404, "Onboarding case not found", "NOT_FOUND");
  if (c.status === "CANCELLED") fail(409, "This onboarding case is cancelled", "CASE_CANCELLED");
  const stepKey = String(stepKeyRaw ?? "").trim().toUpperCase();
  const def = ONBOARDING_STEPS.find((s) => s.key === stepKey);
  if (!def) fail(400, "Unknown onboarding step", "VALIDATION");
  if (stepKey === "GO_LIVE") fail(400, "Use the activate action to finish onboarding and go live", "USE_ACTIVATE_ACTION");
  const b = body && typeof body === "object" ? body : {};
  const existing = await get<any>(`SELECT * FROM onboarding_case_steps WHERE case_id = ? AND step_key = ?`, caseId, stepKey);
  const currentStatus = existing?.status ?? "PENDING";
  const nextStatus = b.status !== undefined ? String(b.status).trim().toUpperCase() : currentStatus;
  if (!STEP_STATUSES.includes(nextStatus)) fail(400, "Step status must be PENDING, IN_PROGRESS, DONE or BLOCKED", "VALIDATION");
  if (def.auto && nextStatus !== currentStatus) {
    fail(409, `${def.label} is updated automatically by the system`, "AUTO_STEP");
  }
  const notes = b.notes !== undefined ? (b.notes === null || b.notes === "" ? null : String(b.notes).trim().slice(0, 2000)) : undefined;
  const detail = b.detail && typeof b.detail === "object" && !Array.isArray(b.detail) ? b.detail : {};

  if (nextStatus !== currentStatus) {
    if (nextStatus === "DONE" || nextStatus === "IN_PROGRESS") {
      if (!c.tenant_id && !["CUSTOMER_CREATED"].includes(stepKey)) {
        fail(409, "Create the restaurant account first. Provision the restaurant before completing later steps.", "TENANT_REQUIRED");
      }
      if (nextStatus === "DONE") {
        if (stepKey === "MENU") {
          const products = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM products WHERE tenant_id = ?`, c.tenant_id))!.c;
          if (products < 1) fail(409, "Add at least one menu item to the restaurant before marking the menu step done.", "MENU_EMPTY");
        }
        if (stepKey === "KITCHEN_KOT") {
          const stations = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM kitchen_stations WHERE tenant_id = ? AND is_active = 1`, c.tenant_id))!.c;
          if (stations < 1) fail(409, "Create at least one active kitchen station before marking this step done.", "STATIONS_EMPTY");
        }
        if (stepKey === "EMPLOYEES") {
          const people = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM employees WHERE tenant_id = ? AND is_active = 1`, c.tenant_id))!.c;
          const invites = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM employee_invitations WHERE tenant_id = ? AND invite_kind = 'STAFF' AND status IN ('PENDING', 'ACCEPTED')`, c.tenant_id))!.c;
          // While the owner invitation is still pending the team is considered invited; once the owner
          // is active, at least one staff invitation or a second employee record is required.
          const ownerInvitePending = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM employee_invitations WHERE tenant_id = ? AND invite_kind = 'OWNER' AND status = 'PENDING'`, c.tenant_id))!.c;
          if (people < 2 && invites < 1 && ownerInvitePending < 1) {
            fail(409, "Add an employee and send their invitation before marking the employees step done.", "EMPLOYEES_EMPTY");
          }
        }
        if (stepKey === "TESTING") {
          const confirmed = b.confirmedTestOrder === true || detail.confirmedTestOrder === true;
          if (!confirmed) fail(400, "Confirm that a test order completed successfully before marking testing done.", "TEST_NOT_CONFIRMED");
          detail.confirmedTestOrder = true;
          detail.testedAt = detail.testedAt ?? now();
        }
      }
    }
  }

  await tx(async () => {
    await writeStep(caseId, stepKey, { status: nextStatus, notes, detail: Object.keys(detail).length ? detail : undefined }, actor);
    await run(`UPDATE onboarding_cases SET updated_at = ? WHERE id = ?`, now(), caseId);
    await logAudit({
      tenantId: c.tenant_id, userId: actor.userId, userName: actor.userName, eventType: "ONBOARDING_STEP_UPDATED",
      entityType: "onboarding_case", entityId: c.id,
      metadata: { caseNumber: c.case_number, step: stepKey, fromStatus: currentStatus, toStatus: nextStatus },
      ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
    });
  });
  await refreshCaseStatus(caseId);
  return await getCaseDetail(caseId);
}

export async function activateCase(actor: PlatformActor, caseId: string): Promise<any> {
  const c = await get<any>(`SELECT * FROM onboarding_cases WHERE id = ?`, caseId);
  if (!c) fail(404, "Onboarding case not found", "NOT_FOUND");
  if (c.status === "CANCELLED") fail(409, "This onboarding case is cancelled", "CASE_CANCELLED");
  if (!c.tenant_id) fail(409, "Create the restaurant account before go-live", "TENANT_REQUIRED");
  if (c.status === "ACTIVE") return await getCaseDetail(caseId);

  const steps = expandSteps(await stepsMap(caseId));
  const progress = progressFor(steps);
  if (!progress.readyForGoLive) {
    fail(409, "Finish every required onboarding step before activating the restaurant.", "ONBOARDING_INCOMPLETE", { missing: progress.missingRequired });
  }
  const tenant = await get<any>(`SELECT id, name, status FROM tenants WHERE id = ?`, c.tenant_id);
  if (!tenant) fail(404, "Restaurant account not found", "NOT_FOUND");
  if (tenant.status === "suspended") fail(409, "This restaurant is suspended. Reactivate it from the customer account first.", "TENANT_SUSPENDED");
  const owner = await get<any>(
    `SELECT u.id, u.email FROM users u JOIN tenant_users tu ON tu.user_id = u.id AND tu.tenant_id = ? AND tu.status = 'active'
       JOIN user_roles ur ON ur.user_id = u.id AND ur.tenant_id = ? JOIN roles r ON r.id = ur.role_id
      WHERE r.code = 'owner' AND u.is_active = 1 LIMIT 1`,
    c.tenant_id, c.tenant_id,
  );
  if (!owner) {
    fail(409, "The owner has not accepted the invitation and set a password yet. Resend the owner invitation or wait for activation.", "OWNER_NOT_ACTIVATED");
  }

  const ts = now();
  await tx(async () => {
    await completeTenantOnboarding(actor, c.tenant_id!);
    await run(`UPDATE onboarding_cases SET status = 'ACTIVE', activated_at = ?, updated_at = ? WHERE id = ?`, ts, ts, c.id);
    await writeStep(caseId, "GO_LIVE", { status: "DONE", detail: { activatedAt: ts, activatedBy: actor.userName, tenantId: c.tenant_id } }, actor);
    await logAudit({
      tenantId: c.tenant_id, userId: actor.userId, userName: actor.userName, eventType: "ONBOARDING_CASE_ACTIVATED",
      entityType: "onboarding_case", entityId: c.id,
      metadata: { caseNumber: c.case_number, businessName: c.business_name, tenantStatus: "active", ownerEmail: c.owner_email },
      ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
    });
  });
  return await getCaseDetail(caseId);
}

export async function cancelCase(actor: PlatformActor, caseId: string, body: any = {}): Promise<any> {
  const c = await get<any>(`SELECT * FROM onboarding_cases WHERE id = ?`, caseId);
  if (!c) fail(404, "Onboarding case not found", "NOT_FOUND");
  if (c.status === "ACTIVE") fail(409, "An active restaurant cannot be cancelled from onboarding. Suspend the customer account instead.", "CASE_ACTIVE");
  if (c.status === "CANCELLED") return await getCaseDetail(caseId);
  const reason = body?.reason ? String(body.reason).trim().slice(0, 300) : null;
  const ts = now();
  await run(`UPDATE onboarding_cases SET status = 'CANCELLED', cancelled_at = ?, updated_at = ? WHERE id = ?`, ts, ts, caseId);
  await logAudit({
    tenantId: c.tenant_id, userId: actor.userId, userName: actor.userName, eventType: "ONBOARDING_CASE_CANCELLED",
    entityType: "onboarding_case", entityId: c.id, metadata: { caseNumber: c.case_number, businessName: c.business_name, reason },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return await getCaseDetail(caseId);
}

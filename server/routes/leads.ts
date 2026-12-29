import { Hono } from "hono";
import { createHash, randomBytes } from "node:crypto";
import { all, get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import type { AppEnv } from "../lib/auth";
import { fail, isEmail, istDate, now, optStr, uid } from "../lib/util";
import { publicOrigin } from "../lib/website-meta";
import { readJsonWithLimit } from "../lib/body";
import { platformActorFrom, platformGate } from "./platform-guard";
import {
  CRM_STAGES, LEAD_SOURCES, LEGACY_STATUSES,
  addLeadActivity, completeLeadReminder, convertLead, createManualLead, crmReport, leadDetail,
  sourceFromLeadRow, stageForLegacyStatus, updateLead,
} from "../services/crm";

const leadRoutes = new Hono<AppEnv>();

const LEAD_TYPES = ["ENQUIRY", "DEMO_REQUEST"] as const;
type LeadType = (typeof LEAD_TYPES)[number];
export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED", "SPAM"] as const;
const BUSINESS_TYPES = [
  "Restaurant",
  "Café",
  "Quick-service restaurant",
  "Cloud kitchen",
  "Multi-outlet food business",
  "Other",
] as const;
const TIME_SLOTS = ["Morning (10 am - 1 pm)", "Afternoon (1 pm - 5 pm)", "Evening (5 pm - 8 pm)", "Any time"] as const;

// In-memory rate limiter for public lead endpoints (per IP). Single-instance deployments.
const RATE_MAP = new Map<string, { windowStart: number; count: number; dayStart: number; dayCount: number }>();
const TEN_MIN = 10 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
function rateMax(): { short: number; day: number } {
  const short = Number(process.env.WEBSITE_LEAD_RATE_10MIN || 8);
  const day = Number(process.env.WEBSITE_LEAD_RATE_DAY || 40);
  return { short: Number.isFinite(short) && short > 0 ? short : 8, day: Number.isFinite(day) && day > 0 ? day : 40 };
}
function checkRate(ip: string): void {
  const nowMs = Date.now();
  const limits = rateMax();
  let entry = RATE_MAP.get(ip);
  if (!entry) {
    entry = { windowStart: nowMs, count: 0, dayStart: nowMs, dayCount: 0 };
    RATE_MAP.set(ip, entry);
  }
  if (nowMs - entry.windowStart > TEN_MIN) {
    entry.windowStart = nowMs;
    entry.count = 0;
  }
  if (nowMs - entry.dayStart > DAY) {
    entry.dayStart = nowMs;
    entry.dayCount = 0;
  }
  entry.count++;
  entry.dayCount++;
  if (entry.count > limits.short || entry.dayCount > limits.day) {
    fail(429, "Too many requests from this connection. Please wait a few minutes and try again.", "RATE_LIMITED");
  }
  if (RATE_MAP.size > 5000) {
    for (const [key, value] of RATE_MAP) {
      if (nowMs - value.dayStart > DAY) RATE_MAP.delete(key);
    }
  }
}

function clientIp(c: any): string {
  return (c.req.header("x-forwarded-for")?.split(",")[0] ?? "local").trim() || "local";
}
function hashIp(ip: string): string {
  return createHash("sha256").update(`${ip}|${process.env.WEBSITE_LEAD_IP_SALT || "karobix-web"}`).digest("hex").slice(0, 32);
}
function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
function isUniqueViolation(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /UNIQUE constraint|duplicate key|23505/i.test(msg);
}

function textField(body: any, key: string, label: string, opts: { min?: number; max: number; optional?: boolean }): string | null {
  const raw = body?.[key];
  if (raw === undefined || raw === null || raw === "") {
    if (opts.optional) return null;
    fail(400, `${label} is required`, "VALIDATION");
  }
  if (typeof raw !== "string") fail(400, `${label} must be text`, "VALIDATION");
  const value = raw.trim();
  if (!value) {
    if (opts.optional) return null;
    fail(400, `${label} is required`, "VALIDATION");
  }
  if (opts.min && value.length < opts.min) fail(400, `${label} must be at least ${opts.min} characters`, "VALIDATION");
  if (value.length > opts.max) fail(400, `${label} is too long`, "VALIDATION");
  return value;
}

function makeReference(type: LeadType): string {
  const prefix = type === "ENQUIRY" ? "ENQ" : "DEMO";
  const date = istDate().replace(/-/g, "").slice(2);
  return `${prefix}-${date}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function publicLeadResponse(type: LeadType, reference: string, duplicate: boolean) {
  return {
    ok: true,
    reference,
    duplicate,
    message:
      type === "ENQUIRY"
        ? "Your enquiry is saved. The KAROBIX team will contact you using the details you shared."
        : "Your demo request is saved. The KAROBIX team will contact you to confirm a date and time.",
  };
}

async function existingResponse(c: any, existing: any, type: LeadType, email: string, idempotencyKey: string | null) {
  if (existing.lead_type !== type || String(existing.email).toLowerCase() !== email) {
    fail(409, "This idempotency key was already used for a different request.", "IDEMPOTENCY_CONFLICT");
  }
  return c.json(publicLeadResponse(type, existing.reference, true), 200);
}

async function createLead(c: any, type: LeadType) {
  const rawBody = await readJsonWithLimit(c, 64 * 1024);
  const body = rawBody && typeof rawBody === "object" ? rawBody : {};

  // Honeypot: real users never fill this hidden field.
  if (typeof body.website === "string" && body.website.trim()) {
    fail(400, "This submission could not be accepted.", "SPAM_REJECTED");
  }

  checkRate(clientIp(c));

  const name = textField(body, "name", "Name", { min: 2, max: 100 })!;
  const businessName = textField(body, "businessName", "Restaurant or business name", { min: 2, max: 140 })!;
  const phone = textField(body, "phone", "Phone number", { min: 7, max: 20 })!;
  const digits = phone.replace(/\D/g, "");
  if (!/^[0-9+\-\s()]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
    fail(400, "Enter a valid phone number with 7 to 15 digits.", "VALIDATION");
  }
  const email = (textField(body, "email", "Email", { max: 160 })!).toLowerCase();
  if (!isEmail(email)) fail(400, "Enter a valid email address.", "VALIDATION");
  const businessType = textField(body, "businessType", "Business type", { max: 60 })!;
  if (!(BUSINESS_TYPES as readonly string[]).includes(businessType)) {
    fail(400, "Select a valid business type.", "VALIDATION");
  }
  const branchRaw = body.branchCount;
  if (branchRaw === undefined || branchRaw === null || branchRaw === "") fail(400, "Number of branches is required", "VALIDATION");
  const branchCount = Number(branchRaw);
  if (!Number.isInteger(branchCount) || branchCount < 1 || branchCount > 500) {
    fail(400, "Number of branches must be a whole number between 1 and 500.", "VALIDATION");
  }
  const message = type === "ENQUIRY"
    ? textField(body, "message", "Message", { min: 10, max: 2000 })!
    : textField(body, "message", "Message", { max: 2000, optional: true });

  let preferredDate: string | null = null;
  let preferredTime: string | null = null;
  if (type === "DEMO_REQUEST") {
    preferredDate = textField(body, "preferredDate", "Preferred date", { optional: true, max: 10 });
    if (preferredDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || Number.isNaN(new Date(`${preferredDate}T00:00:00Z`).getTime())) {
        fail(400, "Preferred date must use the YYYY-MM-DD format.", "VALIDATION");
      }
      if (preferredDate < istDate()) fail(400, "Preferred date cannot be in the past.", "PREFERRED_DATE_PAST");
    }
    preferredTime = textField(body, "preferredTime", "Preferred time", { optional: true, max: 60 });
    if (preferredTime && !(TIME_SLOTS as readonly string[]).includes(preferredTime)) {
      fail(400, "Select a valid preferred time.", "VALIDATION");
    }
  }

  let sourcePage = optStr(body, "sourcePage", { max: 120 }) ?? (type === "ENQUIRY" ? "/contact" : "/book-demo");
  if (!sourcePage.startsWith("/") || sourcePage.startsWith("//")) sourcePage = type === "ENQUIRY" ? "/contact" : "/book-demo";

  let idempotencyKey = optStr(body, "idempotencyKey", { max: 90 });
  if (idempotencyKey && !/^[A-Za-z0-9_.:-]{8,90}$/.test(idempotencyKey)) {
    fail(400, "Invalid idempotency key format.", "VALIDATION");
  }
  if (!idempotencyKey) idempotencyKey = null;

  // A retry with the same key returns the original record, never a second lead.
  if (idempotencyKey) {
    const existing = await get<any>(`SELECT * FROM website_leads WHERE idempotency_key = ?`, idempotencyKey);
    if (existing) return existingResponse(c, existing, type, email, idempotencyKey);
  }

  const phoneDigits = phone.replace(/\D/g, "");
  const dedupeHash = sha256(`${type}|${email}|${phoneDigits}|${businessName.toLowerCase()}|${businessType}`);
  const dedupeCutoff = new Date(Date.now() - DAY).toISOString();
  const duplicate = await get<any>(
    `SELECT * FROM website_leads WHERE dedupe_hash = ? AND created_at >= ? AND status != 'SPAM' ORDER BY created_at DESC LIMIT 1`,
    dedupeHash,
    dedupeCutoff,
  );
  if (duplicate) return existingResponse(c, duplicate, type, email, idempotencyKey);

  const urlCount = (String(message ?? "").match(/https?:\/\/|www\./gi) ?? []).length;
  const spamScore = Math.min(100, urlCount * 25 + (/casino|bitcoin|crypto loan|seo services|backlink/i.test(String(message ?? "")) ? 30 : 0));
  const ip = clientIp(c);
  const userAgent = (c.req.header("user-agent") ?? "").slice(0, 240);
  const ts = now();
  const id = uid();
  const reference = makeReference(type);
  const leadSource = type === "DEMO_REQUEST" ? "BOOK_DEMO" : sourcePage.startsWith("/contact") ? "WEBSITE_CONTACT" : "DIRECT";

  try {
    await tx(async () => {
      await run(
        `INSERT INTO website_leads (id, reference, lead_type, name, business_name, phone, email, business_type, branch_count, message,
            preferred_date, preferred_time, source_page, status, spam_score, ip_hash, user_agent, dedupe_hash, idempotency_key, lead_source, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, reference, type, name, businessName, phone, email, businessType, branchCount, message ?? null,
        preferredDate, preferredTime, sourcePage, "NEW", spamScore, hashIp(ip), userAgent || null, dedupeHash, idempotencyKey, leadSource, ts, ts,
      );
      await logAudit({
        tenantId: null,
        branchId: null,
        userId: null,
        userName: name,
        eventType: type === "ENQUIRY" ? "WEBSITE_ENQUIRY_RECEIVED" : "WEBSITE_DEMO_REQUESTED",
        entityType: "website_lead",
        entityId: id,
        metadata: { reference, leadType: type, businessType, branchCount, sourcePage, spamScore },
        ip,
        correlationId: c.get("correlationId"),
      });
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      if (idempotencyKey) {
        const existing = await get<any>(`SELECT * FROM website_leads WHERE idempotency_key = ?`, idempotencyKey);
        if (existing) return existingResponse(c, existing, type, email, idempotencyKey);
      }
      const raced = await get<any>(
        `SELECT * FROM website_leads WHERE dedupe_hash = ? AND created_at >= ? AND status != 'SPAM' ORDER BY created_at DESC LIMIT 1`,
        dedupeHash,
        dedupeCutoff,
      );
      if (raced) return existingResponse(c, raced, type, email, idempotencyKey);
    }
    throw err;
  }

  return c.json(publicLeadResponse(type, reference, false), 201);
}

// ---------- Public website endpoints ----------

leadRoutes.get("/api/public/site-config", (c) => {
  const contact = {
    email: (process.env.PUBLIC_CONTACT_EMAIL ?? "").trim() || "hello@karobix.in",
    phone: (process.env.PUBLIC_CONTACT_PHONE ?? "").trim() || "+91 6281778146",
    address: (process.env.PUBLIC_CONTACT_ADDRESS ?? "").trim() || null,
  };
  const legalName = (process.env.PUBLIC_LEGAL_NAME ?? process.env.VITE_LEGAL_NAME ?? "").trim() || null;
  const configuredSiteUrl = (process.env.PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  return c.json({
    ok: true,
    siteUrl: /^https?:\/\//i.test(configuredSiteUrl) ? configuredSiteUrl : publicOrigin(c),
    legalName,
    contact,
    demo: { selfServiceBooking: false, note: "Demo requests are confirmed personally by the KAROBIX team." },
  });
});

leadRoutes.post("/api/public/enquiries", (c) => createLead(c, "ENQUIRY"));

leadRoutes.post("/api/public/demo-requests", (c) => createLead(c, "DEMO_REQUEST"));

// ---------- Platform administrator lead management (CRM) ----------
const crmActor = (c: any) => platformActorFrom(c);

leadRoutes.get("/api/platform/leads", platformGate("platform.leads"), async (c) => {
  const type = (c.req.query("type") ?? "").trim().toUpperCase();
  const status = (c.req.query("status") ?? "").trim().toUpperCase();
  const stage = (c.req.query("stage") ?? "").trim().toUpperCase();
  const source = (c.req.query("source") ?? "").trim().toUpperCase();
  const followUp = (c.req.query("followUp") ?? "").trim().toLowerCase();
  const assignedTo = (c.req.query("assignedTo") ?? "").trim();
  if (type && !(LEAD_TYPES as readonly string[]).includes(type)) fail(400, "Invalid lead type filter", "VALIDATION");
  if (status && !(LEGACY_STATUSES as readonly string[]).includes(status)) fail(400, "Invalid lead status filter", "VALIDATION");
  if (stage && !(CRM_STAGES as readonly string[]).includes(stage)) fail(400, "Invalid pipeline stage filter", "VALIDATION");
  if (source && !(LEAD_SOURCES as readonly string[]).includes(source)) fail(400, "Invalid lead source filter", "VALIDATION");
  if (followUp && !["overdue", "upcoming"].includes(followUp)) fail(400, "followUp must be overdue or upcoming", "VALIDATION");
  const rawQ = (c.req.query("q") ?? "").trim().toLowerCase().slice(0, 80);
  const q = rawQ.replace(/[^a-z0-9@.+ -]/g, "");
  const limitRaw = Number(c.req.query("limit") ?? 50);
  const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, Math.trunc(limitRaw))) : 50;
  const offsetRaw = Number(c.req.query("offset") ?? 0);
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.trunc(offsetRaw)) : 0;

  let where = "WHERE 1 = 1";
  const params: any[] = [];
  if (type) { where += " AND l.lead_type = ?"; params.push(type); }
  if (status) { where += " AND l.status = ?"; params.push(status); }
  if (stage) { where += " AND COALESCE(l.crm_stage, 'NEW') = ?"; params.push(stage); }
  if (source) { where += " AND COALESCE(l.lead_source, CASE WHEN l.source_page LIKE '/book-demo%' THEN 'BOOK_DEMO' WHEN l.source_page LIKE '/contact%' THEN 'WEBSITE_CONTACT' ELSE 'DIRECT' END) = ?"; params.push(source); }
  if (assignedTo) { where += " AND l.assigned_to = ?"; params.push(assignedTo); }
  if (followUp === "overdue") { where += " AND l.next_follow_up_at IS NOT NULL AND l.next_follow_up_at < ?"; params.push(now()); }
  if (followUp === "upcoming") { where += " AND l.next_follow_up_at IS NOT NULL AND l.next_follow_up_at >= ?"; params.push(now()); }
  if (q) {
    where += " AND (LOWER(l.reference) LIKE ? OR LOWER(l.name) LIKE ? OR LOWER(l.business_name) LIKE ? OR LOWER(l.email) LIKE ? OR LOWER(l.phone) LIKE ? OR LOWER(COALESCE(l.location,'')) LIKE ?)";
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like);
  }
  const matched = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM website_leads l ${where}`, ...params))!.c;
  const rows = await all<any>(
    `SELECT l.*, u.name AS assigned_to_name,
            (SELECT COUNT(*) FROM crm_lead_reminders r WHERE r.lead_id = l.id AND r.status = 'PENDING') AS pending_reminders
       FROM website_leads l LEFT JOIN users u ON u.id = l.assigned_to ${where} ORDER BY l.created_at DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  const countRows = await all<any>(`SELECT status, COUNT(*) AS count FROM website_leads GROUP BY status`);
  const counts: Record<string, number> = { NEW: 0, CONTACTED: 0, QUALIFIED: 0, CLOSED: 0, SPAM: 0 };
  for (const row of countRows) counts[row.status] = Number(row.count) || 0;
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const stageRows = await all<any>(`SELECT COALESCE(crm_stage, 'NEW') AS stage, COUNT(*) AS count FROM website_leads GROUP BY COALESCE(crm_stage, 'NEW')`);
  const stageCounts: Record<string, number> = Object.fromEntries(CRM_STAGES.map((s) => [s, 0]));
  for (const row of stageRows) stageCounts[row.stage in stageCounts ? row.stage : "NEW"] += Number(row.count) || 0;
  const sourceRows = await all<any>(`SELECT COALESCE(lead_source, CASE WHEN source_page LIKE '/book-demo%' THEN 'BOOK_DEMO' WHEN source_page LIKE '/contact%' THEN 'WEBSITE_CONTACT' ELSE 'DIRECT' END) AS source, COUNT(*) AS count FROM website_leads GROUP BY 1`);
  const sourceCounts: Record<string, number> = {};
  for (const row of sourceRows) sourceCounts[row.source] = Number(row.count) || 0;
  const items = rows.map((l) => ({
    ...l,
    crm_stage: l.crm_stage ?? stageForLegacyStatus(l.status),
    lead_source: sourceFromLeadRow(l),
    pending_reminders: Number(l.pending_reminders) || 0,
    follow_up_overdue: !!l.next_follow_up_at && l.next_follow_up_at < now() && !["CONVERTED", "LOST"].includes(l.crm_stage ?? "NEW"),
  }));
  const overdue = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM crm_lead_reminders WHERE status = 'PENDING' AND due_at < ?`, now()))!.c;
  return c.json({ ok: true, items, counts, total, stageCounts, sourceCounts, matched, overdueReminders: overdue, limit, offset });
});

leadRoutes.post("/api/platform/leads", platformGate("platform.leads"), async (c) => {
  const body = await readJsonWithLimit(c, 32 * 1024);
  const result = await createManualLead(crmActor(c), body);
  if (result.duplicate) {
    return c.json({ ok: true, duplicate: true, message: "A similar lead already exists. Review it before adding another.", lead: result.lead, existing: result.existing }, 200);
  }
  return c.json({ ok: true, duplicate: false, lead: { ...result.lead, lead_source: result.lead.lead_source ?? sourceFromLeadRow(result.lead) } }, 201);
});

leadRoutes.get("/api/platform/leads/:id", platformGate("platform.leads"), async (c) => {
  const detail = await leadDetail(c.req.param("id"));
  return c.json({ ok: true, ...detail });
});

leadRoutes.patch("/api/platform/leads/:id", platformGate("platform.leads"), async (c) => {
  const body = await readJsonWithLimit(c, 32 * 1024);
  if (!body || typeof body !== "object") fail(400, "Invalid request body", "VALIDATION");
  const result = await updateLead(crmActor(c), c.req.param("id"), body);
  return c.json({ ok: true, lead: result.lead, events: result.events, activities: result.activities });
});

leadRoutes.post("/api/platform/leads/:id/activities", platformGate("platform.leads"), async (c) => {
  const body = await readJsonWithLimit(c, 32 * 1024);
  const result = await addLeadActivity(crmActor(c), c.req.param("id"), body);
  return c.json({ ok: true, ...result }, 201);
});

leadRoutes.post("/api/platform/leads/:id/convert", platformGate("platform.leads"), async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const result = await convertLead(crmActor(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, ...result }, result.existing ? 200 : 201);
});

leadRoutes.post("/api/platform/crm/reminders/:id/complete", platformGate("platform.leads"), async (c) => {
  const result = await completeLeadReminder(crmActor(c), c.req.param("id"));
  return c.json({ ok: true, ...result });
});

leadRoutes.get("/api/platform/crm/report", platformGate("platform.leads", "platform.reports"), async (c) => {
  return c.json({ ok: true, report: await crmReport() });
});

export default leadRoutes;

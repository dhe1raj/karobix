import { Hono } from "hono";
import { all, get, run, tx } from "../db";
import { audit, logAudit, notify } from "../lib/audit";
import { authed, type AppEnv } from "../lib/auth";
import { fail, isEmail, now, optStr, reqBool, reqInt, reqStr, uid } from "../lib/util";
import {
  TASK_STATUSES, allChecklistDone, appendTaskHistory, progressSummary, requestDetail, seedOnboardingWorkflow, syncWorkflowTenant,
} from "../services/onboarding";
import { saveDocument } from "../services/documents";
import { readMultipartForm, requireUploadFile } from "../lib/upload";

const onboardingRoutes = new Hono<AppEnv>();

async function myRequest(c: any, id: string) {
  const auth = c.get("auth")!;
  const request = await get<any>(`SELECT * FROM onboarding_requests WHERE id = ?`, id);
  if (!request) fail(404, "Onboarding request not found", "NOT_FOUND");
  if (request.user_id !== auth.user.id) fail(403, "This onboarding request belongs to another account", "FORBIDDEN");
  return request;
}

async function logRequest(c: any, request: any, eventType: string, entityType: string, entityId: string | null, metadata: Record<string, unknown> = {}) {
  const auth = c.get("auth")!;
  await logAudit({
    tenantId: request.tenant_id ?? auth.tenantId ?? null, userId: auth.user.id, userName: auth.user.name,
    eventType, entityType, entityId, metadata, ip: c.req.header("x-forwarded-for") ?? null, correlationId: c.get("correlationId") ?? null,
  });
}

async function detailFor(requestId: string) {
  const d = await requestDetail(requestId);
  return { ...d, progress: progressSummary(d.tasks, d.checklist) };
}

// ---------- Owner: request white-glove onboarding ----------
onboardingRoutes.post("/api/onboarding-requests", authed, async (c) => {
  const auth = c.get("auth")!;
  // Tenant staff with a workspace need onboarding.manage. Signed-in prospects without a workspace may still request
  // white-glove onboarding (platform administrators and implementation specialists may not).
  if (auth.tenantId ? !auth.permissions.has("onboarding.manage") : auth.isPlatformAdmin) fail(403, "Only an owner or company administrator can request white-glove onboarding", "FORBIDDEN");
  if (auth.permissions.has("implementation.access")) fail(403, "Specialist accounts cannot create customer onboarding requests", "FORBIDDEN");
  const existing = await get<any>(`SELECT id FROM onboarding_requests WHERE user_id = ? AND status NOT IN ('LAUNCHED','CANCELLED') ORDER BY created_at DESC LIMIT 1`, auth.user.id);
  if (existing) fail(409, "You already have an open onboarding request", "ACTIVE_REQUEST", { requestId: existing.id });
  const body = await c.req.json().catch(() => ({}));
  const businessName = reqStr(body, "businessName", { min: 2, max: 120 });
  const contactName = optStr(body, "contactName", { max: 120 }) ?? auth.user.name;
  const contactEmail = (optStr(body, "contactEmail", { max: 160 }) ?? auth.user.email).toLowerCase();
  if (!isEmail(contactEmail)) fail(400, "Enter a valid contact email", "VALIDATION");
  const contactPhone = optStr(body, "contactPhone", { max: 24 });
  const city = optStr(body, "city", { max: 80 });
  const category = optStr(body, "category", { max: 40 }) ?? "restaurant";
  const preferredTime = optStr(body, "preferredTime", { max: 80 });
  const notes = optStr(body, "notes", { max: 2000 });
  const id = uid();
  const ts = now();
  await tx(async () => {
    await run(
      `INSERT INTO onboarding_requests (id, user_id, tenant_id, business_name, contact_name, contact_email, contact_phone, city, category, preferred_time, notes, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, auth.user.id, auth.tenantId ?? null, businessName, contactName, contactEmail, contactPhone, city, category, preferredTime, notes, "REQUESTED", ts, ts,
    );
    await seedOnboardingWorkflow(id, auth.tenantId ?? null, null);
  });
  await logRequest(c, { tenant_id: auth.tenantId ?? null }, "ONBOARDING_REQUESTED", "onboarding_request", id, { businessName, city, category });
  return c.json({ ok: true, ...await detailFor(id) }, 201);
});

onboardingRoutes.get("/api/onboarding-requests/mine", authed, async (c) => {
  const auth = c.get("auth")!;
  const row = await get<any>(`SELECT id FROM onboarding_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`, auth.user.id);
  if (!row) return c.json({ ok: true, request: null });
  const d = await requestDetail(row.id);
  return c.json({ ok: true, ...d, progress: progressSummary(d.tasks, d.checklist) });
});

onboardingRoutes.get("/api/onboarding-requests/:id", authed, async (c) => {
  const request = await myRequest(c, c.req.param("id"));
  return c.json({ ok: true, ...await detailFor(request.id) });
});

// ---------- Owner: explicit, time-limited, scoped access authorisation ----------
onboardingRoutes.post("/api/onboarding-requests/:id/authorise", authed, async (c) => {
  const request = await myRequest(c, c.req.param("id"));
  const body = await c.req.json().catch(() => ({}));
  const days = reqInt(body, "days", { min: 1, max: 30, default: 7 });
  const financialAccess = reqBool(body.financialAccess);
  const employeeAccess = reqBool(body.employeeAccess);
  const assignment = await get<any>(
    `SELECT * FROM onboarding_assignments WHERE request_id = ? AND specialist_user_id IS NOT NULL ORDER BY created_at DESC LIMIT 1`, request.id,
  );
  if (!assignment) fail(409, "A specialist has not been assigned yet. KAROBIX will assign one to your request.", "NO_SPECIALIST");
  if (assignment.status === "COMPLETED") fail(409, "This assignment is complete. Ask KAROBIX to assign a specialist again if you need more help.", "INVALID_STATE");
  if (assignment.status === "ACTIVE" && assignment.access_expires_at > now()) fail(409, "Specialist access is already active. Revoke it first to change the scope.", "INVALID_STATE");
  const ts = now();
  const expires = new Date(Date.now() + days * 86400000).toISOString();
  await tx(async () => {
    await run(
      `UPDATE onboarding_assignments SET status = 'ACTIVE', owner_authorised_by = ?, authorised_at = ?, access_expires_at = ?, financial_access = ?, employee_access = ?, access_revoked_at = NULL, revoked_by = NULL, revoke_reason = NULL, updated_at = ? WHERE id = ?`,
      c.get("auth")!.user.id, ts, expires, financialAccess ? 1 : 0, employeeAccess ? 1 : 0, ts, assignment.id,
    );
    await run(`UPDATE onboarding_requests SET status = 'IN_PROGRESS', updated_at = ? WHERE id = ? AND status IN ('REQUESTED','ASSIGNED','ACCESS_PENDING')`, ts, request.id);
    if (request.tenant_id) await notify(request.tenant_id, null, "Specialist access authorised", `${assignment.specialist_name} can work on your setup until ${expires.slice(0, 10)}. You can revoke access at any time.`, "info", "onboarding_request", request.id);
  });
  await logRequest(c, request, "ONBOARDING_ACCESS_AUTHORISED", "onboarding_assignment", assignment.id, { days, expiresAt: expires, financialAccess, employeeAccess, specialist: assignment.specialist_name });
  return c.json({ ok: true, ...await detailFor(request.id) });
});

onboardingRoutes.post("/api/onboarding-requests/:id/revoke", authed, async (c) => {
  const request = await myRequest(c, c.req.param("id"));
  const body = await c.req.json().catch(() => ({}));
  const reason = optStr(body, "reason", { max: 300 });
  const assignment = await get<any>(`SELECT * FROM onboarding_assignments WHERE request_id = ? ORDER BY created_at DESC LIMIT 1`, request.id);
  if (!assignment) fail(404, "No specialist assignment exists", "NOT_FOUND");
  const ts = now();
  await tx(async () => {
    await run(`UPDATE onboarding_assignments SET status = 'REVOKED', access_revoked_at = ?, revoked_by = ?, revoke_reason = ?, updated_at = ? WHERE id = ?`, ts, c.get("auth")!.user.id, reason, ts, assignment.id);
    await run(`UPDATE onboarding_sessions SET ended_at = ?, ended_by = ? WHERE assignment_id = ? AND ended_at IS NULL`, ts, "owner", assignment.id);
    await run(`UPDATE onboarding_requests SET status = 'ASSIGNED', updated_at = ? WHERE id = ? AND status IN ('IN_PROGRESS','ACCESS_PENDING','READY_FOR_LAUNCH')`, ts, request.id);
  });
  await logRequest(c, request, "ONBOARDING_ACCESS_REVOKED", "onboarding_assignment", assignment.id, { specialist: assignment.specialist_name, reason });
  return c.json({ ok: true, ...await detailFor(request.id) });
});

// ---------- Owner: task status (owner-required tasks) and comments ----------
onboardingRoutes.patch("/api/onboarding-tasks/:id", authed, async (c) => {
  const auth = c.get("auth")!;
  const task = await get<any>(`SELECT * FROM onboarding_tasks WHERE id = ?`, c.req.param("id"));
  if (!task) fail(404, "Task not found", "NOT_FOUND");
  const request = await myRequest(c, task.request_id);
  if (!task.owner_required) fail(403, "Your KAROBIX specialist updates this task. You can add a comment instead.", "FORBIDDEN");
  const body = await c.req.json().catch(() => ({}));
  const status = String(body.status ?? "");
  if (!TASK_STATUSES.includes(status as any)) fail(400, `Status must be one of: ${TASK_STATUSES.join(", ")}`, "VALIDATION");
  const ts = now();
  await run(`UPDATE onboarding_tasks SET status = ?, completed_at = ?, completed_by = ?, updated_at = ? WHERE id = ?`, status, status === "COMPLETED" ? ts : null, status === "COMPLETED" ? auth.user.name : null, ts, task.id);
  await appendTaskHistory({ taskId: task.id, tenantId: request.tenant_id ?? null, actorId: auth.user.id, actorName: auth.user.name, actorRole: "owner", action: "STATUS_CHANGED", fromStatus: task.status, toStatus: status, note: optStr(body, "note", { max: 500 }) });
  await logRequest(c, request, "ONBOARDING_OWNER_TASK_UPDATED", "onboarding_task", task.id, { title: task.title, from: task.status, to: status });
  return c.json({ ok: true, ...await detailFor(request.id) });
});

onboardingRoutes.post("/api/onboarding-tasks/:id/comment", authed, async (c) => {
  const auth = c.get("auth")!;
  const task = await get<any>(`SELECT * FROM onboarding_tasks WHERE id = ?`, c.req.param("id"));
  if (!task) fail(404, "Task not found", "NOT_FOUND");
  const request = await myRequest(c, task.request_id);
  const body = await c.req.json().catch(() => ({}));
  const text = reqStr(body, "body", { min: 1, max: 2000 });
  await run(`INSERT INTO onboarding_task_comments (id, task_id, tenant_id, author_type, author_id, author_name, body, created_at) VALUES (?,?,?,?,?,?,?,?)`, uid(), task.id, request.tenant_id ?? null, "owner", auth.user.id, auth.user.name, text, now());
  await logRequest(c, request, "ONBOARDING_TASK_COMMENTED", "onboarding_task", task.id, { authorType: "owner" });
  return c.json({ ok: true, ...await detailFor(request.id) }, 201);
});

// ---------- Owner: approval decisions, feedback, launch ----------
onboardingRoutes.post("/api/onboarding-approvals/:id/decide", authed, async (c) => {
  const auth = c.get("auth")!;
  const approval = await get<any>(`SELECT * FROM onboarding_approvals WHERE id = ?`, c.req.param("id"));
  if (!approval) fail(404, "Approval not found", "NOT_FOUND");
  const request = await myRequest(c, approval.request_id);
  if (approval.status !== "PENDING") fail(409, "This approval is already decided", "INVALID_STATE");
  const body = await c.req.json().catch(() => ({}));
  const decision = String(body.decision ?? "").toUpperCase();
  if (!["APPROVED", "REJECTED"].includes(decision)) fail(400, "decision must be APPROVED or REJECTED", "VALIDATION");
  await run(`UPDATE onboarding_approvals SET status = ?, decided_by = ?, decided_at = ?, note = ? WHERE id = ?`, decision, auth.user.name, now(), optStr(body, "note", { max: 500 }), approval.id);
  await logRequest(c, request, "ONBOARDING_APPROVAL_DECIDED", "onboarding_approval", approval.id, { kind: approval.kind, decision });
  return c.json({ ok: true, ...await detailFor(request.id) });
});

onboardingRoutes.post("/api/onboarding-requests/:id/documents", authed, async (c) => {
  const auth = c.get("auth")!;
  const request = await myRequest(c, c.req.param("id"));
  if (!request.tenant_id) fail(400, "Your organisation is created in phase 2. Upload files after that, or tell your specialist in a task comment.", "NO_TENANT");
  const form = await readMultipartForm(c);
  const file = requireUploadFile(form.get("file"));
  const buffer = Buffer.from(await file.arrayBuffer());
  const saved = await saveDocument(request.tenant_id, {
    title: optStr({ v: form.get("title") }, "v", { max: 160 }) ?? file.name,
    category: "onboarding", source: "onboarding-owner", fileName: file.name || "document.pdf", mimeType: file.type || "application/octet-stream",
    buffer, userId: auth.user.id, userName: auth.user.name,
  });
  const docRowId = uid();
  await run(`INSERT INTO onboarding_documents (id, request_id, tenant_id, assignment_id, document_id, title, kind, uploaded_by_role, uploaded_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    docRowId, request.id, request.tenant_id, (await requestDetail(request.id)).assignment?.id ?? null, saved.document.id,
    optStr({ v: form.get("title") }, "v", { max: 160 }) ?? saved.document.title, optStr({ v: form.get("kind") }, "v", { max: 40 }) ?? "reference", "owner", auth.user.id, now());
  await logRequest(c, request, "ONBOARDING_DOCUMENT_UPLOADED", "onboarding_document", docRowId, { title: saved.document.title, duplicate: saved.duplicate });
  return c.json({ ok: true, ...await detailFor(request.id) }, 201);
});

onboardingRoutes.post("/api/onboarding-requests/:id/ready-for-launch", authed, async (c) => {
  const request = await myRequest(c, c.req.param("id"));
  const check = await allChecklistDone(request.id);
  if (!check.allDone) fail(409, "The launch checklist is not complete yet", "CHECKLIST_INCOMPLETE", { missing: check.missing });
  await run(`UPDATE onboarding_requests SET status = 'READY_FOR_LAUNCH', updated_at = ? WHERE id = ?`, now(), request.id);
  await logRequest(c, request, "ONBOARDING_READY_FOR_LAUNCH", "onboarding_request", request.id, {});
  return c.json({ ok: true, ...await detailFor(request.id) });
});

onboardingRoutes.post("/api/onboarding-requests/:id/feedback", authed, async (c) => {
  const request = await myRequest(c, c.req.param("id"));
  const body = await c.req.json().catch(() => ({}));
  const rating = reqInt(body, "rating", { min: 1, max: 5 });
  const comment = optStr(body, "comment", { max: 1000 });
  const assignment = await get<any>(`SELECT id FROM onboarding_assignments WHERE request_id = ? ORDER BY created_at DESC LIMIT 1`, request.id);
  const id = uid();
  await run(`INSERT INTO onboarding_feedback (id, request_id, tenant_id, assignment_id, rating, comment, submitted_by, created_at) VALUES (?,?,?,?,?,?,?,?)`, id, request.id, request.tenant_id ?? null, assignment?.id ?? null, rating, comment, c.get("auth")!.user.name, now());
  await logRequest(c, request, "ONBOARDING_FEEDBACK_SUBMITTED", "onboarding_feedback", id, { rating });
  return c.json({ ok: true, ...await detailFor(request.id) }, 201);
});

onboardingRoutes.post("/api/onboarding-requests/:id/launch", authed, async (c) => {
  const request = await myRequest(c, c.req.param("id"));
  if (request.status !== "READY_FOR_LAUNCH") fail(409, "The request must be READY_FOR_LAUNCH first. Complete all 18 checklist items.", "INVALID_STATE");
  const ts = now();
  await tx(async () => {
    await run(`UPDATE onboarding_requests SET status = 'LAUNCHED', updated_at = ? WHERE id = ?`, ts, request.id);
    await run(`UPDATE onboarding_assignments SET status = 'COMPLETED', updated_at = ? WHERE request_id = ? AND status = 'ACTIVE'`, ts, request.id);
    await run(`UPDATE onboarding_sessions SET ended_at = ?, ended_by = ? WHERE ended_at IS NULL AND assignment_id IN (SELECT id FROM onboarding_assignments WHERE request_id = ?)`, ts, "launch", request.id);
  });
  await logRequest(c, request, "ONBOARDING_LAUNCHED", "onboarding_request", request.id, {});
  return c.json({ ok: true, ...await detailFor(request.id) });
});

// Cancel a closed request (owner).
onboardingRoutes.post("/api/onboarding-requests/:id/cancel", authed, async (c) => {
  const request = await myRequest(c, c.req.param("id"));
  if (request.status === "LAUNCHED") fail(409, "A launched onboarding cannot be cancelled", "INVALID_STATE");
  const ts = now();
  await run(`UPDATE onboarding_requests SET status = 'CANCELLED', updated_at = ? WHERE id = ?`, ts, request.id);
  await run(`UPDATE onboarding_assignments SET status = 'REVOKED', access_revoked_at = ?, revoke_reason = 'request cancelled', updated_at = ? WHERE request_id = ? AND status IN ('ACTIVE','PENDING_OWNER_AUTHORISATION')`, ts, ts, request.id);
  await run(`UPDATE onboarding_sessions SET ended_at = ?, ended_by = ? WHERE ended_at IS NULL AND assignment_id IN (SELECT id FROM onboarding_assignments WHERE request_id = ?)`, ts, "owner", request.id);
  await logRequest(c, request, "ONBOARDING_CANCELLED", "onboarding_request", request.id, {});
  // Keep syncWorkflowTenant import used for future extensions.
  if (request.tenant_id) await syncWorkflowTenant(request.id, request.tenant_id);
  return c.json({ ok: true, ...await detailFor(request.id) });
});

export default onboardingRoutes;

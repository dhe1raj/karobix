import { Hono } from "hono";
import { all, get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import { type AppEnv } from "../lib/auth";
import { fail, now, optStr, reqStr, uid } from "../lib/util";
import {
  TASK_STATUSES, allChecklistDone, appendTaskHistory, progressSummary, requestDetail, syncWorkflowTenant,
} from "../services/onboarding";
import { createOrganisationForUser } from "../services/organisation";
import { saveDocument } from "../services/documents";

const implRoutes = new Hono<AppEnv>();

function requireSpecialist(c: any) {
  const auth = c.get("auth");
  if (!auth) fail(401, "Please sign in to continue", "UNAUTHENTICATED");
  if (!auth.permissions.has("implementation.access")) fail(403, "KAROBIX Implementation Specialist access required", "FORBIDDEN");
  return auth;
}

async function auditImpl(c: any, tenantId: string | null, eventType: string, entityType: string, entityId: string | null, metadata: Record<string, unknown> = {}) {
  const auth = c.get("auth")!;
  await logAudit({
    tenantId, userId: auth.user.id, userName: auth.user.name, eventType, entityType, entityId, metadata,
    ip: c.req.header("x-forwarded-for") ?? null, correlationId: c.get("correlationId") ?? null,
  });
}

async function loadAssignment(c: any, assignmentId: string) {
  const auth = requireSpecialist(c);
  const assignment = await get<any>(`SELECT * FROM onboarding_assignments WHERE id = ?`, assignmentId);
  if (!assignment) fail(404, "Assignment not found", "NOT_FOUND");
  // Specialists can only see their own assigned customers. Do not reveal other assignments.
  if (assignment.specialist_user_id !== auth.user.id) fail(404, "Assignment not found", "NOT_FOUND");
  if (assignment.status === "REVOKED" || assignment.access_revoked_at) fail(403, "The owner revoked specialist access for this customer", "ACCESS_REVOKED");
  const request = await get<any>(`SELECT * FROM onboarding_requests WHERE id = ?`, assignment.request_id);
  if (!request) fail(404, "Onboarding request not found", "NOT_FOUND");
  return { auth, assignment, request };
}

async function activeSession(assignmentId: string, specialistUserId: string) {
  return await get<any>(`SELECT * FROM onboarding_sessions WHERE assignment_id = ? AND specialist_user_id = ? AND ended_at IS NULL AND expires_at > ? ORDER BY started_at DESC LIMIT 1`, assignmentId, specialistUserId, now());
}

async function requireSession(c: any, assignmentId: string) {
  const ctx = await loadAssignment(c, assignmentId);
  const { assignment, request } = ctx;
  if (assignment.status === "PENDING_OWNER_AUTHORISATION") fail(403, "The owner has not authorised access yet", "NOT_AUTHORISED");
  if (assignment.status !== "ACTIVE") fail(403, "This assignment is not active", "ACCESS_ENDED");
  if (!assignment.access_expires_at || assignment.access_expires_at <= now()) {
    await run(`UPDATE onboarding_assignments SET status = 'EXPIRED', updated_at = ? WHERE id = ?`, now(), assignment.id);
    await run(`UPDATE onboarding_sessions SET ended_at = ?, ended_by = 'expiry' WHERE assignment_id = ? AND ended_at IS NULL`, now(), assignment.id);
    fail(403, "Specialist access has expired. Ask the owner to authorise access again.", "ACCESS_EXPIRED");
  }
  const session = await activeSession(assignment.id, ctx.auth.user.id);
  if (!session) fail(403, "Start a work session before you open customer data. Every session is visible to the owner.", "NO_SESSION");
  return { ...ctx, session };
}

async function taskSession(c: any, taskId: string) {
  const auth = requireSpecialist(c);
  const task = await get<any>(`SELECT * FROM onboarding_tasks WHERE id = ?`, taskId);
  if (!task) fail(404, "Task not found", "NOT_FOUND");
  const assignment = await get<any>(
    `SELECT * FROM onboarding_assignments WHERE request_id = ? AND specialist_user_id = ? ORDER BY created_at DESC LIMIT 1`,
    task.request_id, auth.user.id,
  );
  if (!assignment) fail(404, "Task not found", "NOT_FOUND");
  const ctx = await requireSession(c, assignment.id);
  return { ...ctx, task };
}

async function detailFor(requestId: string) {
  const d = await requestDetail(requestId);
  return { ...d, progress: progressSummary(d.tasks, d.checklist) };
}

// ---------- Dashboard ----------
implRoutes.get("/api/impl/overview", async (c) => {
  const auth = requireSpecialist(c);
  const assignments = (await all<any>(
    `SELECT a.*, r.business_name, r.status AS request_status, r.contact_name, r.contact_email, r.city, r.category, r.tenant_id AS request_tenant_id,
            (SELECT COUNT(*) FROM onboarding_sessions s WHERE s.assignment_id = a.id AND s.ended_at IS NULL AND s.expires_at > ?) AS active_sessions
       FROM onboarding_assignments a JOIN onboarding_requests r ON r.id = a.request_id
      WHERE a.specialist_user_id = ? ORDER BY a.created_at DESC`,
    now(), auth.user.id,
  )).map((a) => ({
    ...a, financial_access: !!a.financial_access, employee_access: !!a.employee_access,
    is_expired: !!(a.access_expires_at && a.status === "ACTIVE" && a.access_expires_at <= now()),
  }));
  const openRequests = await all<any>(
    `SELECT r.* FROM onboarding_requests r
      WHERE r.status IN ('REQUESTED','ASSIGNED','ACCESS_PENDING')
        AND NOT EXISTS (SELECT 1 FROM onboarding_assignments a WHERE a.request_id = r.id AND a.status IN ('ACTIVE','PENDING_OWNER_AUTHORISATION'))
      ORDER BY r.created_at DESC LIMIT 50`,
  );
  const stats = {
    assigned: assignments.filter((a) => ["ACTIVE", "PENDING_OWNER_AUTHORISATION"].includes(a.status) && !a.is_expired).length,
    active: assignments.filter((a) => a.status === "ACTIVE" && !a.is_expired).length,
    awaitingOwner: assignments.filter((a) => a.status === "PENDING_OWNER_AUTHORISATION").length,
    openRequests: openRequests.length,
  };
  return c.json({ ok: true, assignments, openRequests, stats });
});

implRoutes.post("/api/impl/requests/:id/claim", async (c) => {
  const auth = requireSpecialist(c);
  const request = await get<any>(`SELECT * FROM onboarding_requests WHERE id = ?`, c.req.param("id"));
  if (!request) fail(404, "Onboarding request not found", "NOT_FOUND");
  if (["LAUNCHED", "CANCELLED"].includes(request.status)) fail(409, "This request is closed", "INVALID_STATE");
  const open = await get<any>(`SELECT id FROM onboarding_assignments WHERE request_id = ? AND status IN ('ACTIVE','PENDING_OWNER_AUTHORISATION')`, request.id);
  if (open) fail(409, "This request already has an assigned specialist", "ALREADY_ASSIGNED");
  if (request.tenant_id) {
    const own = await get<any>(`SELECT id FROM tenant_users WHERE tenant_id = ? AND user_id = ?`, request.tenant_id, auth.user.id);
    if (own) fail(403, "You cannot be assigned to a customer you belong to", "FORBIDDEN");
  }
  const ts = now();
  const assignmentId = uid();
  await tx(async () => {
    await run(
      `INSERT INTO onboarding_assignments (id, request_id, tenant_id, specialist_user_id, specialist_name, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)`,
      assignmentId, request.id, request.tenant_id ?? null, auth.user.id, auth.user.name, "PENDING_OWNER_AUTHORISATION", ts, ts,
    );
    await run(`UPDATE onboarding_requests SET status = 'ASSIGNED', updated_at = ? WHERE id = ?`, ts, request.id);
    await run(`UPDATE onboarding_tasks SET assignment_id = ? WHERE request_id = ?`, assignmentId, request.id);
  });
  await auditImpl(c, request.tenant_id ?? null, "ONBOARDING_SPECIALIST_ASSIGNED", "onboarding_assignment", assignmentId, { requestId: request.id, businessName: request.business_name });
  return c.json({ ok: true, assignmentId, ...await detailFor(request.id) }, 201);
});

implRoutes.get("/api/impl/assignments/:id", async (c) => {
  const ctx = await loadAssignment(c, c.req.param("id"));
  const session = await activeSession(ctx.assignment.id, ctx.auth.user.id);
  const data = await detailFor(ctx.request.id);
  return c.json({
    ok: true, ...data,
    canAccess: ctx.assignment.status === "ACTIVE" && !!session && !!ctx.assignment.access_expires_at && ctx.assignment.access_expires_at > now(),
    session: session ?? null,
  });
});

// ---------- Visible, time-limited work sessions ----------
implRoutes.post("/api/impl/assignments/:id/session", async (c) => {
  const ctx = await loadAssignment(c, c.req.param("id"));
  const { assignment, request, auth } = ctx;
  if (assignment.status === "PENDING_OWNER_AUTHORISATION") fail(403, "Wait for the owner to authorise access before starting a session", "NOT_AUTHORISED");
  if (assignment.status !== "ACTIVE") fail(403, "This assignment is not active", "ACCESS_ENDED");
  if (!assignment.access_expires_at || assignment.access_expires_at <= now()) fail(403, "Specialist access has expired", "ACCESS_EXPIRED");
  const ts = now();
  const maxExpiry = new Date(Date.now() + 2 * 3600000).toISOString();
  const expires = maxExpiry < assignment.access_expires_at ? maxExpiry : assignment.access_expires_at;
  const id = uid();
  await tx(async () => {
    await run(`UPDATE onboarding_sessions SET ended_at = ?, ended_by = 'specialist' WHERE assignment_id = ? AND specialist_user_id = ? AND ended_at IS NULL`, ts, assignment.id, auth.user.id);
    await run(
      `INSERT INTO onboarding_sessions (id, assignment_id, tenant_id, specialist_user_id, purpose, started_at, expires_at, ip, user_agent) VALUES (?,?,?,?,?,?,?,?,?)`,
      id, assignment.id, request.tenant_id ?? assignment.tenant_id ?? null, auth.user.id, optStr({ v: c.req.query("purpose") }, "v", { max: 160 }) ?? "Customer setup session", ts, expires,
      c.req.header("x-forwarded-for") ?? null, c.req.header("user-agent")?.slice(0, 200) ?? null,
    );
  });
  await auditImpl(c, request.tenant_id ?? null, "ONBOARDING_SESSION_STARTED", "onboarding_session", id, { assignmentId: assignment.id, expiresAt: expires, specialist: auth.user.name });
  return c.json({ ok: true, session: await get<any>(`SELECT * FROM onboarding_sessions WHERE id = ?`, id), ...await detailFor(request.id) }, 201);
});

implRoutes.post("/api/impl/sessions/:id/end", async (c) => {
  const auth = requireSpecialist(c);
  const session = await get<any>(`SELECT * FROM onboarding_sessions WHERE id = ? AND specialist_user_id = ?`, c.req.param("id"), auth.user.id);
  if (!session) fail(404, "Session not found", "NOT_FOUND");
  if (!session.ended_at) {
    await run(`UPDATE onboarding_sessions SET ended_at = ?, ended_by = 'specialist' WHERE id = ?`, now(), session.id);
    await auditImpl(c, session.tenant_id ?? null, "ONBOARDING_SESSION_ENDED", "onboarding_session", session.id, { assignmentId: session.assignment_id });
  }
  return c.json({ ok: true });
});

// ---------- Create the customer's organisation on their behalf (after authorisation) ----------
implRoutes.post("/api/impl/assignments/:id/organisation", async (c) => {
  const { assignment, request, auth } = await requireSession(c, c.req.param("id"));
  if (request.tenant_id) fail(409, "This customer already has an organisation", "TENANT_EXISTS");
  const owner = await get<any>(`SELECT id, name, email FROM users WHERE id = ?`, request.user_id);
  if (!owner) fail(404, "Owner account not found", "NOT_FOUND");
  if (await get(`SELECT id FROM tenant_users WHERE user_id = ? AND status = 'active'`, owner.id)) fail(409, "The owner already belongs to an organisation", "TENANT_EXISTS");
  const body = await c.req.json().catch(() => ({}));
  if (!body.phone && request.contact_phone) body.phone = request.contact_phone;
  if (!body.email && request.contact_email) body.email = request.contact_email;
  if (!body.city && request.city) body.city = request.city;
  if (!body.category && request.category) body.category = request.category;
  if (!body.businessName) body.businessName = request.business_name;
  const result = await createOrganisationForUser(owner, body, { userId: auth.user.id, userName: auth.user.name, correlationId: c.get("correlationId") });
  const ts = now();
  await tx(async () => {
    await run(`UPDATE onboarding_requests SET tenant_id = ?, status = 'IN_PROGRESS', updated_at = ? WHERE id = ? AND status NOT IN ('LAUNCHED','CANCELLED')`, result.tenantId, ts, request.id);
    // Link the owner's existing sessions to their new workspace so they can enter without signing in again.
    await run(`UPDATE sessions SET tenant_id = ?, user_role_id = ?, active_branch_id = NULL WHERE user_id = ? AND tenant_id IS NULL`, result.tenantId, result.userRoleId, owner.id);
    await syncWorkflowTenant(request.id, result.tenantId, assignment.id);
  });
  await run(`UPDATE onboarding_sessions SET tenant_id = ? WHERE assignment_id = ? AND tenant_id IS NULL`, result.tenantId, assignment.id);
  await run(`UPDATE onboarding_assignments SET tenant_id = ? WHERE id = ?`, result.tenantId, assignment.id);
  await auditImpl(c, result.tenantId, "ONBOARDING_ORGANISATION_CREATED", "tenant", result.tenantId, { requestId: request.id, businessName: body.businessName, onBehalfOf: owner.id });
  return c.json({ ok: true, tenantId: result.tenantId, branchId: result.branchId, ...await detailFor(request.id) }, 201);
});

// ---------- Scoped customer setup view. Financial and employee data need explicit flags. ----------
implRoutes.get("/api/impl/assignments/:id/setup", async (c) => {
  const { assignment, request, auth } = await requireSession(c, c.req.param("id"));
  const tenantId = request.tenant_id ?? assignment.tenant_id;
  if (!tenantId) {
    return c.json({ ok: true, organisationCreated: false, access: { financial: !!assignment.financial_access, employee: !!assignment.employee_access, expiresAt: assignment.access_expires_at } });
  }
  const tenant = await get<any>(`SELECT id, name, status, created_at FROM tenants WHERE id = ?`, tenantId);
  const counts = {
    branches: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM branches WHERE tenant_id = ?`, tenantId))?.c ?? 0,
    categories: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM categories WHERE tenant_id = ?`, tenantId))?.c ?? 0,
    products: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM products WHERE tenant_id = ?`, tenantId))?.c ?? 0,
    suppliers: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM suppliers WHERE tenant_id = ?`, tenantId))?.c ?? 0,
    ingredients: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM ingredients WHERE tenant_id = ?`, tenantId))?.c ?? 0,
    tables: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM tables WHERE tenant_id = ?`, tenantId))?.c ?? 0,
    openImportDrafts: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM import_jobs WHERE tenant_id = ? AND status IN ('NEEDS_REVIEW','PARTIALLY_APPROVED')`, tenantId))?.c ?? 0,
  };
  const financial = assignment.financial_access
    ? {
        invoicesCount: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED'`, tenantId))?.c ?? 0,
        revenuePaise: (await get<{ s: number }>(`SELECT COALESCE(SUM(total_paise),0) AS s FROM invoices WHERE tenant_id = ? AND status != 'CANCELLED'`, tenantId))?.s ?? 0,
        expensesPaise: (await get<{ s: number }>(`SELECT COALESCE(SUM(amount_paise),0) AS s FROM expenses WHERE tenant_id = ?`, tenantId))?.s ?? 0,
        purchaseOrders: (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM purchase_orders WHERE tenant_id = ?`, tenantId))?.c ?? 0,
      }
    : null;
  const employees = assignment.employee_access
    ? (await all<any>(
        `SELECT e.id, e.code, e.name, e.role_title, e.phone, e.email, e.is_active, e.joined_at, b.name AS branch_name
           FROM employees e LEFT JOIN branches b ON b.id = e.branch_id WHERE e.tenant_id = ? ORDER BY e.name LIMIT 200`, tenantId,
      )).map((e) => ({ ...e, is_active: !!e.is_active }))
    : null;
  await auditImpl(c, tenantId, "SPECIALIST_SETUP_VIEWED", "tenant", tenantId, { assignmentId: assignment.id, financialAccess: !!assignment.financial_access, employeeAccess: !!assignment.employee_access });
  return c.json({
    ok: true, organisationCreated: true, tenantId, tenant,
    access: { financial: !!assignment.financial_access, employee: !!assignment.employee_access, expiresAt: assignment.access_expires_at },
    counts, financial, employees,
    restricted: {
      financial: assignment.financial_access ? null : "Financial data is hidden. The owner did not grant financial access.",
      employee: assignment.employee_access ? null : "Employee records are hidden. The owner did not grant employee access.",
      credentials: "Passwords, payment gateway keys and session tokens are never available to specialists.",
    },
  });
});

// ---------- Tasks, comments, checklist, approvals ----------
implRoutes.patch("/api/impl/tasks/:id", async (c) => {
  const { task, assignment, request, auth } = await taskSession(c, c.req.param("id"));
  const body = await c.req.json().catch(() => ({}));
  const status = String(body.status ?? "");
  if (!TASK_STATUSES.includes(status as any)) fail(400, `Status must be one of: ${TASK_STATUSES.join(", ")}`, "VALIDATION");
  const note = optStr(body, "note", { max: 500 });
  const ts = now();
  await run(`UPDATE onboarding_tasks SET status = ?, completed_at = ?, completed_by = ?, updated_at = ? WHERE id = ?`, status, status === "COMPLETED" ? ts : null, status === "COMPLETED" ? auth.user.name : null, ts, task.id);
  await appendTaskHistory({ taskId: task.id, tenantId: request.tenant_id ?? null, actorId: auth.user.id, actorName: auth.user.name, actorRole: "specialist", action: "STATUS_CHANGED", fromStatus: task.status, toStatus: status, note });
  if (["REQUESTED", "ASSIGNED", "ACCESS_PENDING"].includes(request.status)) await run(`UPDATE onboarding_requests SET status = 'IN_PROGRESS', updated_at = ? WHERE id = ?`, ts, request.id);
  await auditImpl(c, request.tenant_id ?? null, "ONBOARDING_TASK_UPDATED", "onboarding_task", task.id, { assignmentId: assignment.id, title: task.title, from: task.status, to: status });
  return c.json({ ok: true, ...await detailFor(request.id) });
});

implRoutes.post("/api/impl/tasks/:id/comment", async (c) => {
  const { task, assignment, request, auth } = await taskSession(c, c.req.param("id"));
  const body = await c.req.json().catch(() => ({}));
  const text = reqStr(body, "body", { min: 1, max: 2000 });
  await run(`INSERT INTO onboarding_task_comments (id, task_id, tenant_id, author_type, author_id, author_name, body, created_at) VALUES (?,?,?,?,?,?,?,?)`, uid(), task.id, request.tenant_id ?? null, "specialist", auth.user.id, auth.user.name, text, now());
  await auditImpl(c, request.tenant_id ?? null, "ONBOARDING_TASK_COMMENTED", "onboarding_task", task.id, { assignmentId: assignment.id, authorType: "specialist" });
  return c.json({ ok: true, ...await detailFor(request.id) }, 201);
});

implRoutes.patch("/api/impl/assignments/:id/checklist/:key", async (c) => {
  const { assignment, request, auth } = await requireSession(c, c.req.param("id"));
  const item = await get<any>(`SELECT * FROM onboarding_checklist WHERE request_id = ? AND item_key = ?`, request.id, c.req.param("key"));
  if (!item) fail(404, "Checklist item not found", "NOT_FOUND");
  const done = String(c.req.query("done") ?? "") === "true";
  const evidence = optStr({ v: c.req.query("evidence") }, "v", { max: 300 });
  if (done && (!evidence || evidence.trim().length < 3)) {
    fail(400, "Add an evidence note before marking this checklist item done", "EVIDENCE_REQUIRED");
  }
  const ts = now();
  await run(`UPDATE onboarding_checklist SET is_done = ?, done_by = ?, done_at = ?, evidence = ? WHERE id = ?`, done ? 1 : 0, done ? auth.user.name : null, done ? ts : null, done ? evidence : null, item.id);
  await auditImpl(c, request.tenant_id ?? null, "ONBOARDING_CHECKLIST_UPDATED", "onboarding_checklist", item.id, { assignmentId: assignment.id, key: item.item_key, done });
  return c.json({ ok: true, ...await detailFor(request.id) });
});

implRoutes.post("/api/impl/assignments/:id/approvals", async (c) => {
  const { assignment, request, auth } = await requireSession(c, c.req.param("id"));
  const body = await c.req.json().catch(() => ({}));
  const kind = reqStr(body, "kind", { max: 40 });
  const title = reqStr(body, "title", { max: 160 });
  const description = optStr(body, "description", { max: 1000 });
  const id = uid();
  await run(`INSERT INTO onboarding_approvals (id, request_id, tenant_id, assignment_id, kind, title, description, status, requested_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, id, request.id, request.tenant_id ?? null, assignment.id, kind, title, description, "PENDING", auth.user.name, now());
  await auditImpl(c, request.tenant_id ?? null, "ONBOARDING_APPROVAL_REQUESTED", "onboarding_approval", id, { assignmentId: assignment.id, kind, title });
  return c.json({ ok: true, ...await detailFor(request.id) }, 201);
});

implRoutes.post("/api/impl/assignments/:id/documents", async (c) => {
  const { assignment, request, auth } = await requireSession(c, c.req.param("id"));
  const tenantId = request.tenant_id ?? assignment.tenant_id;
  if (!tenantId) fail(400, "Create the organisation first, then upload documents to the Document Centre.", "NO_TENANT");
  const form = await c.req.formData().catch(() => null);
  if (!form) fail(400, "Send the document as multipart form data with a 'file' field", "VALIDATION");
  const file = form.get("file");
  if (!(file instanceof File)) fail(400, "Choose a file to upload", "VALIDATION");
  const buffer = Buffer.from(await file.arrayBuffer());
  const title = optStr({ v: form.get("title") }, "v", { max: 160 }) ?? file.name;
  const kind = optStr({ v: form.get("kind") }, "v", { max: 40 }) ?? "reference";
  const saved = await saveDocument(tenantId, { title, category: "onboarding", source: "onboarding-specialist", fileName: file.name || "document.pdf", mimeType: file.type || "application/octet-stream", buffer, userId: auth.user.id, userName: auth.user.name });
  const id = uid();
  await run(`INSERT INTO onboarding_documents (id, request_id, tenant_id, assignment_id, document_id, title, kind, uploaded_by_role, uploaded_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, id, request.id, tenantId, assignment.id, saved.document.id, title, kind, "specialist", auth.user.id, now());
  await auditImpl(c, tenantId, "ONBOARDING_DOCUMENT_UPLOADED", "onboarding_document", id, { assignmentId: assignment.id, title, uploadedByRole: "specialist" });
  return c.json({ ok: true, ...await detailFor(request.id) }, 201);
});

implRoutes.post("/api/impl/assignments/:id/ready-for-launch", async (c) => {
  const { assignment, request, auth } = await requireSession(c, c.req.param("id"));
  const check = await allChecklistDone(request.id);
  if (!check.allDone) fail(409, "The 18-point launch checklist is not complete", "CHECKLIST_INCOMPLETE", { missing: check.missing });
  await run(`UPDATE onboarding_requests SET status = 'READY_FOR_LAUNCH', updated_at = ? WHERE id = ?`, now(), request.id);
  await auditImpl(c, request.tenant_id ?? null, "ONBOARDING_READY_FOR_LAUNCH", "onboarding_request", request.id, { assignmentId: assignment.id, specialist: auth.user.name });
  return c.json({ ok: true, ...await detailFor(request.id) });
});

// Leave an assignment voluntarily; ends sessions.
implRoutes.post("/api/impl/assignments/:id/release", async (c) => {
  const { assignment, request, auth } = await loadAssignment(c, c.req.param("id"));
  const ts = now();
  const reason = optStr({ v: c.req.query("reason") }, "v", { max: 200 }) ?? "Released by specialist";
  await tx(async () => {
    await run(`UPDATE onboarding_assignments SET status = 'REVOKED', access_revoked_at = ?, revoke_reason = ?, updated_at = ? WHERE id = ?`, ts, reason, ts, assignment.id);
    await run(`UPDATE onboarding_sessions SET ended_at = ?, ended_by = 'specialist' WHERE assignment_id = ? AND ended_at IS NULL`, ts, assignment.id);
    await run(`UPDATE onboarding_requests SET status = 'REQUESTED', updated_at = ? WHERE id = ? AND status NOT IN ('LAUNCHED','CANCELLED')`, ts, request.id);
  });
  await auditImpl(c, request.tenant_id ?? null, "ONBOARDING_ASSIGNMENT_RELEASED", "onboarding_assignment", assignment.id, { specialist: auth.user.name, reason });
  return c.json({ ok: true });
});

export default implRoutes;

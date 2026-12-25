import { all, get, run, tx } from "../db";
import { fail, now, uid } from "../lib/util";

export const TASK_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "WAITING_FOR_OWNER", "WAITING_FOR_SUPPORT", "NEEDS_REVIEW", "COMPLETED", "BLOCKED"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const CHECKLIST_TEMPLATE: { key: string; label: string; description: string }[] = [
  { key: "profile_verified", label: "Business profile verified", description: "Legal name, trade name, address and contact details checked." },
  { key: "branch_confirmed", label: "First branch address and hours confirmed", description: "Branch address, opening and closing time confirmed." },
  { key: "tax_confirmed", label: "GSTIN and tax rates confirmed", description: "Tax components match the accountant's advice." },
  { key: "invoice_prefix", label: "Invoice prefix and numbering confirmed", description: "Invoice series and branch prefix agreed." },
  { key: "menu_categories", label: "Menu categories created", description: "All menu sections exist." },
  { key: "menu_items", label: "Menu items and prices reviewed", description: "Every dish has a name, category and price." },
  { key: "stations_mapped", label: "Kitchen stations mapped", description: "Each product routes to the right station." },
  { key: "tables_created", label: "Dining areas and tables created", description: "Floor plan matches the restaurant." },
  { key: "devices_registered", label: "POS and kitchen devices registered", description: "Billing counter and KDS registered." },
  { key: "payment_methods", label: "Payment methods configured", description: "Cash, UPI and card settings reviewed." },
  { key: "suppliers_added", label: "Suppliers added", description: "Main suppliers exist with phone and GSTIN." },
  { key: "opening_stock", label: "Opening stock entered", description: "Ingredient stock counts entered and approved." },
  { key: "recipes_linked", label: "Recipes linked for key items", description: "Top dishes deduct stock correctly." },
  { key: "employees_imported", label: "Employee list imported", description: "All staff are in the employee list." },
  { key: "invitations_sent", label: "Staff roles assigned and invitations sent", description: "Each staff member has the right role and an invitation." },
  { key: "training_done", label: "Owner and manager training completed", description: "Billing, kitchen, inventory and reports walkthrough done." },
  { key: "test_bill", label: "Test bill generated and paid", description: "A full bill, payment and receipt tested in each mode." },
  { key: "handover_done", label: "Handover complete and specialist access revoked", description: "Handover call done and specialist access ended." },
];

export const TASK_TEMPLATE: { phase: number; phaseTitle: string; title: string; description: string; ownerRequired?: boolean }[] = [
  { phase: 1, phaseTitle: "Discover", title: "Kick-off call and goals", description: "Understand the business, branches, peak hours and go-live date." },
  { phase: 1, phaseTitle: "Discover", title: "Collect menu, staff and stock files", description: "Collect menu, employee list, supplier list, opening stock and previous bills for smart import.", ownerRequired: true },
  { phase: 2, phaseTitle: "Organisation", title: "Create organisation and first branch", description: "Create the tenant, business profile, first branch and defaults in KAROBIX." },
  { phase: 2, phaseTitle: "Organisation", title: "Confirm profile and invoice prefix", description: "Confirm legal name, address, GSTIN, invoice prefix and branch details." },
  { phase: 3, phaseTitle: "Tax & billing", title: "Confirm GST rates and tax components", description: "Check default GST rate and tax components with the owner's accountant." },
  { phase: 3, phaseTitle: "Tax & billing", title: "Review payment methods and service charge", description: "Confirm accepted payment methods and whether service charge applies." },
  { phase: 4, phaseTitle: "Menu", title: "Import and verify menu", description: "Import menu by Excel, CSV, PDF or photo, review every draft, then approve." },
  { phase: 4, phaseTitle: "Menu", title: "Map kitchen stations", description: "Check that each product is routed to Main Kitchen, Beverages, Desserts or Bakery." },
  { phase: 5, phaseTitle: "Inventory", title: "Create suppliers", description: "Add suppliers with contact details and GSTIN." },
  { phase: 5, phaseTitle: "Inventory", title: "Import opening stock", description: "Import opening stock and verify the OPENING movements in the stock ledger." },
  { phase: 5, phaseTitle: "Inventory", title: "Review recipes", description: "Link key recipes so stock deducts on sale." },
  { phase: 6, phaseTitle: "People", title: "Import employees", description: "Import employees without passwords or identity documents." },
  { phase: 6, phaseTitle: "People", title: "Send staff invitations and verify roles", description: "Check roles and share secure invitation links." },
  { phase: 7, phaseTitle: "Floor & devices", title: "Create dining areas and tables", description: "Set up the floor plan and table numbers." },
  { phase: 7, phaseTitle: "Floor & devices", title: "Register POS and KDS devices", description: "Register the billing counter and kitchen display." },
  { phase: 8, phaseTitle: "Payments", title: "Configure payment methods and test modes", description: "Check payment methods and run simulated test payments." },
  { phase: 8, phaseTitle: "Payments", title: "Confirm opening cash float", description: "Owner confirms the opening cash float for the first day.", ownerRequired: true },
  { phase: 9, phaseTitle: "Data review", title: "Review import drafts and approvals", description: "Clear all pending import drafts. Nothing unapproved is published." },
  { phase: 9, phaseTitle: "Data review", title: "Verify opening balances", description: "Check stock, customers and supplier balances before launch." },
  { phase: 10, phaseTitle: "Launch", title: "Complete the 18-point launch checklist", description: "Every checklist item must be signed off before READY_FOR_LAUNCH." },
  { phase: 10, phaseTitle: "Launch", title: "Owner and manager training", description: "Train the owner and manager on billing, kitchen, inventory and reports.", ownerRequired: true },
  { phase: 10, phaseTitle: "Launch", title: "Go live and handover", description: "Final check, handover call and revoke specialist access." },
];

export async function seedOnboardingWorkflow(requestId: string, tenantId: string | null, assignmentId: string | null = null): Promise<void> {
  await tx(async () => {
    const ts = now();
    for (let i = 0; i < TASK_TEMPLATE.length; i++) {
      const t = TASK_TEMPLATE[i];
      await run(
        `INSERT INTO onboarding_tasks (id, request_id, tenant_id, assignment_id, phase, phase_title, title, description, status, owner_required, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        uid(), requestId, tenantId, assignmentId, t.phase, t.phaseTitle, t.title, t.description, "NOT_STARTED", t.ownerRequired ? 1 : 0, i + 1, ts, ts,
      );
    }
    for (let i = 0; i < CHECKLIST_TEMPLATE.length; i++) {
      const c = CHECKLIST_TEMPLATE[i];
      await run(
        `INSERT OR IGNORE INTO onboarding_checklist (id, request_id, tenant_id, item_key, label, description, sort_order, is_done) VALUES (?,?,?,?,?,?,?,?)`,
        uid(), requestId, tenantId, c.key, c.label, c.description, i + 1, 0,
      );
    }
  });
}

export async function appendTaskHistory(input: {
  taskId: string;
  tenantId: string | null;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  note?: string | null;
}): Promise<void> {
  await run(
    `INSERT INTO onboarding_task_history (id, task_id, tenant_id, actor_id, actor_name, actor_role, action, from_status, to_status, note, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    uid(), input.taskId, input.tenantId, input.actorId, input.actorName, input.actorRole, input.action, input.fromStatus ?? null, input.toStatus ?? null, input.note ?? null, now(),
  );
}

export async function requestDetail(requestId: string) {
  const request = await get<any>(`SELECT * FROM onboarding_requests WHERE id = ?`, requestId);
  if (!request) fail(404, "Onboarding request not found", "NOT_FOUND");
  const assignments = (await all<any>(
    `SELECT a.*, u.email AS specialist_email FROM onboarding_assignments a JOIN users u ON u.id = a.specialist_user_id WHERE a.request_id = ? ORDER BY a.created_at DESC`,
    requestId,
  )).map((a) => ({
    ...a,
    financial_access: !!a.financial_access,
    employee_access: !!a.employee_access,
    is_expired: !!(a.access_expires_at && a.status === "ACTIVE" && a.access_expires_at <= now()),
  }));
  const assignment = assignments.find((a) => ["ACTIVE", "PENDING_OWNER_AUTHORISATION"].includes(a.status) && !a.is_expired) ?? assignments[0] ?? null;
  const tasks = (await all<any>(
    `SELECT t.*, (SELECT COUNT(*) FROM onboarding_task_comments c WHERE c.task_id = t.id) AS comment_count
       FROM onboarding_tasks t WHERE t.request_id = ? ORDER BY t.sort_order, t.created_at`,
    requestId,
  )).map((t) => ({ ...t, owner_required: !!t.owner_required }));
  const comments = await all<any>(
    `SELECT c.* FROM onboarding_task_comments c JOIN onboarding_tasks t ON t.id = c.task_id WHERE t.request_id = ? ORDER BY c.created_at`,
    requestId,
  );
  const checklist = (await all<any>(`SELECT * FROM onboarding_checklist WHERE request_id = ? ORDER BY sort_order`, requestId)).map((c) => ({ ...c, is_done: !!c.is_done }));
  const approvals = await all<any>(`SELECT * FROM onboarding_approvals WHERE request_id = ? ORDER BY created_at DESC`, requestId);
  const documents = await all<any>(
    `SELECT od.*, d.original_name, d.mime_type, d.size_bytes, d.category AS document_category
       FROM onboarding_documents od LEFT JOIN documents d ON d.id = od.document_id WHERE od.request_id = ? ORDER BY od.created_at DESC`,
    requestId,
  );
  const feedback = await all<any>(`SELECT * FROM onboarding_feedback WHERE request_id = ? ORDER BY created_at DESC`, requestId);
  const sessions = assignment
    ? (await all<any>(
        `SELECT s.*, u.name AS specialist_name FROM onboarding_sessions s JOIN users u ON u.id = s.specialist_user_id WHERE s.assignment_id = ? ORDER BY s.started_at DESC LIMIT 20`,
        assignment.id,
      )).map((s) => ({ ...s, active: !s.ended_at && s.expires_at > now() }))
    : [];
  const phases = [] as { phase: number; title: string; tasks: any[] }[];
  for (const t of tasks) {
    let p = phases.find((x) => x.phase === t.phase);
    if (!p) { p = { phase: t.phase, title: t.phase_title, tasks: [] }; phases.push(p); }
    p.tasks.push(t);
  }
  return { request, assignment, assignments, sessions, tasks, phases, comments, checklist, approvals, documents, feedback };
}

export function progressSummary(tasks: any[], checklist: any[]) {
  const done = tasks.filter((t) => t.status === "COMPLETED").length;
  const checklistDone = checklist.filter((c) => c.is_done).length;
  const total = tasks.length;
  const checklistTotal = checklist.length;
  const percent = total + checklistTotal === 0 ? 0 : Math.round(((done + checklistDone) / (total + checklistTotal)) * 100);
  return { tasksDone: done, tasksTotal: total, checklistDone, checklistTotal, percent };
}

export function refreshTaskCounts(requestId: string) {
  void requestId;
}

export async function allChecklistDone(requestId: string): Promise<{ allDone: boolean; missing: { key: string; label: string }[] }> {
  const items = await all<any>(`SELECT item_key, label, is_done, evidence FROM onboarding_checklist WHERE request_id = ? ORDER BY sort_order`, requestId);
  // Every checked item must carry evidence text written by the person who checked it.
  const missing = items.filter((i) => !i.is_done || !String(i.evidence ?? "").trim()).map((i) => ({ key: i.item_key, label: i.label }));
  return { allDone: items.length >= CHECKLIST_TEMPLATE.length && missing.length === 0, missing };
}

export async function syncWorkflowTenant(requestId: string, tenantId: string, assignmentId?: string | null): Promise<void> {
  await run(`UPDATE onboarding_tasks SET tenant_id = ? WHERE request_id = ? AND tenant_id IS NULL`, tenantId, requestId);
  await run(`UPDATE onboarding_checklist SET tenant_id = ? WHERE request_id = ? AND tenant_id IS NULL`, tenantId, requestId);
  await run(`UPDATE onboarding_assignments SET tenant_id = ? WHERE request_id = ? AND tenant_id IS NULL`, tenantId, requestId);
  await run(`UPDATE onboarding_sessions SET tenant_id = ? WHERE assignment_id IN (SELECT id FROM onboarding_assignments WHERE request_id = ?) AND tenant_id IS NULL`, tenantId, requestId);
  await run(`UPDATE onboarding_approvals SET tenant_id = ? WHERE request_id = ? AND tenant_id IS NULL`, tenantId, requestId);
  await run(`UPDATE onboarding_documents SET tenant_id = ? WHERE request_id = ? AND tenant_id IS NULL`, tenantId, requestId);
  if (assignmentId) await run(`UPDATE onboarding_tasks SET assignment_id = ? WHERE request_id = ? AND assignment_id IS NULL`, assignmentId, requestId);
}

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, Circle, Clock, FileUp, Lock, MessageSquare, Play, Rocket, ShieldCheck, Square, UserCheck, Wrench } from "lucide-react";
import { errorMessage, get, patch, post, upload } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { HelpLink } from "./HelpPage";
import { fmtDateTime } from "../lib/format";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, PageHeader, SectionCard, Select, StatCard, TableWrap, Td, Th, Textarea, cx } from "../components/ui";
import { inr } from "../lib/format";

const STATUS_TONE: Record<string, any> = {
  NOT_STARTED: "slate", IN_PROGRESS: "blue", WAITING_FOR_OWNER: "amber", WAITING_FOR_SUPPORT: "violet", NEEDS_REVIEW: "amber", COMPLETED: "green", BLOCKED: "red",
  REQUESTED: "slate", ASSIGNED: "blue", ACCESS_PENDING: "amber", READY_FOR_LAUNCH: "teal", LAUNCHED: "green", CANCELLED: "slate",
  PENDING_OWNER_AUTHORISATION: "amber", ACTIVE: "green", EXPIRED: "slate", REVOKED: "red",
};
const TASK_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "WAITING_FOR_OWNER", "WAITING_FOR_SUPPORT", "NEEDS_REVIEW", "COMPLETED", "BLOCKED"];
const pretty = (s: string) => String(s ?? "").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export default function ImplementationPage() {
  const { me } = useAuth();
  const toast = useToast();
  const [overview, setOverview] = useState<any | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [setup, setSetup] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [taskDraft, setTaskDraft] = useState<Record<string, { status: string; note: string }>>({});
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [approvalForm, setApprovalForm] = useState({ kind: "scope_change", title: "", description: "" });
  const [docTitle, setDocTitle] = useState("");
  const [docKind, setDocKind] = useState("reference");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [org, setOrg] = useState({ businessName: "", legalName: "", gstin: "", phone: "", email: "", addressLine1: "", city: "", state: "Telangana", stateCode: "36", pincode: "500001", branchName: "", branchCode: "", invoicePrefix: "INV", taxRateBps: 500 });

  const loadOverview = useCallback(async () => {
    try {
      const res = await get("/api/impl/overview");
      setOverview(res);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadOverview(); }, [loadOverview]);

  const loadSetup = useCallback(async (id: string) => {
    try {
      const res = await get(`/api/impl/assignments/${id}/setup`);
      setSetup(res);
    } catch (e) {
      setSetup(null);
      setError(errorMessage(e));
    }
  }, []);

  const openAssignment = useCallback(async (id: string) => {
    setSelectedId(id);
    setError(null);
    setSetup(null);
    setBusy("open");
    try {
      const res = await get(`/api/impl/assignments/${id}`);
      setDetail(res);
      const r = res.request;
      const o = res.assignment;
      setOrg((prev) => ({
        ...prev,
        businessName: prev.businessName || r.business_name || "",
        legalName: prev.legalName || r.business_name || "",
        phone: prev.phone || r.contact_phone || "",
        email: prev.email || r.contact_email || "",
        city: prev.city || r.city || "Hyderabad",
        branchName: prev.branchName || `${r.business_name} - Main Branch`,
        branchCode: prev.branchCode || "MAIN",
      }));
      if (res.canAccess) await loadSetup(id);
      void o;
    } catch (e) {
      setDetail(null);
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }, [loadSetup]);

  const run = async (key: string, fn: () => Promise<any>, okMsg?: string, after?: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fn();
      if (okMsg) toast.success(okMsg);
      if (after) await after();
      else if (selectedId) await openAssignment(selectedId);
      await loadOverview();
      return res;
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const claimOnce = async (requestId: string) => {
    if (!window.confirm("Claim this onboarding request? You can work on it only after the owner authorises access.")) return;
    setBusy(`claim-${requestId}`);
    setError(null);
    try {
      const res = await post(`/api/impl/requests/${requestId}/claim`);
      toast.success("Request claimed. Waiting for the owner to authorise access.");
      await loadOverview();
      await openAssignment(res.assignmentId);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const startSession = () => run("session", () => post(`/api/impl/assignments/${selectedId}/session`), "Work session started. The owner can see it in the tracker.");
  const endSession = () => {
    const sid = detail?.session?.id;
    if (!sid) return;
    run("end", async () => { await post(`/api/impl/sessions/${sid}/end`); }, "Session ended.");
  };
  const createOrg = () => run("org", () => post(`/api/impl/assignments/${selectedId}/organisation`, { ...org, taxRateBps: Number(org.taxRateBps) }), "Organisation created for the customer.", async () => { await loadOverview(); });
  const updateTask = (taskId: string) => {
    const draft = taskDraft[taskId];
    const task = detail?.tasks?.find((t: any) => t.id === taskId);
    const status = draft?.status ?? task?.status ?? "IN_PROGRESS";
    run(`task-${taskId}`, () => patch(`/api/impl/tasks/${taskId}`, { status, note: draft?.note || undefined }), "Task updated.");
  };
  const addComment = (taskId: string) => {
    const text = (commentDraft[taskId] ?? "").trim();
    if (!text) return;
    run(`c-${taskId}`, async () => { const res = await post(`/api/impl/tasks/${taskId}/comment`, { body: text }); setCommentDraft((d) => ({ ...d, [taskId]: "" })); return res; });
  };
  const toggleChecklist = (item: any) => {
    let evidence = "";
    if (!item.is_done) {
      const entered = window.prompt(`Evidence for "${item.label}" (what you checked and where):`);
      if (entered === null) return;
      evidence = entered.trim();
      if (evidence.length < 3) return toast.warning("Add a short evidence note before marking this item done.");
    }
    return run(`chk-${item.id}`, () => patch(`/api/impl/assignments/${selectedId}/checklist/${item.item_key}?done=${item.is_done ? "false" : "true"}${evidence ? `&evidence=${encodeURIComponent(evidence)}` : ""}`), item.is_done ? "Checklist item cleared." : "Checklist item done with evidence.");
  };
  const createApproval = () => {
    if (!approvalForm.title.trim()) return toast.warning("Enter a title for the approval request.");
    run("approval", async () => { const res = await post(`/api/impl/assignments/${selectedId}/approvals`, approvalForm); setApprovalForm({ kind: "scope_change", title: "", description: "" }); return res; }, "Approval requested from the owner.");
  };
  const uploadDoc = () => {
    if (!docFile) return toast.warning("Choose a file to upload.");
    run("doc", async () => {
      const form = new FormData();
      form.append("file", docFile);
      if (docTitle.trim()) form.append("title", docTitle.trim());
      form.append("kind", docKind);
      const res = await upload(`/api/impl/assignments/${selectedId}/documents`, form);
      setDocFile(null);
      setDocTitle("");
      return res;
    }, "Document added to the customer's Document Centre.");
  };
  const readyForLaunch = () => run("ready", () => post(`/api/impl/assignments/${selectedId}/ready-for-launch`), "Request marked READY_FOR_LAUNCH. The owner can now go live.");

  if (loading) return <LoadingBlock label="Loading implementation workspace…" />;
  if (!me) return null;

  const a = detail?.assignment;
  const r = detail?.request;
  const closed = r && ["LAUNCHED", "CANCELLED"].includes(r.status);
  const checklist = detail?.checklist ?? [];
  const checklistDone = checklist.filter((c: any) => c.is_done).length;
  const comments = detail?.comments ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Implementation workspace"
        subtitle="Assigned customers only. You can open customer data only after the owner authorises access and you start a visible work session."
        badge={<Badge tone="violet"><Wrench className="h-3 w-3" /> KAROBIX Implementation Specialist</Badge>}
        actions={<HelpLink context="onboarding" />}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Active customers" value={overview?.stats?.assigned ?? 0} icon={<UserCheck className="h-4 w-4" />} />
        <StatCard label="Active access" value={overview?.stats?.active ?? 0} icon={<ShieldCheck className="h-4 w-4" />} />
        <StatCard label="Awaiting owner" value={overview?.stats?.awaitingOwner ?? 0} icon={<Lock className="h-4 w-4" />} />
        <StatCard label="Open requests" value={overview?.stats?.openRequests ?? 0} icon={<Rocket className="h-4 w-4" />} />
      </div>

      {error && <ErrorBanner message={error} onRetry={() => (selectedId ? openAssignment(selectedId) : loadOverview())} />}

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Card className="p-3">
            <p className="px-1.5 pb-2 text-[10px] font-bold text-muted">My assigned customers</p>
            {!(overview?.assignments ?? []).length ? <p className="px-2 py-3 text-xs text-muted">No assignments yet. Claim an open request below.</p> : (
              <div className="space-y-1">
                {overview.assignments.map((x: any) => (
                  <button key={x.id} onClick={() => openAssignment(x.id)} className={cx("w-full rounded-[10px] px-3 py-2.5 text-left transition-colors", selectedId === x.id ? "bg-brand-50 ring-1 ring-brand-200" : "hover:bg-canvas")}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-ink-900">{x.business_name}</span>
                      <Badge tone={x.is_expired ? "slate" : STATUS_TONE[x.status] ?? "slate"}>{x.is_expired ? "Expired" : pretty(x.status)}</Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted">{x.city ?? "-"} · {x.active_sessions > 0 ? "session active" : "no active session"} · {x.financial_access ? "financial" : "no financial"} / {x.employee_access ? "employee" : "no employee"}</p>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-3">
            <p className="px-1.5 pb-2 text-[10px] font-bold text-muted">Open customer requests</p>
            {!(overview?.openRequests ?? []).length ? <p className="px-2 py-3 text-xs text-muted">No unassigned requests right now.</p> : (
              <div className="space-y-2 px-1.5 pb-1.5">
                {overview.openRequests.map((q: any) => (
                  <div key={q.id} className="rounded-[10px] border border-line p-3">
                    <p className="text-xs font-semibold text-ink-900">{q.business_name}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{q.contact_name} · {q.city ?? "-"} · {pretty(q.category)} · {fmtDateTime(q.created_at)}</p>
                    {q.notes && <p className="mt-1 line-clamp-2 text-[11px] text-muted">{q.notes}</p>}
                    <Button size="sm" className="mt-2" loading={busy === `claim-${q.id}`} onClick={() => claimOnce(q.id)}>Claim request</Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          {!detail || !r || !a ? (
            <EmptyState icon={<Wrench className="h-5 w-5" />} title="Choose a customer" description="Open an assigned customer, or claim an open request. You will wait for the owner to authorise access before any customer data is shown." />
          ) : (
            <>
              <SectionCard
                title={r.business_name}
                subtitle={`Request ${r.id.slice(0, 8)} · ${r.contact_name} · ${r.contact_email}${r.contact_phone ? ` · ${r.contact_phone}` : ""}`}
                actions={<div className="flex flex-wrap gap-2"><Badge tone={STATUS_TONE[r.status] ?? "slate"}>{pretty(r.status)}</Badge><Badge tone={STATUS_TONE[a.status] ?? "slate"}>{pretty(a.status)}</Badge></div>}
              >
                <div className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-4">
                    <div className="rounded-[10px] border border-line p-3"><p className="text-[10px] font-semibold text-muted">Progress</p><p className="mt-1 text-sm font-semibold text-ink-900">{detail.progress?.percent ?? 0}%</p></div>
                    <div className="rounded-[10px] border border-line p-3"><p className="text-[10px] font-semibold text-muted">Access ends</p><p className="mt-1 text-xs font-semibold text-ink-900">{a.access_expires_at ? fmtDateTime(a.access_expires_at) : "Not authorised"}</p></div>
                    <div className="rounded-[10px] border border-line p-3"><p className="text-[10px] font-semibold text-muted">Financial data</p><p className="mt-1 text-xs font-semibold text-ink-900">{a.financial_access ? "Allowed" : "Hidden"}</p></div>
                    <div className="rounded-[10px] border border-line p-3"><p className="text-[10px] font-semibold text-muted">Employee data</p><p className="mt-1 text-xs font-semibold text-ink-900">{a.employee_access ? "Allowed" : "Hidden"}</p></div>
                  </div>

                  {a.status === "PENDING_OWNER_AUTHORISATION" && <InfoNote tone="warning">Waiting for the owner to authorise access. You cannot open customer data or start a session yet. The owner sees this assignment in their onboarding tracker.</InfoNote>}
                  {(a.status === "REVOKED" || a.status === "EXPIRED") && <InfoNote tone="warning">Access is closed{a.revoke_reason ? ` (${a.revoke_reason})` : ""}. You cannot open this customer's data.</InfoNote>}
                  {a.status === "ACTIVE" && !detail.canAccess && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-brand-200 bg-brand-50/60 p-3">
                      <p className="text-xs text-brand-900">No active session. Start a work session. It is shown to the owner, limited to 2 hours and capped by the owner's access end time.</p>
                      <Button loading={busy === "session"} onClick={startSession} icon={<Play className="h-4 w-4" />}>Start work session</Button>
                    </div>
                  )}
                  {detail.canAccess && detail.session && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-emerald-200 bg-emerald-50/70 p-3">
                      <p className="flex items-center gap-2 text-xs text-emerald-900"><Clock className="h-4 w-4" /> Session active since {fmtDateTime(detail.session.started_at)} · ends {fmtDateTime(detail.session.expires_at)}</p>
                      <Button size="sm" variant="secondary" loading={busy === "end"} onClick={endSession}>End session</Button>
                    </div>
                  )}
                </div>
              </SectionCard>

              {detail.canAccess && setup && !setup.organisationCreated && (
                <SectionCard title="Create the customer's organisation" subtitle="Phase 2. This creates the workspace under the owner's account and makes you the owner of it. The owner keeps full ownership.">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Business name" required><Input value={org.businessName} onChange={(e) => setOrg((p) => ({ ...p, businessName: e.target.value }))} /></Field>
                    <Field label="Legal name"><Input value={org.legalName} onChange={(e) => setOrg((p) => ({ ...p, legalName: e.target.value }))} /></Field>
                    <Field label="Street address" required><Input value={org.addressLine1} onChange={(e) => setOrg((p) => ({ ...p, addressLine1: e.target.value }))} placeholder="Shop no., street, area" /></Field>
                    <Field label="City" required><Input value={org.city} onChange={(e) => setOrg((p) => ({ ...p, city: e.target.value }))} /></Field>
                    <Field label="State" required><Input value={org.state} onChange={(e) => setOrg((p) => ({ ...p, state: e.target.value }))} /></Field>
                    <Field label="State code"><Input value={org.stateCode} onChange={(e) => setOrg((p) => ({ ...p, stateCode: e.target.value }))} maxLength={2} /></Field>
                    <Field label="PIN code" required><Input value={org.pincode} onChange={(e) => setOrg((p) => ({ ...p, pincode: e.target.value }))} /></Field>
                    <Field label="GSTIN (optional)"><Input value={org.gstin} onChange={(e) => setOrg((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))} maxLength={15} /></Field>
                    <Field label="First branch name" required><Input value={org.branchName} onChange={(e) => setOrg((p) => ({ ...p, branchName: e.target.value }))} /></Field>
                    <Field label="Branch code" required><Input value={org.branchCode} onChange={(e) => setOrg((p) => ({ ...p, branchCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) }))} /></Field>
                    <Field label="Invoice prefix"><Input value={org.invoicePrefix} onChange={(e) => setOrg((p) => ({ ...p, invoicePrefix: e.target.value.toUpperCase().slice(0, 6) }))} /></Field>
                    <Field label="Default GST rate">
                      <Select value={String(org.taxRateBps)} onChange={(e) => setOrg((p) => ({ ...p, taxRateBps: Number(e.target.value) }))}>
                        <option value="0">0%</option><option value="500">5%</option><option value="1200">12%</option><option value="1800">18%</option>
                      </Select>
                    </Field>
                  </div>
                  <div className="mt-3 flex justify-end"><Button loading={busy === "org"} onClick={createOrg} icon={<Building2 className="h-4 w-4" />}>Create organisation for owner</Button></div>
                </SectionCard>
              )}

              {detail.canAccess && setup?.organisationCreated && (
                <SectionCard title="Customer setup snapshot" subtitle="Read-only. Financial and employee records appear only when the owner allows them." actions={<Button size="sm" variant="secondary" onClick={() => loadSetup(selectedId!)}>Refresh</Button>}>
                  <div className="grid gap-2 sm:grid-cols-4">
                    {Object.entries(setup.counts ?? {}).map(([k, v]) => (
                      <div key={k} className="rounded-[10px] border border-line p-3"><p className="text-[10px] font-semibold text-muted">{k.replace(/([A-Z])/g, " $1")}</p><p className="mt-1 text-lg font-bold text-ink-900">{String(v)}</p></div>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-[10px] border border-line p-3">
                      <p className="text-xs font-semibold text-ink-900">Financial data</p>
                      {setup.financial ? (
                        <div className="mt-1 space-y-0.5 text-xs text-ink-600">
                          <p>Invoices: {setup.financial.invoicesCount} · Revenue: {inr(setup.financial.revenuePaise)}</p>
                          <p>Expenses: {inr(setup.financial.expensesPaise)} · Purchase orders: {setup.financial.purchaseOrders}</p>
                        </div>
                      ) : <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" /> {setup.restricted?.financial}</p>}
                    </div>
                    <div className="rounded-[10px] border border-line p-3">
                      <p className="text-xs font-semibold text-ink-900">Employee records</p>
                      {setup.employees ? (
                        <div className="mt-1 max-h-32 overflow-y-auto text-xs text-ink-600">
                          {setup.employees.map((e: any) => <p key={e.id}>{e.code} · {e.name} · {e.role_title} · {e.branch_name ?? "-"}</p>)}
                        </div>
                      ) : <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" /> {setup.restricted?.employee}</p>}
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-muted">{setup.restricted?.credentials}</p>
                </SectionCard>
              )}

              <SectionCard title="10-phase tasks" subtitle="Update status and add notes. Every change is written to the task history and the owner sees it live.">
                <div className="space-y-4">
                  {(detail.phases ?? []).map((p: any) => (
                    <div key={p.phase}>
                      <p className="mb-1.5 text-[11px] font-bold text-brand-700">Phase {p.phase} · {p.title}</p>
                      <div className="space-y-2">
                        {p.tasks.map((t: any) => {
                          const tComments = comments.filter((c: any) => c.task_id === t.id);
                          const draft = taskDraft[t.id] ?? { status: t.status, note: "" };
                          return (
                            <div key={t.id} className="rounded-[10px] border border-line p-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="text-sm font-semibold text-ink-900">{t.title} {t.owner_required ? <Badge tone="amber" className="ml-1">Owner task</Badge> : null}</p>
                                  <p className="mt-0.5 text-xs text-muted">{t.description}</p>
                                  {t.completed_by && <p className="mt-0.5 text-[11px] text-emerald-700">Completed by {t.completed_by} · {fmtDateTime(t.completed_at)}</p>}
                                </div>
                                <Badge tone={STATUS_TONE[t.status] ?? "slate"}>{pretty(t.status)}</Badge>
                              </div>
                              {detail.canAccess && (
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <Select className="h-8 w-48 text-xs" value={draft.status} onChange={(e) => setTaskDraft((d) => ({ ...d, [t.id]: { ...draft, status: e.target.value } }))} disabled={closed}>
                                    {TASK_STATUSES.map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
                                  </Select>
                                  <Input className="h-8 min-w-[180px] flex-1 text-xs" value={draft.note} onChange={(e) => setTaskDraft((d) => ({ ...d, [t.id]: { ...draft, note: e.target.value } }))} placeholder="Note for the status change (optional)" disabled={closed} />
                                  <Button size="sm" loading={busy === `task-${t.id}`} onClick={() => updateTask(t.id)} disabled={closed}>Update</Button>
                                </div>
                              )}
                              {tComments.length > 0 && (
                                <div className="mt-2 space-y-1 rounded-lg bg-canvas p-2">
                                  {tComments.map((c: any) => <p key={c.id} className="text-[11px] text-ink-600"><strong className={c.author_type === "specialist" ? "text-ink-900" : "text-brand-800"}>{c.author_name} ({c.author_type})</strong> · {c.body} <span className="text-muted">{fmtDateTime(c.created_at)}</span></p>)}
                                </div>
                              )}
                              {detail.canAccess && !closed && (
                                <div className="mt-2 flex gap-2">
                                  <Input className="h-8 flex-1 text-xs" value={commentDraft[t.id] ?? ""} onChange={(e) => setCommentDraft((d) => ({ ...d, [t.id]: e.target.value }))} placeholder="Comment for the owner…" onKeyDown={(e) => { if (e.key === "Enter") addComment(t.id); }} />
                                  <Button size="sm" variant="secondary" loading={busy === `c-${t.id}`} onClick={() => addComment(t.id)} icon={<MessageSquare className="h-3.5 w-3.5" />}>Send</Button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>

              {detail.canAccess && (
                <>
                  <SectionCard title="Launch checklist" subtitle={`${checklistDone} of ${checklist.length || 18} done. All 18 must be done before READY_FOR_LAUNCH.`} actions={
                    r.status !== "READY_FOR_LAUNCH" && r.status !== "LAUNCHED" ? <Button size="sm" loading={busy === "ready"} onClick={readyForLaunch} icon={<Rocket className="h-4 w-4" />}>Mark ready for launch</Button> : undefined
                  }>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {checklist.map((c: any) => (
                        <button key={c.id} onClick={() => toggleChecklist(c)} disabled={closed || busy === `chk-${c.id}`} className={cx("flex items-start gap-2.5 rounded-[10px] border px-3 py-2.5 text-left transition-colors disabled:opacity-60", c.is_done ? "border-emerald-200 bg-emerald-50/60" : "border-line bg-white hover:border-brand-200")}>
                          {c.is_done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" />}
                          <div><p className="text-xs font-semibold text-ink-900">{c.label}</p><p className="mt-0.5 text-[11px] text-muted">{c.description}</p>{c.is_done && <p className="mt-0.5 text-[10px] text-emerald-700">{c.done_by} · {fmtDateTime(c.done_at)}{c.evidence ? ` · ${c.evidence}` : ""}</p>}</div>
                        </button>
                      ))}
                    </div>
                  </SectionCard>

                  <SectionCard title="Documents" subtitle="Files are stored in the customer's Document Centre with access logging.">
                    <div className="grid gap-3 sm:grid-cols-[1fr_140px_1fr_auto] sm:items-end">
                      <Field label="File"><Input type="file" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} /></Field>
                      <Field label="Kind"><Select value={docKind} onChange={(e) => setDocKind(e.target.value)}><option value="reference">Reference</option><option value="training">Training</option><option value="handover">Handover</option><option value="report">Report</option></Select></Field>
                      <Field label="Title"><Input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Optional title" /></Field>
                      <Button loading={busy === "doc"} onClick={uploadDoc} icon={<FileUp className="h-3.5 w-3.5" />}>Upload</Button>
                    </div>
                    {(detail.documents ?? []).length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        {detail.documents.map((d: any) => (
                          <div key={d.id} className="flex items-center justify-between gap-2 rounded-[10px] border border-line px-3 py-2 text-xs">
                            <span className="truncate text-ink-700">{d.title} <span className="text-muted">· {d.uploaded_by_role} · {fmtDateTime(d.created_at)}</span></span>
                            <Badge tone="slate">{d.kind}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </SectionCard>

                  {!closed && (
                    <SectionCard title="Ask the owner for approval" subtitle="Use this before a change that needs the owner's decision.">
                      <div className="grid gap-3 sm:grid-cols-[160px_1fr_1fr_auto] sm:items-end">
                        <Field label="Kind">
                          <Select value={approvalForm.kind} onChange={(e) => setApprovalForm((p) => ({ ...p, kind: e.target.value }))}>
                            <option value="scope_change">Scope change</option><option value="price_change">Price change</option><option value="data_change">Data change</option><option value="go_live">Go live</option><option value="other">Other</option>
                          </Select>
                        </Field>
                        <Field label="Title" required><Input value={approvalForm.title} onChange={(e) => setApprovalForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Change GST on beverages to 12%" /></Field>
                        <Field label="Details"><Input value={approvalForm.description} onChange={(e) => setApprovalForm((p) => ({ ...p, description: e.target.value }))} placeholder="Why is this needed?" /></Field>
                        <Button loading={busy === "approval"} onClick={createApproval}>Request</Button>
                      </div>
                      {(detail.approvals ?? []).length > 0 && (
                        <div className="mt-3 space-y-1.5">
                          {detail.approvals.map((ap: any) => (
                            <div key={ap.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line px-3 py-2 text-xs">
                              <span className="text-ink-700"><strong>{ap.title}</strong> · {ap.kind}{ap.description ? ` · ${ap.description}` : ""}{ap.decided_by ? ` · decided by ${ap.decided_by}` : ""}</span>
                              <Badge tone={ap.status === "APPROVED" ? "green" : ap.status === "REJECTED" ? "red" : "amber"}>{pretty(ap.status)}</Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </SectionCard>
                  )}

                  {(detail.sessions ?? []).length > 0 && (
                    <SectionCard title="Session log" subtitle="Visible to the owner at all times.">
                      <TableWrap>
                          <thead className="border-b border-line bg-canvas"><tr><Th>Started</Th><Th>Ends</Th><Th>Ended</Th><Th>Ended by</Th><Th>IP</Th></tr></thead>
                          <tbody className="divide-y divide-line">
                            {(detail.sessions ?? []).map((s: any) => (
                              <tr key={s.id}><Td className="text-xs">{fmtDateTime(s.started_at)}</Td><Td className="text-xs">{fmtDateTime(s.expires_at)}</Td><Td className="text-xs">{s.ended_at ? fmtDateTime(s.ended_at) : <Badge tone="green" dot>Active</Badge>}</Td><Td className="text-xs">{s.ended_by ?? "-"}</Td><Td className="text-xs">{s.ip ?? "-"}</Td></tr>
                            ))}
                          </tbody>
                        </TableWrap>
                    </SectionCard>
                  )}
                </>
              )}

              {!detail.canAccess && a.status === "ACTIVE" && <div className="flex items-center gap-2"><Button loading={busy === "session"} onClick={startSession} icon={<Play className="h-4 w-4" />}>Start work session</Button><span className="text-xs text-muted">Data stays locked until a session is active.</span></div>}
              {!detail.canAccess && a.status === "ACTIVE" && <div className="text-[11px] text-muted"><AlertTriangle className="mr-1 inline h-3 w-3" /> Session required before accessing customer data.</div>}
              {!detail.canAccess && (!a.status || ["PENDING_OWNER_AUTHORISATION", "REVOKED", "EXPIRED"].includes(a.status)) && <div className="flex items-center gap-2 text-xs text-muted"><Lock className="h-3.5 w-3.5" /> Customer data is locked.</div>}
              {(detail.tasks ?? []).length > 0 && !detail.canAccess && <div className="text-[11px] text-muted"><Square className="mr-1 inline h-3 w-3" /> Task editing unlocks after the owner authorises access and you start a session.</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

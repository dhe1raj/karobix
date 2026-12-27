import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, Circle, Clock, Download, Lock, MessageSquare, Rocket, ShieldCheck, ShieldOff, Star, UserCheck } from "lucide-react";
import { errorMessage, get, patch, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { Brand } from "../components/Brand";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, SectionCard, Select, Textarea, cx } from "../components/ui";
import { fmtDateTime } from "../lib/format";

const STATUS_TONE: Record<string, any> = {
  NOT_STARTED: "slate", IN_PROGRESS: "blue", WAITING_FOR_OWNER: "amber", WAITING_FOR_SUPPORT: "violet", NEEDS_REVIEW: "amber", COMPLETED: "green", BLOCKED: "red",
  REQUESTED: "slate", ASSIGNED: "blue", ACCESS_PENDING: "amber", READY_FOR_LAUNCH: "teal", LAUNCHED: "green", CANCELLED: "slate",
  PENDING_OWNER_AUTHORISATION: "amber", ACTIVE: "green", EXPIRED: "slate", REVOKED: "red",
};
const TASK_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "WAITING_FOR_OWNER", "WAITING_FOR_SUPPORT", "NEEDS_REVIEW", "COMPLETED", "BLOCKED"];
const pretty = (s: string) => String(s ?? "").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export default function OnboardingTrackerPage() {
  const { me, logout, refresh } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [days, setDays] = useState("7");
  const [fin, setFin] = useState(false);
  const [emp, setEmp] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [approvalNote, setApprovalNote] = useState<Record<string, string>>({});
  const [rating, setRating] = useState("5");
  const [feedbackText, setFeedbackText] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await get("/api/onboarding-requests/mine");
      setData(res.request ? res : { request: null });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const act = async (key: string, fn: () => Promise<any>, okMsg?: string) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fn();
      if (res && res.request) setData(res);
      if (okMsg) toast.success(okMsg);
      await refresh().catch(() => {});
      return res;
    } catch (e) {
      setError(errorMessage(e));
      await load();
    } finally {
      setBusy(null);
    }
  };

  const authorise = () => act("auth", () => post(`/api/onboarding-requests/${data.request.id}/authorise`, { days: Number(days), financialAccess: fin, employeeAccess: emp }), "Access authorised. Your specialist can now start work.");
  const revoke = () => {
    if (!window.confirm("Revoke your specialist's access now? Active sessions end immediately.")) return;
    act("revoke", () => post(`/api/onboarding-requests/${data.request.id}/revoke`, { reason: revokeReason }), "Specialist access revoked.");
  };
  const decide = (approvalId: string, decision: string) => act(`ap-${approvalId}`, () => post(`/api/onboarding-approvals/${approvalId}/decide`, { decision, note: approvalNote[approvalId] ?? "" }), `Approval ${decision.toLowerCase()}.`);
  const setTaskStatus = (taskId: string, status: string) => act(`task-${taskId}`, () => patch(`/api/onboarding-tasks/${taskId}`, { status }), "Task updated.");
  const addComment = (taskId: string) => {
    const text = (commentDraft[taskId] ?? "").trim();
    if (!text) return;
    act(`c-${taskId}`, async () => { const res = await post(`/api/onboarding-tasks/${taskId}/comment`, { body: text }); setCommentDraft((d) => ({ ...d, [taskId]: "" })); return res; });
  };
  const readyForLaunch = () => act("ready", () => post(`/api/onboarding-requests/${data.request.id}/ready-for-launch`), "Your request is ready for launch.");
  const launch = () => {
    if (!window.confirm("Go live now? The onboarding will be marked as launched and specialist access will end.")) return;
    act("launch", () => post(`/api/onboarding-requests/${data.request.id}/launch`), "Welcome to KAROBIX! Onboarding launched.");
  };
  const submitFeedback = () => act("fb", async () => { const res = await post(`/api/onboarding-requests/${data.request.id}/feedback`, { rating: Number(rating), comment: feedbackText }); setFeedbackText(""); return res; }, "Thank you for your feedback.");
  const downloadDoc = async (docId: string, name: string) => {
    try {
      const res = await fetch(`/api/documents/${docId}/download`, { credentials: "same-origin" });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e) { toast.error(errorMessage(e)); }
  };

  const header = (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Brand subtitle="Onboarding tracker" />
        <div className="flex items-center gap-2">
          {me?.tenant && <Link to="/dashboard"><Button size="sm" variant="secondary">Back to workspace</Button></Link>}
          <button className="text-xs font-medium text-muted hover:text-ink-800" onClick={async () => { await logout(); navigate("/login"); }}>Sign out</button>
        </div>
      </div>
    </header>
  );

  if (loading) return <div className="pos-auth min-h-screen bg-canvas">{header}<div className="mx-auto max-w-5xl p-6"><LoadingBlock label="Loading your onboarding…" /></div></div>;

  if (!data?.request) {
    return (
      <div className="pos-auth min-h-screen bg-canvas">
        {header}
        <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
          <Card className="p-6">
            <EmptyState
              icon={<Rocket className="h-5 w-5" />}
              title="No white-glove onboarding request yet"
              description="Start a request from the setup page, or set up your workspace yourself. If you already use KAROBIX, ask your specialist to link your workspace."
              action={<Link to={me?.tenant ? "/dashboard" : "/onboarding"}><Button>Go to setup</Button></Link>}
            />
          </Card>
        </main>
      </div>
    );
  }

  const r = data.request;
  const a = data.assignment;
  const tasks = data.tasks ?? [];
  const checklist = data.checklist ?? [];
  const checklistDone = checklist.filter((c: any) => c.is_done).length;
  const progress = data.progress ?? { percent: 0, tasksDone: 0, tasksTotal: tasks.length, checklistDone, checklistTotal: checklist.length };
  const comments = data.comments ?? [];
  const activeSessions = (data.sessions ?? []).filter((s: any) => s.active);
  const accessActive = a && a.status === "ACTIVE" && !a.is_expired;
  const closed = ["LAUNCHED", "CANCELLED"].includes(r.status);
  const allDone = checklist.length >= 18 && checklistDone === checklist.length;

  return (
    <div className="pos-auth min-h-screen bg-canvas">
      {header}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-brand-800">White-glove onboarding</p>
            <h1 className="mt-1 text-[clamp(22px,20px+0.8vw,30px)] font-bold leading-tight text-ink-900">{r.business_name}</h1>
            <p className="mt-1 text-[13px] text-muted">Request {r.id.slice(0, 8)} · contact {r.contact_name} · {r.contact_email}{r.city ? ` · ${r.city}` : ""}</p>
          </div>
          <Badge tone={STATUS_TONE[r.status] ?? "slate"}>{pretty(r.status)}</Badge>
        </div>

        {error && <div className="mt-4"><ErrorBanner message={error} onRetry={load} /></div>}

        {/* Progress band: one headline figure, a rule and the next action. */}
        <section className="kb-panel kb-panel-primary mt-5" aria-labelledby="setup-progress-heading">
          <div className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-baseline gap-5">
              <div>
                <p className="kb-kicker">Setup progress</p>
                <p className="kb-display mt-0.5">{progress.percent}%</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-5 gap-y-1 text-[12.5px]">
                <dt className="text-muted">Setup tasks</dt><dd className="kb-num font-semibold text-ink-900">{progress.tasksDone} / {progress.tasksTotal}</dd>
                <dt className="text-muted">Launch checklist</dt><dd className="kb-num font-semibold text-ink-900">{checklistDone} / {checklist.length || 18}</dd>
              </dl>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {r.status === "READY_FOR_LAUNCH" && <Button onClick={launch} loading={busy === "launch"} icon={<Rocket className="h-4 w-4" />}>Go live now</Button>}
              {!closed && ["ASSIGNED", "IN_PROGRESS"].includes(r.status) && (
                <Button variant="secondary" disabled={!allDone} loading={busy === "ready"} onClick={readyForLaunch} icon={<CheckCircle2 className="h-4 w-4" />} title={allDone ? "" : "Complete all 18 launch checklist items first"}>
                  Mark ready for launch
                </Button>
              )}
              {!allDone && !closed && <span className="text-[12px] text-muted">All 18 checklist items are needed before launch ({checklistDone}/18 done).</span>}
            </div>
          </div>
          <div className="h-2.5 border-t border-line bg-canvas" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} aria-label="Setup progress">
            <div className="h-full bg-brand-500" style={{ width: `${progress.percent}%` }} />
          </div>
        </section>

        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Left: the work, phase by phase in order. */}
          <div className="min-w-0 space-y-5">
            {(data.approvals ?? []).some((ap: any) => ap.status === "PENDING") && (
              <section className="kb-panel border-amber-300" aria-labelledby="approvals-heading">
                <div className="border-b border-amber-200 bg-amber-50/70 px-4 py-3 sm:px-5">
                  <h2 id="approvals-heading" className="text-[15px] font-semibold text-amber-950">Waiting for your approval</h2>
                  <p className="mt-0.5 text-[12.5px] text-amber-900">Your specialist asks before making a change that needs your decision.</p>
                </div>
                <div className="divide-y divide-line">
                  {data.approvals.map((ap: any) => (
                    <div key={ap.id} className="px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-ink-900">{ap.title} <Badge tone="slate" className="ml-1">{ap.kind}</Badge></p>
                          <p className="mt-0.5 text-[12.5px] text-ink-700">{ap.description}</p>
                          {ap.decided_by && <p className="mt-1 text-[11.5px] text-muted">Decided by {ap.decided_by} · {fmtDateTime(ap.decided_at)}{ap.note ? ` · ${ap.note}` : ""}</p>}
                        </div>
                        <Badge tone={ap.status === "APPROVED" ? "green" : ap.status === "REJECTED" ? "red" : "amber"}>{pretty(ap.status)}</Badge>
                      </div>
                      {ap.status === "PENDING" && (
                        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <Input className="text-[13px] sm:max-w-xs" value={approvalNote[ap.id] ?? ""} onChange={(e) => setApprovalNote((n) => ({ ...n, [ap.id]: e.target.value }))} placeholder="Note (optional)" aria-label="Approval note" />
                          <div className="flex gap-2">
                            <Button size="sm" loading={busy === `ap-${ap.id}`} onClick={() => decide(ap.id, "APPROVED")} icon={<CheckCircle2 className="h-3.5 w-3.5" />}>Approve</Button>
                            <Button size="sm" variant="secondary" loading={busy === `ap-${ap.id}`} onClick={() => decide(ap.id, "REJECTED")}>Reject</Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="kb-panel kb-panel-primary" aria-labelledby="plan-heading">
              <div className="kb-panel-head">
                <div>
                  <h2 id="plan-heading" className="text-[15px] font-semibold text-ink-900">Setup plan</h2>
                  <p className="mt-0.5 text-[12.5px] text-muted">Ten phases in order. Your specialist updates most tasks. You can update owner tasks and add a comment on any task.</p>
                </div>
              </div>
              <ol className="px-4 py-2 sm:px-5">
                {(data.phases ?? []).map((p: any, pi: number) => {
                  const doneCount = p.tasks.filter((t: any) => t.status === "COMPLETED").length;
                  const phaseDone = p.tasks.length > 0 && doneCount === p.tasks.length;
                  return (
                    <li key={p.phase} className="relative flex gap-3 pb-2 sm:gap-4">
                      {/* Vertical progress rail */}
                      <div className="flex flex-col items-center">
                        <span className={cx("kb-num mt-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold", phaseDone ? "border-emerald-600 bg-emerald-600 text-white" : "border-line-strong bg-white text-ink-800")}>
                          {phaseDone ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : pi + 1}
                        </span>
                        {pi < (data.phases ?? []).length - 1 && <span className="mt-1 w-px flex-1 bg-line" aria-hidden="true" />}
                      </div>
                      <div className="min-w-0 flex-1 border-b border-line pb-4 pt-3 last:border-b-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-[13.5px] font-bold text-ink-900"><span className="kb-kicker mr-2">Phase {p.phase}</span>{p.title}</h3>
                          <span className="kb-num text-[12px] font-medium text-muted">{doneCount} of {p.tasks.length} done</span>
                        </div>
                        <div className="mt-2 space-y-1.5">
                          {p.tasks.map((t: any) => {
                            const tComments = comments.filter((c: any) => c.task_id === t.id);
                            const isDone = t.status === "COMPLETED";
                            return (
                              <div key={t.id} className={cx("rounded-[8px] border px-3 py-2.5", isDone ? "border-line bg-canvas/50" : t.owner_required && !closed ? "border-amber-300 bg-amber-50/40" : "border-line bg-white")}>
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="flex min-w-0 items-start gap-2">
                                    {isDone ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-300" aria-hidden="true" />}
                                    <div className="min-w-0">
                                      <p className="text-[13.5px] font-semibold leading-snug text-ink-900">{t.title} {t.owner_required ? <Badge tone="amber" className="ml-1">Owner task</Badge> : null}</p>
                                      <p className="mt-0.5 text-[12px] leading-snug text-muted">{t.description}</p>
                                    </div>
                                  </div>
                                  <Badge tone={STATUS_TONE[t.status] ?? "slate"}>{pretty(t.status)}</Badge>
                                </div>
                                {t.owner_required && !closed && (
                                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
                                    <Select className="w-48 text-[12.5px]" value={t.status} onChange={(e) => setTaskStatus(t.id, e.target.value)} disabled={busy === `task-${t.id}`} aria-label={`Status for ${t.title}`}>
                                      {TASK_STATUSES.map((st) => <option key={st} value={st}>{pretty(st)}</option>)}
                                    </Select>
                                    <span className="text-[11.5px] text-muted">You can update owner tasks.</span>
                                  </div>
                                )}
                                {tComments.length > 0 && (
                                  <div className="ml-6 mt-2 space-y-1 border-l-2 border-line pl-2.5">
                                    {tComments.map((c: any) => (
                                      <p key={c.id} className="text-[12px] leading-snug text-ink-700"><strong className={c.author_type === "owner" ? "text-brand-800" : "text-ink-900"}>{c.author_name}</strong> <span className="text-muted">({c.author_type}) · {fmtDateTime(c.created_at)}</span><br />{c.body}</p>
                                    ))}
                                  </div>
                                )}
                                {!closed && (
                                  <div className="ml-6 mt-2 flex gap-2">
                                    <Input className="text-[12.5px]" value={commentDraft[t.id] ?? ""} onChange={(e) => setCommentDraft((d) => ({ ...d, [t.id]: e.target.value }))} placeholder="Add a comment or question" aria-label={`Comment on ${t.title}`} onKeyDown={(e) => { if (e.key === "Enter") addComment(t.id); }} />
                                    <Button size="sm" variant="secondary" loading={busy === `c-${t.id}`} onClick={() => addComment(t.id)}>Send</Button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            {(r.status === "READY_FOR_LAUNCH" || r.status === "LAUNCHED" || (data.feedback ?? []).length > 0) && (
              <section className="kb-panel" aria-labelledby="feedback-heading">
                <div className="kb-panel-head">
                  <div>
                    <h2 id="feedback-heading" className="text-[15px] font-semibold text-ink-900">Your feedback</h2>
                    <p className="mt-0.5 text-[12.5px] text-muted">How did the KAROBIX setup go? Your feedback helps the implementation team.</p>
                  </div>
                </div>
                <div className="px-4 py-4 sm:px-5">
                  {(data.feedback ?? []).map((f: any) => (
                    <div key={f.id} className="mb-2 border-b border-line pb-2 text-[12.5px] text-ink-700 last:border-b-0">
                      <span className="inline-flex items-center gap-0.5 text-amber-600" aria-label={`${f.rating} out of 5`}>{Array.from({ length: f.rating }).map((_, i) => <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />)}</span> · {f.comment || "No comment"} <span className="text-muted">- {f.submitted_by}, {fmtDateTime(f.created_at)}</span>
                    </div>
                  ))}
                  {!closed && (
                    <div className="grid gap-3 sm:grid-cols-[130px_1fr_auto] sm:items-end">
                      <Field label="Rating"><Select value={rating} onChange={(e) => setRating(e.target.value)}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}</Select></Field>
                      <Field label="Comment"><Textarea rows={2} value={feedbackText} onChange={(e) => setFeedbackText(e.target.value)} placeholder="What went well? What could be better?" /></Field>
                      <Button loading={busy === "fb"} onClick={submitFeedback}>Send feedback</Button>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* Right rail: readiness checklist, specialist access, shared files. */}
          <aside className="min-w-0 space-y-5 xl:sticky xl:top-6 xl:self-start">
            <section className="kb-panel kb-panel-primary" aria-labelledby="checklist-heading">
              <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 pb-2.5 pt-3.5 sm:px-5">
                <h2 id="checklist-heading" className="text-[15px] font-semibold text-ink-900">Launch checklist</h2>
                <span className="kb-num text-[12.5px] font-semibold text-ink-800">{checklistDone} / {checklist.length || 18}</span>
              </div>
              <ul className="px-4 py-1 sm:px-5">
                {checklist.map((c: any) => (
                  <li key={c.id} className="flex items-start gap-2.5 border-b border-line py-2.5 last:border-b-0">
                    {c.is_done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />}
                    <div className="min-w-0">
                      <p className={cx("text-[13px] font-semibold leading-snug", c.is_done ? "text-ink-700" : "text-ink-900")}>{c.label}</p>
                      <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{c.description}</p>
                      {c.is_done && <p className="mt-0.5 text-[11px] text-emerald-800">Done by {c.done_by ?? "-"} · {c.done_at ? fmtDateTime(c.done_at) : ""}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="kb-panel" aria-labelledby="specialist-heading">
              <div className="border-b border-line px-4 pb-2.5 pt-3.5 sm:px-5">
                <h2 id="specialist-heading" className="text-[15px] font-semibold text-ink-900">Your KAROBIX specialist</h2>
                <p className="mt-0.5 text-[12px] text-muted">You control access. Access is time-limited and every session is listed here.</p>
              </div>
              <div className="px-4 py-4 sm:px-5">
                {!a ? (
                  <InfoNote>Your request is in the queue. A specialist will be assigned soon. Keep your menu, staff list, supplier list, opening stock and purchase bills ready.</InfoNote>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-ink-900 text-white"><UserCheck className="h-4 w-4" aria-hidden="true" /></span>
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-ink-900">{a.specialist_name}</p>
                          <p className="truncate text-[11.5px] text-muted">{a.specialist_email}</p>
                        </div>
                      </div>
                      <Badge tone={STATUS_TONE[a.status] ?? "slate"}>{a.is_expired ? "Expired" : pretty(a.status)}</Badge>
                    </div>

                    {a.status === "PENDING_OWNER_AUTHORISATION" && (
                      <div className="rounded-[8px] border border-amber-300 bg-amber-50 px-3.5 py-3">
                        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-amber-950"><Lock className="h-4 w-4" aria-hidden="true" /> Authorise specialist access</p>
                        <p className="mt-1 text-[12px] leading-relaxed text-amber-900">Your specialist cannot open your data until you authorise. Choose the days and data types, then approve. You can revoke at any time.</p>
                        <div className="mt-3 space-y-2.5">
                          <Field label="Days of access" hint="1 to 30 days"><Input type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} /></Field>
                          <label className="flex items-center gap-2 text-[12.5px] text-ink-800"><input type="checkbox" checked={fin} onChange={(e) => setFin(e.target.checked)} className="h-4 w-4" /> Allow financial data</label>
                          <label className="flex items-center gap-2 text-[12.5px] text-ink-800"><input type="checkbox" checked={emp} onChange={(e) => setEmp(e.target.checked)} className="h-4 w-4" /> Allow employee data</label>
                          <Button block loading={busy === "auth"} onClick={authorise} icon={<ShieldCheck className="h-4 w-4" />}>Authorise access</Button>
                        </div>
                        <p className="mt-2 text-[11.5px] leading-relaxed text-amber-900">Specialists never get passwords, payment credentials or the ability to sign in as you.</p>
                      </div>
                    )}

                    {a.status === "ACTIVE" && !a.is_expired && (
                      <div className="space-y-3">
                        <dl className="divide-y divide-line border-y border-line text-[12.5px]">
                          <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Access ends</dt><dd className="kb-num font-semibold text-ink-900">{fmtDateTime(a.access_expires_at)}</dd></div>
                          <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Financial data</dt><dd className="font-semibold text-ink-900">{a.financial_access ? "Allowed" : "Hidden"}</dd></div>
                          <div className="flex justify-between gap-2 py-2"><dt className="text-muted">Employee data</dt><dd className="font-semibold text-ink-900">{a.employee_access ? "Allowed" : "Hidden"}</dd></div>
                        </dl>
                        <Field label="Revoke access"><Input value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} placeholder="Reason (optional)" /></Field>
                        <Button variant="danger" block loading={busy === "revoke"} onClick={revoke} icon={<ShieldOff className="h-4 w-4" />}>Revoke access now</Button>
                      </div>
                    )}

                    {(a.status === "REVOKED" || a.status === "EXPIRED") && (
                      <InfoNote tone="warning">Specialist access is closed{a.revoke_reason ? ` (${a.revoke_reason})` : ""}. Ask KAROBIX to assign a specialist again if you need more help.</InfoNote>
                    )}

                    <div>
                      <p className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-ink-900"><Clock className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" /> Specialist sessions {activeSessions.length > 0 && <Badge tone="green" dot>{activeSessions.length} active</Badge>}</p>
                      {!(data.sessions ?? []).length ? <p className="text-[12px] text-muted">No sessions yet. A session starts only after you authorise access.</p> : (
                        <ul className="divide-y divide-line border-t border-line">
                          {(data.sessions ?? []).slice(0, 8).map((ss: any) => (
                            <li key={ss.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12px]">
                              <span className="text-ink-800">{ss.specialist_name} · {fmtDateTime(ss.started_at)}</span>
                              {ss.active ? <Badge tone="green" dot>Active</Badge> : <Badge tone="slate">Ended {ss.ended_at ? fmtDateTime(ss.ended_at) : "-"}</Badge>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {(data.documents ?? []).length > 0 && (
              <section className="kb-panel" aria-labelledby="shared-docs-heading">
                <div className="border-b border-line px-4 pb-2.5 pt-3.5 sm:px-5">
                  <h2 id="shared-docs-heading" className="text-[15px] font-semibold text-ink-900">Shared onboarding files</h2>
                  <p className="mt-0.5 text-[12px] text-muted">Files shared between you and your specialist. Downloads are logged.</p>
                </div>
                <ul className="divide-y divide-line px-4 sm:px-5">
                  {data.documents.map((d: any) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-ink-900">{d.title}</p>
                        <p className="text-[11.5px] text-muted">{d.uploaded_by_role === "specialist" ? "Uploaded by specialist" : "Uploaded by you"} · {fmtDateTime(d.created_at)} · {d.kind}</p>
                      </div>
                      {d.document_id && <Button size="sm" variant="secondary" onClick={() => downloadDoc(d.document_id, d.original_name ?? d.title)} icon={<Download className="h-3.5 w-3.5" />}>Download</Button>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}

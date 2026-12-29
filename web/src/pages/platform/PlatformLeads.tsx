import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Plus, Search, Target, Users } from "lucide-react";
import { errorMessage, get, patch, post } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, Select, SegmentedPills, TableWrap, Td, Textarea, Th } from "../../components/ui";
import { fmtDate, fmtEventType } from "./shared";

const STAGES = ["NEW", "CONTACTED", "QUALIFIED", "DEMO", "PROPOSAL", "NEGOTIATION", "CONVERTED", "LOST"] as const;
const SOURCES = ["WEBSITE_CONTACT", "BOOK_DEMO", "REFERRAL", "DIRECT", "MANUAL"] as const;
const SOURCE_LABEL: Record<string, string> = { WEBSITE_CONTACT: "Website contact", BOOK_DEMO: "Book a demo", REFERRAL: "Referral", DIRECT: "Direct", MANUAL: "Manual" };
const STAGE_TONE: Record<string, "blue" | "amber" | "green" | "violet" | "teal" | "red" | "slate"> = {
  NEW: "blue", CONTACTED: "amber", QUALIFIED: "teal", DEMO: "violet", PROPOSAL: "amber", NEGOTIATION: "amber", CONVERTED: "green", LOST: "slate",
};
const ACTIVITY_KINDS = ["NOTE", "CALL", "EMAIL", "MEETING", "FOLLOW_UP"] as const;

function dateInput(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export default function PlatformLeads({ onOpenTab }: { onOpenTab: (tab: string) => void }) {
  const { me, can } = useAuth();
  const [data, setData] = useState<any>(null);
  const [staff, setStaff] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [stageFilter, setStageFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [followUp, setFollowUp] = useState("ALL");
  const [query, setQuery] = useState("");

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    const params = new URLSearchParams();
    if (stageFilter !== "ALL") params.set("stage", stageFilter);
    if (sourceFilter !== "ALL") params.set("source", sourceFilter);
    if (followUp !== "ALL") params.set("followUp", followUp);
    if (query.trim()) params.set("q", query.trim());
    params.set("limit", "100");
    get(`/api/platform/leads?${params.toString()}`)
      .then((res) => setData(res))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [stageFilter, sourceFilter, followUp, query]);
  useEffect(load, [load]);
  useEffect(() => { get("/api/platform/staff").then((res) => setStaff(res.staff ?? [])).catch(() => {}); }, []);

  // New lead
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ businessName: "", contactName: "", phone: "", email: "", location: "", branchCount: "1", leadSource: "REFERRAL", interestedPlan: "growth", assignedTo: "", nextFollowUpAt: "", notes: "" });
  const [dup, setDup] = useState<any>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const submitLead = async (force = false) => {
    setCreateError(null);
    if (form.businessName.trim().length < 2) { setCreateError("Enter the restaurant or business name."); return; }
    if (form.contactName.trim().length < 2) { setCreateError("Enter the contact person's name."); return; }
    if (form.phone.replace(/\D/g, "").length < 7) { setCreateError("Enter a valid phone number."); return; }
    setCreating(true);
    try {
      const res = await post("/api/platform/leads", {
        ...form, branchCount: Number(form.branchCount || 1), assignedTo: form.assignedTo || undefined,
        nextFollowUpAt: form.nextFollowUpAt || undefined, notes: form.notes || undefined, force,
      });
      if (res.duplicate && !force) { setDup(res); return; }
      setNewOpen(false);
      setDup(null);
      setForm({ businessName: "", contactName: "", phone: "", email: "", location: "", branchCount: "1", leadSource: "REFERRAL", interestedPlan: "growth", assignedTo: me?.user.id ?? "", nextFollowUpAt: "", notes: "" });
      load();
    } catch (e) {
      setCreateError(errorMessage(e));
    } finally {
      setCreating(false);
    }
  };

  // Detail
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [stageEdit, setStageEdit] = useState("NEW");
  const [assignEdit, setAssignEdit] = useState("");
  const [followEdit, setFollowEdit] = useState("");
  const [noteEdit, setNoteEdit] = useState("");
  const [act, setAct] = useState({ kind: "CALL", summary: "", details: "", dueAt: "" });
  const [convertForm, setConvertForm] = useState({ ownerName: "", ownerEmail: "", city: "" });
  const [showConvert, setShowConvert] = useState(false);
  const [converted, setConverted] = useState<any>(null);

  const openLead = (id: string) => {
    setDetailId(id);
    setDetail(null);
    setDetailError(null);
    setMsg(null);
    setShowConvert(false);
    setConverted(null);
    setAct({ kind: "CALL", summary: "", details: "", dueAt: "" });
    get(`/api/platform/leads/${id}`).then((res) => {
      setDetail(res);
      setStageEdit(res.lead.crm_stage ?? "NEW");
      setAssignEdit(res.lead.assigned_to ?? "");
      setFollowEdit(dateInput(res.lead.next_follow_up_at));
      setNoteEdit(res.lead.notes ?? "");
      setConvertForm({ ownerName: res.lead.name ?? "", ownerEmail: res.lead.email ?? "", city: res.lead.location ?? "" });
    }).catch((e) => setDetailError(errorMessage(e)));
  };
  const refreshDetail = (id: string) => get(`/api/platform/leads/${id}`).then((res) => setDetail(res)).catch(() => {});

  const saveLead = async () => {
    if (!detailId || !detail) return;
    setBusy("save");
    setDetailError(null);
    setMsg(null);
    try {
      const body: any = {};
      if (stageEdit !== detail.lead.crm_stage) body.crmStage = stageEdit;
      if (assignEdit !== (detail.lead.assigned_to ?? "")) body.assignedTo = assignEdit || null;
      if (followEdit !== dateInput(detail.lead.next_follow_up_at)) body.nextFollowUpAt = followEdit || null;
      if (noteEdit !== (detail.lead.notes ?? "")) body.notes = noteEdit;
      if (!Object.keys(body).length) { setMsg("Nothing to save."); return; }
      await patch(`/api/platform/leads/${detailId}`, body);
      await refreshDetail(detailId);
      setMsg("Lead updated.");
      load();
    } catch (e) {
      setDetailError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const addActivity = async () => {
    if (!detailId || act.summary.trim().length < 2) { setDetailError("Enter a short summary for the activity."); return; }
    setBusy("activity");
    setDetailError(null);
    setMsg(null);
    try {
      await post(`/api/platform/leads/${detailId}/activities`, { ...act, dueAt: act.dueAt || undefined });
      setAct({ kind: "CALL", summary: "", details: "", dueAt: "" });
      await refreshDetail(detailId);
      setMsg("Activity logged.");
      load();
    } catch (e) {
      setDetailError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const completeReminder = async (id: string) => {
    setBusy(`rem-${id}`);
    setDetailError(null);
    try {
      await post(`/api/platform/crm/reminders/${id}/complete`);
      await refreshDetail(detailId!);
      setMsg("Follow-up marked done.");
      load();
    } catch (e) {
      setDetailError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const convert = async () => {
    if (!detailId) return;
    setBusy("convert");
    setDetailError(null);
    try {
      const res = await post(`/api/platform/leads/${detailId}/convert`, {
        ownerName: convertForm.ownerName.trim() || undefined, ownerEmail: convertForm.ownerEmail.trim() || undefined, city: convertForm.city.trim() || undefined,
      });
      setConverted(res.onboardingCase);
      setShowConvert(false);
      await refreshDetail(detailId);
      load();
    } catch (e) {
      setDetailError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const items = data?.items ?? [];
  const stageCounts = data?.stageCounts ?? {};

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink-900">CRM & sales pipeline</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">Website enquiries, demo requests and manual leads in one pipeline. Converted leads open a guided onboarding case without re-entering details.</p>
        </div>
        <Button onClick={() => { setCreateError(null); setDup(null); setNewOpen(true); }} icon={<Plus className="h-4 w-4" />}>New lead</Button>
      </div>

      {data && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Card className="flex items-center gap-3 p-3.5"><Target className="h-4 w-4 text-brand-700" /><div><p className="kb-num text-lg font-bold text-ink-900">{data.matched ?? data.total}</p><p className="text-[11.5px] text-muted">Leads matched</p></div></Card>
          <Card className="flex items-center gap-3 p-3.5"><CheckCircle2 className="h-4 w-4 text-emerald-600" /><div><p className="kb-num text-lg font-bold text-ink-900">{stageCounts.CONVERTED ?? 0}</p><p className="text-[11.5px] text-muted">Converted</p></div></Card>
          <Card className="flex items-center gap-3 p-3.5"><Users className="h-4 w-4 text-amber-600" /><div><p className="kb-num text-lg font-bold text-ink-900">{data.overdueReminders ?? 0}</p><p className="text-[11.5px] text-muted">Overdue follow-ups</p></div></Card>
        </div>
      )}

      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <Field label="Search leads" className="min-w-0 flex-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Reference, name, business, email, phone or location" className="pl-9" />
            </div>
          </Field>
          <Field label="Source" className="lg:w-44">
            <Select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
              <option value="ALL">All sources</option>
              {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
            </Select>
          </Field>
          <Field label="Follow-up" className="lg:w-44">
            <Select value={followUp} onChange={(e) => setFollowUp(e.target.value)}>
              <option value="ALL">Any follow-up</option>
              <option value="overdue">Overdue</option>
              <option value="upcoming">Upcoming</option>
            </Select>
          </Field>
        </div>
        <div className="mt-3">
          <SegmentedPills
            options={[{ id: "ALL", label: "All stages", count: data?.total }, ...STAGES.map((s) => ({ id: s, label: fmtEventType(s), count: stageCounts[s] ?? 0 }))]}
            value={stageFilter}
            onChange={setStageFilter}
          />
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card>
        {loading && !data && <LoadingBlock label="Loading leads…" />}
        {data && items.length === 0 && (
          <EmptyState icon={<Target className="h-5 w-5" />} title="No leads match these filters" description="Website enquiries and demo requests land here automatically. Add a manual lead for referrals and phone enquiries." />
        )}
        {items.length > 0 && (
          <TableWrap>
            <thead className="bg-canvas"><tr><Th>Reference</Th><Th>Business / contact</Th><Th>Source</Th><Th>Stage</Th><Th>Assigned</Th><Th>Next follow-up</Th><Th>Updated</Th><Th /></tr></thead>
            <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
              {items.map((l: any) => (
                <tr key={l.id} className="cursor-pointer hover:bg-brand-50/40" onClick={() => openLead(l.id)}>
                  <Td><span className="font-mono text-[12px] font-semibold text-ink-900">{l.reference}</span><p className="text-[11px] text-muted">{l.lead_type === "DEMO_REQUEST" ? "Demo request" : l.lead_type === "ENQUIRY" ? "Enquiry" : "Lead"}</p></Td>
                  <Td><span className="font-medium text-ink-900">{l.business_name ?? l.name}</span><p className="text-[11.5px] text-muted">{l.name} · {l.phone}{l.location ? ` · ${l.location}` : ""}</p></Td>
                  <Td><Badge tone="slate">{SOURCE_LABEL[l.lead_source] ?? l.lead_source}</Badge></Td>
                  <Td><Badge tone={STAGE_TONE[l.crm_stage] ?? "slate"} dot>{fmtEventType(l.crm_stage)}</Badge></Td>
                  <Td className="text-[12.5px]">{l.assigned_to_name ?? <span className="text-muted">Unassigned</span>}</Td>
                  <Td className="whitespace-nowrap text-[12.5px]">
                    {l.next_follow_up_at ? <span className={l.follow_up_overdue ? "font-semibold text-red-700" : "text-ink-700"}>{fmtDate(l.next_follow_up_at)}</span> : <span className="text-muted">-</span>}
                    {l.pending_reminders > 0 && <p className="text-[11px] text-muted">{l.pending_reminders} pending reminder{l.pending_reminders === 1 ? "" : "s"}</p>}
                  </Td>
                  <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDate(l.updated_at)}</Td>
                  <Td><Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); openLead(l.id); }}>Open</Button></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      {/* New lead modal */}
      <Modal open={newOpen} onClose={() => { setNewOpen(false); setDup(null); }} title="New lead" subtitle="Add a referral, phone or walk-in enquiry. Duplicate phone numbers are flagged automatically." size="lg">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Business name" required><Input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} maxLength={140} placeholder="e.g. Spice Route Restaurant" /></Field>
          <Field label="Contact person" required><Input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} maxLength={80} placeholder="Owner or manager name" /></Field>
          <Field label="Phone" required><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={20} inputMode="tel" /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} maxLength={120} /></Field>
          <Field label="Location / city"><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} maxLength={80} /></Field>
          <Field label="Number of outlets"><Input value={form.branchCount} onChange={(e) => setForm({ ...form, branchCount: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" /></Field>
          <Field label="Source">
            <Select value={form.leadSource} onChange={(e) => setForm({ ...form, leadSource: e.target.value })}>
              {SOURCES.filter((s) => s !== "WEBSITE_CONTACT" && s !== "BOOK_DEMO").map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
            </Select>
          </Field>
          <Field label="Interested plan">
            <Select value={form.interestedPlan} onChange={(e) => setForm({ ...form, interestedPlan: e.target.value })}>
              <option value="starter">Starter</option><option value="growth">Growth</option><option value="pro">Pro</option><option value="not_sure">Not sure yet</option>
            </Select>
          </Field>
          <Field label="Assign to">
            <Select value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}>
              <option value="">Unassigned</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Next follow-up"><Input type="date" value={form.nextFollowUpAt} onChange={(e) => setForm({ ...form, nextFollowUpAt: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} placeholder="Requirements, current POS, best time to call…" /></Field>
        </div>
        {dup && (
          <div className="mt-3">
            <InfoNote tone="warning">
              A similar lead already exists: <strong>{dup.lead?.reference}</strong> · {dup.lead?.business_name ?? dup.lead?.name} · {dup.lead?.phone} ({fmtEventType(dup.lead?.crm_stage)}).{" "}
              <button type="button" className="font-bold underline" onClick={() => { setNewOpen(false); setDup(null); if (dup.lead?.id) openLead(dup.lead.id); }}>Open existing lead</button>
            </InfoNote>
          </div>
        )}
        {createError && <div className="mt-3"><InfoNote tone="warning">{createError}</InfoNote></div>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setNewOpen(false)} disabled={creating}>Cancel</Button>
          {dup ? <Button variant="warning" loading={creating} onClick={() => submitLead(true)}>Create anyway</Button> : null}
          <Button loading={creating} onClick={() => submitLead(false)}>{dup ? "Save & create another" : "Create lead"}</Button>
        </div>
      </Modal>

      {/* Lead detail modal */}
      <Modal open={!!detailId} onClose={() => { setDetailId(null); setDetail(null); }} title={detail ? `${detail.lead.reference} · ${detail.lead.business_name ?? detail.lead.name}` : "Lead"} subtitle={detail ? `${SOURCE_LABEL[detail.lead.lead_source] ?? detail.lead.lead_source} · created ${fmtDate(detail.lead.created_at)}` : undefined} size="xl">
        {!detail && !detailError && <LoadingBlock />}
        {detailError && !detail && <ErrorBanner message={detailError} onRetry={() => detailId && openLead(detailId)} />}
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STAGE_TONE[detail.lead.crm_stage] ?? "slate"} dot>{fmtEventType(detail.lead.crm_stage)}</Badge>
              <span className="text-[12.5px] text-muted">{detail.lead.name} · {detail.lead.phone}{detail.lead.email ? ` · ${detail.lead.email}` : ""}{detail.lead.location ? ` · ${detail.lead.location}` : ""}</span>
            </div>
            {detailError && <InfoNote tone="warning">{detailError}</InfoNote>}
            {msg && <InfoNote tone="success">{msg}</InfoNote>}
            {converted && (
              <InfoNote tone="success">
                Onboarding case <strong>{converted.case?.case_number ?? converted.case_number}</strong> is ready.{" "}
                <button type="button" className="font-bold underline" onClick={() => { setDetailId(null); onOpenTab("onboarding"); }}>Open onboarding →</button>
              </InfoNote>
            )}

            {detail.onboardingCase && !converted && (
              <InfoNote tone="info">
                Converted to onboarding case <strong>{detail.onboardingCase.case?.case_number}</strong> ({fmtEventType(detail.onboardingCase.case?.status)}).{" "}
                <button type="button" className="font-bold underline" onClick={() => { setDetailId(null); onOpenTab("onboarding"); }}>Open onboarding →</button>
              </InfoNote>
            )}

            <div className="grid gap-3 rounded-[10px] border border-line bg-canvas p-4 sm:grid-cols-2">
              <Field label="Pipeline stage">
                <Select value={stageEdit} onChange={(e) => setStageEdit(e.target.value)} disabled={detail.lead.crm_stage === "CONVERTED"}>
                  {STAGES.filter((s) => s !== "CONVERTED").map((s) => <option key={s} value={s}>{fmtEventType(s)}</option>)}
                </Select>
              </Field>
              <Field label="Assigned to">
                <Select value={assignEdit} onChange={(e) => setAssignEdit(e.target.value)}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              <Field label="Next follow-up"><Input type="date" value={followEdit} onChange={(e) => setFollowEdit(e.target.value)} /></Field>
              <Field label="Notes" className="sm:col-span-2"><Textarea rows={3} value={noteEdit} onChange={(e) => setNoteEdit(e.target.value)} maxLength={4000} /></Field>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <Button loading={busy === "save"} onClick={saveLead}>Save changes</Button>
                {detail.lead.crm_stage !== "CONVERTED" && detail.lead.crm_stage !== "LOST" && can("platform.leads") && (
                  <Button variant="dark" onClick={() => setShowConvert((v) => !v)} icon={<CheckCircle2 className="h-4 w-4" />}>Convert to onboarding</Button>
                )}
              </div>
              {showConvert && !detail.onboardingCase && (
                <div className="sm:col-span-2 rounded-[10px] border border-brand-200 bg-white p-3">
                  <p className="text-[12.5px] font-semibold text-ink-900">Confirm customer details for onboarding</p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-3">
                    <Field label="Owner name"><Input value={convertForm.ownerName} onChange={(e) => setConvertForm({ ...convertForm, ownerName: e.target.value })} /></Field>
                    <Field label="Owner email"><Input type="email" value={convertForm.ownerEmail} onChange={(e) => setConvertForm({ ...convertForm, ownerEmail: e.target.value })} /></Field>
                    <Field label="City"><Input value={convertForm.city} onChange={(e) => setConvertForm({ ...convertForm, city: e.target.value })} /></Field>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button loading={busy === "convert"} onClick={convert}>Create onboarding case</Button>
                    <Button variant="secondary" onClick={() => setShowConvert(false)}>Cancel</Button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="text-[12px] font-semibold text-muted">Reminders</h3>
                {(detail.reminders ?? []).length === 0 ? <p className="mt-2 text-[13px] text-muted">No follow-up reminders.</p> : (
                  <ul className="mt-2 divide-y divide-line border-y border-line">
                    {detail.reminders.map((r: any) => (
                      <li key={r.id} className="flex items-start justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[13px] text-ink-900">{r.note ?? "Follow up with lead"}</p>
                          <p className="text-[11.5px] text-muted">{fmtDate(r.due_at)}{r.assigned_to_name ? ` · ${r.assigned_to_name}` : ""}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Badge tone={r.status === "DONE" ? "green" : new Date(r.due_at) < new Date() ? "red" : "amber"}>{r.status === "DONE" ? "Done" : new Date(r.due_at) < new Date() ? "Overdue" : "Pending"}</Badge>
                          {r.status === "PENDING" && <Button size="sm" variant="secondary" loading={busy === `rem-${r.id}`} onClick={() => completeReminder(r.id)}>Complete</Button>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <h3 className="mt-4 text-[12px] font-semibold text-muted">Log an activity</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-[120px_minmax(0,1fr)]">
                  <Select value={act.kind} onChange={(e) => setAct({ ...act, kind: e.target.value })}>
                    {ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{fmtEventType(k)}</option>)}
                  </Select>
                  <Input value={act.summary} onChange={(e) => setAct({ ...act, summary: e.target.value })} maxLength={300} placeholder="Summary (e.g. Demo call completed)" />
                  <Textarea rows={2} className="sm:col-span-2" value={act.details} onChange={(e) => setAct({ ...act, details: e.target.value })} maxLength={3000} placeholder="Details (optional)" />
                  <Field label="Follow-up due (optional)" className="sm:col-span-2"><Input type="date" value={act.dueAt} onChange={(e) => setAct({ ...act, dueAt: e.target.value })} /></Field>
                  <div className="sm:col-span-2"><Button size="sm" loading={busy === "activity"} onClick={addActivity}>Add activity</Button></div>
                </div>
              </div>

              <div>
                <h3 className="text-[12px] font-semibold text-muted">Activity history</h3>
                <ol className="mt-2 border-t border-line">
                  {(detail.activities ?? []).map((a: any) => (
                    <li key={a.id} className="border-b border-line py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="text-[12.5px] font-semibold text-ink-900">{fmtEventType(a.kind)} · {a.summary}</span>
                        <span className="text-[11px] text-muted">{fmtDate(a.created_at)}</span>
                      </div>
                      {a.details && <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-700">{a.details}</p>}
                      <p className="mt-0.5 text-[11px] text-muted">By {a.user_name ?? "Platform team"}</p>
                    </li>
                  ))}
                </ol>
                {(detail.activities ?? []).length === 0 && <p className="mt-2 text-[13px] text-muted">No activities recorded yet.</p>}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

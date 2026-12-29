import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Building2, CheckCircle2, Plus, Rocket, Search } from "lucide-react";
import { errorMessage, get, patch, post } from "../../lib/api";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, PageHeader, SegmentedPills, Select, TableWrap, Td, Textarea, Th, Toggle } from "../../components/ui";
import { CopyButton, fmtDate, fmtEventType } from "./shared";

const CASE_STATUSES = ["IN_PROGRESS", "READY_FOR_GO_LIVE", "ACTIVE", "CANCELLED"] as const;
const CASE_TONE: Record<string, "blue" | "amber" | "green" | "slate"> = { IN_PROGRESS: "blue", READY_FOR_GO_LIVE: "amber", ACTIVE: "green", CANCELLED: "slate" };
const STEP_STATUSES = ["PENDING", "IN_PROGRESS", "DONE", "BLOCKED"] as const;
const STEP_TONE: Record<string, "slate" | "amber" | "green" | "red"> = { PENDING: "slate", IN_PROGRESS: "amber", DONE: "green", BLOCKED: "red" };

export default function PlatformOnboarding() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (selectedId) return <CaseDetail caseId={selectedId} onBack={() => setSelectedId(null)} />;
  return <CaseList onSelect={setSelectedId} />;
}

function CaseList({ onSelect }: { onSelect: (id: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ businessName: "", ownerName: "", ownerEmail: "", phone: "", city: "", planCode: "starter", branchCount: "1" });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (query.trim()) params.set("q", query.trim());
    params.set("limit", "100");
    get(`/api/platform/onboarding?${params.toString()}`)
      .then((res) => setData(res))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [statusFilter, query]);
  useEffect(load, [load]);

  const createCase = async () => {
    setCreateError(null);
    if (form.businessName.trim().length < 2) { setCreateError("Enter the restaurant name."); return; }
    if (form.ownerName.trim().length < 2) { setCreateError("Enter the owner name."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.ownerEmail.trim())) { setCreateError("Enter a valid owner email."); return; }
    setCreating(true);
    try {
      const res = await post("/api/platform/onboarding", { ...form, branchCount: Number(form.branchCount || 1) });
      setNewOpen(false);
      setForm({ businessName: "", ownerName: "", ownerEmail: "", phone: "", city: "", planCode: "starter", branchCount: "1" });
      if (res.existing) load();
      onSelect(res.onboardingCase.case.id);
    } catch (e) {
      setCreateError(errorMessage(e));
    } finally {
      setCreating(false);
    }
  };

  const items = data?.items ?? [];
  const counts = data?.counts ?? {};

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink-900">Guided restaurant onboarding</h2>
          <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">Lead → restaurant account → owner → outlet → configuration → menu → kitchen → employees → printing → integrations → testing → go-live. Every step saves as you go and the restaurant is only activated when all required checks are real.</p>
        </div>
        <Button onClick={() => { setCreateError(null); setNewOpen(true); }} icon={<Plus className="h-4 w-4" />}>New onboarding case</Button>
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SegmentedPills
            options={[{ id: "ALL", label: "All", count: data ? Object.values(counts).reduce((a: number, b: any) => a + Number(b || 0), 0) : undefined }, ...CASE_STATUSES.map((s) => ({ id: s, label: fmtEventType(s), count: counts[s] ?? 0 }))]}
            value={statusFilter}
            onChange={setStatusFilter}
          />
          <div className="relative lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Case number, restaurant, owner, email or phone" className="pl-9" />
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card>
        {loading && !data && <LoadingBlock label="Loading onboarding cases…" />}
        {data && items.length === 0 && (
          <EmptyState icon={<Rocket className="h-5 w-5" />} title="No onboarding cases" description="Convert a CRM lead or create a new case to start onboarding a restaurant." />
        )}
        {items.length > 0 && (
          <TableWrap>
            <thead className="bg-canvas"><tr><Th>Case</Th><Th>Restaurant / owner</Th><Th>Status</Th><Th>Progress</Th><Th>Current step</Th><Th>Tenant</Th><Th>Updated</Th><Th /></tr></thead>
            <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
              {items.map((c: any) => (
                <tr key={c.id} className="cursor-pointer hover:bg-brand-50/40" onClick={() => onSelect(c.id)}>
                  <Td><span className="font-mono text-[12px] font-semibold text-ink-900">{c.case_number}</span></Td>
                  <Td><span className="font-medium text-ink-900">{c.business_name}</span><p className="text-[11.5px] text-muted">{c.owner_name} · {c.owner_email}</p></Td>
                  <Td><Badge tone={CASE_TONE[c.status] ?? "slate"} dot>{fmtEventType(c.status)}</Badge></Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand-500" style={{ width: `${c.progress?.requiredPercent ?? 0}%` }} /></div>
                      <span className="kb-num text-[12px] text-muted">{c.progress?.requiredDone ?? 0}/{c.progress?.requiredTotal ?? 0}</span>
                    </div>
                  </Td>
                  <Td className="max-w-[200px] text-[12px] text-ink-700">{(c.currentSteps ?? []).slice(0, 2).join(", ") || "-"}</Td>
                  <Td>{c.tenant_name ? <Badge tone={c.tenant_status === "active" ? "green" : "amber"}>{c.tenant_name} · {c.tenant_status}</Badge> : <span className="text-[12px] text-muted">Not created</span>}</Td>
                  <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDate(c.updated_at)}</Td>
                  <Td><Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); onSelect(c.id); }}>Open</Button></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      {newOpen && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink-950/55 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setNewOpen(false); }}>
          <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-2xl">
            <h2 className="text-base font-bold text-ink-900">New onboarding case</h2>
            <p className="mt-0.5 text-[13px] text-muted">Start a customer setup directly. If the owner email already has an open case, that case opens instead.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Restaurant name" required><Input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} maxLength={140} /></Field>
              <Field label="Owner name" required><Input value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} maxLength={80} /></Field>
              <Field label="Owner email" required><Input type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} maxLength={160} /></Field>
              <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={20} /></Field>
              <Field label="City"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} maxLength={80} /></Field>
              <Field label="Plan">
                <Select value={form.planCode} onChange={(e) => setForm({ ...form, planCode: e.target.value })}>
                  <option value="starter">Starter</option><option value="growth">Growth</option><option value="pro">Pro</option>
                </Select>
              </Field>
              <Field label="Number of outlets"><Input value={form.branchCount} onChange={(e) => setForm({ ...form, branchCount: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" /></Field>
            </div>
            {createError && <div className="mt-3"><InfoNote tone="warning">{createError}</InfoNote></div>}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setNewOpen(false)} disabled={creating}>Cancel</Button>
              <Button loading={creating} onClick={createCase}>Create case</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CaseDetail({ caseId, onBack }: { caseId: string; onBack: () => void }) {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [stepEdit, setStepEdit] = useState<Record<string, string>>({});
  const [confirmTest, setConfirmTest] = useState(false);
  const [invite, setInvite] = useState<any>(null);

  const load = useCallback(() => {
    setError(null);
    get(`/api/platform/onboarding/${caseId}`).then((res) => setD(res.onboardingCase)).catch((e) => setError(errorMessage(e)));
  }, [caseId]);
  useEffect(load, [load]);

  // Provision form
  const [prov, setProv] = useState({ branchName: "Main Outlet", branchCode: "", addressLine1: "", city: "", state: "", stateCode: "", pincode: "", initialMenu: "" });
  // Configuration form
  const [cfg, setCfg] = useState<any>(null);
  const [outletForm, setOutletForm] = useState({ name: "", code: "", city: "", phone: "" });
  const [cancelReason, setCancelReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);

  useEffect(() => {
    if (!d) return;
    const first = d.outlets?.[0] ?? {};
    setCfg({
      trade_name: d.tenant?.trade_name ?? d.case.business_name ?? "", legal_name: d.tenant?.trade_name ?? d.case.business_name ?? "",
      phone: d.tenant?.phone ?? d.case.phone ?? "", email: "", address_line1: "", city: d.tenant?.city ?? d.case.city ?? "",
      state: "", state_code: "", pincode: "", invoice_prefix: "",
      open_time: first.open_time ?? "10:00", close_time: first.close_time ?? "23:00", serviceChargeEnabled: false,
    });
    setProv((p) => ({ ...p, branchName: first.name ?? p.branchName, city: p.city || d.case.city || "", state: p.state || d.case.state || "", stateCode: p.stateCode || d.case.state_code || "", addressLine1: p.addressLine1 || d.case.address_line1 || "", pincode: p.pincode || d.case.pincode || "" }));
  }, [d?.case.id, d?.case.tenant_id]);

  const doProvision = async () => {
    setBusy("provision");
    setError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/onboarding/${caseId}/provision`, {
        branchName: prov.branchName, branchCode: prov.branchCode || undefined, addressLine1: prov.addressLine1, city: prov.city, state: prov.state,
        stateCode: prov.stateCode || undefined, pincode: prov.pincode, initialMenu: prov.initialMenu || undefined,
      });
      setD(res.case);
      setInvite(res.provision?.invitation ?? null);
      setMsg("Restaurant account, outlet and owner invitation created.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const saveStep = async (key: string) => {
    const status = stepEdit[key] ?? d.steps.find((s: any) => s.key === key)?.status ?? "PENDING";
    setBusy(`step-${key}`);
    setError(null);
    setMsg(null);
    try {
      const body: any = { status };
      if (key === "TESTING" && status === "DONE") body.confirmedTestOrder = confirmTest;
      const res = await patch(`/api/platform/onboarding/${caseId}/steps/${key}`, body);
      setD(res.onboardingCase);
      setStepEdit((prev) => { const next = { ...prev }; delete next[key]; return next; });
      setMsg("Step saved.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const saveConfig = async () => {
    setBusy("config");
    setError(null);
    setMsg(null);
    try {
      const res = await patch(`/api/platform/onboarding/${caseId}/configuration`, cfg);
      setD(res.onboardingCase);
      setMsg("Restaurant configuration saved.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const addOutlet = async () => {
    if (!outletForm.name.trim() || !outletForm.code.trim()) { setError("Enter the outlet name and code."); return; }
    setBusy("outlet");
    setError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/onboarding/${caseId}/outlets`, outletForm);
      setD(res.case);
      setOutletForm({ name: "", code: "", city: "", phone: "" });
      setMsg("Outlet added.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const activate = async () => {
    setBusy("activate");
    setError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/onboarding/${caseId}/activate`);
      setD(res.onboardingCase);
      setMsg("Restaurant is live. Onboarding complete.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const cancelCase = async () => {
    setBusy("cancel");
    setError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/onboarding/${caseId}/cancel`, { reason: cancelReason.trim() || undefined });
      setD(res.onboardingCase);
      setShowCancel(false);
      setMsg("Onboarding case cancelled.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (!d && !error) return <LoadingBlock label="Loading onboarding case…" />;
  if (!d) return <div><Button variant="secondary" onClick={onBack} icon={<ArrowLeft className="h-4 w-4" />}>Back to cases</Button><div className="mt-4"><ErrorBanner message={error ?? "Could not load case"} onRetry={load} /></div></div>;

  const progress = d.progress;
  const canEdit = d.case.status !== "CANCELLED" && d.case.status !== "ACTIVE";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" onClick={onBack} icon={<ArrowLeft className="h-3.5 w-3.5" />}>Back</Button>
          <div>
            <h2 className="text-base font-bold text-ink-900">{d.case.business_name} <span className="font-mono text-[12px] font-medium text-muted">· {d.case.case_number}</span></h2>
            <p className="text-[12.5px] text-muted">{d.case.owner_name} · {d.case.owner_email}{d.case.phone ? ` · ${d.case.phone}` : ""}{d.case.city ? ` · ${d.case.city}` : ""}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={CASE_TONE[d.case.status] ?? "slate"} dot>{fmtEventType(d.case.status)}</Badge>
          <Badge tone="slate">Plan: {d.case.plan_code}</Badge>
          {d.lead && <Badge tone="slate">From lead {d.lead.reference}</Badge>}
        </div>
      </div>

      {error && <div className="mb-3"><ErrorBanner message={error} onRetry={load} /></div>}
      {msg && <div className="mb-3"><InfoNote tone="success">{msg}</InfoNote></div>}

      <Card className="mb-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-ink-900">Go-live checklist</p>
            <p className="mt-0.5 text-[12px] text-muted">{progress.done} of {progress.total} steps done · {progress.requiredDone} of {progress.requiredTotal} required steps done</p>
          </div>
          <span className="kb-num text-2xl font-bold text-ink-900">{progress.requiredPercent}%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-canvas"><div className={`h-full rounded-full ${progress.readyForGoLive ? "bg-emerald-500" : "bg-brand-500"}`} style={{ width: `${progress.requiredPercent}%` }} /></div>
        {progress.missingRequired.length > 0 ? (
          <p className="mt-2 text-[12px] text-amber-700">Still needed: {progress.missingRequired.map((k: string) => fmtEventType(k)).join(", ")}</p>
        ) : <p className="mt-2 text-[12px] font-semibold text-emerald-700">All required steps are complete. Ready for go-live.</p>}
        {d.tenant && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
            <Badge tone={d.tenant.status === "active" ? "green" : "amber"}>Restaurant: {d.tenant.status}</Badge>
            <Badge tone={d.ownerActivated ? "green" : "amber"}>Owner: {d.ownerActivated ? "signed in" : "invitation pending"}</Badge>
            <span className="text-muted">Outlets: {(d.outlets ?? []).map((o: any) => o.name).join(", ") || "-"}</span>
          </div>
        )}
        {d.case.status === "ACTIVE" && <div className="mt-3"><InfoNote tone="success">This restaurant is live since {fmtDate(d.case.activated_at)}. Operational management is now in the customer account.</InfoNote></div>}
        {d.case.status === "CANCELLED" && <div className="mt-3"><InfoNote tone="warning">This onboarding case is cancelled{d.case.cancelled_at ? ` (${fmtDate(d.case.cancelled_at)})` : ""}.</InfoNote></div>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <Card>
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h3 className="text-sm font-bold text-ink-900">Onboarding steps</h3>
            <p className="mt-0.5 text-[12px] text-muted">Steps marked automatic are completed by real checks when you provision, configure or activate.</p>
          </div>
          <ul className="divide-y divide-line">
            {d.steps.map((s: any, idx: number) => {
              const editStatus = stepEdit[s.key] ?? s.status;
              const changed = editStatus !== s.status;
              return (
                <li key={s.key} className="px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="kb-num text-[11px] text-muted">{String(idx + 1).padStart(2, "0")}</span>
                        <span className="text-[13.5px] font-semibold text-ink-900">{s.label}</span>
                        {s.required ? <Badge tone="slate">Required</Badge> : <Badge tone="slate">Optional</Badge>}
                        {s.auto && <Badge tone="blue">Automatic</Badge>}
                        <Badge tone={STEP_TONE[s.status] ?? "slate"} dot>{fmtEventType(s.status)}</Badge>
                      </div>
                      <p className="mt-0.5 text-[12px] leading-snug text-muted">{s.description}</p>
                      {s.updatedAt && <p className="mt-0.5 text-[11px] text-muted">Updated {fmtDate(s.updatedAt)}{s.updatedBy ? ` by ${s.updatedBy}` : ""}</p>}
                      {s.key === "OWNER_CREATED" && s.detail?.expiresAt && <p className="mt-0.5 text-[11px] text-muted">Invitation expires {fmtDate(s.detail.expiresAt)} · email {s.detail.emailSent ? "sent" : "not sent"}</p>}
                      {s.key === "TESTING" && s.detail?.confirmedTestOrder && <p className="mt-0.5 text-[11px] text-emerald-700">Test order confirmed{s.detail.testedAt ? ` ${fmtDate(s.detail.testedAt)}` : ""}</p>}
                    </div>
                    {!s.auto && canEdit && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Select value={editStatus} onChange={(e) => setStepEdit({ ...stepEdit, [s.key]: e.target.value })} className="w-auto min-w-[120px] min-h-[36px] py-1.5 text-[12.5px]">
                          {STEP_STATUSES.map((st) => <option key={st} value={st}>{fmtEventType(st)}</option>)}
                        </Select>
                        {s.key === "TESTING" && editStatus === "DONE" && (
                          <label className="inline-flex items-center gap-1.5 text-[12px] text-ink-700"><input type="checkbox" checked={confirmTest} onChange={(e) => setConfirmTest(e.target.checked)} className="h-4 w-4 accent-brand-600" /> Test order confirmed</label>
                        )}
                        <Button size="sm" loading={busy === `step-${s.key}`} disabled={!changed && !(s.key === "TESTING" && editStatus === "DONE")} onClick={() => saveStep(s.key)}>Save</Button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="space-y-4">
          {!d.case.tenant_id && canEdit && (
            <Card>
              <div className="border-b border-line px-4 py-3 sm:px-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Building2 className="h-4 w-4 text-muted" /> Create restaurant account</h3>
                <p className="mt-0.5 text-[12px] text-muted">Provisions the restaurant, first outlet and owner invitation. Optionally seed a starter menu.</p>
              </div>
              <div className="space-y-3 p-4 sm:p-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Outlet name" required><Input value={prov.branchName} onChange={(e) => setProv({ ...prov, branchName: e.target.value })} maxLength={80} /></Field>
                  <Field label="Outlet code"><Input value={prov.branchCode} onChange={(e) => setProv({ ...prov, branchCode: e.target.value.toUpperCase() })} maxLength={10} placeholder="e.g. MAIN" /></Field>
                  <Field label="Address" className="sm:col-span-2"><Input value={prov.addressLine1} onChange={(e) => setProv({ ...prov, addressLine1: e.target.value })} maxLength={200} /></Field>
                  <Field label="City"><Input value={prov.city} onChange={(e) => setProv({ ...prov, city: e.target.value })} maxLength={80} /></Field>
                  <Field label="Pincode"><Input value={prov.pincode} onChange={(e) => setProv({ ...prov, pincode: e.target.value })} maxLength={10} /></Field>
                  <Field label="State"><Input value={prov.state} onChange={(e) => setProv({ ...prov, state: e.target.value })} maxLength={80} /></Field>
                  <Field label="State code"><Input value={prov.stateCode} onChange={(e) => setProv({ ...prov, stateCode: e.target.value.replace(/[^0-9]/g, "").slice(0, 2) })} inputMode="numeric" placeholder="36" /></Field>
                </div>
                <Field label="Starter menu (optional)" hint="One item per line: Category, Item name, Price, Tax %, Veg (yes/no). Example: Starters, Paneer Tikka, 280, 5, yes">
                  <Textarea rows={4} value={prov.initialMenu} onChange={(e) => setProv({ ...prov, initialMenu: e.target.value })} placeholder={"Starters, Paneer Tikka, 280, 5, yes\nMains, Dal Tadka, 220, 5, yes"} />
                </Field>
                <Button block loading={busy === "provision"} onClick={doProvision} icon={<Building2 className="h-4 w-4" />}>Create account & invite owner</Button>
              </div>
            </Card>
          )}

          {(invite || d.steps.find((s: any) => s.key === "OWNER_CREATED")?.detail?.invitationId) && (
            <Card className="p-4 sm:p-5">
              <h3 className="text-sm font-bold text-ink-900">Owner invitation</h3>
              {invite?.inviteUrl ? (
                <>
                  <p className="mt-1 text-[12px] text-muted">Single-use activation link. Sharing it lets the owner set their own password. Expires {fmtDate(invite.expiresAt)}.</p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-md bg-canvas px-2 py-1.5 font-mono text-[11px] text-ink-700 ring-1 ring-line">{invite.inviteUrl}</code>
                    <CopyButton value={invite.inviteUrl} />
                  </div>
                  <p className="mt-2 text-[11.5px] text-muted">Email: {invite.emailSent ? "sent to owner" : invite.emailConfigured ? "not sent (check mail settings)" : "email delivery not configured — share the link securely"}</p>
                </>
              ) : (
                <p className="mt-1 text-[12px] text-muted">Owner invitation created. {d.ownerActivated ? "The owner has signed in." : "Waiting for the owner to accept and set a password. If the link expired, resend it from the customer record or tell the owner to use Forgot password."}</p>
              )}
            </Card>
          )}

          {d.case.tenant_id && canEdit && cfg && (
            <Card>
              <div className="border-b border-line px-4 py-3 sm:px-5">
                <h3 className="text-sm font-bold text-ink-900">Restaurant configuration</h3>
                <p className="mt-0.5 text-[12px] text-muted">Updates the business profile and first outlet hours.</p>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
                <Field label="Business phone"><Input value={cfg.phone ?? ""} onChange={(e) => setCfg({ ...cfg, phone: e.target.value })} maxLength={20} /></Field>
                <Field label="Invoice prefix"><Input value={cfg.invoice_prefix ?? ""} onChange={(e) => setCfg({ ...cfg, invoice_prefix: e.target.value.toUpperCase() })} maxLength={8} /></Field>
                <Field label="Trade name"><Input value={cfg.trade_name ?? ""} onChange={(e) => setCfg({ ...cfg, trade_name: e.target.value })} maxLength={160} /></Field>
                <Field label="Legal name"><Input value={cfg.legal_name ?? ""} onChange={(e) => setCfg({ ...cfg, legal_name: e.target.value })} maxLength={160} /></Field>
                <Field label="Address" className="sm:col-span-2"><Input value={cfg.address_line1 ?? ""} onChange={(e) => setCfg({ ...cfg, address_line1: e.target.value })} maxLength={200} /></Field>
                <Field label="City"><Input value={cfg.city ?? ""} onChange={(e) => setCfg({ ...cfg, city: e.target.value })} maxLength={80} /></Field>
                <Field label="Pincode"><Input value={cfg.pincode ?? ""} onChange={(e) => setCfg({ ...cfg, pincode: e.target.value })} maxLength={10} /></Field>
                <Field label="Opens at"><Input type="time" value={cfg.open_time ?? "10:00"} onChange={(e) => setCfg({ ...cfg, open_time: e.target.value })} /></Field>
                <Field label="Closes at"><Input type="time" value={cfg.close_time ?? "23:00"} onChange={(e) => setCfg({ ...cfg, close_time: e.target.value })} /></Field>
                <div className="sm:col-span-2"><Toggle checked={!!cfg.serviceChargeEnabled} onChange={(v) => setCfg({ ...cfg, serviceChargeEnabled: v })} label="Apply service charge on dine-in bills" /></div>
                <div className="sm:col-span-2"><Button loading={busy === "config"} onClick={saveConfig}>Save configuration</Button></div>
              </div>
            </Card>
          )}

          {d.case.tenant_id && canEdit && (
            <Card className="p-4 sm:p-5">
              <h3 className="text-sm font-bold text-ink-900">Outlets</h3>
              <ul className="mt-2 divide-y divide-line text-[13px]">
                {(d.outlets ?? []).map((o: any) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="text-ink-800">{o.name} <span className="font-mono text-[11px] text-muted">{o.code}</span></span>
                    <span className="text-[12px] text-muted">{o.city ?? "-"} · {o.open_time ?? "-"}–{o.close_time ?? "-"}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Field label="New outlet name"><Input value={outletForm.name} onChange={(e) => setOutletForm({ ...outletForm, name: e.target.value })} maxLength={80} /></Field>
                <Field label="Code"><Input value={outletForm.code} onChange={(e) => setOutletForm({ ...outletForm, code: e.target.value.toUpperCase() })} maxLength={10} /></Field>
                <Field label="City"><Input value={outletForm.city} onChange={(e) => setOutletForm({ ...outletForm, city: e.target.value })} maxLength={80} /></Field>
                <Field label="Phone"><Input value={outletForm.phone} onChange={(e) => setOutletForm({ ...outletForm, phone: e.target.value })} maxLength={20} /></Field>
                <div className="sm:col-span-2"><Button size="sm" variant="secondary" loading={busy === "outlet"} onClick={addOutlet} icon={<Plus className="h-3.5 w-3.5" />}>Add outlet</Button></div>
              </div>
            </Card>
          )}

          {d.case.tenant_id && d.case.status !== "CANCELLED" && d.case.status !== "ACTIVE" && (
            <Card className="p-4 sm:p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Rocket className="h-4 w-4 text-brand-700" /> Go-live</h3>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">Activation checks every required step, the owner account and the restaurant status. The restaurant is never activated automatically before this point.</p>
              {!progress.readyForGoLive && <p className="mt-2 text-[12px] font-medium text-amber-700">Finish the remaining required steps first: {progress.missingRequired.map((k: string) => fmtEventType(k)).join(", ")}</p>}
              {progress.readyForGoLive && !d.ownerActivated && <p className="mt-2 text-[12px] font-medium text-amber-700">The owner must accept the invitation and set a password before go-live.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button loading={busy === "activate"} disabled={!progress.readyForGoLive} onClick={activate} icon={<CheckCircle2 className="h-4 w-4" />}>Activate & go live</Button>
                <Button variant="ghost" size="sm" onClick={() => setShowCancel((v) => !v)}>Cancel case</Button>
              </div>
              {showCancel && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Reason (optional)" maxLength={300} className="flex-1" />
                  <Button size="sm" variant="danger" loading={busy === "cancel"} onClick={cancelCase}>Confirm cancel</Button>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      {(d.events ?? []).length > 0 && (
        <Card className="mt-4">
          <div className="border-b border-line px-4 py-3 sm:px-5"><h3 className="text-sm font-bold text-ink-900">Onboarding activity</h3></div>
          <ol className="divide-y divide-line">
            {d.events.map((e: any) => (
              <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-2.5 text-[12.5px] sm:px-5">
                <span className="font-semibold text-ink-900">{fmtEventType(e.eventType)}</span>
                <span className="text-[11.5px] text-muted">{e.userName ?? "System"} · {fmtDate(e.createdAt)}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}

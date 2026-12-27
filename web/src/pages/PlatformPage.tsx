import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import PlatformProvisioning from "./PlatformProvisioning";
import { Building2, IndianRupee, Inbox, ReceiptText, Search, Users } from "lucide-react";
import { get, patch, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { inr } from "../lib/format";
import { Brand } from "../components/Brand";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InfoNote,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  SegmentedPills,
  Select,
  StatCard,
  TableWrap,
  Tabs,
  Td,
  Textarea,
  Th,
  toneForStatus,
} from "../components/ui";

const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED", "SPAM"] as const;
type LeadStatus = (typeof LEAD_STATUSES)[number];

const LEAD_STATUS_TONES: Record<string, "blue" | "amber" | "green" | "slate" | "red"> = {
  NEW: "blue",
  CONTACTED: "amber",
  QUALIFIED: "green",
  CLOSED: "slate",
  SPAM: "red",
};

function fmtDate(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function fmtEventType(value: string) {
  return value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

function LeadStatusBadge({ status }: { status: string }) {
  return <Badge tone={LEAD_STATUS_TONES[status] ?? "slate"} dot>{fmtEventType(status)}</Badge>;
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-line py-2.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-[13.5px] text-ink-800">{children}</dd>
    </div>
  );
}

export default function PlatformPage() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<"orgs" | "onboarding" | "leads">("orgs");

  // Organisations overview
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    get("/api/platform/overview").then(setData).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  // Website leads list
  const [leads, setLeads] = useState<{ items: any[]; counts: Record<string, number>; total: number } | null>(null);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");

  const loadLeads = useCallback(() => {
    setLeadsError(null);
    setLeadsLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (typeFilter !== "ALL") params.set("type", typeFilter);
    if (appliedQuery) params.set("q", appliedQuery);
    params.set("limit", "100");
    get(`/api/platform/leads?${params.toString()}`)
      .then((res) => setLeads({ items: res.items ?? [], counts: res.counts ?? {}, total: res.total ?? 0 }))
      .catch((e) => setLeadsError(errorMessage(e)))
      .finally(() => setLeadsLoading(false));
  }, [statusFilter, typeFilter, appliedQuery]);

  useEffect(() => {
    if (tab === "leads") loadLeads();
  }, [tab, loadLeads]);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    setAppliedQuery(searchInput.trim());
  };

  const resetFilters = () => {
    setStatusFilter("ALL");
    setTypeFilter("ALL");
    setSearchInput("");
    setAppliedQuery("");
  };

  // Lead detail modal
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ lead: any; events: any[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<string>("NEW");
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const openLead = (id: string) => {
    setSelectedId(id);
    setDetail(null);
    setDetailError(null);
    setSaveError(null);
    setSavedMsg(null);
    setDetailLoading(true);
    get(`/api/platform/leads/${id}`)
      .then((res) => {
        setDetail({ lead: res.lead, events: res.events ?? [] });
        setEditStatus(res.lead.status);
        setEditNotes(res.lead.internal_notes ?? "");
      })
      .catch((e) => setDetailError(errorMessage(e)))
      .finally(() => setDetailLoading(false));
  };

  const closeLead = () => {
    setSelectedId(null);
    setDetail(null);
    setDetailError(null);
    setSaveError(null);
    setSavedMsg(null);
  };

  const dirty = !!detail && (editStatus !== detail.lead.status || editNotes !== (detail.lead.internal_notes ?? ""));

  const saveLead = async () => {
    if (!selectedId || !detail || !dirty) return;
    setSaving(true);
    setSaveError(null);
    setSavedMsg(null);
    try {
      const body: Record<string, unknown> = {};
      if (editStatus !== detail.lead.status) body.status = editStatus;
      const nextNotes = editNotes.trim();
      if (nextNotes !== (detail.lead.internal_notes ?? "")) body.internalNotes = nextNotes || null;
      const res = await patch(`/api/platform/leads/${selectedId}`, body);
      setDetail({ lead: res.lead, events: res.events ?? [] });
      setEditStatus(res.lead.status);
      setEditNotes(res.lead.internal_notes ?? "");
      setSavedMsg("Saved. The change and audit entry are recorded.");
      loadLeads();
    } catch (e) {
      setSaveError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const counts = leads?.counts ?? {};
  const statusOptions = [
    { id: "ALL", label: "All", count: leads?.total },
    ...LEAD_STATUSES.map((s) => ({ id: s, label: fmtEventType(s), count: counts[s] ?? 0 })),
  ];

  const lead = detail?.lead;

  return (
    <div className="pos-auth min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Brand subtitle="Platform administration" />
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted sm:block">{me?.user.email}</span>
            <Button variant="secondary" size="sm" onClick={async () => { await logout(); navigate("/login"); }}>Sign out</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <PageHeader
          title={tab === "orgs" ? "Platform overview" : "Website leads"}
          subtitle={
            tab === "orgs"
              ? "All organisations on this KAROBIX instance. Platform administrators are separate from restaurant staff."
              : "Enquiries and demo requests submitted through the public KAROBIX website. Leads are tenant-independent and visible only to platform administrators."
          }
          badge={<Badge tone="violet">Platform admin</Badge>}
        />
        <Tabs
          tabs={[
            { id: "orgs", label: "Organisations" },
            { id: "onboarding", label: "Provisioning" },
            { id: "leads", label: "Website leads", count: leads?.total },
          ]}
          active={tab}
          onChange={(id) => setTab(id as "orgs" | "onboarding" | "leads")}
          className="mb-5"
        />

        {tab === "orgs" && (
          <>
            {error && <ErrorBanner message={error} onRetry={load} />}
            {!data && !error && <LoadingBlock />}
            {data && (
              <>
                <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard label="Organisations" value={data.totals.tenants} icon={<Building2 className="h-4 w-4" />} tone="teal" />
                  <StatCard label="Branches" value={data.totals.branches} icon={<Building2 className="h-4 w-4" />} tone="blue" />
                  <StatCard label="Invoices" value={data.totals.invoices} icon={<ReceiptText className="h-4 w-4" />} tone="slate" />
                  <StatCard label="Gross invoice value" value={inr(data.totals.gmvPaise)} icon={<IndianRupee className="h-4 w-4" />} tone="green" />
                </div>
                <Card>
                  <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-sm font-semibold text-ink-900"><Users className="h-4 w-4 text-muted" /> Tenants</div>
                  <TableWrap>
                    <thead className="bg-canvas"><tr><Th>Organisation</Th><Th>Slug</Th><Th>Plan</Th><Th>Status</Th><Th>Branches</Th><Th>Employees</Th><Th>Invoices</Th><Th>Gross value</Th><Th>Created</Th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {data.tenants.map((t: any) => (
                        <tr key={t.id}>
                          <Td><span className="font-medium text-ink-900">{t.name}</span> {t.is_demo ? <Badge tone="amber" className="ml-1">Demo</Badge> : null}</Td>
                          <Td className="font-mono text-xs text-muted">{t.slug}</Td>
                          <Td>{t.plan_name ?? "-"}</Td>
                          <Td><Badge tone={toneForStatus(t.status)}>{t.status}</Badge></Td>
                          <Td>{t.branches}</Td><Td>{t.employees}</Td><Td>{t.invoices}</Td><Td>{inr(t.gmv_paise)}</Td>
                          <Td className="text-xs text-muted">{new Date(t.created_at).toLocaleDateString("en-IN")}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                </Card>
                <p className="mt-4 text-[11px] leading-relaxed text-muted">
                  This page shows aggregate counts across organisations for platform operators. Tenant data itself stays isolated - the platform admin account has no restaurant role and cannot open any tenant's operational pages.
                </p>
              </>
            )}
          </>
        )}

        {tab === "onboarding" && <PlatformProvisioning />}

        {tab === "leads" && (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <SegmentedPills options={statusOptions} value={statusFilter} onChange={setStatusFilter} />
              <span className="text-xs text-muted">{leads ? `${leads.items.length} shown of ${leads.total} total` : "Loading leads"}</span>
            </div>

            <Card className="mb-4">
              <form onSubmit={onSearch} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
                <Field label="Search leads" className="min-w-0 flex-1">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                    <Input
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Reference, name, business, email or phone"
                      className="pl-9"
                    />
                  </div>
                </Field>
                <Field label="Request type" className="sm:w-48">
                  <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                    <option value="ALL">All types</option>
                    <option value="ENQUIRY">Enquiry</option>
                    <option value="DEMO_REQUEST">Demo request</option>
                  </Select>
                </Field>
                <div className="flex gap-2">
                  <Button type="submit" variant="dark" size="md">Search</Button>
                  <Button type="button" variant="secondary" size="md" onClick={resetFilters}>Reset</Button>
                </div>
              </form>
            </Card>

            {leadsError && <ErrorBanner message={leadsError} onRetry={loadLeads} />}

            <Card>
              {leadsLoading && !leads && <LoadingBlock label="Loading website leads…" />}
              {!leadsLoading && leads && leads.items.length === 0 && (
                <EmptyState
                  icon={<Inbox className="h-5 w-5" />}
                  title="No leads match these filters"
                  description="New enquiries and demo requests from the public website will appear here. Reset the filters to see all leads."
                  action={<Button variant="secondary" size="sm" onClick={resetFilters}>Reset filters</Button>}
                />
              )}
              {leads && leads.items.length > 0 && (
                <div className={leadsLoading ? "opacity-60 transition-opacity" : ""}>
                  <TableWrap>
                    <thead className="bg-canvas">
                      <tr>
                        <Th>Reference</Th>
                        <Th>Type</Th>
                        <Th>Contact</Th>
                        <Th>Business</Th>
                        <Th>Branches</Th>
                        <Th>Status</Th>
                        <Th>Received</Th>
                        <Th><span className="sr-only">Actions</span></Th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {leads.items.map((item: any) => (
                        <tr key={item.id} className="hover:bg-brand-50/40">
                          <Td className="whitespace-nowrap">
                            <span className="font-mono text-xs font-semibold text-ink-900">{item.reference}</span>
                          </Td>
                          <Td>
                            <Badge tone={item.lead_type === "DEMO_REQUEST" ? "teal" : "blue"}>
                              {item.lead_type === "DEMO_REQUEST" ? "Demo request" : "Enquiry"}
                            </Badge>
                          </Td>
                          <Td>
                            <div className="font-semibold text-ink-900">{item.name}</div>
                            <div className="text-xs text-muted">{item.phone} · {item.email}</div>
                          </Td>
                          <Td>
                            <div className="font-medium text-ink-900">{item.business_name}</div>
                            <div className="text-xs text-muted">{item.business_type}</div>
                          </Td>
                          <Td className="tabular-nums">{item.branch_count}</Td>
                          <Td><LeadStatusBadge status={item.status} /></Td>
                          <Td className="whitespace-nowrap text-xs text-muted">{fmtDate(item.created_at)}</Td>
                          <Td className="text-right">
                            <Button variant="secondary" size="sm" onClick={() => openLead(item.id)}>Open</Button>
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                </div>
              )}
            </Card>
            <p className="mt-4 text-[11px] leading-relaxed text-muted">
              Public website forms can only create a lead. There is no public endpoint to read, search or change stored leads. Internal notes and status changes are visible only to platform administrators and are written to the audit trail. The website does not send automatic emails.
            </p>
          </>
        )}
      </main>

      <Modal
        open={selectedId !== null}
        onClose={closeLead}
        title={lead ? lead.reference : "Lead details"}
        subtitle={lead ? `${lead.lead_type === "DEMO_REQUEST" ? "Demo request" : "Enquiry"} · received ${fmtDate(lead.created_at)}` : "Loading lead"}
        size="xl"
        footer={
          lead ? (
            <>
              {savedMsg && <span className="mr-auto hidden text-xs font-medium text-emerald-700 sm:inline">{savedMsg}</span>}
              <Button variant="secondary" onClick={closeLead} disabled={saving}>Close</Button>
              <Button onClick={saveLead} loading={saving} disabled={!dirty || saving}>Save changes</Button>
            </>
          ) : (
            <Button variant="secondary" onClick={closeLead}>Close</Button>
          )
        }
      >
        {detailLoading && <LoadingBlock label="Loading lead…" />}
        {detailError && <ErrorBanner message={detailError} onRetry={() => selectedId && openLead(selectedId)} />}
        {lead && detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <LeadStatusBadge status={lead.status} />
              <Badge tone={lead.lead_type === "DEMO_REQUEST" ? "teal" : "blue"}>
                {lead.lead_type === "DEMO_REQUEST" ? "Demo request" : "Enquiry"}
              </Badge>
              {lead.spam_score > 0 && <Badge tone="amber">Spam score {lead.spam_score}</Badge>}
            </div>

            <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dl>
                  <DetailRow label="Contact name"><span className="font-semibold">{lead.name}</span></DetailRow>
                  <DetailRow label="Phone"><a href={`tel:${lead.phone}`} className="font-medium text-brand-800 underline underline-offset-2">{lead.phone}</a></DetailRow>
                  <DetailRow label="Email"><a href={`mailto:${lead.email}`} className="break-all font-medium text-brand-800 underline underline-offset-2">{lead.email}</a></DetailRow>
                  <DetailRow label="Business name"><span className="font-semibold">{lead.business_name}</span></DetailRow>
                </dl>
              </div>
              <div>
                <dl>
                  <DetailRow label="Business type">{lead.business_type}</DetailRow>
                  <DetailRow label="Branches">{lead.branch_count}</DetailRow>
                  <DetailRow label="Preferred date">{lead.preferred_date || "No preference"}</DetailRow>
                  <DetailRow label="Preferred time">{lead.preferred_time || "No preference"}</DetailRow>
                  <DetailRow label="Source page">{lead.source_page || "-"}</DetailRow>
                </dl>
              </div>
              <div>
                <dl>
                  <DetailRow label="Created">{fmtDate(lead.created_at)}</DetailRow>
                  <DetailRow label="Last updated">{fmtDate(lead.updated_at)}</DetailRow>
                  <DetailRow label="Status updated by">{lead.status_updated_by || "Not updated yet"}</DetailRow>
                  <DetailRow label="Status updated at">{lead.status_updated_at ? fmtDate(lead.status_updated_at) : "-"}</DetailRow>
                  <DetailRow label="Request fingerprint">
                    <span className="font-mono text-xs text-muted">{(lead.ip_hash || "").slice(0, 16)}…</span>
                    <span className="mt-1 block text-[11.5px] leading-snug text-muted">Hashed IP used for rate limiting. User agent: {(lead.user_agent || "not recorded").slice(0, 110)}</span>
                  </DetailRow>
                </dl>
              </div>
            </div>

            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">Message</h3>
              <p className="mt-1.5 whitespace-pre-wrap rounded-[10px] border border-line bg-canvas px-4 py-3 text-[13.5px] leading-relaxed text-ink-800">
                {lead.message || <span className="text-muted">No message provided.</span>}
              </p>
            </div>

            <div className="grid gap-4 rounded-[10px] border border-line bg-canvas p-4 sm:grid-cols-[200px_minmax(0,1fr)]">
              <Field label="Enquiry status" hint="Clear status for follow-up.">
                <Select value={editStatus} onChange={(e) => { setEditStatus(e.target.value); setSavedMsg(null); }} disabled={saving}>
                  {LEAD_STATUSES.map((s) => <option key={s} value={s}>{fmtEventType(s)}</option>)}
                </Select>
              </Field>
              <Field label="Internal notes" hint={`Platform admins only · ${editNotes.length}/4000 characters`}>
                <Textarea
                  rows={4}
                  maxLength={4000}
                  value={editNotes}
                  onChange={(e) => { setEditNotes(e.target.value); setSavedMsg(null); }}
                  placeholder="Record follow-up calls, demo slot confirmed with the owner, or why the lead was closed."
                  disabled={saving}
                />
              </Field>
            </div>
            {saveError && <InfoNote tone="warning">{saveError}</InfoNote>}
            {savedMsg && <div className="sm:hidden"><InfoNote tone="success">{savedMsg}</InfoNote></div>}
            {!dirty && !savedMsg && <p className="text-xs text-muted">Change the status or notes to enable saving.</p>}

            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">Audit trail</h3>
              {detail.events.length === 0 ? (
                <p className="mt-2 text-[13px] text-muted">No audit events recorded for this lead yet.</p>
              ) : (
                <ol className="mt-2 border-t border-line">
                  {detail.events.map((event) => (
                    <li key={event.id} className="border-b border-line py-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="text-[13px] font-semibold text-ink-900">{fmtEventType(event.eventType)}</span>
                        <span className="text-[11.5px] text-muted">{fmtDate(event.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-ink-600">By {event.userName || "Public website submission"}</p>
                      {event.metadata && Object.keys(event.metadata).length > 0 && (
                        <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-muted">
                          {Object.entries(event.metadata)
                            .filter(([, value]) => value !== undefined && value !== null && value !== "")
                            .map(([key, value]) => `${key}=${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
                            .join(" · ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

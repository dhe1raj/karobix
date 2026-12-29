import { useCallback, useEffect, useState } from "react";
import { Building2, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { errorMessage, get, post } from "../../lib/api";
import { inr } from "../../lib/format";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, SegmentedPills, Select, TableWrap, Td, Th, toneForStatus } from "../../components/ui";
import { DetailRow, fmtDate, fmtEventType } from "./shared";

export default function PlatformCustomers({ onOpenTab }: { onOpenTab: (tab: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [planFilter, setPlanFilter] = useState("ALL");
  const [query, setQuery] = useState("");

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (planFilter !== "ALL") params.set("plan", planFilter);
    if (query.trim()) params.set("q", query.trim());
    params.set("limit", "100");
    get(`/api/platform/customers?${params.toString()}`)
      .then(setData)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [statusFilter, planFilter, query]);
  useEffect(load, [load]);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [customer, setCustomer] = useState<any>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [showSuspend, setShowSuspend] = useState(false);

  const openCustomer = (id: string) => {
    setDetailId(id);
    setCustomer(null);
    setDetailError(null);
    setMsg(null);
    setShowSuspend(false);
    setReason("");
    get(`/api/platform/customers/${id}`).then((res) => setCustomer(res.customer)).catch((e) => setDetailError(errorMessage(e)));
  };
  const refresh = async (id: string) => {
    const res = await get(`/api/platform/customers/${id}`);
    setCustomer(res.customer);
    load();
  };
  const suspend = async () => {
    if (!detailId) return;
    setBusy("suspend");
    setDetailError(null);
    try {
      await post(`/api/platform/customers/${detailId}/suspend`, { reason: reason.trim() || undefined });
      setShowSuspend(false);
      setMsg("Customer suspended. Their sessions were ended and login is blocked.");
      await refresh(detailId);
    } catch (e) {
      setDetailError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const reactivate = async () => {
    if (!detailId) return;
    setBusy("reactivate");
    setDetailError(null);
    try {
      await post(`/api/platform/customers/${detailId}/reactivate`);
      setMsg("Customer reactivated. They can sign in again.");
      await refresh(detailId);
    } catch (e) {
      setDetailError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const items = data?.items ?? [];
  const totals = data?.totals ?? {};

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-base font-bold text-ink-900">SaaS customers</h2>
        <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">Every restaurant that runs on KAROBIX, with owner contact, plan, onboarding state, connected channels and support tickets. Restaurant end-customers stay inside each tenant.</p>
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SegmentedPills
            options={[{ id: "ALL", label: "All", count: totals.customers }, { id: "active", label: "Active", count: totals.active }, { id: "trial", label: "Trial", count: totals.trial }, { id: "suspended", label: "Suspended", count: totals.suspended }]}
            value={statusFilter}
            onChange={setStatusFilter}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="sm:w-40">
              <option value="ALL">All plans</option><option value="starter">Starter</option><option value="growth">Growth</option><option value="pro">Pro</option>
            </Select>
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Restaurant, owner email, city or phone" className="pl-9" />
            </div>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card>
        {loading && !data && <LoadingBlock label="Loading customers…" />}
        {data && items.length === 0 && <EmptyState icon={<Building2 className="h-5 w-5" />} title="No customers match these filters" description="Restaurants appear here once onboarding creates their account." />}
        {items.length > 0 && (
          <TableWrap>
            <thead className="bg-canvas"><tr><Th>Restaurant</Th><Th>Owner</Th><Th>Plan</Th><Th>Account</Th><Th>Subscription</Th><Th>Onboarding</Th><Th>Outlets</Th><Th>Users</Th><Th>Channels</Th><Th>Tickets</Th><Th>Restaurant GMV</Th><Th>Last activity</Th><Th /></tr></thead>
            <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
              {items.map((c: any) => (
                <tr key={c.id} className="cursor-pointer hover:bg-brand-50/40" onClick={() => openCustomer(c.id)}>
                  <Td><span className="font-medium text-ink-900">{c.trade_name || c.name}</span>{c.is_demo && <Badge tone="amber" className="ml-1">Demo</Badge>}<p className="text-[11.5px] text-muted">{c.city ?? "-"} · {c.slug}</p></Td>
                  <Td>{c.owner_name ?? "-"}<p className="text-[11.5px] text-muted">{c.owner_email ?? "-"}</p></Td>
                  <Td>{c.plan_name ?? <span className="text-muted">-</span>}{c.billing_period && <p className="text-[11px] text-muted">{c.billing_period}</p>}</Td>
                  <Td><Badge tone={toneForStatus(c.status)} dot>{fmtEventType(c.status)}</Badge></Td>
                  <Td><Badge tone={c.subscription_status === "active" ? "green" : c.subscription_status === "past_due" ? "red" : c.subscription_status === "trialing" ? "amber" : "slate"}>{fmtEventType(c.subscription_status ?? "none")}</Badge>{c.renews_at && <p className="text-[11px] text-muted">renews {fmtDate(c.renews_at)}</p>}</Td>
                  <Td><Badge tone={c.onboarding_case_status === "ACTIVE" ? "green" : c.onboarding_case_status ? "amber" : "slate"}>{fmtEventType(c.onboarding_case_status ?? "not started")}</Badge></Td>
                  <Td className="kb-num">{c.outlets}</Td>
                  <Td className="kb-num">{c.users_count}</Td>
                  <Td className="kb-num">{c.connected_channels}</Td>
                  <Td className="kb-num">{c.open_tickets > 0 ? <span className="font-semibold text-amber-700">{c.open_tickets}</span> : 0}</Td>
                  <Td className="kb-num">{inr(c.gmv_paise)}</Td>
                  <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDate(c.last_activity_at)}</Td>
                  <Td><Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); openCustomer(c.id); }}>Open</Button></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Modal open={!!detailId} onClose={() => { setDetailId(null); setCustomer(null); }} title={customer ? customer.profile?.trade_name || customer.tenant.name : "Customer"} subtitle={customer ? `${customer.tenant.slug} · created ${fmtDate(customer.tenant.created_at)}` : undefined} size="xl">
        {!customer && !detailError && <LoadingBlock />}
        {detailError && !customer && <ErrorBanner message={detailError} onRetry={() => detailId && openCustomer(detailId)} />}
        {customer && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={toneForStatus(customer.tenant.status)} dot>{fmtEventType(customer.tenant.status)}</Badge>
              {customer.subscription && <Badge tone={customer.subscription.status === "active" ? "green" : customer.subscription.status === "past_due" ? "red" : "amber"}>Subscription: {fmtEventType(customer.subscription.status)} · {customer.subscription.plan_name} ({customer.subscription.billing_period})</Badge>}
              {customer.onboardingCase && <Badge tone="slate">Onboarding: {fmtEventType(customer.onboardingCase.case.status)}</Badge>}
              <Badge tone="slate">End-customers: {customer.restaurantEndCustomers}</Badge>
              <Badge tone="slate">Online orders: {customer.onlineOrdersCount}</Badge>
            </div>
            {detailError && <InfoNote tone="warning">{detailError}</InfoNote>}
            {msg && <InfoNote tone="success">{msg}</InfoNote>}

            <div className="flex flex-wrap gap-2">
              {customer.tenant.status === "suspended" ? (
                <Button size="sm" loading={busy === "reactivate"} onClick={reactivate}>Reactivate customer</Button>
              ) : (
                <Button size="sm" variant="danger" onClick={() => setShowSuspend((v) => !v)} icon={<ShieldAlert className="h-3.5 w-3.5" />}>Suspend customer</Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => { setDetailId(null); onOpenTab("billing"); }}>Billing & invoices</Button>
              {customer.onboardingCase && <Button size="sm" variant="secondary" onClick={() => { setDetailId(null); onOpenTab("onboarding"); }}>Onboarding case</Button>}
            </div>
            {showSuspend && (
              <div className="rounded-[10px] border border-red-200 bg-red-50 p-3">
                <p className="text-[12.5px] font-semibold text-red-800">Suspend this restaurant? All active sessions end and sign-in is blocked until reactivation.</p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (shown in the audit log)" className="flex-1" maxLength={300} />
                  <Button size="sm" variant="danger" loading={busy === "suspend"} onClick={suspend}>Confirm suspension</Button>
                </div>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="text-[12px] font-semibold text-muted">Business profile</h3>
                <dl className="mt-1">
                  <DetailRow label="Phone">{customer.profile?.phone ?? "-"}</DetailRow>
                  <DetailRow label="Business email">{customer.profile?.email ?? "-"}</DetailRow>
                  <DetailRow label="Address">{[customer.profile?.address_line1, customer.profile?.city, customer.profile?.state, customer.profile?.pincode].filter(Boolean).join(", ") || "-"}</DetailRow>
                  <DetailRow label="GSTIN">{customer.profile?.gstin ?? "-"}</DetailRow>
                  <DetailRow label="Onboarding complete">{customer.onboardingComplete ? "Yes" : "No"}</DetailRow>
                  <DetailRow label="Restaurant invoices">{customer.invoicedCount} · {inr(customer.invoicedTotalPaise)}</DetailRow>
                </dl>
              </div>
              <div>
                <h3 className="text-[12px] font-semibold text-muted">Subscription & invoices</h3>
                {customer.subscription ? (
                  <dl className="mt-1">
                    <DetailRow label="Plan">{customer.subscription.plan_name} · {customer.subscription.billing_period} · {inr(customer.subscription.price_paise)}</DetailRow>
                    <DetailRow label="Status">{fmtEventType(customer.subscription.status)}{customer.subscription.renews_at ? ` · renews ${fmtDate(customer.subscription.renews_at)}` : ""}</DetailRow>
                    {(customer.saasInvoices ?? []).length > 0 && (
                      <DetailRow label="Recent SaaS invoices">
                        <ul className="space-y-1">
                          {customer.saasInvoices.slice(0, 5).map((i: any) => (
                            <li key={i.id} className="flex items-center justify-between gap-2"><span className="font-mono text-[11.5px]">{i.invoice_number}</span><span className="kb-num">{inr(i.total_paise)}</span><Badge tone={toneForStatus(i.effective_status ?? i.status)}>{i.effective_status ?? i.status}</Badge></li>
                          ))}
                        </ul>
                      </DetailRow>
                    )}
                  </dl>
                ) : <p className="mt-2 text-[13px] text-muted">No subscription yet. Manage it from the Billing tab.</p>}
                <h3 className="mt-4 text-[12px] font-semibold text-muted">Connected channels</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {customer.channels.map((ch: any) => <Badge key={ch.channel} tone={ch.status === "CONNECTED" ? "green" : "slate"}>{ch.label}: {fmtEventType(ch.status)}</Badge>)}
                </div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="text-[12px] font-semibold text-muted">Users with access ({customer.users.length})</h3>
                <ul className="mt-2 divide-y divide-line border-y border-line text-[12.5px]">
                  {customer.users.map((u: any) => (
                    <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="text-ink-800">{u.name} <span className="text-muted">· {u.email}</span></span>
                      <Badge tone="slate">{String(u.role_codes ?? "member").split(",").join(", ")}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-[12px] font-semibold text-muted">Outlets ({customer.branches.length})</h3>
                <ul className="mt-2 divide-y divide-line border-y border-line text-[12.5px]">
                  {customer.branches.map((b: any) => (
                    <li key={b.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="text-ink-800">{b.name} <span className="font-mono text-[11px] text-muted">{b.code}</span></span>
                      <span className="text-muted">{b.city ?? "-"}</span>
                    </li>
                  ))}
                </ul>
                <h3 className="mt-4 text-[12px] font-semibold text-muted">Support tickets ({customer.supportTickets.length})</h3>
                {customer.supportTickets.length === 0 ? <p className="mt-1 text-[12.5px] text-muted">No tickets raised.</p> : (
                  <ul className="mt-2 divide-y divide-line border-y border-line text-[12.5px]">
                    {customer.supportTickets.slice(0, 6).map((t: any) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 py-2"><span className="min-w-0 truncate text-ink-800">{t.ticket_number} · {t.subject}</span><Badge tone={t.status === "CLOSED" || t.status === "RESOLVED" ? "slate" : "amber"}>{fmtEventType(t.status)}</Badge></li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold text-muted">Recent account activity</h3>
                <Button variant="ghost" size="sm" onClick={() => detailId && refresh(detailId)} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
              </div>
              {customer.activity.length === 0 ? <p className="mt-1 text-[12.5px] text-muted">No activity recorded yet.</p> : (
                <ul className="mt-1 divide-y divide-line border-y border-line text-[12.5px]">
                  {customer.activity.slice(0, 12).map((a: any) => (
                    <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                      <span className="font-medium text-ink-800">{fmtEventType(a.eventType)}</span>
                      <span className="text-[11.5px] text-muted">{a.userName ?? "System"} · {fmtDate(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

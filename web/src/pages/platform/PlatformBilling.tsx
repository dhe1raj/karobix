import { useCallback, useEffect, useState } from "react";
import { CircleDollarSign, Pencil, RefreshCw } from "lucide-react";
import { errorMessage, get, patch, post } from "../../lib/api";
import { inr } from "../../lib/format";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, MetricStrip, Modal, Select, StatCard, TableWrap, Td, Th, Textarea, Toggle, toneForStatus } from "../../components/ui";
import { fmtDate, fmtEventType } from "./shared";

const PAYMENT_METHODS = ["CASH", "UPI", "CARD", "BANK", "OTHER"];
const METHODS_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", BANK: "Bank transfer", OTHER: "Other" };

function rupeesToPaise(v: string): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
function paiseToRupees(p: number | null | undefined): string {
  return String((Number(p ?? 0) / 100).toFixed(2).replace(/\.00$/, ""));
}

export default function PlatformBilling() {
  const [summary, setSummary] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    Promise.all([
      get("/api/platform/billing/summary").then((r) => setSummary(r.summary)),
      get("/api/platform/plans").then((r) => setPlans(r.plans ?? [])),
      get("/api/platform/saas-invoices?limit=100").then((r) => setInvoices(r.invoices ?? [])),
    ]).catch((e) => setError(errorMessage(e))).finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  // Plan edit
  const [planEdit, setPlanEdit] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const savePlan = async () => {
    if (!planEdit) return;
    setBusy("plan");
    setError(null);
    setMsg(null);
    try {
      const price = rupeesToPaise(planEdit.priceRupees);
      const yearly = rupeesToPaise(planEdit.yearlyRupees);
      if (Number.isNaN(price) || Number.isNaN(yearly)) throw new Error("Enter valid plan prices.");
      await patch(`/api/platform/plans/${planEdit.code}`, {
        name: planEdit.name, description: planEdit.description || null, pricePaise: price, yearlyPricePaise: yearly,
        trialDays: Number(planEdit.trialDays || 0), maxBranches: Number(planEdit.maxBranches || 1), maxEmployees: Number(planEdit.maxEmployees || 1), isActive: !!planEdit.isActive,
      });
      setPlanEdit(null);
      setMsg("Plan updated.");
      load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(null); }
  };

  // Change plan modal
  const [changeFor, setChangeFor] = useState<any>(null);
  const [changeForm, setChangeForm] = useState({ planCode: "growth", billingPeriod: "monthly", issueInvoice: true });
  const openChange = (sub: any) => {
    setChangeForm({ planCode: sub.plan_code, billingPeriod: sub.billing_period === "yearly" ? "yearly" : "monthly", issueInvoice: true });
    setChangeFor(sub);
  };
  const changePlan = async () => {
    if (!changeFor) return;
    setBusy("change");
    setError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/subscriptions/${changeFor.tenant_id}/change-plan`, changeForm);
      setChangeFor(null);
      setMsg(`Plan updated (${fmtEventType(res.direction)}).${res.invoice ? ` Invoice ${res.invoice.invoice_number} issued.` : ""}`);
      load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(null); }
  };

  const renew = async (sub: any) => {
    setBusy(`renew-${sub.tenant_id}`);
    setError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/subscriptions/${sub.tenant_id}/renew`, {});
      setMsg(`Renewal invoice ${res.invoice.invoice_number} issued for ${inr(res.invoice.total_paise)}.`);
      load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(null); }
  };

  // Cancel subscription
  const [cancelFor, setCancelFor] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState("");
  const cancelSub = async () => {
    if (!cancelFor) return;
    setBusy("cancel");
    setError(null);
    setMsg(null);
    try {
      await post(`/api/platform/subscriptions/${cancelFor.tenant_id}/cancel`, { reason: cancelReason.trim() || undefined });
      setCancelFor(null);
      setCancelReason("");
      setMsg("Subscription cancelled.");
      load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(null); }
  };

  // Record payment
  const [payFor, setPayFor] = useState<any>(null);
  const [payForm, setPayForm] = useState({ method: "UPI", reference: "", amountRupees: "", notes: "" });
  const openPay = (inv: any) => {
    setPayForm({ method: "UPI", reference: "", amountRupees: paiseToRupees(inv.total_paise), notes: "" });
    setPayFor(inv);
  };
  const recordPayment = async () => {
    if (!payFor) return;
    setBusy("pay");
    setError(null);
    setMsg(null);
    try {
      const amount = payForm.amountRupees.trim() === "" ? undefined : rupeesToPaise(payForm.amountRupees);
      if (amount !== undefined && Number.isNaN(amount)) throw new Error("Enter a valid amount.");
      const res = await post(`/api/platform/saas-invoices/${payFor.id}/payments`, {
        method: payForm.method, reference: payForm.reference.trim() || undefined, amountPaise: amount, notes: payForm.notes.trim() || undefined, status: "SUCCESS",
      });
      setPayFor(null);
      setMsg(`Payment recorded for ${res.invoice.invoice_number}. Invoice is ${res.invoice.status}.${res.subscription?.status === "active" ? " Subscription is active." : ""}`);
      load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(null); }
  };
  const voidInvoice = async (inv: any) => {
    setBusy(`void-${inv.id}`);
    setError(null);
    setMsg(null);
    try {
      await post(`/api/platform/saas-invoices/${inv.id}/void`, { reason: "Voided by platform team" });
      setMsg(`Invoice ${inv.invoice_number} voided.`);
      load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(null); }
  };

  // Payment failed handling (subscription-level)
  const [failFor, setFailFor] = useState<any>(null);
  const [failForm, setFailForm] = useState({ invoiceId: "", reason: "", suspendTenant: false });
  const openFail = (sub: any) => {
    const open = (summary?.openInvoices ?? []).find((i: any) => i.tenant_id === sub.tenant_id);
    setFailForm({ invoiceId: open?.id ?? "", reason: "", suspendTenant: false });
    setFailFor(sub);
  };
  const markFailed = async () => {
    if (!failFor) return;
    if (!failForm.reason.trim()) { setError("Enter a reason for the failed payment."); return; }
    setBusy("fail");
    setError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/subscriptions/${failFor.tenant_id}/payment-failed`, {
        invoiceId: failForm.invoiceId || undefined, reason: failForm.reason.trim(), suspendTenant: failForm.suspendTenant,
      });
      setFailFor(null);
      setMsg(`Payment marked failed. Subscription is ${res.subscription.status}.${failForm.suspendTenant ? " The restaurant account is suspended." : ""}`);
      load();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(null); }
  };

  const subs = summary?.subscriptions ?? [];
  const openInvoicesFor = (tenantId: string) => invoices.filter((i: any) => i.tenant_id === tenantId && (i.effective_status ?? i.status) !== "PAID" && (i.effective_status ?? i.status) !== "VOID");

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink-900">Billing & subscriptions</h2>
          <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">Plans, restaurant subscriptions, renewals, SaaS invoices and payment records. Recording a payment against an invoice marks it paid and reactivates the subscription.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={load} loading={loading} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
      </div>

      {error && <div className="mb-3"><ErrorBanner message={error} /></div>}
      {msg && <div className="mb-3"><InfoNote tone="success">{msg}</InfoNote></div>}
      {!summary && !error && <LoadingBlock label="Loading billing…" />}

      {summary && (
        <>
          <MetricStrip columns={4} className="mb-4">
            <StatCard label="Monthly recurring revenue" value={inr(summary.mrrPaise)} hint={`ARR ${inr(summary.arrPaise)}`} icon={<CircleDollarSign />} tone="green" />
            <StatCard label="Active subscriptions" value={summary.counts.active} hint={`${summary.counts.trialing} trialing in worth ${inr(summary.trialingValuePaise)}`} icon={<CircleDollarSign />} tone="teal" />
            <StatCard label="Outstanding" value={inr(summary.outstandingPaise)} hint={`${summary.overdueInvoices} overdue invoice${summary.overdueInvoices === 1 ? "" : "s"}`} icon={<CircleDollarSign />} tone={summary.overdueInvoices ? "amber" : "slate"} />
            <StatCard label="Collected this year" value={inr(summary.collectedThisYearPaise)} hint={`${summary.payments?.length ?? 0} recent payment records`} icon={<CircleDollarSign />} tone="slate" />
          </MetricStrip>

          <Card className="mb-4">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h3 className="text-sm font-bold text-ink-900">Plans</h3>
              <p className="mt-0.5 text-[12px] text-muted">Monthly and annual pricing used for new subscriptions and invoices.</p>
            </div>
            <TableWrap>
              <thead className="bg-canvas"><tr><Th>Plan</Th><Th>Monthly</Th><Th>Yearly</Th><Th>Trial days</Th><Th>Outlets</Th><Th>Employees</Th><Th>Subscribers</Th><Th>Active</Th><Th /></tr></thead>
              <tbody className="divide-y divide-line">
                {plans.map((p: any) => (
                  <tr key={p.code}>
                    <Td><span className="font-semibold text-ink-900">{p.name}</span><p className="max-w-xs text-[11.5px] text-muted">{p.description ?? p.code}</p></Td>
                    <Td className="kb-num">{inr(p.price_paise)}</Td>
                    <Td className="kb-num">{inr(p.yearly_price_paise)}</Td>
                    <Td className="kb-num">{p.trial_days}</Td>
                    <Td className="kb-num">{p.max_branches}</Td>
                    <Td className="kb-num">{p.max_employees}</Td>
                    <Td className="kb-num">{p.active_subscribers}</Td>
                    <Td><Badge tone={p.is_active ? "green" : "slate"}>{p.is_active ? "Active" : "Hidden"}</Badge></Td>
                    <Td className="text-right"><Button size="sm" variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setPlanEdit({ ...p, priceRupees: paiseToRupees(p.price_paise), yearlyRupees: paiseToRupees(p.yearly_price_paise), description: p.description ?? "", trialDays: String(p.trial_days), maxBranches: String(p.max_branches), maxEmployees: String(p.max_employees) })}>Edit</Button></Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>

          <Card className="mb-4">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h3 className="text-sm font-bold text-ink-900">Subscriptions</h3>
              <p className="mt-0.5 text-[12px] text-muted">Current subscription per restaurant. Changes and renewals are recorded in the subscription history.</p>
            </div>
            {subs.length === 0 ? <EmptyState title="No subscriptions yet" description="Start a subscription from a customer after provisioning." /> : (
              <TableWrap>
                <thead className="bg-canvas"><tr><Th>Restaurant</Th><Th>Plan</Th><Th>Billing</Th><Th>Amount</Th><Th>Status</Th><Th>Renews</Th><Th>Actions</Th></tr></thead>
                <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
                  {subs.map((s: any) => (
                    <tr key={s.id}>
                      <Td><span className="font-medium text-ink-900">{s.tenant_name}</span><p className="text-[11px] text-muted">Account: {s.tenant_status}</p></Td>
                      <Td>{s.plan_name}</Td>
                      <Td>{s.billing_period === "yearly" ? "Annual" : "Monthly"}</Td>
                      <Td className="kb-num">{inr(s.amount_paise)}</Td>
                      <Td><Badge tone={s.status === "active" ? "green" : s.status === "past_due" ? "red" : s.status === "trialing" ? "amber" : "slate"} dot>{fmtEventType(s.status)}</Badge></Td>
                      <Td className="whitespace-nowrap text-[12px] text-muted">{s.renews_at ? fmtDate(s.renews_at) : "-"}</Td>
                      <Td>
                        <div className="flex flex-wrap justify-end gap-1">
                          {s.status !== "cancelled" ? (
                            <>
                              <Button size="sm" variant="secondary" onClick={() => openChange(s)}>Change plan</Button>
                              <Button size="sm" variant="secondary" loading={busy === `renew-${s.tenant_id}`} onClick={() => renew(s)}>Renew</Button>
                              <Button size="sm" variant="ghost" onClick={() => openFail(s)}>Payment failed</Button>
                              <Button size="sm" variant="ghost" onClick={() => { setCancelReason(""); setCancelFor(s); }}>Cancel</Button>
                            </>
                          ) : <span className="text-[12px] text-muted">Cancelled</span>}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>

          <Card className="mb-4">
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h3 className="text-sm font-bold text-ink-900">SaaS invoices</h3>
              <p className="mt-0.5 text-[12px] text-muted">Invoices raised for plan changes and renewals. Payment must match the invoice total.</p>
            </div>
            {invoices.length === 0 ? <EmptyState title="No invoices yet" description="Change a plan with “Issue invoice” or run a renewal to raise one." /> : (
              <TableWrap>
                <thead className="bg-canvas"><tr><Th>Invoice</Th><Th>Restaurant</Th><Th>Plan</Th><Th>Period</Th><Th>Total</Th><Th>Status</Th><Th>Due</Th><Th /></tr></thead>
                <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
                  {invoices.map((i: any) => (
                    <tr key={i.id}>
                      <Td className="font-mono text-[12px] font-semibold">{i.invoice_number}</Td>
                      <Td>{i.tenant_name ?? "-"}</Td>
                      <Td>{i.plan_code} · {i.billing_period === "yearly" ? "annual" : "monthly"}</Td>
                      <Td className="whitespace-nowrap text-[11.5px] text-muted">{fmtDate(i.period_start)} → {fmtDate(i.period_end)}</Td>
                      <Td className="kb-num font-semibold">{inr(i.total_paise)}</Td>
                      <Td><Badge tone={toneForStatus(i.effective_status ?? i.status)} dot>{fmtEventType(i.effective_status ?? i.status)}</Badge></Td>
                      <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDate(i.due_at)}</Td>
                      <Td>
                        <div className="flex flex-wrap justify-end gap-1">
                          {(i.effective_status ?? i.status) !== "PAID" && (i.effective_status ?? i.status) !== "VOID" && (
                            <>
                              <Button size="sm" variant="secondary" onClick={() => openPay(i)}>Record payment</Button>
                              <Button size="sm" variant="ghost" loading={busy === `void-${i.id}`} onClick={() => voidInvoice(i)}>Void</Button>
                            </>
                          )}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>

          <Card>
            <div className="border-b border-line px-4 py-3 sm:px-5"><h3 className="text-sm font-bold text-ink-900">Recent payments</h3></div>
            {(summary.payments ?? []).length === 0 ? <p className="p-4 text-[13px] text-muted sm:p-5">No SaaS payments recorded yet.</p> : (
              <TableWrap>
                <thead className="bg-canvas"><tr><Th>Received</Th><Th>Restaurant</Th><Th>Invoice</Th><Th>Method</Th><Th>Reference</Th><Th>Amount</Th><Th>Status</Th><Th>Recorded by</Th></tr></thead>
                <tbody className="divide-y divide-line">
                  {summary.payments.map((p: any) => (
                    <tr key={p.id}>
                      <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDate(p.created_at)}</Td>
                      <Td>{p.tenant_name}</Td>
                      <Td className="font-mono text-[11.5px]">{p.invoice_number}</Td>
                      <Td>{METHODS_LABEL[p.method] ?? p.method}</Td>
                      <Td className="font-mono text-[11.5px]">{p.reference ?? "-"}</Td>
                      <Td className="kb-num font-semibold">{inr(p.amount_paise)}</Td>
                      <Td><Badge tone={p.status === "SUCCESS" ? "green" : "red"} dot>{fmtEventType(p.status)}</Badge>{p.failure_reason && <p className="max-w-[160px] text-[11px] text-red-700">{p.failure_reason}</p>}</Td>
                      <Td className="text-[12px]">{p.recorded_by ?? "-"}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        </>
      )}

      {/* Plan edit modal */}
      <Modal open={!!planEdit} onClose={() => setPlanEdit(null)} title={planEdit ? `Edit plan · ${planEdit.name}` : "Edit plan"} size="md">
        {planEdit && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Plan name" className="sm:col-span-2"><Input value={planEdit.name} onChange={(e) => setPlanEdit({ ...planEdit, name: e.target.value })} maxLength={60} /></Field>
              <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={planEdit.description} onChange={(e) => setPlanEdit({ ...planEdit, description: e.target.value })} maxLength={300} /></Field>
              <Field label="Monthly price (₹)"><Input value={planEdit.priceRupees} onChange={(e) => setPlanEdit({ ...planEdit, priceRupees: e.target.value })} inputMode="decimal" /></Field>
              <Field label="Annual price (₹)"><Input value={planEdit.yearlyRupees} onChange={(e) => setPlanEdit({ ...planEdit, yearlyRupees: e.target.value })} inputMode="decimal" /></Field>
              <Field label="Trial days"><Input value={planEdit.trialDays} onChange={(e) => setPlanEdit({ ...planEdit, trialDays: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" /></Field>
              <Field label="Max outlets"><Input value={planEdit.maxBranches} onChange={(e) => setPlanEdit({ ...planEdit, maxBranches: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" /></Field>
              <Field label="Max employees"><Input value={planEdit.maxEmployees} onChange={(e) => setPlanEdit({ ...planEdit, maxEmployees: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" /></Field>
              <div className="flex items-end pb-2"><Toggle checked={!!planEdit.isActive} onChange={(v) => setPlanEdit({ ...planEdit, isActive: v })} label="Available for new subscriptions" /></div>
            </div>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPlanEdit(null)}>Cancel</Button><Button loading={busy === "plan"} onClick={savePlan}>Save plan</Button></div>
          </div>
        )}
      </Modal>

      {/* Change plan modal */}
      <Modal open={!!changeFor} onClose={() => setChangeFor(null)} title={changeFor ? `Change plan · ${changeFor.tenant_name}` : "Change plan"} subtitle={changeFor ? `Current: ${changeFor.plan_name} (${changeFor.billing_period})` : undefined} size="md">
        {changeFor && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="New plan">
                <Select value={changeForm.planCode} onChange={(e) => setChangeForm({ ...changeForm, planCode: e.target.value })}>
                  {plans.filter((p) => p.is_active || p.code === changeFor.plan_code).map((p) => <option key={p.code} value={p.code}>{p.name} · {inr(p.price_paise)}/mo</option>)}
                </Select>
              </Field>
              <Field label="Billing period">
                <Select value={changeForm.billingPeriod} onChange={(e) => setChangeForm({ ...changeForm, billingPeriod: e.target.value })}>
                  <option value="monthly">Monthly</option><option value="yearly">Annual</option>
                </Select>
              </Field>
            </div>
            <Toggle checked={changeForm.issueInvoice} onChange={(v) => setChangeForm({ ...changeForm, issueInvoice: v })} label="Issue an invoice for the new plan" hint="Leave off for trials or already-paid periods" />
            <InfoNote tone="info">Upgrades and downgrades are recorded in the subscription history and audit log.</InfoNote>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setChangeFor(null)}>Cancel</Button><Button loading={busy === "change"} onClick={changePlan}>Apply change</Button></div>
          </div>
        )}
      </Modal>

      {/* Cancel modal */}
      <Modal open={!!cancelFor} onClose={() => setCancelFor(null)} title={cancelFor ? `Cancel subscription · ${cancelFor.tenant_name}` : "Cancel subscription"} size="sm">
        <p className="text-[13px] leading-relaxed text-muted">The restaurant keeps access until the end of the current period unless you suspend the account separately. This cannot be undone from here; start a new subscription to reactivate.</p>
        <Field label="Reason (optional)" className="mt-3"><Input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} maxLength={300} /></Field>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setCancelFor(null)}>Keep subscription</Button><Button variant="danger" loading={busy === "cancel"} onClick={cancelSub}>Cancel subscription</Button></div>
      </Modal>

      {/* Record payment modal */}
      <Modal open={!!payFor} onClose={() => setPayFor(null)} title={payFor ? `Record payment · ${payFor.invoice_number}` : "Record payment"} subtitle={payFor ? `${payFor.tenant_name} · invoice total ${inr(payFor.total_paise)}` : undefined} size="md">
        {payFor && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Method">
                <Select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}>
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHODS_LABEL[m]}</option>)}
                </Select>
              </Field>
              <Field label="Amount received (₹)" hint="Must equal the invoice total"><Input value={payForm.amountRupees} onChange={(e) => setPayForm({ ...payForm, amountRupees: e.target.value })} inputMode="decimal" /></Field>
              <Field label="Reference / UTR" className="sm:col-span-2"><Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} maxLength={120} placeholder="Bank reference, UPI UTR or receipt number" /></Field>
              <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} maxLength={500} /></Field>
            </div>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPayFor(null)}>Cancel</Button><Button loading={busy === "pay"} onClick={recordPayment}>Record payment</Button></div>
          </div>
        )}
      </Modal>

      {/* Payment failed modal */}
      <Modal open={!!failFor} onClose={() => setFailFor(null)} title={failFor ? `Payment failed · ${failFor.tenant_name}` : "Payment failed"} size="md">
        {failFor && (
          <div className="space-y-3">
            <Field label="Unpaid invoice" hint="Optional: the invoice that failed">
              <Select value={failForm.invoiceId} onChange={(e) => setFailForm({ ...failForm, invoiceId: e.target.value })}>
                <option value="">No invoice selected</option>
                {openInvoicesFor(failFor.tenant_id).map((i: any) => <option key={i.id} value={i.id}>{i.invoice_number} · {inr(i.total_paise)} · {i.effective_status ?? i.status}</option>)}
              </Select>
            </Field>
            <Field label="Reason" required><Input value={failForm.reason} onChange={(e) => setFailForm({ ...failForm, reason: e.target.value })} maxLength={300} placeholder="e.g. NEFT returned, card declined" /></Field>
            <Toggle checked={failForm.suspendTenant} onChange={(v) => setFailForm({ ...failForm, suspendTenant: v })} label="Suspend the restaurant account" hint="Blocks sign-in until the account is reactivated" />
            <InfoNote tone="warning">The subscription moves to past due. Restaurants suspended for non-payment are reactivated from the Customers tab.</InfoNote>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setFailFor(null)}>Cancel</Button><Button variant="danger" loading={busy === "fail"} onClick={markFailed}>Mark payment failed</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

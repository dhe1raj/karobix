import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, CheckCircle2, Clock3, CreditCard, RefreshCw, RotateCcw, Scale, XCircle, Zap } from "lucide-react";
import { ApiError, errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDateTime, humanize, inr, paiseToRupeeString, rupeesToPaise } from "../lib/format";
import {
  Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, ModeBadge, PageHeader, Pager, SearchInput, SectionCard, Select, StatCard, TableWrap, Tabs, Td, Textarea, Th, toneForStatus,
} from "../components/ui";

const METHOD_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };
const PROVIDERS = ["CASH", "COUNTER", "SANDBOX"];

function refundKey(): string {
  try { return crypto.randomUUID(); } catch { return `refund-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
}

export default function PaymentsPage() {
  const { branchId, can } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState("payments");
  const [busy, setBusy] = useState<string | null>(null);

  // Payments list
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [method, setMethod] = useState("ALL");
  const [mode, setMode] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 25;

  // Detail modal
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Refund request modal
  const [refundFor, setRefundFor] = useState<any | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundIdemKey, setRefundIdemKey] = useState(refundKey());
  const [refundError, setRefundError] = useState<string | null>(null);

  // Refunds tab
  const [pendingRefunds, setPendingRefunds] = useState<any[]>([]);
  const [allRefunds, setAllRefunds] = useState<any[]>([]);
  const [refundsLoading, setRefundsLoading] = useState(false);
  const [rejectRefund, setRejectRefund] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // Reconciliation tab
  const [reconFrom, setReconFrom] = useState(() => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10));
  const [reconTo, setReconTo] = useState(() => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10));
  const [recon, setRecon] = useState<any>(null);
  const [reconLoading, setReconLoading] = useState(false);
  const [settleForm, setSettleForm] = useState({ provider: "CASH", settlementRef: "", periodStart: reconFrom, periodEnd: reconTo, settledAmount: "", notes: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ status, method, mode, limit: String(pageSize), offset: String((page - 1) * pageSize) });
      if (branchId) qs.set("branchId", branchId);
      if (q.trim()) qs.set("q", q.trim());
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      setData(await get(`/api/payments?${qs.toString()}`));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [status, method, mode, page, branchId, q, from, to]);

  useEffect(() => { load(); }, [load]);

  const loadRefunds = useCallback(async () => {
    setRefundsLoading(true);
    try {
      const b = branchId ? `branchId=${encodeURIComponent(branchId)}` : "";
      const [p, a] = await Promise.all([
        get(`/api/refunds?status=PENDING${b ? `&${b}` : ""}`),
        get(`/api/refunds?status=ALL${b ? `&${b}` : ""}`),
      ]);
      setPendingRefunds(p.items ?? []);
      setAllRefunds(a.items ?? []);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRefundsLoading(false);
    }
  }, [branchId, toast]);

  const loadRecon = useCallback(async () => {
    setReconLoading(true);
    try {
      const qs = new URLSearchParams({ from: reconFrom, to: reconTo });
      if (branchId) qs.set("branchId", branchId);
      setRecon(await get(`/api/payments/reconciliation?${qs.toString()}`));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setReconLoading(false);
    }
  }, [reconFrom, reconTo, branchId, toast]);

  useEffect(() => {
    if (tab === "refunds") loadRefunds();
    if (tab === "recon") loadRecon();
  }, [tab, loadRefunds, loadRecon]);

  const openDetail = async (id: string) => {
    setDetailId(id);
    setDetail(null);
    setDetailLoading(true);
    try {
      const res = await get(`/api/payments/${id}`);
      setDetail(res.payment);
    } catch (e) {
      toast.error(errorMessage(e));
      setDetailId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshAll = async () => {
    await load();
    if (detailId) await openDetail(detailId);
    if (tab === "refunds") await loadRefunds();
  };

  const simulate = async (paymentId: string, outcome: "SUCCESS" | "FAILURE") => {
    setBusy("sim-" + paymentId + outcome);
    try {
      await post(`/api/payments/${paymentId}/simulate`, { outcome });
      toast[outcome === "SUCCESS" ? "success" : "warning"](outcome === "SUCCESS" ? "Simulated payment marked SUCCESS" : "Simulated payment marked FAILED");
      await refreshAll();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const openRefund = (p: any) => {
    const refunded = p.refunded_paise ?? 0;
    const pending = p.pending_refund_paise ?? 0;
    const refundable = Math.max(0, p.amount_paise - refunded);
    const available = p.available_refund_paise ?? Math.max(0, refundable - pending);
    setRefundFor({ ...p, refunded, pending, refundable, available });
    setRefundAmount(paiseToRupeeString(available));
    setRefundReason("");
    setRefundIdemKey(refundKey());
    setRefundError(null);
  };

  const closeRefund = () => {
    setRefundFor(null);
    setRefundError(null);
  };

  const submitRefund = async () => {
    if (!refundFor) return;
    const paise = rupeesToPaise(refundAmount);
    if (!Number.isFinite(paise) || paise <= 0) return toast.warning("Enter a refund amount greater than zero.");
    if (paise > refundFor.available) return toast.warning(`Refund cannot be more than ${inr(refundFor.available)}.`);
    if (refundReason.trim().length < 3) return toast.warning("Enter a refund reason.");
    setBusy("refund");
    setRefundError(null);
    try {
      const res = await post(`/api/payments/${refundFor.id}/refunds`, { amountPaise: paise, reason: refundReason.trim(), idempotencyKey: refundIdemKey });
      if (res.refund.status === "PROCESSED") toast.success(`Refund ${res.refund.refund_number} processed. Credit note created.`);
      else if (res.refund.status === "FAILED") toast.error(`Refund ${res.refund.refund_number} failed: ${res.refund.failure_reason ?? "No money was refunded."}`);
      else toast.info(`Refund ${res.refund.refund_number} requested - a manager must approve it.`);
      setRefundFor(null);
      setRefundError(null);
      await refreshAll();
      if (tab === "refunds") loadRefunds();
    } catch (e) {
      const msg = errorMessage(e);
      setRefundError(msg);
      toast.error(msg);
      if (e instanceof ApiError && e.code === "REFUND_FAILED") {
        setRefundFor(null);
        await refreshAll();
        if (tab === "refunds") loadRefunds();
      }
    } finally {
      setBusy(null);
    }
  };

  const decideRefund = async (id: string, action: "approve" | "reject", reason?: string) => {
    setBusy("ref-" + id);
    try {
      const res = await post(`/api/refunds/${id}/${action}`, reason ? { reason } : {});
      if (action === "approve" && res.refund?.status === "FAILED") {
        toast.error(`Refund failed: ${res.refund.failure_reason ?? "No money was refunded."}`);
      } else {
        toast.success(action === "approve" ? "Refund processed - credit note and stock reversal recorded" : "Refund request rejected");
      }
      setRejectRefund(null);
      setRejectReason("");
      await Promise.all([loadRefunds(), load()]);
    } catch (e) {
      toast.error(errorMessage(e));
      await Promise.all([loadRefunds(), load()]);
    } finally {
      setBusy(null);
    }
  };

  const submitSettlement = async () => {
    if (!settleForm.settlementRef.trim()) return toast.warning("Enter the settlement / deposit reference.");
    setBusy("settle");
    try {
      const res = await post("/api/payments/reconciliations", {
        provider: settleForm.provider, settlementRef: settleForm.settlementRef.trim(), periodStart: settleForm.periodStart, periodEnd: settleForm.periodEnd,
        settledAmountPaise: settleForm.settledAmount === "" ? null : rupeesToPaise(settleForm.settledAmount), notes: settleForm.notes.trim() || undefined,
        branchId: branchId ?? undefined,
      });
      toast[res.status === "MATCHED" ? "success" : res.status === "MISMATCH" ? "warning" : "info"](
        res.status === "MATCHED" ? "Settlement matched the system total" : res.status === "MISMATCH" ? `Mismatch: system shows ${inr(res.systemAmountPaise)}, settled ${inr(res.settledAmountPaise)}` : "Settlement recorded as pending",
      );
      setSettleForm((f) => ({ ...f, settlementRef: "", settledAmount: "", notes: "" }));
      await loadRecon();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const sum = data?.summary;
  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Payments"
        subtitle="Counter payments, clearly labelled sandbox simulations, refunds and settlement reconciliation."
        actions={<Button variant="secondary" size="sm" onClick={() => { load(); if (tab === "refunds") loadRefunds(); if (tab === "recon") loadRecon(); }} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      <div className="kb-panel px-2 pt-1 sm:px-3">
        <Tabs
          tabs={[{ id: "payments", label: "Payments" }, { id: "refunds", label: "Refunds & approvals", count: pendingRefunds.length || undefined }, { id: "recon", label: "Reconciliation & settlements" }]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {tab === "payments" && (
        <>
          {error && <ErrorBanner message={error} onRetry={load} />}
          {sum && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Successful" value={inr(sum.success_paise)} hint="paid / part-refunded" icon={<CheckCircle2 className="h-4 w-4" />} tone="green" />
              <StatCard label="Pending" value={inr(sum.pending_paise)} hint="sandbox awaiting result or unpaid" icon={<Clock3 className="h-4 w-4" />} tone="amber" />
              <StatCard label="Failed" value={inr(sum.failed_paise)} icon={<XCircle className="h-4 w-4" />} tone="red" />
              <StatCard label="Transactions" value={sum.count} icon={<CreditCard className="h-4 w-4" />} tone="slate" />
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2.5 kb-panel px-3 py-3 sm:px-4">
            <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Payment no., invoice, reference, gateway ID…" className="w-full sm:w-72" />
            <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-36">
              <option value="ALL">All statuses</option>
              {["SUCCESS", "PENDING", "FAILED", "PARTIALLY_REFUNDED", "REFUNDED"].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
            </Select>
            <Select value={method} onChange={(e) => { setMethod(e.target.value); setPage(1); }} className="w-32">
              <option value="ALL">All methods</option>
              {["CASH", "UPI", "CARD", "OTHER"].map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
            </Select>
            <Select value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }} className="w-44">
              <option value="ALL">All modes</option>
              <option value="COUNTER">Counter (recorded)</option>
              <option value="SANDBOX">Sandbox (simulated)</option>
              <option value="LIVE">Live gateway</option>
            </Select>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="rounded-[8px] border border-line px-2 py-1.5 text-xs text-ink-700" aria-label="From date" />
              <span>to</span>
              <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="rounded-[8px] border border-line px-2 py-1.5 text-xs text-ink-700" aria-label="To date" />
            </div>
          </div>
          <SectionCard bodyClassName="p-0 sm:p-0">
            {loading && !data ? <LoadingBlock /> : items.length === 0 ? (
              <EmptyState icon={<CreditCard className="h-5 w-5" />} title="No payments match these filters" description="Payments appear here as soon as they are recorded against invoices." />
            ) : (
              <TableWrap>
                <thead className="bg-canvas">
                  <tr><Th>Payment</Th><Th>Invoice</Th><Th>Method</Th><Th>Mode</Th><Th className="text-right">Amount</Th><Th className="text-right">Refunded</Th><Th className="text-right">Remaining</Th><Th>Status</Th><Th>Collected by</Th><Th>Time</Th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((p: any) => (
                    <tr key={p.id} onClick={() => openDetail(p.id)} className="cursor-pointer hover:bg-canvas">
                      <Td className="font-medium text-ink-900">{p.payment_number}<div className="text-[10px] font-normal text-muted">{p.gateway_order_id ?? p.reference ?? ""}</div></Td>
                      <Td><Link to={`/invoices/${p.invoice_id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-brand-700 hover:underline">{p.invoice_number}</Link><div className="text-[10px] text-muted">{p.customer_name ?? "Walk-in"}</div></Td>
                      <Td>{METHOD_LABEL[p.method] ?? p.method}</Td>
                      <Td><ModeBadge mode={p.mode} />{p.provider && p.provider !== "SANDBOX" && p.provider !== "COUNTER" && <Badge tone="slate" className="ml-1">{p.provider}</Badge>}</Td>
                      <Td className="text-right font-semibold text-ink-900">{inr(p.amount_paise)}</Td>
                      <Td className="text-right text-muted">{p.refunded_paise > 0 ? `−${inr(p.refunded_paise)}` : "-"}</Td>
                      <Td className="text-right text-muted">{["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status) ? inr(p.refundable_paise ?? 0) : "-"}</Td>
                      <Td><Badge tone={toneForStatus(p.status)} dot>{humanize(p.status)}</Badge></Td>
                      <Td className="text-xs text-muted">{p.collected_by_name ?? "-"}</Td>
                      <Td className="text-xs text-muted">{fmtDateTime(p.created_at)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
            <Pager page={page} pageSize={pageSize} total={data?.total ?? 0} onPage={setPage} />
          </SectionCard>
          <InfoNote>
            <strong>What is real:</strong> COUNTER payments are recorded by your staff against the invoice. <strong>What is simulated:</strong> SANDBOX payments create a pending test transaction that only completes when you simulate success or failure. No card data is stored and no real gateway is connected yet. Live webhook endpoints (<code className="font-mono">/api/webhooks/&#123;provider&#125;</code>) verify signatures and ignore duplicate events.
          </InfoNote>
        </>
      )}

      {tab === "refunds" && (
        <>
          <SectionCard title="Pending refund requests" subtitle="Allowed refunds are processed with a credit note and stock reversal. Managers approve or reject." bodyClassName="p-0 sm:p-0" actions={<Button size="sm" variant="secondary" onClick={loadRefunds} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}>
            {refundsLoading && !pendingRefunds.length && !allRefunds.length ? <LoadingBlock /> : pendingRefunds.length === 0 ? (
              <EmptyState icon={<RotateCcw className="h-5 w-5" />} title="No refunds waiting for approval" />
            ) : (
              <ul className="divide-y divide-line">
                {pendingRefunds.map((r: any) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink-800">{r.refund_number} · {inr(r.amount_paise)} <span className="text-xs font-normal text-muted">· {METHOD_LABEL[r.method] ?? r.method} · invoice {r.invoice_number}</span></p>
                      <p className="text-[11px] text-muted">{r.reason} · requested by {r.created_by_name ?? "-"} · {fmtDateTime(r.created_at)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="amber">Pending</Badge>
                      {can("payments.refund.approve") ? (
                        <>
                          <Button size="sm" loading={busy === "ref-" + r.id} onClick={() => decideRefund(r.id, "approve")}>Approve &amp; process</Button>
                          <Button size="sm" variant="secondary" onClick={() => { setRejectRefund(r); setRejectReason(""); }}>Reject</Button>
                        </>
                      ) : <span className="text-[11px] text-muted">Manager approval required</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="All refunds" subtitle="Processed, pending and rejected refund records" bodyClassName="p-0 sm:p-0">
            {allRefunds.length === 0 ? <EmptyState title="No refunds recorded yet" /> : (
              <TableWrap>
                <thead className="bg-canvas"><tr><Th>Refund</Th><Th>Invoice</Th><Th>Payment</Th><Th>Mode</Th><Th>Reason</Th><Th>Status</Th><Th className="text-right">Amount</Th><Th>Requested</Th><Th>Processed</Th></tr></thead>
                <tbody className="divide-y divide-line">
                  {allRefunds.map((r: any) => (
                    <tr key={r.id}>
                      <Td className="font-medium text-ink-900">{r.refund_number}</Td>
                      <Td><Link to={`/invoices/${r.invoice_id}`} className="font-medium text-brand-700 hover:underline">{r.invoice_number}</Link></Td>
                      <Td className="text-xs text-muted">{r.payment_number} · {METHOD_LABEL[r.method] ?? r.method}</Td>
                      <Td><ModeBadge mode={r.mode} /></Td>
                      <Td className="max-w-[220px]"><div className="truncate text-xs text-ink-600" title={r.reason}>{r.reason}</div><div className="text-[10px] text-muted">by {r.created_by_name ?? "-"}{r.approved_by_name ? ` · approved by ${r.approved_by_name}` : ""}</div></Td>
                      <Td><Badge tone={toneForStatus(r.status)} dot>{humanize(r.status)}</Badge></Td>
                      <Td className="text-right font-semibold text-ink-900">{inr(r.amount_paise)}</Td>
                      <Td className="text-xs text-muted">{fmtDateTime(r.created_at)}</Td>
                      <Td className="text-xs text-muted">{r.processed_at ? fmtDateTime(r.processed_at) : "-"}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </SectionCard>
        </>
      )}

      {tab === "recon" && (
        <>
          <div className="flex flex-wrap items-end gap-2.5 kb-panel px-3 py-3 sm:px-4">
            <Field label="From"><Input type="date" value={reconFrom} onChange={(e) => setReconFrom(e.target.value)} className="w-40" /></Field>
            <Field label="To"><Input type="date" value={reconTo} onChange={(e) => setReconTo(e.target.value)} className="w-40" /></Field>
            <Button variant="secondary" onClick={loadRecon} loading={reconLoading} icon={<RefreshCw className="h-3.5 w-3.5" />}>Run reconciliation</Button>
          </div>
          {recon && (
            <>
              <InfoNote tone="warning">{recon.notes}</InfoNote>
              <div className="grid gap-4 lg:grid-cols-2">
                <SectionCard title="Provider totals" subtitle={`${recon.from} to ${recon.to}`} bodyClassName="p-0 sm:p-0">
                  {(recon.providers ?? []).length === 0 ? <EmptyState title="No transactions in this period" /> : (
                    <TableWrap>
                      <thead className="bg-canvas"><tr><Th>Provider</Th><Th>Mode</Th><Th className="text-right">Txn</Th><Th className="text-right">Collected</Th><Th className="text-right">Pending</Th><Th className="text-right">Failed</Th><Th className="text-right">Refunded</Th></tr></thead>
                      <tbody className="divide-y divide-line">
                        {recon.providers.map((p: any) => (
                          <tr key={p.provider + p.mode}>
                            <Td className="font-medium text-ink-900">{p.provider}</Td><Td><ModeBadge mode={p.mode} /></Td>
                            <Td className="text-right">{p.count}</Td><Td className="text-right font-medium">{inr(p.collectedPaise)}</Td>
                            <Td className="text-right">{inr(p.pendingPaise)}</Td><Td className="text-right">{inr(p.failedPaise)}</Td><Td className="text-right text-red-700">{inr(p.refundedPaise)}</Td>
                          </tr>
                        ))}
                      </tbody>
                    </TableWrap>
                  )}
                </SectionCard>

                <SectionCard title="Record a settlement / cash deposit" subtitle="Compare a bank deposit or gateway settlement with system totals" bodyClassName="p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Provider">
                      <Select value={settleForm.provider} onChange={(e) => setSettleForm((f) => ({ ...f, provider: e.target.value }))}>
                        {PROVIDERS.map((p) => <option key={p} value={p}>{p === "CASH" ? "Cash counter" : p === "COUNTER" ? "Card/UPI at counter" : "Sandbox gateway (simulated)"}</option>)}
                      </Select>
                    </Field>
                    <Field label="Settlement reference" required><Input value={settleForm.settlementRef} onChange={(e) => setSettleForm((f) => ({ ...f, settlementRef: e.target.value }))} placeholder="Bank ref / UTR / deposit slip" /></Field>
                    <Field label="Period start"><Input type="date" value={settleForm.periodStart} onChange={(e) => setSettleForm((f) => ({ ...f, periodStart: e.target.value }))} /></Field>
                    <Field label="Period end"><Input type="date" value={settleForm.periodEnd} onChange={(e) => setSettleForm((f) => ({ ...f, periodEnd: e.target.value }))} /></Field>
                    <Field label="Settled amount (₹)" hint="Leave empty to record as pending." className="col-span-2"><Input type="number" min={0} step="0.01" value={settleForm.settledAmount} onChange={(e) => setSettleForm((f) => ({ ...f, settledAmount: e.target.value }))} placeholder="e.g. 12450" /></Field>
                  </div>
                  <Field label="Notes"><Input value={settleForm.notes} onChange={(e) => setSettleForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Optional" /></Field>
                  <Button loading={busy === "settle"} onClick={submitSettlement} icon={<Scale className="h-4 w-4" />}>Record settlement</Button>
                </SectionCard>
              </div>

              <SectionCard title="Settlement records" bodyClassName="p-0 sm:p-0">
                {(recon.settlements ?? []).length === 0 ? <EmptyState title="No settlements recorded yet" description="Record a bank deposit or gateway settlement to reconcile it against system totals." /> : (
                  <TableWrap>
                    <thead className="bg-canvas"><tr><Th>Provider</Th><Th>Settlement ref</Th><Th>Period</Th><Th className="text-right">System</Th><Th className="text-right">Settled</Th><Th className="text-right">Txn</Th><Th>Status</Th><Th>Recorded</Th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {recon.settlements.map((s: any) => (
                        <tr key={s.id}>
                          <Td className="font-medium text-ink-900">{s.provider}</Td><Td>{s.settlement_ref}</Td>
                          <Td className="text-xs text-muted">{fmtDateTime(s.period_start)} – {fmtDateTime(s.period_end)}</Td>
                          <Td className="text-right">{inr(s.system_amount_paise)}</Td><Td className="text-right">{inr(s.settled_amount_paise)}</Td><Td className="text-right">{s.transaction_count}</Td>
                          <Td><Badge tone={toneForStatus(s.status)} dot>{humanize(s.status)}</Badge></Td>
                          <Td className="text-xs text-muted">{fmtDateTime(s.created_at)}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                )}
              </SectionCard>

              {(recon.refunds ?? []).length > 0 && (
                <SectionCard title="Refunds by mode" subtitle="Processed refunds in this period" bodyClassName="p-4">
                  <div className="flex flex-wrap gap-3">
                    {recon.refunds.map((r: any) => (
                      <div key={r.mode} className="flex items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2 text-xs">
                        <RotateCcw className="h-3.5 w-3.5 text-red-500" /> <span className="font-medium text-ink-700">{r.mode === "SANDBOX" ? "Sandbox (simulated)" : "Counter"}</span>
                        <span className="text-muted">· {r.count} refund{r.count === 1 ? "" : "s"}</span><span className="font-semibold text-ink-900">{inr(r.amount_paise)}</span>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}
            </>
          )}
          {!recon && reconLoading && <LoadingBlock />}
        </>
      )}

      {/* Payment detail modal */}
      <Modal
        open={!!detailId}
        onClose={() => { setDetailId(null); setDetail(null); }}
        title={detail ? `Payment ${detail.payment_number}` : "Payment"}
        subtitle={detail ? `Invoice ${detail.invoice_number} · ${fmtDateTime(detail.created_at)}` : undefined}
        size="lg"
        footer={
          detail ? (
            <>
              {detail.status === "PENDING" && detail.mode === "SANDBOX" && can("payments.create") && (
                <>
                  <Button loading={busy === "sim-" + detail.id + "SUCCESS"} onClick={() => simulate(detail.id, "SUCCESS")}>Simulate success</Button>
                  <Button variant="secondary" className="text-red-700" loading={busy === "sim-" + detail.id + "FAILURE"} onClick={() => simulate(detail.id, "FAILURE")}>Simulate failure</Button>
                </>
              )}
              {can("payments.refund") && ["SUCCESS", "PARTIALLY_REFUNDED"].includes(detail.status) && (detail.available_refund_paise ?? 0) > 0 && (
                <Button variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => openRefund(detail)}>Request refund</Button>
              )}
              {can("payments.refund") && detail.status === "REFUNDED" && (
                <Button variant="secondary" disabled icon={<RotateCcw className="h-3.5 w-3.5" />}>Fully refunded</Button>
              )}
              <Link to={`/invoices/${detail.invoice_id}`} onClick={() => setDetailId(null)}><Button variant="ghost">Open invoice</Button></Link>
            </>
          ) : undefined
        }
      >
        {detailLoading && <LoadingBlock />}
        {detail && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-[10px] border border-line bg-canvas p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Original payment</p><p className="mt-1 text-lg font-semibold text-ink-900">{inr(detail.amount_paise)}</p></div>
              <div className="rounded-[10px] border border-line bg-canvas p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Total refunded</p><p className="mt-1 text-lg font-semibold text-ink-900">{inr(detail.refunded_paise ?? 0)}</p></div>
              <div className="rounded-[10px] border border-line bg-canvas p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Remaining refundable</p><p className="mt-1 text-lg font-semibold text-ink-900">{["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(detail.status) ? inr(detail.refundable_paise ?? 0) : "-"}</p></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-[10px] border border-line bg-canvas p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Status</p><div className="mt-1.5"><Badge tone={toneForStatus(detail.status)} dot>{humanize(detail.status)}</Badge></div></div>
              <div className="rounded-[10px] border border-line bg-canvas p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Mode</p><div className="mt-1.5"><ModeBadge mode={detail.mode} /></div></div>
            </div>
            {(detail.pending_refund_paise ?? 0) > 0 && (
              <InfoNote tone="warning">Refunds pending approval: <strong>{inr(detail.pending_refund_paise)}</strong>. Available to request now: <strong>{inr(detail.available_refund_paise ?? 0)}</strong>.</InfoNote>
            )}
            {(detail.mode === "SANDBOX" || detail.status === "PENDING") && (
              <InfoNote tone="warning"><strong>Simulated transaction.</strong> This payment was created by the sandbox simulator. It is not verified by any payment provider and no real money moved. Only a manual simulation (or a verified live webhook for LIVE payments) can change its status.</InfoNote>
            )}
            {detail.failure_reason && <InfoNote tone="warning"><strong>Failure reason:</strong> {detail.failure_reason}</InfoNote>}
            <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <div className="flex justify-between border-b border-line py-1.5"><span className="text-muted">Invoice</span><span className="font-medium text-ink-900">{detail.invoice_number}</span></div>
              <div className="flex justify-between border-b border-line py-1.5"><span className="text-muted">Method</span><span className="font-medium text-ink-900">{METHOD_LABEL[detail.method] ?? detail.method}</span></div>
              <div className="flex justify-between border-b border-line py-1.5"><span className="text-muted">Provider</span><span className="font-medium text-ink-900">{detail.provider}</span></div>
              <div className="flex justify-between border-b border-line py-1.5"><span className="text-muted">Reference</span><span className="font-medium text-ink-900">{detail.reference || "-"}</span></div>
              <div className="flex justify-between border-b border-line py-1.5"><span className="text-muted">Gateway order ID</span><span className="font-mono text-xs text-ink-800">{detail.gateway_order_id || "-"}</span></div>
              <div className="flex justify-between border-b border-line py-1.5"><span className="text-muted">Gateway payment ID</span><span className="font-mono text-xs text-ink-800">{detail.gateway_payment_id || "-"}</span></div>
              <div className="flex justify-between border-b border-line py-1.5"><span className="text-muted">Idempotency key</span><span className="max-w-[160px] truncate font-mono text-xs text-ink-800" title={detail.idempotency_key ?? ""}>{detail.idempotency_key || "-"}</span></div>
              <div className="flex justify-between border-b border-line py-1.5"><span className="text-muted">Recorded</span><span className="font-medium text-ink-900">{fmtDateTime(detail.created_at)}</span></div>
            </div>

            <div>
              <h4 className="mb-1.5 text-sm font-semibold text-ink-900">Attempts</h4>
              {(detail.attempts ?? []).length === 0 ? <p className="text-xs text-muted">No attempts recorded.</p> : (
                <TableWrap className="rounded-[10px] border border-line">
                  <thead className="bg-canvas"><tr><Th>Time</Th><Th>Provider</Th><Th>Status</Th><Th>Error</Th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {detail.attempts.map((a: any) => (
                      <tr key={a.id}><Td className="text-xs text-muted">{fmtDateTime(a.created_at)}</Td><Td className="text-xs">{a.provider}</Td><Td><Badge tone={toneForStatus(a.status)}>{humanize(a.status)}</Badge></Td><Td className="text-xs text-muted">{a.error ?? "-"}</Td></tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </div>

            <div>
              <h4 className="mb-1.5 text-sm font-semibold text-ink-900">Refunds on this payment</h4>
              {(detail.refunds ?? []).length === 0 ? <p className="text-xs text-muted">No refunds.</p> : (
                <ul className="divide-y divide-line rounded-[10px] border border-line">
                  {detail.refunds.map((r: any) => (
                    <li key={r.id} className="flex items-start justify-between gap-2 px-3 py-2.5 text-xs">
                      <div><p className="font-medium text-ink-800">{r.refund_number} · {inr(r.amount_paise)}</p><p className="text-muted">{r.reason}</p>{r.failure_reason && <p className="text-red-600">{r.failure_reason}</p>}<p className="text-[10px] text-muted">{fmtDateTime(r.created_at)} · {r.mode === "SANDBOX" ? "simulated" : "counter"}</p></div>
                      <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Refund request modal */}
      <Modal
        open={!!refundFor}
        onClose={closeRefund}
        title="Request refund"
        subtitle={refundFor ? `${refundFor.payment_number}${refundFor.mode === "SANDBOX" ? " · sandbox (simulated)" : ""}` : undefined}
        size="sm"
        footer={<><Button variant="secondary" onClick={closeRefund}>Close</Button><Button variant="danger" loading={busy === "refund"} disabled={!refundFor || refundFor.available <= 0} onClick={submitRefund}>{can("payments.refund.approve") ? "Process refund" : "Send for approval"}</Button></>}
      >
        {refundFor && (
          <div className="space-y-3">
            <div className="rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-xs">
              <div className="flex justify-between"><span className="text-muted">Original payment</span><span className="font-medium text-ink-900">{inr(refundFor.amount_paise)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-muted">Total refunded</span><span className="font-medium text-ink-900">{inr(refundFor.refunded)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-muted">Remaining refundable</span><span className="font-semibold text-ink-900">{inr(refundFor.refundable)}</span></div>
              {refundFor.pending > 0 && <div className="mt-1 flex justify-between"><span className="text-muted">Pending approval</span><span className="font-medium text-amber-700">{inr(refundFor.pending)}</span></div>}
              <div className="mt-1 flex justify-between border-t border-line pt-1"><span className="text-muted">Available now</span><span className="font-semibold text-ink-900">{inr(refundFor.available)}</span></div>
            </div>
            {refundError && <div role="alert" className="rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{refundError}</div>}
            <Field label="Refund amount (₹)" required hint={`Up to ${inr(refundFor.available)}`}><Input type="number" min={0.01} step="0.01" max={refundFor.available / 100} value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} /></Field>
            <Field label="Reason" required><Textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="e.g. Order cancelled after payment" /></Field>
            <InfoNote>{can("payments.refund.approve") ? "You can approve refunds, so this is processed immediately: a credit note, stock reversal and audit entry are created." : "A manager must approve this refund before it is processed. You can track it under Refunds."}</InfoNote>
          </div>
        )}
      </Modal>

      {/* Reject refund modal */}
      <Modal
        open={!!rejectRefund}
        onClose={() => { setRejectRefund(null); setRejectReason(""); }}
        title="Reject refund request"
        subtitle={rejectRefund ? `${rejectRefund.refund_number} · ${inr(rejectRefund.amount_paise)}` : undefined}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => { setRejectRefund(null); setRejectReason(""); }}>Cancel</Button><Button variant="danger" loading={busy === "ref-" + rejectRefund?.id} onClick={() => { if (rejectReason.trim().length < 2) return toast.warning("Enter a reason."); if (rejectRefund) decideRefund(rejectRefund.id, "reject", rejectReason.trim()); }}>Reject refund</Button></>}
      >
        <Field label="Reason" required><Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. No proof of complaint" /></Field>
      </Modal>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Ban, CheckCircle2, CreditCard, Printer, RotateCcw, ShieldAlert, Zap } from "lucide-react";
import { ApiError, errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { bpsLabel, fmtDateTime, humanize, inr, paiseToRupeeString, rupeesToPaise } from "../lib/format";
import {
  Badge, Button, Card, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, ModeBadge, SectionCard, Select, Textarea, cx, toneForStatus,
} from "../components/ui";
import ThermalPrintModal from "../components/ThermalPrintModal";

const METHOD_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };

function uuid(): string {
  try { return crypto.randomUUID(); } catch { return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
}

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [printOpen, setPrintOpen] = useState(searchParams.get("receipt") === "1");
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [method, setMethod] = useState("CASH");
  const [providerKind, setProviderKind] = useState<"COUNTER" | "SANDBOX">("COUNTER");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [idemKey, setIdemKey] = useState(uuid());

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [refundPayment, setRefundPayment] = useState<any | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundIdemKey, setRefundIdemKey] = useState(uuid());
  const [refundError, setRefundError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await get(`/api/invoices/${id}`);
      setInvoice(res.invoice);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (searchParams.get("receipt") === "1" && invoice) {
      setPrintOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("receipt");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, invoice, setSearchParams]);
  useEffect(() => {
    if (invoice) setAmount((a) => a || paiseToRupeeString(invoice.summary.due));
  }, [invoice]);

  const taxRows = useMemo(() => {
    if (!invoice) return [];
    const map = new Map<number, { rate: number; taxable: number; tax: number }>();
    for (const it of invoice.items) {
      const k = Number(it.tax_rate_bps ?? 0);
      const cur = map.get(k) ?? { rate: k, taxable: 0, tax: 0 };
      cur.taxable += it.line_total_paise;
      cur.tax += it.tax_paise;
      map.set(k, cur);
    }
    return [...map.values()].sort((a, b) => a.rate - b.rate);
  }, [invoice]);

  const refundedByPayment = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of invoice?.refunds ?? []) {
      if (r.status === "PROCESSED") map[r.payment_id] = (map[r.payment_id] ?? 0) + r.amount_paise;
    }
    return map;
  }, [invoice]);

  const pendingRefundByPayment = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of invoice?.refunds ?? []) {
      if (r.status === "PENDING") map[r.payment_id] = (map[r.payment_id] ?? 0) + r.amount_paise;
    }
    return map;
  }, [invoice]);

  if (loading && !invoice) return <LoadingBlock label="Loading invoice…" />;
  if (error && !invoice) return <div className="space-y-4"><Link to="/invoices" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink-800"><ArrowLeft className="h-3.5 w-3.5" /> Back to invoices</Link><ErrorBanner message={error} onRetry={() => load()} /></div>;
  if (!invoice) return null;

  const summary = invoice.summary ?? { paid: invoice.paid_paise, due: Math.max(0, invoice.total_paise - invoice.paid_paise), refunded: invoice.refunded_paise };
  const invoiceRefundable = (invoice.payments ?? []).reduce((s: number, p: any) => s + (p.refundable_paise ?? Math.max(0, p.amount_paise - (refundedByPayment[p.id] ?? 0))), 0);
  const isCancelled = invoice.status === "CANCELLED";
  const canPay = can("payments.create") && !isCancelled && summary.due > 0 && ["FINALIZED", "PARTIALLY_PAID"].includes(invoice.status);
  const pendingDiscounts = (invoice.discounts ?? []).filter((d: any) => d.status === "PENDING");
  const pendingSandbox = (invoice.payments ?? []).filter((p: any) => p.status === "PENDING" && p.mode === "SANDBOX");
  const grossBeforeDiscount = invoice.subtotal_paise + invoice.discount_paise;

  const recordPayment = async () => {
    const paise = rupeesToPaise(amount);
    if (!Number.isFinite(paise) || paise <= 0) return toast.warning("Enter a payment amount greater than zero.");
    if (paise > summary.due) return toast.warning(`Amount cannot be more than the balance due (${inr(summary.due)}).`);
    const provider = method === "CASH" ? "COUNTER" : providerKind;
    if (provider === "COUNTER" && !reference.trim() && method !== "CASH") {
      // Reference is optional but recommended for UPI/card at the counter.
    }
    setBusy("pay");
    try {
      const res = await post(`/api/invoices/${invoice.id}/payments`, {
        method, amountPaise: paise, provider, reference: reference.trim() || undefined, idempotencyKey: idemKey,
      });
      if (res.payment.mode === "SANDBOX") {
        toast.info("Sandbox payment created as PENDING. Use “Simulate success” to complete it - no real money moves.");
      } else {
        toast.success(`Payment ${res.payment.payment_number} recorded${res.duplicate ? " (duplicate request ignored)" : ""}`);
      }
      setReference("");
      setIdemKey(uuid());
      setAmount("");
      await load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const simulate = async (paymentId: string, outcome: "SUCCESS" | "FAILURE") => {
    setBusy("sim-" + paymentId + outcome);
    try {
      await post(`/api/payments/${paymentId}/simulate`, { outcome });
      toast[outcome === "SUCCESS" ? "success" : "warning"](outcome === "SUCCESS" ? "Simulated payment marked SUCCESS" : "Simulated payment marked FAILED");
      await load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmCancel = async () => {
    if (cancelReason.trim().length < 3) return toast.warning("Enter a reason (at least 3 characters).");
    setBusy("cancel");
    try {
      await post(`/api/invoices/${invoice.id}/cancel`, { reason: cancelReason.trim() });
      toast.success("Invoice cancelled. A credit note and audit entry were created.");
      setCancelOpen(false);
      setCancelReason("");
      await load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const openRefund = (p: any) => {
    const refunded = p.refunded_paise ?? refundedByPayment[p.id] ?? 0;
    const pending = p.pending_refund_paise ?? pendingRefundByPayment[p.id] ?? 0;
    const refundable = Math.max(0, p.amount_paise - refunded);
    const available = Math.max(0, refundable - pending);
    setRefundPayment({ ...p, refunded, pending, refundable, available });
    setRefundAmount(paiseToRupeeString(available));
    setRefundReason("");
    setRefundIdemKey(uuid());
    setRefundError(null);
  };

  const closeRefund = () => {
    setRefundPayment(null);
    setRefundError(null);
  };

  const submitRefund = async () => {
    if (!refundPayment) return;
    const paise = rupeesToPaise(refundAmount);
    if (!Number.isFinite(paise) || paise <= 0) return toast.warning("Enter a refund amount greater than zero.");
    if (paise > refundPayment.available) return toast.warning(`Refund cannot be more than ${inr(refundPayment.available)}.`);
    if (refundReason.trim().length < 3) return toast.warning("Enter a refund reason.");
    setBusy("refund");
    setRefundError(null);
    try {
      const res = await post(`/api/payments/${refundPayment.id}/refunds`, { amountPaise: paise, reason: refundReason.trim(), idempotencyKey: refundIdemKey });
      if (res.refund.status === "PROCESSED") toast.success(`Refund ${res.refund.refund_number} processed. Credit note created.`);
      else if (res.refund.status === "FAILED") toast.error(`Refund ${res.refund.refund_number} failed: ${res.refund.failure_reason ?? "No money was refunded."}`);
      else toast.info(`Refund request ${res.refund.refund_number} sent for manager approval.`);
      setRefundPayment(null);
      setRefundError(null);
      await load(true);
    } catch (e) {
      const msg = errorMessage(e);
      setRefundError(msg);
      toast.error(msg);
      if (e instanceof ApiError && e.code === "REFUND_FAILED") {
        // The failed refund was recorded without moving money. The next attempt needs a new key.
        setRefundPayment(null);
        await load(true);
      }
    } finally {
      setBusy(null);
    }
  };

  const decideDiscount = async (discountId: string, action: "approve" | "reject") => {
    setBusy("disc-" + discountId);
    try {
      await post(`/api/discounts/${discountId}/${action}`, {});
      toast.success(action === "approve" ? "Discount approved - invoice recalculated" : "Discount rejected - invoice stays at full price");
      await load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const profile = invoice.profile ?? {};
  const branch = invoice.branch ?? {};

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Link to="/invoices" className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink-600 hover:bg-canvas"><ArrowLeft className="h-3.5 w-3.5" /> Invoices</Link>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-ink-900">Invoice {invoice.invoice_number}</h1>
            <p className="text-xs text-muted">{fmtDateTime(invoice.created_at)} · {branch.name}</p>
          </div>
          <Badge tone={toneForStatus(invoice.status)} dot>{humanize(invoice.status)}</Badge>
          {invoice.refund_status === "REFUNDED" && <Badge tone="red" dot>Fully refunded</Badge>}
          {invoice.refund_status === "PARTIALLY_REFUNDED" && <Badge tone="amber" dot>Partially refunded</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={<Printer className="h-3.5 w-3.5" />} onClick={() => setPrintOpen(true)}>Print receipt</Button>
          {can("billing.cancel") && !isCancelled && invoice.status !== "PAID" && (
            <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" icon={<Ban className="h-3.5 w-3.5" />} onClick={() => setCancelOpen(true)}>Cancel invoice</Button>
          )}
          {can("billing.cancel") && !isCancelled && invoice.status === "PAID" && summary.refunded === 0 && (
            <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" icon={<Ban className="h-3.5 w-3.5" />} onClick={() => setCancelOpen(true)}>Cancel invoice</Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* ---------- Printable invoice ---------- */}
        <div className="min-w-0">
          <Card className="print-area mx-auto max-w-3xl overflow-hidden">
            {isCancelled && (
              <div className="border-b border-red-200 bg-red-50 px-6 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-red-700">
                Cancelled invoice{cancelReasonText(invoice) ? ` · ${cancelReasonText(invoice)}` : ""}
              </div>
            )}
            <div className="px-5 py-6 sm:px-8">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <img src="/logo.svg" alt="" className="h-8 w-8 rounded-lg" />
                    <span className="text-lg font-bold tracking-tight text-ink-900">{profile.trade_name || profile.legal_name || branch.name}</span>
                  </div>
                  <p className="mt-2 max-w-xs text-xs leading-relaxed text-ink-600">
                    {[profile.address_line1, profile.address_line2, profile.city, profile.state, profile.pincode].filter(Boolean).join(", ")}
                  </p>
                  <p className="mt-1 text-xs text-ink-600">
                    {profile.phone ? `Phone: ${profile.phone}` : ""}{profile.email ? ` · ${profile.email}` : ""}
                  </p>
                  {profile.gstin && <p className="mt-1 text-xs font-medium text-ink-700">GSTIN: {profile.gstin}</p>}
                  {profile.pan && <p className="text-xs text-ink-600">PAN: {profile.pan}</p>}
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">Tax Invoice</p>
                  <p className="mt-1 text-xl font-bold tracking-tight text-ink-900">{invoice.invoice_number}</p>
                  <p className="mt-1 text-xs text-ink-600">Date: {fmtDateTime(invoice.finalized_at ?? invoice.created_at)}</p>
                  <p className="text-xs text-ink-600">Branch: {branch.name}{branch.code ? ` (${branch.code})` : ""}</p>
                  {branch.gstin && branch.gstin !== profile.gstin && <p className="text-xs text-ink-600">Branch GSTIN: {branch.gstin}</p>}
                </div>
              </div>

              <div className="grid gap-4 border-b border-line py-4 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Billed to</p>
                  <p className="mt-1 text-sm font-semibold text-ink-900">{invoice.customer_name || "Walk-in customer"}</p>
                  {invoice.customer_phone && <p className="text-xs text-ink-600">{invoice.customer_phone}</p>}
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Order details</p>
                  <p className="mt-1 text-xs text-ink-700">
                    {invoice.order?.table_number ? `Table ${invoice.order.table_number} · ` : ""}{invoice.order?.order_number ?? "Direct bill"}
                    {invoice.order?.guest_count ? ` · ${invoice.order.guest_count} guests` : ""}
                  </p>
                  <p className="text-xs text-ink-600">Served by: {invoice.order?.waiter_name ?? "-"}</p>
                </div>
              </div>

              <div className="overflow-x-auto py-4">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-300 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">Item</th>
                      <th className="py-2 pr-2 text-right">Qty</th>
                      <th className="py-2 pr-2 text-right">Rate</th>
                      <th className="py-2 pr-2 text-right">Taxable</th>
                      <th className="py-2 pr-2 text-right">GST</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((it: any, idx: number) => (
                      <tr key={it.id} className="border-b border-line align-top">
                        <td className="py-2 pr-2 text-xs text-muted">{idx + 1}</td>
                        <td className="py-2 pr-2">
                          <span className="font-medium text-ink-800">{it.name}</span>
                          {Array.isArray(it.modifiers) && it.modifiers.length > 0 && (
                            <span className="block text-[11px] text-ink-600">{it.modifiers.map((m: any) => (typeof m === "string" ? m : m.name)).filter(Boolean).join(" · ")}</span>
                          )}
                          {it.notes && <span className="block text-[11px] italic text-muted">{it.notes}</span>}
                          {it.hsn && <span className="block text-[10px] text-muted">HSN {it.hsn}</span>}
                        </td>
                        <td className="py-2 pr-2 text-right text-ink-700">{it.quantity}</td>
                        <td className="py-2 pr-2 text-right text-ink-700">{inr(it.unit_price_paise + (it.modifier_total_paise ?? 0) / (it.quantity || 1))}</td>
                        <td className="py-2 pr-2 text-right text-ink-700">{inr(it.line_total_paise)}</td>
                        <td className="py-2 pr-2 text-right text-xs text-ink-600">{bpsLabel(it.tax_rate_bps)}<br />{inr(it.tax_paise)}</td>
                        <td className="py-2 text-right font-medium text-ink-900">{inr(it.line_total_paise + it.tax_paise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-5 border-t border-line pt-4 sm:flex-row sm:justify-between">
                <div className="min-w-0 flex-1 text-[11px] leading-relaxed text-muted">
                  {invoice.notes && <p className="mb-1 text-ink-600"><span className="font-semibold text-ink-700">Note:</span> {invoice.notes}</p>}
                  {invoice.discount_reason && <p className="mb-1 text-ink-600"><span className="font-semibold text-ink-700">Discount reason:</span> {invoice.discount_reason}</p>}
                  <p className="mt-2 space-x-1">
                    {taxRows.map((t) => (
                      <span key={t.rate} className="inline-block rounded bg-canvas px-1.5 py-0.5 text-[10px] text-ink-600">{bpsLabel(t.rate)} on {inr(t.taxable)} = {inr(t.tax)}</span>
                    ))}
                  </p>
                </div>
                <div className="w-full shrink-0 space-y-1.5 text-sm sm:w-72">
                  <div className="flex justify-between text-ink-600"><span>Gross value</span><span>{inr(grossBeforeDiscount)}</span></div>
                  {invoice.discount_paise > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>−{inr(invoice.discount_paise)}</span></div>}
                  <div className="flex justify-between text-ink-600"><span>Taxable value</span><span>{inr(invoice.subtotal_paise)}</span></div>
                  {taxRows.map((t) => (
                    <div key={t.rate} className="flex justify-between text-ink-600"><span>GST {bpsLabel(t.rate)}</span><span>{inr(t.tax)}</span></div>
                  ))}
                  {invoice.service_charge_paise > 0 && <div className="flex justify-between text-ink-600"><span>Service charge</span><span>{inr(invoice.service_charge_paise)}</span></div>}
                  {invoice.round_off_paise !== 0 && <div className="flex justify-between text-muted"><span>Round off</span><span>{invoice.round_off_paise > 0 ? "+" : "−"}{inr(Math.abs(invoice.round_off_paise))}</span></div>}
                  <div className="flex justify-between border-t-2 border-ink-900 pt-2 text-base font-bold text-ink-900"><span>Grand total</span><span>{inr(invoice.total_paise)}</span></div>
                  <div className="flex justify-between text-xs text-ink-600"><span>Paid</span><span>{inr(summary.paid)}</span></div>
                  {summary.refunded > 0 && <div className="flex justify-between text-xs text-red-700"><span>Refunded</span><span>−{inr(summary.refunded)}</span></div>}
                  {!isCancelled && summary.due > 0 && <div className="flex justify-between rounded-lg bg-amber-50 px-2 py-1 text-sm font-semibold text-amber-900"><span>Balance due</span><span>{inr(summary.due)}</span></div>}
                  {!isCancelled && summary.due === 0 && <div className="flex justify-between rounded-lg bg-emerald-50 px-2 py-1 text-sm font-semibold text-emerald-800"><span>Balance due</span><span>{inr(0)}</span></div>}
                </div>
              </div>

              {(invoice.payments ?? []).length > 0 && (
                <div className="mt-6 border-t border-line pt-4">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted">Payments</p>
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-muted"><th className="py-1 pr-2">Receipt</th><th className="py-1 pr-2">Method</th><th className="py-1 pr-2">Mode</th><th className="py-1 pr-2">Reference</th><th className="py-1 pr-2">Date</th><th className="py-1 text-right">Amount</th></tr></thead>
                    <tbody>
                      {invoice.payments.map((p: any) => (
                        <tr key={p.id} className="border-t border-line text-ink-700">
                          <td className="py-1.5 pr-2 font-medium">{p.payment_number}</td>
                          <td className="py-1.5 pr-2">{METHOD_LABEL[p.method] ?? p.method}</td>
                          <td className="py-1.5 pr-2">{p.mode === "SANDBOX" ? "Sandbox (simulated)" : "Counter"}</td>
                          <td className="py-1.5 pr-2">{p.reference || p.gateway_payment_id || "-"}</td>
                          <td className="py-1.5 pr-2">{fmtDateTime(p.created_at)}</td>
                          <td className="py-1.5 text-right font-medium">{inr(p.amount_paise)} <span className="text-[10px] text-muted">({humanize(p.status)})</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {(invoice.credit_notes ?? []).length > 0 && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted">Credit notes</p>
                  <ul className="space-y-1 text-xs text-ink-700">
                    {invoice.credit_notes.map((cn: any) => (
                      <li key={cn.id} className="flex flex-wrap justify-between gap-2"><span><span className="font-medium">{cn.note_number}</span> · {cn.kind === "CANCELLATION" ? "Cancellation" : "Refund"} · {cn.reason ?? ""}</span><span className="font-semibold">{inr(cn.amount_paise)}</span></li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="mt-7 border-t border-line pt-4 text-center text-[11px] text-muted">
                This is a computer-generated invoice. {profile.loyalty_enabled ? "Loyalty points are credited on full payment. " : ""}Thank you for dining with us!
              </p>
            </div>
          </Card>
        </div>

        {/* ---------- Actions / payments panel ---------- */}
        <aside className="no-print space-y-4">
          {isCancelled && (
            <InfoNote tone="warning"><strong>Cancelled invoice.</strong> It is kept for audit. {invoice.credit_notes?.length ? `Credit note ${invoice.credit_notes[0].note_number} records the reversal.` : ""}</InfoNote>
          )}

          {pendingDiscounts.length > 0 && (
            <SectionCard title="Discount approval" subtitle="The invoice stays at full price until approved" bodyClassName="p-4 space-y-3">
              {pendingDiscounts.map((d: any) => (
                <div key={d.id} className="rounded-[10px] border border-amber-200 bg-amber-50/70 p-3">
                  <p className="text-sm font-medium text-ink-800">{d.type === "PERCENT" ? `${d.value / 100}%` : inr(d.value)} discount · {d.reason || "No reason"}</p>
                  <p className="mt-0.5 text-[11px] text-muted">Requested by {d.requested_by_name ?? "-"} · {fmtDateTime(d.created_at)}</p>
                  {can("billing.discount.approve") ? (
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" loading={busy === "disc-" + d.id} onClick={() => decideDiscount(d.id, "approve")}>Approve</Button>
                      <Button size="sm" variant="secondary" loading={busy === "disc-" + d.id} onClick={() => decideDiscount(d.id, "reject")}>Reject</Button>
                    </div>
                  ) : (
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-800"><ShieldAlert className="h-3.5 w-3.5" /> A manager must approve this discount.</p>
                  )}
                </div>
              ))}
            </SectionCard>
          )}

          {canPay && (
            <SectionCard title="Record payment" subtitle={`Balance due ${inr(summary.due)}`} bodyClassName="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Amount (₹)" required><Input type="number" min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" /></Field>
                <Field label="Method">
                  <Select value={method} onChange={(e) => { setMethod(e.target.value); if (e.target.value === "CASH") setProviderKind("COUNTER"); }}>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Card</option>
                    <option value="OTHER">Other</option>
                  </Select>
                </Field>
              </div>
              {method !== "CASH" && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setProviderKind("COUNTER")} className={cx("rounded-[10px] border p-2.5 text-left text-xs", providerKind === "COUNTER" ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500/30" : "border-line hover:border-line-strong")}>
                    <span className="flex items-center gap-1.5 font-semibold text-ink-800"><CreditCard className="h-3.5 w-3.5" /> Collected at counter</span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted">Customer already paid by {METHOD_LABEL[method]}. Recorded immediately.</span>
                  </button>
                  <button type="button" onClick={() => setProviderKind("SANDBOX")} className={cx("rounded-[10px] border p-2.5 text-left text-xs", providerKind === "SANDBOX" ? "border-violet-500 bg-violet-50 ring-1 ring-violet-500/30" : "border-line hover:border-line-strong")}>
                    <span className="flex items-center gap-1.5 font-semibold text-ink-800"><Zap className="h-3.5 w-3.5" /> Simulated gateway</span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted">Creates a PENDING sandbox payment. No real money moves.</span>
                  </button>
                </div>
              )}
              <Field label={method === "CASH" ? "Note (optional)" : "Reference (UPI UTR / card last 4 / approval code)"}>
                <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder={method === "CASH" ? "e.g. counter 1" : "e.g. 4029xxxxxx"} maxLength={120} />
              </Field>
              {providerKind === "SANDBOX" && method !== "CASH" && (
                <InfoNote tone="warning"><strong>Sandbox mode.</strong> The payment stays PENDING until you simulate a success or failure below. Not verified by any payment provider.</InfoNote>
              )}
              <Button block loading={busy === "pay"} onClick={recordPayment} icon={<CheckCircle2 className="h-4 w-4" />}>
                {method === "CASH" || providerKind === "COUNTER" ? "Record payment" : "Start sandbox payment"}
              </Button>
              {summary.due > 0 && <button onClick={() => setAmount(paiseToRupeeString(summary.due))} className="w-full text-center text-[11px] font-medium text-muted hover:text-ink-800">Use full balance due ({inr(summary.due)})</button>}
            </SectionCard>
          )}

          {!isCancelled && summary.due === 0 && invoice.refund_status === "REFUNDED" && (
            <div className="flex items-center gap-2.5 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
              <RotateCcw className="h-5 w-5 shrink-0" /> Fully refunded · {inr(summary.refunded)} returned
            </div>
          )}
          {!isCancelled && summary.due === 0 && invoice.refund_status !== "REFUNDED" && (
            <div className="flex items-center gap-2.5 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0" /> Paid in full{summary.refunded > 0 ? ` · ${inr(summary.refunded)} refunded · ${inr(invoiceRefundable)} remaining refundable` : ""}
            </div>
          )}

          {pendingSandbox.length > 0 && (
            <SectionCard title="Pending simulated payments" subtitle="Mark the sandbox result to complete them" bodyClassName="p-4 space-y-2.5">
              {pendingSandbox.map((p: any) => (
                <div key={p.id} className="rounded-[10px] border border-violet-200 bg-violet-50/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink-900">{inr(p.amount_paise)} · {METHOD_LABEL[p.method] ?? p.method}</span>
                    <ModeBadge mode={p.mode} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">{p.payment_number} · {fmtDateTime(p.created_at)}{p.gateway_order_id ? ` · ${p.gateway_order_id}` : ""}</p>
                  {can("payments.create") && (
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" loading={busy === "sim-" + p.id + "SUCCESS"} onClick={() => simulate(p.id, "SUCCESS")}>Simulate success</Button>
                      <Button size="sm" variant="secondary" className="text-red-700" loading={busy === "sim-" + p.id + "FAILURE"} onClick={() => simulate(p.id, "FAILURE")}>Simulate failure</Button>
                    </div>
                  )}
                </div>
              ))}
            </SectionCard>
          )}

          <SectionCard title="Payments on this invoice" bodyClassName="p-0 sm:p-0">
            {(invoice.payments ?? []).length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-muted">No payments recorded yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {invoice.payments.map((p: any) => {
                  const refunded = p.refunded_paise ?? refundedByPayment[p.id] ?? 0;
                  const pendingRefund = p.pending_refund_paise ?? pendingRefundByPayment[p.id] ?? 0;
                  const refundable = Math.max(0, p.amount_paise - refunded);
                  const available = Math.max(0, refundable - pendingRefund);
                  const refundableState = ["SUCCESS", "PARTIALLY_REFUNDED"].includes(p.status) && !isCancelled;
                  const refundTracked = ["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status) && !isCancelled;
                  const canRefund = can("payments.refund") && refundableState && refundable > 0 && available > 0;
                  return (
                    <li key={p.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink-800">{inr(p.amount_paise)} <span className="text-xs font-normal text-muted">· {METHOD_LABEL[p.method] ?? p.method}</span></p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">{p.payment_number} <ModeBadge mode={p.mode} /> {p.provider !== "SANDBOX" && p.provider !== "COUNTER" ? <Badge tone="slate">{p.provider}</Badge> : null}</p>
                          <p className="text-[10px] text-muted">{fmtDateTime(p.created_at)}{p.reference ? ` · ${p.reference}` : ""}</p>
                          <p className="text-[10px] text-ink-600">Original payment {inr(p.amount_paise)} · Refunded {inr(refunded)}</p>
                          {refundTracked && <p className="text-[10px] font-medium text-ink-700">Remaining refundable {inr(refundable)}</p>}
                          {pendingRefund > 0 && <p className="text-[10px] text-amber-700">Pending approval {inr(pendingRefund)} · available now {inr(available)}</p>}
                        </div>
                        <Badge tone={toneForStatus(p.status)} dot>{humanize(p.status)}</Badge>
                      </div>
                      {canRefund && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button size="sm" variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => openRefund(p)}>Refund{refunded > 0 ? " remaining" : ""}</Button>
                        </div>
                      )}
                      {can("payments.refund") && refundTracked && refundable === 0 && (
                        <div className="mt-2"><Button size="sm" variant="secondary" disabled icon={<RotateCcw className="h-3.5 w-3.5" />}>Fully refunded</Button></div>
                      )}
                      {can("payments.refund") && refundableState && refundable > 0 && available === 0 && (
                        <div className="mt-2"><Button size="sm" variant="secondary" disabled icon={<RotateCcw className="h-3.5 w-3.5" />}>Refund pending approval</Button></div>
                      )}
                      {p.status === "FAILED" && p.failure_reason && <p className="mt-1 text-[11px] text-red-600">{p.failure_reason}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>

          {(invoice.refunds ?? []).length > 0 && (
            <SectionCard title="Refunds" bodyClassName="p-0 sm:p-0">
              <ul className="divide-y divide-line">
                {invoice.refunds.map((r: any) => (
                  <li key={r.id} className="flex items-start justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-ink-800">{r.refund_number} · {inr(r.amount_paise)}</p>
                      <p className="text-[10px] text-muted">{r.reason}</p>
                      <p className="text-[10px] text-muted">{fmtDateTime(r.created_at)}{r.processed_at ? ` · processed ${fmtDateTime(r.processed_at)}` : ""} · {r.mode === "SANDBOX" ? "sandbox (simulated)" : "counter"}</p>
                    </div>
                    <Badge tone={toneForStatus(r.status)}>{humanize(r.status)}</Badge>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}

          <InfoNote>
            Stock for this invoice's recipes is deducted when the first payment is confirmed, and reversed proportionally on refunds or cancellation. Every step writes an audit entry.
          </InfoNote>
        </aside>
      </div>

      {/* Cancel modal */}
      <Modal
        open={cancelOpen}
        onClose={() => { setCancelOpen(false); setCancelReason(""); }}
        title={`Cancel invoice ${invoice.invoice_number}`}
        subtitle="The invoice stays on record. A credit note, stock reversal and audit entry are created."
        size="sm"
        footer={<><Button variant="secondary" onClick={() => { setCancelOpen(false); setCancelReason(""); }}>Keep invoice</Button><Button variant="danger" loading={busy === "cancel"} onClick={confirmCancel}>Cancel invoice</Button></>}
      >
        {summary.paid > 0 && <div className="mb-3"><InfoNote tone="warning">This invoice has {inr(summary.paid)} in payments. The cancellation records a credit note for the full total; any paid amount must be refunded separately from the payment list.</InfoNote></div>}
        <Field label="Cancellation reason" required><Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Billed to the wrong table" /></Field>
      </Modal>

      {/* Refund modal */}
      <Modal
        open={!!refundPayment}
        onClose={closeRefund}
        title="Request refund"
        subtitle={refundPayment ? `${refundPayment.payment_number} · ${METHOD_LABEL[refundPayment.method] ?? refundPayment.method}${refundPayment.mode === "SANDBOX" ? " · sandbox (simulated)" : ""}` : undefined}
        size="sm"
        footer={<><Button variant="secondary" onClick={closeRefund}>Close</Button><Button variant="danger" loading={busy === "refund"} disabled={!refundPayment || refundPayment.available <= 0} onClick={submitRefund}>{can("payments.refund.approve") ? "Process refund" : "Send for approval"}</Button></>}
      >
        {refundPayment && (
          <div className="space-y-3">
            <div className="rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-xs">
              <div className="flex justify-between"><span className="text-muted">Original payment</span><span className="font-medium text-ink-900">{inr(refundPayment.amount_paise)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-muted">Total refunded</span><span className="font-medium text-ink-900">{inr(refundPayment.refunded)}</span></div>
              <div className="mt-1 flex justify-between"><span className="text-muted">Remaining refundable</span><span className="font-semibold text-ink-900">{inr(refundPayment.refundable)}</span></div>
              {refundPayment.pending > 0 && <div className="mt-1 flex justify-between"><span className="text-muted">Pending approval</span><span className="font-medium text-amber-700">{inr(refundPayment.pending)}</span></div>}
              <div className="mt-1 flex justify-between border-t border-line pt-1"><span className="text-muted">Available now</span><span className="font-semibold text-ink-900">{inr(refundPayment.available)}</span></div>
            </div>
            {refundError && <div role="alert" className="rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{refundError}</div>}
            <Field label="Refund amount (₹)" required hint={`Up to ${inr(refundPayment.available)}`}><Input type="number" min={0.01} step="0.01" max={refundPayment.available / 100} value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} /></Field>
            <Field label="Reason" required><Textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="e.g. Cold food returned by the customer" /></Field>
            {!can("payments.refund.approve") && <InfoNote>A manager must approve this refund. A credit note and stock reversal are created when it is processed.</InfoNote>}
            {can("payments.refund.approve") && <InfoNote tone="warning">You have refund approval rights, so this refund is processed immediately with a credit note and stock reversal.</InfoNote>}
          </div>
        )}
      </Modal>
      <ThermalPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        kind="receipt"
        invoice={invoice}
        restaurantName={invoice.profile?.trade_name || invoice.profile?.legal_name}
        branchName={branch.name}
        title={`Customer receipt · ${invoice.invoice_number}`}
        onPrint={(w) => post("/api/pos/print-events", { kind: "RECEIPT", id: invoice.id, width: w })}
      />
    </div>
  );
}

function cancelReasonText(inv: any): string {
  return inv.cancel_reason ? String(inv.cancel_reason) : "";
}

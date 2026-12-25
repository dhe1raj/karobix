import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Check, Clock3, CreditCard, IndianRupee, ReceiptText, RefreshCw, RotateCcw, Wallet, X } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { BRAND } from "../config";
import { fmtDateTime, fmtTime, humanize, inr, rupeesToPaise, timeAgo } from "../lib/format";
import {
  Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, MetricStrip, Modal, PageHeader, SearchInput, SectionCard, Select, StatCard, TableWrap, Td, Textarea, Th, cx, toneForStatus,
} from "../components/ui";

const METHOD_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };
export default function BillingPage() {
  const { branchId, can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [summary, setSummary] = useState<any>(null);
  const [openOrders, setOpenOrders] = useState<any[]>([]);
  const [unpaid, setUnpaid] = useState<any[]>([]);
  const [pendingDiscounts, setPendingDiscounts] = useState<any[]>([]);
  const [pendingRefunds, setPendingRefunds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Invoice creation modal
  const [billOpen, setBillOpen] = useState(false);
  const [billOrder, setBillOrder] = useState<any>(null);
  const [billLoading, setBillLoading] = useState(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [custSearch, setCustSearch] = useState("");
  const [newCust, setNewCust] = useState({ name: "", phone: "" });
  const [showNewCust, setShowNewCust] = useState(false);
  const [form, setForm] = useState({ customerId: "", discountType: "NONE", discountValue: "", discountReason: "", notes: "" });
  const [rejectTarget, setRejectTarget] = useState<{ kind: "discount" | "refund"; id: string; label: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
      const sep = branchId ? "&" : "?";
      const [sum, disc, ref, inv, ord] = await Promise.all([
        get(`/api/billing/summary${qs}`),
        get(`/api/discounts?status=PENDING${sep}${branchId ? `branchId=${encodeURIComponent(branchId)}` : ""}`.replace(/[?&]$/, "")).catch(() => ({ items: [] })),
        get(`/api/refunds?status=PENDING${sep}${branchId ? `branchId=${encodeURIComponent(branchId)}` : ""}`.replace(/[?&]$/, "")).catch(() => ({ items: [] })),
        get(`/api/invoices?unpaid=1&limit=15${sep}${branchId ? `branchId=${encodeURIComponent(branchId)}` : ""}`.replace(/[?&]$/, "")).catch(() => ({ items: [] })),
        get(`/api/orders?status=ACTIVE&limit=25${sep}${branchId ? `branchId=${encodeURIComponent(branchId)}` : ""}`.replace(/[?&]$/, "")).catch(() => ({ items: [] })),
      ]);
      setSummary(sum);
      setPendingDiscounts(disc.items ?? []);
      setPendingRefunds(ref.items ?? []);
      setUnpaid(inv.items ?? []);
      setOpenOrders(ord.items ?? []);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => { if (!billOpen && document.visibilityState === "visible") load(true); }, 15000);
    return () => window.clearInterval(t);
  }, [load, billOpen]);

  const openBill = useCallback(async (orderId: string) => {
    setBillOpen(true);
    setBillLoading(true);
    setBillOrder(null);
    setForm({ customerId: "", discountType: "NONE", discountValue: "", discountReason: "", notes: "" });
    setShowNewCust(false);
    setNewCust({ name: "", phone: "" });
    setCustSearch("");
    try {
      const [o, c] = await Promise.all([get(`/api/orders/${orderId}`), get("/api/customers").catch(() => ({ items: [] }))]);
      setBillOrder(o.order);
      setCustomers(c.items ?? []);
    } catch (e) {
      toast.error(errorMessage(e));
      setBillOpen(false);
    } finally {
      setBillLoading(false);
    }
  }, [toast]);

  // Deep link from tables/orders: /billing?order=<id>
  useEffect(() => {
    const orderParam = params.get("order");
    if (orderParam) {
      openBill(orderParam);
      const next = new URLSearchParams(params);
      next.delete("order");
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createCustomer = async () => {
    if (newCust.name.trim().length < 2) return toast.warning("Enter the customer name.");
    if (newCust.phone.replace(/[^0-9]/g, "").length < 10) return toast.warning("Enter a valid 10-digit phone number.");
    setBusy("cust");
    try {
      const res = await post("/api/customers", { name: newCust.name.trim(), phone: newCust.phone.trim() });
      const c = await get("/api/customers").catch(() => ({ items: [] }));
      setCustomers(c.items ?? []);
      setForm((f) => ({ ...f, customerId: res.id }));
      setShowNewCust(false);
      toast.success("Customer added and attached to this bill");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const submitBill = async () => {
    if (!billOrder) return;
    let discount: any = null;
    if (form.discountType !== "NONE") {
      if (!form.discountValue || Number(form.discountValue) <= 0) return toast.warning("Enter a valid discount value.");
      discount = {
        type: form.discountType,
        value: form.discountType === "FLAT" ? rupeesToPaise(form.discountValue) : Number(form.discountValue),
        reason: form.discountReason.trim() || undefined,
      };
      if (form.discountType === "PERCENT" && (Number(form.discountValue) <= 0 || Number(form.discountValue) > 100)) return toast.warning("Discount percentage must be between 0 and 100.");
    }
    setBusy("bill");
    try {
      const res = await post("/api/invoices", { orderId: billOrder.id, customerId: form.customerId || undefined, notes: form.notes.trim() || undefined, discount: discount ?? undefined });
      if (res.discountPending) toast.warning("Invoice generated. The discount is pending manager approval - the total updates once approved.");
      else if (res.alreadyCreated) toast.info("An invoice already exists for this order.");
      else toast.success(`Invoice ${res.invoice.invoice_number} generated`);
      setBillOpen(false);
      setBillOrder(null);
      load(true);
      navigate(`/invoices/${res.invoice.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const decideDiscount = async (id: string, action: "approve" | "reject") => {
    setBusy("disc-" + id);
    try {
      await post(`/api/discounts/${id}/${action}`, {});
      toast.success(action === "approve" ? "Discount approved - invoice total recalculated" : "Discount rejected");
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const decideRefund = async (id: string, action: "approve" | "reject") => {
    setBusy("ref-" + id);
    try {
      const res = await post(`/api/refunds/${id}/${action}`, {});
      if (action === "approve" && res.refund?.status === "FAILED") {
        toast.error(`Refund failed: ${res.refund.failure_reason ?? "No money was refunded."}`);
      } else {
        toast.success(action === "approve" ? "Refund processed - credit note and stock reversal recorded" : "Refund request rejected");
      }
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
      load(true);
    } finally {
      setBusy(null);
    }
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 2) return toast.warning("Enter a reason.");
    setBusy("reject");
    try {
      if (rejectTarget.kind === "discount") await post(`/api/discounts/${rejectTarget.id}/reject`, { reason: rejectReason.trim() });
      else await post(`/api/refunds/${rejectTarget.id}/reject`, { reason: rejectReason.trim() });
      toast.success(`${rejectTarget.kind === "discount" ? "Discount" : "Refund"} rejected`);
      setRejectTarget(null);
      setRejectReason("");
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const filteredCustomers = customers.filter((c) => !custSearch.trim() || `${c.name} ${c.phone}`.toLowerCase().includes(custSearch.trim().toLowerCase())).slice(0, 100);
  const collectedTotal = (summary?.collected ?? []).reduce((s: number, c: any) => s + c.amount_paise, 0);
  const billRequests = summary?.billRequests ?? [];
  const canApproveDiscount = can("billing.discount.approve");
  const canApproveRefund = can("payments.refund.approve");

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Counter workspace"
        title="Billing counter"
        subtitle="Bill requests from waiters, open orders, unpaid bills and today's collections."
        actions={<Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}
      {!summary && loading && <LoadingBlock />}

      {summary && (
        <MetricStrip>
          <StatCard label="Open orders" value={summary.openOrders} hint={`${inr(summary.openValue)} running value`} />
          <StatCard label="Bill requests waiting" value={billRequests.length} hint={billRequests.length ? "Oldest first below" : "All caught up"} tone={billRequests.length ? "amber" : "green"} />
          <StatCard label="Today's collection" value={inr(collectedTotal)} hint={`${inr(summary.todayInvoices?.total_paise ?? 0)} invoiced · ${inr(summary.todayInvoices?.due_paise ?? 0)} still due`} />
          <StatCard label="Needs approval" value={(summary.pendingDiscounts ?? 0) + (summary.pendingRefunds ?? 0)} hint={`${summary.pendingDiscounts} discount · ${summary.pendingRefunds} refund · refunded today ${inr(summary.refundedToday)}`} tone={(summary.pendingDiscounts ?? 0) + (summary.pendingRefunds ?? 0) > 0 ? "amber" : "slate"} />
        </MetricStrip>
      )}

      {summary && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-5">
            {/* Priority queue: waiters are waiting on these tables. */}
            <section className="kb-panel kb-panel-primary" aria-labelledby="bill-requests-heading">
              <div className="kb-panel-head">
                <div>
                  <h2 id="bill-requests-heading" className="text-[15px] font-semibold text-ink-900">Bill requests <span className="kb-num ml-1 text-brand-800">{billRequests.length}</span></h2>
                  <p className="mt-0.5 text-[12.5px] text-muted">Tables where a waiter requested the bill. Oldest first.</p>
                </div>
              </div>
              {billRequests.length === 0 ? (
                <div className="px-4 py-5 text-[13px] text-muted sm:px-5">No bill requests right now. When a waiter taps "Request bill" in {BRAND.goName}, the table appears here.</div>
              ) : (
                <ul className="divide-y divide-line">
                  {billRequests.map((b: any) => (
                    <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                      <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                        <span className="kb-num flex h-12 min-w-[64px] shrink-0 items-center justify-center rounded-[7px] bg-ink-900 px-2 text-[15px] font-bold text-white">{b.table_number ? `T${String(b.table_number).replace(/^T/i, "")}` : "TA"}</span>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-ink-900">{b.table_number ? `Table ${b.table_number}` : "Takeaway"} <span className="text-[12px] font-normal text-muted">· {b.order_number}</span></p>
                          <p className="mt-0.5 text-[12px] text-ink-700">{b.waiter_name ?? "Waiter"} · requested {b.bill_requested_at ? `${fmtTime(b.bill_requested_at)} (${timeAgo(b.bill_requested_at)})` : ""}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="text-right">
                          <p className="kb-num text-[15px] font-bold text-ink-900">{inr(b.total_paise)}</p>
                          <p className="text-[11px] text-muted">estimated total</p>
                        </div>
                        {can("billing.create") && <Button size="sm" onClick={() => openBill(b.id)} icon={<ReceiptText className="h-3.5 w-3.5" />}>Generate bill</Button>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <SectionCard title="Open orders" subtitle="Orders still being served. You can start a bill at any time." bodyClassName="p-0" actions={can("orders.view") ? <Link to="/orders?status=ACTIVE" className="text-[12px] font-semibold text-brand-800 underline-offset-2 hover:underline">Open Orders page</Link> : null}>
              {openOrders.length === 0 ? (
                <EmptyState title="No open orders" description="New orders from the waiter app appear here immediately." />
              ) : (
                <>
                  <ul className="divide-y divide-line md:hidden">
                    {openOrders.filter((o) => o.status === "OPEN").map((o: any) => (
                      <li key={o.id} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[14px] font-bold text-ink-900">{o.table_number ? `Table ${o.table_number}` : humanize(o.order_type)} <span className="text-[11.5px] font-normal text-muted">· {o.order_number}</span></p>
                            <p className="mt-0.5 text-[12px] text-muted">{o.waiter_name ?? "-"} · {timeAgo(o.created_at)}</p>
                            <p className="mt-1 truncate text-[12px] text-ink-700">{o.items_summary ?? "-"}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="kb-num text-[15px] font-bold text-ink-900">{inr(o.total_paise)}</p>
                            <div className="mt-1"><Badge tone={toneForStatus(o.status)} dot>{humanize(o.status)}</Badge></div>
                          </div>
                        </div>
                        {can("billing.create") && <Button size="sm" block className="mt-3" onClick={() => openBill(o.id)}>Generate bill</Button>}
                      </li>
                    ))}
                  </ul>
                  <div className="hidden md:block">
                    <TableWrap>
                      <thead><tr><Th>Order</Th><Th>Table</Th><Th>Waiter</Th><Th className="hidden 2xl:table-cell">Items</Th><Th className="text-right">Total</Th><Th>Status</Th><Th /></tr></thead>
                      <tbody className="divide-y divide-line">
                        {openOrders.filter((o) => o.status === "OPEN").map((o: any) => (
                          <tr key={o.id} className="hover:bg-brand-50/40">
                            <Td className="whitespace-nowrap font-semibold text-ink-900">{o.order_number}<div className="text-[11px] font-normal text-muted">{timeAgo(o.created_at)}</div></Td>
                            <Td className="whitespace-nowrap">{o.table_number ? `Table ${o.table_number}` : humanize(o.order_type)}</Td>
                            <Td className="whitespace-nowrap text-muted">{o.waiter_name ?? "-"}</Td>
                            <Td className="hidden max-w-[240px] 2xl:table-cell"><div className="truncate text-[12px] text-ink-700" title={o.items_summary ?? ""}>{o.items_summary ?? "-"}</div></Td>
                            <Td className="whitespace-nowrap text-right font-semibold">{inr(o.total_paise)}</Td>
                            <Td><Badge tone={toneForStatus(o.status)} dot>{humanize(o.status)}</Badge></Td>
                            <Td>{can("billing.create") && <Button size="sm" variant="secondary" onClick={() => openBill(o.id)}>Bill</Button>}</Td>
                          </tr>
                        ))}
                      </tbody>
                    </TableWrap>
                  </div>
                </>
              )}
            </SectionCard>

            <SectionCard title="Unpaid invoices" subtitle="Bills waiting for full payment" bodyClassName="p-0" actions={can("billing.view") ? <Link to="/invoices" className="text-[12px] font-semibold text-brand-800 underline-offset-2 hover:underline">All invoices</Link> : null}>
              {unpaid.length === 0 ? (
                <EmptyState icon={<CreditCard className="h-5 w-5" />} title="No unpaid invoices" description="Every finalized bill is fully settled." />
              ) : (
                <>
                  <ul className="divide-y divide-line md:hidden">
                    {unpaid.map((i: any) => (
                      <li key={i.id} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[14px] font-bold text-brand-800">{i.invoice_number}</p>
                            <p className="mt-0.5 text-[12px] text-muted">{i.customer_name ?? "Walk-in"}{i.table_number ? ` · Table ${i.table_number}` : ""}</p>
                            <p className="mt-0.5 text-[11px] text-muted">{fmtDateTime(i.created_at)}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="kb-num text-[15px] font-bold text-ink-900">{inr(i.total_paise)}</p>
                            <p className="kb-num text-[12px] font-bold text-red-700">Due {inr(i.total_paise - i.paid_paise)}</p>
                            <div className="mt-1"><Badge tone={toneForStatus(i.status)} dot>{humanize(i.status)}</Badge></div>
                          </div>
                        </div>
                        {can("payments.create") && <Link to={`/invoices/${i.id}`} className="mt-3 block"><Button size="sm" variant="secondary" block>Collect payment</Button></Link>}
                      </li>
                    ))}
                  </ul>
                  <div className="hidden md:block">
                    <TableWrap>
                      <thead><tr><Th>Invoice</Th><Th>Customer</Th><Th>Table</Th><Th>Status</Th><Th className="text-right">Total</Th><Th className="text-right">Due</Th><Th /></tr></thead>
                      <tbody className="divide-y divide-line">
                        {unpaid.map((i: any) => (
                          <tr key={i.id} className="hover:bg-brand-50/40">
                            <Td className="whitespace-nowrap"><Link to={`/invoices/${i.id}`} className="font-semibold text-brand-800 hover:underline">{i.invoice_number}</Link><div className="text-[11px] text-muted">{fmtDateTime(i.created_at)}</div></Td>
                            <Td className="whitespace-nowrap text-ink-700">{i.customer_name ?? "Walk-in"}</Td>
                            <Td className="whitespace-nowrap text-muted">{i.table_number ? `Table ${i.table_number}` : "-"}</Td>
                            <Td><Badge tone={toneForStatus(i.status)} dot>{humanize(i.status)}</Badge></Td>
                            <Td className="whitespace-nowrap text-right">{inr(i.total_paise)}</Td>
                            <Td className="whitespace-nowrap text-right font-bold text-red-700">{inr(i.total_paise - i.paid_paise)}</Td>
                            <Td>{can("payments.create") && <Link to={`/invoices/${i.id}`}><Button size="sm" variant="secondary">Collect</Button></Link>}</Td>
                          </tr>
                        ))}
                      </tbody>
                    </TableWrap>
                  </div>
                </>
              )}
            </SectionCard>
          </div>

          {/* Counter rail: money taken today, approvals and settlement mode. */}
          <aside className="min-w-0 space-y-5 xl:sticky xl:top-[calc(var(--kb-header-h)+16px)] xl:self-start">
            <section className="kb-panel kb-panel-primary" aria-labelledby="collection-heading">
              <div className="px-4 pt-4 sm:px-5">
                <h2 id="collection-heading" className="text-[15px] font-semibold text-ink-900">Today's collection</h2>
                <p className="mt-1 text-[12px] text-muted">{summary?.todayInvoices?.count ?? 0} invoice{(summary?.todayInvoices?.count ?? 0) === 1 ? "" : "s"} raised today</p>
                <p className="kb-display mt-3">{inr(collectedTotal)}</p>
                <p className="kb-num mt-1 text-[12px] text-muted">{inr(summary?.todayInvoices?.total_paise ?? 0)} invoiced · {inr(summary?.todayInvoices?.due_paise ?? 0)} still due</p>
              </div>
              <div className="mt-3 px-4 sm:px-5">
                {(summary?.collected ?? []).length === 0 ? (
                  <p className="border-t border-line py-3 text-[13px] text-muted">No payments recorded today yet.</p>
                ) : (
                  <ul className="border-t border-line">
                    {summary.collected.map((c: any) => (
                      <li key={c.method} className="flex items-baseline justify-between gap-2 border-b border-line py-[var(--kb-row-pad-y)] text-[13px] last:border-b-0">
                        <span className="text-ink-800">{METHOD_LABEL[c.method] ?? c.method} <span className="text-[11.5px] text-muted">· {c.count}</span></span>
                        <span className="kb-num font-semibold text-ink-900">{inr(c.amount_paise)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {(summary?.refundedToday ?? 0) > 0 && (
                  <div className="flex items-baseline justify-between border-t border-line py-[var(--kb-row-pad-y)] text-[12.5px] text-red-700">
                    <span className="flex items-center gap-1.5"><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Refunded today</span>
                    <span className="kb-num font-semibold">-{inr(summary.refundedToday)}</span>
                  </div>
                )}
              </div>
              <div className="px-4 pb-4 pt-3 sm:px-5">
                <InfoNote tone="success">
                  Cash, card and UPI collected at the counter are saved at once as <strong>counter</strong> payments. Simulated gateway payments stay <strong>pending</strong> until you simulate the result.
                </InfoNote>
              </div>
            </section>

            <SectionCard title="Pending approvals" subtitle="Discounts and refunds need a manager" bodyClassName="p-0">
              {pendingDiscounts.length === 0 && pendingRefunds.length === 0 ? (
                <div className="flex items-center gap-2.5 px-4 py-4 text-[13px] text-muted sm:px-5"><Check className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Nothing waiting for approval.</div>
              ) : (
                <div className="divide-y divide-line">
                  {pendingDiscounts.map((d: any) => (
                    <div key={d.id} className="px-4 py-3 sm:px-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-ink-900">Discount request · {d.invoice_number}</p>
                          <p className="mt-0.5 text-[12px] text-muted">{d.type === "PERCENT" ? `${d.value / 100}%` : inr(d.value)} · {d.reason || "No reason given"} · by {d.requested_by_name ?? "-"}{d.table_number ? ` · Table ${d.table_number}` : ""}</p>
                          <p className="text-[11px] text-muted">{fmtDateTime(d.created_at)}</p>
                        </div>
                        <Badge tone="amber">Pending</Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {canApproveDiscount ? (
                          <>
                            <Button size="sm" loading={busy === "disc-" + d.id} onClick={() => decideDiscount(d.id, "approve")}>Approve</Button>
                            <Button size="sm" variant="secondary" onClick={() => setRejectTarget({ kind: "discount", id: d.id, label: `discount on ${d.invoice_number}` })}>Reject</Button>
                          </>
                        ) : <span className="text-[11.5px] text-muted">Manager approval required.</span>}
                        <Link to={`/invoices/${d.invoice_id}`} className="ml-auto text-[12px] font-semibold text-brand-800 hover:underline">Open invoice</Link>
                      </div>
                    </div>
                  ))}
                  {pendingRefunds.map((r: any) => (
                    <div key={r.id} className="px-4 py-3 sm:px-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-ink-900">Refund {r.refund_number} · {inr(r.amount_paise)}</p>
                          <p className="mt-0.5 text-[12px] text-muted">Invoice {r.invoice_number} · {METHOD_LABEL[r.method] ?? r.method} · {r.reason}</p>
                          <p className="text-[11px] text-muted">Requested by {r.created_by_name ?? "-"} · {fmtDateTime(r.created_at)}</p>
                        </div>
                        <Badge tone="amber">Pending</Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {canApproveRefund ? (
                          <>
                            <Button size="sm" loading={busy === "ref-" + r.id} onClick={() => decideRefund(r.id, "approve")}>Approve and refund</Button>
                            <Button size="sm" variant="secondary" onClick={() => setRejectTarget({ kind: "refund", id: r.id, label: `refund ${r.refund_number}` })}>Reject</Button>
                          </>
                        ) : <span className="text-[11.5px] text-muted">Manager approval required.</span>}
                        <Link to={`/invoices/${r.invoice_id}`} className="ml-auto text-[12px] font-semibold text-brand-800 hover:underline">Open invoice</Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </aside>
        </div>
      )}

      {/* Generate invoice modal */}
      <Modal
        open={billOpen}
        onClose={() => { setBillOpen(false); setBillOrder(null); }}
        title={billOrder ? `Generate bill · ${billOrder.order_number}` : "Generate bill"}
        subtitle={billOrder ? `${billOrder.table_number ? `Table ${billOrder.table_number} · ` : ""}${billOrder.waiter_name ?? ""} · ${humanize(billOrder.order_type)}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setBillOpen(false); setBillOrder(null); }}>Cancel</Button>
            <Button loading={busy === "bill"} disabled={!billOrder} onClick={submitBill} icon={<ReceiptText className="h-4 w-4" />}>Generate invoice</Button>
          </>
        }
      >
        {billLoading && <LoadingBlock label="Loading order…" />}
        {billOrder && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-[10px] border border-line">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {billOrder.items.filter((i: any) => i.status !== "CANCELLED").map((it: any) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2.5">
                        <span className="font-medium text-ink-800">{it.product_name}{it.variant_name ? ` · ${it.variant_name}` : ""}</span>
                        {it.notes && <span className="block text-[11px] italic text-amber-700">“{it.notes}”</span>}
                      </td>
                      <td className="w-14 px-3 py-2.5 text-center text-muted">×{it.quantity}</td>
                      <td className="w-24 px-3 py-2.5 text-right font-medium text-ink-900">{inr((it.line_total_paise + it.tax_paise))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-1.5 rounded-[10px] bg-canvas px-4 py-3 text-sm">
              <div className="flex justify-between text-ink-600"><span>Subtotal (taxable)</span><span>{inr(billOrder.subtotal_paise)}</span></div>
              <div className="flex justify-between text-ink-600"><span>Tax</span><span>{inr(billOrder.tax_paise)}</span></div>
              {billOrder.service_charge_paise > 0 && <div className="flex justify-between text-ink-600"><span>Service charge</span><span>{inr(billOrder.service_charge_paise)}</span></div>}
              <div className="flex justify-between border-t border-line pt-1.5 font-semibold text-ink-900"><span>Total (before discount)</span><span>{inr(billOrder.total_paise)}</span></div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-medium text-ink-600">Customer</span>
                  <button onClick={() => setShowNewCust((v) => !v)} className="text-[11px] font-semibold text-brand-700 hover:underline">{showNewCust ? "Choose existing" : "+ New customer"}</button>
                </div>
                {showNewCust ? (
                  <div className="space-y-2 rounded-[10px] border border-line bg-canvas p-3">
                    <Input value={newCust.name} onChange={(e) => setNewCust((c) => ({ ...c, name: e.target.value }))} placeholder="Customer name" />
                    <Input value={newCust.phone} onChange={(e) => setNewCust((c) => ({ ...c, phone: e.target.value }))} placeholder="Mobile number (10 digits)" inputMode="tel" />
                    <Button size="sm" block loading={busy === "cust"} onClick={createCustomer}>Save customer</Button>
                  </div>
                ) : (
                  <>
                    <Input value={custSearch} onChange={(e) => setCustSearch(e.target.value)} placeholder="Filter by name or phone…" className="mb-1.5" />
                    <Select value={form.customerId} onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value }))}>
                      <option value="">Walk-in customer</option>
                      {filteredCustomers.map((c: any) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
                    </Select>
                  </>
                )}
              </div>
              <div>
                <span className="mb-1 block text-xs font-medium text-ink-600">Discount</span>
                <div className="flex gap-2">
                  <Select value={form.discountType} onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value }))} className="w-32">
                    <option value="NONE">None</option>
                    <option value="PERCENT">Percent %</option>
                    <option value="FLAT">Flat ₹</option>
                  </Select>
                  {form.discountType !== "NONE" && (
                    <Input type="number" min={0} step={form.discountType === "FLAT" ? 1 : 0.5} value={form.discountValue} onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))} placeholder={form.discountType === "FLAT" ? "₹ amount" : "%"} />
                  )}
                </div>
                {form.discountType !== "NONE" && (
                  <>
                    <Input className="mt-2" value={form.discountReason} onChange={(e) => setForm((f) => ({ ...f, discountReason: e.target.value }))} placeholder="Reason (e.g. loyalty, service delay)" />
                    {!canApproveDiscount && <p className="mt-1 text-[11px] leading-snug text-amber-700">Discounts you enter will be sent to a manager for approval. The bill is generated at full price until then.</p>}
                  </>
                )}
              </div>
            </div>
            <Field label="Bill notes (optional)"><Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Visible on the invoice, e.g. “Birthday cake cutting”" /></Field>
            <InfoNote>
              The invoice is created as <strong>FINALIZED</strong>. Stock is deducted from recipes when the first payment is confirmed. After generating, record payment on the invoice screen.
            </InfoNote>
          </div>
        )}
      </Modal>

      {/* Reject reason modal */}
      <Modal
        open={!!rejectTarget}
        onClose={() => { setRejectTarget(null); setRejectReason(""); }}
        title="Reject request"
        subtitle={rejectTarget ? `Rejecting ${rejectTarget.label}. The requester can see the reason.` : undefined}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => { setRejectTarget(null); setRejectReason(""); }}>Cancel</Button><Button variant="danger" loading={busy === "reject"} onClick={confirmReject}>Reject</Button></>}
      >
        <Field label="Reason" required><Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. Not authorised for this table" /></Field>
      </Modal>
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Check, Clock3, CreditCard, IndianRupee, ReceiptText, RefreshCw, RotateCcw, Wallet, X } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDateTime, fmtTime, humanize, inr, rupeesToPaise, timeAgo } from "../lib/format";
import {
  Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SearchInput, SectionCard, Select, StatCard, TableWrap, Td, Textarea, Th, cx, toneForStatus,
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
      if (res.discountPending) toast.warning("Invoice generated. The discount is pending manager approval — the total updates once approved.");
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
      toast.success(action === "approve" ? "Discount approved — invoice total recalculated" : "Discount rejected");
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
      await post(`/api/refunds/${id}/${action}`, {});
      toast.success(action === "approve" ? "Refund processed — credit note and stock reversal recorded" : "Refund request rejected");
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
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
        title="Billing counter"
        subtitle="Bill requests from waiters, open orders, invoices and today's collections."
        actions={<Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}
      {!summary && loading && <LoadingBlock />}

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Open orders" value={summary.openOrders} hint={`${inr(summary.openValue)} running value`} icon={<ReceiptText className="h-4 w-4" />} tone="blue" />
          <StatCard label="Bill requests waiting" value={billRequests.length} hint={billRequests.length ? "Oldest first below" : "All caught up"} icon={<Clock3 className="h-4 w-4" />} tone={billRequests.length ? "amber" : "green"} />
          <StatCard label="Today's collection" value={inr(collectedTotal)} hint={`${inr(summary.todayInvoices?.total_paise ?? 0)} invoiced · ${inr(summary.todayInvoices?.due_paise ?? 0)} still due`} icon={<IndianRupee className="h-4 w-4" />} tone="green" />
          <StatCard label="Needs approval" value={(summary.pendingDiscounts ?? 0) + (summary.pendingRefunds ?? 0)} hint={`${summary.pendingDiscounts} discount · ${summary.pendingRefunds} refund · refunds today ${inr(summary.refundedToday)}`} icon={<AlertTriangle className="h-4 w-4" />} tone={(summary.pendingDiscounts ?? 0) + (summary.pendingRefunds ?? 0) > 0 ? "amber" : "slate"} />
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="min-w-0 space-y-4 xl:col-span-2">
          <SectionCard title="Bill requests" subtitle="Orders where a waiter requested the bill — oldest first" bodyClassName="p-3 sm:p-4">
            {billRequests.length === 0 ? (
              <EmptyState icon={<Clock3 className="h-5 w-5" />} title="No bill requests right now" description="When a waiter taps “Request bill” in KAROBIX Go, the table appears here." />
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {billRequests.map((b: any) => (
                  <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                    <div className="min-w-0 flex-1 basis-44">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">{b.table_number ? `Table ${b.table_number}` : "Takeaway"} <span className="text-xs font-normal text-slate-500">{b.order_number}</span></p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{b.waiter_name ?? "Waiter"} · {b.bill_requested_at ? `requested ${fmtTime(b.bill_requested_at)} (${timeAgo(b.bill_requested_at)})` : "requested"}</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900">Est. {inr(b.total_paise)}</p>
                    </div>
                    {can("billing.create") && <Button size="sm" onClick={() => openBill(b.id)}>Generate bill</Button>}
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Open orders" subtitle="Orders still being served — start a bill at any time" bodyClassName="p-0 sm:p-0" actions={can("orders.view") ? <Link to="/orders?status=ACTIVE" className="text-xs font-semibold text-brand-700 hover:underline">Open Orders page</Link> : null}>
            {openOrders.length === 0 ? (
              <EmptyState title="No open orders" description="New orders from the waiter app appear here immediately." />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-2.5 p-3 md:hidden">
                  {openOrders.filter((o) => o.status === "OPEN").map((o: any) => (
                    <div key={o.id} className="min-w-0 overflow-hidden rounded-xl border border-line bg-white p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-ink-900">{o.table_number ? `Table ${o.table_number}` : humanize(o.order_type)} <span className="text-[11px] font-normal text-muted">· {o.order_number}</span></p>
                          <p className="mt-0.5 text-[11px] text-muted">{o.waiter_name ?? "—"} · {timeAgo(o.created_at)}</p>
                          <p className="mt-1 truncate text-[11px] text-ink-600">{o.items_summary ?? "—"}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-extrabold text-ink-900">{inr(o.total_paise)}</p>
                          <div className="mt-1"><Badge tone={toneForStatus(o.status)} dot>{humanize(o.status)}</Badge></div>
                        </div>
                      </div>
                      {can("billing.create") && <Button size="sm" block className="mt-3" onClick={() => openBill(o.id)}>Generate bill</Button>}
                    </div>
                  ))}
                </div>
                <div className="hidden md:block">
                  <TableWrap>
                    <thead className="bg-slate-50/70"><tr><Th>Order</Th><Th>Table</Th><Th>Waiter</Th><Th>Items</Th><Th className="text-right">Total</Th><Th>Status</Th><Th /></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {openOrders.filter((o) => o.status === "OPEN").map((o: any) => (
                        <tr key={o.id} className="hover:bg-slate-50/60">
                          <Td className="whitespace-nowrap font-medium text-slate-900">{o.order_number}<div className="text-[10px] font-normal text-slate-400">{timeAgo(o.created_at)}</div></Td>
                          <Td className="whitespace-nowrap">{o.table_number ? `Table ${o.table_number}` : humanize(o.order_type)}</Td>
                          <Td className="whitespace-nowrap text-slate-500">{o.waiter_name ?? "—"}</Td>
                          <Td className="max-w-[160px] 2xl:max-w-[240px]"><div className="truncate text-xs text-slate-600" title={o.items_summary ?? ""}>{o.items_summary ?? "—"}</div></Td>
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

          <SectionCard title="Unpaid invoices" subtitle="Bills waiting for full payment" bodyClassName="p-0 sm:p-0" actions={can("billing.view") ? <Link to="/invoices" className="text-xs font-semibold text-brand-700 hover:underline">All invoices</Link> : null}>
            {unpaid.length === 0 ? (
              <EmptyState icon={<CreditCard className="h-5 w-5" />} title="No unpaid invoices" description="Every finalized bill is fully settled." />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-2.5 p-3 md:hidden">
                  {unpaid.map((i: any) => (
                    <div key={i.id} className="min-w-0 overflow-hidden rounded-xl border border-line bg-white p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-brand-700">{i.invoice_number}</p>
                          <p className="mt-0.5 text-[11px] text-muted">{i.customer_name ?? "Walk-in"}{i.table_number ? ` · Table ${i.table_number}` : ""}</p>
                          <p className="mt-0.5 text-[10px] text-slate-400">{fmtDateTime(i.created_at)}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-extrabold text-ink-900">{inr(i.total_paise)}</p>
                          <p className="text-[11px] font-bold text-red-700">Due {inr(i.total_paise - i.paid_paise)}</p>
                          <div className="mt-1"><Badge tone={toneForStatus(i.status)} dot>{humanize(i.status)}</Badge></div>
                        </div>
                      </div>
                      {can("payments.create") && <Link to={`/invoices/${i.id}`} className="mt-3 block"><Button size="sm" variant="secondary" block>Collect payment</Button></Link>}
                    </div>
                  ))}
                </div>
                <div className="hidden md:block">
                  <TableWrap>
                    <thead className="bg-slate-50/70"><tr><Th>Invoice</Th><Th>Customer</Th><Th>Table</Th><Th>Status</Th><Th className="text-right">Total</Th><Th className="text-right">Due</Th><Th /></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {unpaid.map((i: any) => (
                        <tr key={i.id} className="hover:bg-slate-50/60">
                          <Td className="whitespace-nowrap"><Link to={`/invoices/${i.id}`} className="font-semibold text-brand-700 hover:underline">{i.invoice_number}</Link><div className="text-[10px] text-slate-400">{fmtDateTime(i.created_at)}</div></Td>
                          <Td className="whitespace-nowrap text-slate-600">{i.customer_name ?? "Walk-in"}</Td>
                          <Td className="whitespace-nowrap text-slate-500">{i.table_number ? `Table ${i.table_number}` : "—"}</Td>
                          <Td><Badge tone={toneForStatus(i.status)} dot>{humanize(i.status)}</Badge></Td>
                          <Td className="whitespace-nowrap text-right">{inr(i.total_paise)}</Td>
                          <Td className="whitespace-nowrap text-right font-semibold text-red-700">{inr(i.total_paise - i.paid_paise)}</Td>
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

        <div className="min-w-0 space-y-4">
          <SectionCard title="Pending approvals" subtitle="Discounts and refunds need a manager" bodyClassName="p-0 sm:p-0">
            {pendingDiscounts.length === 0 && pendingRefunds.length === 0 ? (
              <EmptyState icon={<Check className="h-5 w-5" />} title="Nothing waiting for approval" />
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingDiscounts.map((d: any) => (
                  <div key={d.id} className="px-4 py-3 sm:px-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800">Discount request · {d.invoice_number}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{d.type === "PERCENT" ? `${d.value / 100}%` : inr(d.value)} · {d.reason || "No reason given"} · by {d.requested_by_name ?? "—"}{d.table_number ? ` · Table ${d.table_number}` : ""}</p>
                        <p className="text-[10px] text-slate-400">{fmtDateTime(d.created_at)}</p>
                      </div>
                      <Badge tone="amber">Pending</Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {canApproveDiscount ? (
                        <>
                          <Button size="sm" loading={busy === "disc-" + d.id} onClick={() => decideDiscount(d.id, "approve")}>Approve</Button>
                          <Button size="sm" variant="secondary" onClick={() => setRejectTarget({ kind: "discount", id: d.id, label: `discount on ${d.invoice_number}` })}>Reject</Button>
                        </>
                      ) : <span className="text-[11px] text-slate-400">Manager approval required.</span>}
                      <Link to={`/invoices/${d.invoice_id}`} className="ml-auto text-[11px] font-semibold text-brand-700 hover:underline">Open invoice</Link>
                    </div>
                  </div>
                ))}
                {pendingRefunds.map((r: any) => (
                  <div key={r.id} className="px-4 py-3 sm:px-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800">Refund {r.refund_number} · {inr(r.amount_paise)}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">Invoice {r.invoice_number} · {METHOD_LABEL[r.method] ?? r.method} · {r.reason}</p>
                        <p className="text-[10px] text-slate-400">Requested by {r.created_by_name ?? "—"} · {fmtDateTime(r.created_at)}</p>
                      </div>
                      <Badge tone="amber">Pending</Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {canApproveRefund ? (
                        <>
                          <Button size="sm" loading={busy === "ref-" + r.id} onClick={() => decideRefund(r.id, "approve")}>Approve &amp; refund</Button>
                          <Button size="sm" variant="secondary" onClick={() => setRejectTarget({ kind: "refund", id: r.id, label: `refund ${r.refund_number}` })}>Reject</Button>
                        </>
                      ) : <span className="text-[11px] text-slate-400">Manager approval required.</span>}
                      <Link to={`/invoices/${r.invoice_id}`} className="ml-auto text-[11px] font-semibold text-brand-700 hover:underline">Open invoice</Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Today's collection by method" subtitle={`Invoices today: ${summary?.todayInvoices?.count ?? 0}`} bodyClassName="p-4 sm:p-5">
            {(summary?.collected ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">No payments recorded today yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {summary.collected.map((c: any) => (
                  <li key={c.method} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2 text-slate-600"><Wallet className="h-3.5 w-3.5 text-slate-400" /> {METHOD_LABEL[c.method] ?? c.method} <span className="text-[11px] text-slate-400">· {c.count}</span></span>
                    <span className="font-semibold text-slate-900">{inr(c.amount_paise)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
              <span className="text-slate-500">Total collected</span>
              <span className="font-semibold text-slate-900">{inr(collectedTotal)}</span>
            </div>
            {(summary?.refundedToday ?? 0) > 0 && (
              <div className="mt-1.5 flex items-center justify-between text-xs text-red-700">
                <span className="flex items-center gap-1.5"><RotateCcw className="h-3.5 w-3.5" /> Refunded today</span>
                <span className="font-medium">−{inr(summary.refundedToday)}</span>
              </div>
            )}
            <InfoNote tone="success">
              <span className="block">Cash, card and UPI collected at the counter are recorded immediately as <strong>COUNTER</strong> payments. Simulated gateway payments stay <strong>PENDING</strong> until the sandbox result is simulated.</span>
            </InfoNote>
          </SectionCard>
        </div>
      </div>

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
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  {billOrder.items.filter((i: any) => i.status !== "CANCELLED").map((it: any) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2.5">
                        <span className="font-medium text-slate-800">{it.product_name}{it.variant_name ? ` · ${it.variant_name}` : ""}</span>
                        {it.notes && <span className="block text-[11px] italic text-amber-700">“{it.notes}”</span>}
                      </td>
                      <td className="w-14 px-3 py-2.5 text-center text-slate-500">×{it.quantity}</td>
                      <td className="w-24 px-3 py-2.5 text-right font-medium text-slate-900">{inr((it.line_total_paise + it.tax_paise))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-1.5 rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <div className="flex justify-between text-slate-600"><span>Subtotal (taxable)</span><span>{inr(billOrder.subtotal_paise)}</span></div>
              <div className="flex justify-between text-slate-600"><span>Tax</span><span>{inr(billOrder.tax_paise)}</span></div>
              {billOrder.service_charge_paise > 0 && <div className="flex justify-between text-slate-600"><span>Service charge</span><span>{inr(billOrder.service_charge_paise)}</span></div>}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900"><span>Total (before discount)</span><span>{inr(billOrder.total_paise)}</span></div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Customer</span>
                  <button onClick={() => setShowNewCust((v) => !v)} className="text-[11px] font-semibold text-brand-700 hover:underline">{showNewCust ? "Choose existing" : "+ New customer"}</button>
                </div>
                {showNewCust ? (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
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
                <span className="mb-1 block text-xs font-medium text-slate-600">Discount</span>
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

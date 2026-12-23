import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Ban, FileText, RefreshCw, ReceiptText, Send, Utensils } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDateTime, humanize, inr, timeAgo } from "../lib/format";
import {
  Badge, Button, EmptyState, ErrorBanner, Field, InfoNote, LoadingBlock, Modal, PageHeader, Pager, SearchInput, SectionCard, TableWrap, Tabs, Td, Textarea, Th, toneForStatus,
} from "../components/ui";

const TABS = [
  { id: "ACTIVE", label: "Live orders" },
  { id: "COMPLETED", label: "Completed" },
  { id: "CANCELLED", label: "Cancelled" },
  { id: "ALL", label: "All" },
];

function kotSummary(statuses?: string | null) {
  if (!statuses) return null;
  const list = String(statuses).split(",").filter(Boolean);
  if (!list.length) return null;
  if (list.every((s) => s === "SERVED")) return "Served";
  if (list.some((s) => s === "READY")) return "Ready to serve";
  if (list.some((s) => s === "PREPARING")) return "Preparing";
  if (list.some((s) => s === "ACCEPTED")) return "Accepted";
  if (list.some((s) => s === "NEW")) return "Sent to kitchen";
  return null;
}

export default function OrdersPage() {
  const { branchId, can, me } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const statusTab = params.get("status") && TABS.some((t) => t.id === params.get("status")) ? (params.get("status") as string) : "ACTIVE";
  const [orders, setOrders] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ kind: "order" | "item"; itemId?: string; label: string } | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const pageSize = 20;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ status: statusTab, limit: String(pageSize), offset: String((page - 1) * pageSize) });
      if (branchId) qs.set("branchId", branchId);
      if (q.trim()) qs.set("q", q.trim());
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await get(`/api/orders?${qs.toString()}`);
      setOrders(res.items ?? []);
      setTotal(res.total ?? 0);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [statusTab, page, branchId, q, from, to]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => { if (!detailId && document.visibilityState === "visible") load(true); }, 10000);
    return () => window.clearInterval(t);
  }, [load, detailId]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await get(`/api/orders/${id}`);
      setDetail(res.order);
    } catch (e) {
      toast.error(errorMessage(e));
      setDetailId(null);
    } finally {
      setDetailLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (detailId) { setDetail(null); loadDetail(detailId); }
  }, [detailId, loadDetail]);

  const setTab = (id: string) => {
    setPage(1);
    const next = new URLSearchParams(params);
    next.set("status", id);
    setParams(next, { replace: true });
  };

  const requestBill = async () => {
    if (!detail) return;
    setBusy("bill");
    try {
      const res = await post(`/api/orders/${detail.id}/request-bill`);
      setDetail(res.order);
      toast.success("Bill request sent to the billing counter");
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const createInvoice = async () => {
    if (!detail) return;
    setBusy("invoice");
    try {
      const res = await post("/api/invoices", { orderId: detail.id });
      toast.success(res.alreadyCreated ? "Invoice already exists for this order" : discountPendingMessage(res));
      setDetailId(null);
      navigate(`/invoices/${res.invoice.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget || !detail) return;
    if (cancelReason.trim().length < 3) return toast.warning("Enter a reason (at least 3 characters).");
    setBusy("cancel");
    try {
      const res = cancelTarget.kind === "order"
        ? await post(`/api/orders/${detail.id}/cancel`, { reason: cancelReason.trim() })
        : await post(`/api/orders/${detail.id}/items/${cancelTarget.itemId}/cancel`, { reason: cancelReason.trim() });
      setDetail(res.order);
      toast.success(cancelTarget.kind === "order" ? "Order cancelled and audit-logged" : "Item cancelled — a modification ticket was sent to the kitchen");
      setCancelTarget(null);
      setCancelReason("");
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Orders"
        subtitle="Live orders from the waiter app and billing counter, with kitchen ticket progress."
        actions={<Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />

      <div className="rounded-2xl border border-slate-200/80 bg-white">
        <Tabs tabs={TABS} active={statusTab} onChange={setTab} className="px-2 sm:px-3" />
        <div className="flex flex-wrap items-end gap-2.5 px-3 py-3 sm:px-4">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Order no., table or waiter…" className="w-full sm:w-64" />
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700" aria-label="From date" />
            <span>to</span>
            <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700" aria-label="To date" />
            {(from || to) && <button onClick={() => { setFrom(""); setTo(""); setPage(1); }} className="text-xs font-medium text-brand-700 hover:underline">Clear</button>}
          </div>
          {statusTab === "ACTIVE" && <span className="ml-auto hidden text-[11px] text-slate-400 sm:block">Auto-refreshes every 10s</span>}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      <SectionCard bodyClassName="p-0 sm:p-0">
        {loading && !orders.length ? <LoadingBlock /> : orders.length === 0 ? (
          <EmptyState
            icon={<Utensils className="h-5 w-5" />}
            title={statusTab === "ACTIVE" ? "No live orders right now" : "No orders match these filters"}
            description="Orders taken in KAROBIX Go or generated at billing appear here automatically."
            action={can("go.access") ? <Link to="/go/tables"><Button variant="primary" size="sm">Open KAROBIX Go</Button></Link> : undefined}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2.5 p-3 md:hidden">
              {orders.map((o: any) => {
                const kot = kotSummary(o.ticket_statuses);
                return (
                  <button key={o.id} onClick={() => setDetailId(o.id)} className="min-w-0 overflow-hidden rounded-xl border border-line bg-white p-3.5 text-left active:bg-brand-50/60">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink-900">{o.order_number}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{o.table_number ? `Table ${o.table_number}` : humanize(o.order_type)} · {o.waiter_name ?? "—"}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-extrabold text-ink-900">{inr(o.total_paise)}</p>
                        <div className="mt-1"><Badge tone={toneForStatus(o.status)} dot>{humanize(o.status)}</Badge></div>
                      </div>
                    </div>
                    <p className="mt-2 truncate text-[11px] text-ink-600">{o.items_summary ?? "—"}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                      {kot && <Badge tone={kot === "Ready to serve" ? "green" : kot === "Served" ? "slate" : "blue"}>{kot}</Badge>}
                      <span>{timeAgo(o.created_at)}</span>
                      {o.invoice_number && <span className="font-semibold text-brand-700">{o.invoice_number}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="hidden md:block">
          <TableWrap>
            <thead className="bg-slate-50/70">
              <tr><Th>Order</Th><Th>Table / type</Th><Th>Waiter</Th><Th>Items</Th><Th>Kitchen</Th><Th>Status</Th><Th className="text-right">Total</Th><Th>Created</Th><Th /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o: any) => {
                const kot = kotSummary(o.ticket_statuses);
                return (
                  <tr key={o.id} onClick={() => setDetailId(o.id)} className="cursor-pointer hover:bg-slate-50/70">
                    <Td>
                      <div className="font-semibold text-slate-900">{o.order_number}</div>
                      <div className="text-[10px] text-slate-400">{o.branch_code ?? o.branch_name}</div>
                    </Td>
                    <Td>{o.table_number ? <span className="font-medium text-slate-800">Table {o.table_number}</span> : <span className="text-slate-500">{humanize(o.order_type)}</span>}</Td>
                    <Td className="text-slate-500">{o.waiter_name ?? "—"}</Td>
                    <Td className="max-w-[220px]"><div className="truncate text-xs text-slate-600" title={o.items_summary ?? ""}>{o.items_summary ?? "—"}</div></Td>
                    <Td>{kot ? <Badge tone={kot === "Ready to serve" ? "green" : kot === "Served" ? "slate" : "blue"}>{kot}</Badge> : <span className="text-xs text-slate-400">—</span>}</Td>
                    <Td><Badge tone={toneForStatus(o.status)} dot>{humanize(o.status)}</Badge></Td>
                    <Td className="text-right font-semibold text-slate-900">{inr(o.total_paise)}</Td>
                    <Td className="text-xs text-slate-500">{timeAgo(o.created_at)}</Td>
                    <Td>
                      {o.invoice_id ? (
                        <Link to={`/invoices/${o.invoice_id}`} onClick={(e) => e.stopPropagation()} className="text-xs font-semibold text-brand-700 hover:underline">{o.invoice_number}</Link>
                      ) : (
                        <span className="text-slate-300">›</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
            </div>
          </>
        )}
        <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
      </SectionCard>

      {/* Order detail */}
      <Modal
        open={!!detailId}
        onClose={() => { setDetailId(null); setDetail(null); }}
        title={detail ? `Order ${detail.order_number}` : `Order ${detailId?.slice(0, 8) ?? ""}…`}
        subtitle={detail ? `${detail.table_number ? `Table ${detail.table_number} · ` : ""}${humanize(detail.order_type)} · ${detail.waiter_name ?? "—"} · ${fmtDateTime(detail.created_at)}` : undefined}
        size="xl"
        footer={
          detail ? (
            <>
              {(detail.status === "OPEN" || detail.status === "BILL_REQUESTED") && can("orders.manage") && (
                <Button variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Ban className="h-3.5 w-3.5" />} onClick={() => setCancelTarget({ kind: "order", label: detail.order_number })}>Cancel order</Button>
              )}
              <div className="flex-1" />
              {detail.status === "OPEN" && can("orders.create", ) && (
                <Button variant="secondary" loading={busy === "bill"} icon={<Send className="h-3.5 w-3.5" />} onClick={requestBill}>Request bill</Button>
              )}
              {detail.status === "OPEN" && can("billing.create") && (
                <Button loading={busy === "invoice"} icon={<ReceiptText className="h-3.5 w-3.5" />} onClick={createInvoice}>Generate invoice</Button>
              )}
              {detail.invoice && (
                <Link to={`/invoices/${detail.invoice.id}`} onClick={() => setDetailId(null)}><Button icon={<FileText className="h-3.5 w-3.5" />}>Open invoice {detail.invoice.invoice_number}</Button></Link>
              )}
            </>
          ) : undefined
        }
      >
        {detailLoading && <LoadingBlock label="Loading order…" />}
        {detail && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Status</p><div className="mt-1"><Badge tone={toneForStatus(detail.status)} dot>{humanize(detail.status)}</Badge></div></div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Source</p><p className="mt-1 text-sm font-medium text-slate-800">{humanize(detail.source)}</p></div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Guests / rounds</p><p className="mt-1 text-sm font-medium text-slate-800">{detail.guest_count ?? "—"} guests · {detail.round_count} round{detail.round_count === 1 ? "" : "s"}</p></div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Running total</p><p className="mt-1 text-sm font-semibold text-slate-900">{inr(detail.total_paise)}</p></div>
            </div>
            {detail.notes && <InfoNote tone="warning"><strong>Order note:</strong> {detail.notes}</InfoNote>}
            {detail.status === "BILL_REQUESTED" && (
              <InfoNote tone="warning">The waiter requested the bill{detail.bill_requested_at ? ` at ${fmtDateTime(detail.bill_requested_at)}` : ""}. Generate the invoice at the billing counter.</InfoNote>
            )}
            {detail.status === "CANCELLED" && <InfoNote tone="warning">This order was cancelled. It stays on record for audit and stock history.</InfoNote>}

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Items</h3>
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <TableWrap>
                  <thead className="bg-slate-50/70"><tr><Th>Item</Th><Th className="text-right">Qty</Th><Th className="text-right">Rate</Th><Th className="text-right">Tax</Th><Th className="text-right">Total</Th><Th>Status</Th><Th /></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.items.map((it: any) => (
                      <tr key={it.id} className={it.status === "CANCELLED" ? "opacity-50" : ""}>
                        <Td>
                          <div className="font-medium text-slate-800">{it.product_name}{it.variant_name ? ` · ${it.variant_name}` : ""}</div>
                          {Array.isArray(it.modifiers) && it.modifiers.length > 0 && <div className="mt-0.5 text-[11px] text-slate-500">{it.modifiers.map((m: any) => m.name).join(", ")}</div>}
                          {it.notes && <div className="mt-0.5 text-[11px] italic text-amber-700">“{it.notes}”</div>}
                          <div className="text-[10px] text-slate-400">Round {it.round_no} · {fmtDateTime(it.created_at)}</div>
                        </Td>
                        <Td className="text-right">{it.quantity}</Td>
                        <Td className="text-right">{inr(it.unit_price_paise)}</Td>
                        <Td className="text-right text-xs">{inr(it.tax_paise)}</Td>
                        <Td className="text-right font-medium">{inr(it.line_total_paise + it.tax_paise)}</Td>
                        <Td><Badge tone={toneForStatus(it.status)}>{humanize(it.status)}</Badge></Td>
                        <Td>
                          {it.status !== "CANCELLED" && (detail.status === "OPEN" || detail.status === "BILL_REQUESTED") && can("orders.manage") && (
                            <button onClick={() => setCancelTarget({ kind: "item", itemId: it.id, label: `${it.quantity} × ${it.product_name}` })} className="text-[11px] font-medium text-red-600 hover:underline">Cancel</button>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              </div>
              <div className="mt-2 flex flex-wrap justify-end gap-x-5 gap-y-1 text-xs text-slate-500">
                <span>Subtotal <strong className="text-slate-800">{inr(detail.subtotal_paise)}</strong></span>
                <span>Discount <strong className="text-slate-800">{inr(detail.discount_paise)}</strong></span>
                <span>Tax <strong className="text-slate-800">{inr(detail.tax_paise)}</strong></span>
                <span>Service <strong className="text-slate-800">{inr(detail.service_charge_paise)}</strong></span>
                <span>Total <strong className="text-slate-900">{inr(detail.total_paise)}</strong></span>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Kitchen tickets</h3>
              {detail.tickets.length === 0 ? <p className="text-xs text-slate-500">No kitchen tickets yet.</p> : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {detail.tickets.map((t: any) => (
                    <div key={t.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">KOT #{t.kot_no} · {t.station_name}</span>
                        <div className="flex gap-1.5"><Badge tone={t.ticket_type === "NEW" ? "blue" : t.ticket_type === "MODIFICATION" ? "red" : "violet"}>{humanize(t.ticket_type)}</Badge><Badge tone={toneForStatus(t.status)}>{humanize(t.status)}</Badge></div>
                      </div>
                      <ul className="mt-2 space-y-1">
                        {t.items?.map((ti: any) => (
                          <li key={ti.id} className="text-xs text-slate-600">
                            <span className="font-medium text-slate-800">{ti.quantity} × {ti.name}{ti.variant_name ? ` (${ti.variant_name})` : ""}</span>
                            {Array.isArray(ti.modifiers) && ti.modifiers.length > 0 && <span className="text-slate-400"> · {ti.modifiers.map((m: any) => m.name).join(", ")}</span>}
                            {ti.notes && <span className="block italic text-amber-700">“{ti.notes}”</span>}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1.5 text-[10px] text-slate-400">Created {fmtDateTime(t.created_at)}{t.served_at ? ` · Served ${fmtDateTime(t.served_at)}` : t.ready_at ? ` · Ready ${fmtDateTime(t.ready_at)}` : ""}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detail.history?.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">History</h3>
                <ol className="space-y-1.5 border-l border-slate-200 pl-4">
                  {detail.history.map((h: any) => (
                    <li key={h.id} className="relative text-xs text-slate-600">
                      <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-brand-500 ring-2 ring-white" />
                      <span className="font-medium text-slate-800">{humanize(h.status)}</span>
                      {h.note ? ` — ${h.note}` : ""} <span className="text-slate-400">· {fmtDateTime(h.created_at)}{h.changed_by_name ? ` · ${h.changed_by_name}` : ""}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel confirm */}
      <Modal
        open={!!cancelTarget}
        onClose={() => { setCancelTarget(null); setCancelReason(""); }}
        title={cancelTarget?.kind === "order" ? "Cancel order" : "Cancel item"}
        subtitle={cancelTarget ? `${cancelTarget.label} — this action is written to the audit log and cannot be undone.` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setCancelTarget(null); setCancelReason(""); }}>Keep it</Button>
            <Button variant="danger" loading={busy === "cancel"} onClick={confirmCancel}>Confirm cancellation</Button>
          </>
        }
      >
        <Field label="Reason" required hint="Manager approval is recorded with your name and the time.">
          <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Customer changed their mind" />
        </Field>
      </Modal>
    </div>
  );
}

function discountPendingMessage(res: any) {
  return res.discountPending ? "Invoice created. The discount is pending manager approval." : "Invoice generated";
}

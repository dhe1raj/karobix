import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, ArrowLeft, BellRing, CheckCircle2, ChevronRight, Clock3, CloudOff, Plus, ReceiptText, RefreshCw, RotateCw, Trash2, UtensilsCrossed, WifiOff,
} from "lucide-react";
import { errorMessage, get, post } from "../../lib/api";
import { useGoSync } from "../../lib/goSync";
import { cacheGet, cacheSet } from "../../lib/offline";
import { elapsedMmSs, fmtDateTime, fmtTime, humanize, inr } from "../../lib/format";
import { useAuth } from "../../lib/auth";
import {
  Badge, Button, KAROBIXEmptyState, KAROBIXLoadingState, KAROBIXNotification, KAROBIXOrderCard, KAROBIXStatusBadge, cx,
} from "../../components/karobix";
import { Spinner } from "../../components/ui";
import type { PendingOrder } from "../../lib/offline";

const OPEN = ["OPEN", "BILL_REQUESTED"];

function ticketSummary(order: any): { label: string; tone: "green" | "amber" | "blue" | "slate" | "red" } {
  const raw = String(order.ticket_statuses ?? "");
  if (!raw) return { label: "KOT created", tone: "blue" };
  const list = raw.split(",").filter(Boolean);
  if (list.includes("NEW")) return { label: "In kitchen · new", tone: "amber" };
  if (list.includes("ACCEPTED") || list.includes("PREPARING")) return { label: "Preparing", tone: "blue" };
  if (list.includes("READY")) return { label: "Ready to serve", tone: "green" };
  if (list.every((s) => s === "SERVED")) return { label: "Served", tone: "slate" };
  return { label: humanize(list[0]), tone: "blue" };
}

export default function GoOrdersPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { online, pending, syncing, syncNow, removePending } = useGoSync();
  const { me, branchId } = useAuth();
  const activeBranch = branchId ?? me?.branchId ?? me?.branches?.[0]?.id ?? "";
  const orderId = params.get("orderId");

  // ---------- Detail view ----------
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  // ---------- List view ----------
  const [list, setList] = useState<any[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [fromCache, setFromCache] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const loadList = useCallback(async (silent = false) => {
    if (!silent) setListLoading(true);
    setListError(null);
    try {
      const res = await get("/api/orders?status=ACTIVE&limit=100");
      setList(res.items ?? []);
      setFromCache(null);
      cacheSet(`go:orders:${activeBranch}`, res.items ?? []);
    } catch (e) {
      const cached = await cacheGet<any[]>(`go:orders:${activeBranch}`);
      if (cached) { setList(cached.value); setFromCache(cached.savedAt); } else setListError(errorMessage(e));
    } finally { setListLoading(false); }
  }, [activeBranch]);

  const loadDetail = useCallback(async (id: string, silent = false) => {
    if (!silent) { setDetailLoading(true); setDetail(null); }
    setDetailError(null);
    try {
      const res = await get(`/api/orders/${id}`);
      setDetail(res.order);
    } catch (e) {
      if (!silent) setDetailError(errorMessage(e));
    } finally { setDetailLoading(false); }
  }, []);

  useEffect(() => {
    if (orderId) loadDetail(orderId);
    else loadList();
  }, [orderId, loadDetail, loadList]);

  // Polling while an order or list is on screen.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      if (orderId) { loadDetail(orderId, true); } else { loadList(true); }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [orderId, loadDetail, loadList]);

  useEffect(() => {
    if (!orderId) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [orderId]);

  const retrySync = async () => {
    setSyncMessage(null);
    const r = await syncNow();
    if (r.synced > 0) setSyncMessage(`${r.synced} order${r.synced === 1 ? "" : "s"} sent to the kitchen and removed from the queue.`);
    else if (r.failed > 0) setSyncMessage(`${r.failed} order${r.failed === 1 ? "" : "s"} could not sync - read the message below.`);
    else if (!navigator.onLine) setSyncMessage("Still offline. The queue will sync when internet returns.");
    else setSyncMessage("Nothing new synced.");
  };

  const requestBill = async () => {
    if (!orderId) return;
    setBusy("bill");
    try {
      const res = await post(`/api/orders/${orderId}/request-bill`, {});
      setDetail(res.order);
      setSyncMessage(null);
    } catch (e) { setDetailError(errorMessage(e)); } finally { setBusy(null); }
  };

  const queued = pending;

  // ======================= DETAIL VIEW =======================
  if (orderId) {
    const items: any[] = (detail?.items ?? []).filter((i: any) => i.status !== "CANCELLED");
    const cancelledItems: any[] = (detail?.items ?? []).filter((i: any) => i.status === "CANCELLED");
    const tickets: any[] = detail?.tickets ?? [];
    const isOpen = detail && OPEN.includes(detail.status);
    const rounds = [...new Set(items.map((i) => i.round_no ?? 1))].sort((a, b) => Number(a) - Number(b));
    const invoice = detail?.invoice;
    const readyCount = items.filter((i) => i.status === "READY" || i.status === "SERVED").length;
    const pendingCount = items.filter((i) => i.status !== "READY" && i.status !== "SERVED").length;

    return (
      <div className="min-h-full bg-canvas pb-8">
        <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-white px-4 py-3">
          <button onClick={() => navigate("/go/orders")} className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-[10px] text-muted active:bg-brand-50" aria-label="Back to orders"><ArrowLeft className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-bold tracking-tight text-ink-900">{detail ? detail.order_number : "Order"}</h1>
            <p className="truncate text-[11px] text-muted">{detail ? `${detail.table_number ? `Table ${detail.table_number} · ` : ""}${humanize(detail.order_type)} · placed ${fmtTime(detail.created_at)}` : "Loading…"}</p>
          </div>
          <button onClick={() => loadDetail(orderId)} className="flex h-9 w-9 items-center justify-center rounded-[10px] text-muted active:bg-brand-50" aria-label="Refresh order">{detailLoading ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}</button>
        </div>

        {detailError && <KAROBIXNotification tone="error" className="mx-4 mt-4"> {detailError} <button onClick={() => loadDetail(orderId)} className="ml-1 font-bold underline">Try again</button></KAROBIXNotification>}
        {!detail && !detailError && <KAROBIXLoadingState label="Loading order…" />}

        {detail && (
          <div className="space-y-3 px-4 pt-4">
            {/* Status card */}
            <div className={cx(
              "rounded-[10px] border p-4 shadow-[0_1px_3px_rgba(41,37,33,0.05)]",
              detail.status === "BILL_REQUESTED" ? "border-amber-200 bg-amber-50" : detail.status === "OPEN" ? "border-brand-200 bg-white" : "border-line bg-white",
            )}>
              <div className="flex items-center justify-between gap-2">
                <KAROBIXStatusBadge status={detail.status} label={detail.status === "OPEN" ? "Open" : detail.status === "BILL_REQUESTED" ? "Bill requested" : undefined} />
                <span className="flex items-center gap-1 text-[11px] font-semibold text-muted"><Clock3 className="h-3.5 w-3.5" /> {elapsedMmSs(detail.created_at, nowMs)}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-600">
                {detail.status === "OPEN" && "Order is with the kitchen. Status updates appear here automatically every few seconds."}
                {detail.status === "BILL_REQUESTED" && "Bill requested. The cashier has been notified and will generate the invoice. You can still add items."}
                {detail.status === "COMPLETED" && "Order completed and settled."}
                {detail.status === "CANCELLED" && "Order cancelled."}
              </p>
              {items.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone="green" dot>{readyCount} ready / served</Badge>
                  <Badge tone="amber" dot>{pendingCount} in kitchen</Badge>
                </div>
              )}
              <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                <span className="text-xs font-medium text-muted">Order total</span>
                <span className="text-xl font-extrabold tracking-tight text-ink-900">{inr(detail.total_paise)}</span>
              </div>
            </div>

            {invoice && (
              <button onClick={() => navigate("/go/orders")} className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-line bg-white px-4 py-3 text-left active:bg-brand-50/60">
                <span className="flex min-w-0 items-center gap-2.5 text-sm"><ReceiptText className="h-4 w-4 shrink-0 text-brand-500" /><span className="min-w-0"><span className="block truncate font-bold text-ink-900">Invoice {invoice.invoice_number}</span><span className="text-[11px] text-muted">{inr(invoice.total_paise)} · paid {inr(invoice.paid_paise)}</span></span></span>
                <KAROBIXStatusBadge status={invoice.status} />
              </button>
            )}

            {/* Kitchen / ticket progress */}
            {tickets.length > 0 && (
              <div className="rounded-[10px] border border-line bg-white p-4">
                <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><UtensilsCrossed className="h-4 w-4 text-brand-500" /> Kitchen tickets</h2>
                <div className="mt-2.5 space-y-2">
                  {tickets.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 rounded-[10px] bg-canvas px-3 py-2.5 ring-1 ring-line">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink-900">KOT #{t.kot_no}{t.ticket_type !== "NEW" ? ` · ${humanize(t.ticket_type)}` : ""}</p>
                        <p className="truncate text-[11px] text-muted">{t.station_name ?? "Kitchen"}{(t.items ?? []).length ? ` · ${t.items.map((i: any) => `${i.product_name ?? i.name} ×${i.quantity}`).join(", ")}` : ""}</p>
                      </div>
                      <KAROBIXStatusBadge status={t.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Items by round */}
            <div className="rounded-[10px] border border-line bg-white p-4">
              <h2 className="text-sm font-bold text-ink-900">Items <span className="ml-1 text-xs font-normal text-muted">{detail.round_count ?? rounds.length} round{(detail.round_count ?? rounds.length) === 1 ? "" : "s"}</span></h2>
              {rounds.map((rn) => (
                <div key={rn} className="mt-3">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Round {rn}</p>
                  <ul className="divide-y divide-line">
                    {items.filter((i) => (i.round_no ?? 1) === rn).map((i) => (
                      <li key={i.id} className="flex items-start justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-ink-900">{i.product_name}{i.variant_name ? ` (${i.variant_name})` : ""} <span className="font-normal text-muted">×{i.quantity}</span></p>
                          {(i.modifiers ?? []).length > 0 && <p className="text-[11px] text-muted">+ {(i.modifiers ?? []).map((m: any) => (typeof m === "string" ? m : m.name)).join(", ")}</p>}
                          {i.notes && <p className="text-[11px] italic text-amber-700">“{i.notes}”</p>}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                          <p className="text-[13px] font-bold text-ink-900">{inr(i.line_total_paise + i.tax_paise)}</p>
                          <KAROBIXStatusBadge status={i.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {cancelledItems.length > 0 && <p className="mt-2 text-[11px] text-muted">{cancelledItems.length} cancelled item{cancelledItems.length === 1 ? "" : "s"} hidden.</p>}
            </div>

            {/* Actions */}
            {isOpen && (
              <div className="sticky bottom-0 z-20 grid grid-cols-2 gap-2 border-t border-line bg-canvas pb-2 pt-3">
                <Button variant="secondary" size="lg" onClick={() => navigate(`/go/menu?orderId=${detail.id}&tableId=${detail.table_id ?? ""}&table=${encodeURIComponent(detail.table_number ?? "")}`)} icon={<Plus className="h-4 w-4" />}>Add items</Button>
                {detail.status === "OPEN" ? (
                  <Button size="lg" loading={busy === "bill"} onClick={requestBill} icon={<BellRing className="h-4 w-4" />}>Request bill</Button>
                ) : (
                  <Button variant="secondary" size="lg" disabled icon={<CheckCircle2 className="h-4 w-4" />}>Bill requested</Button>
                )}
              </div>
            )}
            {!isOpen && (
              <Button variant="secondary" size="lg" block onClick={() => navigate("/go/tables")}>Back to tables</Button>
            )}
          </div>
        )}
      </div>
    );
  }

  // ======================= LIST VIEW =======================
  const active = list ?? [];
  return (
    <div className="min-h-full space-y-4 bg-canvas px-4 py-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-bold tracking-tight text-ink-900">Orders</h1>
          <p className="text-[11px] text-muted">Your active orders and unsynced orders on this phone</p>
        </div>
        <button type="button" onClick={() => { loadList(); }} className="flex min-h-[44px] items-center gap-1.5 rounded-[7px] border border-line-strong bg-white px-3 text-[12px] font-semibold text-ink-800 active:bg-brand-50" aria-label="Refresh orders">
          {listLoading ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh
        </button>
      </div>

      {/* Unsynced queue */}
      {queued.length > 0 && (
        <section className="rounded-[10px] border border-amber-300 bg-amber-50/70 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900"><CloudOff className="h-4 w-4 shrink-0" /> Not yet in the kitchen · {queued.length}</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-800">These orders are saved on this phone only. They reach the kitchen after the server confirms them.</p>
            </div>
            <Button size="sm" variant={online ? "primary" : "secondary"} loading={syncing} disabled={!online} onClick={retrySync} icon={<RotateCw className="h-3.5 w-3.5" />}>Sync</Button>
          </div>
          {syncMessage && <p className="mt-2 rounded-[10px] bg-white/80 px-3 py-2 text-[11px] font-semibold text-amber-900">{syncMessage}</p>}
          {fromCache && <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-800"><WifiOff className="h-3.5 w-3.5" /> Active orders list is from {fmtTime(fromCache)}.</p>}
          <ul className="mt-3 space-y-2">
            {queued.map((p: PendingOrder) => (
              <li key={p.clientUuid} className="rounded-[10px] border border-amber-200/80 bg-white px-3.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-ink-900">{p.tableNumber ? `Table ${p.tableNumber}` : humanize(p.orderType)} <span className="font-normal text-muted">· {p.items.length} line{p.items.length === 1 ? "" : "s"}</span></p>
                    <p className="mt-0.5 text-[11px] text-muted">Saved {fmtTime(p.createdAt)}{p.estimatedPaise ? ` · est. ${inr(p.estimatedPaise)}` : ""}</p>
                    {p.notes && <p className="mt-0.5 text-[11px] italic text-muted">“{p.notes}”</p>}
                  </div>
                  <Badge tone={p.error ? "red" : "amber"}>{p.error ? "Needs attention" : "Waiting to sync"}</Badge>
                </div>
                {p.error && (
                  <div className="mt-2 flex items-start gap-2 rounded-[10px] bg-red-50 px-3 py-2 text-[11px] text-red-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="flex-1"><strong>Not synced:</strong> {p.error}{p.errorCode === "TABLE_OCCUPIED" ? " Ask the cashier or manager, then remove this queued order." : ""}</span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-muted">ID {p.clientUuid.slice(0, 8)}</span>
                  <button onClick={() => removePending(p.clientUuid)} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold text-red-600 active:bg-red-50"><Trash2 className="h-3.5 w-3.5" /> Remove from phone</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {listError && !list && (
        <KAROBIXNotification tone="error">{listError} <button onClick={() => loadList()} className="font-bold underline">Retry</button></KAROBIXNotification>
      )}

      {listLoading && !list ? (
        <KAROBIXLoadingState label="Loading orders…" />
      ) : active.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-line bg-white">
          <KAROBIXEmptyState
            icon={<UtensilsCrossed className="h-5 w-5" />}
            title="No active orders"
            description="Pick a free table and start taking an order."
            action={<Button size="sm" onClick={() => navigate("/go/tables")}>Go to tables</Button>}
          />
        </div>
      ) : (
        <ul className="space-y-2.5">
          {active.map((o: any) => {
            const ts = ticketSummary(o);
            return (
              <li key={o.id}>
                <KAROBIXOrderCard
                  title={o.order_number}
                  status={o.status}
                  statusLabel={o.status === "OPEN" ? "Open" : o.status === "BILL_REQUESTED" ? "Bill requested" : undefined}
                  subtitle={
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-800">{o.table_number ? `Table ${o.table_number}` : humanize(o.order_type)}</span>
                      <span className="truncate">{o.items_summary || `${o.item_count} items`}</span>
                    </span>
                  }
                  meta={
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="flex items-center gap-1"><Clock3 className="h-3 w-3" /> {fmtDateTime(o.created_at)}</span>
                      <Badge tone={ts.tone}>{ts.label}</Badge>
                    </span>
                  }
                  total={inr(o.total_paise)}
                  accent={o.status === "BILL_REQUESTED" ? "warning" : "neutral"}
                  onClick={() => { setParams({ orderId: o.id }); }}
                />
              </li>
            );
          })}
        </ul>
      )}
      <p className="flex items-center justify-center gap-1.5 pt-1 text-center text-[10px] text-muted"><ChevronRight className="h-3 w-3" /> Showing your own orders. Updates every 10 seconds while online.</p>
    </div>
  );
}

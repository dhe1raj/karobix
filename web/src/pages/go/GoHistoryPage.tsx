import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, ChevronDown, ChevronUp, Clock3, History, RefreshCw } from "lucide-react";
import { errorMessage, get } from "../../lib/api";
import { fmtDateTime, humanize, inr } from "../../lib/format";
import { Button, Spinner, cx } from "../../components/ui";
import { KAROBIXEmptyState, KAROBIXLoadingState, KAROBIXStatusBadge } from "../../components/karobix";

const PAGE = 20;

export default function GoHistoryPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async (offset: number, append: boolean) => {
    if (append) setLoadingMore(true); else setLoading(true);
    setError(null);
    try {
      const res = await get(`/api/orders?status=COMPLETED,CANCELLED&limit=${PAGE}&offset=${offset}`);
      setTotal(res.total ?? 0);
      setItems((cur) => (append ? [...cur, ...(res.items ?? [])] : res.items ?? []));
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); setLoadingMore(false); }
  }, []);

  useEffect(() => { load(0, false); }, [load]);

  const toggle = async (id: string) => {
    if (openId === id) { setOpenId(null); setDetail(null); return; }
    setOpenId(id); setDetail(null); setDetailLoading(true);
    try {
      const res = await get(`/api/orders/${id}`);
      setDetail(res.order);
    } catch { setDetail(null); } finally { setDetailLoading(false); }
  };

  return (
    <div className="min-h-full bg-canvas px-4 py-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[15px] font-bold tracking-tight text-slate-900">Order history</h1>
          <p className="text-[11px] text-slate-500">Your completed and cancelled orders</p>
        </div>
        <button onClick={() => { setOpenId(null); load(0, false); }} className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 active:bg-slate-100" aria-label="Refresh history">
          {loading ? <Spinner className="h-3.5 w-3.5 text-brand-600" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh
        </button>
      </div>

      {error && <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">{error} <button onClick={() => load(0, false)} className="font-semibold underline">Retry</button></div>}

      {loading && items.length === 0 ? (
        <KAROBIXLoadingState label="Loading history…" />
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-line bg-white">
          <KAROBIXEmptyState
            icon={<History className="h-5 w-5" />}
            title="No finished orders yet"
            description="Orders appear here after the cashier settles the bill or the order is cancelled."
          />
        </div>
      ) : (
        <>
          <ul className="mt-4 space-y-2.5">
            {items.map((o) => {
              const open = openId === o.id;
              return (
                <li key={o.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <button onClick={() => toggle(o.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold tracking-tight text-slate-900">{o.order_number}</span>
                        <span className="rounded-md bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-800">{o.table_number ? `Table ${o.table_number}` : humanize(o.order_type)}</span>
                        <KAROBIXStatusBadge status={o.status} />
                        {o.invoice_number && <KAROBIXStatusBadge status={o.invoice_status} label={o.invoice_number} dot={false} />}
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500">{o.items_summary || `${o.item_count} items`}</p>
                      <div className="mt-1 flex items-center gap-2.5 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-800">{inr(o.total_paise)}</span>
                        <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {fmtDateTime(o.created_at)}</span>
                      </div>
                    </div>
                    {open ? <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />}
                  </button>
                  {open && (
                    <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3">
                      {detailLoading ? <div className="flex justify-center py-3"><Spinner className="h-4 w-4 text-brand-600" /></div> : detail ? (
                        <>
                          <ul className="divide-y divide-slate-200/70">
                            {(detail.items ?? []).map((i: any) => (
                              <li key={i.id} className={cx("flex items-start justify-between gap-3 py-1.5 text-xs", i.status === "CANCELLED" && "text-slate-400 line-through")}>
                                <span className="min-w-0">{i.product_name}{i.variant_name ? ` (${i.variant_name})` : ""} ×{i.quantity}{i.notes ? <span className="block text-[10px] italic text-amber-700 no-underline">“{i.notes}”</span> : null}</span>
                                <span className="shrink-0 font-medium tabular-nums text-slate-700">{inr(i.line_total_paise + i.tax_paise)}</span>
                              </li>
                            ))}
                          </ul>
                          <div className="mt-2 space-y-1 border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                            <div className="flex justify-between"><span>Subtotal</span><span>{inr(detail.subtotal_paise)}</span></div>
                            {detail.discount_paise > 0 && <div className="flex justify-between"><span>Discount</span><span>− {inr(detail.discount_paise)}</span></div>}
                            <div className="flex justify-between"><span>Tax</span><span>{inr(detail.tax_paise)}</span></div>
                            {detail.service_charge_paise > 0 && <div className="flex justify-between"><span>Service charge</span><span>{inr(detail.service_charge_paise)}</span></div>}
                            <div className="flex justify-between text-xs font-bold text-slate-900"><span>Total</span><span>{inr(detail.total_paise)}</span></div>
                            {detail.invoice && (
                              <div className="mt-1 flex items-center justify-between pt-1">
                                <span>Invoice <span className="font-semibold text-slate-700">{detail.invoice.invoice_number}</span></span>
                                <KAROBIXStatusBadge status={detail.invoice.status} />
                              </div>
                            )}
                          </div>
                          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-400"><Clock3 className="h-3 w-3" /> Order taken {fmtDateTime(detail.created_at)}{detail.waiter_name ? ` by ${detail.waiter_name}` : ""}</p>
                          {detail.invoice && <button onClick={() => navigate("/go/orders")} className="mt-2 text-[11px] font-semibold text-brand-700">See active orders</button>}
                        </>
                      ) : <p className="py-2 text-center text-[11px] text-slate-400">Details are not available offline.</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-col items-center gap-2">
            <p className="text-[11px] text-slate-400">Showing {items.length} of {total} orders</p>
            {items.length < total && <Button size="sm" variant="secondary" loading={loadingMore} onClick={() => load(items.length, true)}>Load more</Button>}
          </div>
        </>
      )}
    </div>
  );
}

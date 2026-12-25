import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Armchair, CalendarClock, ChevronRight, Clock3, RefreshCw, ShoppingBag, Users, WifiOff } from "lucide-react";
import { errorMessage, get } from "../../lib/api";
import { fmtTime, inr } from "../../lib/format";
import { cacheGet, cacheSet } from "../../lib/offline";
import { useGoSync } from "../../lib/goSync";
import { useAuth } from "../../lib/auth";
import {
  Button, KAROBIXBottomSheet, KAROBIXEmptyState, KAROBIXHeader, KAROBIXLoadingState, KAROBIXNotification, cx,
} from "../../components/karobix";
import { Spinner } from "../../components/ui";

// Each status uses a left edge rule, a plain-language tag and a tint. Colour never carries the meaning alone.
const STATUS_STYLE: Record<string, { tile: string; edge: string; tag: string; label: string }> = {
  AVAILABLE: { tile: "border-line bg-white active:bg-emerald-50", edge: "bg-emerald-600", tag: "bg-emerald-50 text-emerald-800", label: "Available" },
  OCCUPIED: { tile: "border-line bg-brand-50/80 active:bg-brand-100", edge: "bg-brand-600", tag: "bg-white text-brand-800", label: "Occupied" },
  BILL_PENDING: { tile: "border-line bg-amber-50 active:bg-amber-100", edge: "bg-amber-600", tag: "bg-white text-amber-800", label: "Bill requested" },
  RESERVED: { tile: "border-line bg-violet-50/70 active:bg-violet-100", edge: "bg-violet-500", tag: "bg-white text-violet-800", label: "Reserved" },
};

export default function GoTablesPage() {
  const navigate = useNavigate();
  const { online } = useGoSync();
  const { me, branchId } = useAuth();
  const activeBranch = branchId ?? me?.branchId ?? me?.branches?.[0]?.id ?? "";
  const cacheKey = `go:tables:${activeBranch}`;
  const [data, setData] = useState<any>(null);
  const [fromCache, setFromCache] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reserved, setReserved] = useState<any | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await get("/api/tables");
      setData(res);
      setFromCache(null);
      cacheSet(cacheKey, res);
    } catch (e) {
      const cached = await cacheGet<any>(cacheKey);
      if (cached) { setData(cached.value); setFromCache(cached.savedAt); }
      else setError(errorMessage(e));
    } finally { setLoading(false); }
  }, [cacheKey]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onFocus = () => { if (navigator.onLine) load(true); };
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => { if (navigator.onLine) load(true); }, 20000);
    return () => { window.removeEventListener("focus", onFocus); window.clearInterval(timer); };
  }, [load]);

  const tables: any[] = data?.tables ?? [];
  const summary = data?.summary ?? { total: 0, available: 0, occupied: 0, reserved: 0, billPending: 0 };

  const areas = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const t of tables) {
      const key = t.area_name ?? "Floor";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return [...map.entries()];
  }, [tables]);

  const tapTable = (t: any) => {
    if (t.status === "AVAILABLE") {
      navigate(`/go/menu?tableId=${t.id}&table=${encodeURIComponent(t.table_number)}`);
    } else if (t.status === "RESERVED") {
      setReserved(t);
    } else {
      navigate(`/go/orders?orderId=${t.open_order_id}`);
    }
  };

  return (
    <div className="min-h-full bg-canvas pb-6">
      <div className="kb-go-tables-top sticky top-0 z-10 border-b border-line bg-white">
        <div className="kb-go-tables-head flex items-end justify-between gap-2 px-4 pb-2 pt-3">
          <KAROBIXHeader
            title="Tables"
            subtitle={data?.branch?.name ?? me?.branches?.[0]?.name ?? "Floor plan"}
          />
          <button type="button" onClick={() => load()} className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[7px] border border-line-strong bg-white px-3 text-[12px] font-semibold text-ink-800 active:bg-brand-50" aria-label="Refresh tables">
            {loading ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />} Refresh
          </button>
        </div>
        {/* Floor ledger: one line per state instead of four coloured boxes. */}
        <dl className="kb-go-ledger grid grid-cols-4 divide-x divide-line border-y border-line bg-canvas/60">
          {[
            { l: "Free", v: summary.available, dot: "bg-emerald-600", strong: "text-ink-900" },
            { l: "Occupied", v: summary.occupied, dot: "bg-brand-600", strong: "text-ink-900" },
            { l: "Bill due", v: summary.billPending, dot: "bg-amber-600", strong: summary.billPending ? "text-amber-800" : "text-ink-900" },
            { l: "Reserved", v: summary.reserved, dot: "bg-violet-500", strong: "text-ink-900" },
          ].map((st) => (
            <div key={st.l} className="px-2 py-2 text-center">
              <dd className={cx("kb-num text-[19px] font-bold leading-tight", st.strong)}>{st.v}</dd>
              <dt className="mt-0.5 flex items-center justify-center gap-1 text-[11px] font-medium text-muted"><span className={cx("h-1.5 w-1.5 rounded-full", st.dot)} aria-hidden="true" />{st.l}</dt>
            </div>
          ))}
        </dl>
        <div className="kb-go-takeaway px-4 py-2.5">
          <button
            type="button"
            onClick={() => navigate("/go/menu")}
            className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-[8px] bg-ink-900 px-4 text-[13px] font-semibold text-white active:bg-ink-800"
          >
            <span className="flex items-center gap-2"><ShoppingBag className="h-4 w-4 text-brand-300" aria-hidden="true" /> New takeaway order</span>
            <ChevronRight className="h-4 w-4 text-[#C4B8AD]" aria-hidden="true" />
          </button>
        </div>
      </div>

      {fromCache && (
        <KAROBIXNotification tone="warning" className="mx-4 mt-3 rounded-[10px]">
          <span className="flex items-start gap-1.5"><WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Showing saved tables from {fmtTime(fromCache)}. Status may be out of date.</span>
        </KAROBIXNotification>
      )}
      {error && <div className="p-4"><KAROBIXNotification tone="error">{error}</KAROBIXNotification></div>}

      {loading && !data ? (
        <KAROBIXLoadingState label="Loading tables…" />
      ) : tables.length === 0 && !error ? (
        <KAROBIXEmptyState icon={<Armchair className="h-5 w-5" />} title="No tables yet" description="Ask your manager to add tables for this branch." />
      ) : (
        <div className="space-y-5 px-4 pt-4">
          {areas.map(([area, list]) => (
            <section key={area}>
              <div className="mb-2 flex items-baseline justify-between border-b border-line pb-1.5">
                <h2 className="text-[13px] font-bold text-ink-900">{area}</h2>
                <span className="kb-num text-[11.5px] font-medium text-muted">{list.length} table{list.length === 1 ? "" : "s"}</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 min-[400px]:grid-cols-3 min-[560px]:grid-cols-4">
                {list.map((t) => {
                  const st = STATUS_STYLE[t.status] ?? STATUS_STYLE.AVAILABLE;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => tapTable(t)}
                      className={cx("relative flex min-h-[124px] flex-col justify-between overflow-hidden rounded-[10px] border py-3 pl-4 pr-3 text-left transition-colors", st.tile)}
                    >
                      <span className={cx("absolute inset-y-0 left-0 w-[4px]", st.edge)} aria-hidden="true" />
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="kb-num text-[26px] font-bold leading-none tracking-tight text-ink-900">{t.table_number}</span>
                        <span className={cx("shrink-0 rounded-[4px] px-1.5 py-0.5 text-[10.5px] font-bold", st.tag)}>{st.label}</span>
                      </div>
                      <div className="min-w-0">
                        {t.status === "OCCUPIED" || t.status === "BILL_PENDING" ? (
                          <>
                            <div className="kb-num truncate text-[16px] font-bold leading-tight text-ink-900">{inr(t.open_order_total)}</div>
                            <div className="mt-0.5 truncate text-[11.5px] font-medium text-ink-700">{t.item_count ? `${t.item_count} item${t.item_count === 1 ? "" : "s"}` : "Open order"}{t.waiter_name ? ` · ${t.waiter_name.split(" ")[0]}` : ""}</div>
                          </>
                        ) : t.status === "RESERVED" ? (
                          <>
                            <div className="truncate text-[12px] font-semibold text-ink-800">{t.reservation_name}</div>
                            <div className="mt-0.5 text-[11.5px] text-ink-700">{fmtTime(t.reservation_at)} · {t.reservation_party_size ?? "-"} guests</div>
                          </>
                        ) : (
                          <div className="flex items-center gap-1 text-[12px] font-medium text-ink-600"><Users className="h-3.5 w-3.5" aria-hidden="true" /> {t.capacity ?? t.seats ?? "-"} seats · tap to start</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <p className="flex items-start gap-2 border-t border-line pt-3 text-[11.5px] leading-relaxed text-muted">
            <Armchair className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700" aria-hidden="true" /> Tap a free table to start an order. Tap an occupied table to see or add items. A table becomes free after the cashier settles the bill.
          </p>
        </div>
      )}

      {/* Reserved sheet */}
      <KAROBIXBottomSheet
        open={!!reserved}
        onClose={() => setReserved(null)}
        title={reserved ? `Table ${reserved.table_number} is reserved` : ""}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setReserved(null)}>Close</Button>
            <Button onClick={() => { if (reserved) navigate(`/go/menu?tableId=${reserved.id}&table=${encodeURIComponent(reserved.table_number)}`); }}>Start order <ChevronRight className="h-4 w-4" /></Button>
          </div>
        }
      >
        {reserved && (
          <div className="space-y-3 pb-2">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-[10px] bg-violet-100 text-violet-700"><CalendarClock className="h-5 w-5" /></div>
              <p className="text-sm text-ink-700">{reserved.reservation_name} · {reserved.reservation_party_size ?? "-"} guests · {fmtTime(reserved.reservation_at)}</p>
            </div>
            <p className="flex items-start gap-2 rounded-[10px] bg-canvas px-3.5 py-3 text-xs leading-relaxed text-muted ring-1 ring-line">
              <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> You can still seat walk-in guests on this table. The reservation stays on record until the host or manager updates it.
            </p>
            {!online && <KAROBIXNotification tone="warning">You are offline. New orders taken now stay on this phone until the server confirms them.</KAROBIXNotification>}
          </div>
        )}
      </KAROBIXBottomSheet>
    </div>
  );
}

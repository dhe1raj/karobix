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

const STATUS_STYLE: Record<string, { tile: string; dot: string; label: string }> = {
  AVAILABLE: { tile: "border-emerald-200 bg-emerald-50/60 active:bg-emerald-100", dot: "bg-emerald-500", label: "Available" },
  OCCUPIED: { tile: "border-brand-200 bg-brand-50 active:bg-brand-100", dot: "bg-brand-500", label: "Occupied" },
  BILL_PENDING: { tile: "border-amber-300 bg-amber-50 active:bg-amber-100", dot: "bg-amber-500", label: "Bill requested" },
  RESERVED: { tile: "border-violet-200 bg-violet-50/70 active:bg-violet-100", dot: "bg-violet-500", label: "Reserved" },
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
      <div className="sticky top-0 z-10 border-b border-line bg-white/95 px-4 py-3 backdrop-blur">
        <KAROBIXHeader
          title="Tables"
          subtitle={data?.branch?.name ?? me?.branches?.[0]?.name ?? "Floor plan"}
          trailing={
            <button onClick={() => load()} className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px] font-bold text-ink-700 active:bg-brand-50" aria-label="Refresh tables">
              {loading ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh
            </button>
          }
        />
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {[
            { l: "Free", v: summary.available, c: "text-emerald-700 bg-emerald-50 border-emerald-200" },
            { l: "Occupied", v: summary.occupied, c: "text-brand-800 bg-brand-50 border-brand-200" },
            { l: "Bill due", v: summary.billPending, c: "text-amber-800 bg-amber-50 border-amber-200" },
            { l: "Reserved", v: summary.reserved, c: "text-violet-700 bg-violet-50 border-violet-200" },
          ].map((s) => (
            <div key={s.l} className={cx("rounded-xl border px-2 py-1.5 text-center", s.c)}>
              <div className="text-base font-extrabold leading-tight">{s.v}</div>
              <div className="text-[10px] font-semibold leading-tight opacity-80">{s.l}</div>
            </div>
          ))}
        </div>
        <button
          onClick={() => navigate("/go/menu")}
          className="mt-2.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand-300 bg-brand-50/60 text-xs font-bold text-brand-800 active:bg-brand-100"
        >
          <ShoppingBag className="h-4 w-4" /> New takeaway order
        </button>
      </div>

      {fromCache && (
        <KAROBIXNotification tone="warning" className="mx-4 mt-3 rounded-2xl">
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
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{area}</h2>
                <span className="text-[10px] font-medium text-muted">{list.length} table{list.length === 1 ? "" : "s"}</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 min-[400px]:grid-cols-3 min-[560px]:grid-cols-4">
                {list.map((t) => {
                  const st = STATUS_STYLE[t.status] ?? STATUS_STYLE.AVAILABLE;
                  return (
                    <button
                      key={t.id}
                      onClick={() => tapTable(t)}
                      className={cx("relative flex min-h-[112px] flex-col justify-between rounded-2xl border p-3 text-left transition-colors active:scale-[0.99]", st.tile)}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-[22px] font-extrabold leading-none tracking-tight text-ink-900">{t.table_number}</span>
                        <span className={cx("mt-1 h-2.5 w-2.5 rounded-full ring-2 ring-white/70", st.dot)} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[10px] font-bold uppercase tracking-wide text-ink-600">{st.label}</div>
                        {t.status === "OCCUPIED" || t.status === "BILL_PENDING" ? (
                          <div className="mt-0.5 truncate text-[12px] font-bold text-ink-900">{inr(t.open_order_total)}{t.item_count ? ` · ${t.item_count} item${t.item_count === 1 ? "" : "s"}` : ""}</div>
                        ) : t.status === "RESERVED" ? (
                          <div className="mt-0.5 truncate text-[11px] font-semibold text-ink-700">{t.reservation_name} · {fmtTime(t.reservation_at)}</div>
                        ) : (
                          <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-ink-600"><Users className="h-3 w-3" /> {t.capacity ?? t.seats ?? "—"} seats</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <p className="flex items-start gap-1.5 rounded-2xl bg-white px-3.5 py-3 text-[11px] leading-relaxed text-muted ring-1 ring-line">
            <Armchair className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> Tap a free table to start an order. Tap an occupied table to see or add items. Tables become free again after the cashier settles the bill.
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
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><CalendarClock className="h-5 w-5" /></div>
              <p className="text-sm text-ink-700">{reserved.reservation_name} · {reserved.reservation_party_size ?? "—"} guests · {fmtTime(reserved.reservation_at)}</p>
            </div>
            <p className="flex items-start gap-2 rounded-xl bg-canvas px-3.5 py-3 text-xs leading-relaxed text-muted ring-1 ring-line">
              <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> You can still seat walk-in guests on this table. The reservation stays on record until the host or manager updates it.
            </p>
            {!online && <KAROBIXNotification tone="warning">You are offline. New orders taken now stay on this phone until the server confirms them.</KAROBIXNotification>}
          </div>
        )}
      </KAROBIXBottomSheet>
    </div>
  );
}

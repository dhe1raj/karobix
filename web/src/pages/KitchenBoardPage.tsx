import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, BellRing, Check, ChefHat, Clock3, LogOut, Printer, RefreshCw } from "lucide-react";
import { errorMessage, get, patch } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { elapsedMmSs, fmtDateTime } from "../lib/format";
import { BRAND } from "../config";
import { Badge, Button, EmptyState, ErrorBanner, LoadingBlock, cx, toneForStatus } from "../components/ui";
import { KAROBIXNotification } from "../components/karobix";

const NEXT_ACTION: Record<string, { status: string; label: string }> = {
  NEW: { status: "ACCEPTED", label: "Accept ticket" },
  ACCEPTED: { status: "PREPARING", label: "Start preparing" },
  PREPARING: { status: "READY", label: "Mark ready" },
  READY: { status: "SERVED", label: "Mark served" },
};

const STATUS_ACCENT: Record<string, string> = {
  NEW: "bg-brand-500",
  ACCEPTED: "bg-[#8C6A4F]",
  PREPARING: "bg-amber-500",
  READY: "bg-emerald-500",
  SERVED: "bg-slate-400",
};

const STATUS_TONE: Record<string, "green" | "amber" | "red" | "blue" | "slate" | "teal"> = {
  NEW: "teal",
  ACCEPTED: "amber",
  PREPARING: "amber",
  READY: "green",
  SERVED: "slate",
};

export default function KitchenBoardPage() {
  const { me, branchId, can, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [stationId, setStationId] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [printTicket, setPrintTicket] = useState<any | null>(null);
  const firstLoad = useRef(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      const bid = branchId ?? data?.branchId ?? null;
      if (bid) qs.set("branchId", bid);
      if (stationId !== "ALL") qs.set("stationId", stationId);
      const res = await get(`/api/kitchen/board?${qs.toString()}`);
      setData(res);
    } catch (e) {
      if (!silent) setError(errorMessage(e));
    } finally {
      setLoading(false);
      firstLoad.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, stationId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const poll = window.setInterval(() => { if (document.visibilityState === "visible") load(true); }, 3000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(poll); window.clearInterval(clock); };
  }, [load]);

  const advance = async (ticket: any) => {
    const next = NEXT_ACTION[ticket.status];
    if (!next && ticket.status !== "NEW" && ticket.status !== "ACCEPTED") return;
    const target = ticket.ticket_type === "MODIFICATION" && ticket.status === "NEW" ? "SERVED" : next?.status;
    if (!target) return;
    setBusy(ticket.id);
    try {
      await patch(`/api/kitchen/tickets/${ticket.id}`, { status: target });
      await load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const tickets: any[] = data?.tickets ?? [];
  const stations: any[] = data?.stations ?? [];
  const counts = data?.counts ?? { new: 0, accepted: 0, preparing: 0, ready: 0 };
  const grouped = useMemo(() => {
    const order = ["PREPARING", "NEW", "ACCEPTED", "READY"];
    return [...tickets]
      .filter((t) => statusFilter === "ALL" || t.status === statusFilter)
      .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || String(a.created_at).localeCompare(String(b.created_at)));
  }, [tickets, statusFilter]);

  const doPrint = (t: any) => {
    setPrintTicket(t);
    window.setTimeout(() => { window.print(); }, 80);
  };
  const signOut = async () => { await logout(); navigate("/kitchen/login", { replace: true }); };

  const clock = new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });

  const statusChips = [
    { id: "ALL", label: "All", count: tickets.length },
    { id: "NEW", label: "New", count: counts.new },
    { id: "ACCEPTED", label: "Accepted", count: counts.accepted },
    { id: "PREPARING", label: "Preparing", count: counts.preparing },
    { id: "READY", label: "Ready", count: counts.ready },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink-900">
      <div className="no-print">
        <header className="safe-top sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <img src="/logo.svg" alt="" className="h-9 w-9 shrink-0 rounded-xl shadow-sm shadow-ink-900/10" />
              <div className="min-w-0 leading-tight">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm font-extrabold tracking-[0.08em] text-ink-900">{BRAND.name}</span>
                  <span className="rounded-md bg-primary-soft px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-brand-800">Kitchen</span>
                </div>
                <div className="max-w-[220px] truncate text-[11px] text-muted">{data?.branch?.name ?? "Kitchen display"} · {me?.user.name}</div>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <span className="hidden items-center gap-1.5 font-mono text-xs font-semibold text-muted md:inline-flex"><Clock3 className="h-3.5 w-3.5" /> {clock}</span>
              <button onClick={() => load()} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink-600 hover:bg-brand-50" aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button>
              {me?.permissions.includes("dashboard.view") && (
                <Link to="/dashboard" className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-ink-700 hover:bg-brand-50"><ArrowLeft className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Dashboard</span></Link>
              )}
              <button onClick={signOut} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink-600 hover:bg-brand-50" aria-label="Sign out"><LogOut className="h-4 w-4" /></button>
            </div>
          </div>
          {/* Status filter */}
          <div className="no-scrollbar mx-auto flex max-w-[1600px] gap-1.5 overflow-x-auto px-3 pb-2.5 sm:px-4">
            {statusChips.map((s) => (
              <button
                key={s.id}
                onClick={() => setStatusFilter(s.id)}
                className={cx(
                  "inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition",
                  statusFilter === s.id ? "border-brand-300 bg-primary-soft text-brand-800" : "border-line bg-white text-ink-600 hover:border-brand-200",
                )}
              >
                {s.label}
                <span className={cx("rounded-full px-1.5 py-0.5 text-[10px] font-extrabold", statusFilter === s.id ? "bg-white text-brand-700" : "bg-canvas text-muted")}>{s.count}</span>
              </button>
            ))}
          </div>
          {/* Stations */}
          <div className="no-scrollbar mx-auto flex max-w-[1600px] gap-1.5 overflow-x-auto border-t border-line px-3 py-2 sm:px-4">
            <button onClick={() => setStationId("ALL")} className={cx("shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition", stationId === "ALL" ? "bg-ink-900 text-white" : "bg-canvas text-ink-600 hover:bg-brand-50")}>All stations</button>
            {stations.map((s: any) => (
              <button key={s.id} onClick={() => setStationId(s.id)} className={cx("shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition", stationId === s.id ? "bg-ink-900 text-white" : "bg-canvas text-ink-600 hover:bg-brand-50")}>{s.name}</button>
            ))}
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] px-3 py-4 sm:px-4 sm:py-5">
          {error && <div className="mb-4"><ErrorBanner message={error} onRetry={() => load()} /></div>}
          {loading && !data ? (
            <div className="py-20"><LoadingBlock label="Loading kitchen tickets…" /></div>
          ) : grouped.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white">
              <EmptyState icon={<ChefHat className="h-5 w-5" />} title={statusFilter === "ALL" ? "No active kitchen tickets" : `No ${statusFilter.toLowerCase()} tickets`} description="New orders from waiters appear here automatically within 3 seconds. Keep this screen open on the kitchen display." />
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {grouped.map((t: any) => {
                const action = NEXT_ACTION[t.status];
                const isMod = t.ticket_type === "MODIFICATION";
                const elapsed = Math.floor((now - new Date(t.created_at).getTime()) / 60000);
                const late = elapsed >= 10 && ["NEW", "ACCEPTED", "PREPARING"].includes(t.status);
                return (
                  <article key={t.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white text-ink-900 shadow-[0_2px_8px_rgba(41,37,33,0.06)]">
                    <div className={cx("h-1.5 shrink-0", STATUS_ACCENT[t.status] ?? "bg-slate-400")} />
                    <div className="flex items-start justify-between gap-2 border-b border-line px-4 pb-2.5 pt-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-muted">KOT #{t.kot_no} · {t.order_number}</p>
                        <p className="mt-0.5 text-xl font-extrabold leading-tight tracking-tight text-ink-900">{t.table_number ? `Table ${t.table_number}` : t.order_type === "TAKEAWAY" ? "Takeaway" : t.order_type === "DELIVERY" ? "Delivery" : "Order"}</p>
                        <p className="text-[11px] text-muted">{t.station_name} · {t.waiter_name ?? "—"}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className={cx("rounded-lg px-2 py-1 font-mono text-xs font-bold", late ? "bg-red-100 text-red-700" : "bg-canvas text-ink-700 ring-1 ring-line")}>{elapsedMmSs(t.created_at, now)}</span>
                        <div className="flex flex-wrap justify-end gap-1">
                          <Badge tone={isMod ? "red" : t.ticket_type === "ADDITION" ? "violet" : "teal"}>{isMod ? "Modification" : t.ticket_type === "ADDITION" ? "Addition" : `Round ${t.round_no}`}</Badge>
                          <Badge tone={STATUS_TONE[t.status] ?? toneForStatus(t.status)}>{t.status}</Badge>
                        </div>
                      </div>
                    </div>
                    <div className="flex-1 px-4 py-3">
                      <ul className="space-y-2.5">
                        {(t.items ?? []).map((it: any) => (
                          <li key={it.id}>
                            <div className="flex items-start gap-2 text-sm">
                              <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-ink-900 px-1.5 text-xs font-extrabold text-white">{it.quantity}</span>
                              <div className="min-w-0 flex-1">
                                <p className="font-bold leading-snug text-ink-900">{it.name}{it.variant_name ? <span className="font-normal text-muted"> · {it.variant_name}</span> : null}</p>
                                {Array.isArray(it.modifiers) && it.modifiers.length > 0 && (
                                  <p className="mt-1 flex flex-wrap gap-1">{it.modifiers.map((m: any, i: number) => <span key={i} className="rounded-md bg-primary-soft px-1.5 py-0.5 text-[10px] font-bold text-brand-800">{m.name}</span>)}</p>
                                )}
                                {it.notes && <p className="mt-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold italic text-amber-800">“{it.notes}”</p>}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                      {t.notes && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-900"><BellRing className="mr-1 inline h-3.5 w-3.5" /> {t.notes}</div>}
                    </div>
                    <div className="flex items-center gap-2 border-t border-line bg-canvas/60 px-4 py-2.5">
                      {action || (isMod && t.status === "NEW") ? (
                        <button
                          onClick={() => advance(t)}
                          disabled={busy === t.id || (t.status === "SERVED" && !isMod)}
                          className={cx(
                            "flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition active:scale-[0.99] disabled:opacity-50",
                            t.status === "READY" ? "bg-emerald-500 text-white hover:bg-emerald-600" : "bg-brand-500 text-white hover:bg-brand-600",
                          )}
                        >
                          {t.status === "READY" ? <Check className="h-4 w-4" /> : null}
                          {isMod && t.status === "NEW" ? "Acknowledge" : t.status === "SERVED" ? "Served" : action?.label}
                        </button>
                      ) : (
                        <span className="flex-1 text-center text-xs font-medium text-muted">Served · waiting for counter</span>
                      )}
                      <button onClick={() => doPrint(t)} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-ink-600 hover:bg-brand-50 hover:text-ink-900" title="Print KOT" aria-label="Print KOT"><Printer className="h-4 w-4" /></button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <div className="mt-5">
            <KAROBIXNotification>
              KOT printing uses the browser print dialog. Silent printing to thermal printers needs a local print agent (not included). This board refreshes every 3 seconds.
            </KAROBIXNotification>
          </div>
        </main>
      </div>

      {/* Print-only KOT */}
      <div className="print-only print-area bg-white p-2 text-black">
        {printTicket && (
          <div style={{ fontFamily: "monospace", fontSize: 13, lineHeight: 1.5 }}>
            <div style={{ textAlign: "center", fontWeight: 700, fontSize: 16 }}>{BRAND.name.toUpperCase()} KITCHEN — KOT</div>
            <div style={{ textAlign: "center" }}>{data?.branch?.name}</div>
            <div style={{ borderTop: "1px dashed #000", margin: "6px 0" }} />
            <div>KOT #{printTicket.kot_no} · {printTicket.ticket_type}</div>
            <div>Order: {printTicket.order_number}</div>
            <div>{printTicket.table_number ? `Table: ${printTicket.table_number}` : `Type: ${printTicket.order_type}`}</div>
            <div>Waiter: {printTicket.waiter_name ?? "-"}</div>
            <div>Station: {printTicket.station_name}</div>
            <div>Time: {fmtDateTime(printTicket.created_at)}</div>
            <div style={{ borderTop: "1px dashed #000", margin: "6px 0" }} />
            {(printTicket.items ?? []).map((it: any) => (
              <div key={it.id} style={{ marginBottom: 4 }}>
                <div style={{ fontWeight: 700 }}>{it.quantity} x {it.name}{it.variant_name ? ` (${it.variant_name})` : ""}</div>
                {Array.isArray(it.modifiers) && it.modifiers.length > 0 && <div>  + {it.modifiers.map((m: any) => m.name).join(", ")}</div>}
                {it.notes && <div style={{ fontWeight: 700 }}>  ** {it.notes} **</div>}
              </div>
            ))}
            <div style={{ borderTop: "1px dashed #000", margin: "6px 0" }} />
            {printTicket.notes && <div style={{ fontWeight: 700 }}>NOTE: {printTicket.notes}</div>}
            <div style={{ textAlign: "center", marginTop: 8 }}>— End of KOT —</div>
          </div>
        )}
      </div>
    </div>
  );
}

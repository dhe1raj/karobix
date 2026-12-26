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
  SERVED: "bg-muted",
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
  const canUpdate = can("kot.update");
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

  // The board reads left to right like the pass: new tickets, tickets on the line, then ready to serve.
  const STATUS_COLUMNS: { id: string; title: string; hint: string; statuses: string[]; bar: string }[] = [
    { id: "NEW", title: "New tickets", hint: "Accept to start", statuses: ["NEW"], bar: "bg-brand-500" },
    { id: "LINE", title: "On the line", hint: "Accepted and preparing", statuses: ["ACCEPTED", "PREPARING"], bar: "bg-amber-500" },
    { id: "READY", title: "Ready to serve", hint: "Call the waiter", statuses: ["READY"], bar: "bg-emerald-600" },
    { id: "SERVED", title: "Served", hint: "Waiting for the counter", statuses: ["SERVED"], bar: "bg-ink-400" },
  ];
  const boardColumns = statusFilter === "ALL"
    ? STATUS_COLUMNS.map((c) => ({ ...c, tickets: grouped.filter((t: any) => c.statuses.includes(t.status)) })).filter((c) => c.id !== "SERVED" || c.tickets.length > 0)
    : [{ id: statusFilter, title: statusChips.find((c) => c.id === statusFilter)?.label ?? "Tickets", hint: "", bar: STATUS_ACCENT[statusFilter] ?? "bg-brand-500", tickets: grouped }];
  const multiColumn = statusFilter === "ALL";

  return (
    <div className="min-h-screen bg-canvas text-ink-900">
      <div className="no-print">
        {/* Kitchen masthead: clock, branch, station and status filters in one compact block. */}
        <header className="safe-top sticky top-0 z-20 border-b border-line bg-white">
          <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <img src="/logo.svg" alt="" className="h-9 w-9 shrink-0 rounded-[8px]" />
              <div className="min-w-0 leading-tight">
                <h1 className="flex items-baseline gap-1.5 text-[14px] font-extrabold text-ink-900">
                  <span>{BRAND.name}</span>
                  <span className="text-[12px] font-semibold text-brand-800">Kitchen</span>
                </h1>
                <div className="max-w-[240px] truncate text-[11.5px] text-muted">{data?.branch?.name ?? "Kitchen display"} · {me?.user.name}</div>
              </div>
            </div>
            <div className="hidden items-baseline gap-2 md:flex">
              <span className="kb-num font-mono text-[22px] font-bold leading-none text-ink-900">{clock}</span>
              <span className="text-[11.5px] text-muted">IST</span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={() => load()} className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-line-strong bg-white text-ink-700 hover:bg-brand-50" aria-label="Refresh tickets"><RefreshCw className="h-4 w-4" aria-hidden="true" /></button>
              {me?.permissions.includes("dashboard.view") && (
                <Link to="/dashboard" className="inline-flex h-11 items-center gap-1.5 rounded-[8px] border border-line-strong bg-white px-3 text-[12.5px] font-semibold text-ink-800 hover:bg-brand-50"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">Dashboard</span></Link>
              )}
              <button type="button" onClick={signOut} className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-line-strong bg-white text-ink-700 hover:bg-brand-50" aria-label="Sign out"><LogOut className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </div>
          <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-5 gap-y-1 border-t border-line px-3 sm:px-5">
            <div className="no-scrollbar flex gap-4 overflow-x-auto" role="tablist" aria-label="Ticket status">
              {statusChips.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === c.id}
                  onClick={() => setStatusFilter(c.id)}
                  className={cx(
                    "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 border-b-2 text-[13px] transition-colors",
                    statusFilter === c.id ? "-mb-px border-ink-900 font-bold text-ink-900" : "border-transparent font-medium text-muted hover:text-ink-900",
                  )}
                >
                  {c.label}
                  <span className={cx("kb-num rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold", statusFilter === c.id ? "bg-ink-900 text-white" : "bg-canvas text-muted")}>{c.count}</span>
                </button>
              ))}
            </div>
            <div className="no-scrollbar ml-auto flex items-center gap-1 overflow-x-auto py-1.5" role="group" aria-label="Station filter">
              <span className="mr-1 hidden text-[11.5px] font-medium text-muted lg:inline">Station</span>
              {[{ id: "ALL", name: "All" }, ...stations].map((st: any) => (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={stationId === st.id}
                  onClick={() => setStationId(st.id)}
                  className={cx(
                    "min-h-[40px] shrink-0 rounded-[6px] px-3 text-[12.5px] font-semibold transition-colors",
                    stationId === st.id ? "bg-ink-900 text-white" : "bg-white text-ink-700 hover:bg-brand-50",
                  )}
                >
                  {st.id === "ALL" ? "All stations" : st.name}
                </button>
              ))}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1680px] px-3 py-4 sm:px-5 sm:py-5">
          {error && <div className="mb-4"><ErrorBanner message={error} onRetry={() => load()} /></div>}
          {loading && !data ? (
            <div className="py-20"><LoadingBlock label="Loading kitchen tickets…" /></div>
          ) : grouped.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-line-strong bg-white">
              <EmptyState icon={<ChefHat className="h-5 w-5" />} title={statusFilter === "ALL" ? "No active kitchen tickets" : `No ${statusFilter.toLowerCase()} tickets`} description="New orders from waiters appear here automatically within 3 seconds. Keep this screen open on the kitchen display." />
            </div>
          ) : (
            <div className={cx("grid items-start gap-4", multiColumn ? (boardColumns.length >= 4 ? "lg:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-2 xl:grid-cols-3") : "max-w-2xl")}>
              {boardColumns.map((col) => (
                <section key={col.id} aria-label={col.title} className="min-w-0">
                  <div className="mb-2.5 flex items-baseline justify-between gap-2 border-b-2 border-ink-900 pb-1.5">
                    <div className="flex items-baseline gap-2">
                      <h2 className="text-[15px] font-bold text-ink-900">{col.title}</h2>
                      <span className="kb-num text-[13px] font-bold text-muted">{col.tickets.length}</span>
                    </div>
                    {col.hint && <span className="hidden text-[11.5px] text-muted sm:inline">{col.hint}</span>}
                  </div>
                  {col.tickets.length === 0 ? (
                    <p className="rounded-[8px] border border-dashed border-line bg-white/60 px-3 py-5 text-center text-[12.5px] text-muted">Nothing here right now.</p>
                  ) : (
                    <div className="space-y-3">
                      {col.tickets.map((t: any) => {
                        const action = NEXT_ACTION[t.status];
                        const isMod = t.ticket_type === "MODIFICATION";
                        const elapsed = Math.floor((now - new Date(t.created_at).getTime()) / 60000);
                        const late = elapsed >= 10 && ["NEW", "ACCEPTED", "PREPARING"].includes(t.status);
                        return (
                          <article key={t.id} className={cx("flex flex-col overflow-hidden rounded-[10px] border bg-white text-ink-900", late ? "border-red-300" : "border-line")}>
                            <div className={cx("h-[5px] shrink-0", STATUS_ACCENT[t.status] ?? "bg-ink-400")} aria-hidden="true" />
                            <div className="flex items-start justify-between gap-2 border-b border-line px-4 pb-2.5 pt-3">
                              <div className="min-w-0">
                                <p className="text-[11.5px] font-semibold text-muted">KOT #{t.kot_no} · {t.order_number}</p>
                                <p className="mt-0.5 truncate text-[24px] font-bold leading-tight tracking-tight text-ink-900">{t.table_number ? `Table ${t.table_number}` : t.order_type === "TAKEAWAY" ? "Takeaway" : t.order_type === "DELIVERY" ? "Delivery" : "Order"}</p>
                                <p className="mt-0.5 text-[12px] text-muted">{t.station_name} · {t.waiter_name ?? "-"}</p>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1.5">
                                <span className={cx("kb-num rounded-[6px] px-2 py-1 font-mono text-[15px] font-bold leading-none", late ? "bg-red-600 text-white" : "bg-canvas text-ink-900 ring-1 ring-line-strong")} aria-label={`Waiting ${elapsedMmSs(t.created_at, now)}`}>{elapsedMmSs(t.created_at, now)}</span>
                                <div className="flex flex-wrap justify-end gap-1">
                                  <Badge tone={isMod ? "red" : t.ticket_type === "ADDITION" ? "violet" : "teal"}>{isMod ? "Change" : t.ticket_type === "ADDITION" ? "Addition" : `Round ${t.round_no}`}</Badge>
                                  <Badge tone={STATUS_TONE[t.status] ?? toneForStatus(t.status)}>{t.status.charAt(0) + t.status.slice(1).toLowerCase()}</Badge>
                                </div>
                              </div>
                            </div>
                            <div className="flex-1 px-4 py-3">
                              <ul className="space-y-3">
                                {(t.items ?? []).map((it: any) => (
                                  <li key={it.id}>
                                    <div className="flex items-start gap-2.5">
                                      <span className="kb-num flex h-8 min-w-8 shrink-0 items-center justify-center rounded-[6px] bg-ink-900 px-1.5 text-[15px] font-bold text-white" aria-label={`Quantity ${it.quantity}`}>{it.quantity}</span>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-[15.5px] font-bold leading-snug text-ink-900">{it.name}{it.variant_name ? <span className="text-[13px] font-medium text-muted"> · {it.variant_name}</span> : null}</p>
                                        {Array.isArray(it.modifiers) && it.modifiers.length > 0 && (
                                          <p className="mt-1 flex flex-wrap gap-1">{it.modifiers.map((m: any, i: number) => <span key={i} className="rounded-[4px] bg-primary-soft px-1.5 py-0.5 text-[11.5px] font-semibold text-brand-900">{m.name}</span>)}</p>
                                        )}
                                        {it.notes && <p className="mt-1.5 rounded-[4px] border-l-2 border-amber-600 bg-amber-50 px-2 py-1 text-[12.5px] font-semibold text-amber-900">{it.notes}</p>}
                                      </div>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                              {t.notes && <div className="mt-3 flex items-start gap-1.5 rounded-[6px] border border-amber-300 bg-amber-50 px-2.5 py-2 text-[12.5px] font-semibold text-amber-900"><BellRing className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {t.notes}</div>}
                            </div>
                            <div className="flex items-center gap-2 border-t border-line bg-canvas/70 px-3 py-2.5">
                              {canUpdate && (action || (isMod && t.status === "NEW")) ? (
                                <button
                                  type="button"
                                  onClick={() => advance(t)}
                                  disabled={busy === t.id || (t.status === "SERVED" && !isMod)}
                                  className={cx(
                                    "flex h-[54px] flex-1 items-center justify-center gap-2 rounded-[8px] text-[15px] font-bold transition-colors disabled:opacity-50",
                                    t.status === "READY" ? "bg-emerald-600 text-white hover:bg-emerald-700" : "bg-brand-500 text-[#211e1b] hover:bg-brand-400",
                                  )}
                                >
                                  {t.status === "READY" ? <Check className="h-5 w-5" aria-hidden="true" /> : null}
                                  {isMod && t.status === "NEW" ? "Acknowledge change" : t.status === "SERVED" ? "Served" : action?.label}
                                </button>
                              ) : (
                                <span className="flex-1 text-center text-[12.5px] font-medium text-muted">
                                  {canUpdate ? "Served · waiting for counter" : "View only · kitchen staff update tickets"}
                                </span>
                              )}
                              <button type="button" onClick={() => doPrint(t)} className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-[8px] border border-line-strong bg-white text-ink-700 hover:bg-brand-50" title="Print KOT" aria-label="Print KOT"><Printer className="h-5 w-5" aria-hidden="true" /></button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              ))}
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
            <div style={{ textAlign: "center", fontWeight: 700, fontSize: 16 }}>{BRAND.name.toUpperCase()} KITCHEN - KOT</div>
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
            <div style={{ textAlign: "center", marginTop: 8 }}>- End of KOT -</div>
          </div>
        )}
      </div>
    </div>
  );
}

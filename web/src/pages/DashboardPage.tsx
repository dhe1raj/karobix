import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AlertTriangle, ArrowUpRight, CalendarDays, CheckCircle2, Circle, Clock3, CreditCard, FileText, Package, ReceiptText, RefreshCw, ShoppingCart, Soup, Table2, UserPlus, X,
} from "lucide-react";
import { errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { addDaysStr, fmtDate, fmtDateShort, fmtDateTime, hourLabel, inr, inrCompact, todayIST } from "../lib/format";
import { BRAND } from "../config";
import { Badge, Button, Card, EmptyState, ErrorBanner, InfoNote, LoadingBlock, MetricStrip, PageHeader, SegmentedPills, SectionCard, StatCard, TableWrap, Td, Th, cx, toneForStatus } from "../components/ui";

const METHOD_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };
const METHOD_BAR = ["#B6562D", "#1D1A17", "#81381D", "#C27A1E", "#2C6E52", "#C2B9AC"];
const tooltipStyle = { borderRadius: 8, border: "1px solid #E8E1D6", fontSize: 12, boxShadow: "0 6px 16px rgba(29,26,23,0.1)", background: "#FFFFFF" };

function FigureRow({ label, value, note, delta }: { label: string; value: string; note?: string; delta?: number | null }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-[var(--kb-row-pad-y)] last:border-b-0">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-ink-800">{label}</p>
        {note && <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{note}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="kb-num text-[15px] font-bold text-ink-900">{value}</p>
        {delta !== undefined && delta !== null && (
          <p className={cx("kb-num text-[11.5px] font-semibold", delta > 0 ? "text-emerald-700" : delta < 0 ? "text-red-700" : "text-muted")}>
            {delta > 0 ? "Up" : delta < 0 ? "Down" : "Flat"} {Math.abs(delta)}% vs yesterday
          </p>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { me, branchId, branch, can } = useAuth();
  const today = todayIST();
  const [rangeKey, setRangeKey] = useState("14d");
  const [from, setFrom] = useState(addDaysStr(today, -13));
  const [to, setTo] = useState(today);
  const [data, setData] = useState<any>(null);
  const [live, setLive] = useState<{ tables: any; kitchen: any; lowStock: any[] | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState({ loaded: false, prefsConfigured: false, menuCount: 0, teamCount: 0, hasOrders: false });
  const [checklistDismissed, setChecklistDismissed] = useState(() => {
    try { return localStorage.getItem(`kb_getting_started_${me?.tenant?.id ?? ""}`) === "1"; } catch { return false; }
  });
  const [showGuide, setShowGuide] = useState(() => {
    try {
      if (localStorage.getItem("onepos_guide_dismissed") === "1") return false;
      return typeof window === "undefined" || window.innerWidth >= 640;
    } catch { return true; }
  });

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ from, to });
      if (branchId) qs.set("branchId", branchId);
      const res = await get(`/api/dashboard?${qs.toString()}`);
      setData(res);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [from, to, branchId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => load(true), 60000);
    return () => window.clearInterval(t);
  }, [load]);

  const loadLive = useCallback(async () => {
    const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
    const [tables, kitchen, stock] = await Promise.all([
      can("tables.view") ? get(`/api/tables${qs}`).catch(() => null) : Promise.resolve(null),
      can("kot.view") ? get(`/api/kitchen/board${qs}`).catch(() => null) : Promise.resolve(null),
      can("inventory.view") ? get(`/api/inventory${qs}`).catch(() => null) : Promise.resolve(null),
    ]);
    setLive({
      tables: tables ? tables.summary : null,
      kitchen: kitchen ? kitchen.counts : null,
      lowStock: stock ? (stock.items ?? []).filter((i: any) => i.low) : null,
    });
  }, [branchId, can]);

  useEffect(() => {
    loadLive();
    const t = window.setInterval(loadLive, 30000);
    return () => window.clearInterval(t);
  }, [loadLive]);

  const showChecklist = !me?.tenant?.is_demo && me?.role?.scope !== "branch" && can("onboarding.manage") && !checklistDismissed;
  useEffect(() => {
    if (!showChecklist) return;
    let live = true;
    Promise.all([
      get("/api/pos/preferences").catch(() => null),
      can("menu.view") ? get("/api/menu").catch(() => null) : Promise.resolve(null),
      can("employees.view") ? get("/api/employees").catch(() => null) : Promise.resolve(null),
      can("orders.view") ? get("/api/orders?limit=1").catch(() => null) : Promise.resolve(null),
    ]).then(([prefs, menu, employees, orders]) => {
      if (!live) return;
      setSetup({
        loaded: true,
        prefsConfigured: !!prefs?.configured,
        menuCount: Array.isArray(menu?.products) ? menu.products.length : 0,
        teamCount: Array.isArray(employees?.items) ? employees.items.length : 0,
        hasOrders: Number(orders?.total ?? 0) > 0,
      });
    });
    return () => { live = false; };
  }, [showChecklist, can]);

  const dismissChecklist = () => {
    setChecklistDismissed(true);
    try { localStorage.setItem(`kb_getting_started_${me?.tenant?.id ?? ""}`, "1"); } catch {}
  };

  const pickRange = (key: string) => {
    setRangeKey(key);
    const t = todayIST();
    setTo(t);
    if (key === "today") setFrom(t);
    else if (key === "7d") setFrom(addDaysStr(t, -6));
    else if (key === "14d") setFrom(addDaysStr(t, -13));
    else if (key === "30d") setFrom(addDaysStr(t, -29));
    else if (key === "month") setFrom(`${t.slice(0, 7)}-01`);
  };

  const cards = data?.cards;
  const charts = data?.charts;
  const tables = data?.tables;

  const pieData = useMemo(() => (charts?.paymentBreakdown ?? []).map((p: any) => ({ name: METHOD_LABEL[p.method] ?? p.method, value: p.amountPaise, count: p.count, method: p.method })), [charts]);
  const paymentTotal = useMemo(() => pieData.reduce((s: number, p: any) => s + p.value, 0), [pieData]);
  const rangeTotal = useMemo(() => (charts?.dailySales ?? []).reduce((s: number, d: any) => s + d.salesPaise, 0), [charts]);
  const dismissGuide = () => {
    setShowGuide(false);
    try { localStorage.setItem("onepos_guide_dismissed", "1"); } catch {}
  };

  const kitActive = live?.kitchen ? (live.kitchen.new ?? 0) + (live.kitchen.accepted ?? 0) + (live.kitchen.preparing ?? 0) : 0;
  const quickLinks = [
    can("orders.create") && { to: "/pos", label: "Take order" },
    can("billing.create") && { to: "/billing", label: "New invoice" },
    can("menu.manage") && { to: "/menu?new=1", label: "Add product" },
    can("employees.manage") && { to: "/employees?new=1", label: "Add employee" },
    can("orders.view") && { to: "/orders?status=ACTIVE", label: "Live orders" },
    can("inventory.view") && { to: "/inventory", label: "Inventory" },
    can("reports.view") && { to: "/reports", label: "Reports" },
    can("kot.view") && { to: "/kitchen/board", label: "Kitchen display" },
  ].filter(Boolean) as { to: string; label: string }[];

  return (
    <div className="space-y-5">
      <PageHeader
        kicker={`${branch ? branch.name : "All branches"} · ${fmtDate(today)} (IST)`}
        title="Today's sales"
        subtitle="Live sales, floor activity and payments for the selected branch and date range."
        badge={me?.tenant?.is_demo ? <Badge tone="amber">Sample data</Badge> : undefined}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
            {can("billing.create") && <Link to="/billing"><Button size="sm" icon={<ReceiptText className="h-3.5 w-3.5" />}>New invoice</Button></Link>}
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {showChecklist && setup.loaded && (() => {
        const steps = [
          can("settings.view") && { to: "/settings?tab=pos", title: "Set your service style", hint: setup.prefsConfigured ? "Order channels and printing are saved." : "Choose order channels, billing and printer width.", done: setup.prefsConfigured },
          can("menu.view") && { to: "/menu", title: "Build your menu", hint: setup.menuCount > 0 ? `${setup.menuCount} item${setup.menuCount === 1 ? "" : "s"} on the menu.` : "Add dishes, prices and GST rates.", done: setup.menuCount > 0 },
          can("employees.view") && { to: "/employees", title: "Add your team", hint: setup.teamCount > 0 ? `${setup.teamCount} team member${setup.teamCount === 1 ? "" : "s"} added.` : "Invite waiters, kitchen and counter staff.", done: setup.teamCount > 0 },
          can("orders.create") && { to: "/pos", title: "Take the first order", hint: setup.hasOrders ? "Orders are coming in." : "Ring up an order and send it to the kitchen.", done: setup.hasOrders },
        ].filter(Boolean) as { to: string; title: string; hint: string; done: boolean }[];
        const doneCount = steps.filter((s) => s.done).length;
        const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;
        return (
          <section className="kb-panel overflow-hidden border-brand-200 bg-[#fffdfa]" aria-labelledby="getting-started-heading">
            <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
              <div>
                <p className="kb-kicker">Getting started</p>
                <h2 id="getting-started-heading" className="mt-1 font-display text-[22px] font-medium leading-tight text-ink-900">Set up {me?.tenant?.trade_name ?? me?.tenant?.name}</h2>
                <p className="mt-1 text-[12.5px] text-muted">A short checklist for your first service. Change any choice later in Settings.</p>
              </div>
              <button type="button" onClick={dismissChecklist} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-white hover:text-ink-900" aria-label="Dismiss getting started checklist"><X className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            <ol className="grid border-t border-line sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((step, i) => (
                <li key={step.title} className="border-b border-line last:border-b-0 sm:[&:nth-child(odd)]:border-r lg:border-b-0 lg:border-r lg:last:border-r-0">
                  <Link to={step.to} className="group flex h-full min-h-[104px] flex-col justify-between gap-3 p-4 transition-colors hover:bg-brand-50/60 sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="kb-num text-[11px] font-semibold tracking-[0.12em] text-muted">0{i + 1}</span>
                      {step.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <Circle className="h-4 w-4 text-line-strong" aria-hidden="true" />}
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold text-ink-900 group-hover:text-brand-800">{step.title}</p>
                      <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{step.hint}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ol>
            <div className="flex items-center justify-between gap-3 border-t border-line bg-canvas/60 px-4 py-2.5 text-[11.5px] text-muted sm:px-5">
              <span>{doneCount} of {steps.length} done</span>
              <div className="h-1 w-24 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} /></div>
            </div>
          </section>
        );
      })()}

      {showGuide && Boolean(me?.tenant?.is_demo) && (
        <Card className="relative border-brand-200 bg-brand-50/70 p-4 pr-12">
          <button type="button" onClick={dismissGuide} className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-white hover:text-ink-900" aria-label="Dismiss guide"><X className="h-4 w-4" aria-hidden="true" /></button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-bold text-brand-800">Demo walkthrough</span>
            <p className="text-[13px] text-ink-700">Try the full order-to-payment flow in about 4 minutes.</p>
          </div>
          <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-700">
            <li><strong>1.</strong> Waiter takes the order in <Link to="/go/login" className="font-semibold text-brand-800 underline underline-offset-2">{BRAND.goName}</Link></li>
            <li><strong>2.</strong> Kitchen prepares it on the <Link to="/kitchen/board" className="font-semibold text-brand-800 underline underline-offset-2">Kitchen board</Link></li>
            <li><strong>3.</strong> Waiter requests the bill</li>
            <li><strong>4.</strong> Cashier bills and takes payment in <Link to="/billing" className="font-semibold text-brand-800 underline underline-offset-2">Billing</Link></li>
            <li><strong>5.</strong> Today's figures update here</li>
          </ol>
          <p className="mt-1.5 text-[11.5px] text-muted">All demo accounts use the password <code className="font-mono text-[11px] text-ink-800">Demo@1234</code>. Cancel or reset sample data in Settings.</p>
        </Card>
      )}

      {!data && loading && <LoadingBlock />}
      {cards && (
        <>
          {/* Primary band: today's ledger and the revenue trend */}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(310px,1fr)]">
            <section className="kb-panel kb-panel-primary order-2 overflow-hidden xl:order-1" aria-labelledby="revenue-heading">
              <div className="flex flex-wrap items-end justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
                <div>
                  <p className="kb-kicker">Revenue trend</p>
                  <h2 id="revenue-heading" className="mt-0.5 text-[15px] font-semibold text-ink-900">Net sales over time</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedPills
                    options={[{ id: "today", label: "Today" }, { id: "7d", label: "7 days" }, { id: "14d", label: "14 days" }, { id: "30d", label: "30 days" }, { id: "month", label: "Month" }]}
                    value={rangeKey}
                    onChange={pickRange}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 pb-3 pt-2 sm:px-5">
                <div>
                  <p className="kb-display">{inr(rangeTotal)}</p>
                  <p className="kb-num mt-1 text-[12px] text-muted">{fmtDate(from)} to {fmtDate(to)} · {charts.dailySales?.length ?? 0} days</p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-[11.5px] font-medium text-muted">
                    <span className="mb-1 block">From</span>
                    <span className="flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      <input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setRangeKey("custom"); }} className="h-9 rounded-[6px] border border-line-strong bg-white px-2 text-xs text-ink-800" aria-label="From date" />
                    </span>
                  </label>
                  <label className="text-[11.5px] font-medium text-muted">
                    <span className="mb-1 block">To</span>
                    <input type="date" value={to} min={from} max={today} onChange={(e) => { setTo(e.target.value); setRangeKey("custom"); }} className="h-9 rounded-[6px] border border-line-strong bg-white px-2 text-xs text-ink-800" aria-label="To date" />
                  </label>
                </div>
              </div>
              <div className="px-1.5 pb-3 pr-3">
                <ResponsiveContainer width="100%" height={252}>
                  <AreaChart data={charts.dailySales} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dailyFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B6562D" stopOpacity={0.26} />
                        <stop offset="100%" stopColor="#B6562D" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" stroke="#E8E1D6" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(d) => fmtDateShort(String(d))} tick={{ fontSize: 11, fill: "#6E675E" }} axisLine={false} tickLine={false} minTickGap={24} />
                    <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11, fill: "#6E675E" }} axisLine={false} tickLine={false} width={54} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} labelFormatter={(d) => fmtDate(String(d))} />
                    <Area type="monotone" dataKey="salesPaise" stroke="#B6562D" strokeWidth={2.4} fill="url(#dailyFill)" activeDot={{ r: 4, fill: "#1D1A17" }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="kb-panel kb-panel-primary order-1 xl:order-2" aria-labelledby="today-heading">
              <div className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-4 sm:px-5">
                <h2 id="today-heading" className="text-[15px] font-semibold text-ink-900">Today at a glance</h2>
                <span className="text-[11.5px] text-muted">vs yesterday</span>
              </div>
              <div className="px-4 pb-2 sm:px-5">
                <FigureRow label="Gross sales" value={inr(cards.grossSales.paise)} delta={cards.grossSales.deltaPct} />
                <FigureRow label="Net sales" value={inr(cards.netSales.paise)} note="after refunds" delta={cards.netSales.deltaPct} />
                <FigureRow label="Orders" value={String(cards.orders.count)} note="billed today" delta={cards.orders.deltaPct} />
                <FigureRow label="Average order value" value={inr(cards.avgOrderValue.paise)} delta={cards.avgOrderValue.deltaPct} />
                <FigureRow label="Payments received" value={inr(cards.successfulPayments.paise)} note={`${cards.successfulPayments.count} successful payment${cards.successfulPayments.count === 1 ? "" : "s"}`} />
                <FigureRow label="Pending payments" value={inr(cards.pendingPayments.paise)} note={`${inr(cards.pendingPayments.invoiceDuePaise)} unpaid bills · ${inr(cards.pendingPayments.gatewayPendingPaise)} gateway pending`} />
                <FigureRow label="Refunds" value={inr(cards.refunds.paise)} note={`${cards.refunds.count} processed`} />
                <FigureRow label="Expenses" value={inr(cards.expenses.paise)} note="paid today" />
              </div>
            </section>
          </div>

          {/* Live floor ribbon */}
          {live && (live.tables || live.kitchen || live.lowStock) && (
            <section className="kb-panel overflow-hidden" aria-labelledby="floor-heading">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 sm:px-5">
                <h2 id="floor-heading" className="flex items-center gap-2 text-[13px] font-semibold text-ink-900"><span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" /> Right now on the floor</h2>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-semibold">
                  {live.tables && <Link to="/tables" className="text-brand-800 underline-offset-2 hover:underline">Tables</Link>}
                  {live.kitchen && <Link to="/kitchen/board" className="text-brand-800 underline-offset-2 hover:underline">Kitchen board</Link>}
                  {live.lowStock && <Link to="/inventory" className="text-brand-800 underline-offset-2 hover:underline">Inventory</Link>}
                </div>
              </div>
              <div className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
                {live.tables && (
                  <>
                    <div className="px-4 py-3 sm:px-5">
                      <p className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><Table2 className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" /> Occupied tables</p>
                      <p className="kb-num mt-1 text-[24px] font-bold leading-tight text-ink-900">{live.tables.occupied + live.tables.billPending}<span className="text-[13px] font-medium text-muted"> / {live.tables.total}</span></p>
                    </div>
                    <div className="px-4 py-3 sm:px-5">
                      <p className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><Clock3 className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" /> Bill requested</p>
                      <p className="kb-num mt-1 text-[24px] font-bold leading-tight text-ink-900">{live.tables.billPending}<span className="text-[13px] font-medium text-muted"> tables</span></p>
                    </div>
                  </>
                )}
                {live.kitchen && (
                  <div className="px-4 py-3 sm:px-5">
                    <p className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><Soup className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" /> Kitchen tickets</p>
                    <p className="kb-num mt-1 text-[24px] font-bold leading-tight text-ink-900">{kitActive}<span className="text-[13px] font-medium text-muted"> active</span></p>
                  </div>
                )}
                {live.lowStock && (
                  <div className={cx("px-4 py-3 sm:px-5", live.lowStock.length > 0 && "bg-amber-50/60")}>
                    <p className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" /> Stock running low</p>
                    <p className="kb-num mt-1 text-[24px] font-bold leading-tight text-ink-900">{live.lowStock.length}<span className="text-[13px] font-medium text-muted"> items</span></p>
                  </div>
                )}
              </div>
              {live.lowStock && live.lowStock.length > 0 && (
                <p className="border-t border-line px-4 py-2 text-[12px] text-ink-700 sm:px-5"><span className="font-semibold">Low stock:</span> {live.lowStock.slice(0, 5).map((i: any) => `${i.name} (${i.quantity} ${i.unit})`).join(", ")}{live.lowStock.length > 5 ? ` and ${live.lowStock.length - 5} more` : ""}</p>
              )}
            </section>
          )}

          {quickLinks.length > 0 && (
            <nav aria-label="Quick actions" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] font-semibold">
              <span className="text-[12px] font-medium text-muted">Quick actions</span>
              {quickLinks.map((q) => (
                <Link key={q.label} to={q.to} className="inline-flex min-h-[36px] items-center gap-1 text-brand-800 underline-offset-4 hover:underline">
                  {q.label} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ))}
            </nav>
          )}

          {/* Operations: recent orders against payments */}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(300px,1fr)]">
            <SectionCard title="Recent orders" subtitle="Latest orders in the selected view" className="order-2 xl:order-1" bodyClassName="p-0" actions={can("orders.view") ? <Link to="/orders" className="text-[12px] font-semibold text-brand-800 underline-offset-2 hover:underline">View all</Link> : null}>
              {tables.recentOrders.length === 0 ? (
                <EmptyState title="No orders yet" description="Orders from the waiter app and billing counter will show up here." />
              ) : (
                <TableWrap>
                  <thead><tr><Th>Order</Th><Th>Table / type</Th><Th className="kb-hide-compact">Waiter</Th><Th>Status</Th><Th className="text-right">Total</Th><Th className="kb-hide-compact">Time</Th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {tables.recentOrders.map((o: any) => (
                      <tr key={o.id} className="hover:bg-brand-50/40">
                        <Td className="font-semibold text-ink-900">{o.order_number}</Td>
                        <Td>{o.table_number ? `Table ${o.table_number}` : o.order_type.replace("_", " ").toLowerCase()}</Td>
                        <Td className="kb-hide-compact text-muted">{o.waiter_name ?? "-"}</Td>
                        <Td><Badge tone={toneForStatus(o.status)} dot>{o.status.replace("_", " ")}</Badge></Td>
                        <Td className="text-right font-semibold text-ink-900">{inr(o.total_paise)}</Td>
                        <Td className="kb-hide-compact whitespace-nowrap text-[12px] text-muted">{fmtDateTime(o.created_at)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </SectionCard>

            <div className="order-1 min-w-0 space-y-4 xl:order-2">
              <SectionCard title="Payments by method" subtitle={`${fmtDate(from)} to ${fmtDate(to)} · ${inr(paymentTotal)}`} bodyClassName="pt-4">
                {pieData.length === 0 ? (
                  <p className="pb-1 text-[13px] text-muted">No payments in this period.</p>
                ) : (
                  <ul className="space-y-3">
                    {pieData.map((p: any, i: number) => (
                      <li key={p.method}>
                        <div className="flex items-baseline justify-between gap-2 text-[13px]">
                          <span className="font-medium text-ink-800">{p.name} <span className="text-[11.5px] font-normal text-muted">· {p.count} payment{p.count === 1 ? "" : "s"}</span></span>
                          <span className="kb-num font-semibold text-ink-900">{inr(p.value)}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-brand-50">
                          <div className="h-full rounded-full" style={{ width: `${Math.max(3, Math.round((p.value / (paymentTotal || 1)) * 100))}%`, background: METHOD_BAR[i % METHOD_BAR.length] }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              <SectionCard title="Recent transactions" subtitle="Latest payment records" bodyClassName="p-0" actions={can("payments.view") ? <Link to="/payments" className="text-[12px] font-semibold text-brand-800 underline-offset-2 hover:underline">View all</Link> : null}>
                {tables.recentTransactions.length === 0 ? (
                  <EmptyState icon={<CreditCard className="h-5 w-5" />} title="No payments yet" />
                ) : (
                  <ul className="divide-y divide-line">
                    {tables.recentTransactions.slice(0, 6).map((t: any) => (
                      <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-[var(--kb-row-pad-y)] sm:px-5">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-ink-900">{METHOD_LABEL[t.method] ?? t.method} <span className="font-normal text-muted">· {t.invoice_number}</span></p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">{t.mode === "SANDBOX" ? <Badge tone="violet">Sandbox</Badge> : <Badge tone="slate">Counter</Badge>} <Badge tone={toneForStatus(t.status)}>{t.status.replace("_", " ")}</Badge></p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="kb-num text-[13px] font-semibold text-ink-900">{inr(t.amount_paise)}</p>
                          <p className="text-[11px] text-muted">{fmtDateTime(t.created_at)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </div>
          </div>

          {/* Branch and product performance */}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(300px,1fr)]">
            <SectionCard title="Branch performance" subtitle={`Net sales ${fmtDate(from)} to ${fmtDate(to)}`} bodyClassName="p-0">
              <TableWrap>
                <thead><tr><Th>Branch</Th><Th className="text-right">Invoices</Th><Th className="text-right">Gross</Th><Th className="text-right">Discounts</Th><Th className="text-right">Refunds</Th><Th className="text-right">Expenses</Th><Th className="text-right">Net sales</Th><Th className="text-right">Avg bill</Th></tr></thead>
                <tbody className="divide-y divide-line">
                  {tables.branchPerformance.map((b: any) => (
                    <tr key={b.branchId}>
                      <Td><span className="font-semibold text-ink-900">{b.branch}</span> <span className="ml-1 font-mono text-[10.5px] text-muted">{b.code}</span></Td>
                      <Td className="text-right">{b.orders}</Td><Td className="text-right">{inr(b.grossPaise)}</Td><Td className="text-right">{inr(b.discountsPaise)}</Td>
                      <Td className="text-right">{inr(b.refundsPaise)}</Td><Td className="text-right">{inr(b.expensesPaise)}</Td>
                      <Td className="text-right font-bold text-ink-900">{inr(b.salesPaise)}</Td><Td className="text-right">{inr(b.avgOrderPaise)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </SectionCard>

            <SectionCard title="Best sellers" subtitle={`${fmtDate(from)} to ${fmtDate(to)} · by revenue`} bodyClassName="px-4 py-1 sm:px-5">
              {(charts.topProducts ?? []).length === 0 ? (
                <EmptyState title="No product sales yet" />
              ) : (
                <ol>
                  {charts.topProducts.map((p: any, i: number) => (
                    <li key={p.name} className="flex items-baseline justify-between gap-3 border-b border-line py-[var(--kb-row-pad-y)] last:border-b-0">
                      <span className="min-w-0 truncate text-[13px] text-ink-800"><span className="kb-num mr-2 inline-block w-4 text-right text-[11.5px] font-semibold text-muted">{i + 1}</span>{p.name}</span>
                      <span className="shrink-0 text-right">
                        <span className="kb-num block text-[13px] font-semibold text-ink-900">{inr(p.revenuePaise)}</span>
                        <span className="kb-num block text-[11px] text-muted">{p.qty} sold</span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </SectionCard>
          </div>

          {/* Secondary analysis */}
          <div>
            <h2 className="mb-3 text-[13px] font-semibold text-ink-900">Sales patterns</h2>
            <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              <SectionCard title="Hourly sales today" subtitle="Invoiced value by hour (IST)" bodyClassName="px-1.5 pb-3 pt-3">
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={charts.hourlySales} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="hourlyFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B6562D" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#B6562D" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" stroke="#E8E1D6" vertical={false} />
                    <XAxis dataKey="hour" tickFormatter={(h) => hourLabel(Number(h))} tick={{ fontSize: 11, fill: "#6E675E" }} axisLine={false} tickLine={false} interval={3} />
                    <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11, fill: "#6E675E" }} axisLine={false} tickLine={false} width={50} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} labelFormatter={(h) => `${hourLabel(Number(h))}`} />
                    <Area type="monotone" dataKey="salesPaise" stroke="#B6562D" strokeWidth={2.2} fill="url(#hourlyFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </SectionCard>

              <SectionCard title="Weekly revenue" subtitle="Last 8 weeks" bodyClassName="px-1.5 pb-3 pt-3">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={charts.weeklyRevenue} margin={{ top: 6, right: 4, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#E8E1D6" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#6E675E" }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#6E675E" }} axisLine={false} tickLine={false} width={50} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} cursor={{ fill: "rgba(29,26,23,0.04)" }} />
                    <Bar dataKey="salesPaise" fill="#B6562D" radius={[3, 3, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </SectionCard>

              <SectionCard title="Monthly revenue" subtitle="Last 6 months" bodyClassName="px-1.5 pb-3 pt-3">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={charts.monthlyRevenue} margin={{ top: 6, right: 4, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#E8E1D6" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#6E675E" }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#6E675E" }} axisLine={false} tickLine={false} width={50} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} cursor={{ fill: "rgba(29,26,23,0.04)" }} />
                    <Bar dataKey="salesPaise" fill="#81381D" radius={[3, 3, 0, 0]} maxBarSize={26} />
                  </BarChart>
                </ResponsiveContainer>
              </SectionCard>

              <SectionCard title="Employee performance" subtitle="Sales by waiter in the selected range" bodyClassName="p-0">
                {tables.employeePerformance.length === 0 ? (
                  <EmptyState title="No waiter sales yet" />
                ) : (
                  <ol>
                    {tables.employeePerformance.map((e: any, i: number) => (
                      <li key={e.employeeId} className="flex items-center justify-between gap-3 border-b border-line px-4 py-[var(--kb-row-pad-y)] last:border-b-0 sm:px-5">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="kb-num w-4 shrink-0 text-right text-[11.5px] font-semibold text-muted">{i + 1}</span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-ink-900">{e.name}</p>
                            <p className="text-[11.5px] text-muted">{e.role ?? "Staff"} · {e.orders} orders</p>
                          </div>
                        </div>
                        <span className="kb-num shrink-0 text-[13px] font-semibold text-ink-900">{inr(e.salesPaise)}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </SectionCard>

              <SectionCard title="Branch comparison" subtitle={`Net sales ${fmtDate(from)} to ${fmtDate(to)}`} bodyClassName="px-1.5 pb-3 pt-3">
                {(charts.branchComparison ?? []).length <= 1 ? (
                  <p className="px-3 py-6 text-center text-[13px] text-muted">Choose "All branches" in the top bar, or add a second branch, to compare performance.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={charts.branchComparison} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="2 4" stroke="#E8E1D6" horizontal={false} />
                      <XAxis type="number" tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#6E675E" }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="code" tick={{ fontSize: 11, fill: "#6E675E" }} axisLine={false} tickLine={false} width={38} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Net sales"]} cursor={{ fill: "rgba(29,26,23,0.04)" }} />
                      <Bar dataKey="salesPaise" fill="#B6562D" radius={[0, 3, 3, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </SectionCard>

              <SectionCard title="Top products table" subtitle="Quantity and revenue in range" bodyClassName="p-0">
                {tables.topProducts.length === 0 ? (
                  <EmptyState title="Nothing sold yet" />
                ) : (
                  <TableWrap>
                    <thead><tr><Th>Product</Th><Th>Category</Th><Th className="text-right">Qty</Th><Th className="text-right">Revenue</Th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {tables.topProducts.map((p: any) => (
                        <tr key={p.name}><Td className="font-medium text-ink-900">{p.name}</Td><Td className="text-[12px] text-muted">{p.category}</Td><Td className="text-right">{p.qty}</Td><Td className="text-right font-semibold">{inr(p.revenuePaise)}</Td></tr>
                      ))}
                    </tbody>
                  </TableWrap>
                )}
              </SectionCard>
            </div>
          </div>

          <InfoNote>
            All figures come from invoices, payments, refunds and expense records for the selected branch and dates. Sandbox transactions are simulated and marked. Figures are not a substitute for your accounting records.
          </InfoNote>
        </>
      )}
    </div>
  );
}

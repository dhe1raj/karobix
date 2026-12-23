import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  AlertTriangle, ArrowUpRight, BadgeIndianRupee, CalendarDays, CircleDollarSign, Clock3, CreditCard, FileText, IndianRupee, Package, ReceiptText, RefreshCw, RotateCcw, ShoppingCart, Soup, Table2, TrendingDown, UserPlus, Users, Wallet, X,
} from "lucide-react";
import { errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { addDaysStr, fmtDate, fmtDateShort, fmtDateTime, hourLabel, inr, inrCompact, todayIST } from "../lib/format";
import { BRAND } from "../config";
import { Badge, Button, Card, EmptyState, ErrorBanner, InfoNote, LoadingBlock, PageHeader, SegmentedPills, SectionCard, StatCard, TableWrap, Td, Th, cx, toneForStatus } from "../components/ui";

const PIE_COLORS = ["#E99652", "#25845B", "#8C6A4F", "#D99536", "#D34F4F", "#B96A2E"];
const METHOD_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };

const tooltipStyle = { borderRadius: 12, border: "1px solid #F0E2D5", fontSize: 12, boxShadow: "0 8px 24px rgba(41,37,33,0.08)", background: "#FFFFFF" };

function ChartCard({ title, subtitle, children, className, action }: { title: string; subtitle?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <SectionCard title={title} subtitle={subtitle} actions={action} className={className} bodyClassName="pt-3">
      {children}
    </SectionCard>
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
  const [showGuide, setShowGuide] = useState(() => {
    try {
      if (localStorage.getItem("onepos_guide_dismissed") === "1") return false;
      // On phones the owner sees the live figures first; the guide is shown on larger screens.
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

  // Live floor, kitchen and stock snapshot for the owner's mobile dashboard.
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
  const rangeTotal = useMemo(() => (charts?.dailySales ?? []).reduce((s: number, d: any) => s + d.salesPaise, 0), [charts]);
  const dismissGuide = () => {
    setShowGuide(false);
    try { localStorage.setItem("onepos_guide_dismissed", "1"); } catch {}
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Overview"
        subtitle={`${branch ? branch.name : "All branches"} · ${fmtDate(today)} (IST) · figures update from live records`}
        badge={me?.tenant?.is_demo ? <Badge tone="amber">Sample data</Badge> : undefined}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
            {can("billing.create") && <Link to="/billing"><Button size="sm" icon={<ReceiptText className="h-3.5 w-3.5" />}>New invoice</Button></Link>}
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {showGuide && me?.tenant?.is_demo && (
        <Card className="relative overflow-hidden border-brand-200 bg-brand-50/60 p-4 sm:p-5">
          <button onClick={dismissGuide} className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700" aria-label="Dismiss guide"><X className="h-4 w-4" /></button>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="teal">Guided demo</Badge>
            <h2 className="text-sm font-semibold text-slate-900">Experience the full workflow in about 4 minutes</h2>
          </div>
          <ol className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 xl:grid-cols-3">
            <li className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5"><span className="font-semibold text-slate-800">1. Waiter takes the order</span><br />Open <Link to="/go/login" className="font-medium text-brand-700 hover:underline">{BRAND.goName} login</Link> on a phone or in a private window and pick a waiter (e.g. Arjun Kumar). Choose a free table, add items, send to kitchen.</li>
                          <li className="rounded-xl border border-line bg-white px-3 py-2.5"><span className="font-semibold text-ink-900">2. Kitchen prepares it</span><br />Open <Link to="/kitchen/board" className="font-medium text-brand-700 hover:underline">{BRAND.kitchenName}</Link> (or sign in as Chef Suresh). Accept, start preparing, mark ready. The waiter sees each change.</li>
            <li className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5"><span className="font-semibold text-slate-800">3. Waiter requests the bill</span><br />In the waiter app, open the order and tap <em>Request bill</em>. It appears at the billing counter with the estimated total.</li>
            <li className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5"><span className="font-semibold text-slate-800">4. Cashier bills &amp; takes payment</span><br />Sign in as Kavya Nair (Cashier). On <Link to="/billing" className="font-medium text-brand-700 hover:underline">Billing</Link>, generate the invoice, record cash or a sandbox UPI payment and simulate the result.</li>
            <li className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5"><span className="font-semibold text-slate-800">5. Owner sees the numbers move</span><br />Sign in as Rajesh Sharma (Owner). Today's cards, charts and tables on this page now include the sale, payment, stock deduction and audit entries.</li>
            <li className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5"><span className="font-semibold text-slate-800">Sample accounts</span><br />Password for all demo users is <code className="rounded bg-slate-100 px-1 font-mono text-[10px]">Demo@1234</code>. Cancel or reset demo data any time in <Link to="/settings" className="font-medium text-brand-700 hover:underline">Settings</Link>.</li>
          </ol>
        </Card>
      )}

      {/* Today cards */}
      {!data && loading && <LoadingBlock />}
      {cards && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard label="Today's gross sales" value={inr(cards.grossSales.paise)} delta={cards.grossSales.deltaPct} icon={<IndianRupee className="h-4 w-4" />} tone="teal" />
            <StatCard label="Net sales" value={inr(cards.netSales.paise)} delta={cards.netSales.deltaPct} hint="after refunds" icon={<TrendingDown className="h-4 w-4" />} tone="green" />
            <StatCard label="Orders" value={cards.orders.count} delta={cards.orders.deltaPct} hint="billed today" icon={<ShoppingCart className="h-4 w-4" />} tone="blue" />
            <StatCard label="Avg order value" value={inr(cards.avgOrderValue.paise)} delta={cards.avgOrderValue.deltaPct} icon={<BadgeIndianRupee className="h-4 w-4" />} tone="violet" />
            <StatCard label="Successful payments" value={inr(cards.successfulPayments.paise)} hint={`${cards.successfulPayments.count} payment${cards.successfulPayments.count === 1 ? "" : "s"}`} icon={<CircleDollarSign className="h-4 w-4" />} tone="green" />
            <StatCard label="Pending payments" value={inr(cards.pendingPayments.paise)} hint={`${inr(cards.pendingPayments.invoiceDuePaise)} unpaid bills · ${inr(cards.pendingPayments.gatewayPendingPaise)} gateway pending`} icon={<Clock3 className="h-4 w-4" />} tone="amber" />
            <StatCard label="Refunds" value={inr(cards.refunds.paise)} hint={`${cards.refunds.count} processed`} icon={<RotateCcw className="h-4 w-4" />} tone="red" />
            <StatCard label="Expenses" value={inr(cards.expenses.paise)} hint="paid today" icon={<Wallet className="h-4 w-4" />} tone="slate" />
          </div>

          {/* Quick actions */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {[
              can("billing.create") && { to: "/billing", label: "New invoice", icon: FileText },
              can("menu.manage") && { to: "/menu?new=1", label: "Add product", icon: Package },
              can("employees.manage") && { to: "/employees?new=1", label: "Add employee", icon: UserPlus },
              can("orders.view") && { to: "/orders?status=ACTIVE", label: "View live orders", icon: ClipboardIcon },
              can("inventory.view") && { to: "/inventory", label: "View inventory", icon: Package },
              can("reports.view") && { to: "/reports", label: "View reports", icon: FileText },
              can("kot.view") && { to: "/kitchen/board", label: "Kitchen display", icon: Soup },
            ].filter(Boolean).map((q: any) => (
              <Link key={q.label} to={q.to} className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink-700 shadow-sm hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800">
                <q.icon className="h-3.5 w-3.5 text-brand-600" /> {q.label} <ArrowUpRight className="h-3 w-3 text-slate-400" />
              </Link>
            ))}
          </div>

          {/* Live floor snapshot — useful on the owner's phone */}
          {live && (live.tables || live.kitchen || live.lowStock) && (
            <Card className="p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink-900">Right now on the floor</h2>
                <Link to="/tables" className="text-[11px] font-semibold text-brand-700 hover:underline">Tables</Link>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {live.tables && (
                  <>
                    <div className="rounded-xl bg-canvas p-3 ring-1 ring-line">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-muted"><Table2 className="h-3.5 w-3.5 text-brand-500" /> Occupied tables</p>
                      <p className="mt-1 text-xl font-extrabold text-ink-900">{live.tables.occupied + live.tables.billPending}<span className="text-xs font-medium text-muted"> / {live.tables.total}</span></p>
                    </div>
                    <div className="rounded-xl bg-canvas p-3 ring-1 ring-line">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-muted"><Clock3 className="h-3.5 w-3.5 text-amber-500" /> Bill requested</p>
                      <p className="mt-1 text-xl font-extrabold text-ink-900">{live.tables.billPending}</p>
                    </div>
                  </>
                )}
                {live.kitchen && (
                  <div className="rounded-xl bg-canvas p-3 ring-1 ring-line">
                    <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-muted"><Soup className="h-3.5 w-3.5 text-brand-500" /> Kitchen tickets</p>
                    <p className="mt-1 text-xl font-extrabold text-ink-900">{(live.kitchen.new ?? 0) + (live.kitchen.accepted ?? 0) + (live.kitchen.preparing ?? 0)}<span className="text-xs font-medium text-muted"> active</span></p>
                  </div>
                )}
                {live.lowStock && (
                  <div className={cx("rounded-xl p-3 ring-1", live.lowStock.length ? "bg-amber-50 ring-amber-200" : "bg-canvas ring-line")}>
                    <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-muted"><AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> Stock alerts</p>
                    <p className="mt-1 text-xl font-extrabold text-ink-900">{live.lowStock.length}<span className="text-xs font-medium text-muted"> low</span></p>
                  </div>
                )}
              </div>
              {live.lowStock && live.lowStock.length > 0 && (
                <p className="mt-2 truncate text-[11px] text-muted">Low stock: <span className="font-medium text-ink-800">{live.lowStock.slice(0, 4).map((i: any) => i.name).join(", ")}{live.lowStock.length > 4 ? ` +${live.lowStock.length - 4} more` : ""}</span></p>
              )}
            </Card>
          )}

          {/* Range selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3">
            <SegmentedPills
              options={[{ id: "today", label: "Today" }, { id: "7d", label: "Last 7 days" }, { id: "14d", label: "Last 14 days" }, { id: "30d", label: "Last 30 days" }, { id: "month", label: "This month" }]}
              value={rangeKey}
              onChange={pickRange}
            />
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <CalendarDays className="h-3.5 w-3.5" />
              <input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setRangeKey("custom"); }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-brand-500 focus:outline-none" />
              <span>to</span>
              <input type="date" value={to} min={from} max={today} onChange={(e) => { setTo(e.target.value); setRangeKey("custom"); }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-brand-500 focus:outline-none" />
            </div>
          </div>

          {/* Charts */}
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard title="Hourly sales · today" subtitle="Invoiced value by hour (IST)" className="lg:col-span-2">
              <ResponsiveContainer width="100%" height={224}>
                <AreaChart data={charts.hourlySales} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="hourlyFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#E99652" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#E99652" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" vertical={false} />
                  <XAxis dataKey="hour" tickFormatter={(h) => hourLabel(Number(h))} tick={{ fontSize: 11, fill: "#79716B" }} axisLine={false} tickLine={false} interval={2} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11, fill: "#79716B" }} axisLine={false} tickLine={false} width={54} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} labelFormatter={(h) => `${hourLabel(Number(h))}`} />
                  <Area type="monotone" dataKey="salesPaise" stroke="#E99652" strokeWidth={2.4} fill="url(#hourlyFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Payment methods" subtitle={`${fmtDate(from)} – ${fmtDate(to)}`}>
              {pieData.length === 0 ? (
                <EmptyState title="No payments in this period" description="Payments appear here once bills are settled." />
              ) : (
                <div>
                  <ResponsiveContainer width="100%" height={150}>
                    <PieChart>
                      <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={44} outerRadius={68} paddingAngle={2} strokeWidth={0}>
                        {pieData.map((_: any, i: number) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: any, n: any) => [inr(v), n]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="mt-1 space-y-1.5">
                    {pieData.map((p: any, i: number) => (
                      <div key={p.method} className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 text-slate-600"><span className="h-2 w-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />{p.name} <span className="text-slate-400">· {p.count}</span></span>
                        <span className="font-semibold text-slate-800">{inr(p.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </ChartCard>

            <ChartCard title="Daily sales" subtitle={`${fmtDate(from)} – ${fmtDate(to)} · total ${inr(rangeTotal)}`} className="lg:col-span-2">
              <ResponsiveContainer width="100%" height={224}>
                <AreaChart data={charts.dailySales} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dailyFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#25845B" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#25845B" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d) => fmtDateShort(String(d))} tick={{ fontSize: 11, fill: "#79716B" }} axisLine={false} tickLine={false} minTickGap={22} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11, fill: "#79716B" }} axisLine={false} tickLine={false} width={54} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} labelFormatter={(d) => fmtDate(String(d))} />
                  <Area type="monotone" dataKey="salesPaise" stroke="#25845B" strokeWidth={2.4} fill="url(#dailyFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Best-selling products" subtitle={`${fmtDate(from)} – ${fmtDate(to)} · by revenue`}>
              {(charts.topProducts ?? []).length === 0 ? (
                <EmptyState title="No product sales yet" />
              ) : (
                <div className="space-y-3">
                  {charts.topProducts.map((p: any, i: number) => {
                    const max = charts.topProducts[0].revenuePaise || 1;
                    return (
                      <div key={p.name}>
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-slate-700"><span className="mr-1.5 text-slate-400">{i + 1}.</span>{p.name}</span>
                          <span className="shrink-0 font-semibold text-slate-900">{inr(p.revenuePaise)}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(4, Math.round((p.revenuePaise / max) * 100))}%` }} /></div>
                          <span className="w-10 text-right text-[10px] text-slate-400">{p.qty} sold</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ChartCard>

            <ChartCard title="Weekly revenue" subtitle="Last 8 weeks">
              <ResponsiveContainer width="100%" height={196}>
                <BarChart data={charts.weeklyRevenue} margin={{ top: 6, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} width={50} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} cursor={{ fill: "rgba(41,37,33,0.04)" }} />
                  <Bar dataKey="salesPaise" fill="#E99652" radius={[6, 6, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Monthly revenue" subtitle="Last 6 months">
              <ResponsiveContainer width="100%" height={196}>
                <BarChart data={charts.monthlyRevenue} margin={{ top: 6, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} width={50} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} cursor={{ fill: "rgba(41,37,33,0.04)" }} />
                  <Bar dataKey="salesPaise" fill="#8C6A4F" radius={[6, 6, 0, 0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Branch comparison" subtitle={`Net sales ${fmtDate(from)} – ${fmtDate(to)}`}>
              {(charts.branchComparison ?? []).length <= 1 ? (
                <EmptyState title="Only one branch in this view" description="Choose “All branches” in the top bar — or add a branch — to compare performance." />
              ) : (
                <ResponsiveContainer width="100%" height={196}>
                  <BarChart data={charts.branchComparison} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="code" tick={{ fontSize: 11, fill: "#79716B" }} axisLine={false} tickLine={false} width={38} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Net sales"]} cursor={{ fill: "rgba(41,37,33,0.04)" }} />
                    <Bar dataKey="salesPaise" fill="#E99652" radius={[0, 6, 6, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </div>

          {/* Tables */}
          <div className="grid gap-4 xl:grid-cols-3">
            <SectionCard title="Recent orders" subtitle="Latest orders across the selected view" className="xl:col-span-2" bodyClassName="p-0 sm:p-0" actions={can("orders.view") ? <Link to="/orders" className="text-xs font-semibold text-brand-700 hover:underline">View all</Link> : null}>
              {tables.recentOrders.length === 0 ? (
                <EmptyState title="No orders yet" description="Orders from the waiter app and billing counter will show up here." />
              ) : (
                <TableWrap>
                  <thead className="bg-slate-50/70"><tr><Th>Order</Th><Th>Table / type</Th><Th>Waiter</Th><Th>Status</Th><Th className="text-right">Total</Th><Th>Time</Th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {tables.recentOrders.map((o: any) => (
                      <tr key={o.id} className="hover:bg-slate-50/60">
                        <Td className="font-medium text-slate-900">{o.order_number}</Td>
                        <Td>{o.table_number ? `Table ${o.table_number}` : o.order_type.replace("_", " ").toLowerCase()}</Td>
                        <Td className="text-slate-500">{o.waiter_name ?? "—"}</Td>
                        <Td><Badge tone={toneForStatus(o.status)} dot>{o.status.replace("_", " ")}</Badge></Td>
                        <Td className="text-right font-semibold text-slate-900">{inr(o.total_paise)}</Td>
                        <Td className="text-xs text-slate-500">{fmtDateTime(o.created_at)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </SectionCard>

            <SectionCard title="Employee performance" subtitle="Sales by waiter in the selected range" bodyClassName="p-0 sm:p-0">
              {tables.employeePerformance.length === 0 ? (
                <EmptyState title="No waiter sales yet" />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {tables.employeePerformance.map((e: any, i: number) => (
                    <li key={e.employeeId} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-600">{i + 1}</span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-800">{e.name}</p>
                          <p className="text-[11px] text-slate-500">{e.role ?? "Staff"} · {e.orders} orders</p>
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-slate-900">{inr(e.salesPaise)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard title="Top-selling products" subtitle="By revenue in range" bodyClassName="p-0 sm:p-0">
              {tables.topProducts.length === 0 ? (
                <EmptyState title="Nothing sold yet" />
              ) : (
                <TableWrap>
                  <thead className="bg-slate-50/70"><tr><Th>Product</Th><Th>Category</Th><Th className="text-right">Qty</Th><Th className="text-right">Revenue</Th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {tables.topProducts.map((p: any) => (
                      <tr key={p.name}><Td className="font-medium text-slate-800">{p.name}</Td><Td className="text-xs text-slate-500">{p.category}</Td><Td className="text-right">{p.qty}</Td><Td className="text-right font-semibold">{inr(p.revenuePaise)}</Td></tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </SectionCard>

            <SectionCard title="Branch performance" subtitle={`Net sales ${fmtDate(from)} – ${fmtDate(to)}`} className="xl:col-span-2" bodyClassName="p-0 sm:p-0">
              <TableWrap>
                <thead className="bg-slate-50/70"><tr><Th>Branch</Th><Th className="text-right">Invoices</Th><Th className="text-right">Gross</Th><Th className="text-right">Discounts</Th><Th className="text-right">Refunds</Th><Th className="text-right">Expenses</Th><Th className="text-right">Net sales</Th><Th className="text-right">Avg bill</Th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {tables.branchPerformance.map((b: any) => (
                    <tr key={b.branchId}>
                      <Td><span className="font-medium text-slate-900">{b.branch}</span> <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">{b.code}</span></Td>
                      <Td className="text-right">{b.orders}</Td><Td className="text-right">{inr(b.grossPaise)}</Td><Td className="text-right">{inr(b.discountsPaise)}</Td>
                      <Td className="text-right">{inr(b.refundsPaise)}</Td><Td className="text-right">{inr(b.expensesPaise)}</Td>
                      <Td className="text-right font-semibold text-slate-900">{inr(b.salesPaise)}</Td><Td className="text-right">{inr(b.avgOrderPaise)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </SectionCard>

            <SectionCard title="Recent transactions" subtitle="Latest payment records" bodyClassName="p-0 sm:p-0" actions={can("payments.view") ? <Link to="/payments" className="text-xs font-semibold text-brand-700 hover:underline">View all</Link> : null}>
              {tables.recentTransactions.length === 0 ? (
                <EmptyState title="No payments yet" />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {tables.recentTransactions.slice(0, 6).map((t: any) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800"><CreditCard className="h-3.5 w-3.5 text-slate-400" /> {METHOD_LABEL[t.method] ?? t.method} <span className="text-[10px] font-normal text-slate-400">· {t.invoice_number}</span></p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">{t.mode === "SANDBOX" ? <Badge tone="violet">Sandbox</Badge> : <Badge tone="slate">Counter</Badge>} <Badge tone={toneForStatus(t.status)}>{t.status.replace("_", " ")}</Badge></p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-slate-900">{inr(t.amount_paise)}</p>
                        <p className="text-[10px] text-slate-400">{fmtDateTime(t.created_at)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
          <InfoNote>
            All figures are calculated from invoices, payments, refunds and expense records for the selected branch and date range. Sandbox transactions are simulated and clearly marked — they are not real gateway payments.
          </InfoNote>
        </>
      )}
    </div>
  );
}

function ClipboardIcon(props: any) {
  return <FileText {...props} />;
}

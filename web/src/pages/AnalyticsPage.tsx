import { useCallback, useEffect, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, RefreshCw } from "lucide-react";
import { errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { addDaysStr, fmtDate, fmtDateShort, inr, inrCompact, todayIST } from "../lib/format";
import { Button, EmptyState, ErrorBanner, LoadingBlock, PageHeader, SectionCard, SegmentedPills, StatCard, TableWrap, Td, Th } from "../components/ui";

const PIE_COLORS = ["#E99652", "#25845B", "#8C6A4F", "#D99536", "#D34F4F", "#B96A2E"];
const METHOD_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };
const tooltipStyle = { borderRadius: 12, border: "1px solid #F0E2D5", fontSize: 12, boxShadow: "0 8px 24px rgba(41,37,33,0.08)", background: "#FFFFFF" };

export default function AnalyticsPage() {
  const { branchId, branch } = useAuth();
  const today = todayIST();
  const [from, setFrom] = useState(addDaysStr(today, -29));
  const [to, setTo] = useState(today);
  const [preset, setPreset] = useState("30d");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ from, to });
      if (branchId) qs.set("branchId", branchId);
      setData(await get(`/api/dashboard?${qs.toString()}`));
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [from, to, branchId]);

  useEffect(() => { load(); }, [load]);

  const pick = (key: string) => {
    setPreset(key);
    const t = todayIST();
    setTo(t);
    if (key === "7d") setFrom(addDaysStr(t, -6));
    else if (key === "30d") setFrom(addDaysStr(t, -29));
    else if (key === "90d") setFrom(addDaysStr(t, -89));
    else if (key === "month") setFrom(`${t.slice(0, 7)}-01`);
  };

  const charts = data?.charts;
  const tables = data?.tables;

  const totals = useMemo(() => {
    const daily = charts?.dailySales ?? [];
    const sales = daily.reduce((s: number, d: any) => s + d.salesPaise, 0);
    const orders = daily.reduce((s: number, d: any) => s + d.orders, 0);
    const b = charts?.branchComparison ?? [];
    const refunds = b.reduce((s: number, x: any) => s + x.refundsPaise, 0);
    const discounts = b.reduce((s: number, x: any) => s + x.discountsPaise, 0);
    const expenses = b.reduce((s: number, x: any) => s + x.expensesPaise, 0);
    const bestDay = daily.reduce((best: any, d: any) => (!best || d.salesPaise > best.salesPaise ? d : best), null);
    return { sales, orders, aov: orders ? Math.round(sales / orders) : 0, refunds, discounts, expenses, bestDay, net: sales - refunds };
  }, [charts]);

  const pieData = (charts?.paymentBreakdown ?? []).map((p: any) => ({ name: METHOD_LABEL[p.method] ?? p.method, value: p.amountPaise, count: p.count, method: p.method }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Analytics"
        subtitle={`Sales trends, payment mix, product performance and branch comparison${branch ? ` · ${branch.name}` : " · all branches"}`}
        actions={<Button variant="secondary" size="sm" onClick={load} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3">
        <SegmentedPills options={[{ id: "7d", label: "Last 7 days" }, { id: "30d", label: "Last 30 days" }, { id: "90d", label: "Last 90 days" }, { id: "month", label: "This month" }]} value={preset} onChange={pick} />
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <CalendarDays className="h-3.5 w-3.5" />
          <input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700" />
          <span>to</span>
          <input type="date" value={to} min={from} max={today} onChange={(e) => { setTo(e.target.value); setPreset("custom"); }} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700" />
        </div>
      </div>

      {loading && !data ? <LoadingBlock /> : charts && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Net sales in range" value={inr(totals.net)} hint={`${fmtDate(from)} – ${fmtDate(to)}`} icon={<BarChart3 className="h-4 w-4" />} tone="teal" />
            <StatCard label="Billed invoices" value={totals.orders} hint={`AOV ${inr(totals.aov)}`} tone="blue" />
            <StatCard label="Discounts given" value={inr(totals.discounts)} hint={`Refunds ${inr(totals.refunds)}`} tone="amber" />
            <StatCard label="Expenses" value={inr(totals.expenses)} hint={totals.bestDay ? `Best day ${fmtDateShort(totals.bestDay.date)} · ${inr(totals.bestDay.salesPaise)}` : undefined} tone="slate" />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <SectionCard title="Daily sales" subtitle={`${fmtDate(from)} – ${fmtDate(to)}`} className="lg:col-span-2" bodyClassName="pt-3">
              <ResponsiveContainer width="100%" height={250}>
                <AreaChart data={charts.dailySales} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="anDaily" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#E99652" stopOpacity={0.26} /><stop offset="100%" stopColor="#E99652" stopOpacity={0.02} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d) => fmtDateShort(String(d))} tick={{ fontSize: 11, fill: "#79716B" }} axisLine={false} tickLine={false} minTickGap={24} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 11, fill: "#79716B" }} axisLine={false} tickLine={false} width={54} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} labelFormatter={(d) => fmtDate(String(d))} />
                  <Area type="monotone" dataKey="salesPaise" stroke="#E99652" strokeWidth={2.2} fill="url(#anDaily)" />
                </AreaChart>
              </ResponsiveContainer>
            </SectionCard>

            <SectionCard title="Payment mix" subtitle="Collected in range" bodyClassName="pt-3">
              {pieData.length === 0 ? <EmptyState title="No payments in range" /> : (
                <>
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
                </>
              )}
            </SectionCard>

            <SectionCard title="Weekly revenue" subtitle="Last 8 weeks" bodyClassName="pt-3">
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={charts.weeklyRevenue} margin={{ top: 6, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} width={50} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} cursor={{ fill: "rgba(15,23,42,0.04)" }} />
                  <Bar dataKey="salesPaise" fill="#E99652" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </SectionCard>

            <SectionCard title="Monthly revenue" subtitle="Last 6 months" bodyClassName="pt-3">
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={charts.monthlyRevenue} margin={{ top: 6, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} width={50} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} cursor={{ fill: "rgba(15,23,42,0.04)" }} />
                  <Bar dataKey="salesPaise" fill="#8C6A4F" radius={[6, 6, 0, 0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
            </SectionCard>

            <SectionCard title="Top products by revenue" subtitle="Invoice items (excluding cancelled invoices)" bodyClassName="pt-3">
              {(charts.topProducts ?? []).length === 0 ? <EmptyState title="No product sales in range" /> : (
                <ResponsiveContainer width="100%" height={Math.max(180, charts.topProducts.length * 36)}>
                  <BarChart data={charts.topProducts} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v) => (String(v).length > 18 ? `${String(v).slice(0, 17)}…` : String(v))} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any, _n: any, p: any) => [inr(v), "Revenue"]} labelFormatter={(l) => String(l)} cursor={{ fill: "rgba(15,23,42,0.04)" }} />
                    <Bar dataKey="revenuePaise" fill="#E99652" radius={[0, 6, 6, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </SectionCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Branch comparison" subtitle="Net sales in selected range" bodyClassName="p-0 sm:p-0">
              <TableWrap>
                <thead className="bg-slate-50/70"><tr><Th>Branch</Th><Th className="text-right">Invoices</Th><Th className="text-right">Gross</Th><Th className="text-right">Discounts</Th><Th className="text-right">Refunds</Th><Th className="text-right">Expenses</Th><Th className="text-right">Net sales</Th><Th className="text-right">AOV</Th></tr></thead>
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

            <SectionCard title="Employee performance" subtitle="Sales by waiter in selected range" bodyClassName="pt-3">
              {tables.employeePerformance.length === 0 ? <EmptyState title="No waiter sales in range" /> : (
                <ResponsiveContainer width="100%" height={Math.max(180, tables.employeePerformance.length * 38)}>
                  <BarChart data={tables.employeePerformance} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F0E2D5" horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "#79716B" }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [inr(v), "Sales"]} cursor={{ fill: "rgba(15,23,42,0.04)" }} />
                    <Bar dataKey="salesPaise" fill="#7c3aed" radius={[0, 6, 6, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Activity, Building2, CircleDollarSign, Globe, LifeBuoy, RefreshCw, Target, UserPlus } from "lucide-react";
import { errorMessage, get } from "../../lib/api";
import { inr } from "../../lib/format";
import { Badge, Button, Card, ErrorBanner, LoadingBlock, MetricStrip, PageHeader, StatCard, TableWrap, Td, Th } from "../../components/ui";
import { fmtDate } from "./shared";

export default function PlatformOverview({ onOpenTab }: { onOpenTab: (tab: string) => void }) {
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    get("/api/platform/reports").then((res) => setReport(res.report)).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!report) return <LoadingBlock label="Loading platform overview…" />;

  const c = report.customers;
  const b = report.billing;
  const r = report.crm;
  const s = report.support;

  return (
    <div>
      <PageHeader
        title="Platform overview"
        subtitle={`KAROBIX business snapshot across SaaS restaurants, sales pipeline, onboarding, subscriptions, online orders and support. Generated ${fmtDate(report.generatedAt)}.`}
        actions={<Button variant="secondary" size="sm" onClick={load} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />

      <MetricStrip columns={4} className="mb-5">
        <StatCard label="SaaS restaurants" value={c.total} hint={`${c.byStatus.active} active · ${c.byStatus.trial} trial · ${c.byStatus.suspended} suspended`} icon={<Building2 />} tone="teal" />
        <StatCard label="Monthly recurring revenue" value={inr(b.mrrPaise)} hint={`ARR ${inr(b.arrPaise)}`} icon={<CircleDollarSign />} tone="green" />
        <StatCard label="Outstanding invoices" value={inr(b.outstandingPaise)} hint={`${b.overdueInvoices} overdue`} icon={<CircleDollarSign />} tone={b.overdueInvoices > 0 ? "amber" : "slate"} />
        <StatCard label="Open support tickets" value={(s.byStatus.OPEN ?? 0) + (s.byStatus.IN_PROGRESS ?? 0)} hint={`${s.byStatus.WAITING_CUSTOMER ?? 0} waiting on customer`} icon={<LifeBuoy />} tone="blue" />
      </MetricStrip>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink-900">Sales pipeline</h2>
            <Target className="h-4 w-4 text-muted" />
          </div>
          <p className="kb-num mt-2 text-2xl font-bold text-ink-900">{r.open} <span className="text-sm font-medium text-muted">open leads</span></p>
          <p className="mt-1 text-[12px] text-muted">{r.converted} converted · {r.conversionRate}% conversion · {r.overdueReminders} overdue follow-ups</p>
          <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => onOpenTab("leads")}>Open CRM →</Button>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-bold text-ink-900">Onboarding</h2>
          <p className="kb-num mt-2 text-2xl font-bold text-ink-900">{report.onboarding.total} <span className="text-sm font-medium text-muted">cases</span></p>
          <p className="mt-1 text-[12px] text-muted">
            {Object.entries(report.onboarding.counts).filter(([, n]) => Number(n) > 0).map(([k, n]) => `${n} ${String(k).toLowerCase().replace(/_/g, " ")}`).join(" · ") || "No cases yet"}
          </p>
          <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => onOpenTab("onboarding")}>Open onboarding →</Button>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-bold text-ink-900">Subscriptions</h2>
          <p className="kb-num mt-2 text-2xl font-bold text-ink-900">{b.counts.active} <span className="text-sm font-medium text-muted">active</span></p>
          <p className="mt-1 text-[12px] text-muted">{b.counts.trialing} trialing · {b.counts.past_due} past due · {b.counts.cancelled} cancelled</p>
          <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => onOpenTab("billing")}>Open billing →</Button>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink-900">Restaurant operations</h2>
            <Activity className="h-4 w-4 text-muted" />
          </div>
          <p className="kb-num mt-2 text-2xl font-bold text-ink-900">{report.operations.restaurantEndCustomers} <span className="text-sm font-medium text-muted">end-customers</span></p>
          <p className="mt-1 text-[12px] text-muted">{report.operations.branches} outlets · {report.operations.invoices} restaurant invoices · {report.operations.onlinePosOrders} online POS orders</p>
        </Card>
      </div>

      <Card className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Globe className="h-4 w-4 text-muted" /> Online ordering channels</h2>
            <p className="mt-0.5 text-[12px] text-muted">Official partner API readiness and order performance across all restaurants.</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onOpenTab("integrations")}>Integration details</Button>
        </div>
        <TableWrap>
          <thead className="bg-canvas"><tr><Th>Channel</Th><Th>Integration readiness</Th><Th>Connected restaurants</Th><Th>Orders</Th><Th>Order value</Th><Th>Pending acceptance</Th><Th>Completed</Th></tr></thead>
          <tbody className="divide-y divide-line">
            {(report.online ?? []).map((ch: any) => (
              <tr key={ch.channel}>
                <Td><span className="font-semibold text-ink-900">{ch.label}</span></Td>
                <Td>
                  <Badge tone={ch.ready ? "green" : "amber"} dot>{ch.ready ? "Ready" : "Blocked / pending approval"}</Badge>
                  {ch.blocker && !ch.ready && <p className="mt-1 max-w-md text-[11.5px] leading-snug text-muted">{ch.blocker}</p>}
                </Td>
                <Td className="kb-num">{ch.connectedTenants}</Td>
                <Td className="kb-num">{ch.orders}</Td>
                <Td className="kb-num">{inr(ch.gmvPaise)}</Td>
                <Td className="kb-num">{ch.pendingAcceptance}</Td>
                <Td className="kb-num">{ch.completed}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><UserPlus className="h-4 w-4 text-muted" /> Pipeline by stage</h2>
            <Button variant="ghost" size="sm" onClick={() => onOpenTab("leads")}>Open CRM</Button>
          </div>
          <ul className="mt-3 space-y-2">
            {(r.byStage ?? []).map((s: any) => {
              const max = Math.max(1, ...(r.byStage ?? []).map((x: any) => x.count));
              return (
                <li key={s.stage} className="text-[12.5px]">
                  <div className="flex justify-between"><span className="font-medium text-ink-800">{s.stage}</span><span className="kb-num text-muted">{s.count}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(s.count / max) * 100}%` }} /></div>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="p-4 sm:p-5">
          <h2 className="text-sm font-bold text-ink-900">Support desk</h2>
          <p className="mt-1 text-[12px] text-muted">Ticket counts across all restaurant customers.</p>
          <ul className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
            {Object.entries(s.byStatus ?? {}).map(([k, n]) => (
              <li key={k} className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2">
                <span className="text-ink-700">{String(k).replace(/_/g, " ").toLowerCase()}</span>
                <span className="kb-num font-semibold text-ink-900">{String(n)}</span>
              </li>
            ))}
          </ul>
          <Button variant="ghost" size="sm" className="mt-3 -ml-2" onClick={() => onOpenTab("support")}>Open support desk →</Button>
        </Card>
      </div>
    </div>
  );
}

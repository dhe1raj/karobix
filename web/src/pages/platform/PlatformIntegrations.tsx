import { useCallback, useEffect, useState } from "react";
import { Globe, RefreshCw, ShieldCheck } from "lucide-react";
import { errorMessage, get } from "../../lib/api";
import { inr } from "../../lib/format";
import { Badge, Button, Card, EmptyState, ErrorBanner, InfoNote, LoadingBlock, MetricStrip, StatCard, TableWrap, Td, Th } from "../../components/ui";
import { fmtDate, fmtEventType } from "./shared";

export default function PlatformIntegrations() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    get("/api/platform/integrations").then(setData).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return <LoadingBlock label="Loading integrations…" />;
  const channels: any[] = data.channels ?? [];
  const accounts: any[] = data.channelAccounts ?? [];
  const direct = channels.find((c) => c.channel === "DIRECT");
  const partnerBlocked = channels.filter((c) => c.channel !== "DIRECT" && !c.readiness?.ready);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink-900">Integrations overview</h2>
          <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">KAROBIX integrates with online ordering partners only through their official, authorized APIs. Unapproved or unconfigured channels stay disabled and are reported as blockers below.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={load} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
      </div>

      <MetricStrip columns={4} className="mb-4">
        <StatCard label="Direct ordering" value={direct?.orders ?? 0} hint={`${direct?.connectedTenants ?? 0} restaurants connected`} icon={<Globe />} tone="teal" />
        <StatCard label="Direct order value" value={inr(direct?.gmvPaise ?? 0)} hint={`${direct?.pendingAcceptance ?? 0} pending acceptance`} icon={<Globe />} tone="green" />
        <StatCard label="Connected partner accounts" value={accounts.length} hint="Swiggy, Zomato, ONDC" icon={<ShieldCheck />} tone="violet" />
        <StatCard label="Blocked partner channels" value={partnerBlocked.length} hint={partnerBlocked.map((c) => c.label).join(", ") || "All ready"} icon={<ShieldCheck />} tone={partnerBlocked.length ? "amber" : "green"} />
      </MetricStrip>

      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        {channels.map((ch: any) => {
          const r = ch.readiness ?? {};
          return (
            <Card key={ch.channel} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-ink-900">{ch.label}</h3>
                  <p className="mt-0.5 text-[12px] text-muted">{ch.channel === "DIRECT" ? "Built-in per-restaurant ordering page" : "Official partner API integration"}</p>
                </div>
                <Badge tone={r.ready ? "green" : "amber"} dot>{r.ready ? "Ready for connection" : "Pending approval / blocked"}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-4">
                <div><p className="text-muted">Connected</p><p className="kb-num font-semibold text-ink-900">{ch.connectedTenants}</p></div>
                <div><p className="text-muted">Orders</p><p className="kb-num font-semibold text-ink-900">{ch.orders}</p></div>
                <div><p className="text-muted">Order value</p><p className="kb-num font-semibold text-ink-900">{inr(ch.gmvPaise)}</p></div>
                <div><p className="text-muted">Pending / done</p><p className="kb-num font-semibold text-ink-900">{ch.pendingAcceptance} / {ch.completed}</p></div>
              </div>
              <p className="mt-3 text-[12px] text-muted">
                Feature flag: <span className="font-semibold text-ink-700">{r.featureEnabled ? "enabled" : "disabled"}</span> ({r.featureSource ?? "default"}) · Credentials: <span className="font-semibold text-ink-700">{r.credentialsConfigured ? "configured" : "not configured"}</span>
                {r.missingEnv?.length ? ` · Missing: ${r.missingEnv.join(", ")}` : ""}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{r.approvalNote}</p>
              {!r.ready && r.blocker && <div className="mt-2"><InfoNote tone="warning">{r.blocker}</InfoNote></div>}
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="border-b border-line px-4 py-3 sm:px-5">
          <h3 className="text-sm font-bold text-ink-900">Connected partner accounts</h3>
          <p className="mt-0.5 text-[12px] text-muted">Restaurants that finished connecting a partner channel (pending approval accounts included) with their mapping progress.</p>
        </div>
        {accounts.length === 0 ? <EmptyState icon={<Globe className="h-5 w-5" />} title="No partner accounts connected yet" description="Restaurant owners connect Swiggy, Zomato or ONDC from Online orders → Channels once the partner approves their account." /> : (
          <TableWrap>
            <thead className="bg-canvas"><tr><Th>Restaurant</Th><Th>Channel</Th><Th>Status</Th><Th>Partner account ID</Th><Th>Mapped outlets</Th><Th>Mapped items</Th><Th>Connected</Th></tr></thead>
            <tbody className="divide-y divide-line">
              {accounts.map((a: any, i: number) => (
                <tr key={`${a.tenant_id}-${a.channel}-${i}`}>
                  <Td><span className="font-medium text-ink-900">{a.tenant_name}</span></Td>
                  <Td><Badge tone="violet">{fmtEventType(a.channel)}</Badge></Td>
                  <Td><Badge tone={a.status === "CONNECTED" ? "green" : "amber"} dot>{fmtEventType(a.status)}</Badge></Td>
                  <Td className="font-mono text-[12px]">{a.external_account_id ?? "-"}</Td>
                  <Td className="kb-num">{Number(a.mapped_outlets) || 0}</Td>
                  <Td className="kb-num">{Number(a.mapped_items) || 0}</Td>
                  <Td className="whitespace-nowrap text-[12px] text-muted">{a.connected_at ? fmtDate(a.connected_at) : "-"}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
      <p className="mt-3 text-[11.5px] leading-relaxed text-muted">Verified behaviour: direct ordering is live end-to-end. Swiggy, Zomato and ONDC currently have no approved partner credentials on this server, so those channels remain disabled for every restaurant. Webhook endpoints accept only signed payloads from approved partners.</p>
    </div>
  );
}

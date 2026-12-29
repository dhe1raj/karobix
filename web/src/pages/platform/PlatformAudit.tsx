import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { errorMessage, get } from "../../lib/api";
import { Button, Card, EmptyState, ErrorBanner, Field, Input, LoadingBlock, TableWrap, Td, Th } from "../../components/ui";
import { fmtDate, fmtEventType } from "./shared";

export default function PlatformAudit() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [eventType, setEventType] = useState("");
  const [entityType, setEntityType] = useState("");
  const [q, setQ] = useState("");

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    const params = new URLSearchParams();
    if (eventType.trim()) params.set("eventType", eventType.trim());
    if (entityType.trim()) params.set("entityType", entityType.trim());
    if (q.trim()) params.set("q", q.trim());
    params.set("limit", "100");
    get(`/api/platform/audit?${params.toString()}`)
      .then(setData)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [eventType, entityType, q]);
  useEffect(load, [load]);

  const items = data?.items ?? [];

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-base font-bold text-ink-900">Platform audit log</h2>
        <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">Every sensitive platform action: owner and staff provisioning, lead changes, onboarding, billing, support and feature flags, plus tenant activity relevant to customer accounts.</p>
      </div>
      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Event type contains"><Input value={eventType} onChange={(e) => setEventType(e.target.value.toUpperCase())} placeholder="e.g. SUBSCRIPTION, ONLINE_ORDER, ONBOARDING" /></Field>
          <Field label="Entity type"><Input value={entityType} onChange={(e) => setEntityType(e.target.value.toLowerCase())} placeholder="e.g. website_lead, saas_invoice, tenant" /></Field>
          <Field label="Search user / entity / event">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or ID" className="pl-9" />
            </div>
          </Field>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-xs text-muted">{data ? `${items.length} shown of ${data.total} events` : "Loading events"}</span>
          <Button variant="secondary" size="sm" onClick={() => { setEventType(""); setEntityType(""); setQ(""); }}>Clear filters</Button>
        </div>
      </Card>
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card>
        {loading && !data && <LoadingBlock label="Loading audit log…" />}
        {data && items.length === 0 && <EmptyState title="No audit events match" description="Try a wider filter or clear the search." />}
        {items.length > 0 && (
          <TableWrap>
            <thead className="bg-canvas"><tr><Th>When</Th><Th>Event</Th><Th>Actor</Th><Th>Tenant</Th><Th>Entity</Th><Th>Details</Th></tr></thead>
            <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
              {items.map((e: any) => (
                <tr key={e.id}>
                  <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDate(e.created_at)}</Td>
                  <Td><span className="font-semibold text-ink-900">{fmtEventType(e.event_type)}</span></Td>
                  <Td className="text-[12.5px]">{e.user_name ?? "System"}</Td>
                  <Td className="text-[12.5px]">{e.tenant_name ?? (e.tenant_id ? e.tenant_id.slice(0, 8) : <span className="text-muted">Platform</span>)}</Td>
                  <Td className="text-[12px]">{e.entity_type ?? "-"}</Td>
                  <Td className="max-w-md break-words font-mono text-[11px] leading-relaxed text-muted">
                    {Object.entries(e.metadata ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(" · ")}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}

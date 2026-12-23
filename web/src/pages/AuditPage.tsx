import { useCallback, useEffect, useState } from "react";
import { Activity, ChevronDown, ChevronRight, RefreshCw, Search } from "lucide-react";
import { errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmtDateTime, humanize } from "../lib/format";
import { Badge, Button, EmptyState, ErrorBanner, Field, Input, LoadingBlock, PageHeader, Pager, SearchInput, SectionCard, Select, TableWrap, Tabs, Td, Th } from "../components/ui";

export default function AuditPage() {
  const { branchId } = useAuth();
  const [tab, setTab] = useState("audit");
  const [q, setQ] = useState("");
  const [eventType, setEventType] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [bizType, setBizType] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const pageSize = 50;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ limit: String(pageSize), offset: String((page - 1) * pageSize) });
      if (branchId) qs.set("branchId", branchId);
      if (q.trim()) qs.set("q", q.trim());
      if (eventType !== "ALL") qs.set("eventType", eventType);
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      setData(await get(`/api/audit-logs?${qs.toString()}`));
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [branchId, q, eventType, from, to, page]);

  const loadEvents = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (branchId) qs.set("branchId", branchId);
      if (bizType !== "ALL") qs.set("eventType", bizType);
      const res = await get(`/api/business-events?${qs.toString()}`);
      setEvents(res.items ?? []);
    } catch (e) { setError(errorMessage(e)); }
  }, [branchId, bizType]);

  useEffect(() => {
    const t = window.setTimeout(load, 250);
    return () => window.clearTimeout(t);
  }, [load]);
  useEffect(() => { if (tab === "events") loadEvents(); }, [tab, loadEvents]);

  const items = data?.items ?? [];
  const eventTypes: string[] = data?.eventTypes ?? [];
  const eventBadge = (type: string) => {
    if (/FAILED|CANCELLED|REJECTED|DELETED|REMOVED/.test(type)) return "red" as const;
    if (/REFUND|DISCOUNT|ADJUSTED|STOCK|WASTAGE|TRANSFER/.test(type)) return "amber" as const;
    if (/LOGIN|CREATED|REGISTERED|PAYMENT|APPROVED|PROCESSED|COMPLETED/.test(type)) return "green" as const;
    return "slate" as const;
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Activity log"
        subtitle="Append-only audit trail of sensitive actions: logins, invoices, discounts, payments, refunds, stock, menu prices and permissions."
        actions={<Button variant="secondary" size="sm" onClick={() => { load(); if (tab === "events") loadEvents(); }} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="rounded-2xl border border-slate-200/80 bg-white px-2 pt-1 sm:px-3">
        <Tabs tabs={[{ id: "audit", label: "Audit log", count: data?.total }, { id: "events", label: "Business events" }]} active={tab} onChange={setTab} />
        {tab === "audit" && (
          <div className="flex flex-wrap items-end gap-2.5 px-2 py-3 sm:px-1">
            <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Event, user, entity ID or metadata…" className="w-full sm:w-72" />
            <Field label="Event type">
              <Select value={eventType} onChange={(e) => { setEventType(e.target.value); setPage(1); }} className="w-56">
                <option value="ALL">All events</option>
                {eventTypes.map((e) => <option key={e} value={e}>{humanize(e)}</option>)}
              </Select>
            </Field>
            <Field label="From"><Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-36" /></Field>
            <Field label="To"><Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-36" /></Field>
            {(q || eventType !== "ALL" || from || to) && <Button variant="ghost" size="sm" onClick={() => { setQ(""); setEventType("ALL"); setFrom(""); setTo(""); setPage(1); }}>Clear filters</Button>}
          </div>
        )}
        {tab === "events" && (
          <div className="flex flex-wrap items-center gap-2.5 px-2 py-3 sm:px-1">
            <Select value={bizType} onChange={(e) => setBizType(e.target.value)} className="w-56">
              <option value="ALL">All business events</option>
              {["SALE_COMPLETED", "PAYMENT_RECEIVED", "PAYMENT_FAILED", "REFUND_COMPLETED", "ORDER_CREATED", "ORDER_CANCELLED", "INVOICE_CANCELLED"].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
            </Select>
            <span className="text-[11px] text-slate-400">Simplified, append-only stream for integrations and reporting.</span>
          </div>
        )}
      </div>

      {tab === "audit" && (
        <SectionCard bodyClassName="p-0 sm:p-0">
          {loading && !data ? <LoadingBlock /> : items.length === 0 ? (
            <EmptyState icon={<Search className="h-5 w-5" />} title="No audit entries match" description="Try clearing the filters or a wider date range." />
          ) : (
            <TableWrap>
              <thead className="bg-slate-50/70"><tr><Th /><Th>Time</Th><Th>User</Th><Th>Event</Th><Th>Entity</Th><Th>Branch</Th><Th>Summary</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((l: any) => {
                  const open = expanded === l.id;
                  const meta = l.metadata && Object.keys(l.metadata).length > 0 ? l.metadata : null;
                  return (
                    <FragmentRow key={l.id}>
                      <tr onClick={() => setExpanded(open ? null : l.id)} className="cursor-pointer hover:bg-slate-50/70">
                        <Td className="w-8 text-slate-400">{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</Td>
                        <Td className="text-xs text-slate-500">{fmtDateTime(l.created_at)}</Td>
                        <Td className="text-sm text-slate-800">{l.user_name ?? "System"}</Td>
                        <Td><Badge tone={eventBadge(l.event_type)}>{humanize(l.event_type)}</Badge></Td>
                        <Td className="text-xs text-slate-500">{l.entity_type}{l.entity_id ? ` · ${String(l.entity_id).slice(0, 8)}` : ""}</Td>
                        <Td className="text-xs text-slate-500">{l.branch_id ? String(l.branch_id).slice(0, 8) : "—"}</Td>
                        <Td className="max-w-[320px]"><div className="truncate text-xs text-slate-500" title={meta ? JSON.stringify(meta) : ""}>{meta ? JSON.stringify(meta) : "—"}</div></Td>
                      </tr>
                      {open && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={7} className="px-5 py-3">
                            <div className="grid gap-2 text-xs sm:grid-cols-2">
                              <div><span className="text-slate-400">Event:</span> <span className="font-mono text-slate-700">{l.event_type}</span></div>
                              <div><span className="text-slate-400">Entity:</span> <span className="font-mono text-slate-700">{l.entity_type} · {l.entity_id ?? "—"}</span></div>
                              <div><span className="text-slate-400">User ID:</span> <span className="font-mono text-slate-700">{l.user_id ?? "—"}</span></div>
                              <div><span className="text-slate-400">Correlation ID:</span> <span className="font-mono text-slate-700">{l.correlation_id ?? "—"}</span></div>
                              <div><span className="text-slate-400">IP:</span> <span className="font-mono text-slate-700">{l.ip ?? "—"}</span></div>
                              <div><span className="text-slate-400">Timestamp:</span> <span className="font-mono text-slate-700">{l.created_at}</span></div>
                            </div>
                            {meta && <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-700">{JSON.stringify(meta, null, 2)}</pre>}
                          </td>
                        </tr>
                      )}
                    </FragmentRow>
                  );
                })}
              </tbody>
            </TableWrap>
          )}
          <Pager page={page} pageSize={pageSize} total={data?.total ?? 0} onPage={setPage} />
        </SectionCard>
      )}

      {tab === "events" && (
        <SectionCard bodyClassName="p-0 sm:p-0">
          {events.length === 0 ? <EmptyState icon={<Activity className="h-5 w-5" />} title="No business events yet" description="Completed sales, payments and refunds are published here for downstream integrations." /> : (
            <TableWrap>
              <thead className="bg-slate-50/70"><tr><Th>Time</Th><Th>Event</Th><Th>Entity</Th><Th>Payload</Th><Th>Correlation</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((e: any) => (
                  <tr key={e.id}>
                    <Td className="text-xs text-slate-500">{fmtDateTime(e.created_at)}</Td>
                    <Td><Badge tone={eventBadge(e.event_type)}>{humanize(e.event_type)}</Badge></Td>
                    <Td className="text-xs text-slate-500">{e.entity_type} · {String(e.entity_id ?? "").slice(0, 8)}</Td>
                    <Td className="max-w-[380px]"><div className="truncate font-mono text-[11px] text-slate-600" title={JSON.stringify(e.payload)}>{JSON.stringify(e.payload)}</div></Td>
                    <Td className="font-mono text-[10px] text-slate-400">{e.correlation_id ? String(e.correlation_id).slice(0, 12) : "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </SectionCard>
      )}

      <p className="text-[11px] leading-relaxed text-slate-400">
        Ordinary business users cannot edit or delete audit entries — the API only exposes read access through the <code className="font-mono">audit.view</code> permission. Correlation IDs match the <code className="font-mono">x-correlation-id</code> response header for each request.
      </p>
    </div>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

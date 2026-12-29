import { useCallback, useEffect, useState } from "react";
import { LifeBuoy, Search, Send } from "lucide-react";
import { errorMessage, get, patch, post } from "../../lib/api";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, Select, SegmentedPills, TableWrap, Td, Textarea, Th } from "../../components/ui";
import { SUPPORT_CATEGORY_OPTIONS, fmtDate, fmtEventType } from "./shared";

const STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"];
const STATUS_TONE: Record<string, "blue" | "amber" | "violet" | "green" | "slate"> = { OPEN: "blue", IN_PROGRESS: "amber", WAITING_CUSTOMER: "violet", RESOLVED: "green", CLOSED: "slate" };
const STATUS_LABEL: Record<string, string> = { OPEN: "Open", IN_PROGRESS: "In progress", WAITING_CUSTOMER: "Waiting on customer", RESOLVED: "Resolved", CLOSED: "Closed" };

export default function PlatformSupport() {
  const [data, setData] = useState<any>(null);
  const [staff, setStaff] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [query, setQuery] = useState("");

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (priorityFilter !== "ALL") params.set("priority", priorityFilter);
    if (query.trim()) params.set("q", query.trim());
    params.set("limit", "100");
    get(`/api/platform/support/tickets?${params.toString()}`)
      .then(setData)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [statusFilter, priorityFilter, query]);
  useEffect(load, [load]);
  useEffect(() => { get("/api/platform/staff").then((res) => setStaff(res.staff ?? [])).catch(() => {}); }, []);

  const [ticketId, setTicketId] = useState<string | null>(null);
  const [ticket, setTicket] = useState<any>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [meta, setMeta] = useState({ status: "OPEN", priority: "MEDIUM", assignedTo: "", resolutionSummary: "" });

  const openTicket = (id: string) => {
    setTicketId(id);
    setTicket(null);
    setDetailError(null);
    setMsg(null);
    setReply("");
    setInternal(false);
    get(`/api/platform/support/tickets/${id}`).then((res) => {
      setTicket(res.ticket);
      setMeta({ status: res.ticket.status, priority: res.ticket.priority, assignedTo: res.ticket.assigned_to ?? "", resolutionSummary: res.ticket.resolution_summary ?? "" });
    }).catch((e) => setDetailError(errorMessage(e)));
  };
  const applyTicket = (t: any) => {
    if (!t) return;
    setTicket(t);
    setMeta({ status: t.status, priority: t.priority, assignedTo: t.assigned_to ?? "", resolutionSummary: t.resolution_summary ?? "" });
  };
  const refresh = (id: string) => get(`/api/platform/support/tickets/${id}`).then((res) => applyTicket(res.ticket)).catch(() => {});

  const sendReply = async () => {
    if (!ticketId || !reply.trim()) return;
    setBusy("reply");
    setDetailError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/support/tickets/${ticketId}/messages`, { body: reply.trim(), isInternal: internal });
      applyTicket(res.ticket);
      setReply("");
      setInternal(false);
      setMsg("Reply added.");
      load();
    } catch (e) { setDetailError(errorMessage(e)); } finally { setBusy(null); }
  };
  const saveMeta = async () => {
    if (!ticketId || !ticket) return;
    setBusy("meta");
    setDetailError(null);
    setMsg(null);
    try {
      const body: any = {};
      if (meta.status !== ticket.status) body.status = meta.status;
      if (meta.priority !== ticket.priority) body.priority = meta.priority;
      if (meta.assignedTo !== (ticket.assigned_to ?? "")) body.assignedTo = meta.assignedTo || null;
      if (meta.resolutionSummary !== (ticket.resolution_summary ?? "")) body.resolutionSummary = meta.resolutionSummary.trim() || null;
      if (!Object.keys(body).length) { setMsg("Nothing to update."); return; }
      const res = await patch(`/api/platform/support/tickets/${ticketId}`, body);
      applyTicket(res.ticket);
      setMsg("Ticket updated.");
      load();
    } catch (e) { setDetailError(errorMessage(e)); } finally { setBusy(null); }
  };

  const items = data?.items ?? [];
  const counts = data?.counts ?? {};

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-base font-bold text-ink-900">Support desk</h2>
        <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">Tickets raised by restaurant teams. Reply to the customer, add internal notes the customer never sees, assign an owner and resolve or reopen tickets.</p>
      </div>
      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SegmentedPills
            options={[{ id: "ALL", label: "All", count: Object.values(counts).reduce((a: number, b: any) => a + Number(b || 0), 0) }, ...STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s], count: counts[s] ?? 0 }))]}
            value={statusFilter}
            onChange={setStatusFilter}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="sm:w-40">
              <option value="ALL">All priorities</option><option value="URGENT">Urgent</option><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option>
            </Select>
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ticket, subject, restaurant or customer" className="pl-9" />
            </div>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card>
        {loading && !data && <LoadingBlock label="Loading support tickets…" />}
        {data && items.length === 0 && <EmptyState icon={<LifeBuoy className="h-5 w-5" />} title="No support tickets" description="Tickets raised by restaurant customers will appear here." />}
        {items.length > 0 && (
          <TableWrap>
            <thead className="bg-canvas"><tr><Th>Ticket</Th><Th>Restaurant</Th><Th>Subject</Th><Th>Category</Th><Th>Priority</Th><Th>Status</Th><Th>Assigned</Th><Th>Updated</Th><Th /></tr></thead>
            <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
              {items.map((t: any) => (
                <tr key={t.id} className="cursor-pointer hover:bg-brand-50/40" onClick={() => openTicket(t.id)}>
                  <Td className="font-mono text-[12px] font-semibold text-ink-900">{t.ticket_number}</Td>
                  <Td><span className="font-medium text-ink-800">{t.tenant_name ?? "-"}</span>{t.tenant_status && t.tenant_status !== "active" && <p className="text-[11px] text-amber-700">Account: {t.tenant_status}</p>}</Td>
                  <Td><span className="font-medium text-ink-900">{t.subject}</span><p className="text-[11.5px] text-muted">{t.created_by_name}</p></Td>
                  <Td className="text-[12.5px]">{SUPPORT_CATEGORY_OPTIONS.find((c) => c.id === t.category)?.label ?? t.category}</Td>
                  <Td><Badge tone={t.priority === "URGENT" ? "red" : t.priority === "HIGH" ? "amber" : "slate"}>{t.priority}</Badge></Td>
                  <Td><Badge tone={STATUS_TONE[t.status] ?? "slate"} dot>{STATUS_LABEL[t.status] ?? t.status}</Badge></Td>
                  <Td className="text-[12.5px]">{t.assigned_to_name ?? <span className="text-muted">Unassigned</span>}</Td>
                  <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDate(t.updated_at)}</Td>
                  <Td><Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); openTicket(t.id); }}>Open</Button></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Modal open={!!ticketId} onClose={() => { setTicketId(null); setTicket(null); }} title={ticket ? `${ticket.ticket_number} · ${ticket.subject}` : "Support ticket"} subtitle={ticket ? `${ticket.tenant_name ?? ""} · opened by ${ticket.created_by_name} (${ticket.created_by_email ?? ""}) · ${fmtDate(ticket.created_at)}` : undefined} size="xl">
        {!ticket && !detailError && <LoadingBlock />}
        {detailError && !ticket && <ErrorBanner message={detailError} onRetry={() => ticketId && openTicket(ticketId)} />}
        {ticket && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0 space-y-3">
              {detailError && <InfoNote tone="warning">{detailError}</InfoNote>}
              {msg && <InfoNote tone="success">{msg}</InfoNote>}
              <ol className="space-y-3">
                {(ticket.messages ?? []).map((m: any) => (
                  <li key={m.id} className={`rounded-[10px] border p-3 ${m.is_internal ? "border-amber-200 bg-amber-50" : m.author_type === "CUSTOMER" ? "border-line bg-canvas" : "border-brand-200 bg-brand-50"}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-ink-900">
                        {m.author_name} · {m.author_type === "CUSTOMER" ? "Customer" : "KAROBIX support"}
                        {m.is_internal && <Badge tone="amber" className="ml-1.5">Internal note</Badge>}
                      </span>
                      <span className="text-[11px] text-muted">{fmtDate(m.created_at)}</span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-800">{m.body}</p>
                  </li>
                ))}
              </ol>
              <div className="border-t border-line pt-3">
                <Field label={internal ? "Internal note (hidden from the customer)" : "Reply to customer"}>
                  <Textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} placeholder={internal ? "Notes for the support team only…" : "Write a reply the restaurant team will see in Support."} />
                </Field>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-[12.5px] text-ink-700"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="h-4 w-4 accent-brand-600" /> Internal note</label>
                  <Button loading={busy === "reply"} disabled={!reply.trim()} onClick={sendReply} icon={<Send className="h-3.5 w-3.5" />}>{internal ? "Add internal note" : "Send reply"}</Button>
                </div>
              </div>
            </div>
            <aside className="space-y-3 rounded-[10px] border border-line bg-canvas p-3 lg:self-start">
              <Field label="Status">
                <Select value={meta.status} onChange={(e) => setMeta({ ...meta, status: e.target.value })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </Select>
              </Field>
              <Field label="Priority">
                <Select value={meta.priority} onChange={(e) => setMeta({ ...meta, priority: e.target.value })}>
                  {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => <option key={p} value={p}>{fmtEventType(p)}</option>)}
                </Select>
              </Field>
              <Field label="Assigned to">
                <Select value={meta.assignedTo} onChange={(e) => setMeta({ ...meta, assignedTo: e.target.value })}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              <Field label="Resolution summary" hint="Shown to the customer when resolved">
                <Textarea rows={3} value={meta.resolutionSummary} onChange={(e) => setMeta({ ...meta, resolutionSummary: e.target.value })} maxLength={2000} />
              </Field>
              <Button block loading={busy === "meta"} onClick={saveMeta}>Save ticket</Button>
              <Button block variant="secondary" size="sm" onClick={() => ticketId && refresh(ticketId)}>Reload ticket</Button>
            </aside>
          </div>
        )}
      </Modal>
    </div>
  );
}

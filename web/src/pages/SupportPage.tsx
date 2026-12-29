import { useCallback, useEffect, useState } from "react";
import { LifeBuoy, Plus, Send } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmtDateTime } from "../lib/format";
import {
  Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader,
  SegmentedPills, Select, TableWrap, Td, Th, Textarea,
} from "../components/ui";

const CATEGORIES = [
  { id: "ORDERS", label: "Orders & billing" },
  { id: "KITCHEN", label: "Kitchen / KOT" },
  { id: "PRINTER", label: "Printer & hardware" },
  { id: "MENU", label: "Menu" },
  { id: "INVENTORY", label: "Inventory & stock" },
  { id: "INTEGRATION", label: "Online integrations" },
  { id: "ACCOUNT", label: "Account & login" },
  { id: "BILLING", label: "Subscription & invoices" },
  { id: "ONBOARDING", label: "Onboarding & setup" },
  { id: "OTHER", label: "Something else" },
];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const STATUS_TONE: Record<string, "blue" | "amber" | "violet" | "green" | "slate"> = {
  OPEN: "blue", IN_PROGRESS: "amber", WAITING_CUSTOMER: "violet", RESOLVED: "green", CLOSED: "slate",
};
const STATUS_LABEL: Record<string, string> = {
  OPEN: "Open", IN_PROGRESS: "In progress", WAITING_CUSTOMER: "Waiting for you", RESOLVED: "Resolved", CLOSED: "Closed",
};

export default function SupportPage() {
  const { can } = useAuth();
  const canManage = can("support.manage");
  const [data, setData] = useState<{ items: any[]; counts: Record<string, number>; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    const q = statusFilter !== "ALL" ? `?status=${statusFilter}` : "";
    get(`/api/support/tickets${q}`)
      .then((res) => setData({ items: res.items ?? [], counts: res.counts ?? {}, total: res.total ?? 0 }))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [statusFilter]);
  useEffect(load, [load]);

  // New ticket
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ subject: "", description: "", category: "OTHER", priority: "MEDIUM" });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const createTicket = async () => {
    setCreateError(null);
    if (form.subject.trim().length < 3) { setCreateError("Enter a short subject."); return; }
    if (form.description.trim().length < 10) { setCreateError("Describe the issue in at least 10 characters."); return; }
    setCreating(true);
    try {
      const res = await post("/api/support/tickets", form);
      setNewOpen(false);
      setForm({ subject: "", description: "", category: "OTHER", priority: "MEDIUM" });
      load();
      if (res?.ticket?.id) openTicket(res.ticket.id);
    } catch (e) {
      setCreateError(errorMessage(e));
    } finally {
      setCreating(false);
    }
  };

  // Ticket detail
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [ticket, setTicket] = useState<any>(null);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const openTicket = (id: string) => {
    setTicketId(id);
    setTicket(null);
    setTicketError(null);
    setReply("");
    get(`/api/support/tickets/${id}`).then((res) => setTicket(res.ticket)).catch((e) => setTicketError(errorMessage(e)));
  };
  const refreshTicket = async (id: string) => {
    const res = await get(`/api/support/tickets/${id}`);
    setTicket(res.ticket);
    load();
  };
  const sendReply = async () => {
    if (!ticketId || !reply.trim()) return;
    setBusy("reply");
    setTicketError(null);
    try {
      await post(`/api/support/tickets/${ticketId}/messages`, { message: reply.trim() });
      setReply("");
      await refreshTicket(ticketId);
    } catch (e) {
      setTicketError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const closeTicket = async () => {
    if (!ticketId) return;
    setBusy("close");
    setTicketError(null);
    try {
      await post(`/api/support/tickets/${ticketId}/close`);
      await refreshTicket(ticketId);
    } catch (e) {
      setTicketError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const items = data?.items ?? [];
  const counts = data?.counts ?? {};

  return (
    <div>
      <PageHeader
        title="Help & Support"
        subtitle="Raise a ticket with the KAROBIX support desk, follow the conversation and see when it is resolved. Your tickets are visible only to your restaurant and the KAROBIX team."
        actions={canManage ? <Button onClick={() => { setCreateError(null); setNewOpen(true); }} icon={<Plus className="h-4 w-4" />}>New ticket</Button> : undefined}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SegmentedPills
          options={[
            { id: "ALL", label: "All", count: data?.total },
            ...["OPEN", "IN_PROGRESS", "WAITING_CUSTOMER", "RESOLVED", "CLOSED"].map((s) => ({ id: s, label: STATUS_LABEL[s], count: counts[s] ?? 0 })),
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
        />
        <span className="text-xs text-muted">{data ? `${items.length} shown of ${data.total} total` : "Loading tickets"}</span>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      <Card>
        {loading && !data && <LoadingBlock label="Loading support tickets…" />}
        {data && items.length === 0 && (
          <EmptyState
            icon={<LifeBuoy className="h-5 w-5" />}
            title="No support tickets yet"
            description="When something is not working the way you expect, raise a ticket and our support team will reply here."
            action={canManage ? <Button onClick={() => setNewOpen(true)} icon={<Plus className="h-4 w-4" />}>New ticket</Button> : undefined}
          />
        )}
        {items.length > 0 && (
          <TableWrap>
            <thead className="bg-canvas"><tr><Th>Ticket</Th><Th>Subject</Th><Th>Category</Th><Th>Priority</Th><Th>Status</Th><Th>Messages</Th><Th>Updated</Th><Th /></tr></thead>
            <tbody className={`divide-y divide-line ${loading ? "opacity-60" : ""}`}>
              {items.map((t: any) => (
                <tr key={t.id} className="cursor-pointer hover:bg-brand-50/40" onClick={() => openTicket(t.id)}>
                  <Td className="font-mono text-[12px] font-semibold text-ink-900">{t.ticket_number}</Td>
                  <Td><span className="font-medium text-ink-900">{t.subject}</span>{t.assigned_to_name && <p className="text-[11.5px] text-muted">Assigned to {t.assigned_to_name}</p>}</Td>
                  <Td className="text-[12.5px]">{CATEGORIES.find((c) => c.id === t.category)?.label ?? t.category}</Td>
                  <Td><Badge tone={t.priority === "URGENT" ? "red" : t.priority === "HIGH" ? "amber" : "slate"}>{t.priority}</Badge></Td>
                  <Td><Badge tone={STATUS_TONE[t.status] ?? "slate"} dot>{STATUS_LABEL[t.status] ?? t.status}</Badge></Td>
                  <Td className="kb-num">{t.message_count}</Td>
                  <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDateTime(t.updated_at)}</Td>
                  <Td><Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); openTicket(t.id); }}>Open</Button></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Raise a support ticket" subtitle="Describe what happened and what you expected. Our team replies in the ticket thread." size="md">
        <div className="space-y-3">
          <Field label="Subject" required><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} maxLength={140} placeholder="e.g. Printer stopped printing KOT" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
            <Field label="Priority"><Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p} value={p}>{p[0] + p.slice(1).toLowerCase()}</option>)}</Select></Field>
          </div>
          <Field label="What happened?" required><Textarea rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={4000} placeholder="Tell us what you were doing, what went wrong and any error message you saw." /></Field>
          {createError && <InfoNote tone="warning">{createError}</InfoNote>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setNewOpen(false)} disabled={creating}>Cancel</Button>
          <Button loading={creating} onClick={createTicket}>Submit ticket</Button>
        </div>
      </Modal>

      <Modal open={!!ticketId} onClose={() => { setTicketId(null); setTicket(null); }} title={ticket ? `${ticket.ticket_number} · ${ticket.subject}` : "Support ticket"} subtitle={ticket ? `${CATEGORIES.find((c) => c.id === ticket.category)?.label ?? ticket.category} · Priority ${ticket.priority}` : undefined} size="lg">
        {!ticket && !ticketError && <LoadingBlock />}
        {ticketError && !ticket && <ErrorBanner message={ticketError} onRetry={() => ticketId && openTicket(ticketId)} />}
        {ticket && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[ticket.status] ?? "slate"} dot>{STATUS_LABEL[ticket.status] ?? ticket.status}</Badge>
              {ticket.assigned_to_name && <Badge tone="slate">Assigned to {ticket.assigned_to_name}</Badge>}
              <span className="text-[12px] text-muted">Opened {fmtDateTime(ticket.created_at)}</span>
            </div>
            {ticketError && <InfoNote tone="warning">{ticketError}</InfoNote>}
            {ticket.resolution_summary && <InfoNote tone="success"><strong>Resolution:</strong> {ticket.resolution_summary}</InfoNote>}
            <ol className="space-y-3">
              {(ticket.messages ?? []).map((m: any) => (
                <li key={m.id} className={`rounded-[10px] border p-3 ${m.author_type === "CUSTOMER" ? "border-line bg-canvas" : "border-brand-200 bg-brand-50"}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-ink-900">{m.author_type === "CUSTOMER" ? `${m.author_name} (you)` : `${m.author_name} · KAROBIX support`}</span>
                    <span className="text-[11px] text-muted">{fmtDateTime(m.created_at)}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-800">{m.body}</p>
                </li>
              ))}
            </ol>
            {ticket.status !== "CLOSED" && canManage && (
              <div className="border-t border-line pt-4">
                <Field label="Add a reply">
                  <Textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} placeholder="Share more details or confirm whether the fix worked." />
                </Field>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <Button variant="secondary" size="sm" loading={busy === "close"} onClick={closeTicket}>Close ticket</Button>
                  <Button loading={busy === "reply"} disabled={!reply.trim()} onClick={sendReply} icon={<Send className="h-3.5 w-3.5" />}>Send reply</Button>
                </div>
              </div>
            )}
            {ticket.status === "CLOSED" && <InfoNote tone="info">This ticket is closed. Raise a new ticket if you need more help.</InfoNote>}
          </div>
        )}
      </Modal>
    </div>
  );
}

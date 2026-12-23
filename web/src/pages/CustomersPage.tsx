import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, Star, Users } from "lucide-react";
import { errorMessage, get, post, put } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDate, fmtDateTime, humanize, inr } from "../lib/format";
import {
  Badge, Button, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SearchInput, SectionCard, SegmentedPills, Select, StatCard, TableWrap, Td, Textarea, Th, toneForStatus,
} from "../components/ui";

const SEGMENT_TONE: Record<string, "violet" | "teal" | "blue" | "slate"> = { VIP: "violet", Regular: "teal", New: "blue", Inactive: "slate" };

export default function CustomersPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [segment, setSegment] = useState("");
  const [consentOnly, setConsentOnly] = useState(false);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [editModal, setEditModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [form, setForm] = useState({ name: "", phone: "", email: "", birthday: "", tags: "", notes: "", marketingConsent: false });
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loyalty, setLoyalty] = useState({ points: "", note: "" });

  const canManage = can("customers.manage");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set("q", q.trim());
      if (segment) qs.set("segment", segment);
      if (consentOnly) qs.set("consent", "1");
      setData(await get(`/api/customers${qs.toString() ? `?${qs.toString()}` : ""}`));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [q, segment, consentOnly]);

  useEffect(() => {
    const t = window.setTimeout(load, 250);
    return () => window.clearTimeout(t);
  }, [load]);

  const openAdd = () => {
    setForm({ name: "", phone: "", email: "", birthday: "", tags: "", notes: "", marketingConsent: false });
    setEditModal({ open: true, editing: null });
  };
  const openEdit = (c: any) => {
    setForm({ name: c.name, phone: c.phone, email: c.email ?? "", birthday: c.birthday ?? "", tags: c.tags ?? "", notes: c.notes ?? "", marketingConsent: !!c.marketing_consent });
    setEditModal({ open: true, editing: c });
  };
  const save = async () => {
    if (form.name.trim().length < 2) return toast.warning("Enter the customer name.");
    if (form.phone.replace(/[^0-9]/g, "").length < 10) return toast.warning("Enter a valid phone number (10–15 digits).");
    setBusy("save");
    try {
      const payload = { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() || undefined, birthday: form.birthday || undefined, tags: form.tags.trim() || undefined, notes: form.notes.trim() || undefined, marketingConsent: form.marketingConsent };
      if (editModal.editing) { await put(`/api/customers/${editModal.editing.id}`, payload); toast.success("Customer updated"); }
      else { await post("/api/customers", payload); toast.success("Customer added"); }
      setEditModal({ open: false, editing: null });
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const openDetail = async (id: string) => {
    setDetailId(id);
    setDetail(null);
    setDetailLoading(true);
    setLoyalty({ points: "", note: "" });
    try {
      const res = await get(`/api/customers/${id}`);
      setDetail(res);
    } catch (e) { toast.error(errorMessage(e)); setDetailId(null); } finally { setDetailLoading(false); }
  };

  const adjustLoyalty = async () => {
    if (!detail) return;
    const pts = Number(loyalty.points);
    if (!Number.isInteger(pts) || pts === 0) return toast.warning("Enter a non-zero whole number of points (use a negative value to deduct).");
    setBusy("loyalty");
    try {
      await post(`/api/customers/${detail.customer.id}/loyalty`, { points: pts, note: loyalty.note.trim() || undefined });
      toast.success("Loyalty points adjusted");
      const res = await get(`/api/customers/${detail.customer.id}`);
      setDetail(res);
      setLoyalty({ points: "", note: "" });
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const items = data?.items ?? [];
  const sum = data?.summary;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers"
        subtitle="Customer profiles, purchase history, loyalty points and marketing consent."
        actions={canManage ? <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openAdd}>Add customer</Button> : undefined}
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {sum && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Total customers" value={sum.total} icon={<Users className="h-4 w-4" />} tone="teal" hint={`${sum.withConsent} opted in to marketing`} />
          <StatCard label="VIP" value={sum.segments.VIP} icon={<Star className="h-4 w-4" />} tone="violet" hint="₹5,000+ spend or VIP tag" />
          <StatCard label="Regular" value={sum.segments.Regular} icon={<Users className="h-4 w-4" />} tone="green" hint="2 or more visits" />
          <StatCard label="New / inactive" value={`${sum.segments.New} / ${sum.segments.Inactive}`} tone="slate" hint="inactive = 60+ days" />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-3 py-3 sm:px-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, phone or email…" className="w-full sm:w-72" />
        <SegmentedPills
          options={[{ id: "", label: "All", count: sum?.total }, { id: "VIP", label: "VIP", count: sum?.segments.VIP }, { id: "Regular", label: "Regular", count: sum?.segments.Regular }, { id: "New", label: "New", count: sum?.segments.New }, { id: "Inactive", label: "Inactive", count: sum?.segments.Inactive }]}
          value={segment}
          onChange={setSegment}
        />
        <label className="ml-auto flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" checked={consentOnly} onChange={(e) => setConsentOnly(e.target.checked)} className="h-3.5 w-3.5" /> Marketing consent only
        </label>
      </div>

      <SectionCard bodyClassName="p-0 sm:p-0">
        {loading && !data ? <LoadingBlock /> : items.length === 0 ? (
          <EmptyState icon={<Search className="h-5 w-5" />} title="No customers found" description={q ? "Try a different search." : "Add customers to track visits, spending and loyalty points. You can also add them from the billing counter."} action={canManage ? <Button size="sm" onClick={openAdd}>Add customer</Button> : undefined} />
        ) : (
          <TableWrap>
            <thead className="bg-slate-50/70"><tr><Th>Customer</Th><Th>Contact</Th><Th>Segment</Th><Th className="text-right">Visits</Th><Th className="text-right">Total spend</Th><Th className="text-right">Loyalty</Th><Th>Last visit</Th><Th>Consent</Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((c: any) => (
                <tr key={c.id} onClick={() => openDetail(c.id)} className="cursor-pointer hover:bg-slate-50/70">
                  <Td><div className="font-medium text-slate-900">{c.name}</div>{c.tags && <div className="text-[10px] text-slate-400">{c.tags}</div>}</Td>
                  <Td><div className="text-xs text-slate-700">{c.phone}</div><div className="text-[10px] text-slate-400">{c.email ?? "—"}</div></Td>
                  <Td><Badge tone={SEGMENT_TONE[c.segment] ?? "slate"}>{c.segment}</Badge></Td>
                  <Td className="text-right">{c.visit_count}</Td>
                  <Td className="text-right font-semibold text-slate-900">{inr(c.total_spend_paise)}</Td>
                  <Td className="text-right">{c.loyalty_points}</Td>
                  <Td className="text-xs text-slate-500">{c.last_visit_at ? fmtDate(c.last_visit_at) : "—"}</Td>
                  <Td>{c.marketing_consent ? <Badge tone="green">Opted in</Badge> : <Badge tone="slate">No consent</Badge>}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </SectionCard>

      {/* Add / edit modal */}
      <Modal
        open={editModal.open}
        onClose={() => setEditModal({ open: false, editing: null })}
        title={editModal.editing ? `Edit ${editModal.editing.name}` : "Add customer"}
        size="md"
        footer={<><Button variant="secondary" onClick={() => setEditModal({ open: false, editing: null })}>Cancel</Button><Button loading={busy === "save"} onClick={save}>{editModal.editing ? "Save changes" : "Add customer"}</Button></>}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full name" required><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></Field>
          <Field label="Phone" required><Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="10-digit mobile" inputMode="tel" /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></Field>
          <Field label="Birthday"><Input type="date" value={form.birthday} onChange={(e) => setForm((f) => ({ ...f, birthday: e.target.value }))} /></Field>
          <Field label="Tags" hint="e.g. VIP, spicy lover, corporate" className="col-span-2"><Input value={form.tags} onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))} /></Field>
          <Field label="Notes" className="col-span-2"><Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Preferences, allergies, occasions…" /></Field>
          <label className="col-span-2 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-600">
            <input type="checkbox" checked={form.marketingConsent} onChange={(e) => setForm((f) => ({ ...f, marketingConsent: e.target.checked }))} className="mt-0.5 h-4 w-4" />
            <span><strong className="text-slate-800">Customer consented to marketing messages.</strong> Record consent only when the customer agreed. This build does not send marketing messages; the flag is stored for future campaigns and compliance.</span>
          </label>
        </div>
      </Modal>

      {/* Customer detail modal */}
      <Modal open={!!detailId} onClose={() => { setDetailId(null); setDetail(null); }} title={detail ? detail.customer.name : "Customer"} subtitle={detail ? `${detail.customer.phone}${detail.customer.email ? ` · ${detail.customer.email}` : ""}` : undefined} size="xl">
        {detailLoading && <LoadingBlock />}
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={SEGMENT_TONE[detail.customer.segment] ?? "slate"}>{detail.customer.segment}</Badge>
              <span className="text-xs text-slate-500">{detail.customer.visit_count} visits · {inr(detail.customer.total_spend_paise)} lifetime spend · {detail.customer.loyalty_points} points</span>
              {canManage && <Button size="sm" variant="secondary" className="ml-auto" onClick={() => { setDetailId(null); openEdit(detail.customer); }}>Edit profile</Button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { l: "Visits", v: detail.customer.visit_count },
                { l: "Total spend", v: inr(detail.customer.total_spend_paise) },
                { l: "Loyalty points", v: detail.customer.loyalty_points },
                { l: "Last visit", v: detail.customer.last_visit_at ? fmtDate(detail.customer.last_visit_at) : "—" },
              ].map((x) => (
                <div key={x.l} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{x.l}</p><p className="mt-1 text-base font-semibold text-slate-900">{x.v}</p></div>
              ))}
            </div>
            {detail.customer.notes && <InfoNote>{detail.customer.notes}</InfoNote>}

            {canManage && (
              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="text-xs font-semibold text-slate-700">Adjust loyalty points</p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <Field label="Points (+/−)" className="w-32"><Input type="number" step={1} value={loyalty.points} onChange={(e) => setLoyalty((l) => ({ ...l, points: e.target.value }))} placeholder="e.g. 50" /></Field>
                  <Field label="Note" className="min-w-[160px] flex-1"><Input value={loyalty.note} onChange={(e) => setLoyalty((l) => ({ ...l, note: e.target.value }))} placeholder="e.g. Birthday bonus" /></Field>
                  <Button loading={busy === "loyalty"} onClick={adjustLoyalty}>Apply</Button>
                </div>
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h4 className="mb-1.5 text-sm font-semibold text-slate-900">Visit history</h4>
                {detail.visits.length === 0 ? <p className="text-xs text-slate-500">No visits recorded yet. Visits are added when an invoice with this customer is fully paid.</p> : (
                  <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-xs">
                    {detail.visits.map((v: any) => (
                      <li key={v.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span><span className="font-medium text-slate-800">{fmtDateTime(v.visited_at)}</span><span className="text-slate-500"> · {v.branch_name ?? "—"}{v.invoice_number ? ` · ${v.invoice_number}` : ""}</span></span>
                        <span className="font-semibold text-slate-900">{inr(v.spend_paise)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="mb-1.5 text-sm font-semibold text-slate-900">Invoices</h4>
                {detail.invoices.length === 0 ? <p className="text-xs text-slate-500">No invoices attached yet.</p> : (
                  <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-xs">
                    {detail.invoices.map((i: any) => (
                      <li key={i.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <Link to={`/invoices/${i.id}`} onClick={() => setDetailId(null)} className="font-medium text-brand-700 hover:underline">{i.invoice_number}</Link>
                        <span className="text-slate-500">{fmtDate(i.created_at)}</span>
                        <Badge tone={toneForStatus(i.status)}>{humanize(i.status)}</Badge>
                        <span className="font-semibold text-slate-900">{inr(i.total_paise)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {detail.loyalty.length > 0 && (
              <div>
                <h4 className="mb-1.5 text-sm font-semibold text-slate-900">Loyalty history</h4>
                <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-xs">
                  {detail.loyalty.map((l: any) => (
                    <li key={l.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span><span className="font-medium text-slate-800">{humanize(l.type)}</span><span className="text-slate-500"> · {l.note ?? "—"}</span></span>
                      <span className={l.points_delta >= 0 ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>{l.points_delta > 0 ? "+" : ""}{l.points_delta} pts</span>
                      <span className="w-28 text-right text-slate-400">{fmtDate(l.created_at)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

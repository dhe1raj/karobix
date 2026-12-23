import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, RefreshCw, Trash2, Wallet } from "lucide-react";
import { errorMessage, get, post, put, del } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDate, inr, paiseToRupeeString, rupeesToPaise } from "../lib/format";
import {
  Badge, Button, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SearchInput, SectionCard, Select, StatCard, TableWrap, Tabs, Td, Textarea, Th,
} from "../components/ui";

const METHODS = ["CASH", "UPI", "CARD", "BANK", "OTHER"];
const COMMON_CATEGORIES = ["Rent", "Salaries", "Utilities", "Ingredients", "Gas & fuel", "Maintenance", "Marketing", "Licences", "Packaging", "Other"];

function istDateOf(iso?: string): string {
  if (!iso) return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(0, 10);
}

export default function ExpensesPage() {
  const { branchId, can } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [modal, setModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [form, setForm] = useState({ category: "", description: "", amount: "", paymentMethod: "CASH", vendor: "", paidAt: "" });
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const canManage = can("expenses.manage");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (branchId) qs.set("branchId", branchId);
      if (q.trim()) qs.set("q", q.trim());
      if (category) qs.set("category", category);
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      setData(await get(`/api/expenses${qs.toString() ? `?${qs.toString()}` : ""}`));
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [branchId, q, category, from, to]);

  useEffect(() => {
    const t = window.setTimeout(() => load(), 250);
    return () => window.clearTimeout(t);
  }, [load]);

  const openAdd = () => {
    setForm({ category: "", description: "", amount: "", paymentMethod: "CASH", vendor: "", paidAt: new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10) });
    setModal({ open: true, editing: null });
  };
  const openEdit = (e: any) => {
    setForm({ category: e.category, description: e.description ?? "", amount: paiseToRupeeString(e.amount_paise), paymentMethod: e.payment_method, vendor: e.vendor ?? "", paidAt: istDateOf(e.paid_at) });
    setModal({ open: true, editing: e });
  };

  const save = async () => {
    if (form.category.trim().length < 2) return toast.warning("Enter or choose a category.");
    const amountPaise = rupeesToPaise(form.amount);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) return toast.warning("Enter an amount greater than zero.");
    if (!form.paidAt) return toast.warning("Choose the expense date.");
    setBusy("save");
    try {
      const payload: any = { category: form.category.trim(), description: form.description.trim() || undefined, amountPaise, paymentMethod: form.paymentMethod, vendor: form.vendor.trim() || undefined, paidAt: new Date(`${form.paidAt}T12:00:00+05:30`).toISOString() };
      if (modal.editing) { await put(`/api/expenses/${modal.editing.id}`, payload); toast.success("Expense updated"); }
      else { await post("/api/expenses", { ...payload, branchId: branchId ?? undefined }); toast.success("Expense recorded"); }
      setModal({ open: false, editing: null });
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy("delete");
    try {
      await del(`/api/expenses/${deleteTarget.id}`);
      toast.success("Expense deleted — the change is audit-logged");
      setDeleteTarget(null);
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const items = data?.items ?? [];
  const summary = data?.summary ?? { totalPaise: 0, count: 0, byCategory: [] };
  const categories: string[] = data?.categories ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Expenses"
        subtitle="Rent, salaries, utilities and other operating costs by branch."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
            {canManage && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openAdd}>Add expense</Button>}
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total expenses in view" value={inr(summary.totalPaise)} hint={`${summary.count} entries`} icon={<Wallet className="h-4 w-4" />} tone="slate" />
        <StatCard label="Largest category" value={summary.byCategory?.[0]?.category ?? "—"} hint={summary.byCategory?.[0] ? inr(summary.byCategory[0].amount_paise) : "No expenses"} tone="amber" />
        <StatCard label="Categories used" value={summary.byCategory?.length ?? 0} tone="teal" />
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-3 sm:px-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search description, vendor, category…" className="w-full sm:w-64" />
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-44">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700" aria-label="From date" />
          <span>to</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700" aria-label="To date" />
          {(from || to) && <button onClick={() => { setFrom(""); setTo(""); }} className="text-xs font-medium text-brand-700 hover:underline">Clear</button>}
        </div>
      </div>

      <SectionCard bodyClassName="p-0 sm:p-0">
        {loading && !data ? <LoadingBlock /> : items.length === 0 ? (
          <EmptyState icon={<Wallet className="h-5 w-5" />} title="No expenses found" description="Record rent, salaries, utilities and other costs to see true profit on the dashboard." action={canManage ? <Button size="sm" onClick={openAdd}>Add expense</Button> : undefined} />
        ) : (
          <TableWrap>
            <thead className="bg-slate-50/70"><tr><Th>Date</Th><Th>Category</Th><Th>Description</Th><Th>Vendor</Th><Th>Branch</Th><Th>Method</Th><Th className="text-right">Amount</Th><Th>Recorded by</Th>{canManage && <Th />}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((e: any) => (
                <tr key={e.id} className="hover:bg-slate-50/60">
                  <Td className="text-xs text-slate-500">{fmtDate(istDateOf(e.paid_at))}</Td>
                  <Td><Badge tone="slate">{e.category}</Badge></Td>
                  <Td className="max-w-[240px]"><div className="truncate text-slate-700" title={e.description ?? ""}>{e.description ?? "—"}</div></Td>
                  <Td className="text-xs text-slate-500">{e.vendor ?? "—"}</Td>
                  <Td className="text-xs text-slate-500">{e.branch_name ?? "—"}</Td>
                  <Td className="text-xs text-slate-600">{e.payment_method}</Td>
                  <Td className="text-right font-semibold text-slate-900">{inr(e.amount_paise)}</Td>
                  <Td className="text-xs text-slate-500">{e.created_by_name ?? "—"}</Td>
                  {canManage && (
                    <Td>
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(e)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Edit expense"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => setDeleteTarget(e)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Delete expense"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </SectionCard>

      <Modal
        open={modal.open}
        onClose={() => setModal({ open: false, editing: null })}
        title={modal.editing ? "Edit expense" : "Add expense"}
        size="md"
        footer={<><Button variant="secondary" onClick={() => setModal({ open: false, editing: null })}>Cancel</Button><Button loading={busy === "save"} onClick={save}>{modal.editing ? "Save changes" : "Record expense"}</Button></>}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category" required hint="Pick a suggestion or type your own." className="col-span-2">
            <Input list="expense-categories" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} placeholder="e.g. Utilities" />
            <datalist id="expense-categories">{[...new Set([...COMMON_CATEGORIES, ...categories])].map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Amount (₹)" required><Input type="number" min={0.01} step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} placeholder="0.00" /></Field>
          <Field label="Paid on" required><Input type="date" value={form.paidAt} onChange={(e) => setForm((f) => ({ ...f, paidAt: e.target.value }))} /></Field>
          <Field label="Payment method">
            <Select value={form.paymentMethod} onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))}>
              {METHODS.map((m) => <option key={m} value={m}>{m === "BANK" ? "Bank transfer" : m.charAt(0) + m.slice(1).toLowerCase()}</option>)}
            </Select>
          </Field>
          <Field label="Vendor / paid to"><Input value={form.vendor} onChange={(e) => setForm((f) => ({ ...f, vendor: e.target.value }))} placeholder="e.g. TSSPDCL" /></Field>
          <Field label="Description" className="col-span-2"><Textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="What was this expense for?" /></Field>
        </div>
        {!modal.editing && <div className="mt-3"><InfoNote>Expenses are recorded against {branchId ? "the selected branch" : "your first branch when “All branches” is selected"}. Use the branch selector in the top bar to target another outlet.</InfoNote></div>}
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete expense?"
        subtitle={deleteTarget ? `${deleteTarget.category} · ${inr(deleteTarget.amount_paise)} · ${fmtDate(istDateOf(deleteTarget.paid_at))}` : undefined}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setDeleteTarget(null)}>Keep it</Button><Button variant="danger" loading={busy === "delete"} onClick={confirmDelete}>Delete expense</Button></>}
      >
        <p className="text-sm text-slate-600">The expense is removed from reports and dashboard totals. The deletion is written to the audit log.</p>
      </Modal>
    </div>
  );
}

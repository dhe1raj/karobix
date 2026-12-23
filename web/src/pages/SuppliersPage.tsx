import { useCallback, useEffect, useMemo, useState } from "react";
import { PackageCheck, Plus, RefreshCw, Send, Trash2, Truck, XCircle } from "lucide-react";
import { errorMessage, get, post, put, patch } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDate, fmtDateTime, humanize, inr, paiseToRupeeString, rupeesToPaise } from "../lib/format";
import {
  Badge, Button, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SectionCard, Select, StatCard, TableWrap, Tabs, Td, Textarea, Th, toneForStatus,
} from "../components/ui";

export default function SuppliersPage() {
  const { branchId, can, me } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState("suppliers");
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [ingredients, setIngredients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [supplierModal, setSupplierModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [supplierForm, setSupplierForm] = useState({ name: "", contactPerson: "", phone: "", email: "", gstin: "", address: "" });

  const [poModal, setPoModal] = useState(false);
  const [poForm, setPoForm] = useState({ supplierId: "", branchId: "", notes: "", expectedAt: "" });
  const [poLines, setPoLines] = useState<{ ingredientId: string; quantity: string; cost: string }[]>([{ ingredientId: "", quantity: "", cost: "" }]);

  const [poDetail, setPoDetail] = useState<any | null>(null);
  const [poDetailLoading, setPoDetailLoading] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [receiveForm, setReceiveForm] = useState<Record<string, { qty: string; cost: string }>>({});
  const [receiveNotes, setReceiveNotes] = useState("");

  const canManageSuppliers = can("suppliers.manage");
  const canManagePO = can("suppliers.manage") || can("inventory.manage");
  const canSeeInventory = can("inventory.view");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = branchId ? `?branchId=${branchId}` : "";
      const [s, p, g] = await Promise.all([
        get("/api/suppliers"),
        get(`/api/purchase-orders${qs}`).catch(() => ({ items: [] })),
        get(`/api/goods-receipts${qs}`).catch(() => ({ items: [] })),
      ]);
      setSuppliers(s.items ?? []);
      setPos(p.items ?? []);
      setReceipts(g.items ?? []);
      if (canSeeInventory) {
        const inv = await get(`/api/inventory${qs}`).catch(() => ({ items: [] }));
        setIngredients(inv.items ?? []);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [branchId, canSeeInventory]);

  useEffect(() => { load(); }, [load]);

  const openAddSupplier = () => {
    setSupplierForm({ name: "", contactPerson: "", phone: "", email: "", gstin: "", address: "" });
    setSupplierModal({ open: true, editing: null });
  };
  const openEditSupplier = (s: any) => {
    setSupplierForm({ name: s.name, contactPerson: s.contact_person ?? "", phone: s.phone ?? "", email: s.email ?? "", gstin: s.gstin ?? "", address: s.address ?? "" });
    setSupplierModal({ open: true, editing: s });
  };
  const saveSupplier = async () => {
    if (supplierForm.name.trim().length < 2) return toast.warning("Enter the supplier name.");
    setBusy("supplier");
    try {
      const payload = { name: supplierForm.name.trim(), contactPerson: supplierForm.contactPerson.trim() || undefined, phone: supplierForm.phone.trim() || undefined, email: supplierForm.email.trim() || undefined, gstin: supplierForm.gstin.trim() || undefined, address: supplierForm.address.trim() || undefined };
      if (supplierModal.editing) { await put(`/api/suppliers/${supplierModal.editing.id}`, payload); toast.success("Supplier updated"); }
      else { await post("/api/suppliers", payload); toast.success("Supplier added"); }
      setSupplierModal({ open: false, editing: null });
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const openNewPO = () => {
    setPoForm({ supplierId: suppliers[0]?.id ?? "", branchId: branchId ?? me?.branches[0]?.id ?? "", notes: "", expectedAt: "" });
    setPoLines([{ ingredientId: "", quantity: "", cost: "" }]);
    setPoModal(true);
  };

  const poTotal = useMemo(() => poLines.reduce((sum, l) => {
    const q = Number(l.quantity);
    const c = rupeesToPaise(l.cost || "0");
    if (!Number.isFinite(q) || q <= 0 || !Number.isFinite(c) || c < 0) return sum;
    return sum + Math.round(q * c);
  }, 0), [poLines]);

  const createPO = async () => {
    if (!poForm.supplierId) return toast.warning("Choose a supplier.");
    if (!poForm.branchId) return toast.warning("Choose a branch.");
    const items = poLines.filter((l) => l.ingredientId && Number(l.quantity) > 0).map((l) => ({ ingredientId: l.ingredientId, quantity: Number(l.quantity), unitCostPaise: rupeesToPaise(l.cost || "0") }));
    if (!items.length) return toast.warning("Add at least one ingredient line with a quantity.");
    if (items.some((i) => !Number.isFinite(i.unitCostPaise) || i.unitCostPaise < 0)) return toast.warning("Check the unit costs.");
    setBusy("po");
    try {
      const res = await post("/api/purchase-orders", { supplierId: poForm.supplierId, branchId: poForm.branchId, notes: poForm.notes.trim() || undefined, expectedAt: poForm.expectedAt ? new Date(poForm.expectedAt).toISOString() : undefined, items });
      toast.success(`Purchase order ${res.order.po_number} created as DRAFT`);
      setPoModal(false);
      load(true);
      setTab("pos");
      openPODetail(res.order.id);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const openPODetail = async (id: string) => {
    setPoDetailLoading(true);
    setReceiving(false);
    try {
      const res = await get(`/api/purchase-orders/${id}`);
      setPoDetail(res.order);
      const rf: Record<string, { qty: string; cost: string }> = {};
      for (const it of res.order.items) {
        const remaining = Math.max(0, it.quantity - (it.received_qty ?? 0));
        rf[it.id] = { qty: remaining > 0 ? String(remaining) : "", cost: paiseToRupeeString(it.unit_cost_paise) };
      }
      setReceiveForm(rf);
      setReceiveNotes("");
    } catch (e) { toast.error(errorMessage(e)); } finally { setPoDetailLoading(false); }
  };

  const refreshDetail = async () => { if (poDetail) await openPODetail(poDetail.id); };

  const sendPO = async () => {
    if (!poDetail) return;
    setBusy("send");
    try {
      await patch(`/api/purchase-orders/${poDetail.id}/order`, {});
      toast.success("Purchase order marked ORDERED. Receive goods when they arrive.");
      await refreshDetail();
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const cancelPO = async () => {
    if (!poDetail) return;
    setBusy("cancelpo");
    try {
      await patch(`/api/purchase-orders/${poDetail.id}/cancel`, {});
      toast.success("Purchase order cancelled");
      await refreshDetail();
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const submitReceive = async () => {
    if (!poDetail) return;
    const receiptsPayload = Object.entries(receiveForm)
      .filter(([, v]) => Number(v.qty) > 0)
      .map(([itemId, v]) => ({ itemId, quantity: Number(v.qty), unitCostPaise: rupeesToPaise(v.cost || "0") }));
    if (!receiptsPayload.length) return toast.warning("Enter received quantities for at least one item.");
    if (receiptsPayload.some((r) => !Number.isFinite(r.unitCostPaise) || r.unitCostPaise < 0)) return toast.warning("Check the unit costs.");
    setBusy("receive");
    try {
      await post(`/api/purchase-orders/${poDetail.id}/receive`, { receipts: receiptsPayload, notes: receiveNotes.trim() || undefined });
      toast.success("Goods received. Stock increased and ledger movements recorded.");
      setReceiving(false);
      await refreshDetail();
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const counts = {
    draft: pos.filter((p) => p.status === "DRAFT").length,
    open: pos.filter((p) => ["ORDERED", "PARTIALLY_RECEIVED"].includes(p.status)).length,
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Suppliers & purchases"
        subtitle="Supplier directory, purchase orders, goods received and stock intake."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
            {tab === "suppliers" && canManageSuppliers && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openAddSupplier}>Add supplier</Button>}
            {tab === "pos" && canManagePO && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openNewPO} disabled={!suppliers.length}>New purchase order</Button>}
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Suppliers" value={suppliers.length} icon={<Truck className="h-4 w-4" />} tone="slate" />
        <StatCard label="Draft POs" value={counts.draft} hint="not yet sent" tone="slate" icon={<Send className="h-4 w-4" />} />
        <StatCard label="Awaiting delivery" value={counts.open} tone="amber" icon={<PackageCheck className="h-4 w-4" />} />
        <StatCard label="Goods receipts" value={receipts.length} tone="green" icon={<PackageCheck className="h-4 w-4" />} />
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white px-2 pt-1 sm:px-3">
        <Tabs tabs={[{ id: "suppliers", label: "Suppliers" }, { id: "pos", label: "Purchase orders" }, { id: "receipts", label: "Goods receipts" }]} active={tab} onChange={setTab} />
      </div>

      {loading && !suppliers.length ? <LoadingBlock /> : (
        <>
          {tab === "suppliers" && (
            <SectionCard bodyClassName="p-0 sm:p-0">
              {suppliers.length === 0 ? <EmptyState icon={<Truck className="h-5 w-5" />} title="No suppliers yet" description="Add the vendors you buy ingredients from." action={canManageSuppliers ? <Button size="sm" onClick={openAddSupplier}>Add supplier</Button> : undefined} /> : (
                <TableWrap>
                  <thead className="bg-slate-50/70"><tr><Th>Supplier</Th><Th>Contact</Th><Th>GSTIN</Th><Th className="text-right">Orders</Th><Th className="text-right">Total spend</Th><Th>Status</Th><Th /></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {suppliers.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/60">
                        <Td><div className="font-medium text-slate-900">{s.name}</div>{s.address && <div className="max-w-[220px] truncate text-[10px] text-slate-400">{s.address}</div>}</Td>
                        <Td><div className="text-xs text-slate-600">{s.contact_person ?? "—"}</div><div className="text-[10px] text-slate-400">{[s.phone, s.email].filter(Boolean).join(" · ") || "—"}</div></Td>
                        <Td className="font-mono text-xs text-slate-500">{s.gstin ?? "—"}</Td>
                        <Td className="text-right">{s.order_count}</Td>
                        <Td className="text-right font-medium">{inr(s.spend_paise)}</Td>
                        <Td><Badge tone={s.is_active ? "green" : "slate"}>{s.is_active ? "Active" : "Inactive"}</Badge></Td>
                        <Td className="text-right">{canManageSuppliers && <Button size="sm" variant="secondary" onClick={() => openEditSupplier(s)}>Edit</Button>}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </SectionCard>
          )}

          {tab === "pos" && (
            <SectionCard bodyClassName="p-0 sm:p-0">
              {pos.length === 0 ? <EmptyState icon={<Send className="h-5 w-5" />} title="No purchase orders yet" description="Create a purchase order, send it to the supplier, then receive goods into stock." action={canManagePO && suppliers.length ? <Button size="sm" onClick={openNewPO}>New purchase order</Button> : undefined} /> : (
                <TableWrap>
                  <thead className="bg-slate-50/70"><tr><Th>PO number</Th><Th>Supplier</Th><Th>Branch</Th><Th>Status</Th><Th className="text-right">Items</Th><Th className="text-right">Total</Th><Th>Expected</Th><Th>Created</Th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {pos.map((p) => (
                      <tr key={p.id} onClick={() => openPODetail(p.id)} className="cursor-pointer hover:bg-slate-50/70">
                        <Td className="font-semibold text-slate-900">{p.po_number}</Td>
                        <Td>{p.supplier_name}</Td>
                        <Td className="text-xs text-slate-500">{p.branch_name}</Td>
                        <Td><Badge tone={toneForStatus(p.status)} dot>{humanize(p.status)}</Badge></Td>
                        <Td className="text-right">{p.item_count}</Td>
                        <Td className="text-right font-semibold">{inr(p.total_paise)}</Td>
                        <Td className="text-xs text-slate-500">{p.expected_at ? fmtDate(p.expected_at) : "—"}</Td>
                        <Td className="text-xs text-slate-500">{fmtDate(p.created_at)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </SectionCard>
          )}

          {tab === "receipts" && (
            <SectionCard bodyClassName="p-0 sm:p-0">
              {receipts.length === 0 ? <EmptyState icon={<PackageCheck className="h-5 w-5" />} title="No goods receipts yet" description="Receive a purchase order to create a goods receipt and add stock." /> : (
                <TableWrap>
                  <thead className="bg-slate-50/70"><tr><Th>GRN</Th><Th>PO</Th><Th>Supplier</Th><Th>Branch</Th><Th className="text-right">Total</Th><Th>Notes</Th><Th>Received</Th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {receipts.map((g) => (
                      <tr key={g.id}>
                        <Td className="font-semibold text-slate-900">{g.grn_number}</Td>
                        <Td className="text-xs text-slate-500">{g.po_number ?? "—"}</Td>
                        <Td>{g.supplier_name}</Td>
                        <Td className="text-xs text-slate-500">{g.branch_name}</Td>
                        <Td className="text-right font-semibold">{inr(g.total_paise)}</Td>
                        <Td className="max-w-[220px]"><div className="truncate text-xs text-slate-500" title={g.notes ?? ""}>{g.notes ?? "—"}</div></Td>
                        <Td className="text-xs text-slate-500">{fmtDateTime(g.created_at)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </SectionCard>
          )}
        </>
      )}

      {/* Supplier modal */}
      <Modal
        open={supplierModal.open}
        onClose={() => setSupplierModal({ open: false, editing: null })}
        title={supplierModal.editing ? `Edit ${supplierModal.editing.name}` : "Add supplier"}
        size="md"
        footer={<><Button variant="secondary" onClick={() => setSupplierModal({ open: false, editing: null })}>Cancel</Button><Button loading={busy === "supplier"} onClick={saveSupplier}>{supplierModal.editing ? "Save changes" : "Add supplier"}</Button></>}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Supplier name" required className="col-span-2"><Input value={supplierForm.name} onChange={(e) => setSupplierForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Fresh Farms Wholesale" /></Field>
          <Field label="Contact person"><Input value={supplierForm.contactPerson} onChange={(e) => setSupplierForm((f) => ({ ...f, contactPerson: e.target.value }))} /></Field>
          <Field label="Phone"><Input value={supplierForm.phone} onChange={(e) => setSupplierForm((f) => ({ ...f, phone: e.target.value }))} /></Field>
          <Field label="Email"><Input type="email" value={supplierForm.email} onChange={(e) => setSupplierForm((f) => ({ ...f, email: e.target.value }))} /></Field>
          <Field label="GSTIN"><Input value={supplierForm.gstin} onChange={(e) => setSupplierForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} maxLength={15} /></Field>
          <Field label="Address" className="col-span-2"><Textarea value={supplierForm.address} onChange={(e) => setSupplierForm((f) => ({ ...f, address: e.target.value }))} /></Field>
        </div>
      </Modal>

      {/* New PO modal */}
      <Modal
        open={poModal}
        onClose={() => setPoModal(false)}
        title="New purchase order"
        subtitle="Created as DRAFT. Send it to the supplier when you are ready, then receive goods into stock."
        size="lg"
        footer={<><Button variant="secondary" onClick={() => setPoModal(false)}>Cancel</Button><Button loading={busy === "po"} onClick={createPO}>Create purchase order · {inr(poTotal)}</Button></>}
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Supplier" required>
              <Select value={poForm.supplierId} onChange={(e) => setPoForm((f) => ({ ...f, supplierId: e.target.value }))}>
                <option value="">Select supplier…</option>
                {suppliers.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Branch" required>
              <Select value={poForm.branchId} disabled={me?.role?.scope === "branch"} onChange={(e) => setPoForm((f) => ({ ...f, branchId: e.target.value }))}>
                <option value="">Select branch…</option>
                {(me?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field label="Expected delivery"><Input type="date" value={poForm.expectedAt} onChange={(e) => setPoForm((f) => ({ ...f, expectedAt: e.target.value }))} /></Field>
            <Field label="Notes"><Input value={poForm.notes} onChange={(e) => setPoForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Optional" /></Field>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Items</span>
              <button type="button" onClick={() => setPoLines((l) => [...l, { ingredientId: "", quantity: "", cost: "" }])} className="text-[11px] font-semibold text-brand-700 hover:underline">+ Add line</button>
            </div>
            {!ingredients.length && <InfoNote tone="warning">No ingredients found. Add ingredients on the Inventory page first, or ask your inventory manager.</InfoNote>}
            <div className="space-y-2">
              {poLines.map((l, i) => {
                const ing = ingredients.find((x) => x.id === l.ingredientId);
                const line = Math.round((Number(l.quantity) || 0) * (Number.isFinite(rupeesToPaise(l.cost || "0")) ? rupeesToPaise(l.cost || "0") : 0));
                return (
                  <div key={i} className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 p-2.5">
                    <div className="min-w-[160px] flex-1">
                      <Select value={l.ingredientId} onChange={(e) => { const next = ingredients.find((x) => x.id === e.target.value); setPoLines((ls) => ls.map((x, j) => (j === i ? { ...x, ingredientId: e.target.value, cost: next ? paiseToRupeeString(next.cost_per_unit_paise) : x.cost } : x))); }}>
                        <option value="">Select ingredient…</option>
                        {ingredients.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}
                      </Select>
                    </div>
                    <div className="w-24"><Input type="number" min={0} step="0.001" value={l.quantity} onChange={(e) => setPoLines((ls) => ls.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} placeholder={`Qty (${ing?.unit ?? "unit"})`} /></div>
                    <div className="w-28"><Input type="number" min={0} step="0.0001" value={l.cost} onChange={(e) => setPoLines((ls) => ls.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))} placeholder="Cost ₹/unit" /></div>
                    <span className="mb-2 w-20 text-right text-xs font-medium text-slate-600">{inr(line)}</span>
                    <button type="button" onClick={() => setPoLines((ls) => ls.filter((_, j) => j !== i))} className="mb-1 rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove line"><Trash2 className="h-4 w-4" /></button>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Unit costs are per gram / ml / piece (same units as Inventory).</p>
          </div>
        </div>
      </Modal>

      {/* PO detail modal */}
      <Modal
        open={!!poDetail || poDetailLoading}
        onClose={() => { setPoDetail(null); setReceiving(false); }}
        title={poDetail ? `Purchase order ${poDetail.po_number}` : "Purchase order"}
        subtitle={poDetail ? `${poDetail.supplier_name} · ${poDetail.branch_name} · created ${fmtDate(poDetail.created_at)} by ${poDetail.created_by_name ?? "—"}` : undefined}
        size="lg"
        footer={
          poDetail ? (
            <>
              {(poDetail.status === "DRAFT" || poDetail.status === "ORDERED") && canManagePO && (
                <Button variant="ghost" className="mr-auto text-red-600 hover:bg-red-50" icon={<XCircle className="h-3.5 w-3.5" />} loading={busy === "cancelpo"} onClick={cancelPO}>Cancel PO</Button>
              )}
              {poDetail.status === "DRAFT" && canManagePO && <Button variant="secondary" loading={busy === "send"} icon={<Send className="h-3.5 w-3.5" />} onClick={sendPO}>Send to supplier</Button>}
              {["ORDERED", "PARTIALLY_RECEIVED"].includes(poDetail.status) && canManagePO && !receiving && <Button icon={<PackageCheck className="h-3.5 w-3.5" />} onClick={() => setReceiving(true)}>Receive goods</Button>}
              {receiving && (
                <>
                  <Button variant="secondary" onClick={() => setReceiving(false)}>Back</Button>
                  <Button loading={busy === "receive"} onClick={submitReceive}>Confirm goods received</Button>
                </>
              )}
            </>
          ) : undefined
        }
      >
        {poDetailLoading && <LoadingBlock label="Loading purchase order…" />}
        {poDetail && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={toneForStatus(poDetail.status)} dot>{humanize(poDetail.status)}</Badge>
              <span className="text-sm font-semibold text-slate-900">{inr(poDetail.total_paise)}</span>
              {poDetail.expected_at && <span className="text-xs text-slate-500">Expected {fmtDate(poDetail.expected_at)}</span>}
              {poDetail.notes && <span className="text-xs text-slate-500">· {poDetail.notes}</span>}
            </div>
            {receiving && <InfoNote>Enter the quantity actually received for each line. Receiving creates a goods receipt, increases stock and writes PURCHASE movements to the ledger.</InfoNote>}
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <TableWrap>
                <thead className="bg-slate-50/70"><tr><Th>Ingredient</Th><Th className="text-right">Ordered</Th><Th className="text-right">Received</Th><Th className="text-right">Unit cost</Th><Th className="text-right">Line total</Th>{receiving && <Th>Receive now</Th>}{receiving && <Th>Unit cost ₹</Th>}</tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {poDetail.items.map((it: any) => (
                    <tr key={it.id}>
                      <Td className="font-medium text-slate-800">{it.ingredient_name} <span className="text-xs font-normal text-slate-400">({it.unit})</span></Td>
                      <Td className="text-right">{it.quantity}</Td>
                      <Td className="text-right">{it.received_qty ?? 0}</Td>
                      <Td className="text-right">{inr(it.unit_cost_paise)}</Td>
                      <Td className="text-right font-medium">{inr(Math.round(it.quantity * it.unit_cost_paise))}</Td>
                      {receiving && (
                        <>
                          <Td><Input type="number" min={0} step="0.001" value={receiveForm[it.id]?.qty ?? ""} onChange={(e) => setReceiveForm((f) => ({ ...f, [it.id]: { qty: e.target.value, cost: f[it.id]?.cost ?? paiseToRupeeString(it.unit_cost_paise) } }))} className="w-24" /></Td>
                          <Td><Input type="number" min={0} step="0.0001" value={receiveForm[it.id]?.cost ?? ""} onChange={(e) => setReceiveForm((f) => ({ ...f, [it.id]: { qty: f[it.id]?.qty ?? "", cost: e.target.value } }))} className="w-24" /></Td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
            {receiving && <Field label="Receipt notes"><Input value={receiveNotes} onChange={(e) => setReceiveNotes(e.target.value)} placeholder="e.g. Invoice no., damaged items, short supply" /></Field>}
            {(poDetail.receipts ?? []).length > 0 && (
              <div>
                <h4 className="mb-1.5 text-sm font-semibold text-slate-900">Goods receipts</h4>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
                  {poDetail.receipts.map((r: any) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"><span><span className="font-semibold text-slate-800">{r.grn_number}</span> · {fmtDateTime(r.created_at)}{r.notes ? ` · ${r.notes}` : ""}</span><span className="font-semibold text-slate-900">{inr(r.total_paise)}</span></li>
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

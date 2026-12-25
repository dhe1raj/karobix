import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeftRight, ArrowDownToLine, ArrowUpFromLine, ChefHat, Package, Pencil, Plus, RefreshCw, SlidersHorizontal, Soup } from "lucide-react";
import { errorMessage, get, post, put } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDateTime, humanize, inr, paiseToRupeeString, rupeesToPaise } from "../lib/format";
import {
  Badge, Button, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, MetricStrip, Modal, PageHeader, SearchInput, SectionCard, Select, StatCard, TableWrap, Tabs, Td, Textarea, Th, cx,
} from "../components/ui";
import RecipeEditor from "../components/RecipeEditor";
import { HelpLink } from "./HelpPage";

const MOVEMENT_LABEL: Record<string, string> = {
  OPENING: "Opening", PURCHASE: "Purchase received", SALE: "Sale deduction", REVERSAL: "Sale reversal", ADJUSTMENT: "Adjustment",
  WASTAGE: "Wastage", TRANSFER_OUT: "Transfer out", TRANSFER_IN: "Transfer in", REFUND_REVERSAL: "Refund reversal",
};

function movementTone(type: string) {
  if (type === "PURCHASE" || type === "TRANSFER_IN" || type === "REVERSAL" || type === "REFUND_REVERSAL") return "green";
  if (type === "WASTAGE") return "red";
  if (type === "TRANSFER_OUT" || type === "SALE") return "amber";
  return "slate";
}

export default function InventoryPage() {
  const { branchId, can, me } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState("stock");
  const [inv, setInv] = useState<any>(null);
  const [movements, setMovements] = useState<any[]>([]);
  const [menu, setMenu] = useState<any>({ products: [], categories: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [movFilters, setMovFilters] = useState({ ingredientId: "", type: "", from: "", to: "" });

  const [ingModal, setIngModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [ingForm, setIngForm] = useState({ name: "", sku: "", unit: "g", cost: "", reorderLevel: "", openingQty: "" });
  const [adjIng, setAdjIng] = useState<any | null>(null);
  const [adjForm, setAdjForm] = useState({ type: "ADJUSTMENT", quantity: "", reason: "" });
  const [transfer, setTransfer] = useState({ fromBranchId: "", toBranchId: "", ingredientId: "", quantity: "", reason: "" });
  const [recipeFor, setRecipeFor] = useState<any | null>(null);

  const canManage = can("inventory.manage");
  const activeBranchId = inv?.branchId ?? branchId;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = branchId ? `?branchId=${branchId}` : "";
      const res = await get(`/api/inventory${qs}`);
      setInv(res);
      setTransfer((t) => ({ ...t, fromBranchId: t.fromBranchId || res.branchId, toBranchId: t.toBranchId || me?.branches.find((b) => b.id !== res.branchId)?.id || "" }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [branchId, me]);

  const loadMovements = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ limit: "200" });
      if (branchId) qs.set("branchId", branchId);
      if (movFilters.ingredientId) qs.set("ingredientId", movFilters.ingredientId);
      if (movFilters.type) qs.set("type", movFilters.type);
      if (movFilters.from) qs.set("from", movFilters.from);
      if (movFilters.to) qs.set("to", movFilters.to);
      const res = await get(`/api/inventory/movements?${qs.toString()}`);
      setMovements(res.items ?? []);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, [branchId, movFilters, toast]);

  const loadMenu = useCallback(async () => {
    try {
      const qs = branchId ? `?branchId=${branchId}` : "";
      setMenu(await get(`/api/menu${qs}`));
    } catch {}
  }, [branchId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab === "movements" || tab === "transfers") loadMovements(); }, [tab, loadMovements]);
  useEffect(() => { if (tab === "recipes") loadMenu(); }, [tab, loadMenu]);

  // Deep link /inventory?recipe=<productId>
  useEffect(() => {
    const rid = params.get("recipe");
    if (rid) {
      const next = new URLSearchParams(params);
      next.delete("recipe");
      setParams(next, { replace: true });
      setTab("recipes");
      loadMenu().then(() => {
        setRecipeFor({ id: rid });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const items: any[] = inv?.items ?? [];
  const filteredItems = useMemo(() => items.filter((i) => !q.trim() || `${i.name} ${i.sku ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())), [items, q]);
  const lowItems = items.filter((i) => i.low);

  const openAddIngredient = () => {
    setIngForm({ name: "", sku: "", unit: "g", cost: "", reorderLevel: "", openingQty: "" });
    setIngModal({ open: true, editing: null });
  };
  const openEditIngredient = (i: any) => {
    setIngForm({ name: i.name, sku: i.sku ?? "", unit: i.unit, cost: paiseToRupeeString(i.cost_per_unit_paise), reorderLevel: String(i.reorder_level ?? ""), openingQty: "" });
    setIngModal({ open: true, editing: i });
  };

  const saveIngredient = async () => {
    if (ingForm.name.trim().length < 2) return toast.warning("Enter an ingredient name.");
    const costPaise = rupeesToPaise(ingForm.cost === "" ? "0" : ingForm.cost);
    if (!Number.isFinite(costPaise) || costPaise < 0) return toast.warning("Enter a valid cost per unit.");
    setBusy("ing");
    try {
      if (ingModal.editing) {
        await put(`/api/ingredients/${ingModal.editing.id}`, {
          name: ingForm.name.trim(), sku: ingForm.sku.trim() || undefined, unit: ingForm.unit, costPerUnitPaise: costPaise,
          reorderLevel: ingForm.reorderLevel === "" ? 0 : Number(ingForm.reorderLevel),
        });
        toast.success("Ingredient updated");
      } else {
        await post("/api/ingredients", {
          name: ingForm.name.trim(), sku: ingForm.sku.trim() || undefined, unit: ingForm.unit, costPerUnitPaise: costPaise,
          reorderLevel: ingForm.reorderLevel === "" ? 0 : Number(ingForm.reorderLevel),
          openingQty: Number(ingForm.openingQty) || 0, branchId: activeBranchId || undefined,
        });
        toast.success("Ingredient added");
      }
      setIngModal({ open: false, editing: null });
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const openAdjust = (i: any) => { setAdjIng(i); setAdjForm({ type: "ADJUSTMENT", quantity: "", reason: "" }); };
  const saveAdjust = async () => {
    if (!adjIng) return;
    const qty = Number(adjForm.quantity);
    if (!Number.isFinite(qty) || qty === 0) return toast.warning("Enter a non-zero quantity.");
    if (adjForm.reason.trim().length < 3) return toast.warning("Enter a reason (at least 3 characters).");
    setBusy("adj");
    try {
      const res = await post("/api/inventory/adjustments", { branchId: activeBranchId, ingredientId: adjIng.id, type: adjForm.type, quantity: qty, reason: adjForm.reason.trim() });
      toast.success(`Stock updated. New balance: ${res.balanceAfter} ${adjIng.unit}`);
      setAdjIng(null);
      load(true);
      if (tab === "movements") loadMovements();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const submitTransfer = async () => {
    if (!transfer.toBranchId) return toast.warning("Choose the destination branch.");
    if (transfer.fromBranchId === transfer.toBranchId) return toast.warning("Choose two different branches.");
    if (!transfer.ingredientId) return toast.warning("Choose an ingredient.");
    const qty = Number(transfer.quantity);
    if (!Number.isFinite(qty) || qty <= 0) return toast.warning("Enter a quantity greater than zero.");
    setBusy("transfer");
    try {
      await post("/api/inventory/transfers", { ...transfer, quantity: qty, reason: transfer.reason.trim() || undefined });
      toast.success("Stock transferred - two ledger entries created (out and in)");
      setTransfer((t) => ({ ...t, ingredientId: "", quantity: "", reason: "" }));
      load(true);
      loadMovements();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const transfers = movements.filter((m) => m.movement_type === "TRANSFER_OUT" || m.movement_type === "TRANSFER_IN");
  const canTransfer = (me?.branches.length ?? 0) > 1;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inventory"
        subtitle={`Recipes, stock ledger, wastage and branch transfers${inv?.branch ? ` · ${inv.branch.name}` : ""}`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => { load(); if (tab === "movements" || tab === "transfers") loadMovements(); }} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
            {canManage && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openAddIngredient}>Add ingredient</Button>}
            <HelpLink context="inventory" />
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}
      {loading && !inv && <LoadingBlock />}

      {inv && (
        <>
          {/* Stock position: three figures in one band, then the stock list. */}
          <MetricStrip columns={3}>
            <StatCard label="Ingredients tracked" value={inv.summary.ingredients} hint={`${inv.branch?.name ?? "selected branch"}`} />
            <StatCard label="Low stock" value={inv.summary.lowStock} hint={inv.summary.lowStock > 0 ? "at or below reorder level" : "all above reorder level"} tone={inv.summary.lowStock > 0 ? "red" : "green"} />
            <StatCard label="Stock value" value={inr(inv.summary.totalValuePaise)} hint="at cost, selected branch" />
          </MetricStrip>

          {lowItems.length > 0 && (
            <section className="rounded-[10px] border border-amber-300 bg-amber-50/80 px-4 py-3" aria-label="Low stock items">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <h2 className="text-[13px] font-semibold text-amber-900">Stock running low ({lowItems.length})</h2>
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-amber-900">
                {lowItems.slice(0, 8).map((i) => (
                  <li key={i.id}><span className="font-semibold">{i.name}</span> <span className="kb-num">{i.quantity} {i.unit}</span> <span className="text-amber-800">· reorder at {i.reorder_level}</span></li>
                ))}
                {lowItems.length > 8 && <li className="font-medium">and {lowItems.length - 8} more</li>}
              </ul>
            </section>
          )}

          <section className="kb-panel kb-panel-primary" aria-label="Inventory stock">
            <div className="flex flex-col gap-2 border-b border-line px-4 pt-1 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <Tabs
                tabs={[{ id: "stock", label: "Stock" }, { id: "movements", label: "Stock ledger" }, { id: "transfers", label: "Transfers" }, { id: "recipes", label: "Recipes", count: (menu.products ?? []).filter((p: any) => p.has_recipe).length || undefined }]}
                active={tab}
                onChange={setTab}
                className="border-b-0"
              />
              {tab === "stock" && <SearchInput value={q} onChange={setQ} placeholder="Search ingredients" className="w-full pb-2 sm:w-64" />}
            </div>

            {tab === "stock" && (
              filteredItems.length === 0 ? (
                <EmptyState icon={<Package className="h-5 w-5" />} title={q ? "No ingredients match your search" : "No ingredients yet"} description={canManage ? "Add ingredients (rice, chicken, oil, spices) to track stock and build recipes." : "Ask your inventory manager to add ingredients."} action={canManage && !q ? <Button size="sm" onClick={openAddIngredient}>Add ingredient</Button> : undefined} />
              ) : (
                <>
                  {/* Phones: one readable record per ingredient. */}
                  <ul className="divide-y divide-line md:hidden">
                    {filteredItems.map((i: any) => (
                      <li key={i.id} className={cx("px-4 py-3", i.low && "bg-amber-50/50")}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 text-[14px] font-semibold text-ink-900">{i.name}{i.low && <Badge tone="red" dot>Low stock</Badge>}</p>
                            {i.sku && <p className="mt-0.5 text-[11px] text-muted">{i.sku}</p>}
                            <p className="kb-num mt-1 text-[12.5px] text-ink-700">{inr(i.cost_per_unit_paise)} per {i.unit === "g" ? "gram" : i.unit === "ml" ? "millilitre" : "piece"} · value {inr(i.value_paise)}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className={cx("kb-num text-[20px] font-bold leading-tight", i.low ? "text-red-700" : "text-ink-900")}>{i.quantity}<span className="ml-1 text-[12px] font-medium text-muted">{i.unit}</span></p>
                            <p className="kb-num mt-0.5 text-[11px] text-muted">Reorder at {i.reorder_level || "-"}</p>
                          </div>
                        </div>
                        {canManage && (
                          <div className="mt-2.5 flex items-center gap-2">
                            <Button size="sm" variant="secondary" icon={<SlidersHorizontal className="h-3.5 w-3.5" />} onClick={() => openAdjust(i)}>Adjust stock</Button>
                            <button type="button" onClick={() => openEditIngredient(i)} className="flex h-11 w-11 items-center justify-center rounded-[7px] text-muted hover:bg-brand-50 hover:text-ink-900" aria-label={`Edit ${i.name}`}><Pencil className="h-4 w-4" aria-hidden="true" /></button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>

                  {/* Tablets and desktops: dense stock ledger. */}
                  <div className="hidden md:block">
                    <TableWrap>
                      <thead>
                        <tr>
                          <Th>Ingredient</Th>
                          <Th>Unit</Th>
                          <Th className="text-right">On hand</Th>
                          <Th className="text-right">Reorder at</Th>
                          <Th className="text-right">Cost per unit</Th>
                          <Th className="text-right">Stock value</Th>
                          <Th>Status</Th>
                          <Th><span className="sr-only">Actions</span></Th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {filteredItems.map((i: any) => (
                          <tr key={i.id} className={cx("hover:bg-brand-50/40", i.low && "bg-amber-50/50")}>
                            <Td><div className="font-semibold text-ink-900">{i.name}</div>{i.sku && <div className="mt-0.5 font-mono text-[10.5px] text-muted">{i.sku}</div>}</Td>
                            <Td className="text-[12.5px] text-muted">{i.unit === "g" ? "grams" : i.unit === "ml" ? "millilitres" : "pieces"}</Td>
                            <Td className={cx("text-right text-[14px] font-bold", i.low ? "text-red-700" : "text-ink-900")}>{i.quantity}</Td>
                            <Td className="text-right text-muted">{i.reorder_level || "-"}</Td>
                            <Td className="text-right text-ink-700">{inr(i.cost_per_unit_paise)}</Td>
                            <Td className="text-right font-medium text-ink-900">{inr(i.value_paise)}</Td>
                            <Td><Badge tone={i.low ? "red" : "green"} dot>{i.low ? "Low stock" : "OK"}</Badge></Td>
                            <Td>
                              <div className="flex items-center justify-end gap-1">
                                {canManage && <Button size="sm" variant="secondary" icon={<SlidersHorizontal className="h-3.5 w-3.5" />} onClick={() => openAdjust(i)}>Adjust</Button>}
                                {canManage && <button type="button" onClick={() => openEditIngredient(i)} className="flex h-9 w-9 items-center justify-center rounded-[7px] text-muted hover:bg-brand-50 hover:text-ink-900" title="Edit ingredient" aria-label={`Edit ${i.name}`}><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>}
                              </div>
                            </Td>
                          </tr>
                        ))}
                      </tbody>
                    </TableWrap>
                  </div>
                </>
              )
            )}
          </section>

          {tab === "movements" && (
            <>
              <div className="flex flex-wrap items-end gap-2.5 rounded-[10px] border border-line bg-white px-3 py-3 sm:px-4">
                <Field label="Ingredient">
                  <Select value={movFilters.ingredientId} onChange={(e) => setMovFilters((f) => ({ ...f, ingredientId: e.target.value }))} className="w-48">
                    <option value="">All ingredients</option>
                    {items.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </Select>
                </Field>
                <Field label="Type">
                  <Select value={movFilters.type} onChange={(e) => setMovFilters((f) => ({ ...f, type: e.target.value }))} className="w-44">
                    <option value="">All types</option>
                    {Object.keys(MOVEMENT_LABEL).map((t) => <option key={t} value={t}>{MOVEMENT_LABEL[t]}</option>)}
                  </Select>
                </Field>
                <Field label="From"><Input type="date" value={movFilters.from} onChange={(e) => setMovFilters((f) => ({ ...f, from: e.target.value }))} className="w-36" /></Field>
                <Field label="To"><Input type="date" value={movFilters.to} onChange={(e) => setMovFilters((f) => ({ ...f, to: e.target.value }))} className="w-36" /></Field>
                <Button variant="secondary" onClick={loadMovements}>Apply</Button>
              </div>
              <SectionCard title="Stock ledger" subtitle="Every movement is recorded - balances are never overwritten without a reason." bodyClassName="p-0 sm:p-0">
                {movements.length === 0 ? <EmptyState title="No stock movements found" description="Opening stock, purchases, sale deductions, wastage and transfers appear here." /> : (
                  <TableWrap>
                    <thead className="bg-canvas"><tr><Th>Time</Th><Th>Ingredient</Th><Th>Type</Th><Th className="text-right">Change</Th><Th className="text-right">Balance after</Th><Th>Reason / reference</Th><Th>Branch</Th><Th>By</Th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {movements.map((m: any) => (
                        <tr key={m.id}>
                          <Td className="text-xs text-muted">{fmtDateTime(m.created_at)}</Td>
                          <Td className="font-medium text-ink-800">{m.ingredient_name}</Td>
                          <Td><Badge tone={movementTone(m.movement_type) as any}>{MOVEMENT_LABEL[m.movement_type] ?? humanize(m.movement_type)}</Badge></Td>
                          <Td className={cx("text-right font-semibold", m.quantity_delta >= 0 ? "text-emerald-700" : "text-red-700")}>{m.quantity_delta > 0 ? "+" : ""}{m.quantity_delta} {m.unit}</Td>
                          <Td className="text-right text-ink-600">{m.balance_after} {m.unit}</Td>
                          <Td className="max-w-[240px]"><div className="truncate text-xs text-ink-600" title={m.reason ?? ""}>{m.reason ?? "-"}</div>{m.reference_type && <div className="text-[10px] text-muted">{m.reference_type}{m.reference_id ? ` · ${String(m.reference_id).slice(0, 8)}` : ""}</div>}</Td>
                          <Td className="text-xs text-muted">{m.branch_name ?? "-"}</Td>
                          <Td className="text-xs text-muted">{m.created_by_name ?? "System"}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                )}
              </SectionCard>
            </>
          )}

          {tab === "transfers" && (
            <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
              <SectionCard title="Transfer stock" subtitle="Move ingredients between branches with ledger entries on both sides" bodyClassName="p-4 space-y-3">
                {!canTransfer && <InfoNote tone="warning">You have one branch. Add another branch from the Branches page to transfer stock.</InfoNote>}
                {!canManage && <InfoNote>Your role can view stock but cannot transfer it.</InfoNote>}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="From branch">
                    <Select value={transfer.fromBranchId} disabled={!canManage || me?.role?.scope === "branch"} onChange={(e) => setTransfer((t) => ({ ...t, fromBranchId: e.target.value }))}>
                      {(me?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </Select>
                  </Field>
                  <Field label="To branch">
                    <Select value={transfer.toBranchId} disabled={!canManage} onChange={(e) => setTransfer((t) => ({ ...t, toBranchId: e.target.value }))}>
                      <option value="">Select…</option>
                      {(me?.branches ?? []).filter((b) => b.id !== transfer.fromBranchId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </Select>
                  </Field>
                </div>
                <Field label="Ingredient">
                  <Select value={transfer.ingredientId} disabled={!canManage} onChange={(e) => setTransfer((t) => ({ ...t, ingredientId: e.target.value }))}>
                    <option value="">Select ingredient…</option>
                    {items.map((i: any) => <option key={i.id} value={i.id}>{i.name} ({i.quantity} {i.unit} here)</option>)}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Quantity"><Input type="number" min={0} step="0.001" disabled={!canManage} value={transfer.quantity} onChange={(e) => setTransfer((t) => ({ ...t, quantity: e.target.value }))} placeholder="0" /></Field>
                  <Field label="Unit"><Input value={items.find((i: any) => i.id === transfer.ingredientId)?.unit ?? ""} disabled /></Field>
                </div>
                <Field label="Reason"><Input disabled={!canManage} value={transfer.reason} onChange={(e) => setTransfer((t) => ({ ...t, reason: e.target.value }))} placeholder="e.g. Weekend stock for Jubilee Hills" /></Field>
                <Button block loading={busy === "transfer"} disabled={!canManage || !canTransfer || me?.role?.scope === "branch" && (me?.branches.length ?? 0) < 2} onClick={submitTransfer} icon={<ArrowLeftRight className="h-4 w-4" />}>Transfer stock</Button>
              </SectionCard>
              <SectionCard title="Recent transfers" subtitle="Ledger entries of type transfer" bodyClassName="p-0 sm:p-0">
                {transfers.length === 0 ? <EmptyState icon={<ArrowLeftRight className="h-5 w-5" />} title="No transfers yet" /> : (
                  <TableWrap>
                    <thead className="bg-canvas"><tr><Th>Time</Th><Th>Ingredient</Th><Th>Direction</Th><Th className="text-right">Qty</Th><Th>Branch</Th><Th>Reason</Th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {transfers.map((m: any) => (
                        <tr key={m.id}>
                          <Td className="text-xs text-muted">{fmtDateTime(m.created_at)}</Td>
                          <Td className="font-medium text-ink-800">{m.ingredient_name}</Td>
                          <Td><span className="inline-flex items-center gap-1 text-xs font-medium"><ArrowDownToLine className="h-3.5 w-3.5 text-emerald-600" /><ArrowUpFromLine className="h-3.5 w-3.5 text-amber-600" /> {m.movement_type === "TRANSFER_IN" ? "In" : "Out"}</span></Td>
                          <Td className={cx("text-right font-semibold", m.quantity_delta >= 0 ? "text-emerald-700" : "text-red-700")}>{m.quantity_delta > 0 ? "+" : ""}{m.quantity_delta} {m.unit}</Td>
                          <Td className="text-xs text-muted">{m.branch_name}</Td>
                          <Td className="text-xs text-muted">{m.reason}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                )}
              </SectionCard>
            </div>
          )}

          {tab === "recipes" && (
            <SectionCard title="Recipes" subtitle="Map each dish to ingredients. Stock is deducted when the bill's first payment is confirmed." bodyClassName="p-0 sm:p-0">
              {(menu.products ?? []).length === 0 ? <EmptyState icon={<ChefHat className="h-5 w-5" />} title="No menu products yet" description="Add products on the Menu page first." /> : (
                <TableWrap>
                  <thead className="bg-canvas"><tr><Th>Product</Th><Th>Category</Th><Th className="text-right">Price</Th><Th>Recipe</Th><Th /></tr></thead>
                  <tbody className="divide-y divide-line">
                    {(menu.products as any[]).map((p: any) => (
                      <tr key={p.id} className="hover:bg-canvas">
                        <Td className="font-medium text-ink-900">{p.name}{p.variants?.length > 0 && <span className="ml-1.5 text-[10px] font-normal text-muted">{p.variants.length} variant{p.variants.length === 1 ? "" : "s"}</span>}</Td>
                        <Td className="text-muted">{p.category_name}</Td>
                        <Td className="text-right">{inr(p.price_paise)}</Td>
                        <Td>{p.has_recipe ? <Badge tone="green">Mapped</Badge> : <Badge tone="amber">No recipe</Badge>}</Td>
                        <Td className="text-right"><Button size="sm" variant="secondary" onClick={() => setRecipeFor(p)} icon={<ChefHat className="h-3.5 w-3.5" />}>{can("inventory.manage") || can("menu.manage") ? "Edit recipe" : "View recipe"}</Button></Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </SectionCard>
          )}
        </>
      )}

      {/* Ingredient modal */}
      <Modal
        open={ingModal.open}
        onClose={() => setIngModal({ open: false, editing: null })}
        title={ingModal.editing ? `Edit ${ingModal.editing.name}` : "Add ingredient"}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setIngModal({ open: false, editing: null })}>Cancel</Button><Button loading={busy === "ing"} onClick={saveIngredient}>{ingModal.editing ? "Save changes" : "Add ingredient"}</Button></>}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name" required className="col-span-2"><Input value={ingForm.name} onChange={(e) => setIngForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Basmati Rice" /></Field>
          <Field label="SKU / code"><Input value={ingForm.sku} onChange={(e) => setIngForm((f) => ({ ...f, sku: e.target.value }))} placeholder="Optional" /></Field>
          <Field label="Unit" hint={ingModal.editing ? "Unit is locked after the first stock movement." : undefined}>
            <Select value={ingForm.unit} disabled={!!ingModal.editing} onChange={(e) => setIngForm((f) => ({ ...f, unit: e.target.value }))}>
              <option value="g">grams (g)</option><option value="ml">millilitres (ml)</option><option value="pcs">pieces (pcs)</option>
            </Select>
          </Field>
          <Field label="Cost per unit (₹)" required hint="Per g / ml / pc. E.g. rice at ₹80/kg = 0.08."><Input type="number" min={0} step="0.0001" value={ingForm.cost} onChange={(e) => setIngForm((f) => ({ ...f, cost: e.target.value }))} placeholder="0.08" /></Field>
          <Field label={`Reorder level (${ingForm.unit})`} hint="Alert when stock falls to or below this."><Input type="number" min={0} step="0.001" value={ingForm.reorderLevel} onChange={(e) => setIngForm((f) => ({ ...f, reorderLevel: e.target.value }))} placeholder="0" /></Field>
          {!ingModal.editing && (
            <Field label={`Opening stock (${ingForm.unit})`} hint="Added to the ledger as an OPENING movement for this branch." className="col-span-2"><Input type="number" min={0} step="0.001" value={ingForm.openingQty} onChange={(e) => setIngForm((f) => ({ ...f, openingQty: e.target.value }))} placeholder="0" /></Field>
          )}
        </div>
      </Modal>

      {/* Adjustment modal */}
      <Modal
        open={!!adjIng}
        onClose={() => setAdjIng(null)}
        title={adjIng ? `Adjust stock · ${adjIng.name}` : ""}
        subtitle={adjIng ? `Current balance: ${adjIng.quantity} ${adjIng.unit}` : undefined}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setAdjIng(null)}>Cancel</Button><Button loading={busy === "adj"} onClick={saveAdjust}>Save movement</Button></>}
      >
        <div className="space-y-3">
          <Field label="Movement type">
            <Select value={adjForm.type} onChange={(e) => setAdjForm((f) => ({ ...f, type: e.target.value }))}>
              <option value="ADJUSTMENT">Stock correction (count / reconciliation)</option>
              <option value="WASTAGE">Wastage / spoilage (reduces stock)</option>
              <option value="OPENING">Opening stock (adds stock)</option>
            </Select>
          </Field>
          <Field label={`Quantity (${adjIng?.unit ?? ""})`} required hint={adjForm.type === "ADJUSTMENT" ? "Positive adds stock, negative reduces it (e.g. -0.5)." : adjForm.type === "WASTAGE" ? "Enter a positive number - it is recorded as negative." : "Enter a positive number."}>
            <Input type="number" step="0.001" value={adjForm.quantity} onChange={(e) => setAdjForm((f) => ({ ...f, quantity: e.target.value }))} placeholder="e.g. 2" />
          </Field>
          <Field label="Reason" required><Textarea value={adjForm.reason} onChange={(e) => setAdjForm((f) => ({ ...f, reason: e.target.value }))} placeholder="e.g. Physical count variance, spoiled vegetables" /></Field>
          <InfoNote>A stock ledger entry is created with your name, the reason and the new balance. Adjustments are written to the audit log.</InfoNote>
        </div>
      </Modal>

      <RecipeEditor
        productId={recipeFor?.id ?? null}
        productName={recipeFor?.name}
        open={!!recipeFor}
        onClose={() => setRecipeFor(null)}
        canEdit={can("inventory.manage") || can("menu.manage")}
        onSaved={() => loadMenu()}
      />
    </div>
  );
}

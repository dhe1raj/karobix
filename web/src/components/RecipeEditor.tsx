import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { errorMessage, get, put } from "../lib/api";
import { useToast } from "../lib/toast";
import { bpsLabel, inr, paiseToRupeeString } from "../lib/format";
import { Button, Field, InfoNote, Input, LoadingBlock, Modal, Select } from "./ui";

interface Row { ingredientId: string; quantity: string }

/** Recipe (ingredient mapping) editor used on the Menu and Inventory pages. */
export default function RecipeEditor({ productId, productName, open, onClose, canEdit, onSaved }: { productId: string | null; productName?: string; open: boolean; onClose: () => void; canEdit: boolean; onSaved?: () => void }) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<any>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [yieldQty, setYieldQty] = useState("1");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    try {
      const res = await get(`/api/products/${productId}/recipe`);
      setData(res);
      setRows((res.recipe?.items ?? []).map((it: any) => ({ ingredientId: it.ingredient_id, quantity: String(it.quantity) })));
      setYieldQty(String(res.recipe?.yield_qty ?? 1));
      setNotes(res.recipe?.notes ?? "");
    } catch (e) {
      toast.error(errorMessage(e));
      onClose();
    } finally {
      setLoading(false);
    }
  }, [productId, toast, onClose]);

  useEffect(() => {
    if (open && productId) { setData(null); load(); }
  }, [open, productId, load]);

  if (!open) return null;
  const ingredients: any[] = data?.ingredients ?? [];
  const ingById = new Map(ingredients.map((i) => [i.id, i]));

  // Live cost estimate from current rows
  const costPaise = rows.reduce((sum, r) => {
    const ing = ingById.get(r.ingredientId);
    const q = Number(r.quantity);
    if (!ing || !Number.isFinite(q) || q <= 0) return sum;
    return sum + Math.round(q * ing.cost_per_unit_paise);
  }, 0);
  const pricePaise = data?.product?.price_paise ?? 0;
  const marginPaise = pricePaise - costPaise;
  const marginPct = pricePaise > 0 ? Math.round((marginPaise / pricePaise) * 1000) / 10 : 0;

  const save = async () => {
    const items = rows.filter((r) => r.ingredientId && Number(r.quantity) > 0).map((r) => ({ ingredientId: r.ingredientId, quantity: Number(r.quantity) }));
    if (rows.some((r) => (r.ingredientId && !(Number(r.quantity) > 0)) || (!r.ingredientId && Number(r.quantity) > 0))) {
      return toast.warning("Each recipe row needs an ingredient and a quantity greater than zero.");
    }
    setSaving(true);
    try {
      await put(`/api/products/${productId}/recipe`, { yieldQty: Number(yieldQty) || 1, notes: notes.trim() || undefined, items });
      toast.success(items.length ? "Recipe saved. Ingredients will be deducted on the first confirmed payment." : "Recipe cleared.");
      onSaved?.();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Recipe · ${productName ?? data?.product?.name ?? ""}`}
      subtitle={data?.product ? `Selling price ${inr(data.product.price_paise)} · GST ${bpsLabel(data.product.tax_rate_bps)}` : undefined}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {canEdit && <Button loading={saving} onClick={save}>{rows.length ? "Save recipe" : "Clear recipe"}</Button>}
        </>
      }
    >
      {loading && <LoadingBlock label="Loading recipe…" />}
      {!loading && data && (
        <div className="space-y-4">
          {!canEdit && <InfoNote>You can view this recipe but your role cannot change it.</InfoNote>}
          <div className="space-y-2">
            {rows.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 px-3 py-5 text-center text-xs text-slate-500">No ingredients mapped yet. Stock will not be deducted for this product until you add a recipe.</p>}
            {rows.map((r, i) => {
              const ing = ingById.get(r.ingredientId);
              return (
                <div key={i} className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 p-2.5">
                  <div className="min-w-[160px] flex-1">
                    <Select value={r.ingredientId} disabled={!canEdit} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, ingredientId: e.target.value } : x)))}>
                      <option value="">Select ingredient…</option>
                      {ingredients.map((x: any) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}
                    </Select>
                  </div>
                  <div className="w-28">
                    <Input type="number" min={0} step="0.001" disabled={!canEdit} value={r.quantity} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} placeholder="Qty" />
                  </div>
                  <span className="mb-2 w-8 text-xs text-slate-500">{ing?.unit ?? ""}</span>
                  <span className="mb-2 w-24 text-right text-xs text-slate-500">{ing && Number(r.quantity) > 0 ? inr(Math.round(Number(r.quantity) * ing.cost_per_unit_paise)) : "—"}</span>
                  {canEdit && (
                    <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="mb-1 rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove ingredient"><Trash2 className="h-4 w-4" /></button>
                  )}
                </div>
              );
            })}
          </div>
          {canEdit && (
            <Button variant="secondary" size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setRows((rs) => [...rs, { ingredientId: "", quantity: "" }])}>Add ingredient</Button>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Yield (plates / portions)" hint="Ingredient quantities above make this many portions.">
              <Input type="number" min={1} max={1000} disabled={!canEdit} value={yieldQty} onChange={(e) => setYieldQty(e.target.value)} />
            </Field>
            <Field label="Notes"><Input disabled={!canEdit} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Garnish with fried onions" /></Field>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3.5 text-center">
            <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Plate cost</p><p className="mt-1 text-base font-semibold text-slate-900">{inr(costPaise)}</p></div>
            <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Selling price</p><p className="mt-1 text-base font-semibold text-slate-900">{inr(pricePaise)}</p></div>
            <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Gross margin</p><p className={`mt-1 text-base font-semibold ${marginPaise >= 0 ? "text-emerald-700" : "text-red-700"}`}>{inr(marginPaise)} <span className="text-xs font-normal">({marginPct}%)</span></p></div>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Cost is based on each ingredient's current cost per unit. When a bill's first payment is confirmed, these quantities are deducted from the branch's stock. Refunds and cancellations reverse the deduction proportionally in the stock ledger.
          </p>
        </div>
      )}
    </Modal>
  );
}

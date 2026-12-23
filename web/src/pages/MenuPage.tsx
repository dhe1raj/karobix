import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChefHat, FolderPlus, Pencil, Plus, Search, Trash2, UtensilsCrossed } from "lucide-react";
import { errorMessage, get, post, put, patch, del } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { bpsLabel, inr, paiseToRupeeString, rupeesToPaise } from "../lib/format";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SearchInput, SegmentedPills, Select, Textarea, Toggle, VegMark, cx } from "../components/ui";
import RecipeEditor from "../components/RecipeEditor";

interface VariantRow { name: string; price: string }
interface ModifierRow { groupName: string; name: string; price: string }

const EMPTY_FORM = { name: "", categoryId: "", stationId: "", price: "", taxRateBps: 500, isVeg: true, isAvailable: true, description: "" };

export default function MenuPage() {
  const { branchId, can, me } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [menu, setMenu] = useState<any>({ categories: [], stations: [], products: [] });
  const [taxes, setTaxes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [busy, setBusy] = useState<string | null>(null);

  const [productModal, setProductModal] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [modifiers, setModifiers] = useState<ModifierRow[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const [categoryModal, setCategoryModal] = useState(false);
  const [catForm, setCatForm] = useState({ name: "", sortOrder: "" });
  const [stationModal, setStationModal] = useState(false);
  const [stationForm, setStationForm] = useState({ name: "", code: "" });
  const [recipeFor, setRecipeFor] = useState<any | null>(null);

  const canManage = can("menu.manage");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = branchId ? `?branchId=${branchId}` : "";
      const [m, t] = await Promise.all([get(`/api/menu${qs}`), get("/api/tax-components").catch(() => ({ items: [] }))]);
      setMenu(m);
      setTaxes(t.items ?? []);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => { load(); }, [load]);

  const openNewProduct = useCallback(() => {
    if (!menu.categories.length) {
      toast.warning("Create a menu category first.");
      setCategoryModal(true);
      return;
    }
    const defTax = taxes.find((t) => t.is_default)?.rate_bps ?? taxes[0]?.rate_bps ?? 500;
    setEditing(null);
    setForm({ ...EMPTY_FORM, categoryId: menu.categories[0].id, taxRateBps: defTax });
    setVariants([]);
    setModifiers([]);
    setProductModal(true);
  }, [menu.categories, taxes, toast]);

  useEffect(() => {
    if (params.get("new") === "1" && canManage && !loading) {
      const next = new URLSearchParams(params);
      next.delete("new");
      setParams(next, { replace: true });
      openNewProduct();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const openEdit = (p: any) => {
    setEditing(p);
    setForm({
      name: p.name, categoryId: p.category_id, stationId: p.station_id ?? "", price: paiseToRupeeString(p.price_paise), taxRateBps: p.tax_rate_bps,
      isVeg: !!p.is_veg, isAvailable: !!p.is_available, description: p.description ?? "",
    });
    setVariants((p.variants ?? []).map((v: any) => ({ name: v.name, price: paiseToRupeeString(v.price_paise) })));
    setModifiers((p.modifiers ?? []).map((m: any) => ({ groupName: m.group_name ?? "Add-ons", name: m.name, price: paiseToRupeeString(m.price_paise) })));
    setProductModal(true);
  };

  const saveProduct = async () => {
    if (form.name.trim().length < 2) return toast.warning("Enter a product name (at least 2 characters).");
    if (!form.categoryId) return toast.warning("Choose a category.");
    const pricePaise = rupeesToPaise(form.price === "" ? "0" : form.price);
    if (!Number.isFinite(pricePaise) || pricePaise < 0) return toast.warning("Enter a valid selling price.");
    const cleanVariants = variants.filter((v) => v.name.trim()).map((v) => ({ name: v.name.trim(), pricePaise: rupeesToPaise(v.price || "0") }));
    if (cleanVariants.some((v) => !Number.isFinite(v.pricePaise) || v.pricePaise < 0)) return toast.warning("Check the variant prices.");
    const cleanModifiers = modifiers.filter((m) => m.name.trim()).map((m) => ({ name: m.name.trim(), pricePaise: rupeesToPaise(m.price || "0"), groupName: m.groupName.trim() || "Add-ons" }));
    if (cleanModifiers.some((m) => !Number.isFinite(m.pricePaise) || m.pricePaise < 0)) return toast.warning("Check the add-on prices.");
    setBusy("product");
    try {
      const payload: any = {
        name: form.name.trim(), categoryId: form.categoryId, stationId: form.stationId || null, pricePaise,
        taxRateBps: Number(form.taxRateBps) || 0, isVeg: form.isVeg, isAvailable: form.isAvailable, description: form.description.trim() || undefined,
        variants: cleanVariants, modifiers: cleanModifiers,
      };
      if (editing) {
        await put(`/api/products/${editing.id}`, payload);
        toast.success("Product updated");
      } else {
        delete payload.isAvailable;
        await post("/api/products", { ...payload, isAvailable: form.isAvailable });
        toast.success("Product added to the menu");
      }
      setProductModal(false);
      setEditing(null);
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleAvailability = async (p: any) => {
    setBusy("avail-" + p.id);
    try {
      const res = await patch(`/api/products/${p.id}/availability`, { isAvailable: !p.is_available });
      setMenu((m: any) => ({ ...m, products: m.products.map((x: any) => (x.id === p.id ? { ...x, is_available: res.isAvailable } : x)) }));
      toast.success(`${p.name} marked ${res.isAvailable ? "available" : "unavailable"}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const deleteProduct = async () => {
    if (!deleteTarget) return;
    setBusy("delete");
    try {
      await del(`/api/products/${deleteTarget.id}`);
      toast.success("Product deleted");
      setDeleteTarget(null);
      setProductModal(false);
      setEditing(null);
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
      setDeleteTarget(null);
    } finally {
      setBusy(null);
    }
  };

  const addCategory = async () => {
    if (catForm.name.trim().length < 2) return toast.warning("Enter a category name.");
    setBusy("cat");
    try {
      await post("/api/categories", { name: catForm.name.trim(), sortOrder: Number(catForm.sortOrder) || menu.categories.length + 1 });
      toast.success("Category added");
      setCatForm({ name: "", sortOrder: "" });
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const deleteCategory = async (c: any) => {
    setBusy("cat-" + c.id);
    try {
      await del(`/api/categories/${c.id}`);
      toast.success("Category deleted");
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const addStation = async () => {
    if (stationForm.name.trim().length < 2) return toast.warning("Enter a station name.");
    setBusy("station");
    try {
      await post("/api/stations", { name: stationForm.name.trim(), code: stationForm.code.trim() || undefined });
      toast.success("Kitchen station added");
      setStationForm({ name: "", code: "" });
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleStation = async (s: any) => {
    setBusy("station-" + s.id);
    try {
      await put(`/api/stations/${s.id}`, { isActive: !s.is_active });
      toast.success(`${s.name} ${s.is_active ? "deactivated" : "activated"}`);
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (menu.products as any[]).filter((p) => {
      if (categoryFilter !== "ALL" && p.category_id !== categoryFilter) return false;
      if (term && !`${p.name} ${p.description ?? ""} ${p.category_name}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [menu.products, q, categoryFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const p of filtered) {
      if (!map.has(p.category_id)) map.set(p.category_id, []);
      map.get(p.category_id)!.push(p);
    }
    return (menu.categories as any[]).map((c) => ({ category: c, products: map.get(c.id) ?? [] })).filter((g) => g.products.length > 0 || (categoryFilter === c0(g.category.id, categoryFilter) && false));
    function c0(a: string, b: string) { return a === b ? a : ""; }
  }, [filtered, menu.categories, categoryFilter]);

  const renderProduct = (p: any) => (
    <Card key={p.id} className={cx("flex flex-col p-4", !p.is_available && "opacity-70")}>
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-bold" style={{ background: `${p.color ?? "#E99652"}24`, color: p.color ?? "#B5662E" }}>
          {p.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold leading-snug text-slate-900"><VegMark veg={!!p.is_veg} /> <span className="truncate">{p.name}</span></p>
              <p className="mt-0.5 text-[11px] text-slate-500">{p.category_name}{p.station_name ? ` · ${p.station_name}` : ""}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-bold text-slate-900">{inr(p.price_paise)}</p>
              <p className="text-[10px] text-slate-400">GST {bpsLabel(p.tax_rate_bps)}</p>
            </div>
          </div>
          {p.description && <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-slate-500">{p.description}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {!p.is_available && <Badge tone="red">Unavailable</Badge>}
            {p.variants?.length > 0 && <Badge tone="slate">{p.variants.length} variant{p.variants.length === 1 ? "" : "s"}</Badge>}
            {p.modifiers?.length > 0 && <Badge tone="slate">{p.modifiers.length} add-on{p.modifiers.length === 1 ? "" : "s"}</Badge>}
            {p.has_recipe ? <Badge tone="green">Recipe</Badge> : <Badge tone="amber">No recipe</Badge>}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <Button size="sm" variant="secondary" icon={<ChefHat className="h-3.5 w-3.5" />} onClick={() => setRecipeFor(p)}>Recipe</Button>
        {canManage && <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openEdit(p)}>Edit</Button>}
        {canManage && (
          <button
            onClick={() => toggleAvailability(p)}
            disabled={busy === "avail-" + p.id}
            className={cx("ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition", p.is_available ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
          >
            <span className={cx("h-2 w-2 rounded-full", p.is_available ? "bg-emerald-500" : "bg-slate-400")} />
            {p.is_available ? "Available" : "Unavailable"}
          </button>
        )}
      </div>
    </Card>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Menu"
        subtitle="Categories, products, variants, add-ons, taxes, kitchen stations and recipes."
        actions={
          canManage ? (
            <>
              <Button variant="secondary" size="sm" icon={<FolderPlus className="h-3.5 w-3.5" />} onClick={() => setCategoryModal(true)}>Categories</Button>
              <Button variant="secondary" size="sm" icon={<ChefHat className="h-3.5 w-3.5" />} onClick={() => setStationModal(true)}>Kitchen stations</Button>
              <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openNewProduct}>Add product</Button>
            </>
          ) : undefined
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-3 py-3 sm:px-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput value={q} onChange={setQ} placeholder="Search products…" className="w-full sm:w-64" />
          <SegmentedPills
            options={[{ id: "ALL", label: "All categories", count: filtered.length }, ...(menu.categories as any[]).map((c) => ({ id: c.id, label: c.name }))]}
            value={categoryFilter}
            onChange={setCategoryFilter}
          />
        </div>
        <p className="text-[11px] text-slate-400">Prices are in INR (₹) and exclude tax. The GST rate is stored per product. Toggle availability to hide an item from the waiter app immediately.</p>
      </div>

      {loading && !menu.products.length ? <LoadingBlock /> : menu.categories.length === 0 ? (
        <Card><EmptyState icon={<UtensilsCrossed className="h-5 w-5" />} title="Your menu is empty" description={canManage ? "Create a category, then add your first product. Waiters see the menu instantly in KAROBIX Go." : "Ask your manager to set up the menu."} action={canManage ? <Button onClick={() => setCategoryModal(true)} icon={<FolderPlus className="h-4 w-4" />}>Create a category</Button> : undefined} /></Card>
      ) : filtered.length === 0 ? (
        <Card><EmptyState icon={<Search className="h-5 w-5" />} title="No products match" description="Try another search or category." /></Card>
      ) : categoryFilter !== "ALL" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{filtered.map(renderProduct)}</div>
      ) : (
        <div className="space-y-5">
          {grouped.map((g) => (
            <div key={g.category.id}>
              <div className="mb-2 flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-800">{g.category.name}</h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{g.products.length}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{g.products.map(renderProduct)}</div>
            </div>
          ))}
        </div>
      )}

      {/* Product modal */}
      <Modal
        open={productModal}
        onClose={() => { setProductModal(false); setEditing(null); }}
        title={editing ? `Edit ${editing.name}` : "Add product"}
        size="lg"
        footer={
          <>
            {editing && <Button variant="ghost" className="mr-auto text-red-600 hover:bg-red-50" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeleteTarget(editing)}>Delete</Button>}
            <Button variant="secondary" onClick={() => { setProductModal(false); setEditing(null); }}>Cancel</Button>
            <Button loading={busy === "product"} onClick={saveProduct}>{editing ? "Save changes" : "Add product"}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Product name" required className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Chicken Biryani" /></Field>
            <Field label="Category" required>
              <Select value={form.categoryId} onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}>
                <option value="">Select…</option>
                {(menu.categories as any[]).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Kitchen station" hint="KOT items are routed to this station.">
              <Select value={form.stationId} onChange={(e) => setForm((f) => ({ ...f, stationId: e.target.value }))}>
                <option value="">No station</option>
                {(menu.stations as any[]).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Selling price (₹)" required><Input type="number" min={0} step="0.01" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="e.g. 320" /></Field>
            <Field label="GST rate" hint="Configure more slabs in Settings → Tax.">
              <Select value={form.taxRateBps} onChange={(e) => setForm((f) => ({ ...f, taxRateBps: Number(e.target.value) }))}>
                {taxes.length === 0 && <option value={500}>GST 5%</option>}
                {taxes.filter((t) => t.is_active).map((t) => <option key={t.id} value={t.rate_bps}>{t.name} ({bpsLabel(t.rate_bps)})</option>)}
              </Select>
            </Field>
            <Field label="Description" className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Short description shown in the waiter app" /></Field>
          </div>
          <div className="flex flex-wrap gap-6 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3">
            <Toggle checked={form.isVeg} onChange={(v) => setForm((f) => ({ ...f, isVeg: v }))} label="Vegetarian" />
            <Toggle checked={form.isAvailable} onChange={(v) => setForm((f) => ({ ...f, isAvailable: v }))} label="Available to order" />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Variants / portions</span>
              <button type="button" onClick={() => setVariants((v) => [...v, { name: "", price: "" }])} className="text-[11px] font-semibold text-brand-700 hover:underline">+ Add variant</button>
            </div>
            {variants.length === 0 && <p className="text-[11px] text-slate-500">Optional — e.g. Half ₹180, Full ₹320. If you add variants, waiters pick one when ordering.</p>}
            <div className="space-y-2">
              {variants.map((v, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={v.name} onChange={(e) => setVariants((vs) => vs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Variant name (e.g. Full)" />
                  <Input type="number" min={0} step="0.01" value={v.price} onChange={(e) => setVariants((vs) => vs.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} placeholder="₹ price" className="w-28" />
                  <button type="button" onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove variant"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Add-ons / modifiers</span>
              <button type="button" onClick={() => setModifiers((m) => [...m, { groupName: "Add-ons", name: "", price: "" }])} className="text-[11px] font-semibold text-brand-700 hover:underline">+ Add add-on</button>
            </div>
            {modifiers.length === 0 && <p className="text-[11px] text-slate-500">Optional — e.g. Extra cheese ₹30, Extra raita ₹20.</p>}
            <div className="space-y-2">
              {modifiers.map((m, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <Input value={m.groupName} onChange={(e) => setModifiers((ms) => ms.map((x, j) => (j === i ? { ...x, groupName: e.target.value } : x)))} placeholder="Group" className="w-28" />
                  <Input value={m.name} onChange={(e) => setModifiers((ms) => ms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Add-on name" className="min-w-[140px] flex-1" />
                  <Input type="number" min={0} step="0.01" value={m.price} onChange={(e) => setModifiers((ms) => ms.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} placeholder="₹" className="w-24" />
                  <button type="button" onClick={() => setModifiers((ms) => ms.filter((_, j) => j !== i))} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove add-on"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </div>
          {editing && <InfoNote>Changing the price writes a menu price history record and an audit entry. Existing unpaid orders keep their original prices.</InfoNote>}
        </div>
      </Modal>

      {/* Delete product confirm */}
      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? "product"}?`}
        subtitle="Products that appear on past orders cannot be deleted — mark them unavailable instead."
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setDeleteTarget(null)}>Keep product</Button><Button variant="danger" loading={busy === "delete"} onClick={deleteProduct}>Delete product</Button></>}
      >
        <p className="text-sm text-slate-600">This also removes its variants, add-ons and recipe mapping. This cannot be undone.</p>
      </Modal>

      {/* Categories modal */}
      <Modal open={categoryModal} onClose={() => setCategoryModal(false)} title="Menu categories" subtitle="Order controls how categories appear in the waiter app" size="md">
        <div className="space-y-3">
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(menu.categories as any[]).length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-500">No categories yet.</li>}
            {(menu.categories as any[]).map((c: any) => {
              const count = (menu.products as any[]).filter((p) => p.category_id === c.id).length;
              return (
                <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm">
                  <span className="font-medium text-slate-800">{c.name} <span className="text-xs font-normal text-slate-400">· {count} product{count === 1 ? "" : "s"} · order {c.sort_order}</span></span>
                  <button onClick={() => deleteCategory(c)} disabled={busy === "cat-" + c.id} className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50">Delete</button>
                </li>
              );
            })}
          </ul>
          <div className="flex items-end gap-2">
            <Field label="New category" className="flex-1"><Input value={catForm.name} onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Starters" /></Field>
            <Field label="Order" className="w-20"><Input type="number" min={0} value={catForm.sortOrder} onChange={(e) => setCatForm((f) => ({ ...f, sortOrder: e.target.value }))} placeholder="0" /></Field>
            <Button loading={busy === "cat"} onClick={addCategory}>Add</Button>
          </div>
        </div>
      </Modal>

      {/* Stations modal */}
      <Modal open={stationModal} onClose={() => setStationModal(false)} title="Kitchen stations" subtitle="Items are routed to the station assigned to their product" size="md">
        <div className="space-y-3">
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(menu.stations as any[]).map((s: any) => (
              <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm">
                <span className="font-medium text-slate-800">{s.name} <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">{s.code}</span></span>
                <button onClick={() => toggleStation(s)} disabled={busy === "station-" + s.id} className={cx("text-xs font-medium hover:underline", s.is_active ? "text-red-600" : "text-brand-700")}>{s.is_active ? "Deactivate" : "Activate"}</button>
              </li>
            ))}
          </ul>
          <div className="flex items-end gap-2">
            <Field label="Station name" className="flex-1"><Input value={stationForm.name} onChange={(e) => setStationForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Tandoor" /></Field>
            <Field label="Code" className="w-24"><Input value={stationForm.code} onChange={(e) => setStationForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} placeholder="TAN" /></Field>
            <Button loading={busy === "station"} onClick={addStation}>Add</Button>
          </div>
        </div>
      </Modal>

      <RecipeEditor
        productId={recipeFor?.id ?? null}
        productName={recipeFor?.name}
        open={!!recipeFor}
        onClose={() => setRecipeFor(null)}
        canEdit={can("inventory.manage") || can("menu.manage")}
        onSaved={() => load(true)}
      />
    </div>
  );
}

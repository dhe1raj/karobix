import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, CheckCircle2, ChevronLeft, CloudOff, Minus, Plus, Search, Send, ShoppingBag, Trash2, UtensilsCrossed, WifiOff } from "lucide-react";
import { ApiError, errorMessage, get, post } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useGoSync } from "../../lib/goSync";
import { cacheGet, cacheSet, newClientUuid, type PendingOrder } from "../../lib/offline";
import { fmtTime, inr } from "../../lib/format";
import {
  Button, KAROBIXBottomSheet, KAROBIXEmptyState, KAROBIXLoadingState, KAROBIXNotification, KAROBIXProductCard, VegMark, cx,
} from "../../components/karobix";

interface CartLine {
  key: string;
  productId: string;
  name: string;
  variantId: string | null;
  variantName: string | null;
  basePaise: number;
  modifiers: { id: string; name: string; pricePaise: number }[];
  quantity: number;
  notes: string;
  taxRateBps: number;
  color: string;
  isVeg: boolean;
}

interface StoredCart {
  cart: CartLine[];
  clientUuid: string;
  notes: string;
  guests: string;
}

const lineUnitPaise = (l: CartLine) => l.basePaise + l.modifiers.reduce((s, m) => s + m.pricePaise, 0);
const lineTaxPaise = (l: CartLine) => Math.round((lineUnitPaise(l) * l.quantity * l.taxRateBps) / 10000);

function readStoredCart(key: string): StoredCart | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || !Array.isArray(v.cart)) return null;
    return { cart: v.cart, clientUuid: v.clientUuid || newClientUuid(), notes: v.notes ?? "", guests: v.guests ?? "" };
  } catch { return null; }
}

export default function GoMenuPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { online, queueOrder } = useGoSync();
  const { me, branchId: selectedBranchId } = useAuth();
  const branchId = selectedBranchId ?? me?.branchId ?? me?.branches?.[0]?.id ?? "";

  const tableId = params.get("tableId");
  const tableLabel = params.get("table") ?? "Table";
  const roundOrderId = params.get("orderId");
  const isRound = !!roundOrderId;
  const orderType: "DINE_IN" | "TAKEAWAY" = tableId ? "DINE_IN" : "TAKEAWAY";
  const storageKey = `go:cart:${roundOrderId ?? (tableId ? `t:${tableId}` : "takeaway")}`;

  const [data, setData] = useState<any>(null);
  const [fromCache, setFromCache] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("ALL");

  const initial = useRef<StoredCart | null>(null);
  if (initial.current === null) initial.current = readStoredCart(storageKey) ?? { cart: [], clientUuid: newClientUuid(), notes: "", guests: "" };
  const [cart, setCart] = useState<CartLine[]>(initial.current.cart);
  const [clientUuid, setClientUuid] = useState(initial.current.clientUuid);
  const [orderNotes, setOrderNotes] = useState(initial.current.notes);
  const [guests, setGuests] = useState(initial.current.guests);

  const [sheetProduct, setSheetProduct] = useState<any | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [modifierIds, setModifierIds] = useState<string[]>([]);
  const [itemNotes, setItemNotes] = useState("");
  const [itemQty, setItemQty] = useState(1);
  const [cartOpen, setCartOpen] = useState(false);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [conflictOrderId, setConflictOrderId] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ queued: boolean; orderId?: string; orderNumber?: string; added?: boolean; duplicate?: boolean } | null>(null);

  const load = useCallback(async () => {
    if (!branchId) { setLoading(false); setError("No branch is assigned to your account. Ask your manager."); return; }
    setLoading(true);
    setError(null);
    const cacheKey = `go:menu:${branchId}`;
    try {
      const res = await get(`/api/menu/bootstrap?branchId=${branchId}`);
      setData(res);
      setFromCache(null);
      cacheSet(cacheKey, res);
    } catch (e) {
      const cached = await cacheGet<any>(cacheKey);
      if (cached) { setData(cached.value); setFromCache(cached.savedAt); } else setError(errorMessage(e));
    } finally { setLoading(false); }
  }, [branchId]);

  useEffect(() => { load(); }, [load]);

  // Persist the cart locally so a reload or accidental close does not lose it.
  useEffect(() => {
    try {
      if (cart.length === 0 && !orderNotes && !guests) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, JSON.stringify({ cart, clientUuid, notes: orderNotes, guests } satisfies StoredCart));
    } catch {}
  }, [cart, clientUuid, orderNotes, guests, storageKey]);

  const products: any[] = data?.products ?? [];
  const categories: any[] = data?.categories ?? [];

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== "ALL" && p.category_id !== category) return false;
      if (term && !`${p.name} ${p.category_name ?? ""}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [products, category, q]);

  const productPrice = (p: any) => {
    const vs = (p.variants ?? []).filter((v: any) => v.is_available !== false);
    const def = vs.find((v: any) => v.is_default) ?? vs[0];
    return def ? def.price_paise : p.price_paise;
  };
  const isProductAvailable = (p: any) => p.is_available && (p.variants?.length ? p.variants.some((v: any) => v.is_available !== false) : true);

  const addLine = (p: any, v: any | null, mods: any[], qty: number, notes: string) => {
    const key = [p.id, v?.id ?? "", mods.map((m) => m.id).sort().join("+"), notes.trim().toLowerCase()].join("|");
    const line: CartLine = {
      key, productId: p.id, name: p.name, variantId: v?.id ?? null, variantName: v?.name ?? null, basePaise: v ? v.price_paise : p.price_paise,
      modifiers: mods.map((m) => ({ id: m.id, name: m.name, pricePaise: m.price_paise ?? 0 })), quantity: qty, notes: notes.trim(),
      taxRateBps: p.tax_rate_bps ?? 0, color: p.color ?? "#E99652", isVeg: !!p.is_veg,
    };
    setCart((cur) => {
      const existing = cur.findIndex((c) => c.key === key);
      if (existing >= 0) { const next = [...cur]; next[existing] = { ...next[existing], quantity: next[existing].quantity + qty }; return next; }
      return [...cur, line];
    });
  };

  const quickAdd = (p: any) => {
    if (!isProductAvailable(p)) return;
    const vs = (p.variants ?? []).filter((v: any) => v.is_available !== false);
    const def = vs.find((v: any) => v.is_default) ?? vs[0] ?? null;
    addLine(p, def, [], 1, "");
  };

  const openSheet = (p: any) => {
    if (!isProductAvailable(p)) return;
    const vs = (p.variants ?? []).filter((v: any) => v.is_available !== false);
    const def = vs.find((v: any) => v.is_default) ?? vs[0] ?? null;
    setSheetProduct(p); setVariantId(def?.id ?? null); setModifierIds([]); setItemNotes(""); setItemQty(1);
  };

  const sheetTotal = sheetProduct ? (() => {
    const v = (sheetProduct.variants ?? []).find((x: any) => x.id === variantId);
    const base = v ? v.price_paise : sheetProduct.price_paise;
    const mods = (sheetProduct.modifiers ?? []).filter((m: any) => modifierIds.includes(m.id)).reduce((s: number, m: any) => s + (m.price_paise ?? 0), 0);
    return (base + mods) * itemQty;
  })() : 0;

  const confirmSheet = () => {
    if (!sheetProduct) return;
    const v = (sheetProduct.variants ?? []).find((x: any) => x.id === variantId) ?? null;
    const mods = (sheetProduct.modifiers ?? []).filter((m: any) => modifierIds.includes(m.id));
    addLine(sheetProduct, v, mods, itemQty, itemNotes);
    setSheetProduct(null);
  };

  const changeQty = (key: string, delta: number) => {
    setCart((cur) => cur.map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0));
  };
  const removeLine = (key: string) => setCart((cur) => cur.filter((l) => l.key !== key));
  const clearCart = () => {
    setCart([]); setOrderNotes(""); setGuests(""); setClientUuid(newClientUuid()); setSubmitError(null); setConflictOrderId(null);
    try { sessionStorage.removeItem(storageKey); } catch {}
  };

  const count = cart.reduce((s, l) => s + l.quantity, 0);
  const subtotal = cart.reduce((s, l) => s + lineUnitPaise(l) * l.quantity, 0);
  const tax = cart.reduce((s, l) => s + lineTaxPaise(l), 0);
  const totalEst = subtotal + tax;
  const offlineNow = !online || (typeof navigator !== "undefined" && !navigator.onLine);

  const submit = async () => {
    if (!cart.length || busy) return;
    setBusy(true);
    setSubmitError(null);
    setConflictOrderId(null);
    const items = cart.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, modifierIds: l.modifiers.map((m) => m.id), notes: l.notes || null }));

    if (isRound) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSubmitError("You are offline. Adding items to an existing order needs internet - try again when you are back online.");
        setBusy(false);
        return;
      }
      try {
        const res = await post(`/api/orders/${roundOrderId}/rounds`, { items });
        const num = res.order?.order_number;
        clearCart(); setCartOpen(false);
        setSuccess({ queued: false, orderId: roundOrderId!, orderNumber: num, added: true });
      } catch (e) { setSubmitError(errorMessage(e)); } finally { setBusy(false); }
      return;
    }

    const pending: PendingOrder = {
      clientUuid, branchId, tableId: tableId || null, tableNumber: tableId ? tableLabel : null, orderType,
      guestCount: guests ? Number(guests) || null : null, notes: orderNotes || null,
      items, createdAt: new Date().toISOString(), estimatedPaise: totalEst,
    };

    const queueIt = async () => {
      await queueOrder(pending);
      clearCart(); setCartOpen(false);
      setSuccess({ queued: true });
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await queueIt();
      setBusy(false);
      return;
    }
    try {
      const res = await post("/api/orders", {
        clientUuid, branchId, tableId: tableId || null, orderType, guestCount: pending.guestCount, notes: pending.notes, items,
      });
      clearCart(); setCartOpen(false);
      setSuccess({ queued: false, orderId: res.order.id, orderNumber: res.order.order_number, duplicate: !!res.duplicate });
    } catch (e) {
      if (e instanceof TypeError) {
        await queueIt();
      } else if (e instanceof ApiError && e.code === "TABLE_OCCUPIED") {
        setSubmitError(e.message);
        setConflictOrderId(e.details?.orderId ?? null);
      } else {
        setSubmitError(errorMessage(e));
      }
    } finally { setBusy(false); }
  };

  // ---------------- Success screen ----------------
  if (success) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center bg-canvas px-6 py-10 text-center">
        {success.queued ? (
          <>
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-100 text-amber-600"><CloudOff className="h-10 w-10" /></div>
            <h1 className="mt-5 text-xl font-extrabold tracking-tight text-ink-900">Saved on this phone</h1>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
              You are offline, so this order has <strong>not</strong> reached the kitchen yet. It is queued safely on this phone and will be sent automatically when internet returns - look for the amber badge on the Orders tab.
            </p>
            <div className="mt-6 grid w-full max-w-xs gap-2">
              <Button onClick={() => navigate("/go/orders")}>View unsynced orders</Button>
              <Button variant="secondary" onClick={() => navigate("/go/tables")}>Back to tables</Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-600"><CheckCircle2 className="h-10 w-10" /></div>
            <h1 className="mt-5 text-xl font-extrabold tracking-tight text-ink-900">{success.added ? "Added to the order" : "Order sent to kitchen"}</h1>
            {success.orderNumber && <p className="mt-2 rounded-full bg-ink-900 px-3.5 py-1 font-mono text-xs font-semibold text-white">{success.orderNumber}</p>}
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
              {success.added ? "A new kitchen ticket (round) has been created for the added items." : "The server confirmed the order and created the kitchen tickets. The kitchen screen and billing counter can see it now."}
              {success.duplicate ? " This was a retry of an order that already existed, so no duplicate was created." : ""}
            </p>
            <div className="mt-6 grid w-full max-w-xs gap-2">
              <Button onClick={() => navigate(`/go/orders?orderId=${success.orderId}`)}>View order status</Button>
              <Button variant="secondary" onClick={() => navigate("/go/tables")}>Back to tables</Button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ---------------- Menu ----------------
  return (
    <div className="relative flex min-h-full flex-col bg-canvas">
      {/* Context header: where this order goes, search, then categories. */}
      <div className="sticky top-0 z-10 border-b border-line bg-white">
        <div className="flex items-center gap-2 px-3 pb-2 pt-2.5">
          <button type="button" onClick={() => navigate(isRound ? `/go/orders?orderId=${roundOrderId}` : "/go/tables")} className="-ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-ink-700 active:bg-brand-50" aria-label="Back"><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-bold text-ink-900">
              {isRound ? `Add items · Order ${roundOrderId?.slice(0, 8)}` : tableId ? `Table ${tableLabel}` : "Takeaway order"}
            </h1>
            <p className="truncate text-[11.5px] text-muted">{isRound ? "Adds a new kitchen round to the open order" : tableId ? `${data?.branch?.name ?? "Dine-in"} · Dine-in` : "No table · parcel or counter pickup"}</p>
          </div>
          {tableId && !isRound && <span className="shrink-0 rounded-[4px] bg-primary-soft px-2 py-1 text-[11px] font-bold text-brand-800">Dine-in</span>}
        </div>
        <div className="px-4 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search dishes"
              aria-label="Search dishes"
              className="h-11 w-full rounded-[8px] border border-line-strong bg-canvas pl-9 pr-3 text-[14px] text-ink-900 outline-none placeholder:text-muted focus:border-brand-700 focus:bg-white"
            />
          </div>
        </div>
        <div className="no-scrollbar flex gap-4 overflow-x-auto border-t border-line px-4" role="tablist" aria-label="Menu categories">
          {[{ id: "ALL", name: "All" }, ...categories].map((c: any) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={category === c.id}
              onClick={() => setCategory(c.id)}
              className={cx(
                "min-h-[44px] shrink-0 whitespace-nowrap border-b-2 text-[13px] transition-colors",
                category === c.id ? "-mb-px border-ink-900 font-bold text-ink-900" : "border-transparent font-medium text-muted",
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {fromCache && (
        <KAROBIXNotification tone="warning" className="mx-3 mt-3 rounded-[10px]">
          <span className="flex items-start gap-1.5"><WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Saved menu from {fmtTime(fromCache)}. You can still take orders offline.</span>
        </KAROBIXNotification>
      )}

      {loading && !data ? (
        <KAROBIXLoadingState label="Loading menu…" />
      ) : error && !data ? (
        <div className="px-4 py-10 text-center">
          <KAROBIXNotification tone="error">{error}</KAROBIXNotification>
          <Button className="mt-4" size="sm" onClick={load}>Try again</Button>
        </div>
      ) : (
        <div className="flex-1 pb-28 pt-3">
          {filtered.length === 0 ? (
            <KAROBIXEmptyState
              icon={<UtensilsCrossed className="h-5 w-5" />}
              title={products.length === 0 ? "No menu items yet" : "No dishes match your search"}
              description={products.length === 0 ? "Ask your manager to add dishes to the menu." : "Try another word or category."}
            />
          ) : (
            <div className="mx-3 overflow-hidden rounded-[10px] border border-line bg-white">
              <div className="flex items-center justify-between border-b border-line bg-canvas/60 px-3 py-2">
                <span className="kb-kicker">{category === "ALL" ? "Full menu" : (categories.find((c: any) => c.id === category)?.name ?? "Menu")}</span>
                <span className="kb-num text-[11.5px] text-muted">{filtered.length} dish{filtered.length === 1 ? "" : "es"}</span>
              </div>
              {filtered.map((p) => {
                const avail = isProductAvailable(p);
                const inCart = cart.filter((l) => l.productId === p.id).reduce((s, l) => s + l.quantity, 0);
                const hasOptions = (p.variants?.length ?? 0) > 0 || (p.modifiers?.length ?? 0) > 0;
                return (
                  <KAROBIXProductCard
                    key={p.id}
                    name={p.name}
                    price={inr(productPrice(p))}
                    imageUrl={p.image_url}
                    color={p.color}
                    veg={!!p.is_veg}
                    available={avail}
                    hasOptions={hasOptions}
                    inCart={inCart}
                    onSelect={() => (hasOptions ? openSheet(p) : quickAdd(p))}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sticky cart bar - primary action */}
      {count > 0 && (
        <div className="sticky bottom-0 z-20 border-t border-ink-800 bg-ink-900 px-4 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[8px] text-left"
          >
            <span className="min-w-0 pl-1 text-white">
              <span className="block text-[11.5px] font-medium text-[#C4B8AD]">{tableId ? `Table ${tableLabel}` : "Takeaway"} · {count} item{count === 1 ? "" : "s"}</span>
              <span className="kb-num block text-[18px] font-bold leading-tight">{inr(totalEst)}</span>
            </span>
            <span className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-[7px] bg-brand-500 px-4 text-[13.5px] font-bold text-[#211e1b] active:bg-brand-400">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" /> Review order
            </span>
          </button>
        </div>
      )}

      {/* Product options sheet */}
      <KAROBIXBottomSheet
        open={!!sheetProduct}
        onClose={() => setSheetProduct(null)}
        title={sheetProduct?.name}
        subtitle={sheetProduct ? `${sheetProduct.category_name ?? "Menu"} · GST ${sheetProduct.tax_rate_bps / 100}%` : undefined}
        footer={
          <Button size="lg" block onClick={confirmSheet}><Plus className="h-4 w-4" /> Add to order · {inr(sheetTotal)}</Button>
        }
      >
        {sheetProduct && (
          <div className="space-y-4 pb-2">
            {(sheetProduct.variants ?? []).length > 0 && (
              <div>
                <p className="mb-2 text-[12.5px] font-semibold text-ink-800">Choose a size</p>
                <div className="grid grid-cols-2 gap-2">
                  {(sheetProduct.variants ?? []).map((v: any) => (
                    <button
                      key={v.id}
                      disabled={v.is_available === false}
                      onClick={() => setVariantId(v.id)}
                      className={cx(
                        "flex min-h-[48px] items-center justify-between gap-1 rounded-[10px] border px-3 py-2.5 text-left text-sm",
                        variantId === v.id ? "border-brand-400 bg-primary-soft font-bold text-brand-900" : "border-line text-ink-700 active:bg-brand-50",
                        v.is_available === false && "opacity-40",
                      )}
                    >
                      <span>{v.name}</span><span>{inr(v.price_paise)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(sheetProduct.modifiers ?? []).length > 0 && (
              <div>
                <p className="mb-2 text-[12.5px] font-semibold text-ink-800">Add-ons and extras</p>
                <div className="space-y-1.5">
                  {(sheetProduct.modifiers ?? []).map((m: any) => {
                    const on = modifierIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        onClick={() => setModifierIds((cur) => (on ? cur.filter((x) => x !== m.id) : [...cur, m.id]))}
                        className={cx("flex min-h-[46px] w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2.5 text-left text-sm", on ? "border-brand-400 bg-primary-soft text-brand-900" : "border-line text-ink-700 active:bg-brand-50")}
                      >
                        <span className="flex items-center gap-2">
                          <span className={cx("flex h-4 w-4 items-center justify-center rounded border", on ? "border-brand-500 bg-brand-500 text-white" : "border-line")}>{on && <Check className="h-3 w-3" />}</span>
                          {m.name}<span className="text-[10px] text-muted">{m.group_name}</span>
                        </span>
                        <span className="text-xs font-semibold">{m.price_paise ? `+ ${inr(m.price_paise)}` : "Free"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-800" htmlFor="go-item-notes">Special instructions</label>
              <textarea
                id="go-item-notes"
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                rows={2}
                maxLength={160}
                placeholder="e.g. Less spicy, no onion, pack separately"
                className="w-full rounded-[10px] border border-line bg-white px-3.5 py-2.5 text-sm text-ink-900 outline-none placeholder:text-muted/70 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
              />
            </div>
            <div className="flex items-center justify-between rounded-[10px] bg-canvas px-4 py-2.5 ring-1 ring-line">
              <span className="text-sm font-semibold text-ink-800">Quantity</span>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setItemQty((n) => Math.max(1, n - 1))} className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-line-strong bg-white text-ink-800 active:bg-brand-50 disabled:opacity-40" aria-label="Decrease quantity" disabled={itemQty <= 1}><Minus className="h-4 w-4" aria-hidden="true" /></button>
                <span className="kb-num w-7 text-center text-[17px] font-bold text-ink-900" aria-live="polite">{itemQty}</span>
                <button type="button" onClick={() => setItemQty((n) => Math.min(50, n + 1))} className="flex h-11 w-11 items-center justify-center rounded-[8px] bg-ink-900 text-white active:bg-ink-800" aria-label="Increase quantity"><Plus className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </div>
          </div>
        )}
      </KAROBIXBottomSheet>

      {/* Cart sheet */}
      <KAROBIXBottomSheet
        open={cartOpen}
        onClose={() => { if (!busy) setCartOpen(false); }}
        tall
        title={isRound ? "Add to existing order" : tableId ? `Table ${tableLabel}` : "Takeaway order"}
        subtitle={`${count} item${count === 1 ? "" : "s"} · ${isRound ? "adds a new kitchen round" : "review and send to the kitchen"}`}
        footer={
          <>
            <Button variant="primary" size="lg" block disabled={cart.length === 0 || busy} loading={busy} onClick={submit}>
              {isRound ? <><Plus className="h-4 w-4" aria-hidden="true" /> Add items to order</> : offlineNow ? <><CloudOff className="h-4 w-4" aria-hidden="true" /> Save order for sync</> : <><Send className="h-4 w-4" aria-hidden="true" /> Send to kitchen</>}
            </Button>
            <p className="mt-2 text-center text-[10px] leading-relaxed text-muted">
              Final tax, service charge and discounts are calculated on the bill at the cashier. Each order carries a unique ID, so tapping twice never creates a duplicate.
            </p>
          </>
        }
      >
        {cart.length === 0 ? (
          <div className="py-14 text-center text-sm text-muted">Your cart is empty. Add dishes from the menu.</div>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {cart.map((l) => (
                <li key={l.key} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-sm font-bold text-ink-900"><VegMark veg={l.isVeg} /> {l.name}{l.variantName ? <span className="text-xs font-normal text-muted">({l.variantName})</span> : null}</p>
                      {l.modifiers.length > 0 && <p className="mt-0.5 text-[11px] text-muted">+ {l.modifiers.map((m) => m.name).join(", ")}</p>}
                      {l.notes && <p className="mt-0.5 text-[11px] italic text-amber-700">“{l.notes}”</p>}
                      <button onClick={() => { setEditKey(editKey === l.key ? null : l.key); }} className="mt-1.5 text-[11px] font-bold text-brand-700">{editKey === l.key ? "Done" : "Add note"}</button>
                      {editKey === l.key && (
                        <input
                          autoFocus
                          value={l.notes}
                          maxLength={160}
                          onChange={(e) => setCart((cur) => cur.map((x) => (x.key === l.key ? { ...x, notes: e.target.value } : x)))}
                          placeholder="Special instruction for the kitchen"
                          className="mt-1 h-10 w-full rounded-[10px] border border-line px-3 text-xs text-ink-900 outline-none focus:border-brand-400"
                        />
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <span className="text-sm font-extrabold text-ink-900">{inr(lineUnitPaise(l) * l.quantity)}</span>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => changeQty(l.key, -1)} className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-line-strong text-ink-800 active:bg-brand-50" aria-label={`Decrease ${l.name}`}><Minus className="h-4 w-4" aria-hidden="true" /></button>
                        <span className="kb-num w-7 text-center text-[15px] font-bold">{l.quantity}</span>
                        <button type="button" onClick={() => changeQty(l.key, 1)} className="flex h-11 w-11 items-center justify-center rounded-[8px] bg-ink-900 text-white active:bg-ink-800" aria-label={`Increase ${l.name}`}><Plus className="h-4 w-4" aria-hidden="true" /></button>
                        <button type="button" onClick={() => removeLine(l.key)} className="ml-0.5 flex h-11 w-11 items-center justify-center rounded-[8px] text-muted active:bg-red-50 active:text-red-600" aria-label={`Remove ${l.name}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {!isRound && (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {tableId && (
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-ink-800" htmlFor="go-guests">Guests</label>
                    <input id="go-guests" type="number" inputMode="numeric" min={1} max={50} value={guests} onChange={(e) => setGuests(e.target.value.replace(/[^0-9]/g, ""))} placeholder="e.g. 2" className="h-11 w-full rounded-[10px] border border-line px-3 text-sm outline-none focus:border-brand-400" />
                  </div>
                )}
                <div className={tableId ? "" : "col-span-2"}>
                  <label className="mb-1 block text-[12px] font-semibold text-ink-800" htmlFor="go-order-note">Order note</label>
                  <input id="go-order-note" value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} maxLength={200} placeholder="Optional note" className="h-11 w-full rounded-[10px] border border-line px-3 text-sm outline-none focus:border-brand-400" />
                </div>
              </div>
            )}

            <div className="mt-4 rounded-[8px] bg-canvas px-4 py-3 text-sm ring-1 ring-line">
              <div className="flex justify-between text-ink-700"><span>Subtotal</span><span className="kb-num font-semibold text-ink-900">{inr(subtotal)}</span></div>
              <div className="mt-1 flex justify-between text-ink-700"><span>Estimated GST</span><span className="kb-num font-semibold text-ink-900">{inr(tax)}</span></div>
              <div className="mt-2 flex items-baseline justify-between border-t border-line-strong pt-2 text-ink-900"><span className="text-[13px] font-semibold">Estimated total</span><span className="kb-num text-[19px] font-bold">{inr(totalEst)}</span></div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">Estimate only. The cashier calculates final tax, service charge and discounts on the bill.</p>
            </div>

            {submitError && (
              <KAROBIXNotification tone="error" className="mt-3">
                <p className="font-semibold">{submitError}</p>
                {conflictOrderId && <button onClick={() => navigate(`/go/orders?orderId=${conflictOrderId}`)} className="mt-1.5 font-bold underline">Open the existing order for this table</button>}
              </KAROBIXNotification>
            )}
            {offlineNow && (
              <KAROBIXNotification tone="warning" className="mt-3">
                <span className="flex items-start gap-1.5"><WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {isRound ? "You are offline. Adding items to an existing order needs internet - this cart stays saved here until you reconnect." : "You are offline. This order will be saved on this phone and sent automatically when internet returns. It has not reached the kitchen until then."}
                </span>
              </KAROBIXNotification>
            )}
          </>
        )}
      </KAROBIXBottomSheet>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, CheckCircle2, ChefHat, CreditCard, Minus, Pencil, Plus, Printer, RefreshCw, Search, Send, ShoppingCart, Trash2, UtensilsCrossed, X,
} from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtTime, inr } from "../lib/format";
import { BRAND } from "../config";
import { Badge, Button, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, Select, Textarea, VegMark, cx } from "../components/ui";
import ThermalPrintModal from "../components/ThermalPrintModal";

type Channel = "WAITER" | "COUNTER";
type Fulfilment = "DINE_IN" | "TAKEAWAY" | "DELIVERY";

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
  isVeg: boolean;
  color: string;
}

interface StoredCart {
  cart: CartLine[];
  clientUuid: string;
  notes: string;
  guests: string;
  channel: Channel | "";
  fulfilment: Fulfilment | "";
  tableId: string;
}

const CHANNEL_LABEL: Record<Channel, string> = { WAITER: "Table waiter", COUNTER: "Counter / walk-up" };
const FULFIL_LABEL: Record<Fulfilment, string> = { DINE_IN: "Dine-in", TAKEAWAY: "Takeaway", DELIVERY: "Delivery" };
const METHOD_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };

function newClientUuid(): string {
  try { return crypto.randomUUID(); } catch { return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
}
const lineUnitPaise = (l: CartLine) => l.basePaise + l.modifiers.reduce((s, m) => s + m.pricePaise, 0);
const lineTaxPaise = (l: CartLine) => Math.round((lineUnitPaise(l) * l.quantity * l.taxRateBps) / 10000);

export default function PosPage() {
  const { me, branchId: authBranchId, can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const branches = me?.branches ?? [];
  const [posBranchId, setPosBranchId] = useState(() => authBranchId ?? me?.branchId ?? branches[0]?.id ?? "");
  const storageKey = `pos:cart:${posBranchId}`;

  const [prefs, setPrefs] = useState<any | null>(null);
  const [bootstrap, setBootstrap] = useState<any | null>(null);
  const [tables, setTables] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("ALL");

  const initial = useRef<StoredCart | null>(null);
  if (initial.current === null) {
    try {
      const raw = sessionStorage.getItem(`pos:cart:${authBranchId ?? me?.branchId ?? branches[0]?.id ?? ""}`);
      const parsed = raw ? JSON.parse(raw) : null;
      initial.current = parsed && Array.isArray(parsed.cart)
        ? { cart: parsed.cart, clientUuid: parsed.clientUuid || newClientUuid(), notes: parsed.notes ?? "", guests: parsed.guests ?? "", channel: parsed.channel ?? "", fulfilment: parsed.fulfilment ?? "", tableId: parsed.tableId ?? "" }
        : { cart: [], clientUuid: newClientUuid(), notes: "", guests: "", channel: "", fulfilment: "", tableId: "" };
    } catch {
      initial.current = { cart: [], clientUuid: newClientUuid(), notes: "", guests: "", channel: "", fulfilment: "", tableId: "" };
    }
  }
  const [cart, setCart] = useState<CartLine[]>(initial.current.cart);
  const [clientUuid, setClientUuid] = useState(initial.current.clientUuid);
  const [orderNotes, setOrderNotes] = useState(initial.current.notes);
  const [guests, setGuests] = useState(initial.current.guests);
  const [channel, setChannel] = useState<Channel | "">(initial.current.channel);
  const [fulfilment, setFulfilment] = useState<Fulfilment | "">(initial.current.fulfilment);
  const [tableId, setTableId] = useState(initial.current.tableId);

  const [sheetProduct, setSheetProduct] = useState<any | null>(null);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [modifierIds, setModifierIds] = useState<string[]>([]);
  const [itemNotes, setItemNotes] = useState("");
  const [itemQty, setItemQty] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [conflictOrderId, setConflictOrderId] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ order: any; tickets: any[]; duplicate?: boolean } | null>(null);
  const [printKot, setPrintKot] = useState(false);
  const [cartOpenMobile, setCartOpenMobile] = useState(false);

  // Keep the branch selector aligned with the header branch when it changes.
  useEffect(() => { if (authBranchId) setPosBranchId(authBranchId); }, [authBranchId]);

  const load = useCallback(async (silent = false) => {
    if (!posBranchId) { setLoading(false); setError("No branch is assigned to your account. Ask your manager."); return; }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [p, b, t] = await Promise.all([
        get("/api/pos/preferences"),
        get(`/api/menu/bootstrap?branchId=${encodeURIComponent(posBranchId)}`),
        get(`/api/tables?branchId=${encodeURIComponent(posBranchId)}`),
      ]);
      setPrefs(p.preferences);
      setBootstrap(b);
      setTables(t.tables ?? []);
      const channels: Channel[] = p.preferences?.orderChannels ?? ["WAITER", "COUNTER"];
      setChannel((cur) => (cur && channels.includes(cur) ? cur : channels.includes("COUNTER") && me?.role?.code !== "waiter" ? "COUNTER" : channels[0]));
      const ful: Fulfilment[] = p.preferences?.fulfilment ?? ["DINE_IN", "TAKEAWAY", "DELIVERY"];
      setFulfilment((cur) => (cur && ful.includes(cur) ? cur : ful.includes("DINE_IN") && me?.role?.code === "waiter" ? "DINE_IN" : ful.includes("TAKEAWAY") ? "TAKEAWAY" : ful[0]));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [posBranchId, me?.role?.code]);

  useEffect(() => { load(); }, [load]);

  // Persist the cart locally so a refresh or accidental close does not lose service work.
  useEffect(() => {
    if (!posBranchId) return;
    try {
      if (!cart.length && !orderNotes && !guests && !tableId) sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, JSON.stringify({ cart, clientUuid, notes: orderNotes, guests, channel, fulfilment, tableId } satisfies StoredCart));
    } catch {}
  }, [cart, clientUuid, orderNotes, guests, channel, fulfilment, tableId, storageKey, posBranchId]);

  const channels: Channel[] = prefs?.orderChannels ?? ["WAITER", "COUNTER"];
  const fulfilments: Fulfilment[] = prefs?.fulfilment ?? ["DINE_IN", "TAKEAWAY", "DELIVERY"];
  const profile = bootstrap?.profile ?? {};
  const products: any[] = bootstrap?.products ?? [];
  const categories: any[] = bootstrap?.categories ?? [];
  const diningTables = useMemo(() => tables.filter((t) => t.is_active !== 0 && t.is_active !== false), [tables]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== "ALL" && p.category_id !== category) return false;
      if (term && !`${p.name} ${p.category_name ?? ""}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [products, category, q]);

  const isProductAvailable = (p: any) => p.is_available && (p.variants?.length ? p.variants.some((v: any) => v.is_available !== false) : true);
  const productPrice = (p: any) => {
    const vs = (p.variants ?? []).filter((v: any) => v.is_available !== false);
    const def = vs.find((v: any) => v.is_default) ?? vs[0];
    return def ? def.price_paise : p.price_paise;
  };

  const addLine = (p: any, v: any | null, mods: any[], qty: number, notes: string, replaceKey?: string | null) => {
    const key = [p.id, v?.id ?? "", mods.map((m) => m.id).sort().join("+"), notes.trim().toLowerCase()].join("|");
    const line: CartLine = {
      key, productId: p.id, name: p.name, variantId: v?.id ?? null, variantName: v?.name ?? null, basePaise: v ? v.price_paise : p.price_paise,
      modifiers: mods.map((m) => ({ id: m.id, name: m.name, pricePaise: m.price_paise ?? 0 })), quantity: qty, notes: notes.trim(),
      taxRateBps: p.tax_rate_bps ?? 0, color: p.color ?? "#0f6b4f", isVeg: !!p.is_veg,
    };
    setCart((cur) => {
      let base = replaceKey ? cur.filter((c) => c.key !== replaceKey) : cur;
      const existing = base.findIndex((c) => c.key === key);
      if (existing >= 0) { const next = [...base]; next[existing] = { ...next[existing], quantity: next[existing].quantity + qty }; return next; }
      return [...base, line];
    });
  };

  const quickAdd = (p: any) => {
    if (!isProductAvailable(p)) { toast.info(`${p.name} is marked unavailable.`); return; }
    const vs = (p.variants ?? []).filter((v: any) => v.is_available !== false);
    const def = vs.find((v: any) => v.is_default) ?? vs[0] ?? null;
    addLine(p, def, [], 1, "");
  };

  const openSheet = (p: any, line?: CartLine) => {
    if (!line && !isProductAvailable(p)) { toast.info(`${p.name} is marked unavailable.`); return; }
    setSheetProduct(p);
    if (line) {
      setEditKey(line.key);
      setVariantId(line.variantId);
      setModifierIds(line.modifiers.map((m) => m.id));
      setItemNotes(line.notes);
      setItemQty(line.quantity);
    } else {
      setEditKey(null);
      const vs = (p.variants ?? []).filter((v: any) => v.is_available !== false);
      setVariantId((vs.find((v: any) => v.is_default) ?? vs[0])?.id ?? null);
      setModifierIds([]);
      setItemNotes("");
      setItemQty(1);
    }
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
    addLine(sheetProduct, v, mods, Math.max(1, itemQty), itemNotes, editKey);
    setSheetProduct(null);
    setEditKey(null);
  };

  const changeQty = (key: string, delta: number) => setCart((cur) => cur.map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0));
  const removeLine = (key: string) => setCart((cur) => cur.filter((l) => l.key !== key));
  const clearCart = () => {
    setCart([]); setOrderNotes(""); setGuests(""); setTableId(""); setSubmitError(null); setConflictOrderId(null);
    setClientUuid(newClientUuid());
    try { sessionStorage.removeItem(storageKey); } catch {}
  };

  // Keep dine-in selection valid when fulfilment/channel changes.
  useEffect(() => {
    if (fulfilment && fulfilment !== "DINE_IN") setTableId("");
  }, [fulfilment]);

  const count = cart.reduce((s, l) => s + l.quantity, 0);
  const subtotal = cart.reduce((s, l) => s + lineUnitPaise(l) * l.quantity, 0);
  const taxExclusive = profile.tax_inclusive ? 0 : cart.reduce((s, l) => s + lineTaxPaise(l), 0);
  const serviceChargeBps = Number(profile.service_charge_bps ?? 0);
  const serviceChargeEst = fulfilment === "DINE_IN" && profile.service_charge_enabled ? Math.round((subtotal * serviceChargeBps) / 10000) : 0;
  const totalEst = subtotal + taxExclusive + serviceChargeEst;
  const selectedTable = diningTables.find((t) => t.id === tableId);

  const submit = async () => {
    if (!cart.length || busy) return;
    if (!channel) return setSubmitError("Choose how this order is taken.");
    if (!fulfilment) return setSubmitError("Choose dine-in, takeaway or delivery.");
    if (fulfilment === "DINE_IN" && !tableId) return setSubmitError("Select a table for this dine-in order.");
    setBusy("order");
    setSubmitError(null);
    setConflictOrderId(null);
    try {
      const res = await post("/api/orders", {
        clientUuid, branchId: posBranchId, tableId: fulfilment === "DINE_IN" ? tableId : null, orderType: fulfilment,
        guestCount: guests ? Number(guests) || null : null, notes: orderNotes.trim() || null,
        items: cart.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, modifierIds: l.modifiers.map((m) => m.id), notes: l.notes || null })),
      });
      const detail = await get(`/api/orders/${res.order.id}`).catch(() => ({ order: res.order }));
      const order = detail.order ?? res.order;
      setSuccess({ order, tickets: order.tickets ?? [], duplicate: !!res.duplicate });
      clearCart();
      setClientUuid(newClientUuid());
      toast.success(res.duplicate ? "This order was already saved — no duplicate created." : `Order ${order.order_number} sent to kitchen`);
      load(true);
    } catch (e: any) {
      const code = e?.code;
      if (code === "TABLE_OCCUPIED") {
        setSubmitError(`${e.message}. Open the existing order instead, or choose another table.`);
        setConflictOrderId(e.details?.orderId ?? null);
      } else {
        setSubmitError(errorMessage(e));
      }
    } finally {
      setBusy(null);
    }
  };

  const billOrder = async () => {
    if (!success?.order) return;
    setBusy("bill");
    try {
      const res = await post("/api/invoices", { orderId: success.order.id });
      toast.success(res.alreadyCreated ? "Invoice already existed — opening it" : `Bill ${res.invoice.invoice_number} created. Collect payment on the invoice screen.`);
      navigate(`/invoices/${res.invoice.id}?receipt=1`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (!posBranchId) {
    return <div className="p-4"><ErrorBanner message="No branch is assigned to your account. Ask your owner or manager." /></div>;
  }

  // ---------- Success state: order confirmed by server ----------
  if (success) {
    const o = success.order;
    const paid = 0;
    return (
      <div className="mx-auto max-w-2xl space-y-4 py-2">
        <div className="kb-panel overflow-hidden">
          <div className="flex items-start gap-3 border-b border-line bg-[#0f6b4f] px-5 py-4 text-white">
            <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-white/75">Order confirmed by server</p>
              <h1 className="mt-0.5 text-2xl font-extrabold">{o.order_number}</h1>
              <p className="mt-1 text-sm text-white/85">
                {o.table_number ? `Table ${o.table_number}` : FULFIL_LABEL[(o.order_type as Fulfilment) ?? "TAKEAWAY"]} · {o.items?.reduce((s: number, it: any) => s + Number(it.quantity ?? 0), 0) ?? 0} items · {inr(o.total_paise)}
              </p>
            </div>
          </div>
          <div className="space-y-3 p-5">
            {success.duplicate && <InfoNote tone="warning">This was a safe retry of an order that already existed. No duplicate order was created.</InfoNote>}
            <p className="text-sm text-ink-700">
              {success.tickets.length ? `${success.tickets.length} kitchen ticket${success.tickets.length === 1 ? "" : "s"} created. The kitchen board updates within 3 seconds.` : "Kitchen tickets are ready for the kitchen board."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => setPrintKot(true)} disabled={!success.tickets.length}>Print KOT preview</Button>
              {(can("billing.create") || can("billing.view")) && (
                can("billing.create") ? (
                  <Button loading={busy === "bill"} icon={<CreditCard className="h-4 w-4" />} onClick={billOrder}>Bill & collect</Button>
                ) : (
                  <Link to={`/orders`}><Button variant="secondary">Open orders</Button></Link>
                )
              )}
              <Button variant="ghost" onClick={() => { setSuccess(null); setPrintKot(false); }}>New order</Button>
            </div>
            {paid === 0 && <p className="text-xs text-muted">Payment is not recorded yet. The bill opens next so you can record Cash, UPI or Card manually at the counter.</p>}
          </div>
        </div>
        {printKot && (
          <ThermalPrintModal
            open={printKot}
            onClose={() => setPrintKot(false)}
            kind="kot"
            tickets={success.tickets}
            restaurantName={profile.trade_name || profile.legal_name || BRAND.name}
            branchName={bootstrap?.branch?.name}
            initialWidth={prefs?.printer?.width === 58 ? 58 : 80}
            title={`Kitchen order ticket · ${o.order_number}`}
            onPrint={(w, ticketId) => post("/api/pos/print-events", { kind: "KOT", id: ticketId ?? success.tickets[0]?.id, width: w })}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Counter header: channel, fulfilment and menu search are one compact control band. */}
      <div className="kb-panel p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold text-muted">Order entry</p>
            <h1 className="text-xl font-bold tracking-tight text-ink-900">Take an order</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && !authBranchId && (
              <label className="flex items-center gap-1.5 text-xs font-medium text-muted">
                Branch
                <Select value={posBranchId} onChange={(e) => setPosBranchId(e.target.value)} className="h-10 w-auto min-w-[9rem] text-sm">
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </label>
            )}
            <Button variant="secondary" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => load()} loading={loading}>Refresh menu</Button>
            <Link to="/orders"><Button variant="ghost" size="sm">Open orders</Button></Link>
          </div>
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-700">How is this order taken?</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Order channel">
              {channels.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={channel === c}
                  onClick={() => setChannel(c)}
                  className={cx("min-h-[44px] rounded-lg border px-3.5 text-sm font-semibold transition-colors", channel === c ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white text-ink-700 hover:bg-brand-50")}
                >
                  {CHANNEL_LABEL[c]}
                </button>
              ))}
            </div>
            {!channels.includes("COUNTER") && <p className="mt-1.5 text-[11px] text-muted">This restaurant uses waiter ordering. Counter ordering is turned off.</p>}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-700">Fulfilment</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Fulfilment type">
              {fulfilments.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={fulfilment === f}
                  onClick={() => setFulfilment(f)}
                  className={cx("min-h-[44px] rounded-lg border px-3.5 text-sm font-semibold transition-colors", fulfilment === f ? "border-ink-900 bg-ink-900 text-white" : "border-line bg-white text-ink-700 hover:bg-brand-50")}
                >
                  {FULFIL_LABEL[f]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {fulfilment === "DINE_IN" && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink-700">Select table <span className="font-normal text-muted">(required for dine-in)</span></p>
              {selectedTable && <span className="text-xs font-semibold text-brand-800">Selected: Table {selectedTable.table_number}</span>}
            </div>
            {diningTables.length === 0 ? (
              <InfoNote tone="warning">No tables are configured for this branch. Add tables in Tables, or choose Takeaway/Delivery.</InfoNote>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                {diningTables.map((t: any) => {
                  const busyTable = t.status === "OCCUPIED" || t.status === "BILL_PENDING" || !!t.open_order_id || !!t.active_order_id;
                  const selected = tableId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={busyTable}
                      onClick={() => setTableId(t.id)}
                      aria-pressed={selected}
                      className={cx(
                        "min-h-[52px] rounded-lg border px-1 text-center text-sm font-bold transition-colors",
                        selected ? "border-brand-700 bg-brand-700 text-white" : busyTable ? "cursor-not-allowed border-line bg-canvas text-muted opacity-60" : "border-line-strong bg-white text-ink-900 hover:border-brand-600 hover:bg-brand-50",
                      )}
                      title={busyTable ? `Table ${t.table_number} is occupied` : `Select table ${t.table_number}`}
                    >
                      {t.table_number}
                      <span className={cx("block text-[10px] font-medium", selected ? "text-white/80" : "text-muted")}>{busyTable ? "Occupied" : `${t.capacity ?? 4} seats`}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={() => load()} />}
      {loading && !bootstrap ? <LoadingBlock label="Loading menu and tables…" /> : null}

      {bootstrap && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_370px]">
          {/* Menu picker */}
          <div className="min-w-0 space-y-3">
            <div className="kb-panel p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes, chai, thali…" className="h-12 pl-9 text-[15px]" aria-label="Search menu" />
              </div>
              <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Menu categories">
                {[{ id: "ALL", name: "All" }, ...categories].map((c: any) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={category === c.id}
                    onClick={() => setCategory(c.id)}
                    className={cx("min-h-[44px] shrink-0 rounded-lg border px-3.5 text-sm font-semibold", category === c.id ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white text-ink-700 hover:bg-brand-50")}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="kb-panel px-5 py-10 text-center">
                <UtensilsCrossed className="mx-auto h-6 w-6 text-muted" />
                <p className="mt-2 text-sm font-semibold text-ink-900">{products.length === 0 ? "No menu items yet" : "No dishes match this search"}</p>
                <p className="mt-1 text-xs text-muted">{products.length === 0 ? "Add products in Menu, or import your menu in Smart Import." : "Try another category or clear the search."}</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                {filtered.map((p: any) => {
                  const available = isProductAvailable(p);
                  const hasOptions = (p.variants?.length ?? 0) > 0 || (p.modifiers?.length ?? 0) > 0;
                  return (
                    <div key={p.id} className={cx("pos-product-tile flex min-w-0 flex-col justify-between rounded-lg border bg-white p-3", available ? "border-line hover:border-brand-600" : "border-line opacity-60")}>
                      <button type="button" onClick={() => quickAdd(p)} disabled={!available} className="min-h-[60px] w-full text-left disabled:cursor-not-allowed" aria-label={`Add ${p.name}${available ? "" : " (unavailable)"}`}>
                        <span className="flex items-start justify-between gap-1.5">
                          <span className="line-clamp-2 text-[14px] font-bold leading-snug text-ink-900">{p.name}</span>
                          <VegMark veg={!!p.is_veg} />
                        </span>
                        <span className="mt-1 block text-[11px] text-muted">{p.category_name}{available ? "" : " · unavailable"}</span>
                        <span className="mt-1.5 flex items-baseline justify-between gap-1">
                          <span className="kb-num text-[15px] font-extrabold text-ink-900">{inr(productPrice(p))}</span>
                          <span className="text-[10px] font-medium text-muted">GST {Math.round((p.tax_rate_bps ?? 0) / 100)}%</span>
                        </span>
                      </button>
                      <div className="mt-2 flex items-center gap-1.5 border-t border-line pt-2">
                        <button type="button" onClick={() => quickAdd(p)} disabled={!available} className="flex h-9 flex-1 items-center justify-center gap-1 rounded-md bg-brand-700 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-50">
                          <Plus className="h-3.5 w-3.5" /> Add
                        </button>
                        {hasOptions && (
                          <button type="button" onClick={() => openSheet(p)} disabled={!available} className="flex h-9 items-center justify-center rounded-md border border-line px-2 text-[11px] font-semibold text-ink-700 hover:bg-brand-50">
                            Options
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cart: always visible on desktop; mobile review bar scrolls here */}
          <aside id="pos-cart" className="kb-panel lg:sticky lg:top-[68px]">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><ShoppingCart className="h-4 w-4 text-brand-700" /> Current order <span className="kb-num rounded-md bg-ink-900 px-1.5 py-0.5 text-[11px] text-white">{count}</span></h2>
              {cart.length > 0 && <button type="button" onClick={clearCart} className="text-xs font-semibold text-red-700 hover:underline">Clear</button>}
            </div>

            {cart.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-semibold text-ink-800">No items yet</p>
                <p className="mt-1 text-xs text-muted">Tap a dish to add it. Tap Options for add-ons or a kitchen note.</p>
              </div>
            ) : (
              <ul className="max-h-[42vh] divide-y divide-line overflow-y-auto">
                {cart.map((l) => (
                  <li key={l.key} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-sm font-semibold leading-snug text-ink-900"><VegMark veg={l.isVeg} /><span>{l.name}{l.variantName ? ` · ${l.variantName}` : ""}</span></p>
                        {l.modifiers.length > 0 && <p className="mt-0.5 text-[11px] text-brand-800">+ {l.modifiers.map((m) => m.name).join(", ")}</p>}
                        {l.notes && <p className="mt-0.5 text-[11px] font-medium text-amber-800">Note: {l.notes}</p>}
                        <p className="kb-num mt-0.5 text-[11px] text-muted">{inr(lineUnitPaise(l))} each</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => openSheet(products.find((p) => p.id === l.productId) ?? { id: l.productId, name: l.name, price_paise: l.basePaise, tax_rate_bps: l.taxRateBps, is_veg: l.isVeg }, l)} className="flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink-700 hover:bg-brand-50" aria-label={`Edit ${l.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => removeLine(l.key)} className="flex h-9 w-9 items-center justify-center rounded-md border border-line text-red-700 hover:bg-red-50" aria-label={`Remove ${l.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => changeQty(l.key, -1)} className="flex h-10 w-10 items-center justify-center rounded-lg border border-line-strong bg-white text-ink-900 hover:bg-brand-50" aria-label={`Decrease ${l.name} quantity`}><Minus className="h-4 w-4" /></button>
                        <span className="kb-num w-8 text-center text-base font-bold">{l.quantity}</span>
                        <button type="button" onClick={() => changeQty(l.key, 1)} className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink-900 text-white hover:bg-ink-800" aria-label={`Increase ${l.name} quantity`}><Plus className="h-4 w-4" /></button>
                      </div>
                      <span className="kb-num text-base font-extrabold text-ink-900">{inr(lineUnitPaise(l) * l.quantity)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {cart.length > 0 && (
              <div className="space-y-2.5 border-t border-line px-4 py-3">
                {fulfilment === "DINE_IN" && (
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Guests (optional)"><Input type="number" min={1} max={50} value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="2" className="h-10" /></Field>
                    <div className="flex items-end pb-2 text-xs font-medium text-ink-700">{selectedTable ? `Table ${selectedTable.table_number}` : "Select a table above"}</div>
                  </div>
                )}
                <Field label="Kitchen / order note (optional)"><Textarea rows={2} value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} placeholder="e.g. Serve starters first, less spicy" className="text-sm" /></Field>
                <div className="space-y-1 border-t border-line pt-2 text-sm">
                  <div className="flex justify-between text-ink-700"><span>Items subtotal</span><span className="kb-num font-semibold">{inr(subtotal)}</span></div>
                  {!profile.tax_inclusive && <div className="flex justify-between text-ink-700"><span>GST (estimated)</span><span className="kb-num font-semibold">{inr(taxExclusive)}</span></div>}
                  {serviceChargeEst > 0 && <div className="flex justify-between text-ink-700"><span>Service charge ({serviceChargeBps / 100}%)</span><span className="kb-num font-semibold">{inr(serviceChargeEst)}</span></div>}
                  <div className="flex items-baseline justify-between border-t border-line pt-1.5">
                    <span className="font-bold text-ink-900">Estimated total</span>
                    <span className="kb-num text-xl font-extrabold text-ink-900">{inr(totalEst)}</span>
                  </div>
                  <p className="text-[10.5px] leading-snug text-muted">Estimate only. The server calculates the final bill with configured tax, discounts and service charge.</p>
                </div>
              </div>
            )}

            {submitError && (
              <div className="mx-4 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800">
                {submitError}
                {conflictOrderId && <div className="mt-1.5"><Link to="/orders?status=ACTIVE" className="font-bold underline">Open active orders</Link></div>}
              </div>
            )}

            <div className="border-t border-line p-4">
              <Button block size="lg" loading={busy === "order"} disabled={!cart.length} onClick={submit} icon={<Send className="h-4 w-4" />}>
                Send to kitchen · {inr(totalEst)}
              </Button>
              {channel && fulfilment && (
                <p className="mt-2 text-center text-[11px] text-muted">
                  {CHANNEL_LABEL[channel]} · {FULFIL_LABEL[fulfilment]}{fulfilment === "DINE_IN" && selectedTable ? ` · Table ${selectedTable.table_number}` : ""}
                </p>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Mobile sticky review bar */}
      {cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-30 border-t border-line bg-white p-2.5 shadow-lg lg:hidden">
          <button type="button" onClick={() => document.getElementById("pos-cart")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg bg-brand-700 px-4 text-white">
            <span className="text-sm font-bold">{count} item{count === 1 ? "" : "s"} · {inr(totalEst)}</span>
            <span className="flex items-center gap-1 text-sm font-bold">Review order <ArrowRight className="h-4 w-4" /></span>
          </button>
        </div>
      )}

      {/* Item options / modifiers sheet */}
      <Modal
        open={!!sheetProduct}
        onClose={() => { setSheetProduct(null); setEditKey(null); }}
        title={sheetProduct?.name ?? "Customise item"}
        subtitle={sheetProduct?.description || "Choose options, add a kitchen note and set quantity."}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setSheetProduct(null); setEditKey(null); }}>Cancel</Button>
            <div className="flex-1" />
            <Button onClick={confirmSheet} icon={<CheckCircle2 className="h-4 w-4" />}>{editKey ? "Update item" : "Add to order"} · {inr(sheetTotal)}</Button>
          </>
        }
      >
        {sheetProduct && (
          <div className="space-y-4">
            {(sheetProduct.variants ?? []).length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-ink-700">Size / variant</p>
                <div className="flex flex-wrap gap-2">
                  {(sheetProduct.variants ?? []).filter((v: any) => v.is_available !== false).map((v: any) => (
                    <button key={v.id} type="button" onClick={() => setVariantId(v.id)} aria-pressed={variantId === v.id} className={cx("min-h-[44px] rounded-lg border px-3 text-sm font-semibold", variantId === v.id ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white text-ink-700")}>
                      {v.name} · {inr(v.price_paise)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(sheetProduct.modifiers ?? []).length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-ink-700">Add-ons</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(sheetProduct.modifiers ?? []).map((m: any) => {
                    const on = modifierIds.includes(m.id);
                    return (
                      <label key={m.id} className={cx("flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm", on ? "border-brand-700 bg-brand-50" : "border-line bg-white")}>
                        <span className="flex items-center gap-2"><input type="checkbox" checked={on} onChange={() => setModifierIds((cur) => on ? cur.filter((x) => x !== m.id) : [...cur, m.id])} className="h-4 w-4" />{m.name}</span>
                        <span className="kb-num text-xs font-semibold text-muted">{m.price_paise ? `+${inr(m.price_paise)}` : "Free"}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <Field label="Kitchen note for this item (optional)"><Input value={itemNotes} onChange={(e) => setItemNotes(e.target.value)} placeholder="e.g. No onion, extra spicy" maxLength={140} /></Field>
            <div>
              <p className="mb-2 text-xs font-semibold text-ink-700">Quantity</p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setItemQty((n) => Math.max(1, n - 1))} className="flex h-12 w-12 items-center justify-center rounded-lg border border-line-strong bg-white" aria-label="Decrease quantity"><Minus className="h-4 w-4" /></button>
                <span className="kb-num w-10 text-center text-xl font-extrabold">{itemQty}</span>
                <button type="button" onClick={() => setItemQty((n) => Math.min(99, n + 1))} className="flex h-12 w-12 items-center justify-center rounded-lg bg-ink-900 text-white" aria-label="Increase quantity"><Plus className="h-4 w-4" /></button>
                <span className="ml-auto text-sm font-semibold text-ink-900">{inr(sheetTotal)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

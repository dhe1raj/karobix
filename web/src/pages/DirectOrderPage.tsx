import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Clock, MapPin, Minus, Phone, Plus, RefreshCw, ShoppingBag, Trash2, UtensilsCrossed } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { inr } from "../lib/format";
import { Badge, Button, Card, Field, InfoNote, Input, LoadingBlock, Select, Spinner, Textarea, toneForStatus } from "../components/ui";

const STATUS_LABEL: Record<string, string> = {
  PENDING_ACCEPTANCE: "Order placed",
  ACCEPTED: "Accepted by restaurant",
  PREPARING: "Preparing",
  READY: "Ready",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  FAILED: "Failed",
};

interface CartLine {
  key: string;
  productId: string;
  variantId?: string;
  modifierIds: string[];
  name: string;
  variantName?: string;
  modifierNames: string[];
  unitPricePaise: number;
  quantity: number;
}

function makeKey(productId: string, variantId: string | undefined, modifierIds: string[]) {
  return `${productId}:${variantId ?? ""}:${[...modifierIds].sort().join(",")}`;
}

/** Public direct ordering page for one restaurant: /order/:slug and order tracking at /order/:slug/track/:token */
export default function DirectOrderPage({ mode }: { mode: "menu" | "track" }) {
  const { slug = "", token = "" } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    const path = mode === "track" ? `/api/public/order/${encodeURIComponent(slug)}/track/${encodeURIComponent(token)}` : `/api/public/order/${encodeURIComponent(slug)}`;
    get(path)
      .then(setData)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [slug, token, mode]);

  useEffect(() => {
    document.title = mode === "track" ? "Track your order | KAROBIX" : "Order online | KAROBIX";
    load();
  }, [load, mode]);

  useEffect(() => {
    if (mode === "menu" && data?.restaurant?.name) {
      document.title = `${data.restaurant.name} | Order online | KAROBIX`;
    }
  }, [data, mode]);

  // Route changes between menu and tracking keep the same component instance. Never render one
  // view with the other view's payload while the next request is still in flight.
  const hasData = mode === "track" ? Boolean(data?.order && data?.restaurant) : Boolean(data?.restaurant && data?.ordering);
  if (loading || (!error && !hasData)) return <div className="flex min-h-screen items-center justify-center bg-canvas"><LoadingBlock label="Loading…" /></div>;
  if (error || !data || !hasData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <Card className="w-full max-w-md p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[10px] border border-line bg-brand-50 text-brand-800"><UtensilsCrossed className="h-5 w-5" /></div>
          <h1 className="text-lg font-bold text-ink-900">Online ordering is not available</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{error ?? "This restaurant is not accepting online orders right now."}</p>
          <div className="mt-5"><Button variant="secondary" onClick={load} icon={<RefreshCw className="h-4 w-4" />}>Try again</Button></div>
        </Card>
      </div>
    );
  }

  return mode === "track" ? <TrackView slug={slug} token={token} data={data} onRefresh={load} /> : <MenuView slug={slug} data={data} />;
}

function TrackView({ slug, data, onRefresh }: { slug: string; token: string; data: any; onRefresh: () => void }) {
  const order = data.order;
  return (
    <div className="min-h-screen bg-canvas pb-16">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">Order tracking</p>
            <h1 className="truncate font-display text-xl font-semibold text-ink-900">{data.restaurant.name}</h1>
          </div>
          <Button variant="secondary" size="sm" onClick={onRefresh} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold text-muted">Reference</p>
              <p className="kb-num text-lg font-bold text-ink-900">{order.reference}</p>
            </div>
            <Badge tone={toneForStatus(order.status)} dot>{STATUS_LABEL[order.status] ?? order.status}</Badge>
          </div>
          {order.status === "CANCELLED" && order.cancelReason && <div className="mt-3"><InfoNote tone="warning">Cancelled: {order.cancelReason}</InfoNote></div>}
          {order.status === "PENDING_ACCEPTANCE" && <div className="mt-3"><InfoNote tone="info">The restaurant will confirm your order shortly. Keep this page to see updates.</InfoNote></div>}
          {order.status === "READY" && <div className="mt-3"><InfoNote tone="success">{order.orderType === "DELIVERY" ? "Your order is ready and will be dispatched soon." : "Your order is ready for pickup."}</InfoNote></div>}
          <ol className="mt-5 space-y-3 border-l-2 border-line pl-4">
            {order.timeline.map((t: any, i: number) => (
              <li key={`${t.status}-${i}`} className="relative">
                <span className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-brand-500 ring-4 ring-white" />
                <p className="text-sm font-semibold text-ink-900">{t.label ?? STATUS_LABEL[t.status] ?? t.status}</p>
                <p className="text-[11.5px] text-muted">{t.at ? new Date(t.at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</p>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="p-5">
          <h2 className="text-sm font-bold text-ink-900">Your order</h2>
          <ul className="mt-3 divide-y divide-line">
            {(order.items ?? []).map((it: any, i: number) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 text-ink-800">{it.quantity} × {it.name ?? it.productName}{it.variantName ? ` (${it.variantName})` : ""}</span>
                <span className="kb-num shrink-0 font-medium text-ink-900">{inr(it.lineTotalPaise ?? it.line_total_paise ?? 0)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between text-ink-700"><dt>Subtotal</dt><dd className="kb-num">{inr(order.totals.subtotalPaise)}</dd></div>
            <div className="flex justify-between text-ink-700"><dt>Taxes</dt><dd className="kb-num">{inr(order.totals.taxPaise)}</dd></div>
            {order.totals.deliveryFeePaise > 0 && <div className="flex justify-between text-ink-700"><dt>Delivery fee</dt><dd className="kb-num">{inr(order.totals.deliveryFeePaise)}</dd></div>}
            <div className="flex justify-between pt-1 text-base font-bold text-ink-900"><dt>Total</dt><dd className="kb-num">{inr(order.totals.totalPaise)}</dd></div>
          </dl>
          <p className="mt-2 text-[11.5px] text-muted">{order.paymentMethod === "COD" ? "Pay on delivery or pickup." : `${order.paymentMethod} · `}{order.paymentStatus === "PAID" ? "Payment recorded" : "Payment pending"} · {order.orderType === "DELIVERY" ? "Delivery" : "Pickup"}</p>
        </Card>
        <p className="text-center text-xs text-muted"><Link to={`/order/${encodeURIComponent(slug)}`} className="font-semibold text-brand-700 hover:underline">Order again from {data.restaurant.name}</Link></p>
      </main>
    </div>
  );
}

function MenuView({ slug, data }: { slug: string; data: any }) {
  const { restaurant, ordering, menu, branches } = data;
  const [cart, setCart] = useState<CartLine[]>([]);
  const [choice, setChoice] = useState<Record<string, { variantId?: string; modifierIds: string[] }>>({});
  const [fulfilment, setFulfilment] = useState<string>(ordering.deliveryEnabled ? "DELIVERY" : "PICKUP");
  const [branchId, setBranchId] = useState<string>(branches?.[0]?.id ?? "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [instructions, setInstructions] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<string>(ordering.paymentMethods?.[0] ?? "COD");
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<any>(null);
  const [idemKey, setIdemKey] = useState(() => `web-${crypto.randomUUID()}`);

  const itemCount = cart.reduce((n, l) => n + l.quantity, 0);
  const subtotal = useMemo(() => cart.reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0), [cart]);
  const deliveryFee = fulfilment === "DELIVERY" ? ordering.deliveryFeePaise : 0;

  const addItem = (item: any) => {
    const sel = choice[item.id] ?? { variantId: item.variants?.[0]?.id, modifierIds: [] as string[] };
    const variant = item.variants?.find((v: any) => v.id === sel.variantId);
    const mods = (item.modifiers ?? []).filter((m: any) => sel.modifierIds.includes(m.id));
    const unit = (variant?.pricePaise ?? item.pricePaise) + mods.reduce((s: number, m: any) => s + m.pricePaise, 0);
    const key = makeKey(item.id, variant?.id, sel.modifierIds);
    setPlaceError(null);
    setCart((prev) => {
      const found = prev.find((l) => l.key === key);
      if (found) return prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, l.quantity + 1) } : l));
      return [...prev, {
        key, productId: item.id, variantId: variant?.id, modifierIds: sel.modifierIds, name: item.name,
        variantName: variant?.name, modifierNames: mods.map((m: any) => m.name), unitPricePaise: unit, quantity: 1,
      }];
    });
  };
  const changeQty = (key: string, delta: number) => setCart((prev) => prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0));
  const removeLine = (key: string) => setCart((prev) => prev.filter((l) => l.key !== key));

  const placeOrder = async () => {
    setPlaceError(null);
    if (!cart.length) { setPlaceError("Add at least one item to your order."); return; }
    if (name.trim().length < 2) { setPlaceError("Enter your name."); return; }
    if (phone.replace(/\D/g, "").length < 7) { setPlaceError("Enter a valid phone number."); return; }
    if (fulfilment === "DELIVERY" && address.trim().length < 5) { setPlaceError("Enter the full delivery address."); return; }
    setPlacing(true);
    try {
      const res = await post(`/api/public/order/${encodeURIComponent(slug)}/orders`, {
        items: cart.map((l) => ({ productId: l.productId, variantId: l.variantId, modifierIds: l.modifierIds, quantity: l.quantity })),
        fulfilment,
        branchId: branchId || undefined,
        customer: { name: name.trim(), phone: phone.trim(), email: email.trim() || undefined, address: fulfilment === "DELIVERY" ? address.trim() : undefined, instructions: instructions.trim() || undefined },
        paymentMethod,
        idempotencyKey: idemKey,
      });
      setPlaced(res);
      setCart([]);
      setIdemKey(`web-${crypto.randomUUID()}`);
    } catch (e) {
      setPlaceError(errorMessage(e));
    } finally {
      setPlacing(false);
    }
  };

  if (placed) {
    return (
      <div className="min-h-screen bg-canvas px-4 py-10">
        <Card className="mx-auto max-w-lg p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><ShoppingBag className="h-5 w-5" /></div>
          <h1 className="font-display text-2xl font-semibold text-ink-900">Order placed</h1>
          <p className="mt-1.5 text-sm text-muted">{restaurant.name} has received your order and will confirm it shortly.</p>
          <div className="mt-4 rounded-[10px] border border-line bg-canvas px-4 py-3">
            <p className="text-[11.5px] font-semibold text-muted">Reference</p>
            <p className="kb-num text-xl font-bold tracking-wide text-ink-900">{placed.reference}</p>
            {placed.totals && <p className="mt-1 text-sm font-semibold text-ink-800">Total {inr(placed.totals.totalPaise)} · {placed.paymentMethod === "COD" ? "Pay on delivery/pickup" : placed.paymentMethod}</p>}
          </div>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to={`/order/${encodeURIComponent(slug)}/track/${encodeURIComponent(placed.publicToken)}`}><Button icon={<Clock className="h-4 w-4" />}>Track your order</Button></Link>
            <Button variant="secondary" onClick={() => { setPlaced(null); setName(""); setPhone(""); setAddress(""); setInstructions(""); }}>Order again</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas pb-16">
      <header className="border-b border-line bg-white">
        <div className="mx-auto max-w-4xl px-4 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">Order online</p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink-900 sm:text-3xl">{restaurant.name}</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted">{restaurant.address ?? restaurant.city}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-600">
            {restaurant.phone && <a href={`tel:${restaurant.phone}`} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline"><Phone className="h-3.5 w-3.5" /> {restaurant.phone}</a>}
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {ordering.deliveryEnabled ? "Delivery" : ""}{ordering.deliveryEnabled && ordering.pickupEnabled ? " & " : ""}{ordering.pickupEnabled ? "Pickup" : ""}</span>
            <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> About {ordering.prepMinutes} min</span>
          </div>
          {!ordering.acceptOrders && <div className="mt-3"><InfoNote tone="warning">This restaurant is not accepting new online orders right now. You can browse the menu and try again later.</InfoNote></div>}
        </div>
      </header>

      <main className="mx-auto grid max-w-4xl gap-5 px-4 py-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="space-y-4">
          {menu.length === 0 && <Card><p className="p-6 text-center text-sm text-muted">The menu is not available right now.</p></Card>}
          {menu.map((cat: any) => (
            <Card key={cat.id} className="overflow-hidden">
              <div className="border-b border-line bg-white px-4 py-3"><h2 className="text-base font-bold text-ink-900">{cat.name}</h2></div>
              <ul className="divide-y divide-line">
                {cat.items.map((item: any) => {
                  const sel = choice[item.id] ?? { variantId: item.variants?.[0]?.id, modifierIds: [] as string[] };
                  const variant = item.variants?.find((v: any) => v.id === sel.variantId);
                  const mods = (item.modifiers ?? []).filter((m: any) => sel.modifierIds.includes(m.id));
                  const unit = (variant?.pricePaise ?? item.pricePaise) + mods.reduce((s: number, m: any) => s + m.pricePaise, 0);
                  return (
                    <li key={item.id} className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                            <span className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${item.isVeg ? "border-emerald-600" : "border-red-600"}`} title={item.isVeg ? "Vegetarian" : "Non-vegetarian"}>
                              <span className={`h-1.5 w-1.5 rounded-full ${item.isVeg ? "bg-emerald-600" : "bg-red-600"}`} />
                            </span>
                            {item.name}
                          </p>
                          {item.description && <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{item.description}</p>}
                        </div>
                        <p className="kb-num shrink-0 text-sm font-bold text-ink-900">{inr(unit)}</p>
                      </div>
                      {item.variants?.length > 0 && (
                        <div className="mt-2 max-w-xs">
                          <Select
                            aria-label={`Option for ${item.name}`}
                            value={sel.variantId ?? ""}
                            onChange={(e) => setChoice((prev) => ({ ...prev, [item.id]: { ...sel, variantId: e.target.value } }))}
                            className="min-h-[38px] py-1.5 text-[13px]"
                          >
                            {item.variants.map((v: any) => <option key={v.id} value={v.id}>{v.name} · {inr(v.pricePaise)}</option>)}
                          </Select>
                        </div>
                      )}
                      {item.modifiers?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                          {item.modifiers.map((m: any) => {
                            const checked = sel.modifierIds.includes(m.id);
                            return (
                              <label key={m.id} className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-700">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => setChoice((prev) => ({
                                    ...prev,
                                    [item.id]: { ...sel, modifierIds: e.target.checked ? [...sel.modifierIds, m.id] : sel.modifierIds.filter((x) => x !== m.id) },
                                  }))}
                                  className="h-4 w-4 accent-brand-600"
                                />
                                {m.name} <span className="text-muted">+{inr(m.pricePaise)}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                      <div className="mt-3">
                        <Button size="sm" variant="secondary" disabled={!ordering.acceptOrders} onClick={() => addItem(item)} icon={<Plus className="h-3.5 w-3.5" />}>Add to order</Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))}
        </section>

        <aside className="lg:sticky lg:top-4 lg:self-start">
          <Card className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><ShoppingBag className="h-4 w-4 text-brand-700" /> Your order {itemCount > 0 && <span className="kb-num text-muted">· {itemCount} item{itemCount === 1 ? "" : "s"}</span>}</h2>
            {cart.length === 0 ? (
              <p className="mt-2 text-[13px] leading-relaxed text-muted">Add items from the menu to start your order.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {cart.map((l) => (
                  <li key={l.key} className="py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-ink-900">{l.name}</p>
                        <p className="text-[11.5px] text-muted">{[l.variantName, ...l.modifierNames].filter(Boolean).join(" · ")}</p>
                      </div>
                      <button type="button" onClick={() => removeLine(l.key)} className="p-1 text-muted hover:text-red-600" aria-label={`Remove ${l.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => changeQty(l.key, -1)} className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-white text-ink-800 hover:bg-brand-50" aria-label="Decrease quantity"><Minus className="h-3.5 w-3.5" /></button>
                        <span className="kb-num w-7 text-center text-sm font-semibold">{l.quantity}</span>
                        <button type="button" onClick={() => changeQty(l.key, 1)} className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-white text-ink-800 hover:bg-brand-50" aria-label="Increase quantity"><Plus className="h-3.5 w-3.5" /></button>
                      </div>
                      <span className="kb-num text-sm font-semibold text-ink-900">{inr(l.unitPricePaise * l.quantity)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {cart.length > 0 && (
              <div className="mt-3 border-t border-line pt-3 text-sm">
                <div className="flex justify-between text-ink-700"><span>Subtotal</span><span className="kb-num">{inr(subtotal)}</span></div>
                <div className="flex justify-between text-ink-700"><span>{fulfilment === "DELIVERY" ? "Delivery fee" : "Pickup"}</span><span className="kb-num">{inr(deliveryFee)}</span></div>
                <p className="mt-1 text-[11px] text-muted">Taxes are calculated by the restaurant when the order is placed.</p>
                {ordering.minOrderPaise > 0 && subtotal < ordering.minOrderPaise && <p className="mt-1 text-[11.5px] font-semibold text-amber-700">Minimum order is {inr(ordering.minOrderPaise)}.</p>}
              </div>
            )}
          </Card>

          {cart.length > 0 && (
            <Card className="mt-4 p-4">
              <h2 className="text-sm font-bold text-ink-900">Delivery or pickup</h2>
              <div className="mt-2 flex gap-2">
                {ordering.deliveryEnabled && <button type="button" onClick={() => setFulfilment("DELIVERY")} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${fulfilment === "DELIVERY" ? "border-brand-600 bg-brand-50 text-brand-800" : "border-line bg-white text-ink-700"}`}>Delivery</button>}
                {ordering.pickupEnabled && <button type="button" onClick={() => setFulfilment("PICKUP")} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${fulfilment === "PICKUP" ? "border-brand-600 bg-brand-50 text-brand-800" : "border-line bg-white text-ink-700"}`}>Pickup</button>}
              </div>
              {branches?.length > 1 && (
                <Field label="Outlet" className="mt-3">
                  <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>{branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
                </Field>
              )}
              <div className="mt-3 space-y-3">
                <Field label="Your name" required><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" placeholder="Full name" /></Field>
                <Field label="Phone number" required><Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} autoComplete="tel" placeholder="10-digit mobile number" /></Field>
                <Field label="Email (optional)"><Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" maxLength={120} autoComplete="email" placeholder="you@example.com" /></Field>
                {fulfilment === "DELIVERY" && (
                  <Field label="Delivery address" required><Textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} maxLength={400} placeholder="House / flat, street, area, landmark" /></Field>
                )}
                <Field label="Cooking or delivery instructions (optional)"><Input value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={200} placeholder="e.g. Less spicy, ring the bell twice" /></Field>
                <Field label="Payment">
                  <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                    {(ordering.paymentMethods ?? ["COD"]).map((m: string) => <option key={m} value={m}>{m === "COD" ? "Cash / pay on delivery or pickup" : m === "UPI" ? "UPI (pay the restaurant directly)" : m}</option>)}
                  </Select>
                </Field>
                {ordering.paymentNote && <p className="text-[11.5px] leading-relaxed text-muted">{ordering.paymentNote}</p>}
              </div>
              {placeError && <div className="mt-3"><InfoNote tone="warning">{placeError}</InfoNote></div>}
              <Button block size="lg" className="mt-4" loading={placing} disabled={!ordering.acceptOrders} onClick={placeOrder} icon={<ArrowRight className="h-4 w-4" />}>
                Place order{deliveryFee + subtotal > 0 ? ` · ${inr(subtotal + deliveryFee)} + taxes` : ""}
              </Button>
              <p className="mt-2 text-center text-[11px] text-muted">The restaurant confirms your order after it is placed.</p>
            </Card>
          )}
        </aside>
      </main>

      {placing && <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-white/50"><Spinner className="h-7 w-7" /></div>}
    </div>
  );
}

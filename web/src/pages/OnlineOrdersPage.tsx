import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, Check, CircleDollarSign, ExternalLink, Globe, Inbox, MapPin, RefreshCw, RotateCcw, Settings2, UtensilsCrossed, X } from "lucide-react";
import { del, errorMessage, get, patch, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmtDateTime, inr } from "../lib/format";
import {
  Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader,
  SegmentedPills, Select, TableWrap, Tabs, Td, Th, Toggle,
} from "../components/ui";

const ORDER_STATUSES = ["PENDING_ACCEPTANCE", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED", "FAILED"] as const;
const STATUS_LABEL: Record<string, string> = {
  PENDING_ACCEPTANCE: "New", ACCEPTED: "Accepted", PREPARING: "Preparing", READY: "Ready", COMPLETED: "Completed", CANCELLED: "Cancelled", FAILED: "Failed",
};
const STATUS_TONE: Record<string, "blue" | "amber" | "green" | "red" | "slate"> = {
  PENDING_ACCEPTANCE: "blue", ACCEPTED: "blue", PREPARING: "amber", READY: "green", COMPLETED: "green", CANCELLED: "red", FAILED: "red",
};
const CHANNELS = ["DIRECT", "SWIGGY", "ZOMATO", "ONDC"] as const;
const PARTNER_CHANNELS = ["SWIGGY", "ZOMATO", "ONDC"] as const;
const CHANNEL_LABEL: Record<string, string> = { DIRECT: "Direct", SWIGGY: "Swiggy", ZOMATO: "Zomato", ONDC: "ONDC" };

function rupeesToPaise(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Math.round(n * 100);
}
function paiseToRupees(paise: number | null | undefined): string {
  return String((Number(paise ?? 0) / 100).toFixed(2).replace(/\.00$/, ""));
}

export default function OnlineOrdersPage() {
  const { me, can } = useAuth();
  const canManage = can("online.manage");
  const [tab, setTab] = useState("orders");

  // ---------- Orders inbox ----------
  const [orders, setOrders] = useState<any>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [query, setQuery] = useState("");

  const loadOrders = useCallback(() => {
    setOrdersError(null);
    setOrdersLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (channelFilter !== "ALL") params.set("channel", channelFilter);
    if (query.trim()) params.set("q", query.trim());
    params.set("limit", "100");
    get(`/api/online-orders?${params.toString()}`)
      .then((res) => setOrders({ items: res.items ?? [], counts: res.counts ?? {}, total: res.total ?? 0 }))
      .catch((e) => setOrdersError(errorMessage(e)))
      .finally(() => setOrdersLoading(false));
  }, [statusFilter, channelFilter, query]);

  useEffect(() => {
    if (tab === "orders") loadOrders();
  }, [tab, loadOrders]);

  // ---------- Order detail ----------
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [settlementRef, setSettlementRef] = useState("");

  const openOrder = (id: string) => {
    setDetailId(id);
    setDetail(null);
    setDetailError(null);
    setActionError(null);
    setRejectReason("");
    setSettlementRef("");
    get(`/api/online-orders/${id}`).then((res) => setDetail(res.onlineOrder)).catch((e) => setDetailError(errorMessage(e)));
  };
  const refreshDetail = (id: string) => get(`/api/online-orders/${id}`).then((res) => setDetail(res.onlineOrder)).catch(() => {});
  const runAction = async (key: string, path: string, body: any = {}) => {
    if (!detailId) return;
    setActionBusy(key);
    setActionError(null);
    try {
      const res = await post(path, body);
      if (res?.onlineOrder) setDetail(res.onlineOrder); else await refreshDetail(detailId);
      loadOrders();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setActionBusy(null);
    }
  };

  // ---------- Channels ----------
  const [channels, setChannels] = useState<any[] | null>(null);
  const [channelsError, setChannelsError] = useState<string | null>(null);
  const [channelsSaving, setChannelsSaving] = useState<string | null>(null);
  const [channelsMsg, setChannelsMsg] = useState<string | null>(null);
  const [directForm, setDirectForm] = useState<any>(null);
  const [partnerForm, setPartnerForm] = useState<Record<string, { enabled: boolean; externalAccountId: string }>>({});

  const loadChannels = useCallback(() => {
    setChannelsError(null);
    get("/api/online-channels")
      .then((res) => {
        const list = res.channels ?? [];
        setChannels(list);
        const d = list.find((c: any) => c.channel === "DIRECT");
        if (d?.directSettings) {
          const s = d.directSettings;
          setDirectForm({
            enabled: s.enabled, acceptOrders: s.acceptOrders, deliveryEnabled: s.deliveryEnabled, pickupEnabled: s.pickupEnabled,
            deliveryFeeRupees: paiseToRupees(s.deliveryFeePaise), minOrderRupees: paiseToRupees(s.minOrderPaise), prepMinutes: String(s.prepMinutes ?? 30),
          });
        }
        const pf: Record<string, { enabled: boolean; externalAccountId: string }> = {};
        for (const c of list) {
          if (c.channel !== "DIRECT") pf[c.channel] = { enabled: c.status === "CONNECTED" || c.status === "PENDING_APPROVAL", externalAccountId: c.externalAccountId ?? "" };
        }
        setPartnerForm(pf);
      })
      .catch((e) => setChannelsError(errorMessage(e)));
  }, []);
  useEffect(() => {
    if (tab === "channels" || tab === "mapping") loadChannels();
  }, [tab, loadChannels]);

  const saveDirect = async () => {
    if (!directForm) return;
    setChannelsSaving("DIRECT");
    setChannelsError(null);
    setChannelsMsg(null);
    try {
      const fee = rupeesToPaise(directForm.deliveryFeeRupees);
      const min = rupeesToPaise(directForm.minOrderRupees);
      if (Number.isNaN(fee) || Number.isNaN(min)) throw new Error("Enter valid rupee amounts");
      await patch("/api/online-channels/DIRECT", {
        enabled: directForm.enabled, acceptOrders: directForm.acceptOrders, deliveryEnabled: directForm.deliveryEnabled, pickupEnabled: directForm.pickupEnabled,
        deliveryFeePaise: fee ?? 0, minOrderPaise: min ?? 0, prepMinutes: Number(directForm.prepMinutes || 30),
      });
      setChannelsMsg("Direct ordering settings saved.");
      loadChannels();
    } catch (e) {
      setChannelsError(errorMessage(e));
    } finally {
      setChannelsSaving(null);
    }
  };

  const savePartner = async (channel: string) => {
    const f = partnerForm[channel];
    if (!f) return;
    setChannelsSaving(channel);
    setChannelsError(null);
    setChannelsMsg(null);
    try {
      await patch(`/api/online-channels/${channel}`, { enabled: f.enabled, externalAccountId: f.externalAccountId.trim() || null });
      setChannelsMsg(`${CHANNEL_LABEL[channel]} settings saved.`);
      loadChannels();
    } catch (e) {
      setChannelsError(errorMessage(e));
    } finally {
      setChannelsSaving(null);
    }
  };

  // ---------- Mapping ----------
  const [mapChannel, setMapChannel] = useState<string>("SWIGGY");
  const [menuData, setMenuData] = useState<any>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [menuMsg, setMenuMsg] = useState<string | null>(null);
  const [outletMappings, setOutletMappings] = useState<any[]>([]);
  const [newOutlet, setNewOutlet] = useState({ branchId: "", externalOutletId: "" });
  const [menuEdits, setMenuEdits] = useState<Record<string, { externalItemId: string; priceRupees: string }>>({});
  const [mapBusy, setMapBusy] = useState<string | null>(null);

  const loadMapping = useCallback(() => {
    setMenuError(null);
    get(`/api/online-channels/menu/${mapChannel}`)
      .then((res) => {
        setMenuData(res);
        const edits: Record<string, { externalItemId: string; priceRupees: string }> = {};
        for (const p of res.products ?? []) {
          const m = (p.mappings ?? []).find((x: any) => !x.variantId);
          edits[p.id] = { externalItemId: m?.externalItemId ?? "", priceRupees: m?.channelPricePaise != null ? paiseToRupees(m.channelPricePaise) : "" };
        }
        setMenuEdits(edits);
      })
      .catch((e) => setMenuError(errorMessage(e)));
    get("/api/online-channels/outlets").then((res) => setOutletMappings(res.mappings ?? [])).catch(() => {});
  }, [mapChannel]);
  useEffect(() => {
    if (tab === "mapping") loadMapping();
  }, [tab, loadMapping]);

  const saveMenuRow = async (productId: string) => {
    const edit = menuEdits[productId];
    if (!edit?.externalItemId.trim()) { setMenuError("Enter the partner item ID first."); return; }
    setMapBusy(productId);
    setMenuError(null);
    setMenuMsg(null);
    try {
      const price = edit.priceRupees.trim() === "" ? null : rupeesToPaise(edit.priceRupees);
      if (Number.isNaN(price)) throw new Error("Enter a valid channel price");
      await post(`/api/online-channels/menu/${mapChannel}`, { productId, externalItemId: edit.externalItemId.trim(), channelPricePaise: price });
      setMenuMsg("Menu mapping saved.");
      loadMapping();
    } catch (e) {
      setMenuError(errorMessage(e));
    } finally {
      setMapBusy(null);
    }
  };
  const toggleAvailability = async (mappingId: string, isAvailable: boolean) => {
    setMapBusy(mappingId);
    setMenuError(null);
    try {
      await patch(`/api/online-channels/menu-items/${mappingId}/availability`, { isAvailable });
      loadMapping();
    } catch (e) {
      setMenuError(errorMessage(e));
    } finally {
      setMapBusy(null);
    }
  };
  const removeMapping = async (mappingId: string) => {
    setMapBusy(mappingId);
    setMenuError(null);
    try {
      await del(`/api/online-channels/menu-items/${mappingId}`);
      setMenuMsg("Menu mapping removed.");
      loadMapping();
    } catch (e) {
      setMenuError(errorMessage(e));
    } finally {
      setMapBusy(null);
    }
  };
  const addOutletMapping = async () => {
    if (!newOutlet.branchId || !newOutlet.externalOutletId.trim()) { setMenuError("Choose an outlet and enter the partner outlet ID."); return; }
    setMapBusy("outlet");
    setMenuError(null);
    setMenuMsg(null);
    try {
      await post(`/api/online-channels/${mapChannel}/outlets`, { branchId: newOutlet.branchId, externalOutletId: newOutlet.externalOutletId.trim() });
      setNewOutlet({ branchId: "", externalOutletId: "" });
      setMenuMsg("Outlet mapping saved.");
      loadMapping();
    } catch (e) {
      setMenuError(errorMessage(e));
    } finally {
      setMapBusy(null);
    }
  };
  const removeOutletMapping = async (id: string) => {
    setMapBusy(id);
    try {
      await del(`/api/online-channels/outlets/${id}`);
      loadMapping();
    } catch (e) {
      setMenuError(errorMessage(e));
    } finally {
      setMapBusy(null);
    }
  };

  // ---------- Webhooks & settlements ----------
  const [events, setEvents] = useState<any[]>([]);
  const [eventFilter, setEventFilter] = useState("ALL");
  const [settlements, setSettlements] = useState<any[]>([]);
  const [hooksError, setHooksError] = useState<string | null>(null);
  const [hooksMsg, setHooksMsg] = useState<string | null>(null);
  const [hooksBusy, setHooksBusy] = useState<string | null>(null);
  const [settleForm, setSettleForm] = useState({ channel: "DIRECT", periodStart: "", periodEnd: "", grossRupees: "", commissionRupees: "", reference: "" });

  const loadHooks = useCallback(() => {
    setHooksError(null);
    const q = eventFilter !== "ALL" ? `?status=${eventFilter}` : "";
    get(`/api/online-orders/events${q}`).then((res) => setEvents(res.events ?? [])).catch((e) => setHooksError(errorMessage(e)));
    get("/api/online-orders/settlements").then((res) => setSettlements(res.settlements ?? [])).catch(() => {});
  }, [eventFilter]);
  useEffect(() => {
    if (tab === "webhooks") loadHooks();
  }, [tab, loadHooks]);

  const retryEvent = async (id: string) => {
    setHooksBusy(id);
    setHooksError(null);
    setHooksMsg(null);
    try {
      const res = await post(`/api/online-orders/events/${id}/retry`);
      setHooksMsg(res.event?.status === "PROCESSED" ? "Event processed successfully." : `Retry finished with status ${res.event?.status}. ${res.event?.error ?? ""}`);
      loadHooks();
    } catch (e) {
      setHooksError(errorMessage(e));
    } finally {
      setHooksBusy(null);
    }
  };
  const submitSettlement = async () => {
    setHooksError(null);
    setHooksMsg(null);
    const gross = rupeesToPaise(settleForm.grossRupees);
    const commission = settleForm.commissionRupees.trim() === "" ? 0 : rupeesToPaise(settleForm.commissionRupees);
    if (!settleForm.periodStart || !settleForm.periodEnd || gross === null || Number.isNaN(gross) || commission === null || Number.isNaN(commission)) {
      setHooksError("Enter both period dates and a valid gross amount.");
      return;
    }
    setHooksBusy("settlement");
    try {
      await post("/api/online-orders/settlements", {
        channel: settleForm.channel, periodStart: settleForm.periodStart, periodEnd: settleForm.periodEnd,
        grossPaise: gross, commissionPaise: commission, reference: settleForm.reference.trim() || undefined,
      });
      setSettleForm({ channel: settleForm.channel, periodStart: "", periodEnd: "", grossRupees: "", commissionRupees: "", reference: "" });
      setHooksMsg("Settlement statement recorded.");
      loadHooks();
    } catch (e) {
      setHooksError(errorMessage(e));
    } finally {
      setHooksBusy(null);
    }
  };

  const outletRows = useMemo(() => outletMappings.filter((m) => m.channel === mapChannel), [outletMappings, mapChannel]);
  const list = orders?.items ?? [];
  const counts = orders?.counts ?? {};
  const publicUrl = me?.tenant?.slug ? `${window.location.origin}/order/${me.tenant.slug}` : null;

  return (
    <div>
      <PageHeader
        title="Online orders"
        subtitle="Every online order from direct ordering and connected partner channels lands here. Accepted orders create a POS order and KOT in this kitchen."
        actions={<Button variant="secondary" size="sm" onClick={() => (tab === "orders" ? loadOrders() : tab === "channels" ? loadChannels() : tab === "mapping" ? loadMapping() : loadHooks())} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      <Tabs
        tabs={[
          { id: "orders", label: "Orders", count: orders?.total },
          { id: "channels", label: "Channels" },
          { id: "mapping", label: "Outlet & menu mapping" },
          { id: "webhooks", label: "Webhooks & settlements" },
        ]}
        active={tab}
        onChange={setTab}
        className="mb-5"
      />

      {/* ================= ORDERS ================= */}
      {tab === "orders" && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <SegmentedPills
              options={[{ id: "ALL", label: "All", count: orders?.total }, ...ORDER_STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s], count: counts[s] ?? 0 }))]}
              value={statusFilter}
              onChange={setStatusFilter}
            />
            <Select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)} className="w-auto min-w-[140px]">
              <option value="ALL">All channels</option>
              {CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
            </Select>
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search order, customer or phone" className="min-w-[200px] flex-1 sm:max-w-xs" />
          </div>
          {ordersError && <ErrorBanner message={ordersError} onRetry={loadOrders} />}
          <Card>
            {ordersLoading && !orders && <LoadingBlock label="Loading online orders…" />}
            {!ordersLoading && orders && list.length === 0 && (
              <EmptyState
                icon={<Inbox className="h-5 w-5" />}
                title="No online orders yet"
                description="Turn on direct ordering in Channels, share your ordering link, or connect an approved partner channel. New orders will appear here instantly."
              />
            )}
            {list.length > 0 && (
              <TableWrap>
                <thead className="bg-canvas">
                  <tr><Th>Order</Th><Th>Channel</Th><Th>Customer</Th><Th>Items</Th><Th>Total</Th><Th>Status</Th><Th>Payment</Th><Th>Placed</Th><Th /></tr>
                </thead>
                <tbody className={`divide-y divide-line ${ordersLoading ? "opacity-60" : ""}`}>
                  {list.map((o: any) => (
                    <tr key={o.id} className="cursor-pointer hover:bg-brand-50/40" onClick={() => openOrder(o.id)}>
                      <Td><span className="kb-num font-semibold text-ink-900">{o.order_number}</span>{o.external_order_id && o.channel !== "DIRECT" && <p className="font-mono text-[11px] text-muted">{o.external_order_id}</p>}</Td>
                      <Td><Badge tone={o.channel === "DIRECT" ? "teal" : "violet"}>{CHANNEL_LABEL[o.channel] ?? o.channel}</Badge></Td>
                      <Td>{o.customer_name ?? "-"}<p className="text-[11.5px] text-muted">{o.customer_phone ?? ""}</p></Td>
                      <Td className="kb-num">{(o.items ?? []).reduce((n: number, i: any) => n + Number(i.quantity || 0), 0)}</Td>
                      <Td className="kb-num font-semibold">{inr(o.total_paise)}</Td>
                      <Td><Badge tone={STATUS_TONE[o.status] ?? "slate"} dot>{STATUS_LABEL[o.status] ?? o.status}</Badge></Td>
                      <Td><Badge tone={o.payment_status === "PAID" ? "green" : o.payment_status === "FAILED" ? "red" : "amber"}>{o.payment_status}</Badge></Td>
                      <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDateTime(o.created_at)}</Td>
                      <Td><Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); openOrder(o.id); }}>Open</Button></Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>

          <Modal open={!!detailId} onClose={() => { setDetailId(null); setDetail(null); }} title={detail ? `Order ${detail.order_number}` : "Online order"} subtitle={detail ? `${CHANNEL_LABEL[detail.channel] ?? detail.channel}${detail.external_order_id && detail.channel !== "DIRECT" ? ` · ${detail.external_order_id}` : ""} · ${fmtDateTime(detail.created_at)}` : undefined} size="lg">
            {!detail && !detailError && <LoadingBlock />}
            {detailError && <ErrorBanner message={detailError} onRetry={() => detailId && openOrder(detailId)} />}
            {detail && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={STATUS_TONE[detail.status] ?? "slate"} dot>{STATUS_LABEL[detail.status] ?? detail.status}</Badge>
                  <Badge tone={detail.payment_status === "PAID" ? "green" : detail.payment_status === "FAILED" ? "red" : "amber"}>Payment: {detail.payment_status} ({detail.payment_method ?? "COD"})</Badge>
                  <Badge tone={detail.settlement_status === "SETTLED" ? "green" : "slate"}>Settlement: {detail.settlement_status}</Badge>
                  <Badge tone="slate">KOT: {detail.kot_status}</Badge>
                </div>
                {actionError && <InfoNote tone="warning">{actionError}</InfoNote>}
                {detail.cancel_reason && <InfoNote tone="warning">Cancelled: {detail.cancel_reason}</InfoNote>}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[10px] border border-line bg-canvas p-3 text-[13px]">
                    <p className="text-[11.5px] font-semibold text-muted">Customer</p>
                    <p className="mt-1 font-semibold text-ink-900">{detail.customer_name ?? "-"} · {detail.customer_phone ?? "-"}</p>
                    <p className="mt-1 text-ink-700">{detail.order_type === "DELIVERY" ? "Delivery" : "Pickup"}{detail.delivery_address ? ` · ${detail.delivery_address}` : ""}</p>
                    {detail.customer_instructions && <p className="mt-1 text-[12px] text-muted">Note: {detail.customer_instructions}</p>}
                    {detail.branch_name && <p className="mt-1 text-[12px] text-muted">Outlet: {detail.branch_name}</p>}
                  </div>
                  <div className="rounded-[10px] border border-line bg-canvas p-3 text-[13px]">
                    <p className="text-[11.5px] font-semibold text-muted">Kitchen / POS</p>
                    {detail.posOrder ? (
                      <>
                        <p className="mt-1 font-semibold text-ink-900">POS order <span className="kb-num">{detail.posOrder.order_number}</span> · {detail.posOrder.status}</p>
                        {(detail.posOrder.tickets ?? []).length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-[12px] text-ink-700">
                            {detail.posOrder.tickets.map((t: any) => <li key={t.id}>KOT {t.ticket_number ?? t.id.slice(0, 8)} · {t.status}{t.station_name ? ` · ${t.station_name}` : ""}</li>)}
                          </ul>
                        )}
                      </>
                    ) : <p className="mt-1 text-muted">No POS order is linked to this order yet.</p>}
                  </div>
                </div>

                <div>
                  <h3 className="text-[12px] font-semibold text-muted">Items</h3>
                  <ul className="mt-1 divide-y divide-line border-y border-line">
                    {(detail.items ?? []).map((it: any, i: number) => (
                      <li key={i} className="flex items-baseline justify-between gap-3 py-2 text-[13px]">
                        <span className="text-ink-800">{it.quantity} × {it.productName}{it.variantName ? ` (${it.variantName})` : ""}{(it.modifiers ?? []).length ? ` + ${it.modifiers.map((m: any) => m.name).join(", ")}` : ""}</span>
                        <span className="kb-num shrink-0 font-medium">{inr(it.lineTotalPaise)}</span>
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-2 space-y-1 text-[13px]">
                    <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="kb-num">{inr(detail.subtotal_paise)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Tax</dt><dd className="kb-num">{inr(detail.tax_paise)}</dd></div>
                    {detail.delivery_fee_paise > 0 && <div className="flex justify-between"><dt className="text-muted">Delivery fee</dt><dd className="kb-num">{inr(detail.delivery_fee_paise)}</dd></div>}
                    {detail.discount_paise > 0 && <div className="flex justify-between"><dt className="text-muted">Discount</dt><dd className="kb-num">−{inr(detail.discount_paise)}</dd></div>}
                    <div className="flex justify-between border-t border-line pt-1 text-base font-bold"><dt>Total</dt><dd className="kb-num">{inr(detail.total_paise)}</dd></div>
                  </dl>
                </div>

                {canManage && detail.status !== "CANCELLED" && detail.status !== "COMPLETED" && detail.status !== "FAILED" && (
                  <div className="rounded-[10px] border border-line p-3">
                    <h3 className="text-[12px] font-semibold text-muted">Actions</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {detail.status === "PENDING_ACCEPTANCE" && (
                        <Button size="sm" loading={actionBusy === "accept"} onClick={() => runAction("accept", `/api/online-orders/${detail.id}/accept`)} icon={<Check className="h-3.5 w-3.5" />}>Accept & send to kitchen</Button>
                      )}
                      {detail.status === "ACCEPTED" && (
                        <>
                          <Button size="sm" loading={actionBusy === "PREPARING"} onClick={() => runAction("PREPARING", `/api/online-orders/${detail.id}/status`, { status: "PREPARING" })}>Start preparing</Button>
                          <Button size="sm" variant="secondary" loading={actionBusy === "READY"} onClick={() => runAction("READY", `/api/online-orders/${detail.id}/status`, { status: "READY" })}>Mark ready</Button>
                        </>
                      )}
                      {detail.status === "PREPARING" && (
                        <Button size="sm" loading={actionBusy === "READY"} onClick={() => runAction("READY", `/api/online-orders/${detail.id}/status`, { status: "READY" })}>Mark ready</Button>
                      )}
                      {detail.status === "READY" && (
                        <Button size="sm" loading={actionBusy === "COMPLETED"} onClick={() => runAction("COMPLETED", `/api/online-orders/${detail.id}/status`, { status: "COMPLETED" })}>Mark completed</Button>
                      )}
                      {detail.payment_status !== "PAID" && (
                        <Button size="sm" variant="secondary" loading={actionBusy === "pay"} onClick={() => runAction("pay", `/api/online-orders/${detail.id}/payment`, { paymentMethod: detail.payment_method || "CASH" })} icon={<CircleDollarSign className="h-3.5 w-3.5" />}>Record payment</Button>
                      )}
                    </div>
                    {detail.status === "PENDING_ACCEPTANCE" && (
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <Input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Reason for rejecting (shared with customer)" className="flex-1" />
                        <Button size="sm" variant="danger" loading={actionBusy === "reject"} disabled={!rejectReason.trim()} onClick={() => runAction("reject", `/api/online-orders/${detail.id}/reject`, { reason: rejectReason.trim() })} icon={<X className="h-3.5 w-3.5" />}>Reject order</Button>
                      </div>
                    )}
                  </div>
                )}
                {canManage && detail.status === "COMPLETED" && detail.settlement_status !== "SETTLED" && (
                  <div className="flex flex-col gap-2 rounded-[10px] border border-line p-3 sm:flex-row sm:items-center">
                    <Input value={settlementRef} onChange={(e) => setSettlementRef(e.target.value)} placeholder="Settlement reference (UTR / payout ID)" className="flex-1" />
                    <Button size="sm" loading={actionBusy === "settle"} disabled={!settlementRef.trim()} onClick={() => runAction("settle", `/api/online-orders/${detail.id}/settlement`, { reference: settlementRef.trim() })}>Mark settled</Button>
                  </div>
                )}
                {(detail.events ?? []).length > 0 && (
                  <div>
                    <h3 className="text-[12px] font-semibold text-muted">Channel events</h3>
                    <ul className="mt-1 space-y-1 text-[12px] text-ink-700">
                      {detail.events.map((ev: any) => <li key={ev.id}>{fmtDateTime(ev.received_at)} · {ev.channel} {ev.event_type} · <span className="font-semibold">{ev.status}</span>{ev.error ? ` — ${ev.error}` : ""}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Modal>
        </>
      )}

      {/* ================= CHANNELS ================= */}
      {tab === "channels" && (
        <>
          {channelsError && <div className="mb-3"><ErrorBanner message={channelsError} onRetry={loadChannels} /></div>}
          {channelsMsg && <div className="mb-3"><InfoNote tone="success">{channelsMsg}</InfoNote></div>}
          {!channels && !channelsError && <LoadingBlock />}
          {channels && (
            <div className="space-y-4">
              {publicUrl && (
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold text-ink-900">Your online ordering link</p>
                    <p className="font-mono text-[12px] text-muted">{publicUrl}</p>
                  </div>
                  <a href={publicUrl} target="_blank" rel="noreferrer"><Button variant="secondary" size="sm" icon={<ExternalLink className="h-3.5 w-3.5" />}>Open ordering page</Button></a>
                </Card>
              )}
              {channels.map((c: any) => (
                <Card key={c.channel} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-ink-900">{c.label}</h2>
                        <Badge tone={c.status === "CONNECTED" ? "green" : c.status === "PENDING_APPROVAL" ? "amber" : "slate"} dot>{c.status.replace(/_/g, " ").toLowerCase()}</Badge>
                        <Badge tone="slate">Official API only</Badge>
                      </div>
                      <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">{c.approvalNote}</p>
                    </div>
                    {c.channel === "DIRECT" ? <Globe className="h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" /> : <Settings2 className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />}
                  </div>
                  {c.blocker && c.status !== "CONNECTED" && <div className="mt-3"><InfoNote tone="warning">{c.blocker}</InfoNote></div>}
                  {c.channel !== "DIRECT" && (
                    <p className="mt-2 text-[12px] text-muted">
                      Feature flag: <span className="font-semibold text-ink-700">{c.featureEnabled ? "enabled" : "disabled"}</span> ({c.featureSource}) · Partner credentials: <span className="font-semibold text-ink-700">{c.credentialsConfigured ? "configured" : "not configured"}</span>
                      {c.credentialsMissing?.length ? ` (missing ${c.credentialsMissing.join(", ")})` : ""}
                    </p>
                  )}

                  {c.channel === "DIRECT" && directForm && (
                    <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-2.5">
                        <Toggle checked={directForm.enabled} disabled={!canManage} onChange={(v) => setDirectForm({ ...directForm, enabled: v })} label="Enable direct ordering" hint="Publishes your ordering page to customers" />
                        <Toggle checked={directForm.acceptOrders} disabled={!canManage} onChange={(v) => setDirectForm({ ...directForm, acceptOrders: v })} label="Accepting orders" hint="Pause this when the kitchen is overloaded" />
                      </div>
                      <div className="flex flex-col gap-2.5">
                        <Toggle checked={directForm.deliveryEnabled} disabled={!canManage} onChange={(v) => setDirectForm({ ...directForm, deliveryEnabled: v })} label="Delivery" hint="Customers can enter a delivery address" />
                        <Toggle checked={directForm.pickupEnabled} disabled={!canManage} onChange={(v) => setDirectForm({ ...directForm, pickupEnabled: v })} label="Pickup" hint="Customers collect from the outlet" />
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-3">
                        <Field label="Delivery fee (₹)"><Input value={directForm.deliveryFeeRupees} disabled={!canManage} onChange={(e) => setDirectForm({ ...directForm, deliveryFeeRupees: e.target.value })} inputMode="decimal" /></Field>
                        <Field label="Minimum order (₹)"><Input value={directForm.minOrderRupees} disabled={!canManage} onChange={(e) => setDirectForm({ ...directForm, minOrderRupees: e.target.value })} inputMode="decimal" /></Field>
                        <Field label="Prep time (minutes)"><Input value={directForm.prepMinutes} disabled={!canManage} onChange={(e) => setDirectForm({ ...directForm, prepMinutes: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" /></Field>
                      </div>
                      {canManage && <div className="sm:col-span-2"><Button loading={channelsSaving === "DIRECT"} onClick={saveDirect}>Save direct ordering settings</Button></div>}
                    </div>
                  )}

                  {c.channel !== "DIRECT" && partnerForm[c.channel] && (
                    <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <Field label="Partner restaurant account ID" hint="Issued by the partner when they approve your restaurant">
                        <Input value={partnerForm[c.channel].externalAccountId} disabled={!canManage} onChange={(e) => setPartnerForm({ ...partnerForm, [c.channel]: { ...partnerForm[c.channel], externalAccountId: e.target.value } })} placeholder="e.g. SW-REST-12345" maxLength={100} />
                      </Field>
                      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                        <Toggle checked={partnerForm[c.channel].enabled} disabled={!canManage} onChange={(v) => setPartnerForm({ ...partnerForm, [c.channel]: { ...partnerForm[c.channel], enabled: v } })} label="Enabled" />
                        {canManage && <Button loading={channelsSaving === c.channel} onClick={() => savePartner(c.channel)}>Save {CHANNEL_LABEL[c.channel]}</Button>}
                      </div>
                    </div>
                  )}
                </Card>
              ))}
              <p className="text-[11.5px] leading-relaxed text-muted">KAROBIX connects only through official partner APIs. Swiggy, Zomato and ONDC stay in <strong>pending approval</strong> until the partner agreement, credentials and webhook secret are issued by the partner and set on the server. Partner dashboards are never scraped or automated.</p>
            </div>
          )}
        </>
      )}

      {/* ================= MAPPING ================= */}
      {tab === "mapping" && (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end gap-3 p-4">
            <Field label="Partner channel" className="w-full sm:w-56">
              <Select value={mapChannel} onChange={(e) => setMapChannel(e.target.value)}>
                {PARTNER_CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
              </Select>
            </Field>
            <p className="max-w-xl pb-2 text-[12px] leading-relaxed text-muted">Map each outlet and menu item to the IDs in your approved partner account. Direct ordering uses your KAROBIX menu automatically — no mapping is needed.</p>
          </Card>
          {menuError && <ErrorBanner message={menuError} onRetry={loadMapping} />}
          {menuMsg && <InfoNote tone="success">{menuMsg}</InfoNote>}

          <Card>
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><MapPin className="h-4 w-4 text-muted" /> Outlet mapping</h2>
              <p className="mt-0.5 text-[12px] text-muted">Partner orders are routed to the KAROBIX outlet mapped to the partner outlet ID.</p>
            </div>
            <div className="p-4 sm:p-5">
              {outletRows.length === 0 ? (
                <p className="text-[13px] text-muted">No {CHANNEL_LABEL[mapChannel]} outlets are mapped yet.</p>
              ) : (
                <TableWrap>
                  <thead className="bg-canvas"><tr><Th>Outlet</Th><Th>Partner outlet ID</Th><Th>Status</Th><Th /></tr></thead>
                  <tbody className="divide-y divide-line">
                    {outletRows.map((m) => (
                      <tr key={m.id}>
                        <Td>{m.branch_name} <span className="font-mono text-[11px] text-muted">{m.branch_code}</span></Td>
                        <Td className="font-mono text-[12px]">{m.external_outlet_id}</Td>
                        <Td><Badge tone={m.is_active ? "green" : "slate"}>{m.is_active ? "Active" : "Inactive"}</Badge></Td>
                        <Td className="text-right">{canManage && <Button size="sm" variant="ghost" loading={mapBusy === m.id} onClick={() => removeOutletMapping(m.id)}>Remove</Button>}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
              {canManage && (
                <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                  <Field label="KAROBIX outlet">
                    <Select value={newOutlet.branchId} onChange={(e) => setNewOutlet({ ...newOutlet, branchId: e.target.value })}>
                      <option value="">Select outlet</option>
                      {(me?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                    </Select>
                  </Field>
                  <Field label="Partner outlet ID"><Input value={newOutlet.externalOutletId} onChange={(e) => setNewOutlet({ ...newOutlet, externalOutletId: e.target.value })} placeholder="e.g. SW-OUT-001" maxLength={100} /></Field>
                  <Button loading={mapBusy === "outlet"} onClick={addOutletMapping}>Map outlet</Button>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><UtensilsCrossed className="h-4 w-4 text-muted" /> Menu mapping · {CHANNEL_LABEL[mapChannel]}</h2>
              <p className="mt-0.5 text-[12px] text-muted">Match menu items to the partner's item IDs. A channel price overrides the normal menu price for that partner only.</p>
            </div>
            {!menuData && !menuError && <LoadingBlock />}
            {menuData && (
              <TableWrap>
                <thead className="bg-canvas"><tr><Th>Menu item</Th><Th>Menu price</Th><Th>Partner item ID</Th><Th>Channel price (₹)</Th><Th>Available</Th><Th /></tr></thead>
                <tbody className="divide-y divide-line">
                  {(menuData.products ?? []).map((p: any) => {
                    const m = (p.mappings ?? []).find((x: any) => !x.variantId);
                    const edit = menuEdits[p.id] ?? { externalItemId: "", priceRupees: "" };
                    return (
                      <tr key={p.id}>
                        <Td><span className="font-medium text-ink-900">{p.name}</span><p className="text-[11.5px] text-muted">{p.categoryName}</p></Td>
                        <Td className="kb-num">{inr(p.pricePaise)}</Td>
                        <Td><Input value={edit.externalItemId} disabled={!canManage} onChange={(e) => setMenuEdits({ ...menuEdits, [p.id]: { ...edit, externalItemId: e.target.value } })} placeholder="Partner item ID" className="min-w-[140px]" /></Td>
                        <Td><Input value={edit.priceRupees} disabled={!canManage} onChange={(e) => setMenuEdits({ ...menuEdits, [p.id]: { ...edit, priceRupees: e.target.value } })} placeholder={paiseToRupees(p.pricePaise)} inputMode="decimal" className="w-24" /></Td>
                        <Td>{m ? <Toggle checked={!!m.isAvailable} disabled={!canManage || mapBusy === m.id} onChange={(v) => toggleAvailability(m.id, v)} /> : <span className="text-[12px] text-muted">Not mapped</span>}</Td>
                        <Td>
                          {canManage && (
                            <div className="flex justify-end gap-1">
                              <Button size="sm" loading={mapBusy === p.id} onClick={() => saveMenuRow(p.id)}>Save</Button>
                              {m && <Button size="sm" variant="ghost" onClick={() => removeMapping(m.id)}>Remove</Button>}
                            </div>
                          )}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            )}
          </Card>
        </div>
      )}

      {/* ================= WEBHOOKS & SETTLEMENTS ================= */}
      {tab === "webhooks" && (
        <div className="space-y-4">
          {hooksError && <ErrorBanner message={hooksError} onRetry={loadHooks} />}
          {hooksMsg && <InfoNote tone="success">{hooksMsg}</InfoNote>}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Bell className="h-4 w-4 text-muted" /> Partner webhook events</h2>
                <p className="mt-0.5 text-[12px] text-muted">Signed partner events only. Duplicate events are ignored; failed events can be retried after fixing the mapping.</p>
              </div>
              <SegmentedPills options={[{ id: "ALL", label: "All" }, { id: "PROCESSED", label: "Processed" }, { id: "FAILED", label: "Failed" }]} value={eventFilter} onChange={setEventFilter} />
            </div>
            {events.length === 0 ? (
              <EmptyState icon={<Inbox className="h-5 w-5" />} title="No partner webhook events" description="Events appear here after an approved partner sends orders to your signed webhook endpoint." />
            ) : (
              <TableWrap>
                <thead className="bg-canvas"><tr><Th>Received</Th><Th>Channel</Th><Th>Event</Th><Th>Event ID</Th><Th>Attempts</Th><Th>Status</Th><Th /></tr></thead>
                <tbody className="divide-y divide-line">
                  {events.map((ev: any) => (
                    <tr key={ev.id}>
                      <Td className="whitespace-nowrap text-[12px] text-muted">{fmtDateTime(ev.received_at)}</Td>
                      <Td><Badge tone="violet">{CHANNEL_LABEL[ev.channel] ?? ev.channel}</Badge></Td>
                      <Td>{ev.event_type}{ev.error && <p className="max-w-sm text-[11.5px] text-red-700">{ev.error}</p>}</Td>
                      <Td className="font-mono text-[11.5px]">{ev.event_id}</Td>
                      <Td className="kb-num">{ev.attempts}</Td>
                      <Td><Badge tone={ev.status === "PROCESSED" ? "green" : ev.status === "FAILED" ? "red" : "amber"} dot>{ev.status}</Badge></Td>
                      <Td className="text-right">{ev.status === "FAILED" && canManage && <Button size="sm" variant="secondary" loading={hooksBusy === ev.id} onClick={() => retryEvent(ev.id)} icon={<RotateCcw className="h-3.5 w-3.5" />}>Retry</Button>}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>

          <Card>
            <div className="border-b border-line px-4 py-3 sm:px-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900"><CircleDollarSign className="h-4 w-4 text-muted" /> Channel settlements</h2>
              <p className="mt-0.5 text-[12px] text-muted">Record payout statements from partners and reconcile them with online orders.</p>
            </div>
            <div className="p-4 sm:p-5">
              {settlements.length === 0 ? (
                <p className="text-[13px] text-muted">No settlement statements recorded yet.</p>
              ) : (
                <TableWrap>
                  <thead className="bg-canvas"><tr><Th>Period</Th><Th>Channel</Th><Th>Gross</Th><Th>Commission</Th><Th>Net</Th><Th>Status</Th><Th>Reference</Th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {settlements.map((s: any) => (
                      <tr key={s.id}>
                        <Td className="whitespace-nowrap text-[12.5px]">{s.period_start} → {s.period_end}</Td>
                        <Td><Badge tone={s.channel === "DIRECT" ? "teal" : "violet"}>{CHANNEL_LABEL[s.channel] ?? s.channel}</Badge></Td>
                        <Td className="kb-num">{inr(s.gross_paise)}</Td>
                        <Td className="kb-num">{inr(s.commission_paise)}</Td>
                        <Td className="kb-num font-semibold">{inr(s.net_paise)}</Td>
                        <Td><Badge tone={s.status === "SETTLED" ? "green" : "amber"}>{s.status}</Badge></Td>
                        <Td className="font-mono text-[11.5px]">{s.reference ?? "-"}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
              {canManage && (
                <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
                  <Field label="Channel"><Select value={settleForm.channel} onChange={(e) => setSettleForm({ ...settleForm, channel: e.target.value })}>{CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}</Select></Field>
                  <Field label="Period from"><Input type="date" value={settleForm.periodStart} onChange={(e) => setSettleForm({ ...settleForm, periodStart: e.target.value })} /></Field>
                  <Field label="Period to"><Input type="date" value={settleForm.periodEnd} onChange={(e) => setSettleForm({ ...settleForm, periodEnd: e.target.value })} /></Field>
                  <Field label="Gross (₹)"><Input value={settleForm.grossRupees} onChange={(e) => setSettleForm({ ...settleForm, grossRupees: e.target.value })} inputMode="decimal" /></Field>
                  <Field label="Commission (₹)"><Input value={settleForm.commissionRupees} onChange={(e) => setSettleForm({ ...settleForm, commissionRupees: e.target.value })} inputMode="decimal" /></Field>
                  <Field label="Reference"><Input value={settleForm.reference} onChange={(e) => setSettleForm({ ...settleForm, reference: e.target.value })} maxLength={80} /></Field>
                  <div className="sm:col-span-3 lg:col-span-6"><Button loading={hooksBusy === "settlement"} onClick={submitSettlement}>Record settlement statement</Button></div>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

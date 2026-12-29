import { all, get, run, tx } from "../db";
import { serviceModesFromJson } from "./provisioning";
import { logAudit, logBusinessEvent, notify } from "../lib/audit";
import { computeLineTax } from "../lib/tax";
import { bpsOf, fail, now, optStr, round3, safeJson, uid } from "../lib/util";
import { nextNumber } from "./numbering";

export interface Actor {
  tenantId: string;
  branchId: string | null;
  userId: string;
  userName: string;
  employeeId?: string | null;
  correlationId?: string | null;
}

export interface OrderItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
  modifierIds?: string[];
  notes?: string | null;
  /** Internal-only: channel-specific unit price set by the online ordering service. Never accepted from public APIs. */
  overrideUnitPricePaise?: number | null;
}

export interface CreateOrderInput {
  branchId?: string | null;
  tableId?: string | null;
  orderType?: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  guestCount?: number | null;
  customerId?: string | null;
  notes?: string | null;
  items: OrderItemInput[];
  clientUuid?: string | null;
  source?: string;
}

interface BuiltItem {
  productId: string;
  productName: string;
  variantId: string | null;
  variantName: string | null;
  stationId: string | null;
  quantity: number;
  unitPricePaise: number;
  modifiers: { id: string; name: string; pricePaise: number }[];
  modifierTotalPaise: number;
  notes: string | null;
  taxRateBps: number;
  taxPaise: number;
  lineTotalPaise: number;
}

async function buildItems(tenantId: string, inputs: OrderItemInput[], branchId: string): Promise<BuiltItem[]> {
  if (!Array.isArray(inputs) || inputs.length === 0) fail(400, "Add at least one item to the order", "VALIDATION");
  if (inputs.length > 100) fail(400, "Too many items in one order", "VALIDATION");
  const profile = await get<{ tax_inclusive: number }>(`SELECT tax_inclusive FROM business_profiles WHERE tenant_id = ?`, tenantId);
  const taxInclusive = !!profile?.tax_inclusive;
  const built: BuiltItem[] = [];
  for (const raw of inputs) {
    const productId = String(raw?.productId ?? "");
    const product = await get<any>(`SELECT * FROM products WHERE id = ? AND tenant_id = ?`, productId, tenantId);
    if (!product) fail(404, "A menu item in this order no longer exists", "PRODUCT_NOT_FOUND");
    if (product.branch_id && product.branch_id !== branchId) fail(409, `${product.name} is not available in this branch`, "PRODUCT_UNAVAILABLE");
    if (!product.is_available) fail(409, `${product.name} is currently unavailable`, "PRODUCT_UNAVAILABLE");
    const quantity = Number(raw.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) fail(400, `Invalid quantity for ${product.name}`, "VALIDATION");

    let unitPrice = product.price_paise;
    let variantId: string | null = null;
    let variantName: string | null = null;
    if (raw.variantId) {
      const variant = await get<any>(
        `SELECT * FROM product_variants WHERE id = ? AND product_id = ?`,
        raw.variantId,
        product.id,
      );
      if (!variant) fail(400, `Invalid variant for ${product.name}`, "VALIDATION");
      if (!variant.is_available) fail(409, `${product.name} (${variant.name}) is unavailable`, "PRODUCT_UNAVAILABLE");
      unitPrice = variant.price_paise;
      variantId = variant.id;
      variantName = variant.name;
    }
    // Internal-only channel pricing override. Public order routes strip this field before calling createOrder.
    if (typeof raw.overrideUnitPricePaise === "number" && Number.isInteger(raw.overrideUnitPricePaise) && raw.overrideUnitPricePaise >= 0 && raw.overrideUnitPricePaise <= 10_000_000) {
      unitPrice = raw.overrideUnitPricePaise;
    }
    const modifierIds = Array.isArray(raw.modifierIds) ? [...new Set(raw.modifierIds.map(String))] : [];
    const modifiers: BuiltItem["modifiers"] = [];
    if (modifierIds.length) {
      const placeholders = modifierIds.map(() => "?").join(",");
      const found = await all<any>(
        `SELECT id, name, price_paise FROM product_modifiers WHERE product_id = ? AND id IN (${placeholders})`,
        product.id,
        ...modifierIds,
      );
      if (found.length !== modifierIds.length) fail(400, `Invalid add-on for ${product.name}`, "VALIDATION");
      for (const m of found) modifiers.push({ id: m.id, name: m.name, pricePaise: m.price_paise });
    }
    const modifierTotal = modifiers.reduce((s, m) => s + m.pricePaise, 0);
    const lineBase = (unitPrice + modifierTotal) * quantity;
    const taxCalc = computeLineTax(lineBase, product.tax_rate_bps, taxInclusive);
    const notes = raw.notes ? String(raw.notes).trim().slice(0, 240) : null;
    built.push({
      productId: product.id,
      productName: product.name,
      variantId,
      variantName,
      stationId: product.station_id ?? null,
      quantity,
      unitPricePaise: unitPrice,
      modifiers,
      modifierTotalPaise: modifierTotal,
      notes: notes || null,
      taxRateBps: product.tax_rate_bps,
      taxPaise: taxCalc.taxPaise,
      lineTotalPaise: taxCalc.taxablePaise,
    });
  }
  return built;
}

/** Create kitchen tickets for a set of order items, grouped by kitchen station. */
async function createTicketsForItems(
  tenantId: string,
  branchId: string,
  orderId: string,
  built: { itemId: string; item: BuiltItem; roundNo: number }[],
  ticketType: "NEW" | "ADDITION" | "MODIFICATION",
): Promise<void> {
  const stations = await all<any>(`SELECT id, name FROM kitchen_stations WHERE tenant_id = ? AND is_active = 1 ORDER BY sort_order`, tenantId);
  const fallback = stations[0] ?? null;
  const groups = new Map<string, { stationId: string | null; stationName: string; items: typeof built }>();
  for (const b of built) {
    let stationId = b.item.stationId;
    if (!stationId) {
      const map = await get<{ station_id: string }>(
        `SELECT station_id FROM product_station_mappings WHERE product_id = ? LIMIT 1`,
        b.item.productId,
      );
      stationId = map?.station_id ?? fallback?.id ?? null;
    }
    const station = stations.find((s) => s.id === stationId) ?? fallback;
    const key = station?.id ?? "none";
    if (!groups.has(key)) {
      groups.set(key, { stationId: station?.id ?? null, stationName: station?.name ?? "Kitchen", items: [] });
    }
    groups.get(key)!.items.push(b);
  }
  for (const g of groups.values()) {
    const ticketId = uid();
    const ticketNumber = await nextNumber(tenantId, "kitchen_tickets", "ticket_number", "KOT-");
    const kotNo = Number(/(\d+)$/.exec(ticketNumber)?.[1] ?? 1);
    await run(
      `INSERT INTO kitchen_tickets (id, tenant_id, branch_id, order_id, station_id, station_name, ticket_number, kot_no, round_no, status, ticket_type, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      ticketId,
      tenantId,
      branchId,
      orderId,
      g.stationId,
      g.stationName,
      ticketNumber,
      kotNo,
      g.items[0].roundNo,
      "NEW",
      ticketType,
      now(),
    );
    for (const b of g.items) {
      await run(
        `INSERT INTO kitchen_ticket_items (id, ticket_id, order_item_id, name, variant_name, quantity, notes, modifiers_json)
         VALUES (?,?,?,?,?,?,?,?)`,
        uid(),
        ticketId,
        b.itemId,
        b.item.productName,
        b.item.variantName,
        b.item.quantity,
        b.item.notes,
        JSON.stringify(b.item.modifiers.map((m) => m.name)),
      );
    }
  }
}

async function insertOrderItems(
  order: any,
  built: BuiltItem[],
  roundNo: number,
): Promise<{ itemId: string; item: BuiltItem; roundNo: number }[]> {
  const created: { itemId: string; item: BuiltItem; roundNo: number }[] = [];
  for (const b of built) {
    const itemId = uid();
    await run(
      `INSERT INTO order_items (id, order_id, tenant_id, branch_id, product_id, product_name, variant_id, variant_name, station_id, quantity, unit_price_paise, modifiers_json, modifier_total_paise, notes, tax_rate_bps, tax_paise, line_total_paise, status, round_no, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      itemId,
      order.id,
      order.tenant_id,
      order.branch_id,
      b.productId,
      b.productName,
      b.variantId,
      b.variantName,
      b.stationId,
      b.quantity,
      b.unitPricePaise,
      JSON.stringify(b.modifiers),
      b.modifierTotalPaise,
      b.notes,
      b.taxRateBps,
      b.taxPaise,
      b.lineTotalPaise,
      "NEW",
      roundNo,
      now(),
    );
    created.push({ itemId, item: b, roundNo });
  }
  return created;
}

/** Recalculate stored order totals from its non-cancelled items. */
export async function recalcOrderTotals(orderId: string): Promise<void> {
  const order = await get<any>(`SELECT * FROM orders WHERE id = ?`, orderId);
  if (!order) return;
  const sums = (await get<{ sub: number; tax: number }>(
    `SELECT COALESCE(SUM(line_total_paise),0) AS sub, COALESCE(SUM(tax_paise),0) AS tax
       FROM order_items WHERE order_id = ? AND status != 'CANCELLED'`,
    orderId,
  ))!;
  const profile = await get<any>(`SELECT service_charge_enabled, service_charge_bps FROM business_profiles WHERE tenant_id = ?`, order.tenant_id);
  const sub = sums.sub;
  const disc = order.discount_paise ?? 0;
  const service =
    order.order_type === "DINE_IN" && profile?.service_charge_enabled ? bpsOf(sub - disc, profile.service_charge_bps) : 0;
  const total = sub - disc + sums.tax + service;
  await run(
    `UPDATE orders SET subtotal_paise = ?, tax_paise = ?, service_charge_paise = ?, total_paise = ?, updated_at = ? WHERE id = ?`,
    sub,
    sums.tax,
    service,
    total,
    now(),
    orderId,
  );
}

export async function getOrderDetail(tenantId: string, orderId: string): Promise<any | null> {
  const order = await get<any>(
    `SELECT o.*, t.table_number, b.name AS branch_name, b.code AS branch_code
       FROM orders o
       LEFT JOIN tables t ON t.id = o.table_id
       LEFT JOIN branches b ON b.id = o.branch_id
      WHERE o.id = ? AND o.tenant_id = ?`,
    orderId,
    tenantId,
  );
  if (!order) return null;
  const items = (await all<any>(`SELECT * FROM order_items WHERE order_id = ? ORDER BY created_at, rowid`, orderId)).map((i) => ({
    ...i,
    modifiers: safeJson(i.modifiers_json, []),
  }));
  const tickets = await Promise.all((await all<any>(`SELECT * FROM kitchen_tickets WHERE order_id = ? ORDER BY kot_no`, orderId)).map(async (t) => ({
    ...t,
    items: (await all<any>(`SELECT * FROM kitchen_ticket_items WHERE ticket_id = ?`, t.id)).map((ti) => ({
      ...ti,
      modifiers: safeJson(ti.modifiers_json, []),
    })),
  })));
  const history = await all<any>(`SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at, rowid`, orderId);
  const invoice = await get<any>(
    `SELECT id, invoice_number, status, total_paise, paid_paise, refunded_paise FROM invoices WHERE order_id = ? AND tenant_id = ? AND status != 'CANCELLED' ORDER BY created_at DESC LIMIT 1`,
    orderId,
    tenantId,
  );
  return { ...order, items, tickets, history, invoice: invoice ?? null };
}

/** Create an order with its first round of items and kitchen tickets. Idempotent on clientUuid. */
export async function createOrder(actor: Actor, input: CreateOrderInput): Promise<{ order: any; duplicate: boolean; created: boolean }> {
  return await tx(async () => {
    const tenantId = actor.tenantId;
    const branchId = String(input.branchId ?? actor.branchId ?? "");
    const branch = await get<any>(`SELECT * FROM branches WHERE id = ? AND tenant_id = ? AND is_active = 1`, branchId, tenantId);
    if (!branch) fail(400, "Select a valid branch", "BRANCH_REQUIRED");
    const modeProfile = await get<any>(`SELECT service_modes_json FROM business_profiles WHERE tenant_id = ?`, tenantId);
    const serviceModes = serviceModesFromJson(modeProfile?.service_modes_json);
    // 1. Idempotency: same client UUID returns the original order only to the same creator and branch.
    if (input.clientUuid) {
      const existing = await get<any>(`SELECT id, branch_id, created_by FROM orders WHERE tenant_id = ? AND client_uuid = ?`, tenantId, input.clientUuid);
      if (existing) {
        if (existing.branch_id !== branchId || existing.created_by !== actor.userId) {
          fail(409, "This clientUuid was already used for another order", "IDEMPOTENCY_CONFLICT");
        }
        return { order: await getOrderDetail(tenantId, existing.id), duplicate: true, created: false };
      }
    }

    const orderType = input.orderType && ["DINE_IN", "TAKEAWAY", "DELIVERY"].includes(input.orderType) ? input.orderType : "DINE_IN";
    let tableId: string | null = null;
    if (input.tableId) {
      if (!serviceModes.includes("TABLE")) fail(403, "Table service is turned off for this restaurant. Create a counter order instead.", "SERVICE_MODE_DISABLED");
      const table = await get<any>(`SELECT * FROM tables WHERE id = ? AND tenant_id = ? AND branch_id = ? AND is_active = 1`, input.tableId, tenantId, branchId);
      if (!table) fail(404, "Table not found in this branch", "TABLE_NOT_FOUND");
      tableId = table.id;
      const open = await get<any>(
        `SELECT id, order_number FROM orders WHERE tenant_id = ? AND table_id = ? AND status IN ('OPEN','BILL_REQUESTED') LIMIT 1`,
        tenantId,
        tableId,
      );
      if (open) {
        fail(409, `Table ${table.table_number} already has an open order (${open.order_number})`, "TABLE_OCCUPIED", {
          orderId: open.id,
          orderNumber: open.order_number,
        });
      }
    }
    if (!tableId && !serviceModes.includes("COUNTER")) fail(403, "Counter orders are turned off for this restaurant. Use table service instead.", "SERVICE_MODE_DISABLED");
    if (orderType === "DINE_IN" && !tableId && serviceModes.includes("TABLE")) fail(400, "Select a table for a dine-in order", "VALIDATION");

    let customerId: string | null = null;
    if (input.customerId) {
      const cust = await get<any>(`SELECT id FROM customers WHERE id = ? AND tenant_id = ?`, input.customerId, tenantId);
      if (!cust) fail(404, "Customer not found", "NOT_FOUND");
      customerId = cust.id;
    }

    const built = await buildItems(tenantId, input.items ?? [], branchId);
    const orderId = uid();
    const orderNumber = await nextNumber(tenantId, "orders", "order_number", `ORD-${branch.code.toUpperCase()}-`);
    const ts = now();
    await run(
      `INSERT INTO orders (id, tenant_id, branch_id, order_number, table_id, waiter_id, waiter_name, customer_id, order_type, status, guest_count, notes, client_uuid, source, created_by, created_at, updated_at, round_count)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      orderId,
      tenantId,
      branchId,
      orderNumber,
      tableId,
      actor.employeeId ?? null,
      actor.userName,
      customerId,
      orderType,
      "OPEN",
      input.guestCount ?? null,
      optStr(input, "notes"),
      input.clientUuid ?? null,
      input.source ?? "WAITER",
      actor.userId,
      ts,
      ts,
      1,
    );
    const order = await get<any>(`SELECT * FROM orders WHERE id = ?`, orderId);
    const createdItems = await insertOrderItems(order, built, 1);
    await createTicketsForItems(tenantId, branchId, orderId, createdItems, "NEW");
    await recalcOrderTotals(orderId);
    await run(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`,
      uid(),
      orderId,
      "OPEN",
      "Order created and sent to kitchen",
      actor.userName,
      ts,
    );
    await logAudit({
      tenantId,
      branchId,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "ORDER_SUBMITTED",
      entityType: "order",
      entityId: orderId,
      metadata: { orderNumber, itemCount: built.length, tableId, orderType, source: input.source ?? "WAITER", clientUuid: input.clientUuid ?? null },
      correlationId: actor.correlationId,
    });
    await logBusinessEvent(tenantId, branchId, "ORDER_CREATED", "order", orderId, { orderNumber, totalCount: built.length }, actor.correlationId);
    return { order: await getOrderDetail(tenantId, orderId), duplicate: false, created: true };
  });
}

/** Add another round of items to an existing open order; creates ADDITION tickets. */
export async function addRound(actor: Actor, orderId: string, inputs: OrderItemInput[]): Promise<any> {
  return await tx(async () => {
    const order = await get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, orderId, actor.tenantId);
    if (!order) fail(404, "Order not found", "NOT_FOUND");
    if (order.status === "BILL_REQUESTED") fail(409, "The bill for this order has already been requested", "INVALID_STATE");
    if (order.status !== "OPEN") fail(409, `Cannot add items to an order that is ${order.status}`, "INVALID_STATE");
    const built = await buildItems(actor.tenantId, inputs, order.branch_id);
    const roundNo = (order.round_count ?? 0) + 1;
    const createdItems = await insertOrderItems(order, built, roundNo);
    await createTicketsForItems(actor.tenantId, order.branch_id, order.id, createdItems, roundNo > 1 ? "ADDITION" : "NEW");
    await run(`UPDATE orders SET round_count = ?, updated_at = ? WHERE id = ?`, roundNo, now(), orderId);
    await recalcOrderTotals(orderId);
    await run(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`,
      uid(),
      orderId,
      order.status,
      `Round ${roundNo} added (${built.length} items)`,
      actor.userName,
      now(),
    );
    await logAudit({
      tenantId: actor.tenantId,
      branchId: order.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "KOT_ADDITION",
      entityType: "order",
      entityId: orderId,
      metadata: { roundNo, itemCount: built.length },
      correlationId: actor.correlationId,
    });
    return await getOrderDetail(actor.tenantId, orderId);
  });
}

/** Cancel a single order item and raise a MODIFICATION ticket so the kitchen stops it. */
export async function cancelOrderItem(actor: Actor, orderId: string, itemId: string, reason: string): Promise<any> {
  return await tx(async () => {
    const order = await get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, orderId, actor.tenantId);
    if (!order) fail(404, "Order not found", "NOT_FOUND");
    if (!["OPEN", "BILL_REQUESTED"].includes(order.status)) fail(409, `Cannot modify an order that is ${order.status}`, "INVALID_STATE");
    const item = await get<any>(`SELECT * FROM order_items WHERE id = ? AND order_id = ?`, itemId, orderId);
    if (!item) fail(404, "Order item not found", "NOT_FOUND");
    if (item.status === "CANCELLED") fail(409, "Item is already cancelled", "INVALID_STATE");
    if (item.status === "SERVED") fail(409, "Served items cannot be cancelled", "INVALID_STATE");
    await run(`UPDATE order_items SET status = 'CANCELLED' WHERE id = ?`, itemId);
    // Modification ticket
    const station = item.station_id ? await get<any>(`SELECT id, name FROM kitchen_stations WHERE id = ?`, item.station_id) : null;
    const ticketNumber = await nextNumber(actor.tenantId, "kitchen_tickets", "ticket_number", "KOT-");
    const kotNo = Number(/(\d+)$/.exec(ticketNumber)?.[1] ?? 1);
    const ticketId = uid();
    await run(
      `INSERT INTO kitchen_tickets (id, tenant_id, branch_id, order_id, station_id, station_name, ticket_number, kot_no, round_no, status, ticket_type, notes, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ticketId,
      actor.tenantId,
      order.branch_id,
      orderId,
      station?.id ?? null,
      station?.name ?? "Kitchen",
      ticketNumber,
      kotNo,
      item.round_no,
      "NEW",
      "MODIFICATION",
      `Cancel item: ${item.product_name} x${item.quantity} - ${reason}`,
      now(),
    );
    await run(
      `INSERT INTO kitchen_ticket_items (id, ticket_id, order_item_id, name, variant_name, quantity, notes, modifiers_json) VALUES (?,?,?,?,?,?,?,?)`,
      uid(),
      ticketId,
      item.id,
      `CANCELLED - ${item.product_name}`,
      item.variant_name,
      item.quantity,
      reason,
      item.modifiers_json,
    );
    await recalcOrderTotals(orderId);
    await run(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`,
      uid(),
      orderId,
      order.status,
      `Item cancelled: ${item.product_name} x${item.quantity} - ${reason}`,
      actor.userName,
      now(),
    );
    await logAudit({
      tenantId: actor.tenantId,
      branchId: order.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "KOT_MODIFIED",
      entityType: "order",
      entityId: orderId,
      metadata: { itemId, productName: item.product_name, quantity: item.quantity, reason },
      correlationId: actor.correlationId,
    });
    return await getOrderDetail(actor.tenantId, orderId);
  });
}

/** Waiter/cashier asks the cashier to prepare the bill. */
export async function requestBill(actor: Actor, orderId: string): Promise<any> {
  return await tx(async () => {
    const order = await get<any>(
      `SELECT o.*, t.table_number FROM orders o LEFT JOIN tables t ON t.id = o.table_id WHERE o.id = ? AND o.tenant_id = ?`,
      orderId,
      actor.tenantId,
    );
    if (!order) fail(404, "Order not found", "NOT_FOUND");
    if (order.status === "BILL_REQUESTED") return await getOrderDetail(actor.tenantId, orderId);
    if (order.status === "COMPLETED") fail(409, "The invoice for this order has already been generated", "INVOICE_EXISTS");
    if (order.status === "CANCELLED") fail(409, "This order is cancelled", "INVALID_STATE");
    const active = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM order_items WHERE order_id = ? AND status != 'CANCELLED'`, orderId))!.c;
    if (active === 0) fail(409, "Add at least one item before requesting the bill", "EMPTY_ORDER");
    const ts = now();
    await run(`UPDATE orders SET status = 'BILL_REQUESTED', bill_requested_at = ?, updated_at = ? WHERE id = ?`, ts, ts, orderId);
    await run(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`,
      uid(),
      orderId,
      "BILL_REQUESTED",
      "Bill requested",
      actor.userName,
      ts,
    );
    await notify(
      actor.tenantId,
      order.branch_id,
      `Bill requested · ${order.table_number ? `Table ${order.table_number}` : order.order_number}`,
      `${actor.userName} requested the bill for ${order.order_number}. Estimated total ${(order.total_paise / 100).toFixed(2)}.`,
      "warning",
      "order",
      orderId,
    );
    await logAudit({
      tenantId: actor.tenantId,
      branchId: order.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "BILL_REQUESTED",
      entityType: "order",
      entityId: orderId,
      metadata: { orderNumber: order.order_number, estimatedTotalPaise: order.total_paise },
      correlationId: actor.correlationId,
    });
    return await getOrderDetail(actor.tenantId, orderId);
  });
}

/** Cancel an order that has not been invoiced. Requires orders.manage (manager and above). */
export async function cancelOrder(actor: Actor, orderId: string, reason: string): Promise<any> {
  return await tx(async () => {
    const order = await get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, orderId, actor.tenantId);
    if (!order) fail(404, "Order not found", "NOT_FOUND");
    if (!["OPEN", "BILL_REQUESTED"].includes(order.status)) fail(409, `Order is already ${order.status}`, "INVALID_STATE");
    const inv = await get<any>(`SELECT id, invoice_number FROM invoices WHERE order_id = ? AND tenant_id = ? AND status != 'CANCELLED'`, orderId, actor.tenantId);
    if (inv) fail(409, `Invoice ${inv.invoice_number} exists. Cancel the invoice instead.`, "INVOICE_EXISTS", { invoiceId: inv.id });
    const ts = now();
    await run(`UPDATE kitchen_tickets SET status = 'CANCELLED' WHERE order_id = ? AND status NOT IN ('SERVED','CANCELLED')`, orderId);
    await run(`UPDATE order_items SET status = 'CANCELLED' WHERE order_id = ? AND status != 'CANCELLED'`, orderId);
    await run(`UPDATE orders SET status = 'CANCELLED', closed_at = ?, updated_at = ? WHERE id = ?`, ts, ts, orderId);
    await run(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`,
      uid(),
      orderId,
      "CANCELLED",
      `Order cancelled: ${reason}`,
      actor.userName,
      ts,
    );
    await logAudit({
      tenantId: actor.tenantId,
      branchId: order.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "ORDER_CANCELLED",
      entityType: "order",
      entityId: orderId,
      metadata: { orderNumber: order.order_number, reason, totalPaise: order.total_paise },
      correlationId: actor.correlationId,
    });
    await logBusinessEvent(actor.tenantId, order.branch_id, "ORDER_CANCELLED", "order", orderId, { reason }, actor.correlationId);
    return await getOrderDetail(actor.tenantId, orderId);
  });
}

export { round3 };

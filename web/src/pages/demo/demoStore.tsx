import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";
import {
  DEMO_STORAGE_KEY,
  RECIPES,
  computeBill,
  inr,
  lineTotal,
  makeInitialState,
  type AuditEntry,
  type DemoInvoice,
  type DemoState,
  type Ingredient,
  type KitchenTicket,
  type MenuItem,
  type Modifier,
  type OnboardingLead,
  type OrderLine,
  type PaymentMethod,
  type RoleId,
  type StockMovement,
  type TicketStatus,
} from "./demoData";

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}
function nowIso(): string {
  return new Date().toISOString();
}
function pad(value: number, width = 3): string {
  return String(value).padStart(width, "0");
}
function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function audit(state: DemoState, entry: Omit<AuditEntry, "id" | "at">): void {
  state.audit = [{ id: uid("au"), at: nowIso(), ...entry }, ...state.audit].slice(0, 200);
}

function addMovement(state: DemoState, mv: Omit<StockMovement, "id" | "at">): void {
  state.movements = [{ id: uid("mv"), at: nowIso(), ...mv }, ...state.movements].slice(0, 200);
}

export interface CartLineInput {
  productId: string;
  qty: number;
  modifiers: Modifier[];
  notes: string;
}

function linesFromCart(state: DemoState, cart: CartLineInput[]): OrderLine[] {
  const out: OrderLine[] = [];
  for (const c of cart) {
    const item = state.menu.find((m) => m.id === c.productId && m.available);
    if (!item || c.qty <= 0) continue;
    out.push({
      id: uid("line"),
      productId: item.id,
      name: item.name,
      category: item.category,
      station: item.station,
      hsn: item.hsn,
      qty: Math.min(50, Math.round(c.qty)),
      unitPricePaise: item.pricePaise,
      modifiers: c.modifiers,
      notes: c.notes.trim().slice(0, 140),
    });
  }
  return out;
}

function nextTicket(state: DemoState, orderId: string, type: KitchenTicket["ticketType"], lines: OrderLine[], notes: string): KitchenTicket {
  const kotNo = state.counters.kot++;
  return { id: uid("kt"), kotNo, orderId, ticketType: type, stationName: lines[0]?.station ?? "Main Kitchen", status: "NEW", lines, notes, createdAt: nowIso() };
}

export type DemoAction =
  | { type: "RESET" }
  | { type: "SEND_ORDER"; tableId: string | null; tableNumber: string | null; orderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY"; channel: "WAITER" | "COUNTER"; waiterName: string | null; cart: CartLineInput[]; notes: string; actor: string; actorRole: string; source?: string }
  | { type: "ADD_ORDER_LINES"; orderId: string; cart: CartLineInput[]; notes: string; actor: string; actorRole: string }
  | { type: "REMOVE_ORDER_LINE"; orderId: string; lineId: string; actor: string; actorRole: string }
  | { type: "ADVANCE_TICKET"; ticketId: string; actor: string; actorRole: string }
  | { type: "GENERATE_BILL"; orderId: string; discountPaise: number; discountReason: string; actor: string; actorRole: string }
  | { type: "RECORD_PAYMENT"; invoiceId: string; method: PaymentMethod; reference: string; amountPaise?: number; actor: string; actorRole: string }
  | { type: "RECORD_REFUND"; invoiceId: string; amountPaise: number; reason: string; method: PaymentMethod; actor: string; actorRole: string }
  | { type: "ADJUST_STOCK"; ingredientId: string; delta: number; reason: string; actor: string; actorRole: string }
  | { type: "ADD_SUPPLIER"; name: string; contact: string; phone: string; supplies: string; actor: string; actorRole: string }
  | { type: "CREATE_PO"; supplierId: string; ingredientId: string; qty: number; actor: string; actorRole: string }
  | { type: "RECEIVE_PO"; poId: string; actor: string; actorRole: string }
  | { type: "ADD_MENU_ITEM"; item: Omit<MenuItem, "id" | "available" | "modifiers" | "hsn">; actor: string; actorRole: string }
  | { type: "UPDATE_PRICE"; productId: string; pricePaise: number; actor: string; actorRole: string }
  | { type: "TOGGLE_AVAILABILITY"; productId: string; actor: string; actorRole: string }
  | { type: "ADD_CATEGORY"; name: string; actor: string; actorRole: string }
  | { type: "UPDATE_SETTINGS"; patch: Partial<DemoState["settings"]>; actor: string; actorRole: string; note: string }
  | { type: "ADD_STAFF"; name: string; email: string; roleId: RoleId; roleLabel: string; branch: string; actor: string; actorRole: string }
  | { type: "UPDATE_STAFF_ROLE"; staffId: string; roleId: RoleId; roleLabel: string; actor: string; actorRole: string }
  | { type: "TOGGLE_ATTENDANCE"; staffId: string; actor: string; actorRole: string }
  | { type: "ADD_TABLE"; number: string; seats: number; area: "Ground floor" | "Terrace"; actor: string; actorRole: string }
  | { type: "RESERVE_TABLE"; tableId: string; guestName: string; time: string; guests: number; actor: string; actorRole: string }
  | { type: "SET_TABLE_STATUS"; tableId: string; status: "FREE" | "OCCUPIED" | "RESERVED"; actor: string; actorRole: string }
  | { type: "ADD_EXPENSE"; category: string; amountPaise: number; note: string; actor: string; actorRole: string }
  | { type: "ADD_LEAD"; restaurant: string; contact: string; city: string; owner: string }
  | { type: "MOVE_LEAD"; leadId: string; stage: OnboardingLead["stage"] }
  | { type: "PROVISION_TENANT"; name: string; ownerName: string; ownerEmail: string; branch: string; plan: string; serviceModel: string; printerWidth: 58 | 80; specialist: string }
  | { type: "ASSIGN_SPECIALIST"; tenantId: string; specialist: string }
  | { type: "ACTIVATE_TENANT"; tenantId: string }
  | { type: "ADD_BRANCH"; name: string; city: string; actor: string; actorRole: string }
  | { type: "SET_TENANT_STAGE"; tenantId: string; stage: DemoState["tenants"][number]["stage"] }
  | { type: "TOGGLE_CHECKLIST"; key: keyof DemoState["checklist"] }
  | { type: "ADD_TRAINING"; item: string }
  | { type: "RECORD_PRINT"; kind: "RECEIPT" | "KOT"; id: string; width: 58 | 80; actor: string; actorRole: string };

function deductRecipes(state: DemoState, invoice: DemoInvoice): void {
  if (!state.settings.inventoryRecipeDeduction) return;
  const touched = new Set<string>();
  for (const line of invoice.lines) {
    const recipe = RECIPES[line.productId];
    if (!recipe) continue;
    for (const r of recipe) {
      const ing = state.stock.find((s) => s.id === r.ingredientId);
      if (!ing) continue;
      const delta = -round3(r.qty * line.qty);
      ing.qty = round3(Math.max(0, ing.qty + delta));
      touched.add(ing.id);
      addMovement(state, { ingredientId: ing.id, ingredientName: ing.name, unit: ing.unit, delta, balanceAfter: ing.qty, reason: "Paid bill deduction (recipes)", reference: invoice.number, by: "System", at: nowIso() } as any);
    }
  }
  if (touched.size) {
    audit(state, { actor: "System", role: "Inventory", action: "RECIPE_STOCK_DEDUCTED", entity: invoice.number, detail: `Deducted ${touched.size} recipe-linked ingredient${touched.size === 1 ? "" : "s"} once for the paid bill` });
  }
}

function reducer(state: DemoState, action: DemoAction): DemoState {
  if (action.type === "RESET") return makeInitialState();
  const next: DemoState = {
    ...state,
    settings: { ...state.settings, fulfilment: { ...state.settings.fulfilment } },
    menu: state.menu.map((m) => ({ ...m, modifiers: m.modifiers.map((x) => ({ ...x })) })),
    tables: state.tables.map((t) => ({ ...t, reservation: t.reservation ? { ...t.reservation } : undefined })),
    orders: state.orders.map((o) => ({ ...o, lines: o.lines.map((l) => ({ ...l, modifiers: l.modifiers.map((x) => ({ ...x })) })) })),
    tickets: state.tickets.map((t) => ({ ...t, lines: t.lines.map((l) => ({ ...l, modifiers: l.modifiers.map((x) => ({ ...x })) })) })),
    invoices: state.invoices.map((i) => ({ ...i, lines: i.lines.map((l) => ({ ...l, modifiers: l.modifiers.map((x) => ({ ...x })) })), payments: i.payments.map((p) => ({ ...p })) })),
    stock: state.stock.map((s) => ({ ...s })),
    movements: state.movements.map((m) => ({ ...m })),
    suppliers: state.suppliers.map((s) => ({ ...s })),
    purchaseOrders: state.purchaseOrders.map((p) => ({ ...p })),
    expenses: state.expenses.map((e) => ({ ...e })),
    staff: state.staff.map((s) => ({ ...s })),
    audit: state.audit.map((a) => ({ ...a })),
    printCounts: { ...state.printCounts },
    branches: state.branches.map((b) => ({ ...b })),
    leads: state.leads.map((l) => ({ ...l })),
    tenants: state.tenants.map((t) => ({ ...t })),
    checklist: { ...state.checklist },
    trainingDone: [...state.trainingDone],
    counters: { ...state.counters },
  };

  switch (action.type) {
    case "SEND_ORDER": {
      const lines = linesFromCart(state, action.cart);
      if (!lines.length) return state;
      const orderId = uid("ord");
      const number = `ORD-KK-${pad(next.counters.order++)}`;
      next.orders.unshift({
        id: orderId, number, tableId: action.tableId, tableNumber: action.tableNumber, type: action.orderType, channel: action.channel,
        waiterName: action.waiterName, status: "SENT_TO_KITCHEN", lines, notes: action.notes.trim().slice(0, 160), createdAt: nowIso(), source: action.source,
      });
      const ticket = nextTicket(next, orderId, "NEW", lines, action.notes.trim().slice(0, 160));
      next.tickets.unshift(ticket);
      if (action.tableId) {
        const table = next.tables.find((t) => t.id === action.tableId);
        if (table) { table.status = "OCCUPIED"; table.reservation = undefined; }
      }
      audit(next, { actor: action.actor, role: action.actorRole, action: "KOT_SENT", entity: `KOT #${ticket.kotNo} · ${number}`, detail: `${lines.length} line${lines.length === 1 ? "" : "s"} sent to kitchen${action.tableNumber ? ` · Table ${action.tableNumber}` : ""}` });
      return next;
    }
    case "ADD_ORDER_LINES": {
      const order = next.orders.find((o) => o.id === action.orderId);
      if (!order || ["PAID", "CANCELLED", "BILLED"].includes(order.status)) return state;
      const lines = linesFromCart(state, action.cart);
      if (!lines.length) return state;
      order.lines.push(...lines);
      const ticket = nextTicket(next, order.id, "ADDITION", lines, action.notes.trim().slice(0, 160));
      next.tickets.unshift(ticket);
      if (order.status === "SERVED" || order.status === "SENT_TO_KITCHEN" || order.status === "OPEN") order.status = "SENT_TO_KITCHEN";
      audit(next, { actor: action.actor, role: action.actorRole, action: "ADDITION_SENT", entity: `KOT #${ticket.kotNo} · ${order.number}`, detail: `Added ${lines.length} line${lines.length === 1 ? "" : "s"} to an existing order` });
      return next;
    }
    case "REMOVE_ORDER_LINE": {
      const order = next.orders.find((o) => o.id === action.orderId);
      if (!order || ["PAID", "CANCELLED", "BILLED"].includes(order.status)) return state;
      const line = order.lines.find((l) => l.id === action.lineId);
      if (!line) return state;
      order.lines = order.lines.filter((l) => l.id !== action.lineId);
      if (!order.lines.length) return state;
      const ticket = nextTicket(next, order.id, "MODIFICATION", [], `Item removed: ${line.name} x ${line.qty}`);
      next.tickets.unshift(ticket);
      audit(next, { actor: action.actor, role: action.actorRole, action: "MODIFICATION_SENT", entity: `KOT #${ticket.kotNo} · ${order.number}`, detail: `Removed ${line.name} x ${line.qty} from the order` });
      return next;
    }
    case "ADVANCE_TICKET": {
      const ticket = next.tickets.find((t) => t.id === action.ticketId);
      if (!ticket) return state;
      const flow: Record<TicketStatus, TicketStatus | null> = { NEW: "ACCEPTED", ACCEPTED: "PREPARING", PREPARING: "READY", READY: "SERVED", SERVED: null };
      let target: TicketStatus | null;
      if (ticket.ticketType === "MODIFICATION" && ticket.status === "NEW") target = "SERVED";
      else target = flow[ticket.status];
      if (!target) return state;
      const from = ticket.status;
      ticket.status = target;
      const order = next.orders.find((o) => o.id === ticket.orderId);
      if (order && target === "SERVED" && ticket.ticketType !== "MODIFICATION") {
        const active = next.tickets.some((t) => t.orderId === order.id && t.id !== ticket.id && t.status !== "SERVED");
        if (!active && order.status === "SENT_TO_KITCHEN") order.status = "SERVED";
      }
      audit(next, { actor: action.actor, role: action.actorRole, action: "KOT_UPDATED", entity: `KOT #${ticket.kotNo}`, detail: `${ticket.ticketType === "MODIFICATION" ? "Change acknowledged" : `Ticket ${from} → ${target}`}` });
      return next;
    }
    case "GENERATE_BILL": {
      const order = next.orders.find((o) => o.id === action.orderId);
      if (!order || order.status === "CANCELLED" || order.status === "PAID") return state;
      if (next.invoices.some((i) => i.orderId === order.id && i.status !== "CANCELLED")) return state;
      if (!order.lines.length) return state;
      const totals = computeBill(order.lines, action.discountPaise, next.settings.gstRateBps);
      const number = `${next.settings.invoicePrefix}-${pad(next.counters.invoice++, 4)}`;
      const inv: DemoInvoice = {
        id: uid("inv"), number, orderId: order.id, orderNumber: order.number, tableNumber: order.tableNumber, orderType: order.type, waiterName: order.waiterName,
        customerName: order.tableNumber ? null : "Walk-in customer", lines: order.lines.map((l) => ({ ...l, modifiers: l.modifiers.map((m) => ({ ...m })) })),
        subtotalPaise: totals.subtotalPaise, discountPaise: totals.discountPaise, discountReason: action.discountReason.trim().slice(0, 120),
        taxablePaise: totals.taxablePaise, cgstPaise: totals.cgstPaise, sgstPaise: totals.sgstPaise, taxPaise: totals.taxPaise,
        roundOffPaise: totals.roundOffPaise, totalPaise: totals.totalPaise, paidPaise: 0, refundedPaise: 0, status: "FINALIZED",
        payments: [], stockDeducted: false, createdAt: nowIso(), finalizedAt: nowIso(), printCount: 0,
      };
      next.invoices.unshift(inv);
      order.status = "BILLED";
      audit(next, { actor: action.actor, role: action.actorRole, action: "INVOICE_FINALIZED", entity: number, detail: `Bill prepared for ${order.number} · ${inr(inv.totalPaise)}${inv.discountPaise ? ` · discount ${inr(inv.discountPaise)}` : ""}` });
      return next;
    }
    case "RECORD_PAYMENT": {
      const inv = next.invoices.find((i) => i.id === action.invoiceId);
      if (!inv || inv.status === "CANCELLED") return state;
      const due = Math.max(0, inv.totalPaise - inv.paidPaise);
      if (due <= 0) return state;
      const amount = Math.max(100, Math.min(due, Math.round(action.amountPaise ?? due)));
      const methodLabel = action.method === "CASH" ? "Cash" : action.method === "UPI" ? "UPI" : "Card";
      inv.payments.push({ id: uid("pay"), method: action.method, amountPaise: amount, reference: action.reference.trim() || `Q-${pad(next.counters.payment++, 4)}`, at: nowIso(), kind: "PAYMENT", status: "SUCCESS" });
      inv.paidPaise += amount;
      inv.status = inv.paidPaise >= inv.totalPaise ? "PAID" : "PARTIAL";
      const order = next.orders.find((o) => o.id === inv.orderId);
      if (order) {
        order.status = inv.status === "PAID" ? "PAID" : "BILLED";
        if (inv.status === "PAID" && order.tableId) {
          const otherOpen = next.orders.some((o) => o.id !== order.id && o.tableId === order.tableId && !["PAID", "CANCELLED"].includes(o.status));
          if (!otherOpen) {
            const table = next.tables.find((t) => t.id === order.tableId);
            if (table) { table.status = "FREE"; table.reservation = undefined; }
          }
        }
      }
      audit(next, { actor: action.actor, role: action.actorRole, action: "PAYMENT_RECORDED", entity: inv.number, detail: `${methodLabel} manual record · ${inr(amount)} · ref ${inv.payments[inv.payments.length - 1].reference}${inv.status === "PARTIAL" ? ` · ${inr(due - amount)} still due` : ""}` });
      if (!inv.stockDeducted) {
        deductRecipes(next, inv);
        inv.stockDeducted = true;
      }
      if (inv.status === "PAID") audit(next, { actor: "System", role: "Billing", action: "INVOICE_PAID", entity: inv.number, detail: `Paid in full · ${inr(inv.totalPaise)}` });
      return next;
    }
    case "RECORD_REFUND": {
      const inv = next.invoices.find((i) => i.id === action.invoiceId);
      if (!inv) return state;
      const refundable = Math.max(0, inv.paidPaise - inv.refundedPaise);
      const amount = Math.max(100, Math.min(refundable, Math.round(action.amountPaise)));
      if (refundable <= 0) return state;
      inv.payments.push({ id: uid("pay"), method: action.method, amountPaise: amount, reference: `REF-${action.reason.trim().slice(0, 60) || "customer refund"}`, at: nowIso(), kind: "REFUND", status: "RECORDED" });
      inv.refundedPaise += amount;
      audit(next, { actor: action.actor, role: action.actorRole, action: "REFUND_RECORDED", entity: inv.number, detail: `Refund record ${inr(amount)} · ${action.reason.trim() || "no reason given"} · no money moved in this demo` });
      return next;
    }
    case "ADJUST_STOCK": {
      const ing = next.stock.find((s) => s.id === action.ingredientId);
      if (!ing) return state;
      const delta = round3(action.delta);
      const newQty = round3(Math.max(0, ing.qty + delta));
      const applied = round3(newQty - ing.qty);
      if (applied === 0) return state;
      ing.qty = newQty;
      addMovement(next, { ingredientId: ing.id, ingredientName: ing.name, unit: ing.unit, delta: applied, balanceAfter: ing.qty, reason: action.reason.trim() || (applied > 0 ? "Stock added" : "Stock used"), reference: "Manual entry", by: action.actor, at: nowIso() } as any);
      next.movements[0].id = uid("mv");
      audit(next, { actor: action.actor, role: action.actorRole, action: "STOCK_ADJUSTED", entity: ing.name, detail: `${applied > 0 ? "+" : ""}${applied} ${ing.unit} → balance ${ing.qty} ${ing.unit} · ${action.reason.trim() || "manual adjustment"}` });
      return next;
    }
    case "ADD_SUPPLIER": {
      const supplier = { id: uid("sup"), name: action.name.trim(), contact: action.contact.trim(), phone: action.phone.trim(), supplies: action.supplies.trim() };
      if (!supplier.name) return state;
      next.suppliers.push(supplier);
      audit(next, { actor: action.actor, role: action.actorRole, action: "SUPPLIER_ADDED", entity: supplier.name, detail: `Contact ${supplier.contact || "—"} · supplies ${supplier.supplies || "—"}` });
      return next;
    }
    case "CREATE_PO": {
      const supplier = next.suppliers.find((s) => s.id === action.supplierId);
      const ing = next.stock.find((s) => s.id === action.ingredientId);
      if (!supplier || !ing || action.qty <= 0) return state;
      const number = `PO-KK-${pad(next.counters.po++, 4)}`;
      next.purchaseOrders.unshift({ id: uid("po"), number, supplierId: supplier.id, supplierName: supplier.name, ingredientId: ing.id, ingredientName: ing.name, qty: round3(action.qty), unit: ing.unit, status: "ORDERED", createdAt: nowIso() });
      audit(next, { actor: action.actor, role: action.actorRole, action: "PO_CREATED", entity: number, detail: `${supplier.name} · ${ing.name} ${round3(action.qty)} ${ing.unit}` });
      return next;
    }
    case "RECEIVE_PO": {
      const po = next.purchaseOrders.find((p) => p.id === action.poId);
      if (!po || po.status === "RECEIVED") return state;
      const ing = next.stock.find((s) => s.id === po.ingredientId);
      if (!ing) return state;
      const grn = `GRN-KK-${pad(next.counters.grn++, 4)}`;
      po.status = "RECEIVED"; po.receivedAt = nowIso(); po.grnNumber = grn;
      ing.qty = round3(ing.qty + po.qty);
      addMovement(next, { ingredientId: ing.id, ingredientName: ing.name, unit: ing.unit, delta: po.qty, balanceAfter: ing.qty, reason: `Goods receipt ${grn}`, reference: po.number, by: action.actor, at: nowIso() } as any);
      next.movements[0].id = uid("mv");
      audit(next, { actor: action.actor, role: action.actorRole, action: "GOODS_RECEIVED", entity: grn, detail: `${po.number} · ${po.supplierName} · ${po.ingredientName} ${po.qty} ${po.unit}` });
      return next;
    }
    case "ADD_MENU_ITEM": {
      const name = action.item.name.trim();
      if (!name) return state;
      const item: MenuItem = { ...action.item, name, id: uid("dish"), available: true, hsn: "996331", modifiers: [] };
      next.menu.push(item);
      if (!next.categories.includes(item.category)) next.categories.push(item.category);
      audit(next, { actor: action.actor, role: action.actorRole, action: "MENU_ITEM_ADDED", entity: name, detail: `${item.category} · ${inr(item.pricePaise)} · ${item.veg ? "Veg" : "Non-veg"}` });
      return next;
    }
    case "UPDATE_PRICE": {
      const item = next.menu.find((m) => m.id === action.productId);
      if (!item || action.pricePaise <= 0) return state;
      const old = item.pricePaise;
      item.pricePaise = Math.round(action.pricePaise);
      audit(next, { actor: action.actor, role: action.actorRole, action: "PRICE_UPDATED", entity: item.name, detail: `${inr(old)} → ${inr(item.pricePaise)}` });
      return next;
    }
    case "TOGGLE_AVAILABILITY": {
      const item = next.menu.find((m) => m.id === action.productId);
      if (!item) return state;
      item.available = !item.available;
      audit(next, { actor: action.actor, role: action.actorRole, action: "MENU_AVAILABILITY_UPDATED", entity: item.name, detail: item.available ? "Marked available" : "Marked unavailable" });
      return next;
    }
    case "ADD_CATEGORY": {
      const name = action.name.trim();
      if (!name || next.categories.includes(name)) return state;
      next.categories.push(name);
      audit(next, { actor: action.actor, role: action.actorRole, action: "CATEGORY_ADDED", entity: name, detail: "New menu category" });
      return next;
    }
    case "UPDATE_SETTINGS": {
      const before = next.settings;
      next.settings = { ...next.settings, ...action.patch, fulfilment: { ...next.settings.fulfilment, ...(action.patch.fulfilment ?? {}) } };
      audit(next, { actor: action.actor, role: action.actorRole, action: "POS_PREFERENCES_UPDATED", entity: "Business profile", detail: action.note || `Updated ${Object.keys(action.patch).join(", ")}` });
      if (before.invoicePrefix !== next.settings.invoicePrefix && !/^[A-Z0-9-]{2,10}$/.test(next.settings.invoicePrefix)) next.settings.invoicePrefix = before.invoicePrefix;
      return next;
    }
    case "ADD_STAFF": {
      if (!action.name.trim() || !action.email.trim()) return state;
      next.staff.push({ id: uid("st"), name: action.name.trim(), email: action.email.trim(), roleId: action.roleId, roleLabel: action.roleLabel, branch: action.branch, status: "Active" });
      audit(next, { actor: action.actor, role: action.actorRole, action: "STAFF_ADDED", entity: action.name.trim(), detail: `${action.roleLabel} · ${action.branch}${action.roleId === "cashier" ? " · cashier is optional" : ""}` });
      return next;
    }
    case "UPDATE_STAFF_ROLE": {
      const staff = next.staff.find((s) => s.id === action.staffId);
      if (!staff) return state;
      staff.roleId = action.roleId; staff.roleLabel = action.roleLabel;
      audit(next, { actor: action.actor, role: action.actorRole, action: "STAFF_ROLE_UPDATED", entity: staff.name, detail: `Role set to ${action.roleLabel}` });
      return next;
    }
    case "TOGGLE_ATTENDANCE": {
      const staff = next.staff.find((s) => s.id === action.staffId);
      if (!staff) return state;
      staff.status = staff.status === "Present" ? "Away" : "Present";
      audit(next, { actor: action.actor, role: action.actorRole, action: "ATTENDANCE_UPDATED", entity: staff.name, detail: staff.status === "Present" ? "Marked present for the shift" : "Marked away" });
      return next;
    }
    case "ADD_TABLE": {
      const number = action.number.trim().toUpperCase();
      if (!number || next.tables.some((t) => t.number.toUpperCase() === number) || action.seats < 1 || action.seats > 30) return state;
      next.tables.push({ id: uid("t"), number, seats: Math.round(action.seats), area: action.area, status: "FREE" });
      const branch = next.branches.find((b) => b.name === next.settings.branchName);
      if (branch) branch.tables = next.tables.length;
      audit(next, { actor: action.actor, role: action.actorRole, action: "TABLE_ADDED", entity: number, detail: `${action.area} · ${action.seats} seats` });
      return next;
    }
    case "RESERVE_TABLE": {
      const table = next.tables.find((t) => t.id === action.tableId);
      if (!table || !action.guestName.trim() || table.status === "OCCUPIED") return state;
      table.status = "RESERVED";
      table.reservation = { guestName: action.guestName.trim(), time: action.time.trim() || "8:00 PM", guests: Math.max(1, action.guests) };
      audit(next, { actor: action.actor, role: action.actorRole, action: "TABLE_RESERVED", entity: table.number, detail: `${table.reservation.guestName} · ${table.reservation.time} · ${table.reservation.guests} guests` });
      return next;
    }
    case "SET_TABLE_STATUS": {
      const table = next.tables.find((t) => t.id === action.tableId);
      if (!table) return state;
      table.status = action.status;
      if (action.status !== "RESERVED") table.reservation = undefined;
      audit(next, { actor: action.actor, role: action.actorRole, action: "TABLE_STATUS_UPDATED", entity: table.number, detail: `Status set to ${action.status}` });
      return next;
    }
    case "ADD_EXPENSE": {
      if (!action.note.trim() || action.amountPaise <= 0) return state;
      next.expenses.unshift({ id: uid("ex"), category: action.category, amountPaise: Math.round(action.amountPaise), note: action.note.trim(), at: nowIso(), by: action.actor });
      audit(next, { actor: action.actor, role: action.actorRole, action: "EXPENSE_RECORDED", entity: action.category, detail: `${inr(action.amountPaise)} · ${action.note.trim()}` });
      return next;
    }
    case "ADD_LEAD": {
      if (!action.restaurant.trim()) return state;
      next.leads.unshift({ id: uid("lead"), restaurant: action.restaurant.trim(), contact: action.contact.trim() || "—", city: action.city.trim() || "—", stage: "Enquiry", nextStep: "First call booked", owner: action.owner || "Meera Krishnan" });
      audit(next, { actor: "Meera Krishnan", role: "Platform Administrator", action: "LEAD_ADDED", entity: action.restaurant.trim(), detail: `Onboarding pipeline · Enquiry · ${action.city.trim() || "—"}` });
      return next;
    }
    case "MOVE_LEAD": {
      const lead = next.leads.find((l) => l.id === action.leadId);
      if (!lead || lead.stage === action.stage) return state;
      const old = lead.stage; lead.stage = action.stage;
      audit(next, { actor: "Meera Krishnan", role: "Platform Administrator", action: "LEAD_STAGE_MOVED", entity: lead.restaurant, detail: `Onboarding pipeline · ${old} → ${action.stage}` });
      return next;
    }
    case "PROVISION_TENANT": {
      if (!action.name.trim() || !action.ownerEmail.includes("@")) return state;
      const invite = `KB-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      next.tenants.unshift({ id: uid("tn"), name: action.name.trim(), ownerName: action.ownerName.trim() || "Owner", ownerEmail: action.ownerEmail.trim(), branch: action.branch.trim() || "Main branch", plan: action.plan, stage: "Provisioning", serviceModel: action.serviceModel, printerWidth: action.printerWidth, inviteCode: invite, activated: false, specialist: action.specialist, createdAt: nowIso() });
      audit(next, { actor: "Meera Krishnan", role: "Platform Administrator", action: "TENANT_PROVISIONED", entity: action.name.trim(), detail: `Isolated tenant created · ${action.branch || "Main branch"} · ${action.serviceModel} · ${action.printerWidth}mm · invitation ${invite} generated (not emailed)` });
      return next;
    }
    case "ASSIGN_SPECIALIST": {
      const tenant = next.tenants.find((t) => t.id === action.tenantId);
      if (!tenant) return state;
      tenant.specialist = action.specialist;
      audit(next, { actor: "Meera Krishnan", role: "Platform Administrator", action: "SPECIALIST_ASSIGNED", entity: tenant.name, detail: `Implementation specialist: ${action.specialist}` });
      return next;
    }
    case "ACTIVATE_TENANT": {
      const tenant = next.tenants.find((t) => t.id === action.tenantId);
      if (!tenant) return state;
      tenant.activated = true; tenant.stage = "Configuration";
      audit(next, { actor: tenant.ownerName, role: "Company Owner", action: "INVITATION_ACTIVATED", entity: tenant.name, detail: "Owner activated the workspace and set a password (synthetic demo)" });
      return next;
    }
    case "ADD_BRANCH": {
      const name = action.name.trim();
      if (!name || next.branches.some((b) => b.name.toLowerCase() === name.toLowerCase())) return state;
      next.branches.push({ id: uid("br"), name, city: action.city.trim() || "—", tables: 0, status: "Setup" });
      audit(next, { actor: action.actor, role: action.actorRole, action: "BRANCH_ADDED", entity: name, detail: `New branch added · ${action.city.trim() || "—"} · setup stage` });
      return next;
    }
    case "SET_TENANT_STAGE": {
      const tenant = next.tenants.find((t) => t.id === action.tenantId);
      if (!tenant) return state;
      const old = tenant.stage;
      tenant.stage = action.stage;
      if (action.stage === "Live") tenant.activated = true;
      audit(next, { actor: "Kiran Desai", role: "KAROBIX Implementation Specialist", action: "TENANT_STAGE_MOVED", entity: tenant.name, detail: `Onboarding stage ${old} → ${action.stage}` });
      return next;
    }
    case "TOGGLE_CHECKLIST": {
      next.checklist[action.key] = !next.checklist[action.key];
      return next;
    }
    case "ADD_TRAINING": {
      if (!next.trainingDone.includes(action.item)) next.trainingDone.push(action.item);
      return next;
    }
    case "RECORD_PRINT": {
      const key = `${action.kind.toLowerCase()}-${action.id}`;
      const count = (next.printCounts[action.id] ?? 0) + 1;
      next.printCounts[action.id] = count;
      const inv = action.kind === "RECEIPT" ? next.invoices.find((i) => i.id === action.id) : undefined;
      const ticket = action.kind === "KOT" ? next.tickets.find((t) => t.id === action.id) : undefined;
      if (inv) inv.printCount = count;
      audit(next, { actor: action.actor, role: action.actorRole, action: "DOCUMENT_PRINTED", entity: inv ? inv.number : `KOT #${ticket?.kotNo ?? action.id}`, detail: `${action.kind} ${action.width}mm · browser print preview · ${count > 1 ? `reprint copy #${count}` : "first print"}${key ? "" : ""}` });
      return next;
    }
    default:
      return state;
  }
}

function loadInitial(): DemoState {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(DEMO_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed && parsed.version === 1 && parsed.settings && Array.isArray(parsed.menu) && Array.isArray(parsed.orders) && parsed.counters) return parsed;
    }
  } catch {
    // Ignore corrupt browser state and start from the synthetic seed.
  }
  return makeInitialState();
}

interface DemoContextValue {
  state: DemoState;
  dispatch: React.Dispatch<DemoAction>;
  reset: () => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadInitial);

  useEffect(() => {
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // The demo still works in memory when storage is blocked.
    }
  }, [state]);

  const reset = useCallback(() => {
    try { window.localStorage.removeItem(DEMO_STORAGE_KEY); } catch { /* ignore */ }
    dispatch({ type: "RESET" });
  }, []);

  const value = useMemo(() => ({ state, dispatch, reset }), [state, reset]);
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoContextValue {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemo must be used inside DemoProvider");
  return ctx;
}

export function findTicketForOrder(state: DemoState, orderId: string): KitchenTicket | undefined {
  return state.tickets.find((t) => t.orderId === orderId);
}

export function findInvoiceForOrder(state: DemoState, orderId: string): DemoInvoice | undefined {
  return state.invoices.find((i) => i.orderId === orderId && i.status !== "CANCELLED");
}

export function invoiceDue(inv: DemoInvoice): number {
  return Math.max(0, inv.totalPaise - inv.paidPaise);
}

export function invoiceNetPaid(inv: DemoInvoice): number {
  return Math.max(0, inv.paidPaise - inv.refundedPaise);
}

export function stockValue(stock: Ingredient[]): number {
  return stock.reduce((sum, s) => sum + s.qty * s.costPaise, 0);
}

export function orderTotal(state: DemoState, orderId: string): number {
  const o = state.orders.find((x) => x.id === orderId);
  return o ? o.lines.reduce((s, l) => s + lineTotal(l), 0) : 0;
}

export function lowStockItems(stock: Ingredient[]): Ingredient[] {
  return stock.filter((s) => s.qty < s.par);
}

export function paidSales(state: DemoState): number {
  return state.invoices.filter((i) => i.status === "PAID" || i.status === "PARTIAL").reduce((s, i) => s + i.paidPaise - i.refundedPaise, 0);
}

export function outstandingTotal(state: DemoState): number {
  return state.invoices.reduce((s, i) => s + invoiceDue(i), 0);
}

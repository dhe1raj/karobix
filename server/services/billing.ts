import { all, get, run, tx } from "../db";
import { audit, logAudit, logBusinessEvent, notify } from "../lib/audit";
import { bpsOf, fail, now, round3, roundToRupee, safeJson, uid } from "../lib/util";
import { applyRecipeStock } from "./inventory";
import { nextNumber } from "./numbering";
import type { Actor } from "./orders";

export interface DiscountInput {
  type: "PERCENT" | "FLAT";
  /** PERCENT: percent value (0-100). FLAT: amount in paise. */
  value: number;
  reason?: string | null;
}

/**
 * Rebuild invoice item taxable values and tax from a discount amount.
 * Discount is allocated across lines in proportion to their base value.
 */
function rebuildInvoiceItems(invoiceId: string, discountPaise: number): { subtotal: number; tax: number } {
  const items = all<any>(`SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid`, invoiceId);
  const bases = items.map((i) => (i.unit_price_paise + i.modifier_total_paise) * i.quantity);
  const baseSum = bases.reduce((s, b) => s + b, 0);
  const disc = Math.max(0, Math.min(Math.round(discountPaise), baseSum));
  let allocated = 0;
  let subtotal = 0;
  let taxTotal = 0;
  items.forEach((item, idx) => {
    const base = bases[idx];
    let share: number;
    if (idx === items.length - 1) share = disc - allocated;
    else share = baseSum > 0 ? Math.round((disc * base) / baseSum) : 0;
    share = Math.max(0, Math.min(share, base));
    allocated += share;
    const taxable = base - share;
    const tax = bpsOf(taxable, item.tax_rate_bps);
    subtotal += taxable;
    taxTotal += tax;
    run(
      `UPDATE invoice_items SET discount_paise = ?, tax_paise = ?, line_total_paise = ? WHERE id = ?`,
      share,
      tax,
      taxable,
      item.id,
    );
  });
  return { subtotal, tax: taxTotal };
}

function computeDiscountAmount(discount: DiscountInput, subtotalBase: number): number {
  if (!discount) return 0;
  if (discount.type === "PERCENT") {
    if (!Number.isFinite(discount.value) || discount.value <= 0 || discount.value > 100) fail(400, "Discount percent must be between 0 and 100", "VALIDATION");
    return Math.min(subtotalBase, bpsOf(subtotalBase, Math.round(discount.value * 100)));
  }
  if (discount.type === "FLAT") {
    if (!Number.isFinite(discount.value) || discount.value <= 0) fail(400, "Discount amount must be positive", "VALIDATION");
    return Math.min(subtotalBase, Math.round(discount.value));
  }
  fail(400, "Invalid discount type", "VALIDATION");
}

function branchInvoicePrefix(tenantId: string, branchId: string): string {
  const branch = get<any>(`SELECT code, invoice_prefix FROM branches WHERE id = ? AND tenant_id = ?`, branchId, tenantId);
  const profile = get<any>(`SELECT invoice_prefix FROM business_profiles WHERE tenant_id = ?`, tenantId);
  const prefix = (branch?.invoice_prefix || profile?.invoice_prefix || "INV").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `${prefix}-${String(branch?.code ?? "BR").toUpperCase()}-`;
}

/** Create (finalize) an invoice from an order. Idempotent: returns the existing invoice for the order. */
export function createInvoiceFromOrder(
  actor: Actor,
  input: { orderId: string; customerId?: string | null; notes?: string | null; discount?: DiscountInput | null; canApproveDiscount?: boolean },
): { invoice: any; alreadyCreated: boolean; discountPending?: boolean } {
  return tx(() => {
    const tenantId = actor.tenantId;
    const order = get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, input.orderId, tenantId);
    if (!order) fail(404, "Order not found", "NOT_FOUND");

    const existing = get<any>(
      `SELECT id FROM invoices WHERE order_id = ? AND tenant_id = ? AND status != 'CANCELLED' ORDER BY created_at DESC LIMIT 1`,
      order.id,
      tenantId,
    );
    if (existing) return { invoice: getInvoiceDetail(tenantId, existing.id), alreadyCreated: true };

    if (!["OPEN", "BILL_REQUESTED"].includes(order.status)) fail(409, `Cannot invoice an order that is ${order.status}`, "INVALID_STATE");
    const orderItems = all<any>(`SELECT * FROM order_items WHERE order_id = ? AND status != 'CANCELLED' ORDER BY rowid`, order.id);
    if (!orderItems.length) fail(409, "This order has no billable items", "EMPTY_ORDER");

    const profile = get<any>(`SELECT * FROM business_profiles WHERE tenant_id = ?`, tenantId);
    const customerId = input.customerId ?? order.customer_id ?? null;
    let customer: any = null;
    if (customerId) {
      customer = get<any>(`SELECT * FROM customers WHERE id = ? AND tenant_id = ?`, customerId, tenantId);
      if (!customer) fail(404, "Customer not found", "NOT_FOUND");
    }

    // Base subtotal (pre-discount, pre-tax) and tax before discount.
    const baseSum = orderItems.reduce((s, i) => s + i.line_total_paise, 0);
    let discountAmount = 0;
    let discountPending = false;
    let discountRow: { id: string } | null = null;
    if (input.discount) {
      discountAmount = computeDiscountAmount(input.discount, baseSum);
      if (discountAmount > 0) {
        const approved = !!input.canApproveDiscount;
        const discountId = uid();
        discountRow = { id: discountId };
        run(
          `INSERT INTO discounts (id, tenant_id, branch_id, order_id, type, value, amount_paise, reason, status, requested_by, approved_by, created_at, decided_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          discountId,
          tenantId,
          order.branch_id,
          order.id,
          input.discount.type,
          Math.round(input.discount.value),
          discountAmount,
          input.discount.reason ?? null,
          approved ? "APPROVED" : "PENDING",
          actor.userId,
          approved ? actor.userId : null,
          now(),
          approved ? now() : null,
        );
        if (!approved) {
          discountPending = true;
          discountAmount = 0; // not applied until a manager approves
        }
      }
    }

    const taxableBase = baseSum - discountAmount;
    const serviceCharge =
      order.order_type === "DINE_IN" && profile?.service_charge_enabled ? bpsOf(taxableBase, profile.service_charge_bps) : 0;

    const invoiceId = uid();
    const invoiceNumber = nextNumber(tenantId, "invoices", "invoice_number", branchInvoicePrefix(tenantId, order.branch_id));
    const ts = now();
    run(
      `INSERT INTO invoices (id, tenant_id, branch_id, invoice_number, order_id, customer_id, customer_name, customer_phone, status, subtotal_paise, discount_paise, tax_paise, service_charge_paise, round_off_paise, total_paise, paid_paise, discount_reason, notes, created_by, finalized_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      invoiceId,
      tenantId,
      order.branch_id,
      invoiceNumber,
      order.id,
      customer?.id ?? null,
      customer?.name ?? null,
      customer?.phone ?? null,
      "FINALIZED",
      0,
      discountAmount,
      0,
      serviceCharge,
      0,
      0,
      0,
      discountAmount > 0 ? input.discount?.reason ?? null : null,
      input.notes ?? null,
      actor.userId,
      ts,
      ts,
    );
    for (const oi of orderItems) {
      run(
        `INSERT INTO invoice_items (id, invoice_id, product_id, name, quantity, unit_price_paise, modifier_total_paise, discount_paise, tax_rate_bps, tax_paise, line_total_paise, notes)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        uid(),
        invoiceId,
        oi.product_id,
        oi.variant_name ? `${oi.product_name} (${oi.variant_name})` : oi.product_name,
        oi.quantity,
        oi.unit_price_paise,
        oi.modifier_total_paise,
        0,
        oi.tax_rate_bps,
        0,
        oi.line_total_paise,
        oi.notes,
      );
    }
    if (discountRow) run(`UPDATE discounts SET invoice_id = ? WHERE id = ?`, invoiceId, discountRow.id);

    const { subtotal, tax } = rebuildInvoiceItems(invoiceId, discountAmount);
    const preRound = subtotal + tax + serviceCharge;
    const total = roundToRupee(preRound);
    run(
      `UPDATE invoices SET subtotal_paise = ?, tax_paise = ?, round_off_paise = ?, total_paise = ? WHERE id = ?`,
      subtotal,
      tax,
      total - preRound,
      total,
      invoiceId,
    );

    // Close the order and link it to the invoice.
    run(`UPDATE orders SET status = 'COMPLETED', closed_at = ?, updated_at = ?, discount_paise = ? WHERE id = ?`, ts, ts, discountAmount, order.id);
    run(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`,
      uid(),
      order.id,
      "COMPLETED",
      `Invoice ${invoiceNumber} generated`,
      actor.userName,
      ts,
    );

    logAudit({
      tenantId,
      branchId: order.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "INVOICE_CREATED",
      entityType: "invoice",
      entityId: invoiceId,
      metadata: { invoiceNumber, orderId: order.id, orderNumber: order.order_number, totalPaise: total, discountPaise: discountAmount, discountPending },
      correlationId: actor.correlationId,
    });
    logBusinessEvent(tenantId, order.branch_id, "INVOICE_FINALIZED", "invoice", invoiceId, { invoiceNumber, totalPaise: total }, actor.correlationId);
    if (discountPending) {
      notify(
        tenantId,
        order.branch_id,
        `Discount approval needed · ${invoiceNumber}`,
        `${actor.userName} requested a discount of ₹${(computeDiscountAmount(input.discount!, baseSum) / 100).toFixed(2)}. Approve or reject it from Billing.`,
        "warning",
        "invoice",
        invoiceId,
      );
    }
    return { invoice: getInvoiceDetail(tenantId, invoiceId), alreadyCreated: false, discountPending };
  });
}

export function approveDiscount(actor: Actor, discountId: string): any {
  return tx(() => {
    const discount = get<any>(`SELECT * FROM discounts WHERE id = ? AND tenant_id = ?`, discountId, actor.tenantId);
    if (!discount) fail(404, "Discount request not found", "NOT_FOUND");
    if (discount.status !== "PENDING") fail(409, `Discount is already ${discount.status}`, "INVALID_STATE");
    const invoice = get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, discount.invoice_id, actor.tenantId);
    if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
    if (invoice.status === "CANCELLED") fail(409, "Invoice is cancelled", "INVALID_STATE");
    if (invoice.stock_deducted) fail(409, "This invoice is already paid and cannot be discounted", "INVALID_STATE");

    const ts = now();
    const { subtotal, tax } = rebuildInvoiceItems(invoice.id, discount.amount_paise);
    const preRound = subtotal + tax + invoice.service_charge_paise;
    const total = roundToRupee(preRound);
    if (total < invoice.paid_paise) fail(409, "Discount would make the invoice lower than payments already received", "INVALID_STATE");
    run(
      `UPDATE invoices SET subtotal_paise = ?, discount_paise = ?, tax_paise = ?, round_off_paise = ?, total_paise = ?, discount_reason = ?, status = ? WHERE id = ?`,
      subtotal,
      discount.amount_paise,
      tax,
      total - preRound,
      total,
      discount.reason ?? null,
      invoice.paid_paise === 0 ? "FINALIZED" : invoice.paid_paise >= total ? "PAID" : "PARTIALLY_PAID",
      invoice.id,
    );
    run(`UPDATE discounts SET status = 'APPROVED', approved_by = ?, decided_at = ? WHERE id = ?`, actor.userId, ts, discount.id);
    logAudit({
      tenantId: actor.tenantId,
      branchId: invoice.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "DISCOUNT_APPROVED",
      entityType: "discount",
      entityId: discount.id,
      metadata: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, amountPaise: discount.amount_paise, newTotalPaise: total },
      correlationId: actor.correlationId,
    });
    logBusinessEvent(actor.tenantId, invoice.branch_id, "DISCOUNT_APPROVED", "discount", discount.id, { invoiceId: invoice.id, amountPaise: discount.amount_paise }, actor.correlationId);
    notify(actor.tenantId, invoice.branch_id, `Discount approved · ${invoice.invoice_number}`, `Invoice total is now ₹${(total / 100).toFixed(2)}.`, "success", "invoice", invoice.id);
    return getInvoiceDetail(actor.tenantId, invoice.id);
  });
}

export function rejectDiscount(actor: Actor, discountId: string, reason?: string | null): any {
  return tx(() => {
    const discount = get<any>(`SELECT * FROM discounts WHERE id = ? AND tenant_id = ?`, discountId, actor.tenantId);
    if (!discount) fail(404, "Discount request not found", "NOT_FOUND");
    if (discount.status !== "PENDING") fail(409, `Discount is already ${discount.status}`, "INVALID_STATE");
    run(`UPDATE discounts SET status = 'REJECTED', approved_by = ?, decided_at = ?, reason = COALESCE(?, reason) WHERE id = ?`, actor.userId, now(), reason ?? null, discount.id);
    logAudit({
      tenantId: actor.tenantId,
      branchId: discount.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "DISCOUNT_REJECTED",
      entityType: "discount",
      entityId: discount.id,
      metadata: { invoiceId: discount.invoice_id, reason: reason ?? null },
      correlationId: actor.correlationId,
    });
    return { ok: true };
  });
}

/** Cancel a finalized invoice that has no payments. Creates a credit note and reverses stock. */
export function cancelInvoice(actor: Actor, invoiceId: string, reason: string): any {
  return tx(() => {
    const invoice = get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, invoiceId, actor.tenantId);
    if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
    if (invoice.status === "CANCELLED") fail(409, "Invoice is already cancelled", "INVALID_STATE");
    if (invoice.paid_paise > 0) fail(409, "Refund recorded payments before cancelling this invoice", "PAYMENTS_EXIST");
    const ts = now();
    const prefix = branchInvoicePrefix(actor.tenantId, invoice.branch_id).replace(/^INV-/, "CN-");
    const noteNumber = nextNumber(actor.tenantId, "credit_notes", "note_number", prefix);
    run(
      `INSERT INTO credit_notes (id, tenant_id, branch_id, invoice_id, note_number, amount_paise, reason, kind, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      uid(),
      actor.tenantId,
      invoice.branch_id,
      invoice.id,
      noteNumber,
      invoice.total_paise,
      reason,
      "CANCELLATION",
      actor.userId,
      ts,
    );
    if (invoice.stock_deducted) {
      applyRecipeStock({
        tenantId: actor.tenantId,
        branchId: invoice.branch_id,
        invoiceId: invoice.id,
        mode: "REVERSE",
        share: 1,
        reason: `Invoice cancellation ${invoice.invoice_number}`,
        referenceType: "CREDIT_NOTE",
        referenceId: noteNumber,
        userId: actor.userId,
      });
    }
    // Pending discounts on this invoice are rejected.
    run(`UPDATE discounts SET status = 'REJECTED', decided_at = ? WHERE invoice_id = ? AND status = 'PENDING'`, ts, invoice.id);
    run(`UPDATE invoices SET status = 'CANCELLED', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, ts, reason, invoice.id);
    logAudit({
      tenantId: actor.tenantId,
      branchId: invoice.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "INVOICE_CANCELLED",
      entityType: "invoice",
      entityId: invoice.id,
      metadata: { invoiceNumber: invoice.invoice_number, reason, creditNote: noteNumber, amountPaise: invoice.total_paise },
      correlationId: actor.correlationId,
    });
    logBusinessEvent(actor.tenantId, invoice.branch_id, "INVOICE_CANCELLED", "invoice", invoice.id, { reason, creditNote: noteNumber }, actor.correlationId);
    notify(actor.tenantId, invoice.branch_id, `Invoice cancelled · ${invoice.invoice_number}`, `${actor.userName}: ${reason}. Credit note ${noteNumber} created.`, "warning", "invoice", invoice.id);
    return getInvoiceDetail(actor.tenantId, invoice.id);
  });
}

export function getInvoiceDetail(tenantId: string, invoiceId: string): any {
  const invoice = get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, invoiceId, tenantId);
  if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
  const items = all<any>(`SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid`, invoiceId);
  const payments = all<any>(`SELECT * FROM payments WHERE invoice_id = ? ORDER BY created_at`, invoiceId);
  const refunds = all<any>(`SELECT * FROM refunds WHERE invoice_id = ? ORDER BY created_at DESC`, invoiceId);
  const creditNotes = all<any>(`SELECT * FROM credit_notes WHERE invoice_id = ? ORDER BY created_at`, invoiceId);
  const discounts = all<any>(
    `SELECT d.*, u.name AS requested_by_name, a.name AS approved_by_name
       FROM discounts d LEFT JOIN users u ON u.id = d.requested_by LEFT JOIN users a ON a.id = d.approved_by
      WHERE d.invoice_id = ? ORDER BY d.created_at`,
    invoiceId,
  );
  const branch = get<any>(`SELECT id, name, code, address, city, phone, gstin, state_code FROM branches WHERE id = ?`, invoice.branch_id);
  const profile = get<any>(
    `SELECT legal_name, trade_name, gstin, pan, address_line1, address_line2, city, state, pincode, phone, email, currency, currency_symbol, state_code, loyalty_enabled
       FROM business_profiles WHERE tenant_id = ?`,
    tenantId,
  );
  const order = invoice.order_id
    ? get<any>(
        `SELECT o.id, o.order_number, o.order_type, o.waiter_name, o.table_id, t.table_number, o.guest_count
           FROM orders o LEFT JOIN tables t ON t.id = o.table_id WHERE o.id = ?`,
        invoice.order_id,
      )
    : null;
  const paymentSummary = {
    paid: invoice.paid_paise,
    due: Math.max(0, invoice.total_paise - invoice.paid_paise),
    refunded: invoice.refunded_paise,
  };
  return { ...invoice, items, payments, refunds, credit_notes: creditNotes, discounts, branch, profile, order, summary: paymentSummary };
}

/** Cancel any open DRAFT invoices? DRAFT lifecycle is supported by the schema; orders create FINALIZED invoices directly. */
export function listPendingDiscounts(tenantId: string, branchId: string | null): any[] {
  return all<any>(
    `SELECT d.*, i.invoice_number, i.total_paise AS invoice_total_paise, u.name AS requested_by_name, t.table_number, i.order_id
       FROM discounts d JOIN invoices i ON i.id = d.invoice_id
       LEFT JOIN users u ON u.id = d.requested_by
       LEFT JOIN orders o ON o.id = i.order_id
       LEFT JOIN tables t ON t.id = o.table_id
      WHERE d.tenant_id = ? AND d.status = 'PENDING' AND (? IS NULL OR d.branch_id = ?)
      ORDER BY d.created_at DESC`,
    tenantId,
    branchId,
    branchId,
  );
}

export { audit, safeJson, round3 };

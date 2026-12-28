import { all, get, run, tx } from "../db";
import { audit, logAudit, logBusinessEvent, notify } from "../lib/audit";
import { computeLineTax } from "../lib/tax";
import { bpsOf, fail, now, round3, roundToRupee, safeJson, uid } from "../lib/util";
import { applyRecipeStock } from "./inventory";
import { nextNumber } from "./numbering";
import { paymentRefundFields } from "./payments";
import type { Actor } from "./orders";

export interface DiscountInput {
  type: "PERCENT" | "FLAT";
  /** PERCENT: percent value (0-100). FLAT: amount in paise. */
  value: number;
  reason?: string | null;
}

/**
 * Rebuild invoice item taxable values and GST (CGST/SGST/IGST) from a discount amount.
 * Supports both tax-exclusive and tax-inclusive menu pricing.
 * Discount is allocated across lines in proportion to their base value.
 */
async function rebuildInvoiceItems(
  invoiceId: string,
  discountPaise: number,
  taxInclusive = false,
): Promise<{ subtotal: number; tax: number; cgst: number; sgst: number; igst: number }> {
  const items = await all<any>(`SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid`, invoiceId);
  const bases = items.map((i) => (i.unit_price_paise + i.modifier_total_paise) * i.quantity);
  const baseSum = bases.reduce((s, b) => s + b, 0);
  const disc = Math.max(0, Math.min(Math.round(discountPaise), baseSum));
  let allocated = 0;
  let subtotal = 0;
  let taxTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  for (const [idx, item] of items.entries()) {
    const base = bases[idx];
    let share: number;
    if (idx === items.length - 1) share = disc - allocated;
    else share = baseSum > 0 ? Math.round((disc * base) / baseSum) : 0;
    share = Math.max(0, Math.min(share, base));
    allocated += share;
    const netAmount = base - share;
    const taxCalc = computeLineTax(netAmount, item.tax_rate_bps, taxInclusive);
    subtotal += taxCalc.taxablePaise;
    taxTotal += taxCalc.taxPaise;
    cgstTotal += taxCalc.cgstPaise;
    sgstTotal += taxCalc.sgstPaise;
    igstTotal += taxCalc.igstPaise;
    await run(
      `UPDATE invoice_items SET discount_paise = ?, tax_paise = ?, cgst_paise = ?, sgst_paise = ?, igst_paise = ?, line_total_paise = ? WHERE id = ?`,
      share,
      taxCalc.taxPaise,
      taxCalc.cgstPaise,
      taxCalc.sgstPaise,
      taxCalc.igstPaise,
      taxCalc.taxablePaise,
      item.id,
    );
  }
  return { subtotal, tax: taxTotal, cgst: cgstTotal, sgst: sgstTotal, igst: igstTotal };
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

async function branchInvoicePrefix(tenantId: string, branchId: string): Promise<string> {
  const branch = await get<any>(`SELECT code, invoice_prefix FROM branches WHERE id = ? AND tenant_id = ?`, branchId, tenantId);
  const profile = await get<any>(`SELECT invoice_prefix FROM business_profiles WHERE tenant_id = ?`, tenantId);
  const prefix = (branch?.invoice_prefix || profile?.invoice_prefix || "INV").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `${prefix}-${String(branch?.code ?? "BR").toUpperCase()}-`;
}

/** Create (finalize) an invoice from an order. Idempotent: returns the existing invoice for the order. */
export async function createInvoiceFromOrder(
  actor: Actor,
  input: { orderId: string; customerId?: string | null; notes?: string | null; discount?: DiscountInput | null; canApproveDiscount?: boolean },
): Promise<{ invoice: any; alreadyCreated: boolean; discountPending?: boolean }> {
  return await tx(async () => {
    const tenantId = actor.tenantId;
    const order = await get<any>(`SELECT * FROM orders WHERE id = ? AND tenant_id = ?`, input.orderId, tenantId);
    if (!order) fail(404, "Order not found", "NOT_FOUND");

    const existing = await get<any>(
      `SELECT id FROM invoices WHERE order_id = ? AND tenant_id = ? AND status != 'CANCELLED' ORDER BY created_at DESC LIMIT 1`,
      order.id,
      tenantId,
    );
    if (existing) return { invoice: await getInvoiceDetail(tenantId, existing.id), alreadyCreated: true };

    if (!["OPEN", "BILL_REQUESTED"].includes(order.status)) fail(409, `Cannot invoice an order that is ${order.status}`, "INVALID_STATE");
    const orderItems = await all<any>(`SELECT * FROM order_items WHERE order_id = ? AND status != 'CANCELLED' ORDER BY rowid`, order.id);
    if (!orderItems.length) fail(409, "This order has no billable items", "EMPTY_ORDER");

    const profile = await get<any>(`SELECT * FROM business_profiles WHERE tenant_id = ?`, tenantId);
    const taxInclusive = !!profile?.tax_inclusive;
    const customerId = input.customerId ?? order.customer_id ?? null;
    let customer: any = null;
    if (customerId) {
      customer = await get<any>(`SELECT * FROM customers WHERE id = ? AND tenant_id = ?`, customerId, tenantId);
      if (!customer) fail(404, "Customer not found", "NOT_FOUND");
    }

    // Base sum from listed item prices (gross if taxInclusive, taxable if exclusive).
    const baseSum = orderItems.reduce((s, i) => s + (i.unit_price_paise + i.modifier_total_paise) * i.quantity, 0);
    let discountAmount = 0;
    let discountPending = false;
    let discountRow: { id: string } | null = null;
    if (input.discount) {
      discountAmount = computeDiscountAmount(input.discount, baseSum);
      if (discountAmount > 0) {
        const approved = !!input.canApproveDiscount;
        const discountId = uid();
        discountRow = { id: discountId };
        await run(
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

    const invoiceId = uid();
    const invoiceNumber = await nextNumber(tenantId, "invoices", "invoice_number", await branchInvoicePrefix(tenantId, order.branch_id));
    const ts = now();
    await run(
      `INSERT INTO invoices (id, tenant_id, branch_id, invoice_number, order_id, customer_id, customer_name, customer_phone, status, subtotal_paise, discount_paise, tax_paise, cgst_paise, sgst_paise, igst_paise, tax_inclusive, service_charge_paise, round_off_paise, total_paise, paid_paise, discount_reason, notes, created_by, finalized_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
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
      0,
      0,
      0,
      taxInclusive ? 1 : 0,
      0,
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
      const prod = oi.product_id ? await get<{ hsn: string | null }>(`SELECT hsn FROM products WHERE id = ?`, oi.product_id) : undefined;
      await run(
        `INSERT INTO invoice_items (id, invoice_id, product_id, name, hsn, quantity, unit_price_paise, modifier_total_paise, discount_paise, tax_rate_bps, tax_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise, notes)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        uid(),
        invoiceId,
        oi.product_id,
        oi.variant_name ? `${oi.product_name} (${oi.variant_name})` : oi.product_name,
        prod?.hsn ?? "996331",
        oi.quantity,
        oi.unit_price_paise,
        oi.modifier_total_paise,
        0,
        oi.tax_rate_bps,
        0,
        0,
        0,
        0,
        oi.line_total_paise,
        oi.notes,
      );
    }
    if (discountRow) await run(`UPDATE discounts SET invoice_id = ? WHERE id = ?`, invoiceId, discountRow.id);

    const { subtotal, tax, cgst, sgst, igst } = await rebuildInvoiceItems(invoiceId, discountAmount, taxInclusive);
    const serviceCharge =
      order.order_type === "DINE_IN" && profile?.service_charge_enabled ? bpsOf(subtotal, profile.service_charge_bps) : 0;
    const preRound = subtotal + tax + serviceCharge;
    const total = roundToRupee(preRound);
    await run(
      `UPDATE invoices SET subtotal_paise = ?, tax_paise = ?, cgst_paise = ?, sgst_paise = ?, igst_paise = ?, service_charge_paise = ?, round_off_paise = ?, total_paise = ? WHERE id = ?`,
      subtotal,
      tax,
      cgst,
      sgst,
      igst,
      serviceCharge,
      total - preRound,
      total,
      invoiceId,
    );

    // Close the order and link it to the invoice.
    await run(`UPDATE orders SET status = 'COMPLETED', closed_at = ?, updated_at = ?, discount_paise = ? WHERE id = ?`, ts, ts, discountAmount, order.id);
    await run(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`,
      uid(),
      order.id,
      "COMPLETED",
      `Invoice ${invoiceNumber} generated`,
      actor.userName,
      ts,
    );

    await logAudit({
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
    await logBusinessEvent(tenantId, order.branch_id, "INVOICE_FINALIZED", "invoice", invoiceId, { invoiceNumber, totalPaise: total }, actor.correlationId);
    if (discountPending) {
      await notify(
        tenantId,
        order.branch_id,
        `Discount approval needed · ${invoiceNumber}`,
        `${actor.userName} requested a discount of ₹${(computeDiscountAmount(input.discount!, baseSum) / 100).toFixed(2)}. Approve or reject it from Billing.`,
        "warning",
        "invoice",
        invoiceId,
      );
    }
    return { invoice: await getInvoiceDetail(tenantId, invoiceId), alreadyCreated: false, discountPending };
  });
}

export async function approveDiscount(actor: Actor, discountId: string): Promise<any> {
  return await tx(async () => {
    const discount = await get<any>(`SELECT * FROM discounts WHERE id = ? AND tenant_id = ?`, discountId, actor.tenantId);
    if (!discount) fail(404, "Discount request not found", "NOT_FOUND");
    if (discount.status !== "PENDING") fail(409, `Discount is already ${discount.status}`, "INVALID_STATE");
    const invoice = await get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, discount.invoice_id, actor.tenantId);
    if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
    if (invoice.status === "CANCELLED") fail(409, "Invoice is cancelled", "INVALID_STATE");
    if (invoice.stock_deducted) fail(409, "This invoice is already paid and cannot be discounted", "INVALID_STATE");

    const ts = now();
    const { subtotal, tax, cgst, sgst, igst } = await rebuildInvoiceItems(invoice.id, discount.amount_paise, !!invoice.tax_inclusive);
    const preRound = subtotal + tax + invoice.service_charge_paise;
    const total = roundToRupee(preRound);
    if (total < invoice.paid_paise) fail(409, "Discount would make the invoice lower than payments already received", "INVALID_STATE");
    await run(
      `UPDATE invoices SET subtotal_paise = ?, discount_paise = ?, tax_paise = ?, cgst_paise = ?, sgst_paise = ?, igst_paise = ?, round_off_paise = ?, total_paise = ?, discount_reason = ?, status = ? WHERE id = ?`,
      subtotal,
      discount.amount_paise,
      tax,
      cgst,
      sgst,
      igst,
      total - preRound,
      total,
      discount.reason ?? null,
      invoice.paid_paise === 0 ? "FINALIZED" : invoice.paid_paise >= total ? "PAID" : "PARTIALLY_PAID",
      invoice.id,
    );
    await run(`UPDATE discounts SET status = 'APPROVED', approved_by = ?, decided_at = ? WHERE id = ?`, actor.userId, ts, discount.id);
    await logAudit({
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
    await logBusinessEvent(actor.tenantId, invoice.branch_id, "DISCOUNT_APPROVED", "discount", discount.id, { invoiceId: invoice.id, amountPaise: discount.amount_paise }, actor.correlationId);
    await notify(actor.tenantId, invoice.branch_id, `Discount approved · ${invoice.invoice_number}`, `Invoice total is now ₹${(total / 100).toFixed(2)}.`, "success", "invoice", invoice.id);
    return await getInvoiceDetail(actor.tenantId, invoice.id);
  });
}

export async function rejectDiscount(actor: Actor, discountId: string, reason?: string | null): Promise<any> {
  return await tx(async () => {
    const discount = await get<any>(`SELECT * FROM discounts WHERE id = ? AND tenant_id = ?`, discountId, actor.tenantId);
    if (!discount) fail(404, "Discount request not found", "NOT_FOUND");
    if (discount.status !== "PENDING") fail(409, `Discount is already ${discount.status}`, "INVALID_STATE");
    await run(`UPDATE discounts SET status = 'REJECTED', approved_by = ?, decided_at = ?, reason = COALESCE(?, reason) WHERE id = ?`, actor.userId, now(), reason ?? null, discount.id);
    await logAudit({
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

/** Cancel a finalized invoice that has zero net collected payments (unpaid or fully refunded). Creates a credit note and reverses remaining stock. */
export async function cancelInvoice(actor: Actor, invoiceId: string, reason: string): Promise<any> {
  return await tx(async () => {
    const invoice = await get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, invoiceId, actor.tenantId);
    if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
    if (invoice.status === "CANCELLED") fail(409, "Invoice is already cancelled", "INVALID_STATE");
    const netPaid = Math.max(0, (invoice.paid_paise ?? 0) - (invoice.refunded_paise ?? 0));
    if (netPaid > 0) fail(409, "Refund recorded payments before cancelling this invoice", "PAYMENTS_EXIST");
    const pendingRefund = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM refunds WHERE invoice_id = ? AND status = 'PENDING'`, invoice.id))!.c;
    if (pendingRefund > 0) fail(409, "Resolve pending refund requests before cancelling this invoice", "REFUNDS_PENDING");
    const ts = now();
    const prefix = (await branchInvoicePrefix(actor.tenantId, invoice.branch_id)).replace(/^INV-/, "CN-");
    const noteNumber = await nextNumber(actor.tenantId, "credit_notes", "note_number", prefix);
    const creditAmount = Math.max(0, invoice.total_paise - (invoice.refunded_paise ?? 0));
    await run(
      `INSERT INTO credit_notes (id, tenant_id, branch_id, invoice_id, note_number, amount_paise, reason, kind, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      uid(),
      actor.tenantId,
      invoice.branch_id,
      invoice.id,
      noteNumber,
      creditAmount,
      reason,
      "CANCELLATION",
      actor.userId,
      ts,
    );
    const unreversedShare = invoice.total_paise > 0 ? Math.max(0, 1 - (invoice.refunded_paise ?? 0) / invoice.total_paise) : 0;
    if (invoice.stock_deducted && unreversedShare > 0.0001) {
      await applyRecipeStock({
        tenantId: actor.tenantId,
        branchId: invoice.branch_id,
        invoiceId: invoice.id,
        mode: "REVERSE",
        share: unreversedShare,
        reason: `Invoice cancellation ${invoice.invoice_number}`,
        referenceType: "CREDIT_NOTE",
        referenceId: noteNumber,
        userId: actor.userId,
      });
    }
    // Pending discounts on this invoice are rejected.
    await run(`UPDATE discounts SET status = 'REJECTED', decided_at = ? WHERE invoice_id = ? AND status = 'PENDING'`, ts, invoice.id);
    await run(`UPDATE invoices SET status = 'CANCELLED', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, ts, reason, invoice.id);
    await logAudit({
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
    await logBusinessEvent(actor.tenantId, invoice.branch_id, "INVOICE_CANCELLED", "invoice", invoice.id, { reason, creditNote: noteNumber }, actor.correlationId);
    await notify(actor.tenantId, invoice.branch_id, `Invoice cancelled · ${invoice.invoice_number}`, `${actor.userName}: ${reason}. Credit note ${noteNumber} created.`, "warning", "invoice", invoice.id);
    return await getInvoiceDetail(actor.tenantId, invoice.id);
  });
}

export async function getInvoiceDetail(tenantId: string, invoiceId: string): Promise<any> {
  const invoice = await get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, invoiceId, tenantId);
  if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
  const items = await all<any>(`SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid`, invoiceId);
  // Invoice items keep the price of modifiers, not their names. Attach the matching order-item
  // modifier names (same insertion order) so screens and thermal receipts can show them.
  if (invoice.order_id) {
    const orderItems = await all<any>(
      `SELECT modifiers_json FROM order_items WHERE order_id = ? AND tenant_id = ? AND status != 'CANCELLED' ORDER BY rowid`,
      invoice.order_id, tenantId,
    );
    for (let i = 0; i < items.length; i++) {
      const mods = safeJson<any[]>(orderItems[i]?.modifiers_json, []);
      items[i].modifiers = Array.isArray(mods) ? mods.filter((m) => (typeof m === "string" ? m : m && m.name)).map((m) => (typeof m === "string" ? { name: m } : m)) : [];
    }
  }
  const refunds = await all<any>(`SELECT * FROM refunds WHERE invoice_id = ? ORDER BY created_at DESC`, invoiceId);
  const refundedByPayment = new Map<string, number>();
  const pendingByPayment = new Map<string, number>();
  for (const r of refunds) {
    const id = String(r.payment_id);
    if (r.status === "PROCESSED") refundedByPayment.set(id, (refundedByPayment.get(id) ?? 0) + Number(r.amount_paise));
    else if (r.status === "PENDING") pendingByPayment.set(id, (pendingByPayment.get(id) ?? 0) + Number(r.amount_paise));
  }
  const payments = (await all<any>(`SELECT * FROM payments WHERE invoice_id = ? ORDER BY created_at`, invoiceId)).map((p) =>
    paymentRefundFields({
      ...p,
      refunded_paise: refundedByPayment.get(p.id) ?? 0,
      pending_refund_paise: pendingByPayment.get(p.id) ?? 0,
    }),
  );
  const creditNotes = await all<any>(`SELECT * FROM credit_notes WHERE invoice_id = ? ORDER BY created_at`, invoiceId);
  const discounts = await all<any>(
    `SELECT d.*, u.name AS requested_by_name, a.name AS approved_by_name
       FROM discounts d LEFT JOIN users u ON u.id = d.requested_by LEFT JOIN users a ON a.id = d.approved_by
      WHERE d.invoice_id = ? ORDER BY d.created_at`,
    invoiceId,
  );
  const branch = await get<any>(`SELECT id, name, code, address, city, phone, gstin, state_code FROM branches WHERE id = ?`, invoice.branch_id);
  const profile = await get<any>(
    `SELECT legal_name, trade_name, gstin, pan, address_line1, address_line2, city, state, pincode, phone, email, currency, currency_symbol, state_code, loyalty_enabled
       FROM business_profiles WHERE tenant_id = ?`,
    tenantId,
  );
  const order = invoice.order_id
    ? await get<any>(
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
  // Invoice status stays PAID/CANCELLED for accounting continuity; refund state is derived from the refunded amount.
  const refundStatus = invoice.refunded_paise <= 0 ? "NONE" : invoice.paid_paise > 0 && invoice.refunded_paise >= invoice.paid_paise ? "REFUNDED" : "PARTIALLY_REFUNDED";
  return { ...invoice, items, payments, refunds, credit_notes: creditNotes, discounts, branch, profile, order, summary: paymentSummary, refund_status: refundStatus };
}

/** Cancel any open DRAFT invoices? DRAFT lifecycle is supported by the schema; orders create FINALIZED invoices directly. */
export async function listPendingDiscounts(tenantId: string, branchId: string | null): Promise<any[]> {
  return await all<any>(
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

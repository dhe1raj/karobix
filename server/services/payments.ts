import { all, get, run, tx } from "../db";
import { logAudit, logBusinessEvent, notify } from "../lib/audit";
import { fail, now, uid } from "../lib/util";
import { applyRecipeStock } from "./inventory";
import { nextNumber } from "./numbering";
import type { Actor } from "./orders";

export type PaymentMethod = "CASH" | "UPI" | "CARD" | "OTHER";

function paymentNumber(tenantId: string): string {
  return nextNumber(tenantId, "payments", "payment_number", "PAY-");
}

function notePrefix(tenantId: string, branchId: string): string {
  const branch = get<any>(`SELECT code FROM branches WHERE id = ? AND tenant_id = ?`, branchId, tenantId);
  return `CN-${String(branch?.code ?? "BR").toUpperCase()}-`;
}

export function getPaymentDetail(tenantId: string, paymentId: string): any {
  const payment = get<any>(
    `SELECT p.*, i.invoice_number, i.total_paise AS invoice_total_paise, i.paid_paise AS invoice_paid_paise, i.status AS invoice_status
       FROM payments p JOIN invoices i ON i.id = p.invoice_id
      WHERE p.id = ? AND p.tenant_id = ?`,
    paymentId,
    tenantId,
  );
  if (!payment) fail(404, "Payment not found", "NOT_FOUND");
  return {
    ...payment,
    attempts: all<any>(`SELECT * FROM payment_attempts WHERE payment_id = ? ORDER BY created_at`, paymentId),
    refunds: all<any>(`SELECT * FROM refunds WHERE payment_id = ? ORDER BY created_at DESC`, paymentId),
  };
}

/**
 * Start or record a payment against an invoice.
 *  - provider COUNTER: cash or a payment already collected at the counter (recorded immediately, mode COUNTER).
 *  - provider SANDBOX (UPI/CARD/OTHER): creates a PENDING simulated gateway payment (mode SANDBOX).
 *    It only becomes SUCCESS after an explicit simulation callback.
 */
export function recordPayment(
  actor: Actor,
  input: { invoiceId: string; method: PaymentMethod; amountPaise: number; provider?: string | null; reference?: string | null; idempotencyKey?: string | null },
): { payment: any; duplicate: boolean } {
  return tx(() => {
    const tenantId = actor.tenantId;
    if (!["CASH", "UPI", "CARD", "OTHER"].includes(input.method)) fail(400, "Invalid payment method", "VALIDATION");
    const amount = Math.round(Number(input.amountPaise));
    if (!Number.isFinite(amount) || amount <= 0) fail(400, "Enter a payment amount greater than zero", "VALIDATION");

    if (input.idempotencyKey) {
      const existing = get<any>(`SELECT id FROM payments WHERE tenant_id = ? AND idempotency_key = ?`, tenantId, input.idempotencyKey);
      if (existing) return { payment: getPaymentDetail(tenantId, existing.id), duplicate: true };
    }

    const invoice = get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, input.invoiceId, tenantId);
    if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
    if (invoice.status === "CANCELLED") fail(409, "This invoice is cancelled", "INVALID_STATE");
    if (invoice.status === "PAID") fail(409, "This invoice is already fully paid", "ALREADY_PAID");
    if (invoice.status === "DRAFT") fail(409, "Finalize the invoice before taking payment", "INVALID_STATE");
    const due = invoice.total_paise - invoice.paid_paise;
    if (amount > due) fail(400, `Payment exceeds the balance due of ₹${(due / 100).toFixed(2)}`, "OVERPAYMENT", { duePaise: due });

    const provider = input.method === "CASH" ? "COUNTER" : input.provider === "SANDBOX" ? "SANDBOX" : "COUNTER";
    const mode = provider === "SANDBOX" ? "SANDBOX" : "COUNTER";
    const paymentId = uid();
    const ts = now();
    const isSandbox = provider === "SANDBOX";
    const gatewayOrderId = isSandbox ? `sim_order_${paymentId.replace(/-/g, "").slice(0, 16)}` : null;
    const reference = input.reference ? String(input.reference).slice(0, 120) : null;
    run(
      `INSERT INTO payments (id, tenant_id, branch_id, invoice_id, order_id, payment_number, method, provider, mode, amount_paise, status, reference, gateway_order_id, idempotency_key, collected_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      paymentId,
      tenantId,
      invoice.branch_id,
      invoice.id,
      invoice.order_id,
      paymentNumber(tenantId),
      input.method,
      isSandbox ? "SANDBOX" : input.method === "CASH" ? "CASH" : "COUNTER",
      mode,
      amount,
      "PENDING", // counter payments are confirmed right below through applyPaymentSuccess
      reference,
      gatewayOrderId,
      input.idempotencyKey ?? null,
      actor.userId,
      ts,
      ts,
    );
    run(
      `INSERT INTO payment_attempts (id, payment_id, provider, status, request_json, response_json, created_at) VALUES (?,?,?,?,?,?,?)`,
      uid(),
      paymentId,
      isSandbox ? "SANDBOX" : "COUNTER",
      isSandbox ? "CREATED" : "CAPTURED",
      JSON.stringify({ invoiceId: invoice.id, method: input.method, amountPaise: amount, mode }),
      JSON.stringify(
        isSandbox
          ? { simulated: true, gatewayOrderId, status: "pending", note: "Simulated gateway order. Not verified by any payment provider." }
          : { recordedAtCounter: true, reference, status: "captured" },
      ),
      ts,
    );
    logAudit({
      tenantId,
      branchId: invoice.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: isSandbox ? "PAYMENT_INITIATED" : "PAYMENT_RECORDED",
      entityType: "payment",
      entityId: paymentId,
      metadata: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, method: input.method, amountPaise: amount, mode, simulated: isSandbox },
      correlationId: actor.correlationId,
    });
    if (!isSandbox) applyPaymentSuccess(actor, paymentId);
    return { payment: getPaymentDetail(tenantId, paymentId), duplicate: false };
  });
}

/** Simulated gateway callback for SANDBOX payments. Real providers deliver this through signed webhooks. */
export function simulatePayment(actor: Actor, paymentId: string, outcome: "SUCCESS" | "FAILURE" | "PENDING"): any {
  return tx(() => {
    const payment = get<any>(`SELECT * FROM payments WHERE id = ? AND tenant_id = ?`, paymentId, actor.tenantId);
    if (!payment) fail(404, "Payment not found", "NOT_FOUND");
    if (payment.mode !== "SANDBOX") fail(409, "Only simulated (SANDBOX) payments can be completed with the simulator", "NOT_SANDBOX");
    if (payment.status !== "PENDING") fail(409, `Payment is already ${payment.status}`, "INVALID_STATE");
    const ts = now();
    if (outcome === "PENDING") {
      run(`INSERT INTO payment_attempts (id, payment_id, provider, status, request_json, response_json, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), paymentId, "SANDBOX", "PENDING", JSON.stringify({ outcome }), JSON.stringify({ simulated: true, status: "pending" }), ts);
      return getPaymentDetail(actor.tenantId, paymentId);
    }
    if (outcome === "FAILURE") {
      run(`UPDATE payments SET status = 'FAILED', failure_reason = ?, updated_at = ? WHERE id = ?`, "Simulated payment failure", ts, paymentId);
      run(
        `INSERT INTO payment_attempts (id, payment_id, provider, status, request_json, response_json, error, created_at) VALUES (?,?,?,?,?,?,?,?)`,
        uid(),
        paymentId,
        "SANDBOX",
        "FAILED",
        JSON.stringify({ outcome }),
        JSON.stringify({ simulated: true, status: "failed" }),
        "Simulated payment failure",
        ts,
      );
      logAudit({
        tenantId: actor.tenantId,
        branchId: payment.branch_id,
        userId: actor.userId,
        userName: actor.userName,
        eventType: "PAYMENT_FAILED",
        entityType: "payment",
        entityId: paymentId,
        metadata: { invoiceId: payment.invoice_id, amountPaise: payment.amount_paise, simulated: true },
        correlationId: actor.correlationId,
      });
      logBusinessEvent(actor.tenantId, payment.branch_id, "PAYMENT_FAILED", "payment", paymentId, { amountPaise: payment.amount_paise }, actor.correlationId);
      notify(actor.tenantId, payment.branch_id, "Payment failed (simulated)", `Payment ${payment.payment_number} of ₹${(payment.amount_paise / 100).toFixed(2)} failed. The invoice is still due.`, "error", "payment", paymentId);
      return getPaymentDetail(actor.tenantId, paymentId);
    }
    // SUCCESS
    const gatewayPaymentId = `sim_pay_${paymentId.replace(/-/g, "").slice(0, 16)}`;
    run(`UPDATE payments SET gateway_payment_id = ?, gateway_signature = ? WHERE id = ?`, gatewayPaymentId, `sim_sig_${gatewayPaymentId.slice(-10)}`, paymentId);
    run(
      `INSERT INTO payment_attempts (id, payment_id, provider, status, request_json, response_json, created_at) VALUES (?,?,?,?,?,?,?)`,
      uid(),
      paymentId,
      "SANDBOX",
      "SUCCESS",
      JSON.stringify({ outcome }),
      JSON.stringify({ simulated: true, status: "success", gatewayPaymentId }),
      ts,
    );
    applyPaymentSuccess(actor, paymentId);
    return getPaymentDetail(actor.tenantId, paymentId);
  });
}

/** Mark a PENDING payment as SUCCESS and apply all sale side effects exactly once. */
export function applyPaymentSuccess(actor: Actor, paymentId: string): void {
  return tx(() => {
    const payment = get<any>(`SELECT * FROM payments WHERE id = ? AND tenant_id = ?`, paymentId, actor.tenantId);
    if (!payment) fail(404, "Payment not found", "NOT_FOUND");
    if (payment.status === "SUCCESS") return;
    if (payment.status !== "PENDING") fail(409, `Cannot confirm a payment that is ${payment.status}`, "INVALID_STATE");
    const invoice = get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, payment.invoice_id, actor.tenantId);
    if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
    const ts = now();
    const newPaid = invoice.paid_paise + payment.amount_paise;
    const newStatus = newPaid >= invoice.total_paise ? "PAID" : "PARTIALLY_PAID";
    run(`UPDATE payments SET status = 'SUCCESS', updated_at = ? WHERE id = ?`, ts, paymentId);
    run(`UPDATE invoices SET paid_paise = ?, status = ? WHERE id = ?`, newPaid, newStatus, invoice.id);

    logAudit({
      tenantId: actor.tenantId,
      branchId: invoice.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "PAYMENT_CONFIRMED",
      entityType: "payment",
      entityId: paymentId,
      metadata: {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoice_number,
        amountPaise: payment.amount_paise,
        method: payment.method,
        provider: payment.provider,
        mode: payment.mode,
        simulated: payment.mode === "SANDBOX",
        invoiceStatus: newStatus,
      },
      correlationId: actor.correlationId,
    });
    logBusinessEvent(actor.tenantId, invoice.branch_id, "PAYMENT_SUCCEEDED", "payment", paymentId, { invoiceId: invoice.id, amountPaise: payment.amount_paise }, actor.correlationId);
    notify(
      actor.tenantId,
      invoice.branch_id,
      `Payment received · ${invoice.invoice_number}`,
      `₹${(payment.amount_paise / 100).toFixed(2)} by ${payment.method}${payment.mode === "SANDBOX" ? " (simulated)" : ""}. ${newStatus === "PAID" ? "Invoice fully paid." : `Balance ₹${((invoice.total_paise - newPaid) / 100).toFixed(2)}.`}`,
      "success",
      "invoice",
      invoice.id,
    );

    // Deduct recipe ingredients once per sale (when the first payment is confirmed).
    if (!invoice.stock_deducted) {
      applyRecipeStock({
        tenantId: actor.tenantId,
        branchId: invoice.branch_id,
        invoiceId: invoice.id,
        mode: "DEDUCT",
        share: 1,
        reason: `Sale ${invoice.invoice_number}`,
        referenceType: "INVOICE",
        referenceId: invoice.id,
        userId: actor.userId,
        correlationId: actor.correlationId,
      });
      run(`UPDATE invoices SET stock_deducted = 1 WHERE id = ?`, invoice.id);
    }

    if (newStatus === "PAID") {
      if (!invoice.loyalty_applied) {
        applyCustomerEffects(actor.tenantId, invoice, actor.userId);
        run(`UPDATE invoices SET loyalty_applied = 1 WHERE id = ?`, invoice.id);
      }
      logBusinessEvent(actor.tenantId, invoice.branch_id, "SALE_COMPLETED", "invoice", invoice.id, { invoiceNumber: invoice.invoice_number, totalPaise: invoice.total_paise }, actor.correlationId);
      notify(actor.tenantId, invoice.branch_id, `Invoice paid · ${invoice.invoice_number}`, `Invoice ${invoice.invoice_number} is fully paid (₹${(invoice.total_paise / 100).toFixed(2)}).`, "success", "invoice", invoice.id);
    }
  });
}

function applyCustomerEffects(tenantId: string, invoice: any, userId: string): void {
  if (!invoice.customer_id) return;
  const customer = get<any>(`SELECT * FROM customers WHERE id = ? AND tenant_id = ?`, invoice.customer_id, tenantId);
  if (!customer) return;
  const ts = now();
  run(
    `INSERT INTO customer_visits (id, tenant_id, customer_id, branch_id, order_id, invoice_id, spend_paise, visited_at) VALUES (?,?,?,?,?,?,?,?)`,
    uid(),
    tenantId,
    customer.id,
    invoice.branch_id,
    invoice.order_id,
    invoice.id,
    invoice.total_paise,
    ts,
  );
  run(
    `UPDATE customers SET visit_count = visit_count + 1, total_spend_paise = total_spend_paise + ?, last_visit_at = ? WHERE id = ?`,
    invoice.total_paise,
    ts,
    customer.id,
  );
  const profile = get<any>(`SELECT loyalty_enabled, loyalty_points_per_100_paise FROM business_profiles WHERE tenant_id = ?`, tenantId);
  if (profile?.loyalty_enabled && profile.loyalty_points_per_100_paise > 0) {
    const points = Math.floor(invoice.total_paise / 10000) * profile.loyalty_points_per_100_paise;
    if (points > 0) {
      run(`UPDATE customers SET loyalty_points = loyalty_points + ? WHERE id = ?`, points, customer.id);
      run(
        `INSERT INTO loyalty_transactions (id, tenant_id, customer_id, invoice_id, points_delta, type, note, created_at) VALUES (?,?,?,?,?,?,?,?)`,
        uid(),
        tenantId,
        customer.id,
        invoice.id,
        points,
        "EARN",
        `Earned on invoice ${invoice.invoice_number}`,
        ts,
      );
    }
  }
  logBusinessEvent(tenantId, invoice.branch_id, "CUSTOMER_VISIT_RECORDED", "customer", customer.id, { invoiceId: invoice.id, spendPaise: invoice.total_paise }, null);
}

/** Request a refund. Processed immediately only when the actor can approve refunds; otherwise it waits as PENDING. */
export function createRefund(
  actor: Actor,
  paymentId: string,
  amountPaise: number,
  reason: string,
  canApprove: boolean,
): any {
  return tx(() => {
    const payment = get<any>(`SELECT * FROM payments WHERE id = ? AND tenant_id = ?`, paymentId, actor.tenantId);
    if (!payment) fail(404, "Payment not found", "NOT_FOUND");
    if (payment.status !== "SUCCESS") fail(409, `Only successful payments can be refunded (this one is ${payment.status})`, "INVALID_STATE");
    const amount = Math.round(Number(amountPaise));
    if (!Number.isFinite(amount) || amount <= 0) fail(400, "Enter a refund amount greater than zero", "VALIDATION");
    const used = get<{ s: number }>(`SELECT COALESCE(SUM(amount_paise),0) AS s FROM refunds WHERE payment_id = ? AND status IN ('PENDING','PROCESSED')`, paymentId)!.s;
    const remaining = payment.amount_paise - used;
    if (amount > remaining) fail(400, `Refund exceeds the refundable balance of ₹${(remaining / 100).toFixed(2)}`, "OVER_REFUND", { remainingPaise: remaining });

    const refundId = uid();
    const refundNumber = nextNumber(actor.tenantId, "refunds", "refund_number", "REF-");
    const ts = now();
    run(
      `INSERT INTO refunds (id, tenant_id, branch_id, payment_id, invoice_id, refund_number, amount_paise, reason, status, mode, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      refundId,
      actor.tenantId,
      payment.branch_id,
      payment.id,
      payment.invoice_id,
      refundNumber,
      amount,
      reason,
      "PENDING",
      payment.mode,
      actor.userId,
      ts,
    );
    logAudit({
      tenantId: actor.tenantId,
      branchId: payment.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "REFUND_REQUESTED",
      entityType: "refund",
      entityId: refundId,
      metadata: { paymentId, invoiceId: payment.invoice_id, amountPaise: amount, reason, autoApprove: canApprove },
      correlationId: actor.correlationId,
    });
    if (canApprove) {
      processRefund(actor, refundId);
    } else {
      notify(actor.tenantId, payment.branch_id, `Refund approval needed · ${refundNumber}`, `${actor.userName} requested a refund of ₹${(amount / 100).toFixed(2)}. Reason: ${reason}`, "warning", "refund", refundId);
    }
    return getRefundDetail(actor.tenantId, refundId);
  });
}

export function getRefundDetail(tenantId: string, refundId: string): any {
  const refund = get<any>(
    `SELECT r.*, p.payment_number, p.method, p.provider, i.invoice_number, u.name AS created_by_name, a.name AS approved_by_name
       FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN invoices i ON i.id = r.invoice_id
       LEFT JOIN users u ON u.id = r.created_by LEFT JOIN users a ON a.id = r.approved_by
      WHERE r.id = ? AND r.tenant_id = ?`,
    refundId,
    tenantId,
  );
  if (!refund) fail(404, "Refund not found", "NOT_FOUND");
  return refund;
}

/** Execute a PENDING refund: marks it PROCESSED, creates a credit note and reverses stock proportionally. */
export function processRefund(actor: Actor, refundId: string): any {
  return tx(() => {
    const refund = get<any>(`SELECT * FROM refunds WHERE id = ? AND tenant_id = ?`, refundId, actor.tenantId);
    if (!refund) fail(404, "Refund not found", "NOT_FOUND");
    if (refund.status !== "PENDING") fail(409, `Refund is already ${refund.status}`, "INVALID_STATE");
    const payment = get<any>(`SELECT * FROM payments WHERE id = ? AND tenant_id = ?`, refund.payment_id, actor.tenantId);
    const invoice = get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, refund.invoice_id, actor.tenantId);
    const ts = now();
    const mode = payment.mode;
    const reference = mode === "SANDBOX" ? `sim_refund_${refund.id.replace(/-/g, "").slice(0, 16)}` : `counter_refund_${refund.refund_number}`;
    run(
      `UPDATE refunds SET status = 'PROCESSED', approved_by = ?, processed_at = ?, reference = ? WHERE id = ?`,
      actor.userId,
      ts,
      reference,
      refund.id,
    );
    const processed = get<{ s: number }>(`SELECT COALESCE(SUM(amount_paise),0) AS s FROM refunds WHERE payment_id = ? AND status = 'PROCESSED'`, payment.id)!.s;
    run(`UPDATE payments SET status = ?, updated_at = ? WHERE id = ?`, processed >= payment.amount_paise ? "REFUNDED" : "PARTIALLY_REFUNDED", ts, payment.id);
    run(`UPDATE invoices SET refunded_paise = refunded_paise + ? WHERE id = ?`, refund.amount_paise, invoice.id);

    const noteNumber = nextNumber(actor.tenantId, "credit_notes", "note_number", notePrefix(actor.tenantId, invoice.branch_id));
    run(
      `INSERT INTO credit_notes (id, tenant_id, branch_id, invoice_id, note_number, amount_paise, reason, kind, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      uid(),
      actor.tenantId,
      invoice.branch_id,
      invoice.id,
      noteNumber,
      refund.amount_paise,
      refund.reason,
      "REFUND",
      actor.userId,
      ts,
    );
    if (invoice.stock_deducted && invoice.total_paise > 0) {
      applyRecipeStock({
        tenantId: actor.tenantId,
        branchId: invoice.branch_id,
        invoiceId: invoice.id,
        mode: "REVERSE",
        share: refund.amount_paise / invoice.total_paise,
        reason: `Refund ${refund.refund_number}`,
        referenceType: "REFUND",
        referenceId: refund.id,
        userId: actor.userId,
        correlationId: actor.correlationId,
      });
    }
    logAudit({
      tenantId: actor.tenantId,
      branchId: invoice.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "REFUND_PROCESSED",
      entityType: "refund",
      entityId: refund.id,
      metadata: { refundNumber: refund.refund_number, paymentId: payment.id, invoiceId: invoice.id, amountPaise: refund.amount_paise, reason: refund.reason, mode, simulated: mode === "SANDBOX", creditNote: noteNumber },
      correlationId: actor.correlationId,
    });
    logBusinessEvent(actor.tenantId, invoice.branch_id, "REFUND_COMPLETED", "refund", refund.id, { invoiceId: invoice.id, amountPaise: refund.amount_paise }, actor.correlationId);
    notify(
      actor.tenantId,
      invoice.branch_id,
      `Refund processed · ${refund.refund_number}`,
      `₹${(refund.amount_paise / 100).toFixed(2)} refunded for invoice ${invoice.invoice_number}${mode === "SANDBOX" ? " (simulated)" : ""}. Credit note ${noteNumber} created.`,
      "warning",
      "invoice",
      invoice.id,
    );
    return getRefundDetail(actor.tenantId, refundId);
  });
}

export function rejectRefund(actor: Actor, refundId: string, reason?: string | null): any {
  return tx(() => {
    const refund = get<any>(`SELECT * FROM refunds WHERE id = ? AND tenant_id = ?`, refundId, actor.tenantId);
    if (!refund) fail(404, "Refund not found", "NOT_FOUND");
    if (refund.status !== "PENDING") fail(409, `Refund is already ${refund.status}`, "INVALID_STATE");
    run(`UPDATE refunds SET status = 'REJECTED', approved_by = ?, processed_at = ?, reason = COALESCE(?, reason) WHERE id = ?`, actor.userId, now(), reason ?? null, refund.id);
    logAudit({
      tenantId: actor.tenantId,
      branchId: refund.branch_id,
      userId: actor.userId,
      userName: actor.userName,
      eventType: "REFUND_REJECTED",
      entityType: "refund",
      entityId: refund.id,
      metadata: { refundNumber: refund.refund_number, amountPaise: refund.amount_paise, reason: reason ?? null },
      correlationId: actor.correlationId,
    });
    return getRefundDetail(actor.tenantId, refundId);
  });
}

export function listPendingRefunds(tenantId: string, branchId: string | null): any[] {
  return all<any>(
    `SELECT r.*, p.payment_number, p.method, i.invoice_number, u.name AS created_by_name
       FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN invoices i ON i.id = r.invoice_id
       LEFT JOIN users u ON u.id = r.created_by
      WHERE r.tenant_id = ? AND r.status = 'PENDING' AND (? IS NULL OR r.branch_id = ?)
      ORDER BY r.created_at DESC`,
    tenantId,
    branchId,
    branchId,
  );
}

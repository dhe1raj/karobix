import { all, dbDriver, get, run, tx } from "../db";
import { logAudit, logBusinessEvent, notify } from "../lib/audit";
import { fail, now, uid } from "../lib/util";
import { applyRecipeStock } from "./inventory";
import { nextNumber } from "./numbering";
import type { Actor } from "./orders";

export type PaymentMethod = "CASH" | "UPI" | "CARD" | "OTHER";

async function paymentNumber(tenantId: string): Promise<string> {
  return await nextNumber(tenantId, "payments", "payment_number", "PAY-");
}

async function notePrefix(tenantId: string, branchId: string): Promise<string> {
  const branch = await get<any>(`SELECT code FROM branches WHERE id = ? AND tenant_id = ?`, branchId, tenantId);
  return `CN-${String(branch?.code ?? "BR").toUpperCase()}-`;
}

/** Add derived refund amounts to a payment row. Always integer paise. */
export function paymentRefundFields(row: any): any {
  const amount = Math.trunc(Number(row.amount_paise ?? 0));
  const refunded = Math.trunc(Number(row.refunded_paise ?? 0));
  const pending = Math.trunc(Number(row.pending_refund_paise ?? 0));
  // Remaining refundable = original successful payment - sum of successfully completed (PROCESSED) refunds.
  const refundable = Math.max(0, amount - refunded);
  return {
    ...row,
    refunded_paise: refunded,
    pending_refund_paise: pending,
    refundable_paise: refundable,
    available_refund_paise: Math.max(0, refundable - pending),
    refund_status: refunded <= 0 ? "NONE" : refunded >= amount ? "REFUNDED" : "PARTIALLY_REFUNDED",
  };
}

export async function getPaymentDetail(tenantId: string, paymentId: string): Promise<any> {
  const payment = await get<any>(
    `SELECT p.*, i.invoice_number, i.total_paise AS invoice_total_paise, i.paid_paise AS invoice_paid_paise, i.status AS invoice_status
       FROM payments p JOIN invoices i ON i.id = p.invoice_id
      WHERE p.id = ? AND p.tenant_id = ?`,
    paymentId,
    tenantId,
  );
  if (!payment) fail(404, "Payment not found", "NOT_FOUND");
  const refunds = await all<any>(`SELECT * FROM refunds WHERE payment_id = ? ORDER BY created_at DESC`, paymentId);
  const refunded = refunds.filter((r) => r.status === "PROCESSED").reduce((s, r) => s + Number(r.amount_paise), 0);
  const pending = refunds.filter((r) => r.status === "PENDING").reduce((s, r) => s + Number(r.amount_paise), 0);
  return {
    ...paymentRefundFields({ ...payment, refunded_paise: refunded, pending_refund_paise: pending }),
    attempts: await all<any>(`SELECT * FROM payment_attempts WHERE payment_id = ? ORDER BY created_at`, paymentId),
    refunds,
  };
}

/** Lock the payment row for the rest of the transaction. SQLite transactions are already serialized with BEGIN IMMEDIATE. */
async function lockPayment(tenantId: string, paymentId: string): Promise<any> {
  const lockClause = dbDriver() === "postgres" ? " FOR UPDATE" : "";
  return await get<any>(`SELECT * FROM payments WHERE id = ? AND tenant_id = ?${lockClause}`, paymentId, tenantId);
}

async function refundTotals(paymentId: string): Promise<{ processed: number; pending: number }> {
  const row = await get<any>(
    `SELECT COALESCE(SUM(CASE WHEN status = 'PROCESSED' THEN amount_paise ELSE 0 END),0) AS processed,
            COALESCE(SUM(CASE WHEN status = 'PENDING' THEN amount_paise ELSE 0 END),0) AS pending
       FROM refunds WHERE payment_id = ?`,
    paymentId,
  );
  return { processed: Number(row?.processed ?? 0), pending: Number(row?.pending ?? 0) };
}

function isUniqueViolation(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? "");
  return /\[23505\]|UNIQUE constraint failed/i.test(message);
}

type RefundOperation = { ok: true; reference: string; simulated: boolean } | { ok: false; error: string };

/**
 * Perform the money-movement step for an approved refund.
 * COUNTER refunds are recorded by staff at the counter; SANDBOX refunds are simulations.
 * LIVE gateway refunds are not implemented, so they fail safely instead of pretending success.
 */
async function executeRefundOperation(payment: any, refund: any, simulateOutcome?: "SUCCESS" | "FAILURE"): Promise<RefundOperation> {
  if (payment.mode === "SANDBOX") {
    if (simulateOutcome === "FAILURE") return { ok: false, error: "Simulated sandbox refund failure. No money was refunded." };
    return { ok: true, reference: `sim_refund_${refund.id.replace(/-/g, "").slice(0, 16)}`, simulated: true };
  }
  if (payment.mode === "COUNTER") {
    return { ok: true, reference: `counter_refund_${refund.refund_number}`, simulated: false };
  }
  return { ok: false, error: "Live gateway refunds are not enabled in this build. No money was refunded." };
}

/**
 * Start or record a payment against an invoice.
 *  - provider COUNTER: cash or a payment already collected at the counter (recorded immediately, mode COUNTER).
 *  - provider SANDBOX (UPI/CARD/OTHER): creates a PENDING simulated gateway payment (mode SANDBOX).
 *    It only becomes SUCCESS after an explicit simulation callback.
 */
export async function recordPayment(
  actor: Actor,
  input: { invoiceId: string; method: PaymentMethod; amountPaise: number; provider?: string | null; reference?: string | null; idempotencyKey?: string | null },
): Promise<{ payment: any; duplicate: boolean }> {
  return await tx(async () => {
    const tenantId = actor.tenantId;
    if (!["CASH", "UPI", "CARD", "OTHER"].includes(input.method)) fail(400, "Invalid payment method", "VALIDATION");
    const amount = Math.round(Number(input.amountPaise));
    if (!Number.isFinite(amount) || amount <= 0) fail(400, "Enter a payment amount greater than zero", "VALIDATION");

    if (input.idempotencyKey) {
      const existing = await get<any>(`SELECT id FROM payments WHERE tenant_id = ? AND idempotency_key = ?`, tenantId, input.idempotencyKey);
      if (existing) return { payment: await getPaymentDetail(tenantId, existing.id), duplicate: true };
    }

    const invoice = await get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, input.invoiceId, tenantId);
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
    await run(
      `INSERT INTO payments (id, tenant_id, branch_id, invoice_id, order_id, payment_number, method, provider, mode, amount_paise, status, reference, gateway_order_id, idempotency_key, collected_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      paymentId,
      tenantId,
      invoice.branch_id,
      invoice.id,
      invoice.order_id,
      await paymentNumber(tenantId),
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
    await run(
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
    await logAudit({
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
    if (!isSandbox) await applyPaymentSuccess(actor, paymentId);
    return { payment: await getPaymentDetail(tenantId, paymentId), duplicate: false };
  });
}

/** Simulated gateway callback for SANDBOX payments. Real providers deliver this through signed webhooks. */
export async function simulatePayment(actor: Actor, paymentId: string, outcome: "SUCCESS" | "FAILURE" | "PENDING"): Promise<any> {
  return await tx(async () => {
    const payment = await get<any>(`SELECT * FROM payments WHERE id = ? AND tenant_id = ?`, paymentId, actor.tenantId);
    if (!payment) fail(404, "Payment not found", "NOT_FOUND");
    if (payment.mode !== "SANDBOX") fail(409, "Only simulated (SANDBOX) payments can be completed with the simulator", "NOT_SANDBOX");
    if (payment.status !== "PENDING") fail(409, `Payment is already ${payment.status}`, "INVALID_STATE");
    const ts = now();
    if (outcome === "PENDING") {
      await run(`INSERT INTO payment_attempts (id, payment_id, provider, status, request_json, response_json, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), paymentId, "SANDBOX", "PENDING", JSON.stringify({ outcome }), JSON.stringify({ simulated: true, status: "pending" }), ts);
      return await getPaymentDetail(actor.tenantId, paymentId);
    }
    if (outcome === "FAILURE") {
      await run(`UPDATE payments SET status = 'FAILED', failure_reason = ?, updated_at = ? WHERE id = ?`, "Simulated payment failure", ts, paymentId);
      await run(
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
      await logAudit({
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
      await logBusinessEvent(actor.tenantId, payment.branch_id, "PAYMENT_FAILED", "payment", paymentId, { amountPaise: payment.amount_paise }, actor.correlationId);
      await notify(actor.tenantId, payment.branch_id, "Payment failed (simulated)", `Payment ${payment.payment_number} of ₹${(payment.amount_paise / 100).toFixed(2)} failed. The invoice is still due.`, "error", "payment", paymentId);
      return await getPaymentDetail(actor.tenantId, paymentId);
    }
    // SUCCESS
    const gatewayPaymentId = `sim_pay_${paymentId.replace(/-/g, "").slice(0, 16)}`;
    await run(`UPDATE payments SET gateway_payment_id = ?, gateway_signature = ? WHERE id = ?`, gatewayPaymentId, `sim_sig_${gatewayPaymentId.slice(-10)}`, paymentId);
    await run(
      `INSERT INTO payment_attempts (id, payment_id, provider, status, request_json, response_json, created_at) VALUES (?,?,?,?,?,?,?)`,
      uid(),
      paymentId,
      "SANDBOX",
      "SUCCESS",
      JSON.stringify({ outcome }),
      JSON.stringify({ simulated: true, status: "success", gatewayPaymentId }),
      ts,
    );
    await applyPaymentSuccess(actor, paymentId);
    return await getPaymentDetail(actor.tenantId, paymentId);
  });
}

/** Mark a PENDING payment as SUCCESS and apply all sale side effects exactly once. */
export async function applyPaymentSuccess(actor: Actor, paymentId: string): Promise<void> {
  return await tx(async () => {
    const payment = await get<any>(`SELECT * FROM payments WHERE id = ? AND tenant_id = ?`, paymentId, actor.tenantId);
    if (!payment) fail(404, "Payment not found", "NOT_FOUND");
    if (payment.status === "SUCCESS") return;
    if (payment.status !== "PENDING") fail(409, `Cannot confirm a payment that is ${payment.status}`, "INVALID_STATE");
    const invoice = await get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, payment.invoice_id, actor.tenantId);
    if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
    const ts = now();
    const newPaid = invoice.paid_paise + payment.amount_paise;
    const newStatus = newPaid >= invoice.total_paise ? "PAID" : "PARTIALLY_PAID";
    await run(`UPDATE payments SET status = 'SUCCESS', updated_at = ? WHERE id = ?`, ts, paymentId);
    await run(`UPDATE invoices SET paid_paise = ?, status = ? WHERE id = ?`, newPaid, newStatus, invoice.id);

    await logAudit({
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
    await logBusinessEvent(actor.tenantId, invoice.branch_id, "PAYMENT_SUCCEEDED", "payment", paymentId, { invoiceId: invoice.id, amountPaise: payment.amount_paise }, actor.correlationId);
    await notify(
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
      await applyRecipeStock({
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
      await run(`UPDATE invoices SET stock_deducted = 1 WHERE id = ?`, invoice.id);
    }

    if (newStatus === "PAID") {
      if (!invoice.loyalty_applied) {
        await applyCustomerEffects(actor.tenantId, invoice, actor.userId);
        await run(`UPDATE invoices SET loyalty_applied = 1 WHERE id = ?`, invoice.id);
      }
      await logBusinessEvent(actor.tenantId, invoice.branch_id, "SALE_COMPLETED", "invoice", invoice.id, { invoiceNumber: invoice.invoice_number, totalPaise: invoice.total_paise }, actor.correlationId);
      await notify(actor.tenantId, invoice.branch_id, `Invoice paid · ${invoice.invoice_number}`, `Invoice ${invoice.invoice_number} is fully paid (₹${(invoice.total_paise / 100).toFixed(2)}).`, "success", "invoice", invoice.id);
    }
  });
}

async function applyCustomerEffects(tenantId: string, invoice: any, userId: string): Promise<void> {
  if (!invoice.customer_id) return;
  const customer = await get<any>(`SELECT * FROM customers WHERE id = ? AND tenant_id = ?`, invoice.customer_id, tenantId);
  if (!customer) return;
  const ts = now();
  await run(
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
  await run(
    `UPDATE customers SET visit_count = visit_count + 1, total_spend_paise = total_spend_paise + ?, last_visit_at = ? WHERE id = ?`,
    invoice.total_paise,
    ts,
    customer.id,
  );
  const profile = await get<any>(`SELECT loyalty_enabled, loyalty_points_per_100_paise FROM business_profiles WHERE tenant_id = ?`, tenantId);
  if (profile?.loyalty_enabled && profile.loyalty_points_per_100_paise > 0) {
    const points = Math.floor(invoice.total_paise / 10000) * profile.loyalty_points_per_100_paise;
    if (points > 0) {
      await run(`UPDATE customers SET loyalty_points = loyalty_points + ? WHERE id = ?`, points, customer.id);
      await run(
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
  await logBusinessEvent(tenantId, invoice.branch_id, "CUSTOMER_VISIT_RECORDED", "customer", customer.id, { invoiceId: invoice.id, spendPaise: invoice.total_paise }, null);
}

/**
 * Request a refund. Processed immediately only when the actor can approve refunds; otherwise it waits as PENDING.
 * Eligibility is based on the original captured payment and the remaining refundable balance, not only on payment.status.
 */
export async function createRefund(
  actor: Actor,
  paymentId: string,
  amountPaise: number,
  reason: string,
  canApprove: boolean,
  idempotencyKeyInput?: string | null,
): Promise<{ refund: any; duplicate: boolean }> {
  const idempotencyKey = idempotencyKeyInput ? String(idempotencyKeyInput).trim().slice(0, 100) : null;
  const existingRefundForKey = async (): Promise<any> => {
    if (!idempotencyKey) return undefined;
    return await get<any>(`SELECT * FROM refunds WHERE tenant_id = ? AND idempotency_key = ?`, actor.tenantId, idempotencyKey);
  };
  const duplicateResult = async (existing: any): Promise<{ refund: any; duplicate: boolean }> => {
    if (existing.payment_id !== paymentId) {
      fail(409, "This idempotency key was already used for another refund request", "IDEMPOTENCY_CONFLICT");
    }
    return { refund: await getRefundDetail(actor.tenantId, existing.id), duplicate: true };
  };

  const initial = await existingRefundForKey();
  if (initial) return await duplicateResult(initial);

  try {
    return await tx(async () => {
      // Lock the payment row so concurrent refund requests are serialized (PostgreSQL).
      const payment = await lockPayment(actor.tenantId, paymentId);
      if (!payment) fail(404, "Payment not found", "NOT_FOUND");
      const replay = await existingRefundForKey();
      if (replay) return await duplicateResult(replay);

      const amount = Number(amountPaise);
      if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) {
        fail(400, "Enter a refund amount greater than zero", "VALIDATION");
      }

      const totals = await refundTotals(payment.id);
      const remaining = payment.amount_paise - totals.processed;
      const available = remaining - totals.pending;
      if (payment.status === "REFUNDED" || remaining <= 0) {
        fail(409, "This payment is already fully refunded", "ALREADY_REFUNDED", { remainingPaise: 0, pendingPaise: totals.pending, availablePaise: 0 });
      }
      if (!["SUCCESS", "PARTIALLY_REFUNDED"].includes(payment.status)) {
        fail(409, `Only successful payments can be refunded (this one is ${payment.status})`, "INVALID_STATE");
      }
      if (amount > available) {
        if (totals.pending > 0 && amount <= remaining) {
          fail(409, `Only ₹${(Math.max(0, available) / 100).toFixed(2)} is available now because ₹${(totals.pending / 100).toFixed(2)} is already pending approval`, "REFUND_PENDING", {
            remainingPaise: remaining,
            pendingPaise: totals.pending,
            availablePaise: Math.max(0, available),
          });
        }
        fail(400, `Refund exceeds the refundable balance of ₹${(Math.max(0, remaining) / 100).toFixed(2)}`, "OVER_REFUND", {
          remainingPaise: remaining,
          pendingPaise: totals.pending,
          availablePaise: Math.max(0, available),
        });
      }

      const refundId = uid();
      const refundNumber = await nextNumber(actor.tenantId, "refunds", "refund_number", "REF-");
      const ts = now();
      await run(
        `INSERT INTO refunds (id, tenant_id, branch_id, payment_id, invoice_id, refund_number, amount_paise, reason, status, mode, created_by, created_at, idempotency_key)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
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
        idempotencyKey,
      );
      await logAudit({
        tenantId: actor.tenantId,
        branchId: payment.branch_id,
        userId: actor.userId,
        userName: actor.userName,
        eventType: "REFUND_REQUESTED",
        entityType: "refund",
        entityId: refundId,
        metadata: { paymentId, invoiceId: payment.invoice_id, amountPaise: amount, reason, autoApprove: canApprove, idempotencyKey },
        correlationId: actor.correlationId,
      });
      if (canApprove) {
        const processed = await processRefundInTx(actor, refundId);
        return { refund: processed, duplicate: false };
      }
      await notify(actor.tenantId, payment.branch_id, `Refund approval needed · ${refundNumber}`, `${actor.userName} requested a refund of ₹${(amount / 100).toFixed(2)}. Reason: ${reason}`, "warning", "refund", refundId);
      return { refund: await getRefundDetail(actor.tenantId, refundId), duplicate: false };
    });
  } catch (err) {
    // A concurrent request with the same idempotency key can hit the unique index. Return the original refund.
    if (idempotencyKey && isUniqueViolation(err)) {
      const existing = await existingRefundForKey();
      if (existing) return await duplicateResult(existing);
    }
    throw err;
  }
}

export async function getRefundDetail(tenantId: string, refundId: string): Promise<any> {
  const refund = await get<any>(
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

async function processRefundInTx(actor: Actor, refundId: string, simulateOutcome?: "SUCCESS" | "FAILURE"): Promise<any> {
  const initial = await get<any>(`SELECT * FROM refunds WHERE id = ? AND tenant_id = ?`, refundId, actor.tenantId);
  if (!initial) fail(404, "Refund not found", "NOT_FOUND");
  if (initial.status !== "PENDING") fail(409, `Refund is already ${initial.status}`, "INVALID_STATE");

  const payment = await lockPayment(actor.tenantId, initial.payment_id);
  if (!payment) fail(404, "Payment not found", "NOT_FOUND");
  // Re-read after the payment lock so a concurrent approve/reject cannot process the same refund twice.
  const refund = await get<any>(`SELECT * FROM refunds WHERE id = ? AND tenant_id = ?`, refundId, actor.tenantId);
  if (!refund) fail(404, "Refund not found", "NOT_FOUND");
  if (refund.status !== "PENDING") fail(409, `Refund is already ${refund.status}`, "INVALID_STATE");
  const invoice = await get<any>(`SELECT * FROM invoices WHERE id = ? AND tenant_id = ?`, refund.invoice_id, actor.tenantId);
  if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
  if (simulateOutcome === "FAILURE" && payment.mode !== "SANDBOX") {
    fail(400, "Simulated refund failure is only available for sandbox payments", "NOT_SANDBOX");
  }

  const ts = now();
  const totals = await refundTotals(payment.id);
  const remaining = payment.amount_paise - totals.processed;
  const otherPending = totals.pending - refund.amount_paise;
  const availableForThis = remaining - otherPending;

  let failure: string | null = null;
  if (payment.status === "REFUNDED" || remaining <= 0) failure = "Payment is already fully refunded";
  else if (!["SUCCESS", "PARTIALLY_REFUNDED"].includes(payment.status)) failure = `Only successful payments can be refunded (this one is ${payment.status})`;
  else if (refund.amount_paise > availableForThis) {
    failure = `Refund exceeds the refundable balance of ₹${(Math.max(0, availableForThis) / 100).toFixed(2)}`;
  }

  if (!failure) {
    // Do not mark the refund PROCESSED until the actual money-movement step succeeds.
    const operation = await executeRefundOperation(payment, refund, simulateOutcome);
    if (!operation.ok) failure = operation.error;
    else {
      await run(
        `UPDATE refunds SET status = 'PROCESSED', approved_by = ?, processed_at = ?, reference = ?, failure_reason = NULL WHERE id = ? AND status = 'PENDING'`,
        actor.userId,
        ts,
        operation.reference,
        refund.id,
      );
      const processedTotal = totals.processed + refund.amount_paise;
      if (processedTotal > payment.amount_paise) fail(409, "Refund exceeds the original payment amount", "OVER_REFUND");
      const mode = payment.mode;
      const paymentStatus = processedTotal >= payment.amount_paise ? "REFUNDED" : "PARTIALLY_REFUNDED";
      await run(`UPDATE payments SET status = ?, updated_at = ? WHERE id = ?`, paymentStatus, ts, payment.id);
      await run(`UPDATE invoices SET refunded_paise = refunded_paise + ? WHERE id = ?`, refund.amount_paise, invoice.id);

      const noteNumber = await nextNumber(actor.tenantId, "credit_notes", "note_number", await notePrefix(actor.tenantId, invoice.branch_id));
      await run(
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
        await applyRecipeStock({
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
      if (invoice.customer_id && invoice.loyalty_applied) {
        const customer = await get<any>(`SELECT * FROM customers WHERE id = ? AND tenant_id = ?`, invoice.customer_id, actor.tenantId);
        if (customer) {
          const spendReversal = Math.min(customer.total_spend_paise, refund.amount_paise);
          const earned = (await get<{ s: number }>(
            `SELECT COALESCE(SUM(points_delta),0) AS s FROM loyalty_transactions WHERE tenant_id = ? AND customer_id = ? AND invoice_id = ? AND type = 'EARN'`,
            actor.tenantId,
            customer.id,
            invoice.id,
          ))!.s;
          const pointsToReverse =
            earned > 0 && invoice.total_paise > 0
              ? Math.min(customer.loyalty_points, Math.round((earned * refund.amount_paise) / invoice.total_paise))
              : 0;
          await run(
            `UPDATE customers SET total_spend_paise = MAX(0, total_spend_paise - ?), loyalty_points = MAX(0, loyalty_points - ?) WHERE id = ?`,
            spendReversal,
            pointsToReverse,
            customer.id,
          );
          if (pointsToReverse > 0) {
            await run(
              `INSERT INTO loyalty_transactions (id, tenant_id, customer_id, invoice_id, points_delta, type, note, created_at) VALUES (?,?,?,?,?,?,?,?)`,
              uid(),
              actor.tenantId,
              customer.id,
              invoice.id,
              -pointsToReverse,
              "ADJUST",
              `Reversed on refund ${refund.refund_number}`,
              ts,
            );
          }
        }
      }
      await logAudit({
        tenantId: actor.tenantId,
        branchId: invoice.branch_id,
        userId: actor.userId,
        userName: actor.userName,
        eventType: "REFUND_PROCESSED",
        entityType: "refund",
        entityId: refund.id,
        metadata: { refundNumber: refund.refund_number, paymentId: payment.id, invoiceId: invoice.id, amountPaise: refund.amount_paise, reason: refund.reason, mode, simulated: mode === "SANDBOX", creditNote: noteNumber, paymentStatus },
        correlationId: actor.correlationId,
      });
      await logBusinessEvent(actor.tenantId, invoice.branch_id, "REFUND_COMPLETED", "refund", refund.id, { invoiceId: invoice.id, amountPaise: refund.amount_paise }, actor.correlationId);
      await notify(
        actor.tenantId,
        invoice.branch_id,
        `Refund processed · ${refund.refund_number}`,
        `₹${(refund.amount_paise / 100).toFixed(2)} refunded for invoice ${invoice.invoice_number}${mode === "SANDBOX" ? " (simulated)" : ""}. Credit note ${noteNumber} created.`,
        "warning",
        "invoice",
        invoice.id,
      );
      return await getRefundDetail(actor.tenantId, refundId);
    }
  }

  // The payment operation did not succeed. Record the failed attempt without changing payment or invoice amounts.
  await run(
    `UPDATE refunds SET status = 'FAILED', approved_by = ?, failure_reason = ? WHERE id = ? AND status = 'PENDING'`,
    actor.userId,
    failure,
    refund.id,
  );
  await logAudit({
    tenantId: actor.tenantId,
    branchId: invoice.branch_id,
    userId: actor.userId,
    userName: actor.userName,
    eventType: "REFUND_FAILED",
    entityType: "refund",
    entityId: refund.id,
    metadata: { refundNumber: refund.refund_number, paymentId: payment.id, invoiceId: invoice.id, amountPaise: refund.amount_paise, reason: failure, mode: payment.mode, simulated: payment.mode === "SANDBOX" },
    correlationId: actor.correlationId,
  });
  await logBusinessEvent(actor.tenantId, invoice.branch_id, "REFUND_FAILED", "refund", refund.id, { invoiceId: invoice.id, amountPaise: refund.amount_paise, error: failure }, actor.correlationId);
  await notify(
    actor.tenantId,
    invoice.branch_id,
    `Refund failed · ${refund.refund_number}`,
    `₹${(refund.amount_paise / 100).toFixed(2)} was not refunded for invoice ${invoice.invoice_number}. ${failure}`,
    "error",
    "refund",
    refund.id,
  );
  return await getRefundDetail(actor.tenantId, refundId);
}

/** Execute a PENDING refund: marks it PROCESSED only when the payment operation succeeds, then creates a credit note and reverses stock proportionally. */
export async function processRefund(actor: Actor, refundId: string, options?: { simulateOutcome?: "SUCCESS" | "FAILURE" }): Promise<any> {
  return await tx(async () => await processRefundInTx(actor, refundId, options?.simulateOutcome));
}

export async function rejectRefund(actor: Actor, refundId: string, reason?: string | null): Promise<any> {
  return await tx(async () => {
    const initial = await get<any>(`SELECT * FROM refunds WHERE id = ? AND tenant_id = ?`, refundId, actor.tenantId);
    if (!initial) fail(404, "Refund not found", "NOT_FOUND");
    const payment = await lockPayment(actor.tenantId, initial.payment_id);
    if (!payment) fail(404, "Payment not found", "NOT_FOUND");
    const refund = await get<any>(`SELECT * FROM refunds WHERE id = ? AND tenant_id = ?`, refundId, actor.tenantId);
    if (!refund) fail(404, "Refund not found", "NOT_FOUND");
    if (refund.status !== "PENDING") fail(409, `Refund is already ${refund.status}`, "INVALID_STATE");
    await run(`UPDATE refunds SET status = 'REJECTED', approved_by = ?, processed_at = ?, reason = COALESCE(?, reason) WHERE id = ?`, actor.userId, now(), reason ?? null, refund.id);
    await logAudit({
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
    return await getRefundDetail(actor.tenantId, refundId);
  });
}

export async function listPendingRefunds(tenantId: string, branchId: string | null): Promise<any[]> {
  return await all<any>(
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

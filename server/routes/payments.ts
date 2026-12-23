import { Hono } from "hono";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { all, get, run } from "../db";
import { audit, logAudit, logBusinessEvent } from "../lib/audit";
import { actorFrom, can, perm, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail, istDate, istDayEnd, istDayStart, now, optStr, reqBool, reqInt, reqStr, uid } from "../lib/util";
import {
  createRefund, getPaymentDetail, getRefundDetail, listPendingRefunds, processRefund, recordPayment, rejectRefund, simulatePayment, applyPaymentSuccess,
  type PaymentMethod,
} from "../services/payments";

const paymentRoutes = new Hono<AppEnv>();

paymentRoutes.get("/api/payments", perm("payments.view"), (c) => {
  const auth = c.get("auth")!;
  const branchId = resolveBranchFilter(auth, c.req.query("branchId"));
  const status = c.req.query("status");
  const method = c.req.query("method");
  const mode = c.req.query("mode");
  const from = c.req.query("from");
  const to = c.req.query("to");
  const q = (c.req.query("q") ?? "").trim();
  const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 50) || 50));
  const offset = Math.max(0, Number(c.req.query("offset") ?? 0) || 0);
  const where: string[] = ["p.tenant_id = ?"];
  const params: any[] = [auth.tenantId];
  if (branchId) {
    where.push("p.branch_id = ?");
    params.push(branchId);
  }
  if (status && status !== "ALL") {
    where.push("p.status = ?");
    params.push(status);
  }
  if (method && method !== "ALL") {
    where.push("p.method = ?");
    params.push(method);
  }
  if (mode && mode !== "ALL") {
    where.push("p.mode = ?");
    params.push(mode);
  }
  if (from) {
    where.push("p.created_at >= ?");
    params.push(istDayStart(String(from)));
  }
  if (to) {
    where.push("p.created_at <= ?");
    params.push(istDayEnd(String(to)));
  }
  if (q) {
    where.push("(p.payment_number LIKE ? OR i.invoice_number LIKE ? OR p.reference LIKE ? OR p.gateway_payment_id LIKE ? OR p.gateway_order_id LIKE ? OR i.customer_name LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const base = `FROM payments p JOIN invoices i ON i.id = p.invoice_id LEFT JOIN branches b ON b.id = p.branch_id LEFT JOIN users u ON u.id = p.collected_by WHERE ${where.join(" AND ")}`;
  const summary = get<any>(
    `SELECT COUNT(*) AS count,
            COALESCE(SUM(CASE WHEN p.status = 'SUCCESS' THEN p.amount_paise ELSE 0 END),0) AS success_paise,
            COALESCE(SUM(CASE WHEN p.status = 'PENDING' THEN p.amount_paise ELSE 0 END),0) AS pending_paise,
            COALESCE(SUM(CASE WHEN p.status = 'FAILED' THEN p.amount_paise ELSE 0 END),0) AS failed_paise
     ${base}`,
    ...params,
  );
  const items = all<any>(
    `SELECT p.*, i.invoice_number, i.customer_name, i.status AS invoice_status, b.name AS branch_name, u.name AS collected_by_name,
            (SELECT COALESCE(SUM(r.amount_paise),0) FROM refunds r WHERE r.payment_id = p.id AND r.status = 'PROCESSED') AS refunded_paise
     ${base} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  return c.json({ ok: true, items, total: summary.count, summary, limit, offset });
});

// NOTE: static paths must be registered before /api/payments/:id
paymentRoutes.get("/api/payments/reconciliation", perm("payments.view"), (c) => {
  const auth = c.get("auth")!;
  const branchId = resolveBranchFilter(auth, c.req.query("branchId"));
  const from = String(c.req.query("from") || istDate());
  const to = String(c.req.query("to") || istDate());
  const start = istDayStart(from);
  const end = istDayEnd(to);
  const byProvider = all<any>(
    `SELECT provider, mode, method, status, COUNT(*) AS count, COALESCE(SUM(amount_paise),0) AS amount_paise
       FROM payments WHERE tenant_id = ? AND (? IS NULL OR branch_id = ?) AND created_at BETWEEN ? AND ?
        AND status IN ('SUCCESS','PARTIALLY_REFUNDED','REFUNDED','PENDING','FAILED')
      GROUP BY provider, mode, method, status ORDER BY provider, method`,
    auth.tenantId, branchId, branchId, start, end,
  );
  const refundsByMode = all<any>(
    `SELECT mode, COUNT(*) AS count, COALESCE(SUM(amount_paise),0) AS amount_paise
       FROM refunds WHERE tenant_id = ? AND status = 'PROCESSED' AND (? IS NULL OR branch_id = ?) AND processed_at BETWEEN ? AND ?
      GROUP BY mode`,
    auth.tenantId, branchId, branchId, start, end,
  );
  const settlements = all<any>(
    `SELECT * FROM payment_reconciliations WHERE tenant_id = ? AND (? IS NULL OR branch_id = ?) ORDER BY created_at DESC LIMIT 50`,
    auth.tenantId, branchId, branchId,
  );
  const providerTotals: Record<string, { provider: string; mode: string; count: number; collectedPaise: number; pendingPaise: number; failedPaise: number; refundedPaise: number }> = {};
  for (const row of byProvider) {
    const key = `${row.provider}|${row.mode}`;
    if (!providerTotals[key]) providerTotals[key] = { provider: row.provider, mode: row.mode, count: 0, collectedPaise: 0, pendingPaise: 0, failedPaise: 0, refundedPaise: 0 };
    const t = providerTotals[key];
    if (["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(row.status)) {
      t.count += row.count;
      t.collectedPaise += row.amount_paise;
    } else if (row.status === "PENDING") t.pendingPaise += row.amount_paise;
    else t.failedPaise += row.amount_paise;
  }
  for (const r of refundsByMode) {
    for (const t of Object.values(providerTotals)) {
      if ((r.mode === "SANDBOX" && t.provider === "SANDBOX") || (r.mode === "COUNTER" && t.provider !== "SANDBOX")) t.refundedPaise += r.amount_paise;
    }
  }
  return c.json({ ok: true, from, to, providers: Object.values(providerTotals), refunds: refundsByMode, settlements, notes: "SANDBOX payments and refunds are simulated and are not verified by any payment provider. COUNTER entries were recorded by staff." });
});

paymentRoutes.get("/api/payments/:id", perm("payments.view"), (c) => {
  const auth = c.get("auth")!;
  const payment = getPaymentDetail(auth.tenantId!, c.req.param("id"));
  if (auth.roleScope === "branch" && payment.branch_id !== auth.branchId) fail(403, "This payment belongs to another branch", "FORBIDDEN");
  return c.json({ ok: true, payment });
});

paymentRoutes.post("/api/invoices/:id/payments", perm("payments.create"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const invoice = get<any>(`SELECT id, branch_id FROM invoices WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && invoice.branch_id !== auth.branchId) fail(403, "This invoice belongs to another branch", "FORBIDDEN");
  const method = String(body.method ?? "CASH") as PaymentMethod;
  const amountPaise = reqInt(body, "amountPaise", { min: 1, max: 1_000_000_000 });
  const res = recordPayment({ ...actorFrom(c), branchId: invoice.branch_id }, {
    invoiceId: invoice.id,
    method,
    amountPaise,
    provider: optStr(body, "provider"),
    reference: optStr(body, "reference", { max: 120 }),
    idempotencyKey: optStr(body, "idempotencyKey", { max: 100 }),
  });
  return c.json({ ok: true, payment: res.payment, duplicate: res.duplicate }, res.duplicate ? 200 : 201);
});

paymentRoutes.post("/api/payments/:id/simulate", perm("payments.create"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const outcome = String(body.outcome ?? "").toUpperCase();
  if (!["SUCCESS", "FAILURE", "PENDING"].includes(outcome)) fail(400, "Outcome must be SUCCESS, FAILURE or PENDING", "VALIDATION");
  const row = get<any>(`SELECT id, branch_id FROM payments WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!row) fail(404, "Payment not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id !== auth.branchId) fail(403, "This payment belongs to another branch", "FORBIDDEN");
  const payment = simulatePayment({ ...actorFrom(c), branchId: row.branch_id }, row.id, outcome as any);
  return c.json({ ok: true, payment });
});

// ---------- Refunds ----------
paymentRoutes.post("/api/payments/:id/refunds", perm("payments.refund"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const row = get<any>(`SELECT id, branch_id FROM payments WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!row) fail(404, "Payment not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id !== auth.branchId) fail(403, "This payment belongs to another branch", "FORBIDDEN");
  const amountPaise = reqInt(body, "amountPaise", { min: 1, max: 1_000_000_000 });
  const reason = reqStr(body, "reason", { min: 3, max: 240 });
  const refund = createRefund({ ...actorFrom(c), branchId: row.branch_id }, row.id, amountPaise, reason, can(auth, "payments.refund.approve"));
  return c.json({ ok: true, refund }, 201);
});

paymentRoutes.get("/api/refunds", perm("payments.view"), (c) => {
  const auth = c.get("auth")!;
  const branchId = resolveBranchFilter(auth, c.req.query("branchId"));
  const status = c.req.query("status");
  if (!status || status === "PENDING") {
    return c.json({ ok: true, items: listPendingRefunds(auth.tenantId!, branchId) });
  }
  const items = all<any>(
    `SELECT r.*, p.payment_number, p.method, p.provider, i.invoice_number, u.name AS created_by_name, a.name AS approved_by_name
       FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN invoices i ON i.id = r.invoice_id
       LEFT JOIN users u ON u.id = r.created_by LEFT JOIN users a ON a.id = r.approved_by
      WHERE r.tenant_id = ? AND (? IS NULL OR r.branch_id = ?) AND (? = 'ALL' OR r.status = ?)
      ORDER BY r.created_at DESC LIMIT 200`,
    auth.tenantId, branchId, branchId, status, status,
  );
  return c.json({ ok: true, items });
});

paymentRoutes.post("/api/refunds/:id/approve", perm("payments.refund.approve"), (c) => {
  const auth = c.get("auth")!;
  const row = get<any>(`SELECT id, branch_id FROM refunds WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!row) fail(404, "Refund not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id !== auth.branchId) fail(403, "This refund belongs to another branch", "FORBIDDEN");
  const refund = processRefund({ ...actorFrom(c), branchId: row.branch_id }, row.id);
  return c.json({ ok: true, refund });
});

paymentRoutes.post("/api/refunds/:id/reject", perm("payments.refund.approve"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const row = get<any>(`SELECT id, branch_id FROM refunds WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!row) fail(404, "Refund not found", "NOT_FOUND");
  rejectRefund({ ...actorFrom(c), branchId: row.branch_id }, row.id, optStr(body, "reason", { max: 200 }));
  return c.json({ ok: true, refund: getRefundDetail(auth.tenantId!, row.id) });
});

// ---------- Reconciliation records ----------
paymentRoutes.post("/api/payments/reconciliations", perm("payments.view"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const provider = String(body.provider ?? "").toUpperCase();
  if (!["CASH", "SANDBOX", "COUNTER"].includes(provider)) fail(400, "Provider must be CASH, SANDBOX or COUNTER", "VALIDATION");
  const settlementRef = reqStr(body, "settlementRef", { max: 100 });
  const periodStart = istDayStart(String(body.periodStart || istDate()));
  const periodEnd = istDayEnd(String(body.periodEnd || body.periodStart || istDate()));
  const settled = body.settledAmountPaise !== undefined && body.settledAmountPaise !== null && body.settledAmountPaise !== "" ? reqInt(body, "settledAmountPaise", { min: 0, max: 1_000_000_000 }) : null;
  const branchId = body.branchId ? String(body.branchId) : auth.roleScope === "branch" ? auth.branchId : null;
  if (branchId && !get(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, branchId, auth.tenantId)) fail(404, "Branch not found", "NOT_FOUND");
  const system = get<{ s: number; c: number }>(
    `SELECT COALESCE(SUM(amount_paise),0) AS s, COUNT(*) AS c FROM payments
      WHERE tenant_id = ? AND provider = ? AND status IN ('SUCCESS','PARTIALLY_REFUNDED','REFUNDED') AND created_at BETWEEN ? AND ? AND (? IS NULL OR branch_id = ?)`,
    auth.tenantId, provider, periodStart, periodEnd, branchId, branchId,
  )!;
  const status = settled === null ? "PENDING" : settled === system.s ? "MATCHED" : "MISMATCH";
  const id = uid();
  run(
    `INSERT INTO payment_reconciliations (id, tenant_id, branch_id, provider, settlement_ref, period_start, period_end, system_amount_paise, settled_amount_paise, transaction_count, status, notes, created_by, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, auth.tenantId, branchId ?? null, provider, settlementRef, periodStart, periodEnd, system.s, settled ?? 0, system.c, status, optStr(body, "notes", { max: 240 }), auth.user.id, now(),
  );
  audit(c, "RECONCILIATION_RECORDED", "payment_reconciliation", id, { provider, settlementRef, systemPaise: system.s, settledPaise: settled, status }, branchId);
  return c.json({ ok: true, id, status, systemAmountPaise: system.s, settledAmountPaise: settled ?? 0 }, 201);
});

// ---------- Payment gateway configuration & webhooks ----------
const GATEWAYS: Record<string, string> = { RAZORPAY: "Razorpay", CASHFREE: "Cashfree Payments", PAYU: "PayU" };

function gatewayView(tenantId: string, provider: string) {
  const row = get<any>(`SELECT * FROM payment_gateway_configs WHERE tenant_id = ? AND provider = ?`, tenantId, provider);
  const envSecretSet = !!process.env[`${provider}_WEBHOOK_SECRET`];
  return {
    provider,
    label: GATEWAYS[provider],
    mode: row?.mode ?? "SANDBOX",
    enabled: !!row?.enabled,
    keyId: row?.key_id ?? null,
    hasKeySecret: !!row?.key_secret,
    hasWebhookSecret: !!row?.webhook_secret || envSecretSet,
    status: row?.enabled ? (row.mode === "LIVE" ? "LIVE_AWAITING_CERTIFICATION" : "SANDBOX_ONLY") : "DISABLED",
    updatedAt: row?.updated_at ?? null,
    note: "Live processing is not enabled in this build. Payments for these providers run through the clearly labelled SANDBOX simulator until provider credentials and certification are in place.",
  };
}

paymentRoutes.get("/api/integrations/gateways", perm("integrations.view"), (c) => {
  const auth = c.get("auth")!;
  return c.json({
    ok: true,
    gateways: Object.keys(GATEWAYS).map((p) => gatewayView(auth.tenantId!, p)),
    sandbox: { available: true, note: "Sandbox simulator: creates PENDING payments that you can mark as success or failure. No real money moves." },
  });
});

paymentRoutes.put("/api/integrations/gateways/:provider", perm("integrations.manage"), async (c) => {
  const auth = c.get("auth")!;
  const provider = c.req.param("provider").toUpperCase();
  if (!GATEWAYS[provider]) fail(404, "Unknown payment provider", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const existing = get<any>(`SELECT * FROM payment_gateway_configs WHERE tenant_id = ? AND provider = ?`, auth.tenantId, provider);
  const mode = body.mode === "LIVE" ? "LIVE" : "SANDBOX";
  const enabled = reqBool(body.enabled);
  const keyId = body.keyId !== undefined ? (optStr(body, "keyId", { max: 120 }) ?? null) : existing?.key_id ?? null;
  const keySecret = typeof body.keySecret === "string" && body.keySecret.trim() ? body.keySecret.trim() : existing?.key_secret ?? null;
  const webhookSecret = typeof body.webhookSecret === "string" && body.webhookSecret.trim() ? body.webhookSecret.trim() : existing?.webhook_secret ?? null;
  if (enabled && mode === "LIVE" && (!keyId || !keySecret)) fail(400, "Enter the provider key ID and key secret before enabling live mode", "VALIDATION");
  const ts = now();
  if (existing) {
    run(`UPDATE payment_gateway_configs SET mode = ?, key_id = ?, key_secret = ?, webhook_secret = ?, enabled = ?, updated_at = ? WHERE id = ?`, mode, keyId, keySecret, webhookSecret, enabled ? 1 : 0, ts, existing.id);
  } else {
    if (keyId || keySecret || webhookSecret || enabled) {
      run(`INSERT INTO payment_gateway_configs (id, tenant_id, provider, mode, key_id, key_secret, webhook_secret, enabled, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`, uid(), auth.tenantId, provider, mode, keyId, keySecret, webhookSecret, enabled ? 1 : 0, ts);
    }
  }
  audit(c, "INTEGRATION_CONFIG_UPDATED", "payment_gateway", provider, { provider, mode, enabled, hasKeyId: !!keyId, hasKeySecret: !!keySecret, hasWebhookSecret: !!webhookSecret });
  return c.json({ ok: true, gateway: gatewayView(auth.tenantId!, provider) });
});

/**
 * Payment provider webhook receiver.
 * - Verifies the HMAC signature server-side (provider-specific scheme).
 * - Records every event and processes duplicates only once (UNIQUE(provider, event_id)).
 * - Only confirms LIVE gateway payments. SANDBOX payments are confirmed by the simulator, never by a webhook.
 */
paymentRoutes.post("/api/webhooks/:provider", async (c) => {
  const provider = c.req.param("provider").toUpperCase();
  if (!GATEWAYS[provider]) fail(404, "Unknown payment provider", "NOT_FOUND");
  const raw = await c.req.text();
  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    fail(400, "Invalid webhook payload", "VALIDATION");
  }
  const candidates: { tenantId: string | null; secret: string }[] = [];
  const envSecret = process.env[`${provider}_WEBHOOK_SECRET`];
  if (envSecret) candidates.push({ tenantId: null, secret: envSecret });
  for (const cfg of all<any>(`SELECT tenant_id, webhook_secret FROM payment_gateway_configs WHERE provider = ? AND enabled = 1 AND webhook_secret IS NOT NULL AND webhook_secret != ''`, provider)) {
    candidates.push({ tenantId: cfg.tenant_id, secret: cfg.webhook_secret });
  }
  const eventId = String(c.req.header("x-razorpay-event-id") || c.req.header("x-webhook-id") || c.req.header("x-idempotency-key") || createHash("sha256").update(raw).digest("hex").slice(0, 32));
  const eventType = String(event?.event || event?.type || event?.event_type || "unknown");

  const record = (signatureValid: boolean, status: string, tenantId: string | null, error: string | null = null, eventIdOverride?: string) => {
    run(
      `INSERT INTO webhook_events (id, provider, event_id, event_type, payload_json, signature_valid, status, error, processed_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      uid(), provider, eventIdOverride ?? eventId, eventType, raw.slice(0, 200000), signatureValid ? 1 : 0, status, error, status === "RECEIVED" ? null : now(), now(),
    );
    logAudit({ tenantId, eventType: "PAYMENT_WEBHOOK", entityType: "webhook_event", entityId: eventId, metadata: { provider, eventType, signatureValid, status, error } });
  };

  if (!candidates.length) {
    record(false, "FAILED", null, "Webhook secret is not configured");
    fail(400, "Webhook secret is not configured for this provider", "WEBHOOK_NOT_CONFIGURED");
  }
  let verified: { tenantId: string | null; secret: string } | null = null;
  for (const cand of candidates) {
    if (verifyWebhookSignature(provider, raw, cand.secret, (name) => c.req.header(name))) {
      verified = cand;
      break;
    }
  }
  if (!verified) {
    const safeId = `${eventId}:invalid:${Date.now()}`;
    record(false, "IGNORED", null, "Invalid signature", safeId);
    fail(400, "Invalid webhook signature", "INVALID_SIGNATURE");
  }
  // Idempotency: a provider event ID is processed at most once.
  const duplicate = get<any>(`SELECT id, status FROM webhook_events WHERE provider = ? AND event_id = ?`, provider, eventId);
  if (duplicate) return c.json({ ok: true, duplicate: true, status: duplicate.status });

  record(true, "RECEIVED", verified.tenantId, null);

  // Extract the gateway order id and outcome from the provider payload (Razorpay / Cashfree / generic shapes).
  const entity = event?.payload?.payment?.entity ?? event?.data?.payment ?? event?.data?.order ?? event;
  const gatewayOrderId = String(entity?.order_id ?? event?.order_id ?? event?.data?.order?.order_id ?? "");
  const outcomeRaw = String(event?.event ?? entity?.status ?? event?.type ?? "");
  const outcome = /captur|success|paid/i.test(outcomeRaw) ? "SUCCESS" : /fail/i.test(outcomeRaw) ? "FAILURE" : "OTHER";
  const payment = gatewayOrderId
    ? get<any>(`SELECT * FROM payments WHERE gateway_order_id = ? AND provider = ? AND mode = 'LIVE' AND (? IS NULL OR tenant_id = ?) ORDER BY created_at DESC LIMIT 1`, gatewayOrderId, provider, verified.tenantId, verified.tenantId)
    : undefined;

  let finalStatus = "IGNORED";
  let error: string | null = "No matching live payment";
  if (payment) {
    if (payment.status !== "PENDING") {
      finalStatus = "IGNORED";
      error = `Payment is already ${payment.status}`;
    } else if (outcome === "SUCCESS") {
      const actor = { tenantId: payment.tenant_id, branchId: payment.branch_id, userId: "system:webhook", userName: `Webhook (${provider})`, correlationId: null };
      run(`UPDATE payments SET gateway_payment_id = ?, gateway_signature = ? WHERE id = ?`, String(entity?.id ?? payment.gateway_payment_id ?? ""), String(c.req.header("x-razorpay-signature") ?? "").slice(0, 200), payment.id);
      applyPaymentSuccess(actor, payment.id);
      finalStatus = "PROCESSED";
      error = null;
    } else if (outcome === "FAILURE") {
      run(`UPDATE payments SET status = 'FAILED', failure_reason = ?, updated_at = ? WHERE id = ?`, `Provider reported failure (${outcomeRaw})`, now(), payment.id);
      logAudit({ tenantId: payment.tenant_id, branchId: payment.branch_id, eventType: "PAYMENT_FAILED", entityType: "payment", entityId: payment.id, metadata: { provider, eventId, source: "webhook" } });
      logBusinessEvent(payment.tenant_id, payment.branch_id, "PAYMENT_FAILED", "payment", payment.id, { provider, eventId }, null);
      finalStatus = "PROCESSED";
      error = null;
    } else {
      error = `Unhandled event outcome: ${outcomeRaw}`;
    }
  }
  run(`UPDATE webhook_events SET status = ?, error = ?, processed_at = ? WHERE provider = ? AND event_id = ?`, finalStatus, error, now(), provider, eventId);
  return c.json({ ok: true, processed: finalStatus, duplicate: false });
});

function verifyWebhookSignature(provider: string, raw: string, secret: string, header: (name: string) => string | undefined): boolean {
  try {
    if (provider === "RAZORPAY") {
      const sig = header("x-razorpay-signature");
      if (!sig) return false;
      const expected = createHmac("sha256", secret).update(raw).digest("hex");
      return safeEqualHex(expected, sig);
    }
    if (provider === "CASHFREE") {
      const sig = header("x-webhook-signature");
      const ts = header("x-webhook-timestamp") ?? "";
      if (!sig) return false;
      const expected = createHmac("sha256", secret).update(ts + raw).digest("base64");
      return safeEqualStr(expected, sig);
    }
    // PayU / generic: hex HMAC-SHA256 of the raw body.
    const sig = header("x-payu-signature") ?? header("x-onepos-signature");
    if (!sig) return false;
    const expected = createHmac("sha256", secret).update(raw).digest("hex");
    return safeEqualHex(expected, sig);
  } catch {
    return false;
  }
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}
function safeEqualStr(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export default paymentRoutes;

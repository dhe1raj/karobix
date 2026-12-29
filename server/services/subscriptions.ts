import { all, get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import { fail, istDate, now, safeJson, uid } from "../lib/util";
import type { PlatformActor } from "./provisioning";

export const BILLING_PERIODS = ["monthly", "yearly"] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];
export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "cancelled"] as const;
const PAYMENT_METHODS = ["CASH", "UPI", "CARD", "BANK", "OTHER"] as const;

function addPeriodIso(fromIso: string, period: BillingPeriod): string {
  const d = new Date(fromIso);
  if (period === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
}

function planPrice(plan: any, period: BillingPeriod): number {
  if (period === "yearly") {
    const yearly = Number(plan.yearly_price_paise ?? 0);
    return yearly > 0 ? yearly : Number(plan.price_paise ?? 0) * 10;
  }
  return Number(plan.price_paise ?? 0);
}

async function tenantOrFail(tenantId: string): Promise<any> {
  const tenant = await get<any>(`SELECT id, name, slug, status FROM tenants WHERE id = ? AND slug != 'karobix-platform'`, tenantId);
  if (!tenant) fail(404, "Restaurant customer not found", "NOT_FOUND");
  return tenant;
}

async function planByCode(codeRaw: unknown): Promise<any> {
  const code = String(codeRaw ?? "").trim().toLowerCase();
  const plan = await get<any>(`SELECT * FROM plans WHERE code = ?`, code);
  if (!plan) fail(400, "Select a valid plan: starter, growth or pro", "VALIDATION");
  if (!plan.is_active) fail(409, "This plan is not active", "PLAN_INACTIVE");
  return plan;
}

function parsePeriod(raw: unknown, fallback: BillingPeriod = "monthly"): BillingPeriod {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const p = String(raw).trim().toLowerCase();
  if (!(BILLING_PERIODS as readonly string[]).includes(p)) fail(400, "Billing period must be monthly or yearly", "VALIDATION");
  return p as BillingPeriod;
}

export async function getCurrentSubscription(tenantId: string): Promise<any | null> {
  return (await get<any>(
    `SELECT s.*, p.code AS plan_code, p.name AS plan_name, p.price_paise AS plan_monthly_price_paise, p.yearly_price_paise AS plan_yearly_price_paise
       FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = ? ORDER BY s.created_at DESC LIMIT 1`,
    tenantId,
  )) ?? null;
}

async function recordEvent(actor: PlatformActor, input: {
  tenantId: string; subscriptionId?: string | null; eventType: string; fromPlan?: string | null; toPlan?: string | null;
  billingPeriod?: string | null; amountPaise?: number | null; metadata?: Record<string, unknown>;
}): Promise<void> {
  await run(
    `INSERT INTO saas_subscription_events (id, tenant_id, subscription_id, event_type, from_plan, to_plan, billing_period, amount_paise, metadata_json, actor_user_id, actor_name, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    uid(), input.tenantId, input.subscriptionId ?? null, input.eventType, input.fromPlan ?? null, input.toPlan ?? null,
    input.billingPeriod ?? null, input.amountPaise ?? null, JSON.stringify(input.metadata ?? {}), actor.userId, actor.userName, now(),
  );
}

async function auditBilling(actor: PlatformActor, tenantId: string, eventType: string, entityType: string, entityId: string | null, metadata: Record<string, unknown>): Promise<void> {
  await logAudit({
    tenantId, userId: actor.userId, userName: actor.userName, eventType, entityType, entityId, metadata,
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
}

async function nextInvoiceNumber(): Promise<string> {
  const prefix = `KBX-${istDate().replace(/-/g, "").slice(0, 6)}-`;
  for (let i = 0; i < 50; i++) {
    const count = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM saas_invoices WHERE invoice_number LIKE ?`, `${prefix}%`))!.c;
    const candidate = `${prefix}${String(count + 1 + i).padStart(4, "0")}`;
    if (!(await get(`SELECT id FROM saas_invoices WHERE invoice_number = ?`, candidate))) return candidate;
  }
  return `${prefix}${Date.now()}`;
}

// ---------- Plans ----------

export async function listPlans(): Promise<any[]> {
  const plans = await all<any>(
    `SELECT p.*, (SELECT COUNT(*) FROM subscriptions s WHERE s.plan_id = p.id AND s.status IN ('active','trialing','past_due') AND s.id = (SELECT s2.id FROM subscriptions s2 WHERE s2.tenant_id = s.tenant_id ORDER BY s2.created_at DESC LIMIT 1)) AS active_subscribers
       FROM plans p ORDER BY p.price_paise ASC, p.name ASC`,
  );
  return plans.map((p) => ({
    ...p,
    yearly_price_paise: Number(p.yearly_price_paise ?? 0) > 0 ? Number(p.yearly_price_paise) : Number(p.price_paise) * 10,
    trial_days: Number(p.trial_days ?? 14),
    is_active: p.is_active === undefined ? true : !!p.is_active,
    features: safeJson(p.features_json, {}),
    active_subscribers: Number(p.active_subscribers) || 0,
  }));
}

export async function updatePlan(actor: PlatformActor, codeRaw: string, body: any): Promise<any> {
  const plan = await get<any>(`SELECT * FROM plans WHERE code = ?`, String(codeRaw ?? "").toLowerCase());
  if (!plan) fail(404, "Plan not found", "NOT_FOUND");
  if (!body || typeof body !== "object") fail(400, "Invalid request body", "VALIDATION");
  const sets: string[] = [];
  const params: any[] = [];
  const intField = (key: string, column: string, min: number, max: number) => {
    if (body[key] === undefined) return;
    const n = Number(body[key]);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < min || n > max) fail(400, `${key} must be a whole number between ${min} and ${max}`, "VALIDATION");
    sets.push(`${column} = ?`); params.push(n);
  };
  if (body.name !== undefined) {
    const v = String(body.name).trim();
    if (v.length < 2 || v.length > 60) fail(400, "Plan name must be 2 to 60 characters", "VALIDATION");
    sets.push("name = ?"); params.push(v);
  }
  if (body.description !== undefined) {
    sets.push("description = ?"); params.push(body.description === null ? null : String(body.description).trim().slice(0, 300) || null);
  }
  intField("pricePaise", "price_paise", 0, 100_000_000);
  intField("yearlyPricePaise", "yearly_price_paise", 0, 1_000_000_000);
  intField("maxBranches", "max_branches", 1, 1000);
  intField("maxEmployees", "max_employees", 1, 10000);
  intField("trialDays", "trial_days", 0, 90);
  if (body.isActive !== undefined) { sets.push("is_active = ?"); params.push(body.isActive ? 1 : 0); }
  if (!sets.length) fail(400, "Provide a plan field to update", "VALIDATION");
  await run(`UPDATE plans SET ${sets.join(", ")} WHERE id = ?`, ...params, plan.id);
  await auditBilling(actor, "", "PLAN_UPDATED", "plan", plan.id, { code: plan.code, changes: sets.map((s) => s.split(" =")[0]) });
  return (await listPlans()).find((p) => p.id === plan.id);
}

// ---------- Subscription lifecycle ----------

export async function subscriptionSummaryFor(tenantId: string): Promise<any> {
  const subscription = await getCurrentSubscription(tenantId);
  const invoices = await all<any>(`SELECT * FROM saas_invoices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 20`, tenantId);
  const events = await all<any>(`SELECT * FROM saas_subscription_events WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 30`, tenantId);
  return {
    subscription: subscription ? { ...subscription, price_paise: planPrice(subscription, subscription.billing_period === "yearly" ? "yearly" : "monthly") } : null,
    invoices: invoices.map(withEffectiveInvoiceStatus),
    events: events.map((e) => ({ ...e, metadata: safeJson(e.metadata_json, {}) })),
  };
}

export async function startSubscription(actor: PlatformActor, tenantId: string, body: any): Promise<any> {
  const tenant = await tenantOrFail(tenantId);
  const existing = await getCurrentSubscription(tenantId);
  if (existing && existing.status !== "cancelled") {
    fail(409, "This customer already has a subscription. Use change plan or renewal instead.", "SUBSCRIPTION_EXISTS", { subscriptionId: existing.id });
  }
  const plan = await planByCode(body?.planCode ?? "starter");
  const period = parsePeriod(body?.billingPeriod ?? "monthly");
  const trialRaw = body?.trialDays !== undefined ? Number(body.trialDays) : Number(plan.trial_days ?? 14);
  if (!Number.isInteger(trialRaw) || trialRaw < 0 || trialRaw > 90) fail(400, "Trial days must be between 0 and 90", "VALIDATION");
  const ts = now();
  const id = uid();
  const trialEndsAt = trialRaw > 0 ? new Date(Date.now() + trialRaw * 86400000).toISOString() : null;
  const renewsAt = trialEndsAt ?? addPeriodIso(ts, period);
  const status = trialRaw > 0 ? "trialing" : "active";
  const price = planPrice(plan, period);
  let invoice: any = null;

  await tx(async () => {
    await run(
      `INSERT INTO subscriptions (id, tenant_id, plan_id, status, billing_period, started_at, trial_ends_at, renews_at, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      id, tenantId, plan.id, status, period, ts, trialEndsAt, renewsAt, ts,
    );
    await recordEvent(actor, {
      tenantId, subscriptionId: id, eventType: trialRaw > 0 ? "TRIAL_STARTED" : "SUBSCRIPTION_STARTED",
      toPlan: plan.code, billingPeriod: period, amountPaise: trialRaw > 0 ? 0 : price,
      metadata: { trialDays: trialRaw, renewsAt, tenantName: tenant.name },
    });
    if (trialRaw === 0) {
      invoice = await insertInvoice(actor, {
        tenantId, subscriptionId: id, planCode: plan.code, billingPeriod: period,
        periodStart: ts, periodEnd: renewsAt, subtotalPaise: price, totalPaise: price,
        dueAt: new Date(Date.now() + 7 * 86400000).toISOString(), notes: "First subscription period",
      });
    }
  });
  await auditBilling(actor, tenantId, "SUBSCRIPTION_STARTED", "subscription", id, {
    planCode: plan.code, billingPeriod: period, status, trialDays: trialRaw, renewsAt, invoiceId: invoice?.id ?? null,
  });
  return { subscription: await getCurrentSubscription(tenantId), invoice };
}

export async function changePlan(actor: PlatformActor, tenantId: string, body: any): Promise<any> {
  await tenantOrFail(tenantId);
  const current = await getCurrentSubscription(tenantId);
  if (!current) fail(409, "This customer has no subscription yet. Start a trial or subscription first.", "NO_SUBSCRIPTION");
  if (current.status === "cancelled") fail(409, "This subscription is cancelled. Start a new subscription first.", "SUBSCRIPTION_CANCELLED");
  const plan = await planByCode(body?.planCode ?? current.plan_code);
  const period = parsePeriod(body?.billingPeriod ?? current.billing_period ?? "monthly");
  if (plan.code === current.plan_code && period === (current.billing_period ?? "monthly")) {
    fail(409, "The customer is already on this plan and billing period", "NO_CHANGE");
  }
  const oldPeriod = (current.billing_period === "yearly" ? "yearly" : "monthly") as BillingPeriod;
  const oldNormalized = oldPeriod === "yearly" ? planPrice(current, "yearly") / 12 : Number(current.plan_monthly_price_paise ?? 0);
  const newNormalized = period === "yearly" ? planPrice(plan, "yearly") / 12 : Number(plan.price_paise ?? 0);
  const direction = plan.code === current.plan_code ? "CHANGED" : newNormalized >= oldNormalized ? "UPGRADED" : "DOWNGRADED";
  const ts = now();
  let invoice: any = null;
  await tx(async () => {
    await run(`UPDATE subscriptions SET plan_id = ?, billing_period = ? WHERE id = ?`, plan.id, period, current.id);
    await recordEvent(actor, {
      tenantId, subscriptionId: current.id, eventType: direction, fromPlan: current.plan_code, toPlan: plan.code,
      billingPeriod: period, amountPaise: planPrice(plan, period),       metadata: { effectiveAt: ts, change: direction },
    });
    if (body?.issueInvoice === true) {
      const start = current.renews_at && current.renews_at > ts ? current.renews_at : ts;
      const end = addPeriodIso(start, period);
      const price = planPrice(plan, period);
      invoice = await insertInvoice(actor, {
        tenantId, subscriptionId: current.id, planCode: plan.code, billingPeriod: period,
        periodStart: start, periodEnd: end, subtotalPaise: price, totalPaise: price,
        dueAt: new Date(Date.now() + 7 * 86400000).toISOString(), notes: `Plan change to ${plan.name} ${period} (${direction.toLowerCase()})`,
      });
      await run(`UPDATE subscriptions SET renews_at = ? WHERE id = ?`, end, current.id);
    }
  });
  await auditBilling(actor, tenantId, `SUBSCRIPTION_${direction}`, "subscription", current.id, {
    fromPlan: current.plan_code, toPlan: plan.code, fromPeriod: oldPeriod, toPeriod: period, invoiceId: invoice?.id ?? null,
  });
  return { subscription: await getCurrentSubscription(tenantId), invoice, direction };
}

export async function renewSubscription(actor: PlatformActor, tenantId: string, body: any = {}): Promise<any> {
  await tenantOrFail(tenantId);
  const current = await getCurrentSubscription(tenantId);
  if (!current) fail(409, "This customer has no subscription to renew", "NO_SUBSCRIPTION");
  if (current.status === "cancelled") fail(409, "This subscription is cancelled", "SUBSCRIPTION_CANCELLED");
  const plan = await get<any>(`SELECT * FROM plans WHERE id = ?`, current.plan_id);
  if (!plan) fail(404, "Plan not found", "NOT_FOUND");
  const period = parsePeriod(body?.billingPeriod ?? current.billing_period ?? "monthly");
  const ts = now();
  const start = current.renews_at && current.renews_at > ts ? current.renews_at : ts;
  const end = addPeriodIso(start, period);
  const price = planPrice(plan, period);
  const invoice = await insertInvoice(actor, {
    tenantId, subscriptionId: current.id, planCode: plan.code, billingPeriod: period,
    periodStart: start, periodEnd: end, subtotalPaise: price, totalPaise: price,
    dueAt: start > ts ? start : new Date(Date.now() + 7 * 86400000).toISOString(), notes: "Subscription renewal",
  });
  await recordEvent(actor, {
    tenantId, subscriptionId: current.id, eventType: "RENEWAL_INVOICED", toPlan: plan.code, billingPeriod: period,
    amountPaise: price, metadata: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, periodStart: start, periodEnd: end },
  });
  await auditBilling(actor, tenantId, "SUBSCRIPTION_RENEWAL_INVOICED", "saas_invoice", invoice.id, { planCode: plan.code, totalPaise: price, periodEnd: end });
  return { invoice, subscription: await getCurrentSubscription(tenantId) };
}

export async function cancelSubscription(actor: PlatformActor, tenantId: string, body: any = {}): Promise<any> {
  await tenantOrFail(tenantId);
  const current = await getCurrentSubscription(tenantId);
  if (!current) fail(409, "This customer has no subscription", "NO_SUBSCRIPTION");
  if (current.status === "cancelled") return { subscription: current };
  const ts = now();
  await run(`UPDATE subscriptions SET status = 'cancelled', cancelled_at = ? WHERE id = ?`, ts, current.id);
  await recordEvent(actor, {
    tenantId, subscriptionId: current.id, eventType: "CANCELLED", fromPlan: current.plan_code, metadata: { reason: body?.reason ? String(body.reason).slice(0, 300) : null },
  });
  await auditBilling(actor, tenantId, "SUBSCRIPTION_CANCELLED", "subscription", current.id, { planCode: current.plan_code, reason: body?.reason ?? null });
  return { subscription: await getCurrentSubscription(tenantId) };
}

/** Failed payment handling: marks the subscription past due (and optionally suspends the tenant). */
export async function markPaymentFailed(actor: PlatformActor, tenantId: string, body: any = {}): Promise<any> {
  await tenantOrFail(tenantId);
  const current = await getCurrentSubscription(tenantId);
  if (!current) fail(409, "This customer has no subscription", "NO_SUBSCRIPTION");
  if (current.status === "cancelled") fail(409, "This subscription is cancelled", "SUBSCRIPTION_CANCELLED");
  const reason = String(body?.reason ?? "Payment failed").trim().slice(0, 300);
  const ts = now();
  await run(`UPDATE subscriptions SET status = 'past_due' WHERE id = ?`, current.id);
  let invoice: any = null;
  if (body?.invoiceId) {
    invoice = await get<any>(`SELECT * FROM saas_invoices WHERE id = ? AND tenant_id = ?`, String(body.invoiceId), tenantId);
    if (!invoice) fail(404, "Invoice not found for this customer", "NOT_FOUND");
    if (invoice.status !== "PAID" && invoice.status !== "VOID") {
      await run(`INSERT INTO saas_payments (id, tenant_id, saas_invoice_id, amount_paise, method, reference, status, failure_reason, recorded_by, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        uid(), tenantId, invoice.id, invoice.total_paise, String(body?.method ?? "OTHER").toUpperCase().slice(0, 20), null, "FAILED", reason, actor.userName, null, ts);
    }
  }
  const suspend = body?.suspendTenant === true;
  if (suspend) {
    const tenant = await get<any>(`SELECT status FROM tenants WHERE id = ?`, tenantId);
    if (tenant && tenant.status !== "suspended") {
      await run(`UPDATE tenants SET status = 'suspended' WHERE id = ?`, tenantId);
      await run(`UPDATE sessions SET revoked_at = ? WHERE tenant_id = ? AND revoked_at IS NULL`, ts, tenantId);
    }
  }
  await recordEvent(actor, {
    tenantId, subscriptionId: current.id, eventType: "PAYMENT_FAILED", fromPlan: current.plan_code,
    metadata: { reason, invoiceId: invoice?.id ?? null, suspendedTenant: suspend },
  });
  await auditBilling(actor, tenantId, suspend ? "SUBSCRIPTION_PAST_DUE_TENANT_SUSPENDED" : "SUBSCRIPTION_PAST_DUE", "subscription", current.id, { reason, invoiceId: invoice?.id ?? null, suspended: suspend });
  return { subscription: await getCurrentSubscription(tenantId), tenantStatus: suspend ? "suspended" : undefined };
}

// ---------- SaaS invoices and payments ----------

function withEffectiveInvoiceStatus(inv: any): any {
  const status = inv.status === "ISSUED" && inv.due_at && inv.due_at < now() ? "OVERDUE" : inv.status;
  return { ...inv, effective_status: status, payments: undefined };
}

async function insertInvoice(actor: PlatformActor, input: {
  tenantId: string; subscriptionId?: string | null; planCode: string; billingPeriod: BillingPeriod;
  periodStart: string; periodEnd: string; subtotalPaise: number; discountPaise?: number; taxPaise?: number; totalPaise: number;
  dueAt: string; notes?: string | null;
}): Promise<any> {
  const id = uid();
  const ts = now();
  const invoiceNumber = await nextInvoiceNumber();
  await run(
    `INSERT INTO saas_invoices (id, tenant_id, subscription_id, invoice_number, plan_code, billing_period, period_start, period_end, subtotal_paise, discount_paise, tax_paise, total_paise, status, due_at, issued_at, notes, created_by, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, input.tenantId, input.subscriptionId ?? null, invoiceNumber, input.planCode, input.billingPeriod, input.periodStart, input.periodEnd,
    input.subtotalPaise, input.discountPaise ?? 0, input.taxPaise ?? 0, input.totalPaise, "ISSUED", input.dueAt, ts, input.notes ?? null, actor.userName, ts,
  );
  return await get<any>(`SELECT * FROM saas_invoices WHERE id = ?`, id);
}

export async function listSaasInvoices(filters: { tenantId?: string | null; status?: string | null; limit?: number } = {}): Promise<any> {
  const where = ["1 = 1"];
  const params: any[] = [];
  if (filters.tenantId) { where.push("i.tenant_id = ?"); params.push(filters.tenantId); }
  if (filters.status) {
    const s = String(filters.status).toUpperCase();
    if (!["ISSUED", "PAID", "OVERDUE", "VOID"].includes(s)) fail(400, "Invalid invoice status filter", "VALIDATION");
    if (s === "OVERDUE") where.push("i.status = 'ISSUED' AND i.due_at IS NOT NULL AND i.due_at < ?"), params.push(now());
    else { where.push("i.status = ?"); params.push(s); }
  }
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(filters.limit ?? 100) || 100)));
  const rows = await all<any>(
    `SELECT i.*, t.name AS tenant_name FROM saas_invoices i LEFT JOIN tenants t ON t.id = i.tenant_id WHERE ${where.join(" AND ")} ORDER BY i.created_at DESC LIMIT ?`,
    ...params, limit,
  );
  return rows.map(withEffectiveInvoiceStatus);
}

export async function getSaasInvoice(invoiceId: string): Promise<any> {
  const invoice = await get<any>(`SELECT i.*, t.name AS tenant_name, t.status AS tenant_status FROM saas_invoices i LEFT JOIN tenants t ON t.id = i.tenant_id WHERE i.id = ?`, invoiceId);
  if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
  const payments = await all<any>(`SELECT * FROM saas_payments WHERE saas_invoice_id = ? ORDER BY created_at DESC`, invoiceId);
  return { ...withEffectiveInvoiceStatus(invoice), payments };
}

export async function recordSaasPayment(actor: PlatformActor, invoiceId: string, body: any): Promise<any> {
  const invoice = await get<any>(`SELECT * FROM saas_invoices WHERE id = ?`, invoiceId);
  if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
  if (invoice.status === "VOID") fail(409, "This invoice is void", "INVOICE_VOID");
  if (invoice.status === "PAID") fail(409, "This invoice is already paid", "INVOICE_PAID");
  const method = String(body?.method ?? "").trim().toUpperCase();
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) fail(400, "Payment method must be CASH, UPI, CARD, BANK or OTHER", "VALIDATION");
  const rawStatus = String(body?.status ?? "SUCCESS").trim().toUpperCase();
  if (!["SUCCESS", "FAILED"].includes(rawStatus)) fail(400, "Payment status must be SUCCESS or FAILED", "VALIDATION");
  const amountPaise = body?.amountPaise !== undefined ? Number(body.amountPaise) : invoice.total_paise;
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) fail(400, "Enter a valid payment amount", "VALIDATION");
  const reference = body?.reference ? String(body.reference).trim().slice(0, 120) : null;
  const notes = body?.notes ? String(body.notes).trim().slice(0, 500) : null;
  const failureReason = rawStatus === "FAILED" ? String(body?.failureReason ?? "Payment failed").trim().slice(0, 300) : null;
  const ts = now();
  const paymentId = uid();
  const subscription = await getCurrentSubscription(invoice.tenant_id);
  const plan = await get<any>(`SELECT * FROM plans WHERE id = ?`, subscription?.plan_id ?? "");
  let subscriptionUpdated = false;

  await tx(async () => {
    await run(
      `INSERT INTO saas_payments (id, tenant_id, saas_invoice_id, amount_paise, method, reference, status, failure_reason, received_at, recorded_by, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      paymentId, invoice.tenant_id, invoice.id, amountPaise, method, reference, rawStatus, failureReason, rawStatus === "SUCCESS" ? ts : null, actor.userName, notes, ts,
    );
    if (rawStatus === "SUCCESS") {
      if (amountPaise !== invoice.total_paise) fail(400, `Payment amount must match the invoice total (${invoice.total_paise} paise)`, "AMOUNT_MISMATCH");
      await run(`UPDATE saas_invoices SET status = 'PAID', paid_at = ? WHERE id = ?`, ts, invoice.id);
      if (subscription && subscription.status !== "cancelled" && plan && plan.code === invoice.plan_code) {
        const nextRenews = invoice.period_end > (subscription.renews_at ?? "") ? invoice.period_end : subscription.renews_at ?? invoice.period_end;
        await run(`UPDATE subscriptions SET status = 'active', renews_at = ? WHERE id = ?`, nextRenews, subscription.id);
        subscriptionUpdated = true;
      }
      await recordEvent(actor, {
        tenantId: invoice.tenant_id, subscriptionId: subscription?.id ?? invoice.subscription_id, eventType: "PAYMENT_RECORDED",
        toPlan: invoice.plan_code, billingPeriod: invoice.billing_period, amountPaise,
        metadata: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, method, reference, subscriptionRenewedTo: subscriptionUpdated ? invoice.period_end : null },
      });
    } else {
      if (subscription && subscription.status !== "cancelled") {
        await run(`UPDATE subscriptions SET status = 'past_due' WHERE id = ?`, subscription.id);
        subscriptionUpdated = true;
      }
      await recordEvent(actor, {
        tenantId: invoice.tenant_id, subscriptionId: subscription?.id ?? invoice.subscription_id, eventType: "PAYMENT_FAILED",
        toPlan: invoice.plan_code, billingPeriod: invoice.billing_period, amountPaise,
        metadata: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, method, reference, reason: failureReason },
      });
    }
  });
  await auditBilling(actor, invoice.tenant_id, rawStatus === "SUCCESS" ? "SAAS_PAYMENT_RECORDED" : "SAAS_PAYMENT_FAILED", "saas_invoice", invoice.id, {
    paymentId, amountPaise, method, reference, invoiceNumber: invoice.invoice_number, subscriptionUpdated,
  });
  return { invoice: await getSaasInvoice(invoice.id), payment: await get<any>(`SELECT * FROM saas_payments WHERE id = ?`, paymentId), subscription: await getCurrentSubscription(invoice.tenant_id) };
}

export async function voidSaasInvoice(actor: PlatformActor, invoiceId: string, body: any = {}): Promise<any> {
  const invoice = await get<any>(`SELECT * FROM saas_invoices WHERE id = ?`, invoiceId);
  if (!invoice) fail(404, "Invoice not found", "NOT_FOUND");
  if (invoice.status === "PAID") fail(409, "A paid invoice cannot be voided", "INVALID_STATE");
  if (invoice.status === "VOID") return await getSaasInvoice(invoiceId);
  await run(`UPDATE saas_invoices SET status = 'VOID', notes = COALESCE(notes || ' | ', '') || ? WHERE id = ?`, `Voided: ${String(body?.reason ?? "No reason given").slice(0, 200)}`, invoiceId);
  await auditBilling(actor, invoice.tenant_id, "SAAS_INVOICE_VOIDED", "saas_invoice", invoiceId, { invoiceNumber: invoice.invoice_number, reason: body?.reason ?? null });
  return await getSaasInvoice(invoiceId);
}

// ---------- Platform billing overview ----------

export async function billingSummary(): Promise<any> {
  const subscriptions = await all<any>(
    `SELECT s.*, p.code AS plan_code, p.name AS plan_name, p.price_paise, p.yearly_price_paise, t.name AS tenant_name, t.status AS tenant_status
       FROM subscriptions s JOIN plans p ON p.id = s.plan_id JOIN tenants t ON t.id = s.tenant_id
      WHERE t.slug != 'karobix-platform' ORDER BY s.created_at DESC`,
  );
  const latestByTenant = new Map<string, any>();
  for (const s of subscriptions) if (!latestByTenant.has(s.tenant_id)) latestByTenant.set(s.tenant_id, s);
  const current = [...latestByTenant.values()];
  const counts: Record<string, number> = { active: 0, trialing: 0, past_due: 0, cancelled: 0 };
  let mrrPaise = 0;
  let trialingValuePaise = 0;
  for (const s of current) {
    counts[s.status] = (counts[s.status] ?? 0) + 1;
    const period = s.billing_period === "yearly" ? "yearly" : "monthly";
    const price = period === "yearly" ? (Number(s.yearly_price_paise) > 0 ? Number(s.yearly_price_paise) : Number(s.price_paise) * 10) : Number(s.price_paise);
    if (s.status === "active") mrrPaise += period === "yearly" ? Math.round(price / 12) : price;
    if (s.status === "trialing") trialingValuePaise += period === "yearly" ? Math.round(price / 12) : price;
  }
  const invoices = await all<any>(
    `SELECT i.*, t.name AS tenant_name FROM saas_invoices i LEFT JOIN tenants t ON t.id = i.tenant_id WHERE i.status IN ('ISSUED','OVERDUE') ORDER BY i.due_at ASC LIMIT 100`,
  );
  const ts = now();
  const outstanding = invoices.reduce((sum, i) => sum + Number(i.total_paise || 0), 0);
  const overdue = invoices.filter((i) => i.due_at && i.due_at < ts);
  const paidThisYear = (await get<any>(`SELECT COALESCE(SUM(amount_paise),0) AS total FROM saas_payments WHERE status = 'SUCCESS' AND created_at >= ?`, `${ts.slice(0, 4)}-01-01`))?.total ?? 0;
  return {
    subscriptions: current.map((s) => ({
      ...s,
      billing_period: s.billing_period === "yearly" ? "yearly" : "monthly",
      amount_paise: planPrice(s, s.billing_period === "yearly" ? "yearly" : "monthly"),
    })),
    counts,
    totalTracked: current.length,
    mrrPaise,
    arrPaise: mrrPaise * 12,
    trialingValuePaise,
    outstandingPaise: outstanding,
    overdueInvoices: overdue.length,
    collectedThisYearPaise: Number(paidThisYear) || 0,
    openInvoices: invoices.map(withEffectiveInvoiceStatus),
    payments: await all<any>(`SELECT p.*, i.invoice_number, t.name AS tenant_name FROM saas_payments p JOIN saas_invoices i ON i.id = p.saas_invoice_id JOIN tenants t ON t.id = p.tenant_id ORDER BY p.created_at DESC LIMIT 30`),
  };
}

export async function subscriptionEventsFor(tenantId: string): Promise<any[]> {
  return (await all<any>(`SELECT * FROM saas_subscription_events WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50`, tenantId)).map((e) => ({ ...e, metadata: safeJson(e.metadata_json, {}) }));
}

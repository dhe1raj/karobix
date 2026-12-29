import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";
import { readJsonWithLimit } from "../lib/body";
import { platformActorFrom, platformGate } from "./platform-guard";
import {
  billingSummary,
  cancelSubscription,
  changePlan,
  getSaasInvoice,
  listPlans,
  listSaasInvoices,
  markPaymentFailed,
  recordSaasPayment,
  renewSubscription,
  startSubscription,
  subscriptionSummaryFor,
  updatePlan,
  voidSaasInvoice,
  getCurrentSubscription,
} from "../services/subscriptions";

const platformBillingRoutes = new Hono<AppEnv>();
const read = platformGate("platform.billing");
const write = platformGate("platform.billing");

platformBillingRoutes.get("/api/platform/plans", platformGate("platform.billing", "platform.customers"), async (c) => {
  return c.json({ ok: true, plans: await listPlans() });
});

platformBillingRoutes.patch("/api/platform/plans/:code", write, async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const plan = await updatePlan(platformActorFrom(c), c.req.param("code"), body ?? {});
  return c.json({ ok: true, plan });
});

platformBillingRoutes.get("/api/platform/billing/summary", read, async (c) => {
  return c.json({ ok: true, summary: await billingSummary() });
});

platformBillingRoutes.get("/api/platform/subscriptions", read, async (c) => {
  const status = (c.req.query("status") ?? "").trim().toLowerCase();
  const summary = await billingSummary();
  const subscriptions = status ? summary.subscriptions.filter((s: any) => s.status === status) : summary.subscriptions;
  return c.json({ ok: true, subscriptions, counts: summary.counts, mrrPaise: summary.mrrPaise, arrPaise: summary.arrPaise });
});

platformBillingRoutes.get("/api/platform/subscriptions/:tenantId", read, async (c) => {
  return c.json({ ok: true, ...(await subscriptionSummaryFor(c.req.param("tenantId"))) });
});

platformBillingRoutes.post("/api/platform/subscriptions/:tenantId/start", write, async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const result = await startSubscription(platformActorFrom(c), c.req.param("tenantId"), body ?? {});
  return c.json({ ok: true, ...result }, 201);
});

platformBillingRoutes.post("/api/platform/subscriptions/:tenantId/change-plan", write, async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const result = await changePlan(platformActorFrom(c), c.req.param("tenantId"), body ?? {});
  return c.json({ ok: true, ...result });
});

platformBillingRoutes.post("/api/platform/subscriptions/:tenantId/renew", write, async (c) => {
  const body = await readJsonWithLimit(c, 8 * 1024);
  const result = await renewSubscription(platformActorFrom(c), c.req.param("tenantId"), body ?? {});
  return c.json({ ok: true, ...result }, 201);
});

platformBillingRoutes.post("/api/platform/subscriptions/:tenantId/cancel", write, async (c) => {
  const body = await readJsonWithLimit(c, 8 * 1024);
  const result = await cancelSubscription(platformActorFrom(c), c.req.param("tenantId"), body ?? {});
  return c.json({ ok: true, ...result });
});

platformBillingRoutes.post("/api/platform/subscriptions/:tenantId/payment-failed", write, async (c) => {
  const body = await readJsonWithLimit(c, 8 * 1024);
  const result = await markPaymentFailed(platformActorFrom(c), c.req.param("tenantId"), body ?? {});
  return c.json({ ok: true, ...result });
});

platformBillingRoutes.get("/api/platform/saas-invoices", read, async (c) => {
  const invoices = await listSaasInvoices({
    tenantId: (c.req.query("tenantId") ?? "").trim() || null,
    status: (c.req.query("status") ?? "").trim() || null,
    limit: Number(c.req.query("limit") ?? 100),
  });
  return c.json({ ok: true, invoices });
});

platformBillingRoutes.get("/api/platform/saas-invoices/:id", read, async (c) => {
  return c.json({ ok: true, invoice: await getSaasInvoice(c.req.param("id")) });
});

platformBillingRoutes.post("/api/platform/saas-invoices/:id/payments", write, async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const result = await recordSaasPayment(platformActorFrom(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, ...result }, 201);
});

platformBillingRoutes.post("/api/platform/saas-invoices/:id/void", write, async (c) => {
  const body = await readJsonWithLimit(c, 8 * 1024);
  const invoice = await voidSaasInvoice(platformActorFrom(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, invoice });
});

/** Lightweight lookup for customer pages that show the current subscription. */
platformBillingRoutes.get("/api/platform/customers/:tenantId/subscription", platformGate("platform.customers", "platform.billing"), async (c) => {
  const summary = await subscriptionSummaryFor(c.req.param("tenantId"));
  const subscription = await getCurrentSubscription(c.req.param("tenantId"));
  return c.json({ ok: true, subscription, ...summary });
});

export default platformBillingRoutes;

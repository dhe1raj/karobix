import { Hono } from "hono";
import type { AppEnv, Auth } from "../lib/auth";
import { perm, resolveBranchFilter } from "../lib/auth";
import { BoundedRateLimiter, positiveIntEnv } from "../lib/rate-limit";
import { fail } from "../lib/util";
import {
  acceptOnlineOrder,
  advanceOnlineOrder,
  createChannelSettlement,
  deleteMenuMapping,
  deleteOutletMapping,
  getDirectMenu,
  getOnlineOrderDetail,
  listChannelEvents,
  listChannelMenu,
  listChannelSettlements,
  listChannels,
  listOnlineOrders,
  listOutletMappings,
  markOnlineOrderPaid,
  placeDirectOrder,
  receiveChannelWebhook,
  recordOrderSettlement,
  rejectOnlineOrder,
  retryChannelEvent,
  setMappingAvailability,
  trackDirectOrder,
  updateChannel,
  updateDirectSettings,
  upsertMenuMapping,
  upsertOutletMapping,
  type OpsActor,
} from "../services/online-orders";
import { readJsonWithLimit } from "../lib/body";

const onlineOrderRoutes = new Hono<AppEnv>();

function opsActor(c: any): OpsActor {
  const auth = c.get("auth")!;
  return {
    userId: auth.user.id,
    userName: auth.user.name,
    correlationId: c.get("correlationId") ?? null,
    ip: (c.req.header("x-forwarded-for") ?? "").split(",")[0]?.trim() || null,
  };
}

function assertBranchAccess(auth: Auth, row: any): void {
  if (auth.roleScope === "branch" && row.branch_id !== auth.branchId) {
    fail(404, "Online order not found", "NOT_FOUND");
  }
}

const orderShortLimiter = new BoundedRateLimiter({
  limit: positiveIntEnv(process.env, "PUBLIC_ORDER_IP_LIMIT_10MIN", 10, 5000),
  windowMs: 10 * 60 * 1000,
});
const orderDailyLimiter = new BoundedRateLimiter({
  limit: positiveIntEnv(process.env, "PUBLIC_ORDER_IP_LIMIT_DAY", 40, 50000),
  windowMs: 24 * 60 * 60 * 1000,
});

function clientIp(c: any): string {
  return (c.req.header("x-forwarded-for")?.split(",")[0] ?? "local").trim() || "local";
}

// ---------- Unified Online Orders (restaurant app) ----------

onlineOrderRoutes.get("/api/online-orders", perm("online.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const result = await listOnlineOrders(auth.tenantId!, {
    branchId,
    channel: c.req.query("channel") ?? null,
    status: c.req.query("status") ?? null,
    q: c.req.query("q") ?? null,
    from: c.req.query("from") ?? null,
    to: c.req.query("to") ?? null,
    limit: Number(c.req.query("limit") ?? 50),
    offset: Number(c.req.query("offset") ?? 0),
  });
  return c.json({ ok: true, ...result });
});

onlineOrderRoutes.get("/api/online-orders/events", perm("online.manage"), async (c) => {
  const auth = c.get("auth")!;
  const events = await listChannelEvents(auth.tenantId!, {
    status: c.req.query("status") ?? null,
    channel: c.req.query("channel") ?? null,
    limit: Number(c.req.query("limit") ?? 50),
  });
  return c.json({ ok: true, events });
});

onlineOrderRoutes.post("/api/online-orders/events/:id/retry", perm("online.manage"), async (c) => {
  const auth = c.get("auth")!;
  const event = await retryChannelEvent(opsActor(c), c.req.param("id"));
  if (event.tenant_id && event.tenant_id !== auth.tenantId) fail(404, "Event not found", "NOT_FOUND");
  return c.json({ ok: true, event });
});

onlineOrderRoutes.get("/api/online-orders/settlements", perm("online.view"), async (c) => {
  const auth = c.get("auth")!;
  const settlements = await listChannelSettlements(auth.tenantId!, c.req.query("channel") ?? null);
  return c.json({ ok: true, settlements });
});

onlineOrderRoutes.post("/api/online-orders/settlements", perm("online.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 16 * 1024);
  const settlement = await createChannelSettlement(opsActor(c), auth.tenantId!, body ?? {});
  return c.json({ ok: true, settlement }, 201);
});

onlineOrderRoutes.get("/api/online-orders/:id", perm("online.view"), async (c) => {
  const auth = c.get("auth")!;
  const order = await getOnlineOrderDetail(auth.tenantId!, c.req.param("id"));
  assertBranchAccess(auth, order);
  return c.json({ ok: true, onlineOrder: order });
});

onlineOrderRoutes.post("/api/online-orders/:id/accept", perm("online.manage"), async (c) => {
  const auth = c.get("auth")!;
  const existing = await getOnlineOrderDetail(auth.tenantId!, c.req.param("id"));
  assertBranchAccess(auth, existing);
  const onlineOrder = await acceptOnlineOrder(opsActor(c), auth.tenantId!, c.req.param("id"));
  return c.json({ ok: true, onlineOrder });
});

onlineOrderRoutes.post("/api/online-orders/:id/reject", perm("online.manage"), async (c) => {
  const auth = c.get("auth")!;
  const existing = await getOnlineOrderDetail(auth.tenantId!, c.req.param("id"));
  assertBranchAccess(auth, existing);
  const body = await readJsonWithLimit(c, 8 * 1024);
  const onlineOrder = await rejectOnlineOrder(opsActor(c), auth.tenantId!, c.req.param("id"), String(body?.reason ?? ""));
  return c.json({ ok: true, onlineOrder });
});

onlineOrderRoutes.post("/api/online-orders/:id/status", perm("online.manage"), async (c) => {
  const auth = c.get("auth")!;
  const existing = await getOnlineOrderDetail(auth.tenantId!, c.req.param("id"));
  assertBranchAccess(auth, existing);
  const body = await readJsonWithLimit(c, 8 * 1024);
  const onlineOrder = await advanceOnlineOrder(opsActor(c), auth.tenantId!, c.req.param("id"), String(body?.status ?? ""));
  return c.json({ ok: true, onlineOrder });
});

onlineOrderRoutes.post("/api/online-orders/:id/payment", perm("online.manage"), async (c) => {
  const auth = c.get("auth")!;
  const existing = await getOnlineOrderDetail(auth.tenantId!, c.req.param("id"));
  assertBranchAccess(auth, existing);
  const body = await readJsonWithLimit(c, 8 * 1024);
  const onlineOrder = await markOnlineOrderPaid(opsActor(c), auth.tenantId!, c.req.param("id"), body ?? {});
  return c.json({ ok: true, onlineOrder });
});

onlineOrderRoutes.post("/api/online-orders/:id/settlement", perm("online.manage"), async (c) => {
  const auth = c.get("auth")!;
  const existing = await getOnlineOrderDetail(auth.tenantId!, c.req.param("id"));
  assertBranchAccess(auth, existing);
  const body = await readJsonWithLimit(c, 8 * 1024);
  const onlineOrder = await recordOrderSettlement(opsActor(c), auth.tenantId!, c.req.param("id"), body ?? {});
  return c.json({ ok: true, onlineOrder });
});

// ---------- Channels, outlet mapping and menu mapping ----------

onlineOrderRoutes.get("/api/online-channels", perm("online.view"), async (c) => {
  const auth = c.get("auth")!;
  return c.json({ ok: true, channels: await listChannels(auth.tenantId!) });
});

onlineOrderRoutes.get("/api/online-channels/outlets", perm("online.view"), async (c) => {
  const auth = c.get("auth")!;
  return c.json({ ok: true, mappings: await listOutletMappings(auth.tenantId!) });
});

onlineOrderRoutes.delete("/api/online-channels/outlets/:id", perm("online.manage", "integrations.manage"), async (c) => {
  const auth = c.get("auth")!;
  await deleteOutletMapping(opsActor(c), auth.tenantId!, c.req.param("id"));
  return c.json({ ok: true });
});

onlineOrderRoutes.post("/api/online-channels/:channel/outlets", perm("online.manage", "integrations.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 8 * 1024);
  const mapping = await upsertOutletMapping(opsActor(c), auth.tenantId!, c.req.param("channel"), body ?? {});
  return c.json({ ok: true, mapping }, 201);
});

onlineOrderRoutes.get("/api/online-channels/menu/:channel", perm("online.view"), async (c) => {
  const auth = c.get("auth")!;
  return c.json({ ok: true, ...(await listChannelMenu(auth.tenantId!, c.req.param("channel"))) });
});

onlineOrderRoutes.post("/api/online-channels/menu/:channel", perm("online.manage", "integrations.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 16 * 1024);
  const product = await upsertMenuMapping(opsActor(c), auth.tenantId!, c.req.param("channel"), body ?? {});
  return c.json({ ok: true, product }, 201);
});

onlineOrderRoutes.delete("/api/online-channels/menu-items/:id", perm("online.manage", "integrations.manage"), async (c) => {
  const auth = c.get("auth")!;
  await deleteMenuMapping(opsActor(c), auth.tenantId!, c.req.param("id"));
  return c.json({ ok: true });
});

onlineOrderRoutes.patch("/api/online-channels/menu-items/:id/availability", perm("online.manage", "integrations.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 4 * 1024);
  const mapping = await setMappingAvailability(opsActor(c), auth.tenantId!, c.req.param("id"), body?.isAvailable !== false);
  return c.json({ ok: true, mapping });
});

onlineOrderRoutes.patch("/api/online-channels/:channel/settings", perm("online.manage", "integrations.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 16 * 1024);
  const channel = await updateChannel(opsActor(c), auth.tenantId!, c.req.param("channel"), body ?? {});
  return c.json({ ok: true, channel });
});

onlineOrderRoutes.patch("/api/online-channels/:channel", perm("online.manage", "integrations.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await readJsonWithLimit(c, 16 * 1024);
  const channel = await updateChannel(opsActor(c), auth.tenantId!, c.req.param("channel"), body ?? {});
  return c.json({ ok: true, channel });
});

// ---------- Public direct ordering ----------

onlineOrderRoutes.get("/api/public/order/:slug", async (c) => {
  return c.json({ ok: true, ...(await getDirectMenu(c.req.param("slug"))) });
});

onlineOrderRoutes.post("/api/public/order/:slug/orders", async (c) => {
  const ip = clientIp(c);
  const short = orderShortLimiter.consume(`order-short:${ip}`);
  if (!short.allowed) {
    c.header("retry-after", String(Math.max(1, Math.ceil(short.retryAfterMs / 1000))));
    fail(429, "Too many order attempts. Please wait a few minutes and try again.", "RATE_LIMITED");
  }
  const daily = orderDailyLimiter.consume(`order-day:${ip}`);
  if (!daily.allowed) {
    c.header("retry-after", String(Math.max(1, Math.ceil(daily.retryAfterMs / 1000))));
    fail(429, "This connection reached the daily order limit for online ordering. Please call the restaurant.", "RATE_LIMITED");
  }
  const body = await readJsonWithLimit(c, 32 * 1024);
  const result = await placeDirectOrder(c.req.param("slug"), body ?? {}, ip);
  return c.json(result, result.duplicate ? 200 : 201);
});

onlineOrderRoutes.get("/api/public/order/:slug/track/:token", async (c) => {
  return c.json({ ok: true, ...(await trackDirectOrder(c.req.param("slug"), c.req.param("token"))) });
});

// ---------- Partner channel webhooks (official API boundary) ----------

onlineOrderRoutes.post("/api/webhooks/channels/:channel", async (c) => {
  const raw = await c.req.text();
  if (raw.length > 256 * 1024) return c.json({ ok: false, error: "Payload too large", code: "PAYLOAD_TOO_LARGE" }, 413);
  const signature = c.req.header("x-karobix-signature") ?? c.req.header("x-signature") ?? c.req.header("x-webhook-signature");
  const result = await receiveChannelWebhook(c.req.param("channel"), raw, signature);
  return c.json(result.body, result.status as any);
});

export default onlineOrderRoutes;

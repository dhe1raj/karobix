import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";
import { readJsonWithLimit } from "../lib/body";
import { platformActorFrom, platformGate } from "./platform-guard";
import { platformGetTicket, platformListTickets, platformReply, platformUpdateTicket, supportSummary } from "../services/support";

const platformSupportRoutes = new Hono<AppEnv>();
const read = platformGate("platform.support");
const write = platformGate("platform.support");

platformSupportRoutes.get("/api/platform/support/summary", read, async (c) => {
  return c.json({ ok: true, summary: await supportSummary() });
});

platformSupportRoutes.get("/api/platform/support/tickets", read, async (c) => {
  const result = await platformListTickets({
    status: (c.req.query("status") ?? "").trim() || null,
    priority: (c.req.query("priority") ?? "").trim() || null,
    category: (c.req.query("category") ?? "").trim() || null,
    tenantId: (c.req.query("tenantId") ?? "").trim() || null,
    q: (c.req.query("q") ?? "").trim() || null,
    limit: Number(c.req.query("limit") ?? 50),
    offset: Number(c.req.query("offset") ?? 0),
  });
  return c.json({ ok: true, ...result });
});

platformSupportRoutes.get("/api/platform/support/tickets/:id", read, async (c) => {
  return c.json({ ok: true, ticket: await platformGetTicket(c.req.param("id")) });
});

platformSupportRoutes.post("/api/platform/support/tickets/:id/messages", write, async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const ticket = await platformReply(platformActorFrom(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, ticket }, 201);
});

platformSupportRoutes.patch("/api/platform/support/tickets/:id", write, async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const ticket = await platformUpdateTicket(platformActorFrom(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, ticket });
});

export default platformSupportRoutes;

import { Hono } from "hono";
import type { AppEnv } from "../lib/auth";
import { perm } from "../lib/auth";
import { readJsonWithLimit } from "../lib/body";
import { addCustomerMessage, closeTenantTicket, createTicket, getTenantTicket, listTenantTickets, type TenantTicketActor } from "../services/support";

const supportRoutes = new Hono<AppEnv>();

function tenantActor(c: any): TenantTicketActor {
  const auth = c.get("auth")!;
  return {
    tenantId: auth.tenantId!,
    userId: auth.user.id,
    userName: auth.user.name,
    email: auth.user.email,
    correlationId: c.get("correlationId") ?? null,
    ip: (c.req.header("x-forwarded-for") ?? "").split(",")[0]?.trim() || null,
  };
}

supportRoutes.get("/api/support/tickets", perm("support.view"), async (c) => {
  const auth = c.get("auth")!;
  const result = await listTenantTickets(auth.tenantId!, {
    status: (c.req.query("status") ?? "").trim() || null,
    limit: Number(c.req.query("limit") ?? 50),
  });
  return c.json({ ok: true, ...result });
});

supportRoutes.post("/api/support/tickets", perm("support.manage"), async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const ticket = await createTicket(tenantActor(c), body ?? {});
  return c.json({ ok: true, ticket }, 201);
});

supportRoutes.get("/api/support/tickets/:id", perm("support.view"), async (c) => {
  const auth = c.get("auth")!;
  const ticket = await getTenantTicket(auth.tenantId!, c.req.param("id"));
  return c.json({ ok: true, ticket });
});

supportRoutes.post("/api/support/tickets/:id/messages", perm("support.manage"), async (c) => {
  const body = await readJsonWithLimit(c, 16 * 1024);
  const ticket = await addCustomerMessage(tenantActor(c), c.req.param("id"), body ?? {});
  return c.json({ ok: true, ticket }, 201);
});

supportRoutes.post("/api/support/tickets/:id/close", perm("support.manage"), async (c) => {
  const ticket = await closeTenantTicket(tenantActor(c), c.req.param("id"));
  return c.json({ ok: true, ticket });
});

export default supportRoutes;

import type { MiddlewareHandler } from "hono";
import type { AppEnv, Auth } from "../lib/auth";
import { publicDemoInstance } from "../lib/instance";
import { platformRoleHas } from "../lib/platform-access";
import { fail } from "../lib/util";
import type { PlatformActor } from "../services/provisioning";

/**
 * Platform route guard. Every platform module requires a platform staff account whose
 * platform role includes at least one of the listed permissions.
 * Restaurant users never pass this guard, and platform staff have no tenant role.
 */
export function platformGate(...perms: string[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (publicDemoInstance()) fail(403, "Platform administration is not available on the public demo instance", "DEMO_INSTANCE");
    const auth = c.get("auth");
    if (!auth) fail(401, "Please sign in to continue", "UNAUTHENTICATED");
    if (!auth.isPlatformAdmin) fail(403, "Platform administrator access required", "FORBIDDEN");
    if (perms.length && !perms.some((p) => platformRoleHas(auth.platformRole, p))) {
      fail(403, "Your platform role does not include this permission", "FORBIDDEN", { required: perms, platformRole: auth.platformRole });
    }
    await next();
  };
}

export function platformActorFrom(c: any, authArg?: Auth): PlatformActor {
  const auth = authArg ?? c.get("auth");
  return {
    userId: auth.user.id,
    userName: auth.user.name,
    correlationId: c.get("correlationId") ?? null,
    ip: (c.req.header("x-forwarded-for") ?? "").split(",")[0]?.trim() || null,
  };
}

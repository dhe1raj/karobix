import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { attachAuth, type AppEnv } from "./lib/auth";
import { isApprovedMarketingOrigin, normalizeHttpOrigin } from "./lib/cors";
import { demoEnabled, publicDemoInstance } from "./lib/instance";
import { assertRuntimeIdentity } from "./lib/environment";
import { staticContentType } from "./lib/static-content-type";
import { HttpError } from "./lib/util";
import { ensureSeeded } from "./seed";
import authRoutes from "./routes/auth";
import orgRoutes from "./routes/org";
import menuRoutes from "./routes/menu";
import tableRoutes from "./routes/tables";
import orderRoutes from "./routes/orders";
import kitchenRoutes from "./routes/kitchen";
import billingRoutes from "./routes/billing";
import paymentRoutes from "./routes/payments";
import inventoryRoutes from "./routes/inventory";
import customerRoutes from "./routes/customers";
import employeeRoutes from "./routes/employees";
import expenseRoutes from "./routes/expenses";
import dashboardRoutes from "./routes/dashboard";
import reportRoutes from "./routes/reports";
import auditRoutes from "./routes/audit";
import documentRoutes from "./routes/documents";
import importRoutes from "./routes/imports";
import onboardingRoutes from "./routes/onboarding";
import implRoutes from "./routes/impl";
import invitationRoutes from "./routes/invitations";
import helpRoutes from "./routes/help";
import leadRoutes from "./routes/leads";
import platformRoutes from "./routes/platform";
import platformOnboardingRoutes from "./routes/platform-onboarding";
import platformBillingRoutes from "./routes/platform-billing";
import platformSupportRoutes from "./routes/platform-support";
import platformConsoleRoutes from "./routes/platform-console";
import supportRoutes from "./routes/support";
import onlineOrderRoutes from "./routes/online-orders";
import posRoutes from "./routes/pos";
import { buildAppRobotsTxt, buildDemoRobotsTxt, buildDirectOrderSitemapXml, publicOrigin, renderHtmlWithMeta } from "./lib/website-meta";
import { getDirectOrderPublicSeo, listPublishedDirectOrderSlugs } from "./services/direct-order-seo";

// No top-level await here: Hostinger's LiteSpeed launcher loads the entry graph with require(),
// and Node/Bun refuse require() for async modules. Startup runs in startServer().
const app = new Hono<AppEnv>();

// Hold requests until database initialization completes. This lets the HTTP listener bind
// immediately after the fail-closed identity check, within Hostinger's startup window,
// without serving any request against an uninitialised database.
let startupReady: Promise<void> = Promise.resolve();
app.use("*", async (_c, next) => {
  await startupReady;
  await next();
});

// Correlation id, security headers and a per-response CSP nonce for server-injected JSON-LD.
app.use("*", async (c, next) => {
  const cid = c.req.header("x-correlation-id") || crypto.randomUUID();
  const nonce = crypto.randomUUID().replace(/-/g, "");
  c.set("correlationId", cid);
  c.set("cspNonce", nonce);
  await next();
  c.header("x-correlation-id", cid);
  c.header("x-content-type-options", "nosniff");
  c.header("x-frame-options", "SAMEORIGIN");
  c.header("referrer-policy", "same-origin");
  c.header("permissions-policy", "camera=(self), microphone=(), geolocation=()");
  c.header(
    "content-security-policy",
    [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self'",
      "form-action 'self'",
      ...(process.env.NODE_ENV === "production" ? ["upgrade-insecure-requests"] : []),
    ].join("; "),
  );
  if (process.env.NODE_ENV === "production") c.header("strict-transport-security", "max-age=31536000; includeSubDomains");
});

// Exact-origin CORS for the static marketing website. Only /api/public/* is cross-origin accessible, without cookies.
app.use("/api/public/*", async (c, next) => {
  const origin = normalizeHttpOrigin(c.req.header("origin"));
  const allowed = !!origin && isApprovedMarketingOrigin(origin);
  c.header("Vary", "Origin");
  if (allowed && origin) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    c.header("Access-Control-Allow-Headers", "Content-Type");
    c.header("Access-Control-Max-Age", "86400");
  }
  if (c.req.method === "OPTIONS") {
    if (!allowed) return c.json({ ok: false, error: "Origin not allowed", code: "CORS_FORBIDDEN" }, 403);
    return c.body(null, 204);
  }
  await next();
});

// Same-origin check for mutating API requests (defence in depth on top of SameSite=Lax cookies).
app.use("/api/*", async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    if (origin) {
      try {
        const o = new URL(origin);
        const host = c.req.header("host") ?? "";
        const forwardedHost = (c.req.header("x-forwarded-host") ?? "").split(",")[0].trim();
        const devLocal = process.env.NODE_ENV !== "production" && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(o.host);
        // Only public website endpoints accept state-changing calls from approved marketing origins.
        const approvedMarketingCall = c.req.path.startsWith("/api/public/") && isApprovedMarketingOrigin(origin);
        if (o.host !== host && (!forwardedHost || o.host !== forwardedHost) && !devLocal && !approvedMarketingCall) {
          return c.json({ ok: false, error: "Cross-origin request blocked", code: "CSRF" }, 403);
        }
      } catch {
        return c.json({ ok: false, error: "Invalid origin", code: "CSRF" }, 403);
      }
    }
  }
  await next();
});

app.use("/api/*", attachAuth);

// Public demo hardening: platform administration and implementation-specialist APIs never run on the public demo.
app.use("/api/platform/*", async (c, next) => {
  if (publicDemoInstance()) {
    return c.json({ ok: false, error: "Platform administration is not available on the public demo instance", code: "DEMO_INSTANCE" }, 403);
  }
  await next();
});
// Partner webhooks are server-to-server only; they are never available on the public demo instance.
app.use("/api/webhooks/*", async (c, next) => {
  if (publicDemoInstance()) {
    return c.json({ ok: false, error: "Partner webhooks are not available on the public demo instance", code: "DEMO_INSTANCE" }, 403);
  }
  await next();
});
app.use("/api/impl/*", async (c, next) => {
  if (publicDemoInstance()) {
    return c.json({ ok: false, error: "Implementation access is not available on the public demo instance", code: "DEMO_INSTANCE" }, 403);
  }
  await next();
});

app.get("/api/health", (c) => c.json({ ok: true, service: "onepos", time: new Date().toISOString(), demoMode: demoEnabled(), publicDemo: publicDemoInstance() }));

app.route("/", authRoutes);
app.route("/", orgRoutes);
app.route("/", menuRoutes);
app.route("/", tableRoutes);
app.route("/", orderRoutes);
app.route("/", kitchenRoutes);
app.route("/", billingRoutes);
app.route("/", paymentRoutes);
app.route("/", inventoryRoutes);
app.route("/", customerRoutes);
app.route("/", employeeRoutes);
app.route("/", expenseRoutes);
app.route("/", dashboardRoutes);
app.route("/", reportRoutes);
app.route("/", auditRoutes);
app.route("/", documentRoutes);
app.route("/", importRoutes);
app.route("/", onboardingRoutes);
app.route("/", implRoutes);
app.route("/", invitationRoutes);
app.route("/", helpRoutes);
app.route("/", leadRoutes);
app.route("/", platformRoutes);
app.route("/", platformOnboardingRoutes);
app.route("/", platformBillingRoutes);
app.route("/", platformSupportRoutes);
app.route("/", platformConsoleRoutes);
app.route("/", supportRoutes);
app.route("/", onlineOrderRoutes);
app.route("/", posRoutes);

app.onError((err, c) => {
  if (err instanceof HttpError) {
    return c.json({ ok: false, error: err.message, code: err.code ?? "ERROR", details: err.details ?? null }, err.status as any);
  }
  console.error(`[karobix] Unhandled error on ${c.req.method} ${c.req.path}:`, err);
  return c.json({ ok: false, error: "Something went wrong on our side. Please try again.", code: "INTERNAL" }, 500);
});

// ---- SEO files for the app and demo domains ----
// The public marketing website (karobix.in) is a static build with its own robots.txt, sitemap.xml and llms.txt.
app.get("/robots.txt", (c) => {
  const body = publicDemoInstance() ? buildDemoRobotsTxt() : buildAppRobotsTxt(publicOrigin(c));
  return c.text(body, 200, { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" });
});
app.get("/sitemap.xml", async (c) => {
  if (publicDemoInstance()) return c.json({ ok: false, error: "Not found", code: "NOT_FOUND" }, 404);
  try {
    const slugs = await listPublishedDirectOrderSlugs();
    return c.body(buildDirectOrderSitemapXml(publicOrigin(c), slugs), 200, { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=600" });
  } catch {
    return c.body(buildDirectOrderSitemapXml(publicOrigin(c), []), 200, { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=600" });
  }
});

// ---- Static frontend (web/dist) with SPA fallback ----
const distDir = resolve(process.cwd(), "dist");
app.get("*", async (c) => {
  const path = decodeURIComponent(c.req.path);
  if (path.startsWith("/api/")) return c.json({ ok: false, error: "API route not found", code: "NOT_FOUND" }, 404);
  const candidate = resolve(join(distDir, path === "/" ? "index.html" : path));
  // `/` and `/index.html` must go through renderHtmlWithMeta below so the home page
  // gets server-injected canonical, Open Graph and JSON-LD tags on the first response.
  if (path !== "/" && path !== "/index.html" && candidate.startsWith(distDir + sep) && existsSync(candidate) && statSync(candidate).isFile()) {
    const res = new Response(Bun.file(candidate), {
      headers: { "content-type": staticContentType(candidate) },
    });
    if (path.startsWith("/assets/")) res.headers.set("cache-control", "public, max-age=31536000, immutable");
    if (path === "/sw.js") res.headers.set("cache-control", "no-cache");
    return res;
  }
  const index = join(distDir, "index.html");
  if (existsSync(index)) {
    const origin = publicOrigin(c);
    const demo = publicDemoInstance();
    let override: {
      title: string;
      description: string;
      canonicalPath?: string | null;
      robots: string;
      jsonLd?: Record<string, unknown>[];
    } | null = null;
    let robotsHeader = "noindex, nofollow";
    const orderMatch = demo ? null : /^\/order\/([^/]+)\/?$/.exec(path);
    if (orderMatch) {
      let slug = orderMatch[1];
      try {
        slug = decodeURIComponent(orderMatch[1]);
      } catch {
        slug = "";
      }
      const seo = await getDirectOrderPublicSeo(slug);
      if (seo) {
        const base = origin.replace(/\/+$/, "");
        const canonicalPath = `/order/${encodeURIComponent(seo.slug)}`;
        const canonical = `${base}${canonicalPath}`;
        const title = `${seo.name} | Order online | KAROBIX`;
        const restaurant: Record<string, unknown> = {
          "@context": "https://schema.org",
          "@type": "Restaurant",
          name: seo.name,
          url: canonical,
          description: seo.description,
          ...(seo.phone ? { telephone: seo.phone } : {}),
          ...(seo.address
            ? { address: { "@type": "PostalAddress", ...seo.address, addressCountry: "IN" } }
            : {}),
          hasMenu: {
            "@type": "Menu",
            name: `${seo.name} menu`,
            url: canonical,
            hasMenuSection: seo.menuSections.map((section) => ({
              "@type": "MenuSection",
              name: section.name,
              hasMenuItem: section.items.map((item) => ({ "@type": "MenuItem", name: item })),
            })),
          },
        };
        override = {
          title,
          description: seo.description,
          canonicalPath,
          robots: "index,follow",
          jsonLd: [
            restaurant,
            {
              "@context": "https://schema.org",
              "@type": "WebPage",
              name: title,
              description: seo.description,
              url: canonical,
              about: { "@type": "Restaurant", name: seo.name, url: canonical },
            },
          ],
        };
        robotsHeader = "index, follow";
      } else {
        override = {
          title: "Online ordering not available | KAROBIX",
          description: "This restaurant's online ordering page is not available. Check the link or contact the restaurant directly.",
          robots: "noindex,nofollow",
        };
      }
    }
    const html = renderHtmlWithMeta(readFileSync(index, "utf8"), path, origin, c.get("cspNonce"), {
      publicDemo: demo,
      appOnly: !demo && !override,
      override: override ?? undefined,
    });
    return new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-cache",
        "x-robots-tag": robotsHeader,
      },
    });
  }
  return c.text("KAROBIX API is running. Build the frontend with `bun run build` and restart, or run the Vite dev server with `bun run dev:web`.", 200);
});

const port = Number(process.env.PORT || 3000);
// In production the app must accept traffic from the platform proxy, not only loopback.
const hostname = process.env.HOST || (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

async function startServer(): Promise<void> {
  // Fail closed before opening the database or binding the listener if runtime identity/config is wrong.
  const identity = assertRuntimeIdentity(process.env);
  console.log(`[karobix] Runtime identity verified: ${identity.role}`);
  const startup = ensureSeeded();
  startupReady = startup;
  serve({ fetch: app.fetch, port, hostname });
  console.log(`KAROBIX server listening on http://${hostname}:${port}`);
  await startup;
  console.log("[karobix] Startup initialization complete");
}

if (import.meta.main) {
  startServer().catch((err) => {
    console.error("[karobix] Failed to start server:", err);
    process.exit(1);
  });
}

export { app, startServer };

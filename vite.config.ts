import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { build as esbuild } from "esbuild";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isValidMeasurementId } from "./web/src/marketing/analytics-core";
import {
  addMetaCsp,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  renderHtmlWithMeta,
  seoPages,
} from "./server/lib/website-meta";

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

type BuildEnv = Record<string, string | undefined>;

function verificationTags(env: BuildEnv): string {
  const google = (env.GOOGLE_SITE_VERIFICATION || env.VITE_GOOGLE_SITE_VERIFICATION || "").trim();
  const bing = (env.BING_SITE_VERIFICATION || env.VITE_BING_SITE_VERIFICATION || "").trim();
  const tags: string[] = [];
  if (/^[A-Za-z0-9_-]{8,}$/.test(google)) tags.push(`<meta name="google-site-verification" content="${escapeAttr(google)}" />`);
  if (/^[A-Za-z0-9_-]{8,}$/.test(bing)) tags.push(`<meta name="msvalidate.01" content="${escapeAttr(bing)}" />`);
  return tags.join("\n    ");
}

/** Render each public marketing page to static HTML so crawlers see the full content without JavaScript. */
async function prerenderMarketing(outDir: string, origin: string, apiOrigin: string, analytics: boolean, env: BuildEnv): Promise<number> {
  const ssrEntry = resolve(__dirname, ".kb-ssr-entry.mjs");
  try {
    await esbuild({
      entryPoints: [resolve(__dirname, "web/src/entry-server.tsx")],
      outfile: ssrEntry,
      bundle: true,
      format: "esm",
      platform: "node",
      target: "node20",
      jsx: "automatic",
      packages: "external",
      logLevel: "silent",
      define: {
        "import.meta.env": JSON.stringify({
          VITE_SITE_MODE: "marketing",
          VITE_SITE_URL: origin,
          VITE_API_BASE_URL: apiOrigin,
          VITE_GA4_MEASUREMENT_ID: (env.VITE_GA4_MEASUREMENT_ID || "").trim(),
          PROD: true,
          DEV: false,
          SSR: true,
        }),
      },
    });
    const mod = (await import(`${pathToFileURL(ssrEntry).href}?t=${Date.now()}`)) as { render: (path: string) => string };
    const template = readFileSync(resolve(outDir, "index.html"), "utf8");
    const verification = verificationTags(env);
    let renderedCount = 0;

    for (const { path } of seoPages()) {
      let html = renderHtmlWithMeta(template, path, origin, undefined, { trailingSlash: true });
      let body = "";
      try {
        body = mod.render(path);
      } catch (error) {
        console.warn(`[karobix-seo] Prerender failed for ${path}:`, error instanceof Error ? error.message : String(error));
      }
      if (body) {
        renderedCount += 1;
        html = html.replace(/<!--kb-app-->[\s\S]*?<!--\/kb-app-->/, () => `<!--kb-app-->${body}<!--/kb-app-->`);
      }
      if (path === "/") {
        html = html.replace(
          /<\/head>/i,
          '    <link rel="preload" as="image" href="/product/dashboard.webp" type="image/webp" fetchpriority="high" />\n  </head>',
        );
      }
      if (verification) html = html.replace(/<\/head>/i, `    ${verification}\n  </head>`);
      html = addMetaCsp(html, [apiOrigin], { analytics });
      if (path === "/") {
        writeFileSync(resolve(outDir, "index.html"), html);
        continue;
      }
      const dir = resolve(outDir, path.replace(/^\/+/, ""));
      mkdirSync(dir, { recursive: true });
      writeFileSync(resolve(dir, "index.html"), html);
    }
    return renderedCount;
  } finally {
    rmSync(ssrEntry, { force: true });
  }
}

/**
 * App/demo builds copy the shared SEO route manifest into dist so the Bun server can inject route metadata.
 * The marketing build statically renders one HTML file per route (with crawlable body content),
 * plus sitemap.xml, robots.txt and llms.txt.
 */
function buildOutputs(isMarketing: boolean, outDir: string, marketingOrigin: string, apiOrigin: string, env: BuildEnv): Plugin {
  return {
    name: "karobix-build-outputs",
    async closeBundle() {
      if (!isMarketing) {
        const src = resolve(__dirname, "web/seo.json");
        const dest = resolve(outDir, "seo.json");
        if (existsSync(src)) copyFileSync(src, dest);
        return;
      }

      // Files that belong only to the static marketing root (for example search-engine verification files).
      // Kept out of web/public so app and demo builds never include them.
      const marketingPublic = resolve(__dirname, "web/marketing-public");
      if (existsSync(marketingPublic)) cpSync(marketingPublic, outDir, { recursive: true });

      const analytics = isValidMeasurementId(env.VITE_GA4_MEASUREMENT_ID);
      const urlOptions = { trailingSlash: true };
      const rendered = await prerenderMarketing(outDir, marketingOrigin, apiOrigin, analytics, env);
      writeFileSync(resolve(outDir, "sitemap.xml"), buildSitemapXml(marketingOrigin, urlOptions));
      writeFileSync(resolve(outDir, "robots.txt"), buildRobotsTxt(marketingOrigin));
      writeFileSync(resolve(outDir, "llms.txt"), buildLlmsTxt(marketingOrigin));
      console.log(`[karobix-seo] Prerendered ${rendered} marketing pages, sitemap, robots.txt and llms.txt`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const isMarketing = mode === "marketing";
  // Public marketing identifiers live in the tracked .env.marketing file. Real shell env vars win.
  const fileEnv = loadEnv(mode, process.cwd(), "");
  const env: BuildEnv = { ...fileEnv, ...process.env };
  const rawOrigin = (env.VITE_SITE_URL || "https://karobix.in").trim().replace(/\/+$/, "");
  const marketingOrigin = /^https?:\/\/[^\s/]+$/i.test(rawOrigin) ? rawOrigin : "https://karobix.in";
  const rawApiOrigin = (env.VITE_API_BASE_URL || "https://app.karobix.in").trim().replace(/\/+$/, "");
  const apiOrigin = /^https?:\/\/[^\s/]+$/i.test(rawApiOrigin) ? rawApiOrigin : "https://app.karobix.in";
  const outDir = resolve(__dirname, isMarketing ? "dist-marketing" : "dist");

  return {
    root: resolve(__dirname, "web"),
    plugins: [react(), tailwindcss(), buildOutputs(isMarketing, outDir, marketingOrigin, apiOrigin, env)],
    define: {
      // Build-time site mode: `vite build --mode marketing` produces the static company site;
      // the default build produces the full app (used by app.karobix.in and demo.karobix.in).
      "import.meta.env.VITE_SITE_MODE": JSON.stringify(isMarketing ? "marketing" : "app"),
      "import.meta.env.VITE_SITE_URL": JSON.stringify(isMarketing ? marketingOrigin : ""),
    },
    build: {
      outDir,
      emptyOutDir: true,
    },
    server: {
      host: "127.0.0.1",
      port: 5173,
      proxy: {
        "/api": "http://127.0.0.1:3000",
      },
    },
  };
});

import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { addMetaCsp, buildRobotsTxt, buildSitemapXml, renderHtmlWithMeta, seoPages } from "./server/lib/website-meta";

/**
 * Restyle the first-paint splash for the marketing build only, so app and demo shells stay untouched.
 */
function marketingSplash(isMarketing: boolean): Plugin {
  return {
    name: "karobix-marketing-splash",
    transformIndexHtml(html) {
      if (!isMarketing) return html;
      return html
        .replace("background: #fff8f1;", "background: #0a0d0d;")
        .replace("color: #292521;", "color: #f3eee4;")
        .replace("color: #79716b;", "color: rgba(243, 238, 228, 0.62);")
        .replace('<img src="/logo.svg" alt="" />', '<img src="/brand/karobix-mark.svg" alt="" />')
        .replace("Every Business. One Platform.", "Restaurant operating system");
    },
  };
}

/**
 * App/demo builds copy the shared SEO route manifest into dist so the Bun server can inject route metadata.
 * The marketing build statically renders one HTML file per route plus sitemap.xml and robots.txt.
 */
function buildOutputs(isMarketing: boolean, outDir: string, marketingOrigin: string, apiOrigin: string): Plugin {
  return {
    name: "karobix-build-outputs",
    closeBundle() {
      if (!isMarketing) {
        const src = resolve(__dirname, "web/seo.json");
        const dest = resolve(outDir, "seo.json");
        if (existsSync(src)) copyFileSync(src, dest);
        return;
      }

      const template = readFileSync(resolve(outDir, "index.html"), "utf8");
      const urlOptions = { trailingSlash: true };
      for (const { path } of seoPages()) {
        let html = renderHtmlWithMeta(template, path, marketingOrigin, undefined, urlOptions);
        html = addMetaCsp(html, [apiOrigin]);
        if (path === "/") {
          writeFileSync(resolve(outDir, "index.html"), html);
          continue;
        }
        const dir = resolve(outDir, path.replace(/^\/+/, ""));
        mkdirSync(dir, { recursive: true });
        writeFileSync(resolve(dir, "index.html"), html);
      }
      writeFileSync(resolve(outDir, "sitemap.xml"), buildSitemapXml(marketingOrigin, urlOptions));
      writeFileSync(resolve(outDir, "robots.txt"), buildRobotsTxt(marketingOrigin));
    },
  };
}

export default defineConfig(({ mode }) => {
  const isMarketing = mode === "marketing";
  const rawOrigin = (process.env.VITE_SITE_URL || "https://karobix.in").trim().replace(/\/+$/, "");
  const marketingOrigin = /^https?:\/\/[^\s/]+$/i.test(rawOrigin) ? rawOrigin : "https://karobix.in";
  const rawApiOrigin = (process.env.VITE_API_BASE_URL || "https://app.karobix.in").trim().replace(/\/+$/, "");
  const apiOrigin = /^https?:\/\/[^\s/]+$/i.test(rawApiOrigin) ? rawApiOrigin : "https://app.karobix.in";
  const outDir = resolve(__dirname, isMarketing ? "dist-marketing" : "dist");

  return {
    root: resolve(__dirname, "web"),
    plugins: [react(), tailwindcss(), marketingSplash(isMarketing), buildOutputs(isMarketing, outDir, marketingOrigin, apiOrigin)],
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

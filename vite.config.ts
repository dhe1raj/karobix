import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

/** Copy the shared SEO route manifest into dist so the Bun server can inject unique route metadata. */
function seoManifest(): Plugin {
  return {
    name: "karobix-seo-manifest",
    closeBundle() {
      const src = resolve(__dirname, "web/seo.json");
      const dest = resolve(__dirname, "dist/seo.json");
      if (existsSync(src)) copyFileSync(src, dest);
    },
  };
}

export default defineConfig({
  root: resolve(__dirname, "web"),
  plugins: [react(), tailwindcss(), seoManifest()],
  build: {
    outDir: resolve(__dirname, "dist"),
    emptyOutDir: true,
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:3000",
    },
  },
});

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Hostinger's Node app preset expects dist/index.js as the runtime entry file.
// The actual HTTP server lives in server/index.ts (Bun + Hono); this tiny shim
// lets the repository keep one source of truth while satisfying the preset.
const distDir = resolve(process.cwd(), "dist");
mkdirSync(distDir, { recursive: true });
writeFileSync(
  resolve(distDir, "index.js"),
  '// Hostinger Node app entry. Starts the KAROBIX Bun + Hono server.\nimport "../server/index.ts";\n',
  "utf8",
);
console.log("Created dist/index.js entry shim");

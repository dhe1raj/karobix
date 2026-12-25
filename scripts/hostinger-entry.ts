import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Hostinger's LiteSpeed launcher loads the entry file with require(), so this shim must stay
// synchronous at module scope (no top-level await). The shim starts the real server explicitly
// because import.meta.main is false when another file requires server/index.ts.
const distDir = resolve(process.cwd(), "dist");
mkdirSync(distDir, { recursive: true });
writeFileSync(
  resolve(distDir, "index.js"),
  [
    "// Hostinger Bun runtime entry. Starts the KAROBIX Bun + Hono server.",
    'import { startServer } from "../server/index.ts";',
    "",
    "startServer().catch((err) => {",
    '  console.error("[karobix] Failed to start server:", err);',
    "  process.exit(1);",
    "});",
    "",
  ].join("\n"),
  "utf8",
);
console.log("Created dist/index.js entry shim");

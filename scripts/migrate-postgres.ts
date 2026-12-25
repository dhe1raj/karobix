/**
 * Apply versioned PostgreSQL migrations (server/db/migrations) to DATABASE_URL.
 *
 *   DB_DRIVER=postgres DATABASE_URL="postgres://..." bun run migrate:pg
 *
 * Safe to run repeatedly: applied versions are recorded in schema_migrations with checksums.
 * This script never transfers data and never prints the connection string or credentials.
 */
import { closeDb, initSchema } from "../server/db";
import { describePgTarget, sanitizePgError } from "../server/db/postgres";

const url = (process.env.DATABASE_URL ?? "").trim();
if (!url) {
  console.error("DATABASE_URL must be set for migrate:pg.");
  process.exit(1);
}
process.env.DB_DRIVER = "postgres";

try {
  await initSchema();
  console.log(JSON.stringify({ ok: true, target: describePgTarget(url), message: "PostgreSQL migrations are up to date." }));
} catch (err) {
  console.error("PostgreSQL migration failed:", sanitizePgError(err));
  process.exitCode = 1;
} finally {
  try {
    await closeDb();
  } catch {}
}

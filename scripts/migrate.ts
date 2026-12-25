/**
 * KAROBIX SQLite schema migration runner with backup.
 *
 * Usage:
 *   bun run scripts/migrate.ts            # back up the DB file, then apply idempotent migrations
 *   bun run scripts/migrate.ts --no-backup
 *
 * Applies server/schema.sql (CREATE TABLE IF NOT EXISTS) first, then server/migrations/*.sql.
 * Each applied file is recorded in schema_migrations so a file is not run twice.
 * No existing table, column or row is dropped or changed by these additive migrations.
 * This runner is for the SQLite rollback/comparison database only.
 * PostgreSQL schema migrations live in server/db/migrations/.
 */
import { Database } from "bun:sqlite";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const dbArg = process.env.ONEPOS_DB || "data/onepos.db";
const dbPath = dbArg === ":memory:" ? null : resolve(process.cwd(), dbArg);
const args = process.argv.slice(2);
const noBackup = args.includes("--no-backup");

if (!dbPath) {
  console.error("Migration needs a file database. ONEPOS_DB must not be :memory:.");
  process.exit(1);
}
mkdirSync(dirname(dbPath), { recursive: true });

let backupPath: string | null = null;
if (existsSync(dbPath) && !noBackup) {
  const dir = resolve(process.cwd(), "backup");
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  backupPath = join(dir, `${basename(dbPath)}.${stamp}.bak`);
  copyFileSync(dbPath, backupPath);
  console.log(`Backup created: ${backupPath}`);
}

const db = new Database(dbPath, { create: true });
db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;");

db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
)`);

let applied = 0;
const record = (version: string, name: string) => {
  db.query("INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(version, name, new Date().toISOString());
};
const isApplied = (version: string) => !!db.query("SELECT 1 FROM schema_migrations WHERE version = ?").get(version);

try {
  // Base schema is additive and safe on an existing database.
  if (!isApplied("base")) {
    db.exec(readFileSync(resolve(process.cwd(), "server/schema.sql"), "utf8"));
    record("base", "server/schema.sql");
    applied++;
    console.log("Applied base schema: server/schema.sql");
  }
  const migDir = resolve(process.cwd(), "server/migrations");
  const files = existsSync(migDir) ? readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort() : [];
  for (const file of files) {
    const version = file.split("_")[0];
    if (isApplied(`sqlite:${version}`)) continue;
    const sql = readFileSync(join(migDir, file), "utf8");
    db.exec(sql);
    record(`sqlite:${version}`, file);
    applied++;
    console.log(`Applied migration: ${file}`);
  }
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : String(err));
  db.close();
  process.exit(1);
}

const tables = db.query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[];
console.log(`Done. ${applied} migration file(s) applied. Database now has ${tables.length} tables.`);
if (backupPath) {
  console.log(`Rollback: stop the app, copy the backup back over ${dbPath}, then restart.`);
  console.log(`  cp "${backupPath}" "${dbPath}"`);
}
db.close();

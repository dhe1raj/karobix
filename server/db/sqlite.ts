import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { DbAdapter, RunResult, SqlParam } from "./types";

interface RawSqliteStmt {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid?: number | bigint };
}

interface RawSqliteDb {
  exec(sql: string): void;
  query?(sql: string): RawSqliteStmt;
  prepare?(sql: string): RawSqliteStmt;
  close(): void;
}

function openSqliteDatabase(dbPath: string): RawSqliteDb {
  // Prefer native bun:sqlite when running on Bun; fall back to Node 22+ node:sqlite for tooling/tests.
  if (typeof (globalThis as any).Bun !== "undefined") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Database } = require("bun:sqlite");
    return new Database(dbPath, { create: true });
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite");
  return new DatabaseSync(dbPath);
}

function stmtFor(db: RawSqliteDb, sql: string): RawSqliteStmt {
  if (typeof db.query === "function") return db.query(sql);
  return db.prepare!(sql);
}

export function createSqliteAdapter(): DbAdapter & { dbPath: string } {
  const configured = process.env.ONEPOS_DB || "data/onepos.db";
  const dbPath = configured === ":memory:" ? ":memory:" : resolve(process.cwd(), configured);
  if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });

  const db = openSqliteDatabase(dbPath);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

  const txDepth = new AsyncLocalStorage<number>();
  // Serialize top-level async transactions in SQLite so concurrent promises never collide on BEGIN.
  let txQueue: Promise<void> = Promise.resolve();

  function ensureColumn(table: string, column: string, definition: string): void {
    if (!/^[a-z_]+$/.test(table) || !/^[a-z_]+$/.test(column)) throw new Error("Invalid schema target");
    const cols = stmtFor(db, `PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  return {
    driver: "sqlite",
    dbPath,

    async initSchema(): Promise<void> {
      const sql = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
      db.exec(sql);
      ensureColumn("products", "hsn", "TEXT");
      ensureColumn("invoices", "cgst_paise", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("invoices", "sgst_paise", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("invoices", "igst_paise", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("invoices", "tax_inclusive", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("invoice_items", "cgst_paise", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("invoice_items", "sgst_paise", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("invoice_items", "igst_paise", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("documents", "storage_provider", "TEXT NOT NULL DEFAULT 'local'");
      ensureColumn("documents", "storage_bucket", "TEXT");
      ensureColumn("documents", "storage_path", "TEXT");
      ensureColumn("refunds", "idempotency_key", "TEXT");
      ensureColumn("refunds", "failure_reason", "TEXT");
      ensureColumn("business_profiles", "service_modes_json", "TEXT NOT NULL DEFAULT '[\"TABLE\",\"COUNTER\"]'");
      ensureColumn("employee_invitations", "invite_kind", "TEXT NOT NULL DEFAULT 'STAFF'");
      // Business operations platform (additive, backward compatible).
      ensureColumn("users", "platform_role", "TEXT");
      ensureColumn("users", "mfa_enabled", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("users", "mfa_secret", "TEXT");
      ensureColumn("users", "mfa_pending_secret", "TEXT");
      ensureColumn("users", "mfa_enabled_at", "TEXT");
      ensureColumn("plans", "yearly_price_paise", "INTEGER NOT NULL DEFAULT 0");
      ensureColumn("plans", "description", "TEXT");
      ensureColumn("plans", "trial_days", "INTEGER NOT NULL DEFAULT 14");
      ensureColumn("plans", "is_active", "INTEGER NOT NULL DEFAULT 1");
      ensureColumn("subscriptions", "billing_period", "TEXT NOT NULL DEFAULT 'monthly'");
      ensureColumn("subscriptions", "trial_ends_at", "TEXT");
      ensureColumn("subscriptions", "cancelled_at", "TEXT");
      ensureColumn("website_leads", "crm_stage", "TEXT NOT NULL DEFAULT 'NEW'");
      ensureColumn("website_leads", "lead_source", "TEXT");
      ensureColumn("website_leads", "location", "TEXT");
      ensureColumn("website_leads", "interested_plan", "TEXT");
      ensureColumn("website_leads", "assigned_to", "TEXT");
      ensureColumn("website_leads", "next_follow_up_at", "TEXT");
      ensureColumn("website_leads", "converted_tenant_id", "TEXT");
      ensureColumn("website_leads", "converted_at", "TEXT");
      ensureColumn("website_leads", "created_by", "TEXT");
      ensureColumn("website_leads", "created_by_name", "TEXT");
      db.exec(
        "CREATE INDEX IF NOT EXISTS idx_website_leads_stage ON website_leads(crm_stage, created_at); CREATE INDEX IF NOT EXISTS idx_website_leads_assigned ON website_leads(assigned_to, next_follow_up_at);",
      );
      db.exec(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_refunds_tenant_idempotency ON refunds(tenant_id, idempotency_key); CREATE INDEX IF NOT EXISTS idx_refunds_payment_status ON refunds(payment_id, status);",
      );
    },

    async all<T = any>(sql: string, ...params: SqlParam[]): Promise<T[]> {
      return stmtFor(db, sql).all(...params) as T[];
    },

    async get<T = any>(sql: string, ...params: SqlParam[]): Promise<T | undefined> {
      const row = stmtFor(db, sql).get(...params);
      return (row ?? undefined) as T | undefined;
    },

    async run(sql: string, ...params: SqlParam[]): Promise<RunResult> {
      const res = stmtFor(db, sql).run(...params);
      return { changes: Number(res.changes ?? 0), id: Number(res.lastInsertRowid ?? 0) };
    },

    async tx<T>(fn: () => Promise<T>): Promise<T> {
      const current = txDepth.getStore() ?? 0;
      if (current > 0) {
        return txDepth.run(current + 1, fn);
      }
      const prev = txQueue;
      let release!: () => void;
      txQueue = new Promise<void>((r) => {
        release = r;
      });
      await prev;
      try {
        db.exec("BEGIN IMMEDIATE");
        try {
          const result = await txDepth.run(1, fn);
          db.exec("COMMIT");
          return result;
        } catch (err) {
          try {
            db.exec("ROLLBACK");
          } catch {}
          throw err;
        }
      } finally {
        release();
      }
    },

    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },

    async close(): Promise<void> {
      db.close();
    },
  };
}

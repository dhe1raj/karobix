import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import postgres from "postgres";
import type { DbAdapter, RunResult, SqlParam } from "./types";
import { HttpError } from "../lib/util";

/**
 * Translate `?` positional placeholders (outside SQL string literals) to PostgreSQL `$1, $2, ...`,
 * and adapt the SQLite idioms that remain in the shared query layer.
 */
export function adaptSqlForPostgres(rawSql: string): string {
  let sql = rawSql
    .replace(/\bORDER\s+BY\s+([a-zA-Z_][a-zA-Z0-9_]*\.)?rowid\b/gi, "ORDER BY $1seq")
    .replace(/,\s*([a-zA-Z_][a-zA-Z0-9_]*\.)?rowid\b/gi, ", $1seq")
    // SQLite GROUP_CONCAT(DISTINCT x) -> PostgreSQL STRING_AGG(DISTINCT x, ',') (single-argument STRING_AGG is invalid).
    .replace(/\bGROUP_CONCAT\s*\(\s*DISTINCT\s+([^(),]+?)\s*\)/gi, "STRING_AGG(DISTINCT $1, ',')")
    .replace(/\bGROUP_CONCAT\s*\(/gi, "STRING_AGG(")
    // SQLite LIKE is case-insensitive for ASCII; PostgreSQL LIKE is not. Use ILIKE to keep search behaviour.
    .replace(/\bLIKE\b/gi, "ILIKE")
    // SQLite scalar MAX(0, x) -> PostgreSQL GREATEST(0, x). Aggregate MAX(x) is not affected.
    .replace(/\bMAX\s*\(\s*0\s*,/gi, "GREATEST(0,")
    .replace(/\?\s+IS\s+NULL\b/gi, "CAST(? AS TEXT) IS NULL")
    .replace(/\?\s*=\s*'([A-Za-z0-9_-]+)'/g, "CAST(? AS TEXT) = '$1'");

  // INSERT OR IGNORE INTO <table> (<cols>) VALUES (...) -> INSERT INTO ... ON CONFLICT DO NOTHING
  if (/^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i.test(sql)) {
    sql = sql.replace(/^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i, "INSERT INTO").replace(/;?\s*$/, " ON CONFLICT DO NOTHING");
  }

  let out = "";
  let idx = 1;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) {
      if (inSingle && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
      out += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      out += ch;
      continue;
    }
    if (ch === "?" && !inSingle && !inDouble) {
      out += `$${idx++}`;
      continue;
    }
    out += ch;
  }
  return out;
}

function isLocalPgUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "::1";
  } catch {
    return false;
  }
}

/** Return only the host/database part of a connection string for safe logs. Never includes credentials. */
export function describePgTarget(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname}${u.port ? ":" + u.port : ""}/${u.pathname.replace(/^\//, "")}`;
  } catch {
    return "(invalid URL)";
  }
}

/** Remove any accidental credentials from an error message before logging. */
export function sanitizePgError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]");
}

function wrapPgError(err: unknown, context: string): Error {
  // Preserve application HTTP errors (validation, permission, conflict) so the API returns 4xx, not 500.
  if (err instanceof HttpError) return err;
  const code = (err as any)?.code ? ` [${(err as any).code}]` : "";
  if (["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "28P01", "28000", "3D000", "53300"].includes(String((err as any)?.code ?? ""))) {
    return new Error(`PostgreSQL connection failed${code} during ${context}. Check DATABASE_URL, the database password and network access. Credentials are not logged.`);
  }
  const safe = sanitizePgError(err);
  return new Error(`PostgreSQL error${code} during ${context}: ${safe}`);
}

export function createPostgresAdapter(): DbAdapter {
  const url = (process.env.DATABASE_URL ?? "").trim();
  if (!url) {
    throw new Error("DATABASE_URL must be set on the server when DB_DRIVER=postgres. Do not put it in VITE variables or frontend code.");
  }
  if (!/^postgres(?:ql)?:\/\//i.test(url)) {
    throw new Error("DATABASE_URL must start with postgres:// or postgresql://");
  }
  const max = Math.min(20, Math.max(1, Number(process.env.PG_POOL_MAX || 5) || 5));
  const sql = postgres(url, {
    max,
    idle_timeout: 20,
    max_lifetime: 60 * 30,
    connect_timeout: 15,
    prepare: false, // Required for Supabase PgBouncer transaction pooler compatibility.
    ssl: isLocalPgUrl(url) ? false : "require",
    transform: { undefined: null },
    types: {
      // Preserve numeric JS semantics for COUNT(*), SUM(paise), and float quantities.
      bigint: {
        to: 20,
        from: [20],
        parse: (v: string) => Number(v),
        serialize: (v: unknown) => String(v),
      },
      numeric: {
        to: 1700,
        from: [1700],
        parse: (v: string) => Number(v),
        serialize: (v: unknown) => String(v),
      },
      // Return TIMESTAMPTZ as UTC ISO strings to preserve existing date handling across API and UI.
      timestamptz: {
        to: 1184,
        from: [1184],
        parse: (v: string) => new Date(v).toISOString(),
        serialize: (v: unknown) => (v instanceof Date ? v.toISOString() : String(v)),
      },
    },
  });

  const txStore = new AsyncLocalStorage<postgres.TransactionSql>();
  const runner = () => txStore.getStore() ?? sql;

  async function initSchema(): Promise<void> {
    const migDir = resolve(process.cwd(), "server/db/migrations");
    if (!existsSync(migDir)) throw new Error("PostgreSQL migration directory server/db/migrations is missing");
    try {
      await sql.unsafe(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum TEXT;
      `);
      const files = readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
      for (const file of files) {
        const version = file.split("_")[0];
        const ddl = readFileSync(join(migDir, file), "utf8");
        const checksum = createHash("sha256").update(ddl).digest("hex");
        await sql.begin(async (trx) => {
          // Transaction-scoped advisory lock: safe behind PgBouncer transaction pooling.
          await trx`SELECT pg_advisory_xact_lock(hashtext('karobix_schema_migrations'))`;
          const existing = await trx`SELECT version, checksum FROM schema_migrations WHERE version = ${version}`;
          if (existing.length > 0) {
            if (existing[0].checksum && existing[0].checksum !== checksum) {
              throw new Error(`PostgreSQL migration ${file} changed after it was applied. Add a new migration instead of editing an applied file.`);
            }
            return;
          }
          await trx.unsafe(ddl);
          await trx`INSERT INTO schema_migrations (version, name, checksum) VALUES (${version}, ${file}, ${checksum})`;
        });
      }
    } catch (err) {
      throw wrapPgError(err, "schema migration");
    }
  }

  return {
    driver: "postgres",

    initSchema,

    async all<T = any>(query: string, ...params: SqlParam[]): Promise<T[]> {
      const pgSql = adaptSqlForPostgres(query);
      try {
        const rows = await runner().unsafe(pgSql, params as any[]);
        return Array.from(rows) as T[];
      } catch (err) {
        throw wrapPgError(err, "query");
      }
    },

    async get<T = any>(query: string, ...params: SqlParam[]): Promise<T | undefined> {
      const pgSql = adaptSqlForPostgres(query);
      try {
        const rows = await runner().unsafe(pgSql, params as any[]);
        return (rows[0] ?? undefined) as T | undefined;
      } catch (err) {
        throw wrapPgError(err, "query");
      }
    },

    async run(query: string, ...params: SqlParam[]): Promise<RunResult> {
      const pgSql = adaptSqlForPostgres(query);
      try {
        const res = await runner().unsafe(pgSql, params as any[]);
        return { changes: Number((res as any).count ?? 0), id: 0 };
      } catch (err) {
        throw wrapPgError(err, "write");
      }
    },

    async tx<T>(fn: () => Promise<T>): Promise<T> {
      if (txStore.getStore()) return fn();
      try {
        return (await sql.begin(async (trx) => txStore.run(trx, fn))) as T;
      } catch (err) {
        throw wrapPgError(err, "transaction");
      }
    },

    async exec(query: string): Promise<void> {
      try {
        await runner().unsafe(query);
      } catch (err) {
        throw wrapPgError(err, "statement");
      }
    },

    async close(): Promise<void> {
      await sql.end({ timeout: 5 });
    },
  };
}

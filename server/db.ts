import { createPostgresAdapter } from "./db/postgres";
import { createSqliteAdapter } from "./db/sqlite";
import type { DbAdapter, DbDriverName, RunResult, SqlParam } from "./db/types";

let _adapter: (DbAdapter & { dbPath?: string }) | null = null;

export function getDbDriver(): DbDriverName {
  const configured = (process.env.DB_DRIVER ?? "").trim().toLowerCase();
  if (configured === "postgres" || configured === "postgresql" || configured === "pg") return "postgres";
  if (configured === "sqlite" || configured === "") return "sqlite";
  throw new Error(`Unsupported DB_DRIVER="${configured}". Use "sqlite" or "postgres".`);
}

function adapter(): DbAdapter & { dbPath?: string } {
  if (!_adapter) {
    _adapter = getDbDriver() === "postgres" ? createPostgresAdapter() : createSqliteAdapter();
  }
  return _adapter;
}

export const dbDriver = (): DbDriverName => adapter().driver;
export const dbPath = () => adapter().dbPath ?? ":postgres:";

export function initSchema(): Promise<void> {
  return adapter().initSchema();
}

export function all<T = any>(sql: string, ...params: SqlParam[]): Promise<T[]> {
  return adapter().all<T>(sql, ...params);
}

export function get<T = any>(sql: string, ...params: SqlParam[]): Promise<T | undefined> {
  return adapter().get<T>(sql, ...params);
}

export function run(sql: string, ...params: SqlParam[]): Promise<RunResult> {
  return adapter().run(sql, ...params);
}

/** Run an async function inside a database transaction. Nested calls reuse the active transaction. */
export function tx<T>(fn: () => Promise<T>): Promise<T> {
  return adapter().tx(fn);
}

export function execSql(sql: string): Promise<void> {
  return adapter().exec(sql);
}

export async function closeDb(): Promise<void> {
  if (_adapter) {
    await _adapter.close();
    _adapter = null;
  }
}

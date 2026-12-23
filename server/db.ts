import { Database } from "bun:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const configured = process.env.ONEPOS_DB || "data/onepos.db";
export const dbPath = configured === ":memory:" ? ":memory:" : resolve(process.cwd(), configured);
if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });

export const db = new Database(dbPath, { create: true });
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

export function initSchema(): void {
  const sql = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  db.exec(sql);
}

type Param = string | number | bigint | boolean | null | Uint8Array;

export function all<T = any>(sql: string, ...params: Param[]): T[] {
  return db.query(sql).all(...params) as T[];
}

export function get<T = any>(sql: string, ...params: Param[]): T | undefined {
  const row = db.query(sql).get(...params);
  return (row ?? undefined) as T | undefined;
}

export function run(sql: string, ...params: Param[]): { changes: number; id: number } {
  const res = db.query(sql).run(...params);
  return { changes: res.changes, id: Number(res.lastInsertRowid) };
}

/** Run a function inside an immediate SQLite transaction. Nested calls reuse the outer transaction. */
export function tx<T>(fn: () => T): T {
  if (db.inTransaction) return fn();
  return db.transaction(fn)();
}

export function closeDb(): void {
  db.close();
}

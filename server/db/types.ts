export type DbDriverName = "sqlite" | "postgres";
export type SqlParam = string | number | bigint | boolean | null | Uint8Array;

export interface RunResult {
  changes: number;
  id: number;
}

export interface DbAdapter {
  readonly driver: DbDriverName;
  initSchema(): Promise<void>;
  all<T = any>(sql: string, ...params: SqlParam[]): Promise<T[]>;
  get<T = any>(sql: string, ...params: SqlParam[]): Promise<T | undefined>;
  run(sql: string, ...params: SqlParam[]): Promise<RunResult>;
  tx<T>(fn: () => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

/**
 * KAROBIX SQLite -> Supabase PostgreSQL data transfer (development data).
 *
 * Safe by default:
 *   bun run scripts/sqlite-to-postgres.ts                 # dry-run: read SQLite, validate, no writes
 *   bun run scripts/sqlite-to-postgres.ts --dry-run
 *   bun run scripts/sqlite-to-postgres.ts --apply         # requires DATABASE_URL (development/test target)
 *
 * Options:
 *   --source <sqlite-file>   (default: ONEPOS_DB or data/onepos.db)  opened READ-ONLY, never modified
 *   --report <json-file>     optional machine-readable reconciliation report
 *   --batch <n>              insert batch size (default 100)
 *
 * Behaviour:
 *  - Creates PostgreSQL schema via server/db/migrations (tracked in schema_migrations).
 *  - Copies all SQLite tables in foreign-key-safe order, preserving IDs and paise values.
 *  - Uses ON CONFLICT DO NOTHING so a retry never duplicates rows.
 *  - Records failed rows with table + primary key and reports skipped/duplicate rows.
 *  - Validates row counts, foreign keys and financial totals against the PostgreSQL target.
 *  - Never deletes the source SQLite database and never performs dual writes.
 */
import { Database } from "bun:sqlite";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";
import { createPostgresAdapter, describePgTarget, sanitizePgError } from "../server/db/postgres";

interface Args {
  apply: boolean;
  source: string;
  report: string | null;
  batch: number;
}

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const apply = argv.includes("--apply") && !argv.includes("--dry-run");
  let source = process.env.ONEPOS_DB || "data/onepos.db";
  let report: string | null = null;
  let batch = 100;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--source" && argv[i + 1]) source = argv[++i];
    else if (argv[i] === "--report" && argv[i + 1]) report = argv[++i];
    else if (argv[i] === "--batch" && argv[i + 1]) batch = Math.max(1, Math.min(1000, Number(argv[++i]) || 100));
  }
  return { apply, source, report, batch };
}

const args = parseArgs();
const sourcePath = resolve(process.cwd(), args.source);
if (!existsSync(sourcePath)) {
  console.error(`Source SQLite database not found: ${sourcePath}`);
  process.exit(1);
}
const sqlite = new Database(sourcePath, { readonly: true });
sqlite.exec("PRAGMA busy_timeout = 5000;");

const tables = (sqlite.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'schema_migrations' ORDER BY name").all() as { name: string }[]).map((r) => r.name);

function qid(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function columnsOf(table: string): string[] {
  return (sqlite.query(`PRAGMA table_info(${qid(table)})`).all() as { name: string }[]).map((c) => c.name);
}

function pkOf(table: string): string[] {
  const cols = sqlite.query(`PRAGMA table_info(${qid(table)})`).all() as { name: string; pk: number }[];
  return cols.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
}

function fksOf(table: string): { table: string; from: string; to: string }[] {
  const rows = sqlite.query(`PRAGMA foreign_key_list(${qid(table)})`).all() as { table: string; from: string; to: string | null }[];
  return rows.map((r) => ({ table: r.table, from: r.from, to: r.to || pkOf(r.table)[0] || "id" }));
}

// Topological order: parents before children.
function tableOrder(): string[] {
  const set = new Set(tables);
  const deps = new Map<string, Set<string>>();
  for (const t of tables) {
    deps.set(t, new Set(fksOf(t).map((f) => f.table).filter((p) => p !== t && set.has(p))));
  }
  const out: string[] = [];
  const remaining = new Set(tables);
  while (remaining.size) {
    const ready = [...remaining].filter((t) => [...(deps.get(t) ?? [])].every((d) => !remaining.has(d))).sort();
    if (!ready.length) {
      // Cycle: emit remaining alphabetically and report.
      out.push(...[...remaining].sort());
      break;
    }
    for (const t of ready) {
      out.push(t);
      remaining.delete(t);
    }
  }
  return out;
}

function sourceStats() {
  const counts: Record<string, number> = {};
  for (const t of tables) counts[t] = (sqlite.query(`SELECT COUNT(*) AS c FROM ${qid(t)}`).get() as { c: number }).c;
  const fkIssues: { table: string; ref: string; column: string; missing: number }[] = [];
  for (const t of tables) {
    for (const fk of fksOf(t)) {
      if (!tables.includes(fk.table)) continue;
      const missing = (sqlite.query(
        `SELECT COUNT(*) AS c FROM ${qid(t)} x LEFT JOIN ${qid(fk.table)} p ON p.${qid(fk.to)} = x.${qid(fk.from)} WHERE x.${qid(fk.from)} IS NOT NULL AND p.${qid(fk.to)} IS NULL`,
      ).get() as { c: number }).c;
      if (missing > 0) fkIssues.push({ table: t, ref: fk.table, column: fk.from, missing });
    }
  }
  return { counts, fkIssues };
}

const MONEY_TABLES: Record<string, string[]> = {
  orders: ["subtotal_paise", "discount_paise", "tax_paise", "total_paise", "service_charge_paise"],
  order_items: ["unit_price_paise", "modifier_total_paise", "tax_paise", "line_total_paise"],
  invoices: ["subtotal_paise", "discount_paise", "tax_paise", "total_paise", "paid_paise", "refunded_paise", "service_charge_paise", "round_off_paise"],
  invoice_items: ["unit_price_paise", "modifier_total_paise", "discount_paise", "tax_paise", "line_total_paise"],
  payments: ["amount_paise"],
  refunds: ["amount_paise"],
  credit_notes: ["amount_paise"],
  expenses: ["amount_paise"],
  purchase_orders: ["total_paise"],
  purchase_order_items: ["unit_cost_paise"],
  goods_receipts: ["total_paise"],
  products: ["price_paise"],
  ingredients: ["cost_per_unit_paise"],
  stock_balances: ["quantity"],
  customers: ["total_spend_paise"],
  loyalty_transactions: ["points_delta"],
};

function moneySumsSqlite(): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [t, wanted] of Object.entries(MONEY_TABLES)) {
    if (!tables.includes(t)) continue;
    const have = new Set(columnsOf(t));
    const cols = wanted.filter((c) => have.has(c));
    if (!cols.length) continue;
    const row = sqlite.query(`SELECT ${cols.map((c) => `COALESCE(SUM(${qid(c)}), 0) AS ${qid(c)}`).join(", ")} FROM ${qid(t)}`).get() as Record<string, number>;
    out[t] = Object.fromEntries(cols.map((c) => [c, Number(row[c] ?? 0)]));
  }
  return out;
}

const source = sourceStats();
const sourceMoney = moneySumsSqlite();

if (!args.apply) {
  // Dry-run. Validate the source only and, if DATABASE_URL is configured, report whether the target is reachable.
  let targetReachable: boolean | null = null;
  let targetNote = "DATABASE_URL is not set; target was not contacted.";
  const url = (process.env.DATABASE_URL ?? "").trim();
  if (url) {
    try {
      const probe = postgres(url, { max: 1, connect_timeout: 10, prepare: false, ssl: /^postgres(?:ql)?:\/\/(localhost|127\.0\.0\.1)/.test(url) ? false : "require" });
      const rows = await probe`SELECT COUNT(*)::int AS c FROM information_schema.tables WHERE table_schema = 'public'`;
      const hasSchema = rows[0]?.c >= tables.length;
      targetReachable = true;
      targetNote = `Connected to ${describePgTarget(url)}. ${hasSchema ? "Target schema appears present." : "Target schema is not migrated yet (run --apply after a verified backup)."}`;
      await probe.end({ timeout: 3 });
    } catch (err) {
      targetReachable = false;
      targetNote = `Target connection failed: ${sanitizePgError(err)}`;
      process.exitCode = 2;
    }
  }
  const report = {
    mode: "dry-run",
    source: sourcePath,
    tableCount: tables.length,
    totalRows: Object.values(source.counts).reduce((a, b) => a + b, 0),
    rowCounts: source.counts,
    sourceForeignKeys: source.fkIssues,
    sourceFinancialSums: sourceMoney,
    insertOrder: tableOrder(),
    targetReachable,
    targetNote,
  };
  if (args.report) writeFileSync(resolve(process.cwd(), args.report), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  sqlite.close();
  process.exit(process.exitCode ?? 0);
}

// ---------- APPLY ----------
const url = (process.env.DATABASE_URL ?? "").trim();
if (!url) {
  console.error("DATABASE_URL must be set on the server for --apply. Use the karobix-dev Supabase connection string or a separate test database.");
  process.exit(1);
}
if (source.fkIssues.length) {
  console.error("Source SQLite has foreign-key violations. Resolve them before applying:", JSON.stringify(source.fkIssues));
  process.exit(1);
}

// 1. Ensure the PostgreSQL schema exists through the real migration runner.
const adapter = createPostgresAdapter();
try {
  await adapter.initSchema();
} finally {
  await adapter.close();
}

const pg = postgres(url, {
  max: 2,
  prepare: false,
  connect_timeout: 15,
  ssl: /^postgres(?:ql)?:\/\/(localhost|127\.0\.0\.1|::1)/.test(url) ? false : "require",
  transform: { undefined: null },
});

interface TargetColumn {
  column_name: string;
  data_type: string;
  is_nullable: "YES" | "NO";
  column_default: string | null;
}

let targetCols: Map<string, TargetColumn[]>;
try {
  const rows = await pg`SELECT table_name, column_name, data_type, is_nullable, column_default
                           FROM information_schema.columns WHERE table_schema = 'public' ORDER BY ordinal_position`;
  targetCols = new Map();
  for (const r of rows as any[]) {
    if (!targetCols.has(r.table_name)) targetCols.set(r.table_name, []);
    targetCols.get(r.table_name)!.push(r);
  }
} catch (err) {
  console.error(`Could not read target schema: ${sanitizePgError(err)}`);
  process.exit(1);
}

const failedRows: { table: string; id: string; error: string }[] = [];
const tableReports: Record<string, any> = {};
const order = tableOrder();

function rowPk(row: Record<string, any>, pks: string[]): string {
  if (!pks.length) return "(no primary key)";
  return pks.map((k) => `${k}=${row[k]}`).join("&");
}

for (const table of order) {
  const srcCols = columnsOf(table);
  const tgt = targetCols.get(table);
  if (!tgt) {
    tableReports[table] = { sourceRows: source.counts[table], error: "Target table is missing" };
    failedRows.push({ table, id: "(table)", error: "Target table is missing" });
    continue;
  }
  const tgtNames = new Set(tgt.map((c) => c.column_name));
  const cols = srcCols.filter((c) => tgtNames.has(c));
  const ignoredSourceCols = srcCols.filter((c) => !tgtNames.has(c));
  const targetOnlyCols = tgt.filter((c) => !srcCols.includes(c.column_name)).map((c) => c.column_name);
  const pks = pkOf(table);
  const total = source.counts[table];
  let inserted = 0;
  let skipped = 0;
  let alreadyPresent = 0;
  const money = MONEY_TABLES[table]?.filter((c) => cols.includes(c)) ?? [];

  if (total === 0) {
    tableReports[table] = { sourceRows: 0, targetRows: (await pg`SELECT COUNT(*)::int AS c FROM ${pg(table)}`)[0].c, inserted: 0, skipped: 0, ignoredSourceCols, targetOnlyCols, status: "ok" };
    continue;
  }

  // Existing target ids (for an honest skipped count on retries).
  let existingIds = new Set<string>();
  if (pks.length === 1) {
    const existing = await pg.unsafe(`SELECT ${qid(pks[0])} AS id FROM ${qid(table)}`);
    existingIds = new Set(existing.map((r: any) => String(r.id)));
  }

  const selectSql = `SELECT ${cols.map(qid).join(", ")} FROM ${qid(table)}`;
  const stmt = sqlite.query(selectSql);
  const cursor = stmt.iterate() as IterableIterator<Record<string, any>>;
  let batch: Record<string, any>[] = [];

  const flush = async () => {
    if (!batch.length) return;
    const rows = batch;
    batch = [];
    const placeholders: string[] = [];
    const values: any[] = [];
    let p = 1;
    for (const row of rows) {
      placeholders.push(`(${cols.map(() => `$${p++}`).join(",")})`);
      for (const c of cols) values.push(row[c] ?? null);
    }
    const insertSql = `INSERT INTO ${qid(table)} (${cols.map(qid).join(", ")}) VALUES ${placeholders.join(",")} ON CONFLICT DO NOTHING`;
    try {
      const res = await pg.unsafe(insertSql, values);
      inserted += res.count;
      const conflict = rows.length - res.count;
      skipped += conflict;
    } catch (batchErr) {
      // One bad row must not discard the whole batch. Retry row by row and record real failures.
      for (const row of rows) {
        try {
          const res = await pg.unsafe(
            `INSERT INTO ${qid(table)} (${cols.map(qid).join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(",")}) ON CONFLICT DO NOTHING`,
            cols.map((c) => row[c] ?? null),
          );
          if (res.count === 0) skipped++;
          else inserted++;
        } catch (rowErr) {
          failedRows.push({ table, id: rowPk(row, pks), error: sanitizePgError(rowErr) });
        }
      }
    }
  };

  for (const row of cursor) {
    if (pks.length === 1 && existingIds.has(String(row[pks[0]]))) alreadyPresent++;
    batch.push(row);
    if (batch.length >= args.batch) await flush();
  }
  await flush();

  const targetRows = (await pg`SELECT COUNT(*)::int AS c FROM ${pg(table)}`)[0].c;

  // Financial totals on the target for this table.
  let moneyCheck: any = undefined;
  if (money.length) {
    const row = (await pg.unsafe(`SELECT ${money.map((c) => `COALESCE(SUM(${qid(c)}), 0)::text AS ${qid(c)}`).join(", ")} FROM ${qid(table)}`))[0];
    moneyCheck = {};
    for (const c of money) {
      const targetVal = Number(row[c]);
      const sourceVal = sourceMoney[table]?.[c] ?? 0;
      moneyCheck[c] = { source: sourceVal, target: targetVal, match: Math.abs(sourceVal - targetVal) < 0.000001 };
    }
  }
  const tableFailed = failedRows.filter((f) => f.table === table).length;
  tableReports[table] = {
    sourceRows: total,
    targetRows,
    inserted,
    skipped,
    alreadyPresentBeforeRun: alreadyPresent,
    ignoredSourceCols,
    targetOnlyCols,
    money: moneyCheck,
    status: tableFailed > 0 || targetRows !== total ? "mismatch" : "ok",
  };
}

// ---------- RECONCILIATION ----------
const countMismatches: any[] = [];
for (const t of tables) {
  const src = source.counts[t];
  const target = (await pg`SELECT COUNT(*)::int AS c FROM ${pg(t)}`)[0].c;
  if (src !== target) countMismatches.push({ table: t, source: src, target });
}

const fkMismatches: any[] = [];
for (const t of tables) {
  for (const fk of fksOf(t)) {
    if (!tables.includes(fk.table)) continue;
    const row = await pg.unsafe(
      `SELECT COUNT(*)::int AS c FROM ${qid(t)} x LEFT JOIN ${qid(fk.table)} p ON p.${qid(fk.to)} = x.${qid(fk.from)} WHERE x.${qid(fk.from)} IS NOT NULL AND p.${qid(fk.to)} IS NULL`,
    );
    if (row[0].c > 0) fkMismatches.push({ table: t, ref: fk.table, column: fk.from, missing: row[0].c });
  }
}

const moneyMismatches: any[] = [];
const targetMoney: Record<string, Record<string, number>> = {};
for (const [t, cols] of Object.entries(MONEY_TABLES)) {
  if (!tables.includes(t)) continue;
  const have = new Set(columnsOf(t));
  const use = cols.filter((c) => have.has(c));
  if (!use.length) continue;
  const row = (await pg.unsafe(`SELECT ${use.map((c) => `COALESCE(SUM(${qid(c)}), 0)::text AS ${qid(c)}`).join(", ")} FROM ${qid(t)}`))[0];
  targetMoney[t] = {};
  for (const c of use) {
    const tv = Number(row[c]);
    targetMoney[t][c] = tv;
    const sv = sourceMoney[t]?.[c] ?? 0;
    if (Math.abs(sv - tv) > 0.000001) moneyMismatches.push({ table: t, column: c, source: sv, target: tv });
  }
}

const report = {
  mode: "apply",
  generatedAt: new Date().toISOString(),
  source: sourcePath,
  target: describePgTarget(url),
  tableCount: tables.length,
  sourceRows: Object.values(source.counts).reduce((a, b) => a + b, 0),
  targetRows: (await Promise.all(tables.map(async (t) => (await pg`SELECT COUNT(*)::int AS c FROM ${pg(t)}`)[0].c))).reduce((a, b) => a + b, 0),
  insertedRows: Object.values(tableReports).reduce((a: number, r: any) => a + (r.inserted ?? 0), 0),
  skippedRows: Object.values(tableReports).reduce((a: number, r: any) => a + (r.skipped ?? 0), 0),
  failedRows,
  countMismatches,
  foreignKeyMismatches: fkMismatches,
  moneyMismatches,
  sourceFinancialSums: sourceMoney,
  targetFinancialSums: targetMoney,
  tables: tableReports,
  ok: failedRows.length === 0 && countMismatches.length === 0 && fkMismatches.length === 0 && moneyMismatches.length === 0,
};

if (args.report) writeFileSync(resolve(process.cwd(), args.report), JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  mode: report.mode, target: report.target, tables: report.tableCount, sourceRows: report.sourceRows, targetRows: report.targetRows,
  insertedRows: report.insertedRows, skippedRows: report.skippedRows, failedRows: failedRows.length,
  countMismatches, foreignKeyMismatches: fkMismatches.length, moneyMismatches, ok: report.ok,
}, null, 2));

await pg.end({ timeout: 5 });
sqlite.close();
process.exit(report.ok ? 0 : 1);

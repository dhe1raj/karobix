/**
 * KAROBIX isolated restore drill.
 *
 * Usage: bun run scripts/supabase-restore-drill.ts [backup-dir]
 *
 * Reads the latest backup/supabase-logical-* export, verifies SHA256SUMS, creates a temporary in-process
 * PGlite (PostgreSQL WASM) database, applies the five KAROBIX migrations, restores all exported rows with
 * json_populate_record, restores sequences, compares schema/catalog, row counts, financial totals and FK
 * integrity, then restores Storage objects into an isolated temp folder and verifies metadata/hashes.
 *
 * NEVER connects to or writes to the live Supabase project. Does not upload back to Supabase Storage.
 * No credentials are required or printed. Temp directory is removed at the end.
 */
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { gunzipSync } from "node:zlib";
import { PGlite } from "@electric-sql/pglite";

const root = process.cwd();
const backupRoot = resolve(root, "backup");
const argDir = process.argv[2];
let backupDir: string;
if (argDir) backupDir = resolve(root, argDir);
else {
  const dirs = readdirSync(backupRoot).filter((d) => d.startsWith("supabase-logical-")).sort();
  if (!dirs.length) throw new Error("No backup/supabase-logical-* directory found");
  backupDir = join(backupRoot, dirs[dirs.length - 1]);
}
const relDir = relative(root, backupDir).split(sep).join("/");
function sha256(data: string | Uint8Array): string { return createHash("sha256").update(data).digest("hex"); }
function safeJoin(base: string, rel: string): string {
  const p = resolve(base, rel.replace(/^\/+/, ""));
  if (p !== base && !p.startsWith(base + sep)) throw new Error(`Unsafe path: ${rel}`);
  return p;
}
function norm(s: unknown): string { return String(s ?? "").replace(/\s+/g, " ").trim(); }
function setDiff(a: string[], b: string[]): string[] { const sb = new Set(b); return a.filter((x) => !sb.has(x)); }

const checks: Record<string, any> = {
  checksumsValid: false,
  schemaMatch: false,
  rowCountsMatch: false,
  financialTotalsMatch: false,
  sequencesMatch: false,
  fkIntegrityOk: false,
  storageObjectsRestoredMatch: false,
  storageMetadataMatch: false,
  bucketPrivateOk: false,
};

async function main() {
  const summary: any = {
    drillAt: new Date().toISOString(),
    backupDir: relDir,
    target: {
      database: "Temporary in-process PGlite (PostgreSQL WASM) database under system temp folder",
      storage: "Isolated local temp folder; not uploaded to live Supabase Storage",
      liveSupabaseTouched: false,
    },
    checks,
    limitations: [
      "Does not restore over karobix-dev or any live Supabase project.",
      "pg_restore custom archive was not exercised because pg_dump/pg_restore are not installed; restore used the logical JSON export.",
      "Storage objects were restored to an isolated local folder and hash-verified; re-upload to a separate Supabase private bucket was not performed.",
      "RLS was restored from migrations and policy definitions were compared, but role-based RLS enforcement was not exercised with separate database roles.",
    ],
  };

  // 1. Verify backup checksums.
  const sumsPath = join(backupDir, "SHA256SUMS.txt");
  if (!existsSync(sumsPath)) throw new Error("SHA256SUMS.txt missing");
  const sumLines = readFileSync(sumsPath, "utf8").split(/\r?\n/).filter(Boolean);
  const badSums: string[] = [];
  for (const line of sumLines) {
    const m = /^([0-9a-f]{64})  (.+)$/.exec(line);
    if (!m) { badSums.push(line); continue; }
    const p = safeJoin(backupDir, m[2]);
    if (!existsSync(p)) { badSums.push(`${m[2]} (missing)`); continue; }
    if (sha256(readFileSync(p)) !== m[1]) badSums.push(`${m[2]} (mismatch)`);
  }
  const manifest = JSON.parse(readFileSync(join(backupDir, "manifest.json"), "utf8"));
  const dataPath = join(backupDir, "data.jsonl.gz");
  const schemaPath = join(backupDir, "schema.json");
  const inventoryPath = join(backupDir, "storage-inventory.json");
  const manifestHashChecks = {
    dataSha256: sha256(readFileSync(dataPath)) === manifest.files.dataSha256,
    schemaSha256: sha256(readFileSync(schemaPath)) === manifest.files.schemaSha256,
    storageInventorySha256: sha256(readFileSync(inventoryPath)) === manifest.files.storageInventorySha256,
  };
  checks.checksumsValid = badSums.length === 0 && Object.values(manifestHashChecks).every(Boolean);
  summary.checksumVerification = { filesChecked: sumLines.length, badSums, manifestHashChecks };
  if (!checks.checksumsValid) throw new Error("Backup checksum verification failed: " + JSON.stringify(summary.checksumVerification));
  console.log(`Checksums OK (${sumLines.length} files)`);

  const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8"));
  const rowsAll: Array<{ table: string; row: any }> = gunzipSync(readFileSync(dataPath)).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  // Migrations recorded inside the backup: the restore must rebuild the schema exactly as it was
  // when the backup was taken; migrations newer than the backup are applied afterwards.
  const backupMigrations = new Set<string>();
  for (const item of rowsAll) {
    if (item.table === "schema_migrations" && item.row?.version) backupMigrations.add(String(item.row.version));
  }

  const tempDir = mkdtempSync(join(tmpdir(), "karobix-restore-drill-"));
  const pgDir = join(tempDir, "pgdata");
  mkdirSync(pgDir, { recursive: true });
  let db: any = null;
  try {
    db = new PGlite(pgDir);
    await db.waitReady;
    const adapter = { unsafe: async (q: string, params: any[] = []) => (await db.query(q, params)).rows };

    // 2. Apply migrations (same migration files version-controlled in repo).
    // initSchema() normally creates schema_migrations before applying files; replicate that here.
    await db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum TEXT;
    `);
    const migDir = resolve(root, "server/db/migrations");
    const migFiles = readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
    const migVersion = (f: string) => f.split("_")[0];
    const preRestoreMigs = backupMigrations.size ? migFiles.filter((f) => backupMigrations.has(migVersion(f))) : migFiles;
    const postRestoreMigs = backupMigrations.size ? migFiles.filter((f) => !backupMigrations.has(migVersion(f))) : [];
    const applied: string[] = [];
    for (const f of preRestoreMigs) {
      await db.exec(readFileSync(join(migDir, f), "utf8"));
      applied.push(f);
    }
    summary.migrationsApplied = applied;
    summary.pendingMigrationsAfterRestore = postRestoreMigs;
    // Apply exported RLS enablement state where migrations intentionally skip a table (live has schema_migrations RLS enabled).
    const restoredRlsRows = (await db.query(`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public'`)).rows;
    const restoredRlsMap = new Map(restoredRlsRows.map((r: any) => [r.tablename, !!r.rowsecurity]));
    const rlsAppliedFromExport: string[] = [];
    for (const r of schema.rls || []) {
      if (r.rowsecurity && !restoredRlsMap.get(r.tablename)) {
        await db.exec(`ALTER TABLE public."${String(r.tablename).replace(/"/g, "")}" ENABLE ROW LEVEL SECURITY`);
        rlsAppliedFromExport.push(r.tablename);
      }
    }
    summary.rlsStateAppliedFromExport = rlsAppliedFromExport;
    console.log(`Migrations applied in PGlite: ${applied.join(", ")}`);

    // 3. Restore rows.
    let replicaMode = false;
    try {
      await db.exec("SET session_replication_role = replica");
      replicaMode = true;
    } catch (e) {
      summary.replicaModeWarning = e instanceof Error ? e.message : String(e);
    }
    summary.replicaModeUsed = replicaMode;
    const t0 = Date.now();
    await db.exec("BEGIN");
    let inserted = 0;
    for (const item of rowsAll) {
      const table = String(item.table).replace(/[^a-zA-Z0-9_]/g, "");
      // Insert only the columns present in the backup row so columns added by later migrations take their defaults.
      const cols = Object.keys(item.row || {}).filter((c) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(c));
      const colList = cols.map((c) => `"${c}"`).join(", ");
      await db.query(`INSERT INTO public."${table}" (${colList}) SELECT ${colList} FROM json_populate_record(NULL::public."${table}", $1::text::json)`, [JSON.stringify(item.row)]);
      inserted++;
    }
    await db.exec("COMMIT");
    if (replicaMode) await db.exec("SET session_replication_role = origin");
    summary.rowsInserted = inserted;
    summary.insertSeconds = Math.round((Date.now() - t0) / 100) / 10;
    console.log(`Rows restored: ${inserted} in ${summary.insertSeconds}s`);

    // 4. Restore sequences to exported last_value.
    const sequenceResults: any[] = [];
    for (const s of schema.sequences) {
      if (s.last_value === null || s.last_value === undefined) { sequenceResults.push({ name: s.sequencename, skipped: "null last_value" }); continue; }
      await db.query(`SELECT setval($1::regclass, $2::bigint, true)`, [`public."${s.sequencename}"`, String(s.last_value)]);
      sequenceResults.push({ name: s.sequencename, setTo: String(s.last_value) });
    }
    summary.sequences = sequenceResults;

    // 5. Compare restored schema catalog.
    async function snapshot(dbx: any) {
      const tables = (await dbx.unsafe(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`)).map((r: any) => r.table_name);
      const columns = await dbx.unsafe(`SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default, character_maximum_length, numeric_precision, numeric_scale, is_identity, identity_generation, ordinal_position FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position`);
      // Exclude contype 'n' (NOT NULL constraints exposed by the PGlite Postgres build); live catalog does not list them.
      const constraints = await dbx.unsafe(`SELECT conname, contype, conrelid::regclass::text AS table_name, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE connamespace='public'::regnamespace AND contype <> 'n' ORDER BY table_name, conname`);
      const indexes = await dbx.unsafe(`SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename, indexname`);
      const rls = await dbx.unsafe(`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public' ORDER BY tablename`);
      const policies = await dbx.unsafe(`SELECT tablename, policyname, permissive, cmd, qual, with_check FROM pg_policies WHERE schemaname='public' ORDER BY tablename, policyname`);
      const sequences = await dbx.unsafe(`SELECT sequencename, last_value FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename`);
      const views = (await dbx.unsafe(`SELECT table_name FROM information_schema.views WHERE table_schema='public' ORDER BY table_name`)).map((r: any) => r.table_name);
      const clean = (v: any) => v === null || v === undefined ? null : typeof v === "object" ? JSON.stringify(v) : String(v);
      return {
        tables,
        columns: columns.map((r: any) => [r.table_name, r.column_name, r.data_type, r.udt_name, r.is_nullable, norm(r.column_default), String(r.character_maximum_length ?? ""), String(r.numeric_precision ?? ""), String(r.numeric_scale ?? ""), String(r.is_identity ?? ""), String(r.identity_generation ?? ""), String(r.ordinal_position)].join("|")),
        constraints: constraints.map((r: any) => [String(r.table_name).replace(/^public\./, ""), r.conname, r.contype, norm(r.def)].join("|")),
        indexes: indexes.map((r: any) => [r.tablename, r.indexname, norm(r.indexdef)].join("|")),
        rls: rls.map((r: any) => `${r.tablename}|${!!r.rowsecurity}`),
        policies: policies.map((r: any) => [r.tablename, r.policyname, r.permissive, r.cmd, norm(r.qual), norm(r.with_check)].join("|")),
        sequences: sequences.map((r: any) => `${r.sequencename}|${clean(r.last_value)}`),
        views,
      };
    }
    const restored = await snapshot(adapter);
    const original = {
      tables: [...schema.tables].sort(),
      columns: [...schema.columns].map((r: any) => [r.table_name, r.column_name, r.data_type, r.udt_name, r.is_nullable, norm(r.column_default), String(r.character_maximum_length ?? ""), String(r.numeric_precision ?? ""), String(r.numeric_scale ?? ""), String(r.is_identity ?? ""), String(r.identity_generation ?? ""), String(r.ordinal_position)].join("|")).sort(),
      constraints: [...schema.constraints].map((r: any) => [String(r.table_name).replace(/^public\./, ""), r.conname, r.contype, norm(r.def)].join("|")).sort(),
      indexes: [...schema.indexes].map((r: any) => [r.tablename, r.indexname, norm(r.indexdef)].join("|")).sort(),
      rls: [...schema.rls].map((r: any) => `${r.tablename}|${!!r.rowsecurity}`).sort(),
      policies: [...schema.policies].map((r: any) => [r.tablename, r.policyname, r.permissive, r.cmd, norm(r.qual), norm(r.with_check)].join("|")).sort(),
      sequences: [...schema.sequences].map((r: any) => `${r.sequencename}|${r.last_value === null || r.last_value === undefined ? "null" : String(r.last_value)}`).sort(),
      views: [...schema.views].sort(),
    };
    const schemaDiffs: Record<string, any> = {};
    for (const key of ["tables", "columns", "constraints", "indexes", "rls", "policies", "sequences", "views"] as const) {
      const missing = setDiff(original[key], restored[key]);
      const extra = setDiff(restored[key], original[key]);
      if (missing.length || extra.length) schemaDiffs[key] = { missingFromRestored: missing.slice(0, 12), extraInRestored: extra.slice(0, 12), missingCount: missing.length, extraCount: extra.length };
    }
    checks.schemaMatch = Object.keys(schemaDiffs).length === 0;
    checks.sequencesMatch = !schemaDiffs.sequences;
    summary.schema = {
      tables: { live: original.tables.length, restored: restored.tables.length },
      columns: { live: original.columns.length, restored: restored.columns.length },
      constraints: { live: original.constraints.length, restored: restored.constraints.length },
      indexes: { live: original.indexes.length, restored: restored.indexes.length },
      rlsEnabled: { live: original.rls.filter((x: string) => x.endsWith("|true")).length, restored: restored.rls.filter((x: string) => x.endsWith("|true")).length },
      policies: { live: original.policies.length, restored: restored.policies.length },
      sequences: { live: original.sequences.length, restored: restored.sequences.length },
      views: { live: original.views.length, restored: restored.views.length },
      differences: schemaDiffs,
    };
    console.log(`Schema comparison: ${checks.schemaMatch ? "MATCH" : "DIFFERENCES"} (tables ${restored.tables.length}, columns ${restored.columns.length}, constraints ${restored.constraints.length}, indexes ${restored.indexes.length}, policies ${restored.policies.length})`);

    // 6. Row counts.
    const restoredCounts: Record<string, number> = {};
    const countMismatches: Array<{ table: string; expected: number; got: number }> = [];
    for (const table of original.tables as string[]) {
      const c = Number((await db.query(`SELECT count(*)::int AS c FROM public."${table}"`)).rows[0].c);
      restoredCounts[table] = c;
      if (c !== manifest.counts.rowCounts[table]) countMismatches.push({ table, expected: manifest.counts.rowCounts[table], got: c });
    }
    checks.rowCountsMatch = countMismatches.length === 0;
    summary.rowCounts = { tablesChecked: original.tables.length, expectedTotalRows: manifest.counts.totalRows, restoredTotalRows: Object.values(restoredCounts).reduce((s, n) => s + n, 0), mismatches: countMismatches };

    // 7. Financial totals.
    const FIN: Record<string, string> = { orders: "total_paise", invoices: "total_paise", payments: "amount_paise", refunds: "amount_paise", credit_notes: "amount_paise", expenses: "amount_paise" };
    const restoredGlobal: Record<string, any> = {};
    const restoredByTenant: Record<string, any> = {};
    for (const [table, col] of Object.entries(FIN)) {
      const g = (await db.query(`SELECT count(*)::int AS count, COALESCE(sum(${col}),0)::text AS sum FROM public."${table}"`)).rows[0];
      restoredGlobal[table] = { count: Number(g.count), sum: String(g.sum) };
      const t = (await db.query(`SELECT tenant_id, count(*)::int AS count, COALESCE(sum(${col}),0)::text AS sum FROM public."${table}" GROUP BY tenant_id`)).rows;
      for (const r of t) {
        const id = String(r.tenant_id ?? "(null)");
        (restoredByTenant[id] ??= {})[table] = { count: Number(r.count), sum: String(r.sum) };
      }
    }
    const finDiffs: string[] = [];
    for (const [table, val] of Object.entries(manifest.financialTotals.global)) {
      if (JSON.stringify((restoredGlobal as any)[table]) !== JSON.stringify(val)) finDiffs.push(`${table}: live ${JSON.stringify(val)} restored ${JSON.stringify((restoredGlobal as any)[table])}`);
    }
    const tenantKeys = new Set([...Object.keys(manifest.financialTotals.byTenant || {}), ...Object.keys(restoredByTenant)]);
    for (const tid of tenantKeys) {
      const a = (manifest.financialTotals.byTenant || {})[tid] || {};
      const b = restoredByTenant[tid] || {};
      if (JSON.stringify(a) !== JSON.stringify(b)) finDiffs.push(`tenant ${tid} totals differ`);
    }
    checks.financialTotalsMatch = finDiffs.length === 0;
    summary.financialTotals = { expected: manifest.financialTotals.global, restored: restoredGlobal, differences: finDiffs, tenantsCompared: tenantKeys.size };
    console.log(`Financial totals: ${checks.financialTotalsMatch ? "MATCH" : "MISMATCH"} (${Object.entries(restoredGlobal).map(([k, v]: any) => `${k} ${v.sum}`).join(", ")})`);

    // 8. FK orphan check.
    const fkResults: Array<{ constraint: string; table: string; orphans: number }> = [];
    for (const fk of schema.fks || []) {
      if (!fk.columns?.length || !fk.refColumns?.length) continue;
      const join = fk.columns.map((c: string, i: number) => `c."${c}" = p."${fk.refColumns[i]}"`).join(" AND ");
      const notNull = fk.columns.map((c: string) => `c."${c}" IS NOT NULL`).join(" AND ");
      const refNull = fk.refColumns.map((c: string) => `p."${c}" IS NULL`).join(" AND ");
      const q = `SELECT count(*)::int AS c FROM public."${fk.table}" c LEFT JOIN public."${fk.refTable}" p ON ${join} WHERE ${notNull} AND ${refNull}`;
      const c = Number((await db.query(q)).rows[0].c);
      fkResults.push({ constraint: fk.conname, table: fk.table, orphans: c });
    }
    const orphanFks = fkResults.filter((r) => r.orphans > 0);
    checks.fkIntegrityOk = orphanFks.length === 0;
    summary.foreignKeys = { checked: fkResults.length, orphanViolations: orphanFks.length, details: orphanFks };

    // 8b. Apply migrations newer than the backup on top of the restored data and verify no data loss.
    const pendingSummary: any = { applied: [], newTables: [], newColumns: 0, rlsEnabledNewTables: 0, policiesAfter: 0, countsPreserved: false, errors: [] as string[] };
    if (postRestoreMigs.length) {
      const tablesBefore = new Set((await adapter.unsafe(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`)).map((r: any) => r.table_name));
      for (const f of postRestoreMigs) {
        const body = readFileSync(join(migDir, f), "utf8");
        try {
          await db.exec(body);
          await db.query(`INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3) ON CONFLICT (version) DO NOTHING`, [migVersion(f), f, sha256(body)]);
          pendingSummary.applied.push(f);
        } catch (e) {
          pendingSummary.errors.push(`${f}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      const tablesAfter = (await adapter.unsafe(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`)).map((r: any) => r.table_name);
      pendingSummary.newTables = tablesAfter.filter((t: string) => !tablesBefore.has(t));
      pendingSummary.newColumns = Number((await adapter.unsafe(`SELECT count(*)::int AS c FROM information_schema.columns WHERE table_schema='public'`))[0].c) - restored.columns.length;
      const rlsAfter = await adapter.unsafe(`SELECT count(*)::int AS c FROM pg_tables WHERE schemaname='public' AND rowsecurity = true`);
      const newTablesWithoutRls: string[] = [];
      for (const t of pendingSummary.newTables as string[]) {
        const rs = await adapter.unsafe(`SELECT rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename=$1`, [t]);
        if (!rs[0]?.rowsecurity) newTablesWithoutRls.push(t);
      }
      pendingSummary.rlsEnabledNewTables = (pendingSummary.newTables as string[]).length - newTablesWithoutRls.length;
      pendingSummary.newTablesWithoutRls = newTablesWithoutRls;
      pendingSummary.rlsEnabledAfter = Number(rlsAfter[0].c);
      pendingSummary.policiesAfter = Number((await adapter.unsafe(`SELECT count(*)::int AS c FROM pg_policies WHERE schemaname='public'`))[0].c);
      const lost: Array<{ table: string; before: number; after: number }> = [];
      for (const table of original.tables as string[]) {
        if (table === "schema_migrations") continue; // gains one row per pending migration by design
        const c = Number((await db.query(`SELECT count(*)::int AS c FROM public."${table}"`)).rows[0].c);
        if (c !== restoredCounts[table]) lost.push({ table, before: restoredCounts[table], after: c });
      }
      pendingSummary.countsPreserved = lost.length === 0;
      pendingSummary.countMismatches = lost;
    }
    checks.pendingMigrationsApplied = postRestoreMigs.length === 0 || (pendingSummary.errors.length === 0 && pendingSummary.applied.length === postRestoreMigs.length);
    checks.pendingMigrationsPreservedData = postRestoreMigs.length === 0 || pendingSummary.countsPreserved === true;
    summary.pendingMigrations = pendingSummary;
    if (postRestoreMigs.length) console.log(`Pending migrations on restored data: ${pendingSummary.applied.length}/${postRestoreMigs.length} applied, counts preserved: ${pendingSummary.countsPreserved}, new tables: ${pendingSummary.newTables.length}`);

    // 9. Storage restore to isolated temp folder + metadata/object verification.
    const restoredBucketDir = join(tempDir, "restored-storage", inventory.bucket);
    mkdirSync(restoredBucketDir, { recursive: true });
    const restoredObjects: Array<{ path: string; bytes: number; sha256: string }> = [];
    for (const o of inventory.objects) {
      const src = safeJoin(join(backupDir, "storage", inventory.bucket), o.path);
      if (!existsSync(src)) { restoredObjects.push({ path: o.path, bytes: -1, sha256: "MISSING" }); continue; }
      const dest = safeJoin(restoredBucketDir, o.path);
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(src, dest);
      const buf = readFileSync(dest);
      restoredObjects.push({ path: o.path, bytes: buf.length, sha256: sha256(buf) });
    }
    const objectRestoreMismatches = inventory.objects.filter((o: any) => {
      const r = restoredObjects.find((x) => x.path === o.path);
      return !r || r.bytes !== o.bytes || r.sha256 !== o.sha256;
    }).map((o: any) => o.path);
    checks.storageObjectsRestoredMatch = objectRestoreMismatches.length === 0 && restoredObjects.length === inventory.objectCount;
    checks.bucketPrivateOk = inventory.bucketPublic === false;

    const docRows = (await db.query(`SELECT id, title, storage_provider, storage_path, sha256, size_bytes FROM documents ORDER BY created_at`)).rows;
    const restoredByPath = new Map(restoredObjects.map((o) => [o.path, o]));
    const metaIssues: any[] = [];
    let verifiedDocs = 0;
    for (const d of docRows) {
      if (d.storage_provider !== "supabase") continue;
      const o = restoredByPath.get(String(d.storage_path || ""));
      if (!o) { metaIssues.push({ id: d.id, title: d.title, issue: "object missing in restored storage" }); continue; }
      if (Number(d.size_bytes) !== o.bytes) metaIssues.push({ id: d.id, title: d.title, issue: `size mismatch ${d.size_bytes} vs ${o.bytes}` });
      else if (d.sha256 && d.sha256 !== o.sha256) metaIssues.push({ id: d.id, title: d.title, issue: "sha256 mismatch" });
      else verifiedDocs++;
    }
    const restoredDocPaths = new Set(docRows.filter((d: any) => d.storage_provider === "supabase").map((d: any) => String(d.storage_path)));
    const orphanRestoredObjects = inventory.objects.filter((o: any) => !restoredDocPaths.has(o.path)).map((o: any) => o.path);
    checks.storageMetadataMatch = metaIssues.length === 0 && orphanRestoredObjects.length === 0 && docRows.length === inventory.documentMetadataRows;
    summary.storageRestore = {
      bucket: inventory.bucket,
      bucketPrivate: checks.bucketPrivateOk,
      backupObjects: inventory.objectCount,
      backupBytes: inventory.totalBytes,
      restoredObjects: restoredObjects.length,
      restoredBytes: restoredObjects.reduce((s, o) => s + Math.max(0, o.bytes), 0),
      objectRestoreMismatches,
      documentMetadataRows: docRows.length,
      verifiedSupabaseDocuments: verifiedDocs,
      metadataIssues: metaIssues,
      orphanRestoredObjects,
      note: "Objects restored to isolated local temp folder and removed after the drill; not re-uploaded to a live or separate Supabase bucket.",
    };
    console.log(`Storage restore: ${checks.storageObjectsRestoredMatch ? "OK" : "MISMATCH"} (${restoredObjects.length}/${inventory.objectCount} objects, ${verifiedDocs}/${inventory.supabaseDocumentMetadataRows} documents verified)`);

    const passed = Object.values(checks).every(Boolean);
    summary.checks = checks;
    summary.passed = passed;
    const reportPath = join(backupDir, "restore-drill-report.json");
    writeFileSync(reportPath, JSON.stringify(summary, null, 2), { mode: 0o600 });
    try { chmodSync(reportPath, 0o600); } catch {}
    console.log("RESTORE_DRILL_SUMMARY " + JSON.stringify({ passed, backupDir: relDir, checks, schema: summary.schema, rowCounts: summary.rowCounts, financialTotals: { differences: finDiffs }, foreignKeys: summary.foreignKeys, storage: { objects: restoredObjects.length, bytes: summary.storageRestore.restoredBytes, verifiedDocs, issues: metaIssues.length }, report: relative(root, reportPath).split(sep).join("/") }, null, 2));
    if (!passed) process.exitCode = 2;
  } finally {
    try { await db?.close(); } catch {}
    try { rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }
}

try {
  await main();
} catch (e) {
  const msg = (e instanceof Error ? e.stack || e.message : String(e)).replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]");
  console.error("RESTORE_DRILL_FAILED: " + msg);
  process.exitCode = 1;
}

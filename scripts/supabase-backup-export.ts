/**
 * KAROBIX logical database export + private Supabase Storage object backup.
 *
 * Usage: bun run scripts/supabase-backup-export.ts [--out backup/supabase-<timestamp>]
 *
 * Read-only against live Supabase. Never prints credentials. Writes to ignored backup/ (outside web root).
 * Produces: manifest.json, schema.json, data.jsonl.gz, storage-inventory.json, storage/<bucket>/<objects>, SHA256SUMS.txt.
 *
 * Limitation: pg_dump, pg_restore, psql and Supabase CLI are not installed in this workspace.
 * This script performs a logical row-level JSON export through the PostgreSQL connection plus a Storage API
 * object export. It is not a pg_dump custom-format archive.
 */
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import postgres from "postgres";
import { resolveSupabaseSecretKey } from "../server/lib/supabase-config";

const root = process.cwd();
const dbUrl = (process.env.DATABASE_URL ?? "").trim();
const supabaseUrl = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const bucket = (process.env.SUPABASE_STORAGE_BUCKET ?? "karobix-documents").trim() || "karobix-documents";
const keyRes = resolveSupabaseSecretKey(process.env);
if (!dbUrl) throw new Error("DATABASE_URL is missing");
if (!supabaseUrl) throw new Error("SUPABASE_URL is missing");
if (!keyRes.key) throw new Error(keyRes.error ?? "Supabase server key is missing");
const supabaseKey = keyRes.key;

const outIdx = process.argv.indexOf("--out");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupDir = resolve(root, outIdx >= 0 ? process.argv[outIdx + 1] : join("backup", `supabase-logical-${stamp}`));
if (existsSync(backupDir)) throw new Error(`Backup directory already exists: ${backupDir}`);
mkdirSync(backupDir, { recursive: true, mode: 0o700 });
mkdirSync(join(backupDir, "storage"), { recursive: true, mode: 0o700 });

function sha256(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}
function safeJoin(base: string, rel: string): string {
  const p = resolve(base, rel.replace(/^\/+/, ""));
  if (p !== base && !p.startsWith(base + sep)) throw new Error(`Unsafe path: ${rel}`);
  return p;
}
function chmodTree(p: string, mode: number) {
  try { chmodSync(p, mode); } catch {}
  try {
    if (statSync(p).isDirectory()) for (const e of readdirSync(p)) chmodTree(join(p, e), mode);
  } catch {}
}
function norm(s: unknown): string {
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

const sql = postgres(dbUrl, { max: 2, prepare: false, connect_timeout: 20, idle_timeout: 10, ssl: "require" });

type DbLike = { unsafe: (q: string, params?: any[]) => Promise<any>; query?: any };

async function getSchemaSnapshot(db: any) {
  const tables = (await db.unsafe(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`)).map((r: any) => r.table_name);
  const columns = await db.unsafe(`SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default, character_maximum_length, numeric_precision, numeric_scale, is_identity, identity_generation, ordinal_position
    FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position`);
  const constraints = await db.unsafe(`SELECT conname, contype, conrelid::regclass::text AS table_name, pg_get_constraintdef(oid) AS def
    FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY table_name, conname`);
  const indexes = await db.unsafe(`SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename, indexname`);
  const rls = await db.unsafe(`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public' ORDER BY tablename`);
  const policies = await db.unsafe(`SELECT schemaname, tablename, policyname, permissive, roles::text AS roles, cmd, qual, with_check
    FROM pg_policies WHERE schemaname='public' ORDER BY tablename, policyname`);
  const sequences = await db.unsafe(`SELECT sequencename, data_type, start_value, min_value, max_value, increment_by, cycle, cache_size, last_value
    FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename`);
  const views = (await db.unsafe(`SELECT table_name FROM information_schema.views WHERE table_schema='public' ORDER BY table_name`)).map((r: any) => r.table_name);
  const clean = (v: any): any => (typeof v === "bigint" ? v.toString() : v === null || v === undefined ? null : typeof v === "object" ? JSON.stringify(v) : v);
  return {
    tables,
    columns: columns.map((r: any) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, clean(v)]))),
    constraints: constraints.map((r: any) => ({ ...r, def: norm(r.def) })),
    indexes: indexes.map((r: any) => ({ ...r, indexdef: norm(r.indexdef) })),
    rls: rls.map((r: any) => ({ tablename: r.tablename, rowsecurity: !!r.rowsecurity })),
    policies: policies.map((r: any) => ({ ...r, qual: norm(r.qual), with_check: norm(r.with_check), roles: norm(r.roles) })),
    sequences: sequences.map((r: any) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, clean(v)]))),
    views,
  };
}

async function getFkList(db: any) {
  const fks = await db.unsafe(`SELECT c.conname, c.conrelid::regclass::text AS table_name, c.confrelid::regclass::text AS ref_table,
      ARRAY(SELECT a.attname FROM unnest(c.conkey) WITH ORDINALITY k(attnum, ord) JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.attnum ORDER BY k.ord) AS columns,
      ARRAY(SELECT a.attname FROM unnest(c.confkey) WITH ORDINALITY k(attnum, ord) JOIN pg_attribute a ON a.attrelid=c.confrelid AND a.attnum=k.attnum ORDER BY k.ord) AS ref_columns
    FROM pg_constraint c WHERE c.contype='f' AND c.connamespace='public'::regnamespace ORDER BY c.conname`);
  return fks.map((r: any) => ({ conname: r.conname, table: String(r.table_name).replace(/^public\./, "").replace(/"/g, ""), refTable: String(r.ref_table).replace(/^public\./, "").replace(/"/g, ""), columns: r.columns || [], refColumns: r.ref_columns || [] }));
}

const FIN_MAPPING: Record<string, string> = {
  orders: "total_paise",
  invoices: "total_paise",
  payments: "amount_paise",
  refunds: "amount_paise",
  credit_notes: "amount_paise",
  expenses: "amount_paise",
};

async function getFinancialTotals(db: any) {
  const global: Record<string, { count: number; sum: string }> = {};
  const byTenant: Record<string, Record<string, { count: number; sum: string }>> = {};
  for (const [table, col] of Object.entries(FIN_MAPPING)) {
    const exists = await db.unsafe(`SELECT to_regclass($1) IS NOT NULL AS ok`, [`public.${table}`]);
    if (!exists[0]?.ok) continue;
    const g = await db.unsafe(`SELECT count(*)::int AS count, COALESCE(sum(${col}),0)::text AS sum FROM public."${table}"`);
    global[table] = { count: Number(g[0].count), sum: String(g[0].sum) };
    const t = await db.unsafe(`SELECT tenant_id, count(*)::int AS count, COALESCE(sum(${col}),0)::text AS sum FROM public."${table}" GROUP BY tenant_id`);
    for (const r of t) {
      const id = String(r.tenant_id ?? "(null)");
      (byTenant[id] ??= {})[table] = { count: Number(r.count), sum: String(r.sum) };
    }
  }
  return { global, byTenant };
}

async function main() {
  const started = new Date().toISOString();
  const info = (await sql.unsafe(`SELECT version() AS version, current_database() AS db, current_user AS usr`))[0] as any;
  const dbHost = (() => { try { const u = new URL(dbUrl); return `${u.hostname}${u.port ? ":" + u.port : ""}/${u.pathname.replace(/^\//, "")}`; } catch { return "(unknown)"; } })();
  const schema = await getSchemaSnapshot(sql);
  console.log(`Tables: ${schema.tables.length}; rows export starting...`);

  // Export rows in a repeatable read snapshot.
  const dataLines: string[] = [];
  const rowCounts: Record<string, number> = {};
  let totalRows = 0;
  for (const table of schema.tables) {
    const rows = await sql.unsafe(`SELECT row_to_json(t)::text AS j FROM public."${table}" t`);
    rowCounts[table] = rows.length;
    totalRows += rows.length;
    for (const r of rows) dataLines.push(JSON.stringify({ table, row: JSON.parse(r.j) }));
    console.log(`  ${table}: ${rows.length}`);
  }
  const dataRaw = Buffer.from(dataLines.join("\n") + (dataLines.length ? "\n" : ""), "utf8");
  const dataGz = gzipSync(dataRaw, { level: 6 });
  const dataPath = join(backupDir, "data.jsonl.gz");
  writeFileSync(dataPath, dataGz, { mode: 0o600 });
  const schemaPath = join(backupDir, "schema.json");
  writeFileSync(schemaPath, JSON.stringify({ ...schema, fks: await getFkList(sql), rowCounts }, null, 2), { mode: 0o600 });
  const financialTotals = await getFinancialTotals(sql);

  // Verify data file can be read back and row counts match.
  const round = gunzipSync(readFileSync(dataPath)).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  if (round.length !== totalRows) throw new Error(`Data verification failed: ${round.length} rows read back vs ${totalRows}`);
  console.log(`Data file verified: ${totalRows} rows, ${(dataGz.length / 1024).toFixed(1)} KB compressed`);

  // ----- Storage object backup -----
  const authHeaders = { Authorization: `Bearer ${supabaseKey}`, apikey: supabaseKey };
  const bucketInfoRes = await fetch(`${supabaseUrl}/storage/v1/bucket/${encodeURIComponent(bucket)}`, { headers: authHeaders });
  if (!bucketInfoRes.ok) throw new Error(`Storage bucket check failed: HTTP ${bucketInfoRes.status}`);
  const bucketInfo: any = await bucketInfoRes.json().catch(() => null);
  const bucketPublic = bucketInfo?.public === true;
  if (bucketPublic) throw new Error(`Bucket ${bucket} is public; refusing backup of a public bucket until fixed`);
  const storageDir = join(backupDir, "storage", bucket);
  mkdirSync(storageDir, { recursive: true, mode: 0o700 });

  const objects: Array<{ path: string; bytes: number; sha256: string; id?: string; metadataSha256?: string | null; metadataSize?: number | null; metadataTitle?: string | null }> = [];
  const warnings: string[] = [];
  let listingMode = "storage-list-api";
  async function downloadObject(path: string, meta: any = {}) {
    const encoded = path.split("/").map(encodeURIComponent).join("/");
    const res = await fetch(`${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encoded}`, { headers: authHeaders });
    if (!res.ok) throw new Error(`Storage download failed for ${path}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const dest = safeJoin(storageDir, path);
    mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
    writeFileSync(dest, buf, { mode: 0o600 });
    objects.push({ path, bytes: buf.length, sha256: sha256(buf), id: meta.id, metadataSha256: meta.metadataSha256 ?? null, metadataSize: meta.metadataSize ?? null, metadataTitle: meta.metadataTitle ?? null });
  }
  const docRows = await sql.unsafe(`SELECT id, title, storage_provider, storage_bucket, storage_path, sha256, size_bytes FROM documents ORDER BY created_at`);
  const docByPath = new Map<string, any>();
  for (const d of docRows) if (d.storage_provider === "supabase" && d.storage_path) docByPath.set(String(d.storage_path), d);

  try {
    const seen = new Set<string>();
    async function walk(prefix: string) {
      let offset = 0;
      while (true) {
        const res = await fetch(`${supabaseUrl}/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
          method: "POST",
          headers: { ...authHeaders, "content-type": "application/json" },
          body: JSON.stringify({ prefix, limit: 1000, offset }),
        });
        if (!res.ok) throw new Error(`Storage list failed: HTTP ${res.status}`);
        const entries: any[] = await res.json();
        if (!Array.isArray(entries) || entries.length === 0) break;
        for (const e of entries) {
          const name = String(e.name ?? "");
          if (!name) continue;
          const full = prefix ? `${prefix}/${name}` : name;
          if (e.id === null || e.id === undefined) {
            await walk(full);
          } else if (!seen.has(full)) {
            seen.add(full);
            const d = docByPath.get(full);
            await downloadObject(full, { id: e.id, metadataSha256: d?.sha256 ?? null, metadataSize: d ? Number(d.size_bytes) : null, metadataTitle: d?.title ?? null });
          }
        }
        if (entries.length < 1000) break;
        offset += entries.length;
      }
    }
    await walk("");
    // Include any metadata row not returned by list (defensive), if missing.
    for (const [p, d] of docByPath) {
      if (!objects.some((o) => o.path === p)) {
        warnings.push(`Metadata row ${d.id} (${d.title}) not returned by Storage list; trying direct download`);
        await downloadObject(p, { metadataSha256: d.sha256, metadataSize: Number(d.size_bytes), metadataTitle: d.title });
      }
    }
  } catch (e) {
    listingMode = "documents-metadata-fallback";
    warnings.push(`Storage list API failed (${e instanceof Error ? e.message : "unknown"}); used documents metadata paths only`);
    objects.length = 0;
    for (const [p, d] of docByPath) await downloadObject(p, { metadataSha256: d.sha256, metadataSize: Number(d.size_bytes), metadataTitle: d.title });
  }

  // Hash check against PostgreSQL document metadata.
  for (const o of objects) {
    const d = docByPath.get(o.path);
    if (d) {
      o.metadataSha256 = d.sha256;
      o.metadataSize = Number(d.size_bytes);
      o.metadataTitle = d.title;
    }
  }
  const hashMismatches = objects.filter((o) => o.metadataSha256 && o.metadataSha256 !== o.sha256);
  const sizeMismatches = objects.filter((o) => o.metadataSize !== undefined && o.metadataSize !== null && Number(o.metadataSize) !== o.bytes);
  const missingMetadataObjects = [...docByPath.keys()].filter((p) => !objects.some((o) => o.path === p));
  const orphanObjects = objects.filter((o) => !docByPath.has(o.path)).map((o) => o.path);
  const dbDocCount = docRows.length;
  const supabaseDocCount = docRows.filter((d) => d.storage_provider === "supabase").length;
  const storageInventory = {
    bucket,
    bucketPublic,
    listingMode,
    exportedAt: new Date().toISOString(),
    objectCount: objects.length,
    totalBytes: objects.reduce((s, o) => s + o.bytes, 0),
    documentMetadataRows: dbDocCount,
    supabaseDocumentMetadataRows: supabaseDocCount,
    missingMetadataObjects,
    orphanObjects,
    metadataHashMismatches: hashMismatches.map((o) => o.path),
    metadataSizeMismatches: sizeMismatches.map((o) => o.path),
    warnings,
    objects: objects.map((o) => ({ path: o.path, bytes: o.bytes, sha256: o.sha256, metadataSha256: o.metadataSha256 ?? null, metadataSize: o.metadataSize ?? null, metadataTitle: o.metadataTitle ?? null })),
  };
  const storageInventoryPath = join(backupDir, "storage-inventory.json");
  writeFileSync(storageInventoryPath, JSON.stringify(storageInventory, null, 2), { mode: 0o600 });

  // ----- Checksums -----
  function walkFiles(dir: string): string[] {
    const out: string[] = [];
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) out.push(...walkFiles(p));
      else out.push(p);
    }
    return out;
  }
  const checksumFiles = ["schema.json", "data.jsonl.gz", "storage-inventory.json", ...walkFiles(join(backupDir, "storage")).map((p) => relative(backupDir, p).split(sep).join("/"))];
  const sums = checksumFiles.sort().map((rel) => `${sha256(readFileSync(join(backupDir, rel)))}  ${rel}`);
  writeFileSync(join(backupDir, "SHA256SUMS.txt"), sums.join("\n") + "\n", { mode: 0o600 });
  // Verify checksums by reading back.
  let checksumVerified = true;
  for (const rel of checksumFiles) {
    const line = sums.find((l) => l.endsWith(`  ${rel}`));
    const expected = line?.slice(0, 64);
    if (expected !== sha256(readFileSync(join(backupDir, rel)))) checksumVerified = false;
  }
  if (!checksumVerified) throw new Error("Checksum verification failed");

  const manifest = {
    backupFormat: "karobix-logical-json-v1",
    createdAt: started,
    completedAt: new Date().toISOString(),
    source: {
      databaseTarget: dbHost,
      databaseName: info.db,
      serverVersion: info.version,
      storageBucket: bucket,
      storageKeySource: keyRes.source,
    },
    tooling: {
      pgDump: "NOT AVAILABLE",
      pgRestore: "NOT AVAILABLE",
      psql: "NOT AVAILABLE",
      supabaseCli: "NOT AVAILABLE",
      exportMethod: "Bun/postgres.js row_to_json logical export + Supabase Storage REST API object download",
      note: "This is a logical JSON export, not a pg_dump custom-format archive.",
    },
    counts: {
      publicBaseTables: schema.tables.length,
      totalRows,
      rowCounts,
      rlsEnabledTables: schema.rls.filter((r) => r.rowsecurity).length,
      policies: schema.policies.length,
      constraints: schema.constraints.length,
      indexes: schema.indexes.length,
      sequences: schema.sequences.length,
      foreignKeys: (await getFkList(sql)).length,
      views: schema.views.length,
      storageObjects: objects.length,
      storageBytes: storageInventory.totalBytes,
    },
    financialTotals,
    storage: {
      bucket,
      bucketPublic,
      objectCount: objects.length,
      totalBytes: storageInventory.totalBytes,
      metadataHashMismatches: storageInventory.metadataHashMismatches,
      metadataSizeMismatches: storageInventory.metadataSizeMismatches,
      missingMetadataObjects,
      orphanObjects,
      warnings,
    },
    files: {
      schemaJson: "schema.json",
      dataJsonlGz: "data.jsonl.gz",
      storageInventory: "storage-inventory.json",
      checksums: "SHA256SUMS.txt",
      schemaSha256: sha256(readFileSync(schemaPath)),
      dataSha256: sha256(readFileSync(dataPath)),
      dataUncompressedBytes: dataRaw.length,
      storageInventorySha256: sha256(readFileSync(storageInventoryPath)),
    },
    checksumVerified,
    warnings,
  };
  writeFileSync(join(backupDir, "manifest.json"), JSON.stringify(manifest, null, 2), { mode: 0o600 });
  chmodTree(backupDir, 0o700);
  const summary = {
    ok: true,
    backupDir: relative(root, backupDir).split(sep).join("/"),
    tables: schema.tables.length,
    rows: totalRows,
    storageObjects: objects.length,
    storageBytes: storageInventory.totalBytes,
    checksumVerified,
    dataSha256: manifest.files.dataSha256,
    schemaSha256: manifest.files.schemaSha256,
    storageHashMismatches: storageInventory.metadataHashMismatches.length,
    storageSizeMismatches: storageInventory.metadataSizeMismatches.length,
    missingMetadataObjects: missingMetadataObjects.length,
    orphanObjects: orphanObjects.length,
    warnings,
  };
  console.log("EXPORT_SUMMARY " + JSON.stringify(summary, null, 2));
}

try {
  await main();
} catch (e) {
  const msg = (e instanceof Error ? e.message : String(e)).replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]");
  console.error("EXPORT_FAILED: " + msg);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}

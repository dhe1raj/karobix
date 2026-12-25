/**
 * KAROBIX read-only Supabase development preflight.
 *
 *   bun run preflight:supabase
 *   bun run preflight:supabase -- --report tmp/supabase-preflight.json
 *
 * Checks environment presence, project/region identity, connectivity, privileges,
 * existing schema and migration history, and private Storage bucket access.
 * It performs SELECT/schema-read and HTTP GET requests only. It never writes to
 * the database, never creates/deletes Storage objects, and never prints secrets.
 *
 * Required server-side env:
 *   DATABASE_URL, SUPABASE_URL, PAYMENT_SECRETS_ENCRYPTION_KEY,
 *   and one Supabase server key: SUPABASE_SECRET_KEY (preferred, sb_secret_...)
 *   or legacy SUPABASE_SERVICE_ROLE_KEY fallback (optional; never both required).
 * Optional: SUPABASE_STORAGE_BUCKET (default karobix-documents), EXPECTED_SUPABASE_REGION (default ap-south-1).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import postgres from "postgres";
import { resolveSupabaseSecretKey } from "../server/lib/supabase-config";

type Check = { ok: boolean; detail: string };
const report: Record<string, any> = {
  generatedAt: new Date().toISOString(),
  mode: "read-only-preflight",
  environment: {},
  projectIdentity: {},
  connection: {},
  privileges: {},
  schema: {},
  migrations: {},
  rls: {},
  storage: {},
  blockers: [],
  ok: false,
  safeToApplyMigrations: false,
};

const reportIdx = process.argv.indexOf("--report");
const reportPath = reportIdx >= 0 ? process.argv[reportIdx + 1] : null;

function finish(code: number) {
  report.ok = report.blockers.length === 0 && code === 0;
  if (reportPath) {
    const p = resolve(process.cwd(), reportPath);
    writeFileSync(p, JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  process.exit(code);
}

function blocker(msg: string) {
  report.blockers.push(msg);
}

try {
  const dbUrl = (process.env.DATABASE_URL ?? "").trim();
  const supabaseUrl = (process.env.SUPABASE_URL ?? "").trim();
  const paymentKey = (process.env.PAYMENT_SECRETS_ENCRYPTION_KEY ?? "").trim();
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET ?? "karobix-documents").trim() || "karobix-documents";
  const expectedRegion = (process.env.EXPECTED_SUPABASE_REGION ?? "ap-south-1").trim();
  const keyResolution = resolveSupabaseSecretKey(process.env);

  const presence: Record<string, string> = {};
  for (const k of ["DATABASE_URL", "SUPABASE_URL", "PAYMENT_SECRETS_ENCRYPTION_KEY"]) {
    const v = (process.env[k] ?? "").trim();
    presence[k] = v ? `SET (length ${v.length})` : "MISSING";
    if (!v) blocker(`${k} is missing. Set it as a server-side environment variable.`);
  }
  const secretKeyPresent = (process.env.SUPABASE_SECRET_KEY ?? "").trim().length > 0;
  const legacyKeyPresent = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim().length > 0;
  presence.SUPABASE_SECRET_KEY = secretKeyPresent ? "SET (preferred key present)" : "MISSING";
  presence.SUPABASE_SERVICE_ROLE_KEY = legacyKeyPresent ? "SET (legacy fallback present)" : "MISSING (optional)";
  presence.supabaseKeySource = keyResolution.source ?? "NONE";
  presence.SUPABASE_SECRET_KEY_VALID = keyResolution.preferredPresent ? keyResolution.preferredValid : null;
  presence.SUPABASE_STORAGE_BUCKET = bucket;
  report.environment = presence;
  if (!keyResolution.key) blocker(keyResolution.error ?? "Supabase server key is not configured.");

  // Client-exposed variables must never contain database/service credentials.
  if (process.env.VITE_DATABASE_URL) blocker("VITE_DATABASE_URL is set. Database credentials must not be exposed to the frontend.");
  if (process.env.VITE_SUPABASE_SECRET_KEY) blocker("VITE_SUPABASE_SECRET_KEY is set. The Supabase secret key must stay server-side.");
  if (process.env.VITE_SUPABASE_SERVICE_ROLE_KEY) blocker("VITE_SUPABASE_SERVICE_ROLE_KEY is set. The Supabase service key must stay server-side.");

  if (report.blockers.length) finish(2);
  const supabaseKey = keyResolution.key!;

  // Validate payment encryption key shape without printing it.
  // Exact accepted encodings: 64 hex characters, or 44-character standard base64 (43 chars + '=').
  const paymentKeyOk = /^[0-9a-fA-F]{64}$/.test(paymentKey) || /^[A-Za-z0-9+/]{43}=$/.test(paymentKey);
  report.environment.PAYMENT_SECRETS_ENCRYPTION_KEY_VALID = paymentKeyOk;
  if (!paymentKeyOk) blocker("PAYMENT_SECRETS_ENCRYPTION_KEY must be exactly 64 hexadecimal characters or 44-character standard base64 (32 bytes, ending with '=').");

  // ---------- Project / region identity ----------
  let supabaseRef = "";
  try {
    const su = new URL(supabaseUrl);
    if (su.protocol !== "https:") blocker("SUPABASE_URL must use https.");
    const m = /^([a-z0-9-]+)\.supabase\.co$/i.exec(su.hostname);
    if (!m) blocker(`SUPABASE_URL host is not a standard Supabase project host.`);
    else supabaseRef = m[1];
    report.projectIdentity.supabaseHost = su.hostname;
    report.projectIdentity.projectRef = supabaseRef || "(unknown)";
  } catch {
    blocker("SUPABASE_URL is not a valid URL.");
  }

  let dbRef = "";
  let dbRegion = "";
  let dbTarget = "(invalid)";
  let dbIsLocal = false;
  let dbUrlValid = false;
  try {
    const u = new URL(dbUrl);
    dbUrlValid = ["postgres:", "postgresql:"].includes(u.protocol);
    const host = u.hostname.toLowerCase();
    dbIsLocal = ["localhost", "127.0.0.1", "::1"].includes(host);
    dbTarget = `${host}${u.port ? ":" + u.port : ""}/${u.pathname.replace(/^\//, "")}`;
    const username = decodeURIComponent(u.username || "");
    const direct = /^db\.([a-z0-9-]+)\.supabase\.co$/i.exec(host);
    const pooler = /^aws-\d+-([a-z0-9-]+)\.pooler\.supabase\.com$/i.exec(host);
    if (direct) {
      dbRef = direct[1];
    } else if (pooler) {
      dbRegion = pooler[1];
      const um = /(?:^|\.)([a-z0-9-]{16,})$/.exec(username); // pooler user is postgres.<project-ref>
      if (um) dbRef = um[1];
    } else if (!dbIsLocal) {
      blocker("DATABASE_URL host is not a recognised Supabase database or pooler host.");
    }
    report.projectIdentity.databaseHost = host;
    report.projectIdentity.databasePort = u.port || "5432";
    report.projectIdentity.databaseName = u.pathname.replace(/^\//, "");
    report.projectIdentity.databaseTarget = dbTarget;
    report.projectIdentity.databaseUserKind = username.startsWith("postgres.") ? "pooler-project-user" : username === "postgres" ? "postgres" : "other-role";
    report.projectIdentity.connectionRegionHint = dbRegion || (direct ? "direct host (region not encoded)" : dbIsLocal ? "local" : "unknown");
    if (!dbUrlValid) blocker("DATABASE_URL must start with postgres:// or postgresql://.");
    if (!dbRef && !dbIsLocal) blocker("Could not derive the Supabase project reference from DATABASE_URL. Use the Supabase pooler connection string (postgres.<project-ref> user) or direct db.<ref>.supabase.co host.");
    if (dbRef && supabaseRef && dbRef !== supabaseRef) blocker("DATABASE_URL project reference does not match SUPABASE_URL project reference. Destination is not positively identified.");
    if (dbRegion && expectedRegion && dbRegion !== expectedRegion) blocker(`DATABASE_URL region \"${dbRegion}\" does not match expected region \"${expectedRegion}\".`);
    if (dbRegion) report.projectIdentity.databaseRegion = dbRegion;
    const dbName = u.pathname.replace(/^\//, "");
    if (/prod/i.test(host) || /prod/i.test(dbName) || /production/i.test(dbName)) blocker("DATABASE_URL appears to point to a production target. This tool is for development only.");
    if (!/^[a-z0-9_]+$/i.test(dbName)) blocker("DATABASE_URL database name is invalid.");
  } catch {
    blocker("DATABASE_URL is not a valid URL.");
  }
  report.projectIdentity.expectedRegion = expectedRegion;
  report.projectIdentity.identityCheck = report.blockers.length ? "FAILED" : "PASSED";
  if (report.blockers.length) finish(2);

  // ---------- Local migration manifest ----------
  const migDir = resolve(process.cwd(), "server/db/migrations");
  const migrationFiles = readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
  const localMigrations = migrationFiles.map((file) => {
    const ddl = readFileSync(join(migDir, file), "utf8");
    return { version: file.split("_")[0], file, checksum: createHash("sha256").update(ddl).digest("hex") };
  });
  const knownTables = new Set<string>(["schema_migrations"]);
  const schemaSql = existsSync(join(migDir, "0001_initial_schema.sql")) ? readFileSync(join(migDir, "0001_initial_schema.sql"), "utf8") : "";
  for (const m of schemaSql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z_][a-zA-Z0-9_]*)/gi)) knownTables.add(m[1]);
  report.migrations = {
    localVersions: localMigrations.map((m) => ({ version: m.version, file: m.file })),
    applied: [],
    pending: localMigrations.map((m) => m.version),
    checksumMismatches: [],
    historyTableExists: false,
  };

  // ---------- PostgreSQL connection (read-only queries) ----------
  const sql = postgres(dbUrl, {
    max: 1,
    prepare: false,
    connect_timeout: 15,
    idle_timeout: 5,
    ssl: dbIsLocal ? false : "require",
  });
  try {
    const info = (await sql`SELECT version() AS version, current_database() AS database, current_schema() AS schema, current_user AS db_user, current_setting('server_version_num')::int AS version_num`)[0] as any;
    report.connection = {
      reachable: true,
      serverVersion: info.version,
      serverVersionNum: Number(info.version_num),
      database: info.database,
      schema: info.schema,
      user: info.db_user,
    };
    if (!/^PostgreSQL\s+\d+/i.test(String(info.version))) blocker("Connected server did not report a PostgreSQL version.");
    if (Number(info.version_num) < 130000) blocker("PostgreSQL 13 or newer is required.");
    if (info.schema !== "public") blocker(`Current schema is \"${info.schema}\", expected public.`);

    const p = (await sql`SELECT
      has_schema_privilege(current_user, 'public', 'USAGE') AS schema_usage,
      has_schema_privilege(current_user, 'public', 'CREATE') AS schema_create,
      has_database_privilege(current_database(), 'CONNECT') AS db_connect,
      has_database_privilege(current_database(), 'CREATE') AS db_create,
      has_database_privilege(current_database(), 'TEMP') AS db_temp,
      (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS is_super,
      (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypasses_rls`)[0] as any;
    report.privileges = {
      schemaUsage: !!p.schema_usage,
      schemaCreate: !!p.schema_create,
      databaseConnect: !!p.db_connect,
      databaseCreate: !!p.db_create,
      databaseTemp: !!p.db_temp,
      isSuperuser: !!p.is_super,
      bypassesRls: !!p.bypasses_rls,
      requiredForMigrations: ["schemaUsage", "schemaCreate", "databaseConnect"],
    };
    if (!p.schema_usage || !p.schema_create || !p.db_connect) blocker("Database role lacks required schema/database privileges for migrations.");

    const tables = (await sql<{ table_name: string }[]>`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`).map((r) => r.table_name);
    const unexpectedTables = tables.filter((t) => !knownTables.has(t));
    const karobixTables = tables.filter((t) => knownTables.has(t) && t !== "schema_migrations");
    const hist = await sql<{ exists: boolean }[]>`SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists`;
    const historyExists = !!hist[0]?.exists;
    report.migrations.historyTableExists = historyExists;

    let applied: any[] = [];
    if (historyExists) {
      const cols = await sql<{ column_name: string }[]>`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'schema_migrations'`;
      const hasChecksum = cols.some((c) => c.column_name === "checksum");
      applied = (await sql.unsafe(`SELECT version, name, applied_at${hasChecksum ? ", checksum" : ", NULL::text AS checksum"} FROM public.schema_migrations ORDER BY version`)) as any[];
    }
    const appliedVersions = new Set(applied.map((a) => String(a.version)));
    const localByVersion = new Map(localMigrations.map((m) => [m.version, m]));
    const checksumMismatches = applied
      .filter((a) => localByVersion.has(String(a.version)) && a.checksum && a.checksum !== localByVersion.get(String(a.version))!.checksum)
      .map((a) => ({ version: String(a.version), reason: "applied checksum differs from local migration file" }));
    const missingFromLocal = applied.filter((a) => !localByVersion.has(String(a.version))).map((a) => String(a.version));
    const pending = localMigrations.filter((m) => !appliedVersions.has(m.version)).map((m) => m.version);

    report.schema = {
      existingBaseTables: tables.length,
      existingTables: tables,
      karobixTables,
      unexpectedTables,
      empty: tables.length === 0,
    };
    report.migrations = {
      ...report.migrations,
      applied: applied.map((a) => ({ version: String(a.version), name: a.name, appliedAt: a.applied_at, hasChecksum: !!a.checksum })),
      pending,
      missingFromLocal,
      checksumMismatches,
      historyTableExists: historyExists,
    };

    // RLS read-only state for existing tables.
    const rlsRows = await sql<{ tablename: string; rowsecurity: boolean }[]>`SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`;
    const policies = await sql<{ tablename: string; policyname: string }[]>`SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname`;
    report.rls = {
      enabledCount: rlsRows.filter((r) => r.rowsecurity).length,
      tableCount: rlsRows.length,
      policyCount: policies.length,
      tablesWithoutRls: rlsRows.filter((r) => !r.rowsecurity).map((r) => r.tablename),
    };

    // Schema classification. Never reset anything.
    let classification = "EMPTY_READY_FOR_MIGRATION";
    if (unexpectedTables.length > 0) {
      classification = "UNEXPECTED_SCHEMA_STOP";
      blocker(`Unexpected existing tables found in public schema: ${unexpectedTables.join(", ")}. Do not overwrite. Investigate before migration.`);
    } else if (karobixTables.length > 0 && !historyExists) {
      classification = "UNTRACKED_SCHEMA_STOP";
      blocker("KAROBIX tables exist but schema_migrations history is missing. Stop and inspect before migration.");
    } else if (checksumMismatches.length > 0) {
      classification = "MIGRATION_CHECKSUM_CONFLICT_STOP";
      blocker("Applied migration checksums conflict with local files. Do not edit applied migrations.");
    } else if (missingFromLocal.length > 0) {
      classification = "UNKNOWN_MIGRATIONS_STOP";
      blocker("Target schema_migrations contains versions not present locally.");
    } else if (tables.length === 0) {
      classification = "EMPTY_READY_FOR_MIGRATION";
      report.safeToApplyMigrations = true;
    } else if (pending.length === 0 && karobixTables.length === knownTables.size - 1) {
      classification = "FULLY_MIGRATED";
      report.safeToApplyMigrations = false;
    } else if (pending.length === localMigrations.length) {
      classification = "UNEXPECTED_SCHEMA_STOP";
      blocker("Tables exist but no local migrations are recorded as applied.");
    } else {
      classification = "PARTIAL_MIGRATION_STOP";
      blocker(`Target has a partial migration state. Pending: ${pending.join(", ") || "none"}. Inspect before continuing.`);
    }
    report.schema.classification = classification;
    report.schema.expectedKarobixTableCount = knownTables.size - 1;

    // ---------- Supabase Storage read-only check ----------
    try {
      const res = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/storage/v1/bucket/${encodeURIComponent(bucket)}`, {
        headers: { Authorization: `Bearer ${supabaseKey}`, apikey: supabaseKey },
      });
      if (res.status === 200) {
        const info: any = await res.json().catch(() => null);
        report.storage = {
          bucket,
          reachable: true,
          exists: true,
          public: info?.public === true,
          fileSizeLimit: info?.file_size_limit ?? null,
          privateOk: info?.public !== true,
        };
        if (info?.public === true) blocker(`Storage bucket \"${bucket}\" is public. It must be private.`);
      } else if (res.status === 404 || res.status === 400) {
        report.storage = { bucket, reachable: true, exists: false, privateOk: true, note: "Bucket does not exist yet; create it as private during the Storage stage." };
      } else if (res.status === 401 || res.status === 403) {
        report.storage = { bucket, reachable: true, exists: null, authOk: false };
        blocker(`Supabase Storage authentication failed (${res.status}). Check SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY).`);
      } else {
        report.storage = { bucket, reachable: true, exists: null, status: res.status };
        blocker(`Supabase Storage bucket check returned HTTP ${res.status}.`);
      }
    } catch (e) {
      report.storage = { bucket, reachable: false };
      blocker("Supabase Storage could not be reached from this machine.");
    }
  } catch (err) {
    report.connection = { ...report.connection, reachable: false };
    const msg = err instanceof Error ? err.message : "connection error";
    // Sanitise any accidental connection string before reporting.
    blocker(`PostgreSQL preflight failed: ${msg.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]")}`);
  } finally {
    try { await sql.end({ timeout: 5 }); } catch {}
  }
} catch (err) {
  blocker(`Preflight error: ${err instanceof Error ? err.message : "unknown error"}`);
}

finish(report.blockers.length ? 3 : 0);

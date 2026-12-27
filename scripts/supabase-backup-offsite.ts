/**
 * KAROBIX off-machine backup copy at zero extra cost.
 *
 * Usage:
 *   bun run scripts/supabase-backup-offsite.ts --source prod [--date 2026-12-27] [--apply-retention]
 *
 * Copies the encrypted archive, SHA-256 sidecar and metadata for one source project into a PRIVATE
 * bucket on the opposite KAROBIX Supabase project:
 *   - prod backup -> demo project private bucket `karobix-backups`
 *   - demo backup -> production project private bucket `karobix-backups`
 *
 * Only the encrypted archive leaves this computer. The passphrase and database credentials are never
 * uploaded, printed or written to the report. After upload the script downloads the object again and
 * compares its SHA-256 with the local archive.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { resolveSupabaseSecretKey } from "../server/lib/supabase-config";

const BUCKET = "karobix-backups";
const KEEP_DAILY = 7;
const KEEP_WEEKLY = 4;

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}
function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function loadEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(path)) return out;
  for (const raw of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    out[key] = value;
  }
  return out;
}

function sha256(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function isoWeek(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Keep 7 most recent daily archives and 4 most recent ISO weeks. */
function retainedDates(dates: string[]): Set<string> {
  const sorted = [...new Set(dates)].sort().reverse();
  const keep = new Set<string>(sorted.slice(0, KEEP_DAILY));
  const seenWeeks = new Set<string>();
  for (const date of sorted) {
    const week = isoWeek(date);
    if (seenWeeks.has(week)) continue;
    seenWeeks.add(week);
    keep.add(date);
    if (seenWeeks.size >= KEEP_WEEKLY) break;
  }
  return keep;
}

async function main() {
  const source = (arg("source") ?? "").toLowerCase();
  if (!["prod", "demo"].includes(source)) throw new Error("Usage: bun run scripts/supabase-backup-offsite.ts --source prod|demo [--date YYYY-MM-DD]");
  const root = process.cwd();
  const targetName = source === "prod" ? "demo" : "production";
  const targetEnvPath = join(root, source === "prod" ? ".env.demo.local" : ".env.production.local");
  const targetEnv = loadEnvFile(targetEnvPath);
  const supabaseUrl = (targetEnv.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  if (!supabaseUrl) throw new Error(`Target Supabase URL is missing in ${basename(targetEnvPath)}`);
  const keyRes = resolveSupabaseSecretKey(targetEnv);
  if (!keyRes.key) throw new Error(`Target Supabase key is not usable: ${keyRes.error ?? "missing"}`);
  const key = keyRes.key;

  const encDir = join(root, "backup", "encrypted");
  const prefix = `supabase-logical-${source}-`;
  const candidates = readdirSync(encDir)
    .filter((f) => f.startsWith(prefix) && f.endsWith(".tar.gz.enc"))
    .sort()
    .reverse();
  const requestedDate = arg("date");
  const archiveName = requestedDate
    ? `${prefix}${requestedDate}.tar.gz.enc`
    : candidates[0];
  if (!archiveName || !existsSync(join(encDir, archiveName))) throw new Error(`No encrypted archive found for ${source}${requestedDate ? ` on ${requestedDate}` : ""}`);
  const date = archiveName.slice(prefix.length, prefix.length + 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Cannot read backup date from ${archiveName}`);
  const metaName = archiveName.replace(/\.tar\.gz\.enc$/, ".meta.json");
  const shaName = `${archiveName}.sha256`;
  const metaPath = join(encDir, metaName);
  if (!existsSync(metaPath)) throw new Error(`Metadata file is missing: ${metaName}`);

  const archive = readFileSync(join(encDir, archiveName));
  const shaRes = await (async () => {
    // Recompute from the encrypted archive itself; the sidecar is uploaded for operators.
    const actual = sha256(archive);
    const sidecar = existsSync(join(encDir, shaName)) ? readFileSync(join(encDir, shaName), "utf8").trim().split(/\s+/)[0] : "";
    if (sidecar && sidecar !== actual) throw new Error("Local encrypted archive does not match its SHA-256 sidecar; refusing upload.");
    return { actual, sidecarPresent: !!sidecar };
  })();
  const sidecarContent = `${shaRes.actual}  ${archiveName}\n`;
  const metaContent = readFileSync(metaPath, "utf8");
  const meta = JSON.parse(metaContent);
  if (meta.archiveSha256 && meta.archiveSha256 !== shaRes.actual) throw new Error("Metadata archiveSha256 does not match the encrypted archive.");

  const headers = { Authorization: `Bearer ${key}`, apikey: key };
  const bucketUrl = `${supabaseUrl}/storage/v1/bucket/${BUCKET}`;

  // Ensure the destination bucket exists and is private.
  let bucketRes = await fetch(bucketUrl, { headers });
  let bucketCreated = false;
  if (bucketRes.status === 404 || bucketRes.status === 400) {
    const createRes = await fetch(`${supabaseUrl}/storage/v1/bucket`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({
        id: BUCKET,
        name: BUCKET,
        public: false,
        file_size_limit: 52428800,
      }),
    });
    if (!createRes.ok && createRes.status !== 409) { const detail = (await createRes.text().catch(() => "")).slice(0, 300); throw new Error(`Could not create private backup bucket: HTTP ${createRes.status} ${detail}`); }
    bucketCreated = createRes.ok;
    bucketRes = await fetch(bucketUrl, { headers });
  }
  if (!bucketRes.ok) throw new Error(`Backup bucket check failed: HTTP ${bucketRes.status}`);
  const bucketInfo: any = await bucketRes.json().catch(() => null);
  if (bucketInfo?.public !== false) throw new Error("Destination backup bucket is not private; refusing to upload.");

  const basePath = `backups/${source}/${archiveName}`;
  const uploads = [
    { name: archiveName, data: archive, contentType: "application/octet-stream" },
    { name: shaName, data: Buffer.from(sidecarContent, "utf8"), contentType: "text/plain" },
    { name: metaName, data: Buffer.from(metaContent, "utf8"), contentType: "application/json" },
  ];
  const uploaded: Array<{ name: string; path: string; bytes: number; sha256: string }> = [];
  for (const item of uploads) {
    const objectPath = `backups/${source}/${item.name}`;
    const res = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${objectPath}`, {
      method: "POST",
      headers: { ...headers, "content-type": item.contentType, "x-upsert": "true" },
      body: item.data,
    });
    if (!res.ok) throw new Error(`Upload failed for ${item.name}: HTTP ${res.status}`);
    uploaded.push({ name: item.name, path: objectPath, bytes: item.data.length, sha256: sha256(item.data) });
  }

  // Download the encrypted archive from the remote bucket and verify its checksum.
  const dl = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${basePath}`, { headers });
  if (!dl.ok) throw new Error(`Remote verification download failed: HTTP ${dl.status}`);
  const remoteBuf = Buffer.from(await dl.arrayBuffer());
  const remoteSha = sha256(remoteBuf);
  if (remoteSha !== shaRes.actual) throw new Error("Remote copy SHA-256 does not match the local encrypted archive.");

  // Retention: keep 7 daily and 4 weekly generations per source. Only prunes when asked.
  let retention: { applied: boolean; keptDates: string[]; removed: string[] } = { applied: false, keptDates: [], removed: [] };
  const listRes = await fetch(`${supabaseUrl}/storage/v1/object/list/${BUCKET}`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ prefix: `backups/${source}`, limit: 1000, offset: 0 }),
  });
  if (listRes.ok) {
    const entries: any[] = await listRes.json();
    const dates = entries
      .map((e) => String(e.name ?? ""))
      .filter((n) => n.startsWith(prefix) && n.endsWith(".tar.gz.enc"))
      .map((n) => n.slice(prefix.length, prefix.length + 10))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    const keep = retainedDates(dates);
    retention.keptDates = [...keep].sort();
    if (flag("apply-retention")) {
      retention.applied = true;
      const stale = entries
        .map((e) => String(e.name ?? ""))
        .filter((n) => {
          const m = n.match(new RegExp(`^${prefix}(\\d{4}-\\d{2}-\\d{2})`));
          return !!m && !keep.has(m[1]) && (n.endsWith(".tar.gz.enc") || n.endsWith(".sha256") || n.endsWith(".meta.json"));
        });
      for (const name of stale) {
        const del = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/backups/${source}/${name}`, { method: "DELETE", headers });
        if (del.ok || del.status === 404) retention.removed.push(name);
      }
    }
  }

  // Save a local copy of the verified remote download for an independent restore drill.
  const recoveryDir = join(root, "backup", "offsite-verified");
  mkdirSync(recoveryDir, { recursive: true });
  const verifiedPath = join(recoveryDir, archiveName);
  writeFileSync(verifiedPath, remoteBuf);

  const report = {
    generatedAt: new Date().toISOString(),
    source,
    destinationProject: targetName,
    destinationBucket: BUCKET,
    bucketPrivate: true,
    bucketCreated,
    encryptedOnly: true,
    archive: archiveName,
    backupDate: date,
    localSha256: shaRes.actual,
    remoteSha256: remoteSha,
    checksumVerified: true,
    localSidecarPresent: shaRes.sidecarPresent,
    bytes: remoteBuf.length,
    uploaded,
    verifiedDownloadPath: verifiedPath.replace(/\\/g, "/"),
    retentionPolicy: { keepDaily: KEEP_DAILY, keepWeekly: KEEP_WEEKLY },
    retention,
    scheduling: "Manual/scripted copy. No always-on scheduler is configured in this project; the owner must schedule this command (for example from Hostinger cron or an operations machine) for continuous RPO.",
    note: "Encrypted archive contains the logical database export and private document copies. Passphrase is not stored here or uploaded.",
  };
  const reportName = `offsite-backup-${source}-${date}.json`;
  writeFileSync(join(encDir, reportName), JSON.stringify(report, null, 2));
  const evidenceDir = resolve(root, "..", "KAROBIX_RELEASE_EVIDENCE", "DATABASE_RECOVERY");
  if (existsSync(evidenceDir)) writeFileSync(join(evidenceDir, reportName), JSON.stringify(report, null, 2));
  console.log(`OFFSITE_BACKUP_OK source=${source} destination=${targetName} bucket=${BUCKET} archive=${archiveName} bytes=${remoteBuf.length} sha256=${remoteSha} checksum=verified private=true bucketCreated=${bucketCreated}`);
  console.log(`VERIFIED_COPY ${verifiedPath}`);
}

main().catch((e) => {
  console.error(`OFFSITE_BACKUP_FAILED: ${e?.message ?? e}`);
  process.exit(1);
});

import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { resolveSupabaseSecretKey, type SupabaseKeySource } from "./supabase-config";
import { fail } from "./util";

export type StorageDriverName = "local" | "supabase";

export function getStorageDriver(): StorageDriverName {
  const configured = (process.env.STORAGE_DRIVER ?? "").trim().toLowerCase();
  if (configured === "supabase") return "supabase";
  if (configured === "local" || configured === "") return "local";
  throw new Error(`Unsupported STORAGE_DRIVER="${configured}". Use "local" or "supabase".`);
}

export function uploadRoot(): string {
  return resolve(process.cwd(), process.env.KAROBIX_UPLOAD_DIR || "data/uploads");
}

/** Server-only Storage configuration. Prefers SUPABASE_SECRET_KEY; legacy SUPABASE_SERVICE_ROLE_KEY is an optional fallback. */
export function getSupabaseStorageConfig(): { url: string; key: string; bucket: string; keySource: SupabaseKeySource } {
  const url = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET ?? "karobix-documents").trim() || "karobix-documents";
  const resolved = resolveSupabaseSecretKey(process.env);
  if (!url || !resolved.key) {
    fail(500, `SUPABASE_URL and a Supabase server key are required when STORAGE_DRIVER=supabase. ${resolved.error ?? "Set SUPABASE_URL on the server."}`, "STORAGE_CONFIG_ERROR");
  }
  return { url, key: resolved.key, bucket, keySource: resolved.source! };
}

function supabaseConfig() {
  return getSupabaseStorageConfig();
}

let bucketChecked: string | null = null;

async function ensurePrivateBucket(url: string, key: string, bucket: string): Promise<void> {
  if (bucketChecked === `${url}|${bucket}`) return;
  const headers = { Authorization: `Bearer ${key}`, apikey: key };
  const check = await fetch(`${url}/storage/v1/bucket/${encodeURIComponent(bucket)}`, { headers });
  if (check.ok) {
    const info: any = await check.json().catch(() => null);
    if (info && info.public === true) {
      fail(500, `Supabase bucket "${bucket}" must be private (public=false)`, "STORAGE_SECURITY_ERROR");
    }
    bucketChecked = `${url}|${bucket}`;
    return;
  }
  if (check.status === 404 || check.status === 400) {
    const created = await fetch(`${url}/storage/v1/bucket`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ id: bucket, name: bucket, public: false, file_size_limit: 10 * 1024 * 1024 }),
    });
    if (!created.ok) {
      const txt = await created.text().catch(() => "");
      fail(500, `Could not create private Supabase storage bucket: ${created.status} ${txt.slice(0, 120)}`, "STORAGE_ERROR");
    }
    bucketChecked = `${url}|${bucket}`;
    return;
  }
  fail(500, `Supabase storage bucket check failed (${check.status})`, "STORAGE_ERROR");
}

function safePathSegment(seg: string): string {
  return seg.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.\.+/g, "_");
}

export function buildStorageObjectPath(tenantId: string, branchId: string | null | undefined, storedName: string): string {
  const t = safePathSegment(tenantId);
  const b = branchId ? safePathSegment(branchId) : "shared";
  const f = safePathSegment(storedName);
  return `tenants/${t}/${b}/${f}`;
}

export async function putStoredObject(input: {
  tenantId: string;
  branchId?: string | null;
  storedName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ provider: StorageDriverName; bucket: string | null; path: string }> {
  const driver = getStorageDriver();
  if (driver === "local") {
    const dir = resolve(uploadRoot(), safePathSegment(input.tenantId));
    if (!dir.startsWith(uploadRoot() + sep)) fail(500, "Invalid storage path");
    mkdirSync(dir, { recursive: true });
    const filePath = resolve(dir, safePathSegment(input.storedName));
    if (!filePath.startsWith(uploadRoot() + sep)) fail(500, "Invalid storage path");
    writeFileSync(filePath, input.buffer);
    return { provider: "local", bucket: null, path: `${safePathSegment(input.tenantId)}/${safePathSegment(input.storedName)}` };
  }

  const { url, key, bucket } = supabaseConfig();
  await ensurePrivateBucket(url, key, bucket);
  const objectPath = buildStorageObjectPath(input.tenantId, input.branchId, input.storedName);
  const encoded = objectPath.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encoded}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
      "content-type": input.mimeType || "application/octet-stream",
      "x-upsert": "false",
    },
    body: new Uint8Array(input.buffer),
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => "");
    fail(502, `Supabase Storage upload failed (${res.status}): ${msg.slice(0, 120)}`, "STORAGE_UPLOAD_FAILED");
  }
  return { provider: "supabase", bucket, path: objectPath };
}

export async function getStoredObject(doc: {
  tenant_id: string;
  stored_name: string;
  storage_provider?: string | null;
  storage_bucket?: string | null;
  storage_path?: string | null;
}): Promise<Buffer> {
  const provider = (doc.storage_provider || "local") as StorageDriverName;
  if (provider === "local") {
    const dir = resolve(uploadRoot(), safePathSegment(doc.tenant_id));
    const p = resolve(dir, safePathSegment(doc.stored_name));
    if (!p.startsWith(uploadRoot() + sep)) fail(500, "Invalid storage path");
    if (!existsSync(p)) fail(404, "The stored file is missing", "FILE_MISSING");
    return readFileSync(p);
  }

  const { url, key, bucket: defaultBucket } = supabaseConfig();
  const bucket = doc.storage_bucket || defaultBucket;
  const objectPath = doc.storage_path || buildStorageObjectPath(doc.tenant_id, null, doc.stored_name);
  const encoded = objectPath.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encoded}`, {
    headers: { Authorization: `Bearer ${key}`, apikey: key },
  });
  if (res.status === 404) fail(404, "The stored file is missing from Supabase Storage", "FILE_MISSING");
  if (res.status === 400) {
    // Supabase Storage returns HTTP 400 with an inner statusCode "404"/code "NoSuchKey" for missing objects.
    const body: any = await res.json().catch(() => null);
    if (String(body?.statusCode ?? "") === "404" || body?.code === "NoSuchKey" || body?.error === "not_found") {
      fail(404, "The stored file is missing from Supabase Storage", "FILE_MISSING");
    }
    fail(502, `Supabase Storage download failed (${res.status})`, "STORAGE_DOWNLOAD_FAILED");
  }
  if (!res.ok) fail(502, `Supabase Storage download failed (${res.status})`, "STORAGE_DOWNLOAD_FAILED");
  return Buffer.from(await res.arrayBuffer());
}

export async function deleteStoredObject(doc: {
  tenant_id: string;
  stored_name: string;
  storage_provider?: string | null;
  storage_bucket?: string | null;
  storage_path?: string | null;
}): Promise<void> {
  const provider = (doc.storage_provider || "local") as StorageDriverName;
  if (provider === "local") {
    try {
      const dir = resolve(uploadRoot(), safePathSegment(doc.tenant_id));
      const p = resolve(dir, safePathSegment(doc.stored_name));
      if (p.startsWith(uploadRoot() + sep) && existsSync(p)) unlinkSync(p);
    } catch {}
    return;
  }

  try {
    const { url, key, bucket: defaultBucket } = supabaseConfig();
    const bucket = doc.storage_bucket || defaultBucket;
    const objectPath = doc.storage_path || buildStorageObjectPath(doc.tenant_id, null, doc.stored_name);
    await fetch(`${url}/storage/v1/object/${encodeURIComponent(bucket)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}`, apikey: key, "content-type": "application/json" },
      body: JSON.stringify({ prefixes: [objectPath] }),
    });
  } catch {}
}

export async function createPrivateSignedUrl(
  doc: { tenant_id: string; stored_name: string; storage_provider?: string | null; storage_bucket?: string | null; storage_path?: string | null },
  expiresInSeconds = 120,
): Promise<string | null> {
  if ((doc.storage_provider || "local") !== "supabase") return null;
  const { url, key, bucket: defaultBucket } = supabaseConfig();
  const bucket = doc.storage_bucket || defaultBucket;
  const objectPath = doc.storage_path || buildStorageObjectPath(doc.tenant_id, null, doc.stored_name);
  const encoded = objectPath.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`${url}/storage/v1/object/sign/${encodeURIComponent(bucket)}/${encoded}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ expiresIn: Math.min(300, Math.max(30, expiresInSeconds)) }),
  });
  if (!res.ok) return null;
  const json: any = await res.json().catch(() => null);
  return json?.signedURL ? `${url}/storage/v1${json.signedURL}` : null;
}

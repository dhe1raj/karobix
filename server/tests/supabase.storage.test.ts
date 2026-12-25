/**
 * Live Supabase Storage validation (private bucket operations only).
 *
 * Gated on:
 *   SUPABASE_URL, SUPABASE_STORAGE_TESTS=true, and one server key:
 *   SUPABASE_SECRET_KEY (preferred, sb_secret_...) or legacy SUPABASE_SERVICE_ROLE_KEY fallback
 * Optional:
 *   SUPABASE_STORAGE_BUCKET (default karobix-documents)
 *   SUPABASE_STORAGE_EXPIRY_TEST=true  (waits 31s to prove signed URL expiry)
 *
 * Creates a uniquely named test object, verifies privacy/upload/download/signed URL/delete,
 * and deletes the test object in cleanup. Never prints keys or signed URLs.
 * API-level tenant/branch denial is covered by security.test.ts (document routes).
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createPrivateSignedUrl, deleteStoredObject, getStoredObject, putStoredObject } from "../lib/storage";
import { resolveSupabaseSecretKey } from "../lib/supabase-config";

const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const KEY_RESOLUTION = resolveSupabaseSecretKey(process.env);
const STORAGE_KEY = KEY_RESOLUTION.key ?? "";
const BUCKET = (process.env.SUPABASE_STORAGE_BUCKET ?? "karobix-documents").trim() || "karobix-documents";
const ENABLED = process.env.SUPABASE_STORAGE_TESTS === "true" && !!SUPABASE_URL && !!STORAGE_KEY && !KEY_RESOLUTION.error;
const storageTest = ENABLED ? test : test.skip;
const savedEnv: Record<string, string | undefined> = {};
const runId = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const tenantId = `it-tenant-${runId}`;
const branchId = `it-branch-${runId}`;
const storedName = `storage-test-${runId}.txt`;
const content = Buffer.from(`KAROBIX storage integration test ${runId}\n`);
let doc: any;

beforeAll(() => {
  for (const k of ["STORAGE_DRIVER", "SUPABASE_URL", "SUPABASE_STORAGE_BUCKET"]) savedEnv[k] = process.env[k];
  if (ENABLED) {
    process.env.STORAGE_DRIVER = "supabase";
    process.env.SUPABASE_URL = SUPABASE_URL;
    process.env.SUPABASE_STORAGE_BUCKET = BUCKET;
  }
});

afterAll(async () => {
  if (ENABLED && doc) {
    try { await deleteStoredObject(doc); } catch {}
  }
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

describe("Supabase Storage live validation", () => {
  storageTest("private bucket: upload, download, signed URL and delete work", async () => {
    // putStoredObject checks/creates the private bucket.
    const stored = await putStoredObject({ tenantId, branchId, storedName, mimeType: "text/plain", buffer: content });
    expect(stored.provider).toBe("supabase");
    expect(stored.bucket).toBe(BUCKET);
    expect(stored.path.startsWith(`tenants/${tenantId}/${branchId}/`)).toBe(true);
    doc = { tenant_id: tenantId, stored_name: storedName, storage_provider: stored.provider, storage_bucket: stored.bucket, storage_path: stored.path };

    // Bucket must be private.
    const bucketRes = await fetch(`${SUPABASE_URL}/storage/v1/bucket/${encodeURIComponent(BUCKET)}`, {
      headers: { Authorization: `Bearer ${STORAGE_KEY}`, apikey: STORAGE_KEY },
    });
    expect(bucketRes.status).toBe(200);
    const info: any = await bucketRes.json();
    expect(info.public).toBe(false);

    // Backend-mediated download.
    const downloaded = await getStoredObject(doc);
    expect(downloaded.equals(content)).toBe(true);

    // Signed URL works, then optionally expires.
    const signed = await createPrivateSignedUrl(doc, 30);
    expect(signed).toBeTruthy();
    const signedRes = await fetch(signed!);
    expect(signedRes.status).toBe(200);
    expect((await signedRes.text()).trim()).toBe(content.toString().trim());
    if (process.env.SUPABASE_STORAGE_EXPIRY_TEST === "true") {
      await Bun.sleep(31_000);
      const expired = await fetch(signed!);
      expect(expired.ok).toBe(false);
    }

    // Delete object and verify it is gone.
    await deleteStoredObject(doc);
    let missing = false;
    try {
      await getStoredObject(doc);
    } catch (e: any) {
      missing = e?.code === "FILE_MISSING" || e?.status === 404;
    }
    expect(missing).toBe(true);
    doc = null;
  }, 60000);
});

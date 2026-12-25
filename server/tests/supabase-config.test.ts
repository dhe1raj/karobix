/**
 * Configuration-only tests: Supabase privileged key selection and AES key encoding.
 * These tests do not connect to any database or network service.
 */
import { describe, expect, test } from "bun:test";
import { resolveSupabaseSecretKey } from "../lib/supabase-config";
import { getSupabaseStorageConfig } from "../lib/storage";
import { decryptSecret, encryptSecret, resolveEncryptionKey } from "../lib/crypto";
import { HttpError } from "../lib/util";

const NEW_KEY = ["sb", "secret", "test_value_not_a_real_key_1234567890"].join("_");
const LEGACY_KEY = "legacy-service-role-key-value-for-tests-only";

describe("Supabase privileged key selection", () => {
  test("prefers SUPABASE_SECRET_KEY (sb_secret_...) when both keys are present", () => {
    const r = resolveSupabaseSecretKey({ SUPABASE_SECRET_KEY: NEW_KEY, SUPABASE_SERVICE_ROLE_KEY: LEGACY_KEY });
    expect(r.key).toBe(NEW_KEY);
    expect(r.source).toBe("SUPABASE_SECRET_KEY");
    expect(r.error).toBeNull();
    expect(r.preferredPresent).toBe(true);
    expect(r.legacyPresent).toBe(true);
    expect(r.preferredValid).toBe(true);
  });

  test("accepts SUPABASE_SECRET_KEY alone", () => {
    const r = resolveSupabaseSecretKey({ SUPABASE_SECRET_KEY: NEW_KEY });
    expect(r.key).toBe(NEW_KEY);
    expect(r.source).toBe("SUPABASE_SECRET_KEY");
    expect(r.error).toBeNull();
    expect(r.legacyPresent).toBe(false);
  });

  test("falls back to legacy SUPABASE_SERVICE_ROLE_KEY only when SUPABASE_SECRET_KEY is unset", () => {
    const r = resolveSupabaseSecretKey({ SUPABASE_SERVICE_ROLE_KEY: LEGACY_KEY });
    expect(r.key).toBe(LEGACY_KEY);
    expect(r.source).toBe("SUPABASE_SERVICE_ROLE_KEY");
    expect(r.error).toBeNull();
    expect(r.preferredPresent).toBe(false);
    expect(r.legacyPresent).toBe(true);
  });

  test("trims surrounding whitespace without logging or altering key content", () => {
    const r = resolveSupabaseSecretKey({ SUPABASE_SECRET_KEY: `  ${NEW_KEY}  ` });
    expect(r.key).toBe(NEW_KEY);
  });

  test("fails safely when neither key is configured and never includes key values", () => {
    const r = resolveSupabaseSecretKey({});
    expect(r.key).toBeNull();
    expect(r.source).toBeNull();
    expect(r.error).toBeTruthy();
    expect(r.error!).toContain("SUPABASE_SECRET_KEY");
    expect(r.error!).toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  test("rejects a SUPABASE_SECRET_KEY that does not start with sb_secret_ even if a legacy key exists", () => {
    const wrong = "not_a_secret_api_key_value";
    const r = resolveSupabaseSecretKey({ SUPABASE_SECRET_KEY: wrong, SUPABASE_SERVICE_ROLE_KEY: LEGACY_KEY });
    expect(r.key).toBeNull();
    expect(r.source).toBeNull();
    expect(r.preferredValid).toBe(false);
    expect(r.error).toContain("sb_secret_");
    expect(r.error).not.toContain(wrong);
    expect(r.error).not.toContain(LEGACY_KEY);
  });

  test("treats blank strings as missing", () => {
    expect(resolveSupabaseSecretKey({ SUPABASE_SECRET_KEY: "   ", SUPABASE_SERVICE_ROLE_KEY: "" }).key).toBeNull();
    expect(resolveSupabaseSecretKey({ SUPABASE_SECRET_KEY: "   ", SUPABASE_SERVICE_ROLE_KEY: LEGACY_KEY }).source).toBe("SUPABASE_SERVICE_ROLE_KEY");
  });
});

describe("Storage driver uses the shared Supabase key resolver", () => {
  function withEnv(vars: Record<string, string | undefined>, fn: () => void) {
    const keys = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_STORAGE_BUCKET"];
    const prev: Record<string, string | undefined> = {};
    for (const k of keys) { prev[k] = process.env[k]; delete process.env[k]; }
    for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    try { fn(); } finally {
      for (const k of keys) { if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k]; }
    }
  }

  test("prefers SUPABASE_SECRET_KEY for Storage config without exposing it in errors", () => {
    withEnv({ SUPABASE_URL: "https://example.supabase.co/", SUPABASE_SECRET_KEY: NEW_KEY, SUPABASE_SERVICE_ROLE_KEY: LEGACY_KEY, SUPABASE_STORAGE_BUCKET: "test-bucket" }, () => {
      const cfg = getSupabaseStorageConfig();
      expect(cfg.url).toBe("https://example.supabase.co");
      expect(cfg.key).toBe(NEW_KEY);
      expect(cfg.keySource).toBe("SUPABASE_SECRET_KEY");
      expect(cfg.bucket).toBe("test-bucket");
    });
  });

  test("uses legacy SUPABASE_SERVICE_ROLE_KEY only as fallback", () => {
    withEnv({ SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: LEGACY_KEY }, () => {
      const cfg = getSupabaseStorageConfig();
      expect(cfg.key).toBe(LEGACY_KEY);
      expect(cfg.keySource).toBe("SUPABASE_SERVICE_ROLE_KEY");
      expect(cfg.bucket).toBe("karobix-documents");
    });
  });

  test("fails safely with STORAGE_CONFIG_ERROR when the key is missing or malformed", () => {
    withEnv({ SUPABASE_URL: "https://example.supabase.co" }, () => {
      let err: any = null;
      try { getSupabaseStorageConfig(); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(HttpError);
      expect(err.code).toBe("STORAGE_CONFIG_ERROR");
    });
    const wrong = "wrong_format_key_value";
    withEnv({ SUPABASE_URL: "https://example.supabase.co", SUPABASE_SECRET_KEY: wrong }, () => {
      let err: any = null;
      try { getSupabaseStorageConfig(); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(HttpError);
      expect(err.code).toBe("STORAGE_CONFIG_ERROR");
      expect(String(err.message)).not.toContain(wrong);
    });
  });
});

describe("PAYMENT_SECRETS_ENCRYPTION_KEY exact encoding", () => {
  function withKey(value: string | undefined, fn: () => void) {
    const prev = process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
    if (value === undefined) delete process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
    else process.env.PAYMENT_SECRETS_ENCRYPTION_KEY = value;
    try { fn(); } finally {
      if (prev === undefined) delete process.env.PAYMENT_SECRETS_ENCRYPTION_KEY;
      else process.env.PAYMENT_SECRETS_ENCRYPTION_KEY = prev;
    }
  }

  test("accepts exactly 64 hex characters (32 bytes) and round-trips AES-256-GCM", () => {
    const hex = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    withKey(hex, () => {
      expect(resolveEncryptionKey().length).toBe(32);
      const enc = encryptSecret("secret-value");
      expect(enc.startsWith("enc:v1:")).toBe(true);
      expect(decryptSecret(enc)).toBe("secret-value");
    });
  });

  test("accepts exactly 44-character standard base64 of 32 bytes and round-trips AES-256-GCM", () => {
    const b64 = Buffer.from("00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff", "hex").toString("base64");
    expect(b64.length).toBe(44);
    expect(b64.endsWith("=")).toBe(true);
    withKey(b64, () => {
      expect(resolveEncryptionKey().length).toBe(32);
      const enc = encryptSecret("secret-value");
      expect(decryptSecret(enc)).toBe("secret-value");
    });
  });

  test("rejects missing, wrong-length, unpadded base64 and URL-safe base64 keys", () => {
    const b64 = Buffer.alloc(32, 7).toString("base64");
    const cases = [
      undefined,
      "",
      "abc",
      "0".repeat(63),
      "0".repeat(65),
      "g".repeat(64), // not hexadecimal
      b64.slice(0, 43), // unpadded base64
      `${b64.slice(0, 42)}==`, // wrong padding: two '=' instead of one
      Buffer.alloc(32, 7).toString("base64url"), // 43-char URL-safe, no padding
    ];
    for (const value of cases) {
      withKey(value, () => {
        let err: any = null;
        try { resolveEncryptionKey(); } catch (e) { err = e; }
        expect(err).toBeInstanceOf(HttpError);
        expect(err.code).toBe("CRYPTO_CONFIG_ERROR");
        if (value) expect(String(err.message)).not.toContain(value);
        else expect(String(err.message)).not.toContain("undefined");
      });
    }
  });
});

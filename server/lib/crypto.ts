import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { all, run, tx } from "../db";
import { fail } from "./util";

const PREFIX = "enc:v1:";

/**
 * Resolve the 32-byte AES-256-GCM key from PAYMENT_SECRETS_ENCRYPTION_KEY.
 * Accepted encodings only:
 *   - 64 hexadecimal characters (32 bytes; upper/lower case accepted)
 *   - 44-character standard base64 of 32 bytes: 43 base64 characters plus one '=' padding
 * Anything else (wrong length, unpadded base64, URL-safe base64, whitespace inside) fails closed.
 * Never falls back to a hardcoded key.
 */
export function resolveEncryptionKey(): Buffer {
  const raw = (process.env.PAYMENT_SECRETS_ENCRYPTION_KEY ?? "").trim();
  if (!raw) {
    fail(500, "PAYMENT_SECRETS_ENCRYPTION_KEY is not configured on the server", "CRYPTO_CONFIG_ERROR");
  }
  let buf: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    buf = Buffer.from(raw, "hex");
  } else if (/^[A-Za-z0-9+/]{43}=$/.test(raw)) {
    buf = Buffer.from(raw, "base64");
  } else {
    fail(500, "PAYMENT_SECRETS_ENCRYPTION_KEY must be exactly 64 hexadecimal characters or 44-character standard base64 (32 bytes, ending with '=')", "CRYPTO_CONFIG_ERROR");
  }
  if (buf.length !== 32) {
    fail(500, "PAYMENT_SECRETS_ENCRYPTION_KEY must decode to exactly 32 bytes", "CRYPTO_CONFIG_ERROR");
  }
  return buf;
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

/**
 * Encrypt a sensitive payment gateway secret with AES-256-GCM.
 * Format: enc:v1:<iv_b64>:<tag_b64>:<ciphertext_b64>
 */
export function encryptSecret(plaintext: string): string {
  const key = resolveEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypt a stored secret. If the value is legacy plaintext (no enc:v1: prefix),
 * returns it as-is only when allowLegacyPlaintext is explicitly true.
 */
export function decryptSecret(stored: string | null | undefined, allowLegacyPlaintext = false): string | null {
  if (!stored) return null;
  if (!isEncryptedSecret(stored)) {
    if (allowLegacyPlaintext) return stored;
    fail(500, "Stored secret is not encrypted. Run the gateway secret migration.", "UNENCRYPTED_SECRET");
  }
  const parts = stored.slice(PREFIX.length).split(":");
  if (parts.length !== 3) {
    fail(500, "Corrupt encrypted secret payload", "CRYPTO_DECRYPT_ERROR");
  }
  const key = resolveEncryptionKey();
  const iv = Buffer.from(parts[0], "base64");
  const tag = Buffer.from(parts[1], "base64");
  const ciphertext = Buffer.from(parts[2], "base64");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    fail(500, "Failed to decrypt gateway secret with the configured key", "CRYPTO_DECRYPT_ERROR");
  }
}

/**
 * Safely encrypt any legacy plaintext key_secret / webhook_secret rows in the
 * active database (SQLite or PostgreSQL) with AES-256-GCM. Idempotent and safe to re-run.
 */
export async function migratePlaintextGatewaySecrets(): Promise<{ scanned: number; migrated: number }> {
  const rows = await all<{ id: string; key_secret: string | null; webhook_secret: string | null }>(
    `SELECT id, key_secret, webhook_secret FROM payment_gateway_configs`,
  );
  let migrated = 0;
  await tx(async () => {
    for (const row of rows) {
      const needKey = row.key_secret && !isEncryptedSecret(row.key_secret);
      const needWebhook = row.webhook_secret && !isEncryptedSecret(row.webhook_secret);
      if (!needKey && !needWebhook) continue;
      const nextKey = needKey ? encryptSecret(row.key_secret!) : row.key_secret;
      const nextWebhook = needWebhook ? encryptSecret(row.webhook_secret!) : row.webhook_secret;
      await run(
        `UPDATE payment_gateway_configs SET key_secret = ?, webhook_secret = ?, updated_at = ? WHERE id = ?`,
        nextKey,
        nextWebhook,
        new Date().toISOString(),
        row.id,
      );
      migrated++;
    }
  });
  return { scanned: rows.length, migrated };
}

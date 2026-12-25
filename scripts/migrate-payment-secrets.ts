/**
 * Encrypt legacy plaintext payment gateway secrets (key_secret, webhook_secret) at rest.
 *
 *   bun run scripts/migrate-payment-secrets.ts
 *
 * Uses the server database adapter (ONEPOS_DB for SQLite or DB_DRIVER=postgres + DATABASE_URL).
 * Requires PAYMENT_SECRETS_ENCRYPTION_KEY (64 hex chars or 32-byte base64).
 * Idempotent: already encrypted rows are skipped. Never prints secret values.
 * Always take a verified backup before running on an existing database.
 */
import { closeDb, dbDriver, dbPath } from "../server/db";
import { migratePlaintextGatewaySecrets, resolveEncryptionKey } from "../server/lib/crypto";

async function main() {
  try {
    resolveEncryptionKey();
  } catch {
    console.error("PAYMENT_SECRETS_ENCRYPTION_KEY is not configured or invalid. No rows were changed.");
    process.exitCode = 1;
    return;
  }
  const result = await migratePlaintextGatewaySecrets();
  console.log(
    JSON.stringify({
      driver: dbDriver(),
      database: dbPath(),
      scanned: result.scanned,
      migrated: result.migrated,
      message: result.migrated ? "Legacy plaintext secrets were encrypted with AES-256-GCM." : "No plaintext secrets needed migration.",
    }),
  );
}

main()
  .catch((err) => {
    console.error("Secret migration failed:", err instanceof Error ? err.message : "unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await closeDb();
    } catch {}
  });

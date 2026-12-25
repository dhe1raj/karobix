-- KAROBIX refund remediation (SQLite).
-- Columns are added by server/schema.sql on new databases and by ensureColumn() in server/db/sqlite.ts on existing databases.
CREATE UNIQUE INDEX IF NOT EXISTS idx_refunds_tenant_idempotency ON refunds(tenant_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_refunds_payment_status ON refunds(payment_id, status);

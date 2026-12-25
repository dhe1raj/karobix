-- KAROBIX security & GST columns migration (SQLite)
-- Safe additive upgrades are also applied idempotently via ensureColumn() in server/db.ts.
CREATE UNIQUE INDEX IF NOT EXISTS idx_kitchen_tickets_number ON kitchen_tickets(tenant_id, ticket_number);

-- KAROBIX PostgreSQL Migration 0004: deterministic ordering columns used by shared queries.
-- SQLite tables have an implicit rowid. Queries that order by rowid are translated to `seq`.
-- order_items, order_status_history, kitchen_ticket_items, invoice_items and stock_movements
-- already have seq in migration 0001. Add it to the remaining tables that need it.

ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS seq BIGSERIAL;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS seq BIGSERIAL;

CREATE INDEX IF NOT EXISTS idx_audit_tenant_seq ON audit_logs(tenant_id, seq DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant_seq ON expenses(tenant_id, seq DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_created ON invoices(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_balances_tenant ON stock_balances(tenant_id);
CREATE INDEX IF NOT EXISTS idx_import_jobs_status ON import_jobs(tenant_id, status);

-- KAROBIX PostgreSQL Migration 0003: Storage metadata & query performance indexes
ALTER TABLE documents ADD COLUMN IF NOT EXISTS storage_provider TEXT NOT NULL DEFAULT 'local';
ALTER TABLE documents ADD COLUMN IF NOT EXISTS storage_bucket TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS storage_path TEXT;

CREATE INDEX IF NOT EXISTS idx_documents_branch ON documents(tenant_id, branch_id, created_at);
CREATE INDEX IF NOT EXISTS idx_refunds_tenant_branch ON refunds(tenant_id, branch_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_branch_date ON payments(tenant_id, branch_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

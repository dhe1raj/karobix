-- KAROBIX PostgreSQL Migration 0009: self-service password recovery tokens.
-- Additive only. Tokens are stored as SHA-256 hashes, expire quickly, and are single-use.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','USED','REVOKED','EXPIRED')),
  expires_at TEXT NOT NULL,
  requested_ip TEXT,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_reset_tokens(user_id, created_at);

-- Global user-level table: enable RLS with no permissive policy so public Data API roles are denied.
ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;

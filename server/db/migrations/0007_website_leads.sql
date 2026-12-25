-- KAROBIX PostgreSQL Migration 0007: public website enquiries and demo requests.
-- These are KAROBIX-internal leads, not tenant-owned rows. They are readable and writable
-- only through platform-administrator APIs. RLS denies direct anon/authenticated access.

CREATE TABLE IF NOT EXISTS website_leads (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  lead_type TEXT NOT NULL CHECK (lead_type IN ('ENQUIRY','DEMO_REQUEST')),
  name TEXT NOT NULL,
  business_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  business_type TEXT NOT NULL,
  branch_count INTEGER NOT NULL CHECK (branch_count >= 1 AND branch_count <= 500),
  message TEXT,
  preferred_date TEXT,
  preferred_time TEXT,
  source_page TEXT,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','CONTACTED','QUALIFIED','CLOSED','SPAM')),
  spam_score INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT,
  user_agent TEXT,
  dedupe_hash TEXT NOT NULL,
  idempotency_key TEXT,
  internal_notes TEXT,
  status_updated_by TEXT,
  status_updated_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_website_leads_idempotency ON website_leads(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_website_leads_created ON website_leads(created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_status ON website_leads(status, created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_type ON website_leads(lead_type, created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_dedupe ON website_leads(dedupe_hash, created_at);

ALTER TABLE website_leads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_admin_only_policy ON website_leads;
CREATE POLICY platform_admin_only_policy ON website_leads
  USING (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true')
  WITH CHECK (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true');

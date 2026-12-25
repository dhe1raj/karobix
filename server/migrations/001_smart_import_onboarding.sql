-- KAROBIX migration 001: Smart Import Centre, Document Centre, white-glove onboarding.
-- Idempotent: safe to run on an existing database. Money is stored in integer paise unless noted.

-- ============ DOCUMENT CENTRE ============
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT REFERENCES branches(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'upload',
  retention_until TEXT,
  uploaded_by TEXT,
  uploaded_by_name TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_tenant ON documents(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_documents_sha ON documents(tenant_id, sha256);

CREATE TABLE IF NOT EXISTS document_access_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id TEXT,
  user_name TEXT,
  action TEXT NOT NULL CHECK (action IN ('UPLOAD','VIEW','DOWNLOAD','UPDATE','DELETE','PURGE')),
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_document_access_doc ON document_access_logs(document_id, created_at);

-- ============ SMART IMPORT CENTRE ============
CREATE TABLE IF NOT EXISTS import_jobs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT REFERENCES branches(id),
  import_type TEXT NOT NULL,
  source_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'UPLOADED' CHECK (status IN ('UPLOADED','PROCESSING','NEEDS_REVIEW','PARTIALLY_APPROVED','APPROVED','FAILED','CANCELLED')),
  document_id TEXT REFERENCES documents(id),
  file_name TEXT,
  mime_type TEXT,
  engine TEXT,
  raw_text TEXT,
  error TEXT,
  summary_json TEXT NOT NULL DEFAULT '{}',
  target_id TEXT,
  created_by TEXT,
  created_by_name TEXT,
  approved_at TEXT,
  approved_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_import_jobs_tenant ON import_jobs(tenant_id, created_at);

CREATE TABLE IF NOT EXISTS import_rows (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES import_jobs(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL,
  row_number INTEGER NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}',
  confidence REAL NOT NULL DEFAULT 1,
  warnings_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','APPROVED','REJECTED','ERROR')),
  duplicate_of TEXT,
  target_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_import_rows_job ON import_rows(job_id, row_number);

-- ============ EMPLOYEE INVITATIONS ============
CREATE TABLE IF NOT EXISTS employee_invitations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  employee_id TEXT NOT NULL REFERENCES employees(id),
  email TEXT NOT NULL,
  role_id TEXT REFERENCES roles(id),
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','REVOKED','EXPIRED')),
  expires_at TEXT NOT NULL,
  invited_by TEXT,
  created_at TEXT NOT NULL,
  accepted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_invitations_tenant ON employee_invitations(tenant_id, employee_id);

-- ============ WHITE-GLOVE ONBOARDING ============
CREATE TABLE IF NOT EXISTS onboarding_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  tenant_id TEXT REFERENCES tenants(id),
  business_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  city TEXT,
  category TEXT NOT NULL DEFAULT 'restaurant',
  preferred_time TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','ASSIGNED','ACCESS_PENDING','IN_PROGRESS','READY_FOR_LAUNCH','LAUNCHED','CANCELLED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_onboarding_requests_user ON onboarding_requests(user_id);

CREATE TABLE IF NOT EXISTS onboarding_assignments (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES onboarding_requests(id),
  tenant_id TEXT,
  specialist_user_id TEXT NOT NULL REFERENCES users(id),
  specialist_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_OWNER_AUTHORISATION' CHECK (status IN ('PENDING_OWNER_AUTHORISATION','ACTIVE','EXPIRED','REVOKED','COMPLETED')),
  owner_authorised_by TEXT,
  authorised_at TEXT,
  access_expires_at TEXT,
  financial_access INTEGER NOT NULL DEFAULT 0,
  employee_access INTEGER NOT NULL DEFAULT 0,
  access_revoked_at TEXT,
  revoked_by TEXT,
  revoke_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_onboarding_assignments_specialist ON onboarding_assignments(specialist_user_id, status);
CREATE INDEX IF NOT EXISTS idx_onboarding_assignments_request ON onboarding_assignments(request_id);

CREATE TABLE IF NOT EXISTS onboarding_sessions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES onboarding_assignments(id),
  tenant_id TEXT,
  specialist_user_id TEXT NOT NULL REFERENCES users(id),
  purpose TEXT,
  started_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ended_at TEXT,
  ended_by TEXT,
  ip TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_onboarding_sessions_assignment ON onboarding_sessions(assignment_id, started_at);

CREATE TABLE IF NOT EXISTS onboarding_tasks (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES onboarding_requests(id),
  tenant_id TEXT,
  assignment_id TEXT,
  phase INTEGER NOT NULL,
  phase_title TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED','IN_PROGRESS','WAITING_FOR_OWNER','WAITING_FOR_SUPPORT','NEEDS_REVIEW','COMPLETED','BLOCKED')),
  owner_required INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  completed_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_onboarding_tasks_request ON onboarding_tasks(request_id, phase, sort_order);

CREATE TABLE IF NOT EXISTS onboarding_task_history (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES onboarding_tasks(id) ON DELETE CASCADE,
  tenant_id TEXT,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_onboarding_task_history_task ON onboarding_task_history(task_id, created_at);

CREATE TABLE IF NOT EXISTS onboarding_task_comments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES onboarding_tasks(id) ON DELETE CASCADE,
  tenant_id TEXT,
  author_type TEXT NOT NULL CHECK (author_type IN ('owner','specialist')),
  author_id TEXT,
  author_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_onboarding_comments_task ON onboarding_task_comments(task_id, created_at);

CREATE TABLE IF NOT EXISTS onboarding_documents (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES onboarding_requests(id),
  tenant_id TEXT,
  assignment_id TEXT,
  document_id TEXT REFERENCES documents(id),
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'reference',
  uploaded_by_role TEXT NOT NULL DEFAULT 'owner',
  uploaded_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS onboarding_approvals (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES onboarding_requests(id),
  tenant_id TEXT,
  assignment_id TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  requested_by TEXT,
  decided_by TEXT,
  decided_at TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS onboarding_feedback (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES onboarding_requests(id),
  tenant_id TEXT,
  assignment_id TEXT,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  submitted_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS onboarding_checklist (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES onboarding_requests(id),
  tenant_id TEXT,
  item_key TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_done INTEGER NOT NULL DEFAULT 0,
  done_by TEXT,
  done_at TEXT,
  evidence TEXT,
  UNIQUE (request_id, item_key)
);

-- ============ HELP CENTRE ============
CREATE TABLE IF NOT EXISTS help_articles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  roles_json TEXT NOT NULL DEFAULT '[]',
  context_keys_json TEXT NOT NULL DEFAULT '[]',
  body_md TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

-- KAROBIX SQLite migration 005: business operations platform.
-- Idempotent: safe to run on an existing database. New databases get these tables from server/schema.sql.
-- Columns added to existing tables (users, plans, subscriptions, website_leads) are applied automatically
-- by ensureColumn() in server/db/sqlite.ts on startup, because SQLite has no ADD COLUMN IF NOT EXISTS.

-- Short-lived, single-use MFA challenges issued after a correct password and cleared on verification.
CREATE TABLE IF NOT EXISTS mfa_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('platform','tenant','branch')),
  description TEXT
);

CREATE TABLE IF NOT EXISTS permissions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id),
  permission_id TEXT NOT NULL REFERENCES permissions(id),
  PRIMARY KEY (role_id, permission_id)
);

-- Membership of a user in a tenant.
CREATE TABLE IF NOT EXISTS tenant_users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','disabled')),
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_tenant_users_user ON tenant_users(user_id);

-- Role assignment. branch_id NULL means tenant-wide.
CREATE TABLE IF NOT EXISTS user_roles (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  role_id TEXT NOT NULL REFERENCES roles(id),
  branch_id TEXT REFERENCES branches(id),
  created_at TEXT NOT NULL
);
-- ============ KAROBIX BUSINESS OPERATIONS (platform administration, CRM, onboarding, billing, support, online ordering) ============
CREATE TABLE IF NOT EXISTS crm_lead_activities (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL REFERENCES website_leads(id),
  kind TEXT NOT NULL DEFAULT 'NOTE',
  summary TEXT NOT NULL,
  details TEXT,
  user_id TEXT,
  user_name TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_crm_lead_activities_lead ON crm_lead_activities(lead_id, created_at);

CREATE TABLE IF NOT EXISTS crm_lead_reminders (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL REFERENCES website_leads(id),
  assigned_to TEXT,
  assigned_to_name TEXT,
  due_at TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  created_by TEXT,
  created_by_name TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_crm_reminders_due ON crm_lead_reminders(status, due_at);
CREATE INDEX IF NOT EXISTS idx_crm_reminders_lead ON crm_lead_reminders(lead_id, due_at);

CREATE TABLE IF NOT EXISTS onboarding_cases (
  id TEXT PRIMARY KEY,
  case_number TEXT NOT NULL UNIQUE,
  lead_id TEXT,
  tenant_id TEXT,
  business_name TEXT NOT NULL,
  business_type TEXT,
  contact_name TEXT,
  owner_name TEXT,
  owner_email TEXT NOT NULL,
  phone TEXT,
  city TEXT,
  state TEXT,
  state_code TEXT,
  address_line1 TEXT,
  pincode TEXT,
  gstin TEXT,
  branch_count INTEGER NOT NULL DEFAULT 1,
  plan_code TEXT NOT NULL DEFAULT 'starter',
  interested_plan TEXT,
  status TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  assigned_to TEXT,
  assigned_to_name TEXT,
  created_by TEXT,
  created_by_name TEXT,
  activated_at TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_onboarding_cases_lead ON onboarding_cases(lead_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_status ON onboarding_cases(status, created_at);
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_tenant ON onboarding_cases(tenant_id);

CREATE TABLE IF NOT EXISTS onboarding_case_steps (
  case_id TEXT NOT NULL REFERENCES onboarding_cases(id),
  step_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  notes TEXT,
  detail_json TEXT NOT NULL DEFAULT '{}',
  updated_by TEXT,
  updated_by_name TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (case_id, step_key)
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  ticket_number TEXT NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  created_by TEXT,
  created_by_name TEXT,
  created_by_email TEXT,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'OTHER',
  priority TEXT NOT NULL DEFAULT 'MEDIUM',
  status TEXT NOT NULL DEFAULT 'OPEN',
  assigned_to TEXT,
  assigned_to_name TEXT,
  resolution_summary TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT,
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_tenant ON support_tickets(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status, priority, created_at);

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES support_tickets(id),
  tenant_id TEXT NOT NULL,
  author_user_id TEXT,
  author_name TEXT,
  author_type TEXT NOT NULL,
  body TEXT NOT NULL,
  is_internal INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_ticket_messages(ticket_id, created_at);

CREATE TABLE IF NOT EXISTS saas_invoices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  subscription_id TEXT,
  invoice_number TEXT NOT NULL UNIQUE,
  plan_code TEXT NOT NULL,
  billing_period TEXT NOT NULL DEFAULT 'monthly',
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  subtotal_paise INTEGER NOT NULL DEFAULT 0,
  discount_paise INTEGER NOT NULL DEFAULT 0,
  tax_paise INTEGER NOT NULL DEFAULT 0,
  total_paise INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ISSUED',
  due_at TEXT,
  issued_at TEXT NOT NULL,
  paid_at TEXT,
  notes TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_saas_invoices_tenant ON saas_invoices(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_saas_invoices_status ON saas_invoices(status, due_at);

CREATE TABLE IF NOT EXISTS saas_payments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  saas_invoice_id TEXT NOT NULL REFERENCES saas_invoices(id),
  amount_paise INTEGER NOT NULL,
  method TEXT NOT NULL,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'SUCCESS',
  failure_reason TEXT,
  received_at TEXT,
  recorded_by TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_saas_payments_invoice ON saas_payments(saas_invoice_id, created_at);

CREATE TABLE IF NOT EXISTS saas_subscription_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  subscription_id TEXT,
  event_type TEXT NOT NULL,
  from_plan TEXT,
  to_plan TEXT,
  billing_period TEXT,
  amount_paise INTEGER,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  actor_user_id TEXT,
  actor_name TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_saas_events_tenant ON saas_subscription_events(tenant_id, created_at);

CREATE TABLE IF NOT EXISTS online_channels (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  channel TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NOT_CONNECTED',
  external_account_id TEXT,
  settings_json TEXT NOT NULL DEFAULT '{}',
  connected_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, channel)
);

CREATE TABLE IF NOT EXISTS direct_ordering_settings (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
  enabled INTEGER NOT NULL DEFAULT 0,
  accept_orders INTEGER NOT NULL DEFAULT 1,
  delivery_enabled INTEGER NOT NULL DEFAULT 1,
  pickup_enabled INTEGER NOT NULL DEFAULT 1,
  delivery_fee_paise INTEGER NOT NULL DEFAULT 0,
  min_order_paise INTEGER NOT NULL DEFAULT 0,
  prep_minutes INTEGER NOT NULL DEFAULT 30,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS online_outlet_mappings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  channel_id TEXT NOT NULL REFERENCES online_channels(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  external_outlet_id TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (channel_id, external_outlet_id),
  UNIQUE (channel_id, branch_id)
);
CREATE INDEX IF NOT EXISTS idx_online_outlet_tenant ON online_outlet_mappings(tenant_id, channel_id);

CREATE TABLE IF NOT EXISTS online_menu_items (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  channel_id TEXT NOT NULL REFERENCES online_channels(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  variant_id TEXT,
  external_item_id TEXT,
  external_name TEXT,
  channel_price_paise INTEGER,
  is_available INTEGER NOT NULL DEFAULT 1,
  addons_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_online_menu_channel ON online_menu_items(channel_id, product_id);
CREATE INDEX IF NOT EXISTS idx_online_menu_external ON online_menu_items(channel_id, external_item_id);

CREATE TABLE IF NOT EXISTS online_orders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  external_order_id TEXT NOT NULL,
  order_id TEXT,
  order_number TEXT,
  public_token TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_ACCEPTANCE',
  payment_status TEXT NOT NULL DEFAULT 'PENDING',
  payment_method TEXT,
  kot_status TEXT NOT NULL DEFAULT 'NEW',
  order_type TEXT NOT NULL DEFAULT 'DELIVERY',
  customer_name TEXT,
  customer_phone TEXT,
  delivery_address TEXT,
  customer_instructions TEXT,
  items_json TEXT NOT NULL DEFAULT '[]',
  subtotal_paise INTEGER NOT NULL DEFAULT 0,
  tax_paise INTEGER NOT NULL DEFAULT 0,
  delivery_fee_paise INTEGER NOT NULL DEFAULT 0,
  discount_paise INTEGER NOT NULL DEFAULT 0,
  total_paise INTEGER NOT NULL DEFAULT 0,
  settlement_status TEXT NOT NULL DEFAULT 'PENDING',
  settlement_reference TEXT,
  settlement_amount_paise INTEGER,
  settled_at TEXT,
  cancel_reason TEXT,
  failure_reason TEXT,
  accepted_at TEXT,
  ready_at TEXT,
  completed_at TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, channel, external_order_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_online_orders_token ON online_orders(public_token);
CREATE INDEX IF NOT EXISTS idx_online_orders_status ON online_orders(tenant_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_online_orders_order ON online_orders(order_id);

CREATE TABLE IF NOT EXISTS online_order_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  channel TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'RECEIVED',
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  online_order_id TEXT,
  received_at TEXT NOT NULL,
  processed_at TEXT,
  UNIQUE (channel, event_id)
);
CREATE INDEX IF NOT EXISTS idx_online_events_status ON online_order_events(status, received_at);

CREATE TABLE IF NOT EXISTS channel_settlements (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  gross_paise INTEGER NOT NULL DEFAULT 0,
  commission_paise INTEGER NOT NULL DEFAULT 0,
  net_paise INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'EXPECTED',
  reference TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_channel_settlements_tenant ON channel_settlements(tenant_id, channel, period_start);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

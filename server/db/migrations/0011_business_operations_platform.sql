-- KAROBIX PostgreSQL Migration 0011: business operations platform.
-- Additive only: platform staff roles and MFA, CRM pipeline, guided onboarding cases,
-- SaaS subscriptions/invoices, support tickets and unified online ordering.
-- Existing restaurant data, POS, kitchen, auth and demo tables are untouched.

-- ============ USERS: PLATFORM STAFF ROLES AND MFA ============
ALTER TABLE users ADD COLUMN IF NOT EXISTS platform_role TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enabled SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_secret TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_pending_secret TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enabled_at TEXT;

CREATE TABLE IF NOT EXISTS mfa_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
ALTER TABLE mfa_challenges ENABLE ROW LEVEL SECURITY;

-- ============ PLANS AND SUBSCRIPTIONS ============
ALTER TABLE plans ADD COLUMN IF NOT EXISTS yearly_price_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS trial_days INTEGER NOT NULL DEFAULT 14;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS is_active SMALLINT NOT NULL DEFAULT 1;

ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS billing_period TEXT NOT NULL DEFAULT 'monthly';
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS trial_ends_at TEXT;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS cancelled_at TEXT;

-- ============ CRM LEAD PIPELINE ============
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS crm_stage TEXT NOT NULL DEFAULT 'NEW';
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS lead_source TEXT;
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS location TEXT;
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS interested_plan TEXT;
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS assigned_to TEXT;
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS next_follow_up_at TEXT;
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS converted_tenant_id TEXT;
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS converted_at TEXT;
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE website_leads ADD COLUMN IF NOT EXISTS created_by_name TEXT;
CREATE INDEX IF NOT EXISTS idx_website_leads_stage ON website_leads(crm_stage, created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_assigned ON website_leads(assigned_to, next_follow_up_at);

CREATE TABLE IF NOT EXISTS crm_lead_activities (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL REFERENCES website_leads(id),
  kind TEXT NOT NULL DEFAULT 'NOTE',
  summary TEXT NOT NULL,
  details TEXT,
  user_id TEXT,
  user_name TEXT,
  created_at TEXT NOT NULL,
  seq BIGSERIAL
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

-- ============ GUIDED ONBOARDING CASES ============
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

-- ============ CUSTOMER SUPPORT ============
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
  is_internal SMALLINT NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  seq BIGSERIAL
);
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_ticket_messages(ticket_id, created_at);

-- ============ SAAS BILLING ============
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

-- ============ ONLINE ORDERING CHANNELS ============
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
  enabled SMALLINT NOT NULL DEFAULT 0,
  accept_orders SMALLINT NOT NULL DEFAULT 1,
  delivery_enabled SMALLINT NOT NULL DEFAULT 1,
  pickup_enabled SMALLINT NOT NULL DEFAULT 1,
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
  is_active SMALLINT NOT NULL DEFAULT 1,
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
  is_available SMALLINT NOT NULL DEFAULT 1,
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

-- ============ ROW LEVEL SECURITY ============
DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'support_tickets','support_ticket_messages','saas_invoices','saas_payments','saas_subscription_events',
    'online_channels','direct_ordering_settings','online_outlet_mappings','online_menu_items','online_orders','channel_settlements'
  ];
  platform_tables TEXT[] := ARRAY[
    'crm_lead_activities','crm_lead_reminders','onboarding_cases','onboarding_case_steps','online_order_events','platform_settings'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I
         USING (
           COALESCE(current_setting(''app.is_platform_admin'', true), '''') = ''true''
           OR tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')
         )
         WITH CHECK (
           COALESCE(current_setting(''app.is_platform_admin'', true), '''') = ''true''
           OR tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')
         );',
      tbl
    );
  END LOOP;
  FOREACH tbl IN ARRAY platform_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS platform_admin_only_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY platform_admin_only_policy ON %I
         USING (COALESCE(current_setting(''app.is_platform_admin'', true), '''') = ''true'')
         WITH CHECK (COALESCE(current_setting(''app.is_platform_admin'', true), '''') = ''true'');',
      tbl
    );
  END LOOP;
END $$;

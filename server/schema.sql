-- KAROBIX relational schema (SQLite)
-- Table and column identifiers are unchanged from the previous name for compatibility.
-- All money is stored as INTEGER minor units (paise). Rates are basis points (500 = 5.00%).
-- All business rows carry tenant_id. UUID text primary keys.

PRAGMA foreign_keys = ON;

-- ============ ORGANISATION ============
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_paise INTEGER NOT NULL DEFAULT 0,
  billing_period TEXT NOT NULL DEFAULT 'monthly',
  yearly_price_paise INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  trial_days INTEGER NOT NULL DEFAULT 14,
  is_active INTEGER NOT NULL DEFAULT 1,
  max_branches INTEGER NOT NULL DEFAULT 1,
  max_employees INTEGER NOT NULL DEFAULT 10,
  features_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','trial')),
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS business_profiles (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL UNIQUE REFERENCES tenants(id),
  legal_name TEXT NOT NULL,
  trade_name TEXT NOT NULL,
  gstin TEXT,
  pan TEXT,
  category TEXT NOT NULL DEFAULT 'restaurant',
  currency TEXT NOT NULL DEFAULT 'INR',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  country TEXT NOT NULL DEFAULT 'India',
  state_code TEXT,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  phone TEXT,
  email TEXT,
  invoice_prefix TEXT NOT NULL DEFAULT 'INV',
  invoice_next_seq INTEGER NOT NULL DEFAULT 1,
  tax_inclusive INTEGER NOT NULL DEFAULT 0,
  service_charge_enabled INTEGER NOT NULL DEFAULT 0,
  service_charge_bps INTEGER NOT NULL DEFAULT 0,
  loyalty_enabled INTEGER NOT NULL DEFAULT 0,
  loyalty_points_per_100_paise INTEGER NOT NULL DEFAULT 0,
  loyalty_point_value_paise INTEGER NOT NULL DEFAULT 0,
  payment_methods_json TEXT NOT NULL DEFAULT '["CASH","UPI","CARD"]',
  service_modes_json TEXT NOT NULL DEFAULT '["TABLE","COUNTER"]',
  pos_preferences_json TEXT NOT NULL DEFAULT '{}',
  onboarding_complete INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address TEXT,
  city TEXT,
  phone TEXT,
  gstin TEXT,
  state_code TEXT,
  open_time TEXT NOT NULL DEFAULT '10:00',
  close_time TEXT NOT NULL DEFAULT '23:00',
  invoice_prefix TEXT,
  invoice_next_seq INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, code)
);
CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches(tenant_id);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  device_type TEXT NOT NULL DEFAULT 'POS',
  code TEXT NOT NULL,
  last_seen_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  plan_id TEXT NOT NULL REFERENCES plans(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','trialing','past_due','cancelled')),
  billing_period TEXT NOT NULL DEFAULT 'monthly',
  started_at TEXT NOT NULL,
  trial_ends_at TEXT,
  renews_at TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL
);

-- ============ USERS & ACCESS ============
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT NOT NULL,
  is_platform_admin INTEGER NOT NULL DEFAULT 0,
  platform_role TEXT,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  mfa_secret TEXT,
  mfa_pending_secret TEXT,
  mfa_enabled_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL
);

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
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id, tenant_id);

CREATE TABLE IF NOT EXISTS employees (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  user_id TEXT REFERENCES users(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  salary_paise INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, code)
);
CREATE INDEX IF NOT EXISTS idx_employees_tenant ON employees(tenant_id, branch_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  tenant_id TEXT REFERENCES tenants(id),
  token_hash TEXT NOT NULL UNIQUE,
  user_role_id TEXT,
  active_branch_id TEXT,
  ip TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_history (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  tenant_id TEXT,
  email TEXT,
  ip TEXT,
  success INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  created_at TEXT NOT NULL
);

-- ============ MENU ============
CREATE TABLE IF NOT EXISTS kitchen_stations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT REFERENCES branches(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_categories_tenant ON categories(tenant_id);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT REFERENCES branches(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  station_id TEXT REFERENCES kitchen_stations(id),
  name TEXT NOT NULL,
  sku TEXT,
  hsn TEXT,
  description TEXT,
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
  tax_rate_bps INTEGER NOT NULL DEFAULT 500,
  is_veg INTEGER NOT NULL DEFAULT 1,
  is_available INTEGER NOT NULL DEFAULT 1,
  image_url TEXT,
  color TEXT NOT NULL DEFAULT '#0f766e',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_tenant ON products(tenant_id, category_id);

CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
  is_default INTEGER NOT NULL DEFAULT 0,
  is_available INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS product_modifiers (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  group_name TEXT NOT NULL DEFAULT 'Add-ons',
  name TEXT NOT NULL,
  price_paise INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS product_station_mappings (
  product_id TEXT NOT NULL REFERENCES products(id),
  station_id TEXT NOT NULL REFERENCES kitchen_stations(id),
  PRIMARY KEY (product_id, station_id)
);

CREATE TABLE IF NOT EXISTS menu_price_history (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  old_price_paise INTEGER,
  new_price_paise INTEGER NOT NULL,
  changed_by TEXT,
  created_at TEXT NOT NULL
);

-- ============ RESTAURANT FLOOR ============
CREATE TABLE IF NOT EXISTS dining_areas (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tables (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  area_id TEXT REFERENCES dining_areas(id),
  table_number TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 4,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, branch_id, table_number)
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  table_id TEXT REFERENCES tables(id),
  customer_name TEXT NOT NULL,
  phone TEXT,
  party_size INTEGER NOT NULL DEFAULT 2,
  reserved_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED','SEATED','CANCELLED','COMPLETED')),
  notes TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);

-- ============ ORDERS & KITCHEN ============
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  order_number TEXT NOT NULL,
  table_id TEXT REFERENCES tables(id),
  waiter_id TEXT REFERENCES employees(id),
  waiter_name TEXT,
  customer_id TEXT,
  order_type TEXT NOT NULL DEFAULT 'DINE_IN' CHECK (order_type IN ('DINE_IN','TAKEAWAY','DELIVERY')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','BILL_REQUESTED','COMPLETED','CANCELLED')),
  guest_count INTEGER,
  notes TEXT,
  subtotal_paise INTEGER NOT NULL DEFAULT 0,
  discount_paise INTEGER NOT NULL DEFAULT 0,
  tax_paise INTEGER NOT NULL DEFAULT 0,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  tax_inclusive INTEGER NOT NULL DEFAULT 0,
  service_charge_paise INTEGER NOT NULL DEFAULT 0,
  total_paise INTEGER NOT NULL DEFAULT 0,
  round_count INTEGER NOT NULL DEFAULT 0,
  client_uuid TEXT,
  source TEXT NOT NULL DEFAULT 'WAITER',
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  bill_requested_at TEXT,
  closed_at TEXT,
  UNIQUE (tenant_id, client_uuid),
  UNIQUE (tenant_id, order_number)
);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_branch ON orders(tenant_id, branch_id, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_table ON orders(table_id, status);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  tenant_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  product_id TEXT REFERENCES products(id),
  product_name TEXT NOT NULL,
  variant_id TEXT,
  variant_name TEXT,
  station_id TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_paise INTEGER NOT NULL,
  modifiers_json TEXT NOT NULL DEFAULT '[]',
  modifier_total_paise INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  tax_rate_bps INTEGER NOT NULL DEFAULT 0,
  tax_paise INTEGER NOT NULL DEFAULT 0,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  line_total_paise INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','PREPARING','READY','SERVED','CANCELLED')),
  round_no INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS order_status_history (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  status TEXT NOT NULL,
  note TEXT,
  changed_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kitchen_tickets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  station_id TEXT REFERENCES kitchen_stations(id),
  station_name TEXT,
  ticket_number TEXT NOT NULL,
  kot_no INTEGER NOT NULL DEFAULT 1,
  round_no INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','ACCEPTED','PREPARING','READY','SERVED','CANCELLED')),
  ticket_type TEXT NOT NULL DEFAULT 'NEW' CHECK (ticket_type IN ('NEW','ADDITION','MODIFICATION')),
  notes TEXT,
  created_at TEXT NOT NULL,
  accepted_at TEXT,
  ready_at TEXT,
  served_at TEXT,
  UNIQUE (tenant_id, ticket_number)
);
CREATE INDEX IF NOT EXISTS idx_kot_tenant_branch ON kitchen_tickets(tenant_id, branch_id, status);

CREATE TABLE IF NOT EXISTS kitchen_ticket_items (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES kitchen_tickets(id),
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  name TEXT NOT NULL,
  variant_name TEXT,
  quantity INTEGER NOT NULL,
  notes TEXT,
  modifiers_json TEXT NOT NULL DEFAULT '[]'
);

-- ============ BILLING ============
CREATE TABLE IF NOT EXISTS tax_components (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  rate_bps INTEGER NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  invoice_number TEXT NOT NULL,
  order_id TEXT REFERENCES orders(id),
  customer_id TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','FINALIZED','PARTIALLY_PAID','PAID','CANCELLED')),
  subtotal_paise INTEGER NOT NULL DEFAULT 0,
  discount_paise INTEGER NOT NULL DEFAULT 0,
  tax_paise INTEGER NOT NULL DEFAULT 0,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  tax_inclusive INTEGER NOT NULL DEFAULT 0,
  service_charge_paise INTEGER NOT NULL DEFAULT 0,
  round_off_paise INTEGER NOT NULL DEFAULT 0,
  total_paise INTEGER NOT NULL DEFAULT 0,
  paid_paise INTEGER NOT NULL DEFAULT 0,
  refunded_paise INTEGER NOT NULL DEFAULT 0,
  stock_deducted INTEGER NOT NULL DEFAULT 0,
  loyalty_applied INTEGER NOT NULL DEFAULT 0,
  discount_reason TEXT,
  notes TEXT,
  created_by TEXT,
  finalized_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, invoice_number)
);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_branch ON invoices(tenant_id, branch_id, created_at);

CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  product_id TEXT,
  name TEXT NOT NULL,
  hsn TEXT,
  quantity INTEGER NOT NULL,
  unit_price_paise INTEGER NOT NULL,
  modifier_total_paise INTEGER NOT NULL DEFAULT 0,
  discount_paise INTEGER NOT NULL DEFAULT 0,
  tax_rate_bps INTEGER NOT NULL DEFAULT 0,
  tax_paise INTEGER NOT NULL DEFAULT 0,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  line_total_paise INTEGER NOT NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS discounts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL,
  order_id TEXT,
  invoice_id TEXT,
  type TEXT NOT NULL CHECK (type IN ('PERCENT','FLAT')),
  value INTEGER NOT NULL,
  amount_paise INTEGER NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  requested_by TEXT,
  approved_by TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS credit_notes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  note_number TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  reason TEXT,
  kind TEXT NOT NULL DEFAULT 'REFUND' CHECK (kind IN ('REFUND','CANCELLATION')),
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, note_number)
);

-- ============ PAYMENTS ============
CREATE TABLE IF NOT EXISTS payment_gateway_configs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  provider TEXT NOT NULL CHECK (provider IN ('RAZORPAY','CASHFREE','PAYU')),
  mode TEXT NOT NULL DEFAULT 'SANDBOX' CHECK (mode IN ('SANDBOX','LIVE')),
  key_id TEXT,
  key_secret TEXT,
  webhook_secret TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, provider)
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  order_id TEXT,
  payment_number TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('CASH','UPI','CARD','OTHER')),
  provider TEXT NOT NULL DEFAULT 'CASH',
  mode TEXT NOT NULL DEFAULT 'SANDBOX' CHECK (mode IN ('SANDBOX','LIVE','COUNTER')),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SUCCESS','FAILED','REFUNDED','PARTIALLY_REFUNDED')),
  reference TEXT,
  gateway_order_id TEXT,
  gateway_payment_id TEXT,
  gateway_signature TEXT,
  idempotency_key TEXT,
  failure_reason TEXT,
  collected_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);

CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments(id),
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  request_json TEXT,
  response_json TEXT,
  error TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL,
  payment_id TEXT NOT NULL REFERENCES payments(id),
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  refund_number TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PROCESSED','FAILED','REJECTED')),
  mode TEXT NOT NULL DEFAULT 'SANDBOX',
  reference TEXT,
  approved_by TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  processed_at TEXT,
  idempotency_key TEXT,
  failure_reason TEXT,
  UNIQUE (tenant_id, refund_number)
);

CREATE TABLE IF NOT EXISTS payment_reconciliations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT,
  provider TEXT NOT NULL,
  settlement_ref TEXT,
  period_start TEXT,
  period_end TEXT,
  system_amount_paise INTEGER NOT NULL DEFAULT 0,
  settled_amount_paise INTEGER NOT NULL DEFAULT 0,
  transaction_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'MATCHED' CHECK (status IN ('MATCHED','MISMATCH','PENDING')),
  notes TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT,
  payload_json TEXT NOT NULL,
  signature_valid INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED','PROCESSED','IGNORED','FAILED')),
  error TEXT,
  processed_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (provider, event_id)
);

-- ============ INVENTORY ============
CREATE TABLE IF NOT EXISTS ingredients (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  sku TEXT,
  unit TEXT NOT NULL CHECK (unit IN ('g','ml','pcs')),
  cost_per_unit_paise REAL NOT NULL DEFAULT 0,
  reorder_level REAL NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ingredients_tenant ON ingredients(tenant_id);

CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  yield_qty INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (product_id)
);

CREATE TABLE IF NOT EXISTS recipe_items (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  quantity REAL NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS stock_balances (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  quantity REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE (branch_id, ingredient_id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('OPENING','PURCHASE','SALE_DEDUCTION','REVERSAL','ADJUSTMENT','WASTAGE','TRANSFER_IN','TRANSFER_OUT')),
  quantity_delta REAL NOT NULL,
  balance_after REAL NOT NULL,
  unit_cost_paise REAL NOT NULL DEFAULT 0,
  reason TEXT,
  reference_type TEXT,
  reference_id TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant ON stock_movements(tenant_id, branch_id, created_at);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  gstin TEXT,
  address TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  po_number TEXT NOT NULL,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ORDERED','PARTIALLY_RECEIVED','RECEIVED','CANCELLED')),
  total_paise INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  expected_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, po_number)
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id TEXT PRIMARY KEY,
  purchase_order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  quantity REAL NOT NULL CHECK (quantity > 0),
  unit_cost_paise REAL NOT NULL DEFAULT 0,
  received_qty REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  purchase_order_id TEXT REFERENCES purchase_orders(id),
  grn_number TEXT NOT NULL,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  total_paise INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  received_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, grn_number)
);

CREATE TABLE IF NOT EXISTS goods_receipt_items (
  id TEXT PRIMARY KEY,
  goods_receipt_id TEXT NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  quantity REAL NOT NULL,
  unit_cost_paise REAL NOT NULL DEFAULT 0
);

-- ============ CUSTOMERS ============
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  birthday TEXT,
  tags TEXT,
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  total_spend_paise INTEGER NOT NULL DEFAULT 0,
  visit_count INTEGER NOT NULL DEFAULT 0,
  last_visit_at TEXT,
  marketing_consent INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, phone)
);
CREATE INDEX IF NOT EXISTS idx_customers_tenant ON customers(tenant_id);

CREATE TABLE IF NOT EXISTS customer_visits (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  branch_id TEXT NOT NULL,
  order_id TEXT,
  invoice_id TEXT,
  spend_paise INTEGER NOT NULL DEFAULT 0,
  visited_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS loyalty_transactions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  invoice_id TEXT,
  points_delta INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('EARN','REDEEM','ADJUST')),
  note TEXT,
  created_at TEXT NOT NULL
);

-- ============ OPERATIONS ============
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  category TEXT NOT NULL,
  description TEXT,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  payment_method TEXT NOT NULL DEFAULT 'CASH',
  vendor TEXT,
  paid_at TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  work_date TEXT NOT NULL,
  check_in TEXT,
  check_out TEXT,
  status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (status IN ('PRESENT','ABSENT','HALF_DAY','LEAVE')),
  notes TEXT,
  UNIQUE (employee_id, work_date)
);

CREATE TABLE IF NOT EXISTS shifts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT NOT NULL,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  shift_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  notes TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  branch_id TEXT,
  title TEXT NOT NULL,
  body TEXT,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info','success','warning','error')),
  entity_type TEXT,
  entity_id TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant ON notifications(tenant_id, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  branch_id TEXT,
  user_id TEXT,
  user_name TEXT,
  event_type TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  correlation_id TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_tenant ON audit_logs(tenant_id, created_at);

CREATE TABLE IF NOT EXISTS business_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  branch_id TEXT,
  event_type TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}',
  correlation_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_business_events_tenant ON business_events(tenant_id, created_at);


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
  storage_provider TEXT NOT NULL DEFAULT 'local',
  storage_bucket TEXT,
  storage_path TEXT,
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
  invite_kind TEXT NOT NULL DEFAULT 'STAFF',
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

-- ============ PASSWORD RESET TOKENS ============
-- Single-use, short-lived, stored hashed. Global (user-level) table; never tenant-readable.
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

-- ============ PUBLIC WEBSITE LEADS ============
-- Tenant-independent enquiries and demo requests. Accessed only through
-- platform-administrator APIs; never exposed by a public read endpoint.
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
  crm_stage TEXT NOT NULL DEFAULT 'NEW',
  lead_source TEXT,
  location TEXT,
  interested_plan TEXT,
  assigned_to TEXT,
  next_follow_up_at TEXT,
  converted_tenant_id TEXT,
  converted_at TEXT,
  created_by TEXT,
  created_by_name TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_website_leads_idempotency ON website_leads(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_website_leads_created ON website_leads(created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_status ON website_leads(status, created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_type ON website_leads(lead_type, created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_dedupe ON website_leads(dedupe_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_stage ON website_leads(crm_stage, created_at);
CREATE INDEX IF NOT EXISTS idx_website_leads_assigned ON website_leads(assigned_to, next_follow_up_at);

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

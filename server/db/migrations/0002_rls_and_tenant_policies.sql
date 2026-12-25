-- KAROBIX PostgreSQL Migration 0002: Row-Level Security (RLS) Defense-in-Depth
-- IMPORTANT:
-- 1. Supabase privileged roles (postgres / service_role) bypass RLS unless a restricted app role is used.
-- 2. Therefore, application-layer tenant_id + branch_id authorization checks remain MANDATORY.
-- 3. RLS protects against accidental direct PostgREST / anon / authenticated exposure and reinforces tenant isolation
--    when app.tenant_id / app.is_platform_admin are set in transaction context.

DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'business_profiles','branches','devices','subscriptions','tenant_users','user_roles','employees',
    'kitchen_stations','categories','products','menu_price_history','dining_areas','tables','reservations',
    'orders','order_items','kitchen_tickets','tax_components','invoices','discounts','credit_notes',
    'payment_gateway_configs','payments','refunds','payment_reconciliations','ingredients','recipes',
    'stock_balances','stock_movements','suppliers','purchase_orders','goods_receipts','customers',
    'customer_visits','loyalty_transactions','expenses','attendance','shifts','notifications',
    'business_events','documents','document_access_logs','import_jobs','import_rows','employee_invitations'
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
END $$;

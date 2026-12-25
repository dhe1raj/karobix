-- KAROBIX PostgreSQL Migration 0005: complete RLS coverage (defence in depth).
-- The Bun + Hono backend connects as the database owner / service role, which bypasses RLS.
-- Server-side tenant and branch authorisation checks remain mandatory and are never replaced by RLS.
-- These policies protect the public Data API (anon / authenticated Supabase roles) from reading
-- tenant tables directly. KAROBIX does not use Supabase Auth, so app.tenant_id is never set by
-- an untrusted browser. A future restricted database role can set it per transaction:
--   SET LOCAL app.tenant_id = '<tenant>'; SET LOCAL app.is_platform_admin = 'true';

-- 1. Enable RLS and add a tenant policy on every table that has a tenant_id column
--    and does not already have a tenant_isolation_policy (idempotent).
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT c.table_name
      FROM information_schema.columns c
      JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
     WHERE c.table_schema = 'public'
       AND c.column_name = 'tenant_id'
       AND t.table_type = 'BASE TABLE'
  LOOP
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

-- 2. Child tables without tenant_id inherit isolation through their parent row.
ALTER TABLE document_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE kitchen_ticket_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipe_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE goods_receipt_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON document_access_logs;
CREATE POLICY tenant_isolation_policy ON document_access_logs
  USING (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

DROP POLICY IF EXISTS tenant_isolation_policy ON order_status_history;
CREATE POLICY tenant_isolation_policy ON order_status_history
  USING (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM orders o WHERE o.id = order_status_history.order_id AND o.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')))
  WITH CHECK (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM orders o WHERE o.id = order_status_history.order_id AND o.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')));

DROP POLICY IF EXISTS tenant_isolation_policy ON kitchen_ticket_items;
CREATE POLICY tenant_isolation_policy ON kitchen_ticket_items
  USING (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM kitchen_tickets kt WHERE kt.id = kitchen_ticket_items.ticket_id AND kt.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')))
  WITH CHECK (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM kitchen_tickets kt WHERE kt.id = kitchen_ticket_items.ticket_id AND kt.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')));

DROP POLICY IF EXISTS tenant_isolation_policy ON payment_attempts;
CREATE POLICY tenant_isolation_policy ON payment_attempts
  USING (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM payments p WHERE p.id = payment_attempts.payment_id AND p.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')))
  WITH CHECK (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM payments p WHERE p.id = payment_attempts.payment_id AND p.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')));

DROP POLICY IF EXISTS tenant_isolation_policy ON recipe_items;
CREATE POLICY tenant_isolation_policy ON recipe_items
  USING (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM recipes r WHERE r.id = recipe_items.recipe_id AND r.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')))
  WITH CHECK (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM recipes r WHERE r.id = recipe_items.recipe_id AND r.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')));

DROP POLICY IF EXISTS tenant_isolation_policy ON purchase_order_items;
CREATE POLICY tenant_isolation_policy ON purchase_order_items
  USING (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM purchase_orders po WHERE po.id = purchase_order_items.purchase_order_id AND po.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')))
  WITH CHECK (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM purchase_orders po WHERE po.id = purchase_order_items.purchase_order_id AND po.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')));

DROP POLICY IF EXISTS tenant_isolation_policy ON goods_receipt_items;
CREATE POLICY tenant_isolation_policy ON goods_receipt_items
  USING (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM goods_receipts gr WHERE gr.id = goods_receipt_items.goods_receipt_id AND gr.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')))
  WITH CHECK (COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' OR EXISTS (SELECT 1 FROM goods_receipts gr WHERE gr.id = goods_receipt_items.goods_receipt_id AND gr.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')));

-- 3. Remaining global tables (users, sessions, plans, roles, webhook_events, etc.) have no tenant_id.
--    Enable RLS with no permissive policy so anon/authenticated API roles are denied by default.
--    The backend owner/service role still has full access.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT t.table_name
      FROM information_schema.tables t
     WHERE t.table_schema = 'public'
       AND t.table_type = 'BASE TABLE'
       AND t.table_name <> 'schema_migrations'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

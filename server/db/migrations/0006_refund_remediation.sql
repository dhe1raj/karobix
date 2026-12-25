-- KAROBIX PostgreSQL Migration 0006: partial refund remediation.
-- Adds refund request idempotency, failure tracking and a database guard against over-refunding.
-- Additive only: existing refund and payment rows are not changed.

ALTER TABLE refunds ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE refunds ADD COLUMN IF NOT EXISTS failure_reason TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_refunds_tenant_idempotency ON refunds(tenant_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_refunds_payment_status ON refunds(payment_id, status);

CREATE OR REPLACE FUNCTION karobix_refund_guard() RETURNS trigger AS $$
DECLARE
  pay_amount BIGINT;
  pay_tenant TEXT;
  inv_tenant TEXT;
  reserved BIGINT;
BEGIN
  SELECT amount_paise, tenant_id INTO pay_amount, pay_tenant FROM payments WHERE id = NEW.payment_id;
  IF pay_amount IS NULL THEN
    RAISE EXCEPTION 'Refund payment does not exist' USING ERRCODE = '23503';
  END IF;
  IF pay_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Refund tenant does not match payment tenant' USING ERRCODE = '23514';
  END IF;
  SELECT tenant_id INTO inv_tenant FROM invoices WHERE id = NEW.invoice_id;
  IF inv_tenant IS NULL OR inv_tenant <> NEW.tenant_id OR inv_tenant <> pay_tenant THEN
    RAISE EXCEPTION 'Refund invoice does not match refund tenant' USING ERRCODE = '23514';
  END IF;
  IF NEW.amount_paise <= 0 THEN
    RAISE EXCEPTION 'Refund amount must be greater than zero' USING ERRCODE = '23514';
  END IF;
  IF NEW.status IN ('PENDING','PROCESSED') THEN
    SELECT COALESCE(SUM(amount_paise), 0) INTO reserved
      FROM refunds
     WHERE payment_id = NEW.payment_id
       AND status IN ('PENDING','PROCESSED')
       AND id <> NEW.id;
    IF reserved + NEW.amount_paise > pay_amount THEN
      RAISE EXCEPTION 'Refund total exceeds the original payment amount' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS karobix_refund_guard_trg ON refunds;
CREATE TRIGGER karobix_refund_guard_trg
  BEFORE INSERT OR UPDATE OF amount_paise, status, payment_id, invoice_id, tenant_id ON refunds
  FOR EACH ROW EXECUTE FUNCTION karobix_refund_guard();

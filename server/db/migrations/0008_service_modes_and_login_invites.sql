-- KAROBIX PostgreSQL Migration 0008: service modes, owner invitations and invite role capture.
-- Additive only: existing tenants default to waiter/table + counter service.
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS service_modes_json TEXT NOT NULL DEFAULT '["TABLE","COUNTER"]';

-- Invitations were previously always recorded as the waiter role by the staff invite endpoint.
-- Keep the invited role explicit so each staff member receives the role chosen by the owner.
ALTER TABLE employee_invitations ADD COLUMN IF NOT EXISTS invite_kind TEXT NOT NULL DEFAULT 'STAFF';

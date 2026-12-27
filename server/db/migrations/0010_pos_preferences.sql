-- KAROBIX PostgreSQL Migration 0010: owner-preferred restaurant operating profile.
-- Additive only. Captures order channels, fulfilment, billing responsibility, staff model and printer setup.
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS pos_preferences_json TEXT NOT NULL DEFAULT '{}';

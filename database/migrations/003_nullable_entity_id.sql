-- Migration 003: Make entity_id nullable to support auth events (LOGIN, LOGOUT, etc.)
-- that do not have a specific entity target

ALTER TABLE audit_logs ALTER COLUMN entity_id DROP NOT NULL;

-- Update rollback script reference
-- To rollback: ALTER TABLE audit_logs ALTER COLUMN entity_id SET NOT NULL;

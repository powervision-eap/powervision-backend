-- Rollback for migration 004: restore old_value / new_value to JSONB
--
-- WARNING: This cast will fail if any rows contain invalid JSON strings.
-- Run a pre-check first:
--   SELECT id FROM audit_logs
--   WHERE old_value IS NOT NULL AND old_value !~ '^[\[{]';
--
-- If any rows are flagged, clean them before rolling back.

ALTER TABLE audit_logs
  ALTER COLUMN old_value TYPE JSONB USING old_value::JSONB,
  ALTER COLUMN new_value TYPE JSONB USING new_value::JSONB;

COMMENT ON COLUMN audit_logs.old_value IS 'JSONB snapshot of record before mutation';
COMMENT ON COLUMN audit_logs.new_value IS 'JSONB snapshot of record after mutation';

-- Rollback for migration 003
-- WARNING: This will fail if any existing rows have NULL entity_id
-- Check for NULL values before rollback: SELECT COUNT(*) FROM audit_logs WHERE entity_id IS NULL;
-- If NULL values exist, either delete them or update them with appropriate entity_id values
ALTER TABLE audit_logs ALTER COLUMN entity_id SET NOT NULL;

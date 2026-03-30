-- Rollback for 002_fix_audit_logs_column.sql
-- Use this to revert the audit_logs column rename if needed

-- Rename column from actor_id back to user_id
ALTER TABLE audit_logs RENAME COLUMN actor_id TO user_id;

-- Drop new index
DROP INDEX IF EXISTS idx_audit_logs_actor_id;

-- Recreate old index
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);

-- Drop action index (added in forward migration)
DROP INDEX IF EXISTS idx_audit_logs_action;

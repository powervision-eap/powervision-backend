-- Migration: Fix audit_logs column name from user_id to actor_id
-- Addresses: Database schema mismatch with TypeORM entity
-- Created: 2026-02-22

-- Rename column from user_id to actor_id
ALTER TABLE audit_logs RENAME COLUMN user_id TO actor_id;

-- Drop old index
DROP INDEX IF EXISTS idx_audit_logs_user_id;

-- Create new index with correct column name
CREATE INDEX idx_audit_logs_actor_id ON audit_logs(actor_id);

-- Add index for action (already in entity but missing in initial migration)
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);

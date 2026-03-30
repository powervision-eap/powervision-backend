-- Rollback migration 005: Remove app_dev role
-- Reverts to pgadmin-only access

-- Revoke all privileges before dropping role
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM app_dev;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM app_dev;
REVOKE USAGE ON SCHEMA public FROM app_dev;

-- Drop the role
DROP ROLE IF EXISTS app_dev;

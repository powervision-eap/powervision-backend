-- Migration 005: Create least-privilege app_dev role
-- Replaces pgadmin with restricted application user for dev environment
-- 
-- DEPENDS ON: Migrations 001-004 (base schema must exist)
-- RUN BEFORE: Bicep deployment with VNet integration (chicken-and-egg: VNet disables public access)
-- RUN AS: pgadmin (requires superuser privileges for CREATE ROLE)
-- APPLIES TO: Development environment only
-- PASSWORD: Set via Azure Key Vault (secret name: DATABASE-PASSWORD)
--           Synced to K8s env var DB_PASSWORD via CSI driver
--           NOT hardcoded in this file — set manually after migration via ALTER USER
--
-- Run manually as pgadmin:
--   psql -h powervision-dev-postgres.postgres.database.azure.com \
--        -U pgadmin -d powervision -f 005_create_app_dev_user.sql

-- Create app_dev role with login but no superuser/createdb/createrole privileges
-- Password MUST be set via ALTER USER after deployment using Key Vault value
CREATE ROLE app_dev LOGIN
  NOSUPERUSER
  NOCREATEDB
  NOCREATEROLE
  NOREPLICATION
  CONNECTION LIMIT -1;

-- Grant schema usage
GRANT USAGE ON SCHEMA public TO app_dev;

-- Grant table-level permissions (SELECT, INSERT, UPDATE, DELETE)
-- Excludes DDL operations (CREATE, ALTER, DROP) — schema changes require pgadmin
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_dev;

-- Grant sequence usage for auto-increment columns
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_dev;

-- Apply permissions to future tables/sequences created by migrations
-- This ensures new tables added by future migrations automatically grant access
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_dev;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_dev;

-- Verify permissions
\du app_dev
\dp

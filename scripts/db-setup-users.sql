-- =============================================================================
-- PowerVision — Least-Privilege Database User Setup
-- =============================================================================
-- Run this script as the PostgreSQL superuser (pgadmin) on each environment's
-- Azure Database for PostgreSQL Flexible Server.
--
-- Each environment gets a dedicated application user with minimal DML-only
-- permissions. Migrations should be run by a separate user with DDL privileges.
--
-- Reference: docs/azure-best-practices.md § Least-Privilege Database Users
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Development
-- ---------------------------------------------------------------------------
-- Create the application user (set password via Key Vault or CI secret)
CREATE ROLE app_dev LOGIN PASSWORD 'CHANGE_ME_VIA_KEYVAULT' NOSUPERUSER NOCREATEDB NOCREATEROLE;

-- Grant DML-only permissions on existing tables
GRANT CONNECT ON DATABASE powervision TO app_dev;
GRANT USAGE ON SCHEMA public TO app_dev;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_dev;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_dev;

-- Ensure future tables also get DML permissions (when created by migrations user)
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_dev;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_dev;

-- ---------------------------------------------------------------------------
-- 2. Staging
-- ---------------------------------------------------------------------------
CREATE ROLE app_staging LOGIN PASSWORD 'CHANGE_ME_VIA_KEYVAULT' NOSUPERUSER NOCREATEDB NOCREATEROLE;

GRANT CONNECT ON DATABASE powervision TO app_staging;
GRANT USAGE ON SCHEMA public TO app_staging;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_staging;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_staging;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_staging;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_staging;

-- ---------------------------------------------------------------------------
-- 3. Production
-- ---------------------------------------------------------------------------
CREATE ROLE app_prod LOGIN PASSWORD 'CHANGE_ME_VIA_KEYVAULT' NOSUPERUSER NOCREATEDB NOCREATEROLE;

GRANT CONNECT ON DATABASE powervision TO app_prod;
GRANT USAGE ON SCHEMA public TO app_prod;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_prod;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_prod;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_prod;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_prod;

-- ---------------------------------------------------------------------------
-- 4. Migrations user (DDL privileges for schema changes)
-- ---------------------------------------------------------------------------
-- Used only by CI/CD migration jobs, never by the running application.
CREATE ROLE app_migrations LOGIN PASSWORD 'CHANGE_ME_VIA_KEYVAULT' NOSUPERUSER NOCREATEDB NOCREATEROLE;

GRANT CONNECT ON DATABASE powervision TO app_migrations;
GRANT USAGE, CREATE ON SCHEMA public TO app_migrations;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO app_migrations;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO app_migrations;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO app_migrations;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO app_migrations;

-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
-- Run these to verify permissions after setup:
--
--   \du                          -- List roles
--   \dp                          -- List table permissions
--   SELECT * FROM pg_roles WHERE rolname LIKE 'app_%';

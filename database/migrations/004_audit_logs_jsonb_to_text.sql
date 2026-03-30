-- Migration 004: Align old_value / new_value column types with TypeORM entity
--
-- The initial schema defined these columns as JSONB, but the TypeORM entity maps
-- them as TEXT and the AuditService stores pre-serialised JSON strings via
-- JSON.stringify(). When pg reads a JSONB column it returns a JS object, which
-- breaks the TEXT-typed entity expectation and causes safeParse() to receive an
-- object instead of a string.
--
-- Converting to TEXT:
--   • Preserves all existing data (JSONB → TEXT cast is lossless)
--   • Aligns DB type with entity definition (type: 'text')
--   • Keeps AuditService.log() free to store pre-sanitised JSON strings
--   • Keeps AuditLogResponseDto.safeParse() receiving a string as expected

ALTER TABLE audit_logs
  ALTER COLUMN old_value TYPE TEXT USING old_value::TEXT,
  ALTER COLUMN new_value TYPE TEXT USING new_value::TEXT;

-- Drop and recreate comments to reflect the corrected type
COMMENT ON COLUMN audit_logs.old_value IS 'JSON string snapshot of record before mutation (serialised by AuditService)';
COMMENT ON COLUMN audit_logs.new_value IS 'JSON string snapshot of record after mutation (serialised by AuditService)';

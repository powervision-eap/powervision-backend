/**
 * Sentinel UUID used as actor_id for background-job audit entries
 * (BullMQ workers, scheduled tasks) where no human actor is present.
 *
 * Must be a valid UUID because audit_logs.actor_id is uuid NOT NULL.
 * Use this constant in every background-job service that calls AuditService.log().
 */
export const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000001';

/**
 * Role name assigned to Account POC users.
 * Must match the `name` column in the `roles` table (seeded by seed-role-definitions.ts).
 */
export const ACCOUNT_POC_ROLE_NAME = 'Regular_User_Admin';

/**
 * Role name assigned to Employee users (mobile-only client users).
 * Must match the `name` column in the `roles` table (seeded by seed-role-definitions.ts).
 */
export const EMPLOYEE_ROLE_NAME = 'Regular_User';

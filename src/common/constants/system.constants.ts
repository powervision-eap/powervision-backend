/**
 * Sentinel UUID used as actor_id for background-job audit entries
 * (BullMQ workers, scheduled tasks) where no human actor is present.
 *
 * Must be a valid UUID because audit_logs.actor_id is uuid NOT NULL.
 * Use this constant in every background-job service that calls AuditService.log().
 */
export const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000001';

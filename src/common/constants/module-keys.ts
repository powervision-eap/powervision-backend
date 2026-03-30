/**
 * Canonical list of all PowerVision module keys.
 *
 * These must stay in sync with:
 *   - src/database/seeds/seed.ts  (ALL_CMS_MODULES + ALL_MOBILE_MODULES)
 *   - powervision-web/src/lib/services/roles.ts (PV_MODULES)
 *
 * Used by SetPermissionsDto @IsIn() validation to reject phantom module keys
 * that will never match any guard, preventing silent mis-configurations.
 */
export const ALL_MODULE_KEYS = [
  // ── CMS modules ─────────────────────────────────────────────────────────────
  'user_profile',
  'user_role_security',
  'counselor_availability',
  'account_management',
  'eap_contract',
  'employee_bulk_upload',
  'scheduler_portal',
  'provider_portal',
  'session_log',
  'hotline_portal',
  'hotline_session_log',
  'critical_case',
  'org_services_portal',
  'org_services_log',
  'account_audit',
  'provider_audit',
  'hotline_audit',
  'utilization_reports',
  'regular_reports',
  'assessments',
  'feedbacks',
  'dashboard',
  'content_pages',
  'settings_management', // service codes, problem categories, category sets
  // ── Mobile App modules ───────────────────────────────────────────────────────
  'mobile_client_portal',
  'mobile_scheduler',
  'mobile_client_history',
  'mobile_feedback',
  'mobile_dashboard',
  'mobile_reports',
] as const;

export type ModuleKey = (typeof ALL_MODULE_KEYS)[number];

/**
 * Set version of ALL_MODULE_KEYS for O(1) membership checks.
 * Use this when checking whether an arbitrary string is a valid module key
 * (e.g. in guards or services) instead of iterating the array.
 * The @IsIn() validator in SetPermissionsDto still receives the spread array
 * because class-validator requires an array argument.
 */
export const MODULE_KEY_SET: ReadonlySet<string> = new Set(ALL_MODULE_KEYS);

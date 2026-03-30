/**
 * Maps PV module keys (from seed) to their primary controller.
 * Used to apply @RequirePermission decorators systematically.
 */
export const MODULE_CONTROLLER_MAP: Record<string, string> = {
  // CMS Modules
  user_profile: 'users.controller.ts',
  user_role_security: 'roles.controller.ts',
  settings_management:
    'service-codes.controller.ts, problem-categories.controller.ts, category-sets.controller.ts',
  counselor_availability: 'providers.controller.ts',
  account_management: 'accounts.controller.ts',
  eap_contract: 'accounts.controller.ts',
  employee_bulk_upload: 'employees.controller.ts, import.controller.ts',
  scheduler_portal: 'booking.controller.ts',
  provider_portal: 'providers.controller.ts',
  session_log: 'sessions.controller.ts',
  hotline_portal: 'hotline.controller.ts',
  hotline_session_log: 'hotline.controller.ts',
  critical_case: 'critical-cases.controller.ts',
  org_services_portal: 'content.controller.ts',
  org_services_log: 'content.controller.ts',
  account_audit: 'audit.controller.ts',
  provider_audit: 'audit.controller.ts',
  hotline_audit: 'audit.controller.ts',
  utilization_reports: 'reports.controller.ts',
  regular_reports: 'reports.controller.ts',
  assessments: 'assessments.controller.ts',
  feedbacks: 'surveys.controller.ts',
  dashboard: 'profile.controller.ts',

  // Mobile Modules
  mobile_client_portal: 'mobile-auth.controller.ts',
  mobile_scheduler: 'booking.controller.ts',
  mobile_client_history: 'sessions.controller.ts',
  mobile_feedback: 'surveys.controller.ts',
  mobile_dashboard: 'profile.controller.ts',
  mobile_reports: 'reports.controller.ts',
};

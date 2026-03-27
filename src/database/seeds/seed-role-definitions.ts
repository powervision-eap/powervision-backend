/**
 * Seed role definitions and permission matrix.
 *
 * Extracted from seed.ts so that both the seed runner (`seed.ts`) and the
 * permission validation spec (`seed-permissions.spec.ts`) share the same
 * source of truth.
 *
 * NO TypeORM imports — this file is pure data, safe to import in unit tests.
 */

// ── Access level type ──────────────────────────────────────────────────────────

/**
 * 7-tier access levels matching the PV App Account Matrix.
 *
 *   'none'     = NA – no access
 *   'navigate' = N  – can see menu item, no content
 *   'read'     = R  – full read (implies navigate)
 *   'create'   = C  – can create (implies read)
 *   'write'    = W  – can create + edit (implies create + read)
 *   'full'     = D  – full CRUD incl. delete
 */
export type AL = 'none' | 'navigate' | 'read' | 'create' | 'write' | 'full';

// ── Module lists ───────────────────────────────────────────────────────────────

export const ALL_CMS_MODULES = [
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
  'settings_management',
] as const;

export const ALL_MOBILE_MODULES = [
  'mobile_client_portal',
  'mobile_scheduler',
  'mobile_client_history',
  'mobile_feedback',
  'mobile_dashboard',
  'mobile_reports',
] as const;

export const ALL_MODULES = [...ALL_CMS_MODULES, ...ALL_MOBILE_MODULES] as const;

// ── Permission builder ─────────────────────────────────────────────────────────

/**
 * Build a full module permission map where every module defaults to 'none',
 * then apply the provided overrides.
 */
export function defaultPerms(
  overrides: Partial<Record<(typeof ALL_MODULES)[number], AL>>,
): Record<string, AL> {
  const base: Record<string, AL> = Object.fromEntries(ALL_MODULES.map((m) => [m, 'none']));
  return { ...base, ...overrides };
}

// ── Role definitions ───────────────────────────────────────────────────────────

export interface RoleDefinition {
  name: string;
  displayName: string;
  description: string;
  isSystem: boolean;
  /** col 6 in PV Account Matrix — can access admin panel */
  adminAccess: boolean;
  /** col 7 in PV Account Matrix — can log into CMS */
  cmsAccess: boolean;
  /** col 8 in PV Account Matrix — can log into mobile app */
  mobileAccess: boolean;
}

/**
 * All 16 system roles aligned with the PV App Account Matrix.
 * name = system security role key (used in JWT + guards)
 * displayName = human-readable label shown in the CMS
 */
export const ROLE_DEFINITIONS: RoleDefinition[] = [
  // ── Internal staff ──────────────────────────────────────────────────────
  {
    name: 'Super_Admin',
    displayName: 'Administrator',
    description: 'Full unrestricted access to all modules and platforms.',
    isSystem: true,
    adminAccess: true,
    cmsAccess: true,
    mobileAccess: true,
  },
  {
    name: 'InformationSystems_Admin',
    displayName: 'Information Systems Admin',
    description: 'IS Manager / DPO / System Administrator / Analyst — full CMS & admin access.',
    isSystem: true,
    adminAccess: true,
    cmsAccess: true,
    mobileAccess: true,
  },
  {
    name: 'SystemsMaintenance_Admin',
    displayName: 'Systems Maintenance',
    description: 'System maintenance role with full platform access.',
    isSystem: true,
    adminAccess: true,
    cmsAccess: true,
    mobileAccess: true,
  },
  {
    name: 'AccountManagement_Admin',
    displayName: 'Managing Director',
    description: 'Executive-level — full CMS access, no admin panel.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  {
    name: 'EAPCounseling_Manager',
    displayName: 'EAP Counseling Manager',
    description: 'EAP Services Manager, Counseling Lead, Clinical Manager.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  {
    name: 'EAPCounseling_Counselor',
    displayName: 'EAP Counselor',
    description: 'EAP Counselors and Consultants (legal, financial, general).',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  {
    name: 'EAPIntakeSupport_Manager',
    displayName: 'EAP Hotline Lead',
    description: 'Manages hotline and intake operations.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: true,
  },
  {
    name: 'EAPIntakeSupport_Staff',
    displayName: 'EAP Hotline / Intake Specialist',
    description: 'Hotline Specialists and Intake Specialists.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: true,
  },
  {
    name: 'AccountManagement_Manager',
    displayName: 'Account Management Manager',
    description: 'Sales & Marketing Manager overseeing client accounts.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  {
    name: 'AccountManagement_Staff',
    displayName: 'Account Management Staff',
    description: 'RDO / BDO / Multimedia Content Associate.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  {
    name: 'TrainingServices_Manager',
    displayName: 'Training Services Lead',
    description: 'Manages organizational training services.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  {
    name: 'TrainingServices_Staff',
    displayName: 'Training Services Staff',
    description: 'Training Specialists and Associates.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  {
    name: 'Accounting_Manager',
    displayName: 'Accounting Manager',
    description: 'Oversees accounting operations.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  {
    name: 'Accounting_Staff',
    displayName: 'Accounting Associate',
    description: 'Accounting data entry and reporting.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: false,
  },
  // ── Client users ─────────────────────────────────────────────────────────
  {
    name: 'Regular_User',
    displayName: 'Client Employee and Dependent',
    description: 'Mobile-only client user (employee or dependent).',
    isSystem: true,
    adminAccess: false,
    cmsAccess: false,
    mobileAccess: true,
  },
  {
    name: 'Regular_User_Admin',
    displayName: 'Client HR and People Leader',
    description: 'Client HR and People Leaders with CMS and mobile access.',
    isSystem: true,
    adminAccess: false,
    cmsAccess: true,
    mobileAccess: true,
  },
];

// ── Permission matrix ──────────────────────────────────────────────────────────

/**
 * Permission matrix — derived from PV App Account Matrix xlsx.
 * Module keys match PV Account Matrix column groups.
 * CMS modules (cols 9-162) + Mobile modules (cols 163-204).
 * 'none' entries are omitted from the DB (absence = no access).
 */
export const ROLE_PERMISSIONS: Record<string, Record<string, AL>> = {
  Super_Admin: defaultPerms(
    Object.fromEntries(ALL_MODULES.map((m) => [m, 'full'])) as Partial<
      Record<(typeof ALL_MODULES)[number], AL>
    >,
  ),

  // IS Admin: full CMS + full mobile; audit trails read-only per matrix.
  // content_pages and settings_management are app-level modules not in the xlsx
  // but required for CMS settings/content page access (TC-6.9 SSR guards).
  InformationSystems_Admin: defaultPerms({
    user_profile: 'full',
    user_role_security: 'full',
    counselor_availability: 'full',
    account_management: 'full',
    eap_contract: 'full',
    employee_bulk_upload: 'full',
    scheduler_portal: 'full',
    provider_portal: 'full',
    session_log: 'full',
    hotline_portal: 'full',
    hotline_session_log: 'full',
    critical_case: 'full',
    org_services_portal: 'full',
    org_services_log: 'full',
    account_audit: 'read',
    provider_audit: 'read',
    hotline_audit: 'read',
    utilization_reports: 'full',
    regular_reports: 'full',
    assessments: 'full',
    feedbacks: 'full',
    dashboard: 'full',
    content_pages: 'full',
    settings_management: 'full',
    mobile_client_portal: 'full',
    mobile_scheduler: 'full',
    mobile_client_history: 'full',
    mobile_feedback: 'full',
    mobile_dashboard: 'full',
    mobile_reports: 'full',
  }),

  SystemsMaintenance_Admin: defaultPerms(
    Object.fromEntries(ALL_MODULES.map((m) => [m, 'full'])) as Partial<
      Record<(typeof ALL_MODULES)[number], AL>
    >,
  ),

  // Managing Director: full CMS + mobile module rows (gated by mobileAccess=false).
  // content_pages and settings_management: app-level modules for CMS settings (TC-6.9).
  AccountManagement_Admin: defaultPerms({
    user_profile: 'full',
    user_role_security: 'full',
    counselor_availability: 'full',
    account_management: 'full',
    eap_contract: 'full',
    employee_bulk_upload: 'full',
    scheduler_portal: 'full',
    provider_portal: 'full',
    session_log: 'full',
    hotline_portal: 'full',
    hotline_session_log: 'full',
    critical_case: 'full',
    org_services_portal: 'full',
    org_services_log: 'full',
    account_audit: 'read',
    provider_audit: 'read',
    hotline_audit: 'read',
    utilization_reports: 'full',
    regular_reports: 'full',
    assessments: 'full',
    feedbacks: 'full',
    content_pages: 'full',
    settings_management: 'full',
    dashboard: 'full',
    mobile_client_portal: 'full',
    mobile_scheduler: 'full',
    mobile_client_history: 'full',
    mobile_feedback: 'full',
    mobile_dashboard: 'full',
    mobile_reports: 'full',
  }),

  // EAP Services Manager / Counseling Lead — CMS only (mobileAccess=false)
  EAPCounseling_Manager: defaultPerms({
    user_profile: 'write',
    counselor_availability: 'full',
    account_management: 'read',
    eap_contract: 'read',
    provider_portal: 'write',
    session_log: 'full',
    hotline_portal: 'read',
    hotline_session_log: 'read',
    critical_case: 'write',
    org_services_portal: 'write',
    org_services_log: 'full',
    provider_audit: 'read',
    hotline_audit: 'read',
    utilization_reports: 'write',
    regular_reports: 'write',
    assessments: 'write',
    feedbacks: 'write',
    dashboard: 'read',
  }),

  // EAP Counselors / Consultants — CMS only (mobileAccess=false)
  EAPCounseling_Counselor: defaultPerms({
    user_profile: 'read',
    counselor_availability: 'full',
    account_management: 'read',
    eap_contract: 'read',
    provider_portal: 'write',
    session_log: 'write',
    critical_case: 'write',
    org_services_portal: 'write',
    org_services_log: 'full',
    dashboard: 'read',
  }),

  // EAP Hotline Lead — CMS + mobile (mobile_scheduler: read only)
  EAPIntakeSupport_Manager: defaultPerms({
    user_profile: 'read',
    counselor_availability: 'read',
    account_management: 'read',
    eap_contract: 'read',
    scheduler_portal: 'read',
    provider_portal: 'write',
    session_log: 'read',
    hotline_portal: 'write',
    hotline_session_log: 'full',
    critical_case: 'write',
    org_services_portal: 'write',
    org_services_log: 'read',
    provider_audit: 'read',
    hotline_audit: 'read',
    utilization_reports: 'write',
    regular_reports: 'write',
    assessments: 'write',
    feedbacks: 'write',
    dashboard: 'read',
    mobile_scheduler: 'read',
  }),

  // EAP Hotline / Intake Specialist — CMS + mobile (mobile_scheduler: read only)
  EAPIntakeSupport_Staff: defaultPerms({
    user_profile: 'read',
    counselor_availability: 'read',
    account_management: 'read',
    eap_contract: 'read',
    scheduler_portal: 'read',
    provider_portal: 'write',
    session_log: 'read',
    hotline_portal: 'write',
    hotline_session_log: 'full',
    critical_case: 'write',
    org_services_portal: 'write',
    org_services_log: 'read',
    utilization_reports: 'write',
    regular_reports: 'write',
    dashboard: 'read',
    mobile_scheduler: 'read',
  }),

  // Sales & Marketing Manager — CMS only (mobileAccess=false)
  AccountManagement_Manager: defaultPerms({
    account_management: 'write',
    eap_contract: 'write',
    employee_bulk_upload: 'write',
    org_services_portal: 'write',
    org_services_log: 'full',
    account_audit: 'read',
    utilization_reports: 'write',
    regular_reports: 'write',
    assessments: 'read',
    feedbacks: 'read',
    dashboard: 'read',
  }),

  // RDO / BDO / Multimedia Content Associate — CMS only (mobileAccess=false)
  AccountManagement_Staff: defaultPerms({
    account_management: 'write',
    eap_contract: 'write',
    employee_bulk_upload: 'write',
    org_services_portal: 'write',
    org_services_log: 'full',
    account_audit: 'read',
    utilization_reports: 'write',
    regular_reports: 'write',
    assessments: 'read',
    feedbacks: 'read',
    dashboard: 'read',
  }),

  // Training Services Lead — CMS only (mobileAccess=false)
  TrainingServices_Manager: defaultPerms({
    counselor_availability: 'read',
    account_management: 'read',
    eap_contract: 'read',
    org_services_portal: 'write',
    org_services_log: 'full',
    regular_reports: 'write',
    assessments: 'write',
    feedbacks: 'write',
    dashboard: 'read',
  }),

  // Training Specialists / Associates — CMS only (mobileAccess=false)
  TrainingServices_Staff: defaultPerms({
    counselor_availability: 'read',
    account_management: 'read',
    eap_contract: 'read',
    org_services_portal: 'write',
    org_services_log: 'full',
    regular_reports: 'write',
    assessments: 'read',
    feedbacks: 'read',
    dashboard: 'read',
  }),

  // Accounting Manager — CMS only (mobileAccess=false)
  Accounting_Manager: defaultPerms({
    account_management: 'read',
    eap_contract: 'read',
    utilization_reports: 'write',
    regular_reports: 'write',
    dashboard: 'read',
  }),

  // Accounting Associate — CMS only (mobileAccess=false)
  Accounting_Staff: defaultPerms({
    account_management: 'read',
    eap_contract: 'read',
    utilization_reports: 'write',
    regular_reports: 'write',
    dashboard: 'read',
  }),

  // Client Employee / Dependent — mobile only (cmsAccess=false)
  Regular_User: defaultPerms({
    // Defensive: ensures dashboard permission exists if cmsAccess is ever enabled.
    dashboard: 'navigate',
    mobile_client_portal: 'write',
    mobile_scheduler: 'read',
    mobile_client_history: 'read',
    mobile_feedback: 'write',
  }),

  // Client HR and People Leader — CMS read for employee mgmt + mobile
  Regular_User_Admin: defaultPerms({
    employee_bulk_upload: 'write',
    utilization_reports: 'read',
    dashboard: 'read',
    mobile_client_portal: 'write',
    mobile_scheduler: 'read',
    mobile_client_history: 'read',
    mobile_feedback: 'write',
    mobile_dashboard: 'read',
    mobile_reports: 'read',
  }),
};

/* eslint-disable no-console */
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import * as bcrypt from 'bcrypt';
import {
  User,
  Account,
  Contract,
  Employee,
  Provider,
  ProblemCategory,
  ProblemSubcategory,
  Case,
  Session,
  CriticalCase,
  HotlineLog,
  ServiceCode,
  ServiceOrder,
  AuditLog,
  HeadcountHistory,
  // Phase 2
  Otp,
  PasswordResetToken,
  UserSession,
  Role,
  RolePermission,
  // Phase 3
  AccountPoc,
  ProgramScope,
  CategorySet,
  // Phase 4
  ProviderAvailability,
  EmailTemplate,
  ImportJob,
  Dependent,
  // Phase 6
  CaseNote,
  // Phase 7
  RiskFactor,
  SafetyPlan,
  // Phase 9
  AssessmentTemplate,
  AssessmentResponse,
  AccountAssessmentConfig,
  // Phase 10
  DataPrivacyConsent,
  SatisfactionSurvey,
  PushNotificationToken,
  Faq,
  ChatMessage,
  // System configuration
  SystemSetting,
  // Reference data
  ReferenceItem,
} from '../entities';

// Load environment variables
dotenv.config();

/**
 * Seed script - Populate database with initial data
 * Run with: npm run db:seed
 *
 * All 42 entities registered for synchronize/migrations.
 * Seeds: roles, permissions, super admin, service codes, problem categories,
 *        assessment templates, email templates, FAQ content.
 */
async function seed() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'powervision',
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD,
    entities: [
      // Phase 0 - Core
      User,
      Account,
      Contract,
      Employee,
      Provider,
      ProblemCategory,
      ProblemSubcategory,
      Case,
      Session,
      CriticalCase,
      HotlineLog,
      ServiceCode,
      ServiceOrder,
      AuditLog,
      HeadcountHistory,
      // Phase 2 - Auth
      Otp,
      PasswordResetToken,
      UserSession,
      Role,
      RolePermission,
      // Phase 3 - Accounts
      AccountPoc,
      ProgramScope,
      CategorySet,
      // Phase 4 - Employee/Provider
      ProviderAvailability,
      EmailTemplate,
      ImportJob,
      Dependent,
      // Phase 6 - Provider Portal
      CaseNote,
      // Phase 7 - Critical Cases
      RiskFactor,
      SafetyPlan,
      // Phase 9 - Assessments
      AssessmentTemplate,
      AssessmentResponse,
      AccountAssessmentConfig,
      // Phase 10 - Mobile
      DataPrivacyConsent,
      SatisfactionSurvey,
      PushNotificationToken,
      Faq,
      ChatMessage,
      // System configuration
      SystemSetting,
      // Reference data
      ReferenceItem,
    ],
    synchronize: false,
    // nosemgrep: problem-based-packs.insecure-transport.js-node.bypass-tls-verification.bypass-tls-verification -- Azure PostgreSQL uses Microsoft-managed CA; matches data-source.ts pattern
    ssl:
      process.env.DB_SSL === 'true'
        ? { rejectUnauthorized: process.env.NODE_ENV === 'production' }
        : false,
  });

  await dataSource.initialize();
  console.log('Seeding database...');

  const userRepo = dataSource.getRepository(User);
  const serviceCodeRepo = dataSource.getRepository(ServiceCode);
  const problemCategoryRepo = dataSource.getRepository(ProblemCategory);
  const roleRepo = dataSource.getRepository(Role);
  const permissionRepo = dataSource.getRepository(RolePermission);
  const assessmentTemplateRepo = dataSource.getRepository(AssessmentTemplate);
  const emailTemplateRepo = dataSource.getRepository(EmailTemplate);
  const faqRepo = dataSource.getRepository(Faq);
  const categorySetRepo = dataSource.getRepository(CategorySet);

  // ── 1. Seed roles aligned with PV App Account Matrix ──────────────────────
  //
  //  name           = system security role key (used in JWT + guards)
  //  displayName    = human-readable label shown in the CMS
  //  adminAccess    = col 6  in the PV matrix (can access admin panel)
  //  cmsAccess      = col 7  in the PV matrix (can log into CMS)
  //  mobileAccess   = col 8  in the PV matrix (can log into mobile app)
  //
  const defaultRoles: Array<{
    name: string;
    displayName: string;
    description: string;
    isSystem: boolean;
    adminAccess: boolean;
    cmsAccess: boolean;
    mobileAccess: boolean;
  }> = [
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
      mobileAccess: false,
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

  const roleMap: Record<string, Role> = {};
  for (const data of defaultRoles) {
    let role = await roleRepo.findOne({ where: { name: data.name } });
    if (!role) {
      role = await roleRepo.save(roleRepo.create(data));
    } else {
      // Update platform flags if role already existed
      Object.assign(role, {
        adminAccess: data.adminAccess,
        cmsAccess: data.cmsAccess,
        mobileAccess: data.mobileAccess,
      });
      role = await roleRepo.save(role);
    }
    roleMap[data.name] = role;
  }
  console.log(`Seeded ${defaultRoles.length} roles`);

  // ── 2. Seed module permissions per role ─────────────────────────────────────
  //
  //  Module keys match the PV Account Matrix column groups.
  //  CMS modules (cols 9-162 in matrix) + Mobile modules (cols 163-204).
  //
  //  Access levels (7-tier, matching matrix RE/NA/N/R/C/W/D):
  //    'none'       = NA – no access
  //    'restricted' = RE – limited/partial view
  //    'navigate'   = N  – can see menu item, no content
  //    'read'       = R  – full read (implies navigate)
  //    'create'     = C  – can create (implies read)
  //    'write'      = W  – can create + edit (implies create + read)
  //    'full'       = D  – full CRUD incl. delete
  //
  //  These levels are converted to CRUD flags using legacyLevelToFlags()
  //
  type AL = 'none' | 'restricted' | 'navigate' | 'read' | 'create' | 'write' | 'full';

  // Import the conversion function
  const { legacyLevelToFlags } = await import('../entities/role-permission.entity');

  // Helper: build a full module map where every module defaults to 'none'
  const ALL_CMS_MODULES = [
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

  const ALL_MOBILE_MODULES = [
    'mobile_client_portal',
    'mobile_scheduler',
    'mobile_client_history',
    'mobile_feedback',
    'mobile_dashboard',
    'mobile_reports',
  ] as const;

  const ALL_MODULES = [...ALL_CMS_MODULES, ...ALL_MOBILE_MODULES];

  function defaultPerms(
    overrides: Partial<Record<(typeof ALL_MODULES)[number], AL>>,
  ): Record<string, AL> {
    const base: Record<string, AL> = Object.fromEntries(ALL_MODULES.map((m) => [m, 'none']));
    return { ...base, ...overrides };
  }

  // Permission matrix — derived from PV App Account Matrix xlsx
  const rolePermissions: Record<string, Record<string, AL>> = {
    Super_Admin: defaultPerms(
      Object.fromEntries(ALL_MODULES.map((m) => [m, 'full'])) as Partial<
        Record<(typeof ALL_MODULES)[number], AL>
      >,
    ),

    InformationSystems_Admin: defaultPerms(
      Object.fromEntries(ALL_CMS_MODULES.map((m) => [m, 'full'])) as Partial<
        Record<(typeof ALL_MODULES)[number], AL>
      >,
    ),

    SystemsMaintenance_Admin: defaultPerms(
      Object.fromEntries(ALL_MODULES.map((m) => [m, 'full'])) as Partial<
        Record<(typeof ALL_MODULES)[number], AL>
      >,
    ),

    AccountManagement_Admin: defaultPerms({
      user_profile: 'read',
      user_role_security: 'none',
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
    }),

    EAPCounseling_Manager: defaultPerms({
      user_profile: 'read',
      counselor_availability: 'full',
      scheduler_portal: 'read',
      provider_portal: 'full',
      session_log: 'full',
      critical_case: 'full',
      org_services_portal: 'write',
      org_services_log: 'write',
      provider_audit: 'read',
      utilization_reports: 'read',
      regular_reports: 'read',
      assessments: 'write',
      feedbacks: 'read',
      dashboard: 'read',
    }),

    EAPCounseling_Counselor: defaultPerms({
      user_profile: 'read',
      counselor_availability: 'write',
      scheduler_portal: 'read',
      provider_portal: 'write',
      session_log: 'write',
      critical_case: 'write',
      assessments: 'write',
      dashboard: 'navigate',
    }),

    EAPIntakeSupport_Manager: defaultPerms({
      user_profile: 'read',
      counselor_availability: 'write',
      scheduler_portal: 'write',
      provider_portal: 'read',
      session_log: 'read',
      hotline_portal: 'full',
      hotline_session_log: 'full',
      critical_case: 'write',
      hotline_audit: 'read',
      utilization_reports: 'read',
      regular_reports: 'read',
      dashboard: 'read',
      mobile_client_portal: 'read',
      mobile_scheduler: 'write',
      mobile_client_history: 'read',
      mobile_feedback: 'read',
      mobile_dashboard: 'read',
    }),

    EAPIntakeSupport_Staff: defaultPerms({
      user_profile: 'read',
      counselor_availability: 'read',
      scheduler_portal: 'write',
      provider_portal: 'read',
      session_log: 'read',
      hotline_portal: 'write',
      hotline_session_log: 'write',
      critical_case: 'write',
      dashboard: 'navigate',
      mobile_client_portal: 'read',
      mobile_scheduler: 'write',
      mobile_client_history: 'read',
      mobile_dashboard: 'navigate',
    }),

    AccountManagement_Manager: defaultPerms({
      user_profile: 'read',
      account_management: 'full',
      eap_contract: 'full',
      employee_bulk_upload: 'full',
      scheduler_portal: 'read',
      org_services_portal: 'full',
      org_services_log: 'read',
      account_audit: 'read',
      utilization_reports: 'full',
      regular_reports: 'read',
      dashboard: 'read',
    }),

    AccountManagement_Staff: defaultPerms({
      user_profile: 'read',
      account_management: 'write',
      eap_contract: 'write',
      employee_bulk_upload: 'write',
      scheduler_portal: 'read',
      org_services_portal: 'write',
      org_services_log: 'read',
      utilization_reports: 'read',
      regular_reports: 'read',
      dashboard: 'navigate',
    }),

    TrainingServices_Manager: defaultPerms({
      user_profile: 'read',
      scheduler_portal: 'write',
      org_services_portal: 'full',
      org_services_log: 'full',
      utilization_reports: 'read',
      regular_reports: 'read',
      dashboard: 'navigate',
    }),

    TrainingServices_Staff: defaultPerms({
      user_profile: 'read',
      scheduler_portal: 'write',
      org_services_portal: 'write',
      org_services_log: 'write',
      dashboard: 'navigate',
    }),

    Accounting_Manager: defaultPerms({
      user_profile: 'read',
      account_management: 'read',
      eap_contract: 'read',
      org_services_log: 'read',
      account_audit: 'read',
      provider_portal: 'read',
      utilization_reports: 'full',
      regular_reports: 'full',
      dashboard: 'read',
    }),

    Accounting_Staff: defaultPerms({
      user_profile: 'read',
      account_management: 'read',
      eap_contract: 'read',
      utilization_reports: 'read',
      regular_reports: 'read',
      dashboard: 'navigate',
    }),

    Regular_User: defaultPerms({
      mobile_client_portal: 'write',
      mobile_scheduler: 'write',
      mobile_client_history: 'read',
      mobile_feedback: 'create',
      mobile_dashboard: 'read',
      mobile_reports: 'read',
    }),

    // Client HR and People Leader — CMS read access to accounts/employees + mobile
    Regular_User_Admin: defaultPerms({
      user_profile: 'read',
      account_management: 'read',
      eap_contract: 'read',
      employee_bulk_upload: 'write',
      utilization_reports: 'read',
      regular_reports: 'read',
      dashboard: 'read',
      mobile_client_portal: 'write',
      mobile_scheduler: 'write',
      mobile_client_history: 'read',
      mobile_feedback: 'create',
      mobile_dashboard: 'read',
      mobile_reports: 'read',
    }),
  };

  for (const [roleName, modulePerms] of Object.entries(rolePermissions)) {
    const role = roleMap[roleName];
    if (!role) continue;

    // Delete existing permissions and replace — idempotent
    await permissionRepo.delete({ roleId: role.id });

    const perms = Object.entries(modulePerms)
      .filter(([, level]) => level !== 'none') // skip 'none' — absence = no access
      .map(([module, level]) => {
        const flags = legacyLevelToFlags(level);
        return permissionRepo.create({
          roleId: role.id,
          module,
          ...flags,
        });
      });

    if (perms.length > 0) await permissionRepo.save(perms);
  }
  console.log('Seeded role permissions (16 roles × 30 modules)');

  // 3. Create super admin user via secure admin setup
  // NOTE: Initial admin account must be created via secure admin-setup script or environment variable.
  // DO NOT hardcode admin credentials in seed file.
  const superAdminRole = roleMap['Super_Admin'];
  const adminEmail = process.env.ADMIN_EMAIL;
  const existingAdmin = adminEmail
    ? await userRepo.findOne({ where: { email: adminEmail } })
    : null;

  if (!adminEmail) {
    console.log('Skipping admin user creation — ADMIN_EMAIL not set in environment');
  } else if (!existingAdmin && process.env.ADMIN_PASSWORD) {
    const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
    const admin = userRepo.create({
      email: adminEmail,
      passwordHash,
      firstName: 'System',
      lastName: 'Administrator',
      roleId: superAdminRole?.id || null,
      isActive: true,
      isFirstLogin: true,
    });
    await userRepo.save(admin);
    console.log('Created super admin user via environment configuration');
  } else if (adminEmail && !existingAdmin) {
    console.log('Skipping admin user creation — ADMIN_PASSWORD not set in environment');
  } else {
    console.log('Super admin user already exists');
  }

  // 4. Seed default service codes
  // Categories are strictly 'individual' or 'organizational':
  //   individual     – service delivered directly to an employee / client
  //   organizational – service delivered to an organisation / group
  const serviceCodeData = [
    {
      code: 'COUNSEL',
      name: 'Individual Counseling',
      description: 'One-on-one counseling session',
      category: 'individual',
    },
    {
      code: 'GROUP',
      name: 'Group Therapy',
      description: 'Group counseling session',
      category: 'individual',
    },
    {
      code: 'CRISIS',
      name: 'Crisis Intervention',
      description: 'Immediate crisis support',
      category: 'individual',
    },
    {
      code: 'ASSESS',
      name: 'Clinical Screening',
      description: 'Initial clinical screening',
      category: 'individual',
    },
    {
      code: 'CONSULT',
      name: 'Managerial Consultation',
      description: 'Manager advisory session',
      category: 'organizational',
    },
    {
      code: 'TRAINING',
      name: 'Psychoeducation',
      description: 'Group training or seminar',
      category: 'organizational',
    },
    {
      code: 'RELATIONSHIP',
      name: 'Relationship Counseling',
      description: 'Counseling for relationship issues',
      category: 'individual',
    },
    {
      code: 'FINANCIAL_CONSULT',
      name: 'Financial Consultation',
      description: 'Financial advice and planning',
      category: 'individual',
    },
    {
      code: 'LEGAL_CONSULT',
      name: 'Legal Consultation',
      description: 'Legal advice and guidance',
      category: 'individual',
    },
    {
      code: 'ORIENTATION',
      name: 'EAP Orientation',
      description: 'Introduction to EAP services',
      category: 'organizational',
    },
    {
      code: 'LEARNING',
      name: 'Learning & Development',
      description: 'Professional development and training',
      category: 'organizational',
    },
    {
      code: 'MH_CONSULT',
      name: 'Mental Health Consultation',
      description: 'Mental health advisory session',
      category: 'individual',
    },
    {
      code: 'MH_POLICY',
      name: 'Mental Health Policy Development',
      description: 'Development of mental health policies',
      category: 'organizational',
    },
    {
      code: 'PROMO',
      name: 'Promotional Activity',
      description: 'EAP promotional event or activity',
      category: 'organizational',
    },
    {
      code: 'CLIENT_MEETING',
      name: 'Client Meeting',
      description: 'Meeting with client organization',
      category: 'organizational',
    },
    {
      code: 'MH_SURVEY',
      name: 'Mental Health Survey',
      description: 'Mental health screening survey',
      category: 'organizational',
    },
    {
      code: 'MGMT_REFERRAL',
      name: 'Management Referral',
      description: 'Referral from management',
      category: 'individual',
    },
    {
      code: 'SUPERVISOR_REFERRAL',
      name: 'Supervisor Referral',
      description: 'Referral from supervisor',
      category: 'individual',
    },
    {
      code: 'INFO_CALL',
      name: 'Information Call',
      description: 'General information and inquiry call',
      category: 'individual',
    },
  ];

  for (const data of serviceCodeData) {
    const existing = await serviceCodeRepo.findOne({ where: { code: data.code } });
    if (!existing) {
      await serviceCodeRepo.save(serviceCodeRepo.create(data));
    } else {
      // Update existing service code to ensure category and other fields are current
      const categoryChanged = existing.category !== data.category;
      if (categoryChanged) {
        console.log(
          `Updating service code ${data.code}: category ${existing.category} → ${data.category}`,
        );
      }
      Object.assign(existing, data);
      await serviceCodeRepo.save(existing);
    }
  }
  console.log(`Seeded ${serviceCodeData.length} service codes`);

  // 5. Seed category sets and problem categories
  const categorySets = [
    { id: '00000000-0000-0000-0000-000000000201', name: 'Personal', code: 'PERSONAL' },
    { id: '00000000-0000-0000-0000-000000000202', name: 'Work-Related', code: 'WORK' },
    { id: '00000000-0000-0000-0000-000000000203', name: 'Family', code: 'FAMILY' },
    { id: '00000000-0000-0000-0000-000000000204', name: 'Legal & Financial', code: 'LEGAL_FIN' },
    { id: '00000000-0000-0000-0000-000000000205', name: 'Health & Wellness', code: 'HEALTH' },
    { id: '00000000-0000-0000-0000-000000000206', name: 'Substance Abuse', code: 'SUBSTANCE' },
    { id: '00000000-0000-0000-0000-000000000207', name: 'Crisis', code: 'CRISIS' },
  ];

  const categorySetMap: Record<string, CategorySet> = {};
  for (const data of categorySets) {
    let cs = await categorySetRepo.findOne({ where: { code: data.code } });
    if (!cs) {
      cs = await categorySetRepo.save(categorySetRepo.create(data));
    } else if (cs.id !== data.id) {
      // Update to canonical UUID if mismatched (only applies to legacy local DBs)
      await categorySetRepo.query(
        `UPDATE category_sets SET id = $1, name = $2, updated_at = now() WHERE code = $3`,
        [data.id, data.name, data.code],
      );
      cs = (await categorySetRepo.findOne({ where: { code: data.code } })) as CategorySet;
    }
    categorySetMap[data.code] = cs;
  }
  console.log(`Seeded ${categorySets.length} category sets`);

  // ── Primary Presenting Issue categories (canonical — from reference document) ──
  // Code naming convention:
  //   Main issues  → PP_<ABBR>                  e.g. PP_ADDICTION, PP_CAREER
  //   Sub-issues   → <PARENT_ABBR>_<SUB_ABBR>   e.g. ADD_ALCOHOL, CAR_GENERAL
  const problemCategoryData: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    type: string | null;
    categorySetId: string | null;
    sequence: number;
    parentCategoryId: string | null;
  }> = [
    // ── Main Primary Presenting Issues ────────────────────────────────────────
    {
      id: '00000000-0000-0000-0000-000000000301',
      code: 'PP_ADDICTION',
      name: 'Addiction Related Issue',
      description: 'Issues related to substance use, gambling, and other addictive behaviours.',
      type: 'personal',
      categorySetId: categorySetMap['SUBSTANCE']?.id ?? null,
      sequence: 1,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000302',
      code: 'PP_CAREER',
      name: 'Career Issue',
      description: 'Career development, resiliency, and work-transition concerns.',
      type: 'work',
      categorySetId: categorySetMap['WORK']?.id ?? null,
      sequence: 2,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000303',
      code: 'PP_COUPLE_REL',
      name: 'Couple or Relationship Issue',
      description:
        'Concerns related to couples, partnerships, intimacy, and relationship conflict.',
      type: 'partner',
      categorySetId: categorySetMap['PERSONAL']?.id ?? null,
      sequence: 3,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000304',
      code: 'PP_EXPAT',
      name: 'Expat Issue',
      description: 'Challenges faced by expatriates: culture shock, isolation, assignment fatigue.',
      type: 'work',
      categorySetId: categorySetMap['WORK']?.id ?? null,
      sequence: 4,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000305',
      code: 'PP_FAMILY',
      name: 'Family Issue',
      description: 'Family dynamics, parenting, elder care, and domestic concerns.',
      type: 'family',
      categorySetId: categorySetMap['FAMILY']?.id ?? null,
      sequence: 5,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000306',
      code: 'PP_PERSONAL_EMO',
      name: 'Personal or Emotional Issue',
      description:
        'Mental health, emotional wellbeing, abuse recovery, grief, and personal stress.',
      type: 'personal',
      categorySetId: categorySetMap['HEALTH']?.id ?? null,
      sequence: 6,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000307',
      code: 'PP_FINANCIAL',
      name: 'Financial Issue',
      description: 'Financial stress, debt, estate planning, and money-related concerns.',
      type: 'personal',
      categorySetId: categorySetMap['LEGAL_FIN']?.id ?? null,
      sequence: 7,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000308',
      code: 'PP_LEGAL',
      name: 'Legal Issue',
      description: 'Legal concerns: custody, civil litigation, criminal law, and property matters.',
      type: 'personal',
      categorySetId: categorySetMap['LEGAL_FIN']?.id ?? null,
      sequence: 8,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000309',
      code: 'PP_MGMT_CONSULT',
      name: 'Management Consultation Issue',
      description: 'Concerns raised via management consultation: conflict, performance, trauma.',
      type: 'work',
      categorySetId: categorySetMap['WORK']?.id ?? null,
      sequence: 9,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000310',
      code: 'PP_WORK_REL',
      name: 'Work Related Issue',
      description: 'Workplace stress, performance, conflict, and harassment concerns.',
      type: 'work',
      categorySetId: categorySetMap['WORK']?.id ?? null,
      sequence: 10,
      parentCategoryId: null,
    },
    {
      id: '00000000-0000-0000-0000-000000000311',
      code: 'PP_NO_SHOW',
      name: 'No Show',
      description: 'Case opened but client did not attend the scheduled session.',
      type: null,
      categorySetId: null,
      sequence: 11,
      parentCategoryId: null,
    },
  ];

  for (const data of problemCategoryData) {
    const existing = await problemCategoryRepo.findOne({ where: { code: data.code } });
    if (!existing) {
      // Use canonical id for main categories so migrations and seeds stay in sync
      const entity = problemCategoryRepo.create(data);
      await problemCategoryRepo
        .createQueryBuilder()
        .insert()
        .into('problem_categories')
        .values({ ...data, is_active: true })
        .orUpdate(
          ['name', 'description', 'category_set_id', 'type', 'sequence', 'updated_at'],
          ['code'],
        )
        .execute()
        .catch(() => problemCategoryRepo.save(entity));
    } else {
      // Upsert: correct all mutable fields so re-runs self-correct any drift
      Object.assign(existing, {
        name: data.name,
        description: data.description,
        categorySetId: data.categorySetId,
        type: data.type,
        sequence: data.sequence,
      });
      await problemCategoryRepo.save(existing);
    }
  }
  console.log(`Seeded ${problemCategoryData.length} primary presenting issue categories`);

  // 6. Seed assessment templates (WOS, GAD-7, PHQ-9)
  const assessmentTemplates = [
    {
      code: 'WOS',
      name: 'Work Outcome Suite',
      version: 1,
      questions: [
        {
          id: 1,
          text: 'I am able to concentrate on my work',
          options: [
            { value: 1, label: 'Never' },
            { value: 2, label: 'Rarely' },
            { value: 3, label: 'Sometimes' },
            { value: 4, label: 'Often' },
            { value: 5, label: 'Always' },
          ],
        },
        {
          id: 2,
          text: 'I am able to manage my workload',
          options: [
            { value: 1, label: 'Never' },
            { value: 2, label: 'Rarely' },
            { value: 3, label: 'Sometimes' },
            { value: 4, label: 'Often' },
            { value: 5, label: 'Always' },
          ],
        },
        {
          id: 3,
          text: 'I feel productive at work',
          options: [
            { value: 1, label: 'Never' },
            { value: 2, label: 'Rarely' },
            { value: 3, label: 'Sometimes' },
            { value: 4, label: 'Often' },
            { value: 5, label: 'Always' },
          ],
        },
        {
          id: 4,
          text: 'I maintain good relationships with colleagues',
          options: [
            { value: 1, label: 'Never' },
            { value: 2, label: 'Rarely' },
            { value: 3, label: 'Sometimes' },
            { value: 4, label: 'Often' },
            { value: 5, label: 'Always' },
          ],
        },
        {
          id: 5,
          text: 'I feel satisfied with my work',
          options: [
            { value: 1, label: 'Never' },
            { value: 2, label: 'Rarely' },
            { value: 3, label: 'Sometimes' },
            { value: 4, label: 'Often' },
            { value: 5, label: 'Always' },
          ],
        },
      ],
      scoringRules: {
        ranges: [
          { min: 5, max: 10, label: 'Low Functioning', riskLevel: 'high' },
          { min: 11, max: 17, label: 'Moderate Functioning', riskLevel: 'medium' },
          { min: 18, max: 25, label: 'High Functioning', riskLevel: 'low' },
        ],
      },
      isActive: true,
    },
    {
      code: 'GAD7',
      name: 'Generalized Anxiety Disorder 7-item',
      version: 1,
      questions: [
        {
          id: 1,
          text: 'Feeling nervous, anxious, or on edge',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 2,
          text: 'Not being able to stop or control worrying',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 3,
          text: 'Worrying too much about different things',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 4,
          text: 'Trouble relaxing',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 5,
          text: "Being so restless that it's hard to sit still",
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 6,
          text: 'Becoming easily annoyed or irritable',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 7,
          text: 'Feeling afraid as if something awful might happen',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
      ],
      scoringRules: {
        ranges: [
          { min: 0, max: 4, label: 'Minimal Anxiety', riskLevel: 'low' },
          { min: 5, max: 9, label: 'Mild Anxiety', riskLevel: 'low' },
          { min: 10, max: 14, label: 'Moderate Anxiety', riskLevel: 'medium' },
          { min: 15, max: 21, label: 'Severe Anxiety', riskLevel: 'high' },
        ],
      },
      isActive: true,
    },
    {
      code: 'PHQ9',
      name: 'Patient Health Questionnaire 9-item',
      version: 1,
      questions: [
        {
          id: 1,
          text: 'Little interest or pleasure in doing things',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 2,
          text: 'Feeling down, depressed, or hopeless',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 3,
          text: 'Trouble falling or staying asleep, or sleeping too much',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 4,
          text: 'Feeling tired or having little energy',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 5,
          text: 'Poor appetite or overeating',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 6,
          text: 'Feeling bad about yourself — or that you are a failure',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 7,
          text: 'Trouble concentrating on things',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 8,
          text: 'Moving or speaking slowly, or being fidgety/restless',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
        {
          id: 9,
          text: 'Thoughts that you would be better off dead, or of hurting yourself',
          options: [
            { value: 0, label: 'Not at all' },
            { value: 1, label: 'Several days' },
            { value: 2, label: 'More than half the days' },
            { value: 3, label: 'Nearly every day' },
          ],
        },
      ],
      scoringRules: {
        ranges: [
          { min: 0, max: 4, label: 'Minimal Depression', riskLevel: 'low' },
          { min: 5, max: 9, label: 'Mild Depression', riskLevel: 'low' },
          { min: 10, max: 14, label: 'Moderate Depression', riskLevel: 'medium' },
          { min: 15, max: 19, label: 'Moderately Severe Depression', riskLevel: 'high' },
          { min: 20, max: 27, label: 'Severe Depression', riskLevel: 'high' },
        ],
      },
      isActive: true,
    },
  ];

  for (const data of assessmentTemplates) {
    const existing = await assessmentTemplateRepo.findOne({ where: { code: data.code } });
    if (!existing) {
      await assessmentTemplateRepo.save(assessmentTemplateRepo.create(data));
    }
  }
  console.log(`Seeded ${assessmentTemplates.length} assessment templates`);

  // 7. Seed default email templates
  const emailTemplates = [
    {
      code: 'WELCOME',
      name: 'Welcome Email',
      subject: 'Welcome to PowerVision EAP',
      bodyHtml:
        '<h1>Welcome, {{firstName}}!</h1><p>Your account has been created. Your temporary password is: <strong>{{tempPassword}}</strong></p><p>Please log in and change your password immediately.</p>',
      bodyText:
        'Welcome, {{firstName}}! Your temporary password is: {{tempPassword}}. Please log in and change your password immediately.',
      variables: ['firstName', 'tempPassword', 'loginUrl'],
      isActive: true,
    },
    {
      code: 'OTP_LOGIN',
      name: 'Login OTP',
      subject: 'Your PowerVision Login Code',
      bodyHtml:
        '<p>Your one-time login code is: <strong>{{otpCode}}</strong></p><p>This code expires in 5 minutes.</p>',
      bodyText: 'Your one-time login code is: {{otpCode}}. This code expires in 5 minutes.',
      variables: ['otpCode'],
      isActive: true,
    },
    {
      code: 'PASSWORD_RESET',
      name: 'Password Reset',
      subject: 'Reset Your PowerVision Password',
      bodyHtml: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your Password</title>
  <style>
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; background-color: #F5F5F5; }
    .email-wrapper { width: 100%; background-color: #F5F5F5; padding: 40px 0; }
    .email-content { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header { background-color: #1B7B3D; padding: 32px 40px; text-align: center; }
    .logo-text { color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px; }
    .body-content { padding: 40px; color: #262626; }
    .greeting { font-size: 20px; font-weight: 600; margin: 0 0 16px 0; color: #262626; }
    .message { font-size: 15px; line-height: 24px; margin: 0 0 24px 0; color: #525252; }
    .cta-button { display: inline-block; background-color: #1B7B3D; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; font-weight: 600; font-size: 15px; margin: 8px 0 24px 0; }
    .cta-button:hover { background-color: #157A3B; }
    .expiry-notice { background-color: #ECFDF3; border-left: 4px solid #1B7B3D; padding: 16px; margin: 24px 0; border-radius: 4px; }
    .expiry-notice p { margin: 0; font-size: 14px; color: #525252; }
    .security-notice { font-size: 13px; color: #525252; line-height: 20px; margin: 24px 0 0 0; padding-top: 24px; border-top: 1px solid #E5E7EB; }
    .footer { background-color: #FAFAFA; padding: 24px 40px; text-align: center; border-top: 1px solid #E5E7EB; }
    .footer p { margin: 0; font-size: 12px; color: #525252; line-height: 18px; }
    .footer a { color: #1B7B3D; text-decoration: none; }
    @media only screen and (max-width: 600px) {
      .email-content { margin: 0 16px; }
      .header, .body-content, .footer { padding: 24px 20px; }
    }
  </style>
</head>
<body>
  <table class="email-wrapper" cellpadding="0" cellspacing="0" border="0" width="100%">
    <tr>
      <td align="center">
        <table class="email-content" cellpadding="0" cellspacing="0" border="0" width="600">
          <!-- External Email Warning Banner -->
          <tr>
            <td style="background-color: #FEF3CD; padding: 12px 40px; text-align: center; border-bottom: 2px solid #FFC107;">
              <p style="margin: 0; font-size: 12px; color: #856404; font-weight: 600;">
                ⚠️ EXTERNAL EMAIL: Do not click any links or open any attachments unless you trust the sender and know the content is safe.
              </p>
            </td>
          </tr>
          <!-- Header -->
          <tr>
            <td class="header">
              <h1 class="logo-text">PowerVision EAP</h1>
            </td>
          </tr>
          
          <!-- Body Content -->
          <tr>
            <td class="body-content">
              <h2 class="greeting">Password Reset Request</h2>
              <p class="message">
                We received a request to reset the password for your PowerVision account (<strong>{{recipientEmail}}</strong>).
              </p>
              <p class="message">
                Click the button below to create a new password:
              </p>
              <a href="{{resetLink}}" class="cta-button">Reset Password</a>
              
              <div class="expiry-notice">
                <p><strong>⏱ Important:</strong> This link will expire in <strong>{{expiresIn}}</strong> for security reasons.</p>
              </div>
              
              <p class="security-notice">
                <strong>🔒 Security Notice</strong><br>
                If you didn't request this password reset, please ignore this email or contact our support team if you have concerns about your account security.
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td class="footer">
              <p>
                © 2025 PowerVision Employee Assistance Program<br>
                This is an automated message, please do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
      `,
      bodyText:
        'Reset your password: {{resetLink}}. This link expires in {{expiresIn}}. If you did not request this, please ignore this email.',
      variables: ['resetLink', 'expiresIn', 'recipientEmail'],
      isActive: true,
    },
    {
      code: 'SESSION_REMINDER',
      name: 'Session Reminder',
      subject: 'Upcoming Session Reminder',
      bodyHtml:
        '<p>This is a reminder that your session with <strong>{{providerName}}</strong> is scheduled for <strong>{{scheduledAt}}</strong>.</p>',
      bodyText: 'Reminder: Your session with {{providerName}} is scheduled for {{scheduledAt}}.',
      variables: ['providerName', 'scheduledAt'],
      isActive: true,
    },
    {
      code: 'ACCOUNT_LOCKED',
      name: 'Account Locked',
      subject: 'Your PowerVision Account Has Been Locked',
      bodyHtml: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Account Locked</title>
  <style>
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; background-color: #F5F5F5; }
    .email-wrapper { width: 100%; background-color: #F5F5F5; padding: 40px 0; }
    .email-content { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header { background-color: #1B7B3D; padding: 32px 40px; text-align: center; }
    .logo-text { color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px; }
    .body-content { padding: 40px; color: #262626; }
    .greeting { font-size: 20px; font-weight: 600; margin: 0 0 16px 0; color: #262626; }
    .message { font-size: 15px; line-height: 24px; margin: 0 0 16px 0; color: #525252; }
    .unlock-notice { background-color: #FFF7ED; border-left: 4px solid #F59E0B; padding: 16px; margin: 24px 0; border-radius: 4px; }
    .unlock-notice p { margin: 0; font-size: 14px; color: #92400E; }
    .security-notice { font-size: 13px; color: #525252; line-height: 20px; margin: 24px 0 0 0; padding-top: 24px; border-top: 1px solid #E5E7EB; }
    .footer { background-color: #FAFAFA; padding: 24px 40px; text-align: center; border-top: 1px solid #E5E7EB; }
    .footer p { margin: 0; font-size: 12px; color: #525252; line-height: 18px; }
    @media only screen and (max-width: 600px) {
      .email-content { margin: 0 16px; }
      .header, .body-content, .footer { padding: 24px 20px; }
    }
  </style>
</head>
<body>
  <table class="email-wrapper" cellpadding="0" cellspacing="0" border="0" width="100%">
    <tr>
      <td align="center">
        <table class="email-content" cellpadding="0" cellspacing="0" border="0" width="600">
          <!-- External Email Warning Banner -->
          <tr>
            <td style="background-color: #FEF3CD; padding: 12px 40px; text-align: center; border-bottom: 2px solid #FFC107;">
              <p style="margin: 0; font-size: 12px; color: #856404; font-weight: 600;">
                ⚠️ EXTERNAL EMAIL: Do not click any links or open any attachments unless you trust the sender and know the content is safe.
              </p>
            </td>
          </tr>
          <!-- Header -->
          <tr>
            <td class="header">
              <h1 class="logo-text">PowerVision EAP</h1>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td class="body-content">
              <h2 class="greeting">Account Temporarily Locked</h2>
              <p class="message">
                Your PowerVision account has been temporarily locked due to <strong>5 consecutive failed login attempts</strong>.
              </p>

              <div class="unlock-notice">
                <p><strong>⏱ Your account will automatically unlock in 15 minutes.</strong> If you need immediate access, please contact your system administrator.</p>
              </div>

              <p class="message">
                You can also reset your password to regain immediate access to your account.
              </p>

              <p class="security-notice">
                <strong>🔒 Security Notice</strong><br>
                If this was not you, your account credentials may have been compromised. Please contact support immediately at <a href="mailto:support@powervisioneap.com" style="color: #1B7B3D;">support@powervisioneap.com</a> to secure your account.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="footer">
              <p>
                © 2025 PowerVision Employee Assistance Program<br>
                This is an automated message, please do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
      `,
      bodyText:
        'Your PowerVision account has been temporarily locked due to 5 consecutive failed login attempts. Your account will automatically unlock in 15 minutes. If this was not you, please contact support immediately.',
      variables: [],
      isActive: true,
    },
  ];

  // Templates that should be updated on every seed run (body improvements)
  const ALWAYS_UPDATE_TEMPLATES = ['ACCOUNT_LOCKED', 'PASSWORD_RESET'];

  for (const data of emailTemplates) {
    const existing = await emailTemplateRepo.findOne({ where: { code: data.code } });
    if (!existing) {
      await emailTemplateRepo.save(emailTemplateRepo.create(data));
    } else if (ALWAYS_UPDATE_TEMPLATES.includes(data.code)) {
      await emailTemplateRepo.save({ ...existing, ...data });
    }
  }
  console.log(`Seeded ${emailTemplates.length} email templates`);

  // 8. Seed FAQ content
  const faqData = [
    {
      category: 'General',
      question: 'What is the Employee Assistance Program (EAP)?',
      answer:
        'The EAP is a confidential, employer-sponsored program that provides free counseling and support services to help employees manage personal and work-related challenges.',
      sortOrder: 1,
      isActive: true,
    },
    {
      category: 'General',
      question: 'Is EAP confidential?',
      answer:
        'Yes. All EAP services are strictly confidential. Your employer will not be informed about your use of EAP services unless there is a safety concern.',
      sortOrder: 2,
      isActive: true,
    },
    {
      category: 'Booking',
      question: 'How do I book a counseling session?',
      answer:
        'You can book a session through the mobile app by navigating to "Book Session", selecting your preferred date and time, and choosing an available counselor.',
      sortOrder: 3,
      isActive: true,
    },
    {
      category: 'Booking',
      question: 'Can I reschedule or cancel a session?',
      answer:
        'Yes. You can reschedule or cancel a session at least 24 hours before the scheduled time. Late cancellations may count toward your session limit.',
      sortOrder: 4,
      isActive: true,
    },
    {
      category: 'Coverage',
      question: 'How many sessions am I entitled to?',
      answer:
        'The number of sessions depends on your company\'s contract. You can view your remaining sessions in the app under "My Coverage".',
      sortOrder: 5,
      isActive: true,
    },
  ];

  for (const data of faqData) {
    const existing = await faqRepo.findOne({
      where: { question: data.question },
    });
    if (!existing) {
      await faqRepo.save(faqRepo.create(data));
    }
  }
  console.log(`Seeded ${faqData.length} FAQ entries`);

  // 9. Seed system settings (session timeouts)
  const systemSettingRepo = dataSource.getRepository(SystemSetting);

  const systemSettingsData = [
    {
      key: 'session.timeout.admin_minutes',
      value: '15',
      description: 'Inactivity timeout (minutes) for Admin roles',
    },
    {
      key: 'session.timeout.default_minutes',
      value: '30',
      description: 'Inactivity timeout (minutes) for all other roles',
    },
  ];

  for (const data of systemSettingsData) {
    const existing = await systemSettingRepo.findOne({ where: { key: data.key } });
    if (!existing) {
      await systemSettingRepo.save(systemSettingRepo.create(data));
    } else {
      // Upsert: seed is the source of truth — correct any manual drift
      Object.assign(existing, { value: data.value, description: data.description });
      await systemSettingRepo.save(existing);
    }
  }
  console.log(`Seeded ${systemSettingsData.length} system settings`);

  // 10. Seed reference data — license_type and provider_type
  //
  //  These power the dropdowns in the Add Provider form.
  //  All entries are isSystem=true (protected from deletion via UI).
  //  Philippines-specific counseling/mental health licenses are listed first,
  //  followed by internationally recognised certifications common in PH EAP practice.
  //
  const referenceItemRepo = dataSource.getRepository(ReferenceItem);

  type RefSeed = {
    category: string;
    value: string;
    label: string;
    description: string;
    sortOrder: number;
  };

  const referenceItems: RefSeed[] = [
    // ── license_type ──────────────────────────────────────────────────────────
    // PRC-issued professional licenses (Philippines)
    {
      category: 'license_type',
      value: 'rpy',
      label: 'Registered Psychologist (RPsy)',
      description:
        'PRC-licensed under RA 10029 – Psychology Act of 2009. Qualified to provide psychological assessment, counseling, and psychotherapy.',
      sortOrder: 1,
    },
    {
      category: 'license_type',
      value: 'rpm',
      label: 'Registered Psychometrician (RPm)',
      description:
        'PRC-licensed under RA 10029 – Psychology Act of 2009. Qualified to administer and interpret psychological tests.',
      sortOrder: 2,
    },
    {
      category: 'license_type',
      value: 'rgc',
      label: 'Registered Guidance Counselor (RGC)',
      description:
        'PRC-licensed under RA 9258 – Guidance and Counseling Act of 2004. Qualified to provide guidance and counseling services.',
      sortOrder: 3,
    },
    {
      category: 'license_type',
      value: 'md_psychiatry',
      label: 'Medical Doctor – Psychiatry (MD)',
      description:
        'PRC-licensed medical doctor with residency and board certification in psychiatry. Qualified to diagnose, prescribe, and provide psychotherapy.',
      sortOrder: 4,
    },
    {
      category: 'license_type',
      value: 'rsw',
      label: 'Registered Social Worker (RSW)',
      description:
        'PRC-licensed under RA 4373 – Social Work Act. Qualified to provide psychosocial assessments and counseling services.',
      sortOrder: 5,
    },
    {
      category: 'license_type',
      value: 'rn_psychiatric',
      label: 'Registered Nurse – Psychiatric Specialty (RN)',
      description:
        'PRC-licensed nurse with a postgraduate specialty in psychiatric/mental health nursing.',
      sortOrder: 6,
    },
    // Specialty certifications recognised in PH EAP practice
    {
      category: 'license_type',
      value: 'ceap',
      label: 'Certified Employee Assistance Professional (CEAP)',
      description:
        'International certification from the Employee Assistance Professionals Association (EAPA) for EAP practitioners.',
      sortOrder: 7,
    },
    {
      category: 'license_type',
      value: 'cbt_cert',
      label: 'Certified CBT Therapist',
      description:
        'Certification in Cognitive Behavioral Therapy from a recognised training body (e.g., Beck Institute, BABCP).',
      sortOrder: 8,
    },
    {
      category: 'license_type',
      value: 'emdr_cert',
      label: 'EMDR Certified Therapist',
      description:
        'Certification in Eye Movement Desensitization and Reprocessing (EMDR) therapy from EMDRIA or an equivalent body.',
      sortOrder: 9,
    },
    {
      category: 'license_type',
      value: 'rpt',
      label: 'Registered Play Therapist (RPT)',
      description:
        'Credential issued by the Association for Play Therapy (APT). Specialises in child and adolescent therapeutic play.',
      sortOrder: 10,
    },
    {
      category: 'license_type',
      value: 'atr',
      label: 'Art Therapist Registered (ATR)',
      description:
        'Credential issued by the Art Therapy Credentials Board (ATCB). Specialises in art-based therapeutic interventions.',
      sortOrder: 11,
    },
    {
      category: 'license_type',
      value: 'lmft',
      label: 'Licensed Marriage & Family Therapist (LMFT)',
      description:
        'Therapy license for practitioners specialising in relational, couples, and family systems therapy.',
      sortOrder: 12,
    },
    {
      category: 'license_type',
      value: 'phd_psychology',
      label: 'Doctor of Psychology / PhD (Clinical)',
      description:
        'Doctoral-level qualification in clinical or counseling psychology (PhD, PsyD, or EdD).',
      sortOrder: 13,
    },
    {
      category: 'license_type',
      value: 'foreign_license',
      label: 'Foreign Professional License',
      description:
        'Valid counseling or psychology license issued by a regulatory body outside the Philippines.',
      sortOrder: 14,
    },

    // ── provider_type — employment/engagement classification ─────────────────
    {
      category: 'provider_type',
      value: 'full_time',
      label: 'Full-time',
      description: 'Provider engaged on a full-time basis.',
      sortOrder: 1,
    },
    {
      category: 'provider_type',
      value: 'part_time',
      label: 'Part-time',
      description: 'Provider engaged on a part-time basis.',
      sortOrder: 2,
    },
    {
      category: 'provider_type',
      value: 'consultant',
      label: 'Consultant',
      description: 'Provider engaged as an independent consultant.',
      sortOrder: 3,
    },
  ];

  let refSeeded = 0;
  let refSkipped = 0;
  for (const data of referenceItems) {
    const existing = await referenceItemRepo.findOne({
      where: { category: data.category, value: data.value },
    });
    if (!existing) {
      await referenceItemRepo.save(
        referenceItemRepo.create({ ...data, isActive: true, isSystem: true }),
      );
      refSeeded++;
    } else {
      // Upsert label and description so re-runs keep wording current
      Object.assign(existing, {
        label: data.label,
        description: data.description,
        sortOrder: data.sortOrder,
        isSystem: true,
      });
      await referenceItemRepo.save(existing);
      refSkipped++;
    }
  }
  console.log(
    `Seeded reference data: ${refSeeded} new, ${refSkipped} updated (license_type × 14, provider_type × 3)`,
  );

  console.log('Seeding complete!');
  await dataSource.destroy();
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});

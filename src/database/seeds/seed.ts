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
  type EmailTemplateCategory,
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
import { ROLE_DEFINITIONS, ROLE_PERMISSIONS } from './seed-role-definitions';
import { legacyLevelToFlags } from '../entities/role-permission.entity';

// Load environment variables
dotenv.config();

/**
 * Seed script - Populate database with initial data
 * Run with: npm run db:seed
 *
 * All 42 entities registered for synchronize/migrations.
 * Seeds: roles, permissions, super admin, service codes, problem categories,
 *        screening templates, email templates, FAQ content.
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
      // Phase 9 - Screenings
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
  //  Role definitions are maintained in seed-role-definitions.ts for testability.
  //  Import ROLE_DEFINITIONS above provides the canonical 16-role list.
  //

  const roleMap: Record<string, Role> = {};
  for (const data of ROLE_DEFINITIONS) {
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
  console.log(`Seeded ${ROLE_DEFINITIONS.length} roles`);

  // ── 2. Seed module permissions per role ─────────────────────────────────────
  //
  //  Module keys match the PV Account Matrix column groups.
  //  CMS modules (cols 9-162 in matrix) + Mobile modules (cols 163-204).
  //
  //  Access levels (6-tier, matching matrix NA/N/R/C/W/D):
  //    'none'     = NA – no access
  //    'navigate' = N  – can see menu item, no content
  //    'read'     = R  – full read (implies navigate)
  //    'create'   = C  – can create (implies read)
  //    'write'    = W  – can create + edit (implies create + read)
  //    'full'       = D  – full CRUD incl. delete
  //
  //  Role permissions are maintained in seed-role-definitions.ts for testability.
  //  Access levels are converted to CRUD flags using legacyLevelToFlags().
  //

  for (const [roleName, modulePerms] of Object.entries(ROLE_PERMISSIONS)) {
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

  // 6. Seed screening templates (WOS, GAD-7, PHQ-9)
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
  console.log(`Seeded ${assessmentTemplates.length} screening templates`);

  // 7. Seed default email templates
  const emailTemplates: Array<{
    code: string;
    category: EmailTemplateCategory;
    name: string;
    subject: string;
    bodyHtml: string;
    bodyText: string;
    variables: string[];
    isActive: boolean;
  }> = [
    {
      code: 'WELCOME',
      category: 'account',
      name: 'Welcome Email',
      subject: 'Welcome to PowerVision EAP',
      bodyHtml:
        '<h1>Welcome, {{firstName}}!</h1>' +
        '<p>Your account has been created. Your temporary password is: <strong>{{tempPassword}}</strong></p>' +
        '<p>Please <a href="{{loginUrl}}">log in</a> and change your password immediately.</p>',
      bodyText:
        'Welcome, {{firstName}}! Your temporary password is: {{tempPassword}}. Please log in at {{loginUrl}} and change your password immediately.',
      variables: ['firstName', 'tempPassword', 'loginUrl'],
      isActive: true,
    },
    {
      code: 'OTP_LOGIN',
      category: 'otp',
      name: 'Login OTP',
      subject: 'Your Login Verification Code',
      bodyHtml: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Login Verification Code</title>
  <style>
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; background-color: #F5F5F5; }
    .email-wrapper { width: 100%; background-color: #F5F5F5; padding: 40px 0; }
    .email-content { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header { background-color: #1B7B3D; padding: 32px 40px; text-align: center; }
    .logo-text { color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px; }
    .body-content { padding: 40px; color: #262626; }
    .code-label { font-size: 15px; color: #525252; margin: 0 0 16px 0; }
    .otp-code { font-size: 40px; font-weight: 700; letter-spacing: 10px; color: #1B7B3D; font-family: "Courier New", monospace; margin: 0 0 24px 0; }
    .expiry-notice { background-color: #ECFDF3; border-left: 4px solid #1B7B3D; padding: 16px; margin: 0 0 24px 0; border-radius: 4px; }
    .expiry-notice p { margin: 0; font-size: 14px; color: #525252; }
    .security-notice { font-size: 13px; color: #525252; line-height: 20px; margin: 24px 0 0 0; padding-top: 24px; border-top: 1px solid #E5E7EB; }
    .footer { background-color: #FAFAFA; padding: 24px 40px; text-align: center; border-top: 1px solid #E5E7EB; }
    .footer p { margin: 0; font-size: 12px; color: #525252; line-height: 18px; }
    @media only screen and (max-width: 600px) {
      .email-content { margin: 0 16px; }
      .header, .body-content, .footer { padding: 24px 20px; }
      .otp-code { font-size: 32px; letter-spacing: 6px; }
    }
  </style>
</head>
<body>
  <table class="email-wrapper" cellpadding="0" cellspacing="0" border="0" width="100%">
    <tr>
      <td align="center">
        <table class="email-content" cellpadding="0" cellspacing="0" border="0" width="600">
          <tr>
            <td style="background-color: #FEF3CD; padding: 12px 40px; text-align: center; border-bottom: 2px solid #FFC107;">
              <p style="margin: 0; font-size: 12px; color: #856404; font-weight: 600;">⚠️ EXTERNAL EMAIL: Do not click any links or open any attachments unless you trust the sender and know the content is safe.</p>
            </td>
          </tr>
          <tr>
            <td class="header">
              <h1 class="logo-text">PowerVision EAP</h1>
            </td>
          </tr>
          <tr>
            <td class="body-content">
              <p class="code-label">Your one-time login code is:</p>
              <p class="otp-code">{{otpCode}}</p>
              <div class="expiry-notice">
                <p><strong>⏱ This code expires in 5 minutes.</strong> Do not share it with anyone.</p>
              </div>
              <p class="security-notice">
                <strong>🔒 Security Notice</strong><br>
                If you did not attempt to log in, please ignore this email. Contact support if you have concerns about your account security.
              </p>
            </td>
          </tr>
          <tr>
            <td class="footer">
              <p>This is an automated message from PowerVision EAP. Please do not reply to this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
      bodyText:
        'Your one-time login code is: {{otpCode}}. This code expires in 5 minutes. Do not share this code with anyone.',
      variables: ['otpCode'],
      isActive: true,
    },
    {
      code: 'OTP_PASSWORD_RESET',
      category: 'otp',
      name: 'Password Reset OTP',
      subject: 'Your Password Reset Code',
      bodyHtml: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Password Reset Code</title>
  <style>
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; background-color: #F5F5F5; }
    .email-wrapper { width: 100%; background-color: #F5F5F5; padding: 40px 0; }
    .email-content { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header { background-color: #1B7B3D; padding: 32px 40px; text-align: center; }
    .logo-text { color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px; }
    .body-content { padding: 40px; color: #262626; }
    .code-label { font-size: 15px; color: #525252; margin: 0 0 16px 0; }
    .otp-code { font-size: 40px; font-weight: 700; letter-spacing: 10px; color: #1B7B3D; font-family: "Courier New", monospace; margin: 0 0 24px 0; }
    .expiry-notice { background-color: #ECFDF3; border-left: 4px solid #1B7B3D; padding: 16px; margin: 0 0 24px 0; border-radius: 4px; }
    .expiry-notice p { margin: 0; font-size: 14px; color: #525252; }
    .security-notice { font-size: 13px; color: #525252; line-height: 20px; margin: 24px 0 0 0; padding-top: 24px; border-top: 1px solid #E5E7EB; }
    .footer { background-color: #FAFAFA; padding: 24px 40px; text-align: center; border-top: 1px solid #E5E7EB; }
    .footer p { margin: 0; font-size: 12px; color: #525252; line-height: 18px; }
    @media only screen and (max-width: 600px) {
      .email-content { margin: 0 16px; }
      .header, .body-content, .footer { padding: 24px 20px; }
      .otp-code { font-size: 32px; letter-spacing: 6px; }
    }
  </style>
</head>
<body>
  <table class="email-wrapper" cellpadding="0" cellspacing="0" border="0" width="100%">
    <tr>
      <td align="center">
        <table class="email-content" cellpadding="0" cellspacing="0" border="0" width="600">
          <tr>
            <td style="background-color: #FEF3CD; padding: 12px 40px; text-align: center; border-bottom: 2px solid #FFC107;">
              <p style="margin: 0; font-size: 12px; color: #856404; font-weight: 600;">⚠️ EXTERNAL EMAIL: Do not click any links or open any attachments unless you trust the sender and know the content is safe.</p>
            </td>
          </tr>
          <tr>
            <td class="header">
              <h1 class="logo-text">PowerVision EAP</h1>
            </td>
          </tr>
          <tr>
            <td class="body-content">
              <p class="code-label">Your password reset verification code is:</p>
              <p class="otp-code">{{otpCode}}</p>
              <div class="expiry-notice">
                <p><strong>⏱ This code expires in 5 minutes.</strong> Do not share it with anyone.</p>
              </div>
              <p class="security-notice">
                <strong>🔒 Security Notice</strong><br>
                If you did not request a password reset, please ignore this email. Contact support if you have concerns about your account security.
              </p>
            </td>
          </tr>
          <tr>
            <td class="footer">
              <p>This is an automated message from PowerVision EAP. Please do not reply to this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
      bodyText:
        'Your password reset code is: {{otpCode}}. This code expires in 5 minutes. If you did not request a password reset, please ignore this email.',
      variables: ['otpCode'],
      isActive: true,
    },
    {
      code: 'PASSWORD_RESET',
      category: 'password',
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
                Please click the link below to reset your password:
              </p>
              <a href="{{resetLink}}" class="cta-button">Reset Password</a>
              
              <div class="expiry-notice">
                <p>This link expires in <strong>{{expiresIn}}</strong>.</p>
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
                © 2026 PowerVision Employee Assistance Program<br>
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
      category: 'session',
      name: 'Session Reminder (Not Yet Active)',
      subject: 'Upcoming Session Reminder',
      bodyHtml:
        '<p>This is a reminder that your session with <strong>{{providerName}}</strong> is scheduled for <strong>{{scheduledAt}}</strong>.</p>',
      bodyText: 'Reminder: Your session with {{providerName}} is scheduled for {{scheduledAt}}.',
      variables: ['providerName', 'scheduledAt'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      code: 'APPOINTMENT_CONFIRMATION',
      category: 'session',
      name: 'Appointment Confirmation',
      subject: 'Your Screening Session is Confirmed',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>Your screening session with <strong>{{providerName}}</strong> has been confirmed.</p>' +
        '<p><strong>Date &amp; Time:</strong> {{scheduledAt}}<br>' +
        '<strong>Session Type:</strong> {{sessionType}}</p>' +
        '<p>If you need to reschedule or cancel, please contact your HR team at least 24 hours in advance.</p>',
      bodyText:
        'Dear {{firstName}}, your screening session with {{providerName}} is confirmed for {{scheduledAt}} ({{sessionType}}).',
      variables: ['firstName', 'providerName', 'scheduledAt', 'sessionType', 'location'],
      isActive: true,
    },
    {
      code: 'APPOINTMENT_REMINDER',
      category: 'session',
      name: 'Appointment Reminder',
      subject: 'Session Reminder — {{reminderType}}',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>This is a <strong>{{reminderType}}</strong> reminder about your upcoming session with <strong>{{providerName}}</strong> scheduled for <strong>{{scheduledAt}}</strong>.</p>' +
        '<p>Please be available and on time. If you need to cancel, contact your HR team as soon as possible.</p>',
      bodyText:
        '{{reminderType}} reminder: Your session with {{providerName}} is scheduled for {{scheduledAt}}. Please be available on time.',
      variables: ['firstName', 'providerName', 'scheduledAt', 'reminderType'],
      isActive: true,
    },
    {
      code: 'APPOINTMENT_CANCELLATION',
      category: 'session',
      name: 'Appointment Cancellation (Not Yet Active)',
      subject: 'Your Screening Session Has Been Cancelled',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>We regret to inform you that your screening session with <strong>{{providerName}}</strong> scheduled for <strong>{{scheduledAt}}</strong> has been cancelled.</p>' +
        '<p><strong>Reason:</strong> {{cancellationReason}}</p>' +
        '<p>Please contact your HR team to reschedule at your earliest convenience.</p>',
      bodyText:
        'Dear {{firstName}}, your screening session with {{providerName}} scheduled for {{scheduledAt}} has been cancelled. Reason: {{cancellationReason}}. Please contact HR to reschedule.',
      variables: ['firstName', 'providerName', 'scheduledAt', 'cancellationReason'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      code: 'APPOINTMENT_RESCHEDULED',
      category: 'session',
      name: 'Appointment Rescheduled (Not Yet Active)',
      subject: 'Your Screening Session Has Been Rescheduled',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>Your screening session with <strong>{{providerName}}</strong> has been rescheduled.</p>' +
        '<p><strong>Original Date:</strong> {{originalDate}}<br>' +
        '<strong>New Date:</strong> {{newDate}}</p>' +
        '<p>Please update your calendar accordingly. If this change does not work for you, please contact your HR team as soon as possible.</p>',
      bodyText:
        'Dear {{firstName}}, your screening session with {{providerName}} has been rescheduled from {{originalDate}} to {{newDate}}. Please update your calendar.',
      variables: ['firstName', 'providerName', 'originalDate', 'newDate'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      code: 'NO_SHOW_NOTIFICATION',
      category: 'session',
      name: 'No-Show Notification (Not Yet Active)',
      subject: 'Missed Screening Session — Action Required',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>Our records show that you did not attend your scheduled screening session with <strong>{{providerName}}</strong> on <strong>{{scheduledAt}}</strong>.</p>' +
        '<p>If you were unable to attend due to an emergency, please contact your HR team to reschedule. Consistent attendance helps ensure you receive the support you need.</p>',
      bodyText:
        'Dear {{firstName}}, you missed your screening session with {{providerName}} on {{scheduledAt}}. Please contact HR to reschedule.',
      variables: ['firstName', 'providerName', 'scheduledAt'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      code: 'FOLLOWUP_SCHEDULE',
      category: 'session',
      name: 'Follow-Up Session Scheduled (Not Yet Active)',
      subject: 'Your Follow-Up Screening Session is Scheduled',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>A follow-up screening session has been scheduled for you with <strong>{{providerName}}</strong>.</p>' +
        '<p><strong>Date:</strong> {{followupDate}}<br>' +
        '<strong>Session Type:</strong> {{sessionType}}</p>' +
        '<p>Please be available at the scheduled time. If you have any questions, reach out to your HR team.</p>',
      bodyText:
        'Dear {{firstName}}, a follow-up screening session ({{sessionType}}) has been scheduled with {{providerName}} on {{followupDate}}.',
      variables: ['firstName', 'providerName', 'followupDate', 'sessionType'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      code: 'SESSION_COMPLETION',
      category: 'session',
      name: 'Session Completion (Not Yet Active)',
      subject: 'Your Screening Session is Complete',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>Thank you for attending your screening session with <strong>{{providerName}}</strong> on <strong>{{sessionDate}}</strong>.</p>' +
        '<p><strong>Session Type:</strong> {{sessionType}}</p>' +
        '<p>Your participation is an important step in your wellness journey. Our team will follow up if any further sessions are recommended.</p>',
      bodyText:
        'Dear {{firstName}}, your screening session ({{sessionType}}) with {{providerName}} on {{sessionDate}} has been marked complete. Thank you for your participation.',
      variables: ['firstName', 'providerName', 'sessionDate', 'sessionType'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      code: 'REENGAGEMENT_REMINDER',
      category: 'session',
      name: 'Re-engagement Reminder (Not Yet Active)',
      subject: "We're Here for You — Schedule Your Next Session",
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>It has been a while since your last session on <strong>{{lastSessionDate}}</strong>. {{companyName}} cares about your well-being and wants to ensure you have the support you need.</p>' +
        '<p>Please contact your HR team or EAP coordinator to schedule your next session. Our counselors are ready to help.</p>',
      bodyText:
        'Dear {{firstName}}, we noticed it has been a while since your last session on {{lastSessionDate}}. {{companyName}} encourages you to reconnect with our EAP services. Please contact HR to schedule your next session.',
      variables: ['firstName', 'lastSessionDate', 'companyName'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      code: 'NEW_COUNSELOR_ASSIGNED',
      category: 'session',
      name: 'New Counselor Assigned (Not Yet Active)',
      subject: 'Your EAP Counselor Has Been Assigned',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>We are pleased to inform you that a counselor has been assigned to support you through the EAP.</p>' +
        '<p><strong>Counselor:</strong> {{providerName}}<br>' +
        '<strong>Specializations:</strong> {{specializations}}<br>' +
        '<strong>Contact Email:</strong> {{contactEmail}}</p>' +
        '<p>Your counselor will reach out to schedule your first session. In the meantime, feel free to reach out to them at the email address above.</p>',
      bodyText:
        'Dear {{firstName}}, {{providerName}} has been assigned as your EAP counselor (specializations: {{specializations}}). Contact: {{contactEmail}}.',
      variables: ['firstName', 'providerName', 'specializations', 'contactEmail'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      code: 'POST_TEST_SCREENING',
      category: 'session',
      name: 'Post-Test Screening (Not Yet Active)',
      subject: 'Your Screening Results Are Ready',
      bodyHtml:
        '<p>Dear {{firstName}},</p>' +
        '<p>Your screening <strong>{{screeningName}}</strong> completed on <strong>{{completionDate}}</strong> has been reviewed.</p>' +
        '<p><strong>Summary:</strong> {{resultSummary}}</p>' +
        '<p>Our team will follow up with any recommended next steps. If you have questions about your screening results, please contact your HR team or EAP coordinator.</p>',
      bodyText:
        'Dear {{firstName}}, your screening "{{screeningName}}" (completed {{completionDate}}) has been reviewed. Summary: {{resultSummary}}. Our team will follow up with next steps.',
      variables: ['firstName', 'screeningName', 'completionDate', 'resultSummary'],
      isActive: false, // Placeholder — no trigger wired yet
    },
    {
      // Wired to POST /critical-cases/:id/notify — activated Sprint 3
      code: 'CRITICAL_CASE_ALERT',
      category: 'critical_case',
      name: 'Critical Case Alert',
      subject: '⚠️ Critical Case Alert — Immediate Attention Required',
      bodyHtml:
        '<p><strong>⚠️ CRITICAL CASE ALERT</strong></p>' +
        '<p>Case <strong>{{caseNumber}}</strong> has been flagged as <strong>{{riskLevel}}</strong> risk and requires immediate attention.</p>' +
        '<p><strong>Assigned Counselor:</strong> {{assignedCounselor}}<br>' +
        '<strong>Escalated By:</strong> {{escalatedBy}}</p>' +
        '<p>Please log into PowerVision EAP and review this case immediately.</p>',
      bodyText:
        'CRITICAL CASE ALERT: Case {{caseNumber}} ({{riskLevel}} risk) requires immediate attention. Assigned to {{assignedCounselor}}. Escalated by {{escalatedBy}}.',
      variables: ['caseNumber', 'riskLevel', 'assignedCounselor', 'escalatedBy'],
      isActive: true, // Active — manual notify() trigger wired in Sprint 3
    },
    {
      code: 'CONTRACT_EXPIRY_ALERT',
      category: 'contract',
      name: 'Contract Expiry Alert',
      subject: 'Contract Expiry Notice — {{contractNumber}}',
      bodyHtml:
        '<p>Dear {{recipientName}},</p>' +
        '<p>Contract <strong>{{contractNumber}}</strong> for account ' +
        '<strong>{{accountName}}</strong> will expire in ' +
        '<strong>{{daysUntilExpiry}} day(s)</strong> on ' +
        '<strong>{{expiryDate}}</strong>.</p>' +
        '<p>Please take action to renew or extend this contract.</p>',
      bodyText:
        'Dear {{recipientName}}, contract {{contractNumber}} for account {{accountName}} ' +
        'will expire in {{daysUntilExpiry}} day(s) on {{expiryDate}}. ' +
        'Please take action to renew or extend this contract.',
      variables: [
        'recipientName',
        'contractNumber',
        'accountName',
        'daysUntilExpiry',
        'expiryDate',
      ],
      isActive: true,
    },
    {
      code: 'LICENSE_EXPIRY_ALERT',
      category: 'license',
      name: 'License Expiry Alert',
      subject: 'License Expiry Notice — {{licenseType}} #{{licenseNumber}}',
      bodyHtml:
        '<p>Dear {{providerName}},</p>' +
        '<p>Your <strong>{{licenseType}}</strong> license ' +
        '(<strong>{{licenseNumber}}</strong>) will expire on ' +
        '<strong>{{expirationDate}}</strong> ' +
        '(<strong>{{daysRemaining}} day(s)</strong> remaining).</p>' +
        '<p>Please renew before expiration to avoid service disruption.</p>',
      bodyText:
        'Dear {{providerName}}, your {{licenseType}} license ({{licenseNumber}}) ' +
        'will expire on {{expirationDate}} ({{daysRemaining}} day(s) remaining). ' +
        'Please renew before expiration to avoid service disruption.',
      variables: [
        'providerName',
        'licenseNumber',
        'licenseType',
        'expirationDate',
        'daysRemaining',
      ],
      isActive: true,
    },
    {
      code: 'ACCOUNT_LOCKED',
      category: 'account',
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
              <h2 class="greeting">Hi {{firstName}}, Your Account Has Been Locked</h2>
              <p class="message">
                Your PowerVision account has been temporarily locked due to <strong>5 consecutive failed login attempts</strong>.
              </p>

              <div class="unlock-notice">
                <p><strong>⏱ Your account will automatically unlock in {{lockDuration}}.</strong> If you need immediate access, please contact your system administrator.</p>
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
                © 2026 PowerVision Employee Assistance Program<br>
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
        'Hi {{firstName}}, your PowerVision account has been temporarily locked due to 5 consecutive failed login attempts. Your account will automatically unlock in {{lockDuration}}. If this was not you, please contact support immediately.',
      variables: ['firstName', 'lockDuration'],
      isActive: true,
    },
  ];

  // Templates that should be updated on every seed run (body improvements)
  // Templates re-seeded on every seed run (body/status improvements)
  const ALWAYS_UPDATE_TEMPLATES = [
    'ACCOUNT_LOCKED',
    'PASSWORD_RESET',
    'CRITICAL_CASE_ALERT',
    'OTP_PASSWORD_RESET',
    'CONTRACT_EXPIRY_ALERT',
    'LICENSE_EXPIRY_ALERT',
    'WELCOME',
    'APPOINTMENT_REMINDER',
    // Placeholder templates — ensure isActive: false is enforced on re-seed
    'SESSION_REMINDER',
    'APPOINTMENT_CANCELLATION',
    'APPOINTMENT_RESCHEDULED',
    'NO_SHOW_NOTIFICATION',
    'FOLLOWUP_SCHEDULE',
    'SESSION_COMPLETION',
    'REENGAGEMENT_REMINDER',
    'NEW_COUNSELOR_ASSIGNED',
    'POST_TEST_SCREENING',
  ];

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

    // ── provider_type — role / specialty classification ───────────────────────
    {
      category: 'provider_type',
      value: 'eap_counselor',
      label: 'EAP Counselor',
      description: 'Employee Assistance Program counselor providing direct counseling services.',
      sortOrder: 1,
    },
    {
      category: 'provider_type',
      value: 'life_coach',
      label: 'Life Coach',
      description: 'Provider specializing in life coaching and personal development.',
      sortOrder: 2,
    },
    {
      category: 'provider_type',
      value: 'legal_consultant',
      label: 'Legal Consultant',
      description: 'Provider specializing in legal advice and guidance.',
      sortOrder: 3,
    },
    {
      category: 'provider_type',
      value: 'financial_consultant',
      label: 'Financial Consultant',
      description: 'Provider specializing in financial advice and planning.',
      sortOrder: 4,
    },
    {
      category: 'provider_type',
      value: 'trainer',
      label: 'Trainer',
      description: 'Provider delivering psychoeducation, seminars, and group training.',
      sortOrder: 5,
    },
    {
      category: 'provider_type',
      value: 'consultant_training',
      label: 'Consultant - Training',
      description: 'Consultant provider focused on organizational training and development.',
      sortOrder: 6,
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
    `Seeded reference data: ${refSeeded} new, ${refSkipped} updated (license_type × 14, provider_type × 6)`,
  );

  console.log('Seeding complete!');
  await dataSource.destroy();
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});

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
    ],
    synchronize: false,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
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

  // 1. Seed default roles
  const defaultRoles = [
    {
      name: 'super_admin',
      displayName: 'Super Admin',
      description: 'Full system access',
      isSystem: true,
    },
    {
      name: 'admin',
      displayName: 'Administrator',
      description: 'System administration',
      isSystem: true,
    },
    {
      name: 'hotline',
      displayName: 'Hotline Agent',
      description: 'Hotline call management',
      isSystem: true,
    },
    {
      name: 'counselor',
      displayName: 'Counselor',
      description: 'Clinical session management',
      isSystem: true,
    },
    {
      name: 'account_manager',
      displayName: 'Account Manager',
      description: 'Client account management',
      isSystem: true,
    },
    {
      name: 'dpo',
      displayName: 'Data Privacy Officer',
      description: 'Data privacy oversight',
      isSystem: true,
    },
    {
      name: 'hr_poc',
      displayName: 'HR Point of Contact',
      description: 'Company HR representative',
      isSystem: true,
    },
    {
      name: 'scheduler',
      displayName: 'Scheduler',
      description: 'Session scheduling',
      isSystem: true,
    },
  ];

  const roleMap: Record<string, Role> = {};
  for (const data of defaultRoles) {
    let role = await roleRepo.findOne({ where: { name: data.name } });
    if (!role) {
      role = await roleRepo.save(roleRepo.create(data));
    }
    roleMap[data.name] = role;
  }
  console.log(`Seeded ${defaultRoles.length} roles`);

  // 2. Seed default permissions per role
  const modules = [
    'users',
    'accounts',
    'employees',
    'cases',
    'sessions',
    'hotline',
    'reports',
    'audit',
    'roles',
    'assessments',
    'import',
    'export',
  ];

  const rolePermissions: Record<string, Record<string, [boolean, boolean, boolean, boolean]>> = {
    super_admin: Object.fromEntries(modules.map((m) => [m, [true, true, true, true]])),
    admin: Object.fromEntries(modules.map((m) => [m, [true, true, true, m !== 'audit']])),
    hotline: {
      hotline: [true, true, true, false],
      cases: [true, true, true, false],
      sessions: [true, true, true, false],
      employees: [false, true, false, false],
      accounts: [false, true, false, false],
    },
    counselor: {
      cases: [false, true, true, false],
      sessions: [false, true, true, false],
      employees: [false, true, false, false],
      assessments: [true, true, false, false],
    },
    account_manager: {
      accounts: [true, true, true, false],
      employees: [false, true, false, false],
      reports: [false, true, false, false],
      import: [true, true, false, false],
      export: [false, true, false, false],
    },
    hr_poc: {
      employees: [false, true, false, false],
      reports: [false, true, false, false],
      export: [false, true, false, false],
    },
    dpo: {
      audit: [false, true, false, false],
      users: [false, true, false, false],
      reports: [false, true, false, false],
    },
    scheduler: {
      sessions: [true, true, true, false],
      cases: [false, true, false, false],
      employees: [false, true, false, false],
    },
  };

  for (const [roleName, modulePerms] of Object.entries(rolePermissions)) {
    const role = roleMap[roleName];
    if (!role) continue;

    for (const [moduleName, [canCreate, canRead, canUpdate, canDelete]] of Object.entries(
      modulePerms,
    )) {
      const existing = await permissionRepo.findOne({
        where: { roleId: role.id, module: moduleName },
      });
      if (!existing) {
        await permissionRepo.save(
          permissionRepo.create({
            roleId: role.id,
            module: moduleName,
            canCreate,
            canRead,
            canUpdate,
            canDelete,
          }),
        );
      }
    }
  }
  console.log('Seeded role permissions');

  // 3. Create super admin user via secure admin setup
  // NOTE: Initial admin account must be created via secure admin-setup script or environment variable.
  // DO NOT hardcode admin credentials in seed file.
  const superAdminRole = roleMap['super_admin'];
  const existingAdmin = await userRepo.findOne({
    where: { email: process.env.ADMIN_EMAIL || 'admin@powervision.com' },
  });

  if (!existingAdmin && process.env.ADMIN_PASSWORD) {
    const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
    const admin = userRepo.create({
      email: process.env.ADMIN_EMAIL || 'admin@powervision.com',
      passwordHash,
      firstName: 'System',
      lastName: 'Administrator',
      role: 'super_admin',
      roleId: superAdminRole?.id || null,
      isActive: true,
      isFirstLogin: true,
    });
    await userRepo.save(admin);
    console.log('Created super admin user via environment configuration');
  } else if (!existingAdmin) {
    console.log(
      'Skipping admin user creation — provide ADMIN_EMAIL and ADMIN_PASSWORD environment variables for initial admin setup',
    );
  } else {
    console.log('Super admin user already exists');
  }

  // 4. Seed default service codes
  const serviceCodeData = [
    {
      code: 'COUNSEL',
      name: 'Individual Counseling',
      description: 'One-on-one counseling session',
      category: 'therapy',
    },
    {
      code: 'GROUP',
      name: 'Group Therapy',
      description: 'Group counseling session',
      category: 'therapy',
    },
    {
      code: 'CRISIS',
      name: 'Crisis Intervention',
      description: 'Immediate crisis support',
      category: 'emergency',
    },
    {
      code: 'ASSESS',
      name: 'Clinical Assessment',
      description: 'Initial clinical assessment',
      category: 'evaluation',
    },
    {
      code: 'CONSULT',
      name: 'Managerial Consultation',
      description: 'Manager advisory session',
      category: 'consultation',
    },
    {
      code: 'TRAINING',
      name: 'Psychoeducation',
      description: 'Group training or seminar',
      category: 'education',
    },
  ];

  for (const data of serviceCodeData) {
    const existing = await serviceCodeRepo.findOne({ where: { code: data.code } });
    if (!existing) {
      await serviceCodeRepo.save(serviceCodeRepo.create(data));
    }
  }
  console.log(`Seeded ${serviceCodeData.length} service codes`);

  // 5. Seed category sets and problem categories
  const categorySets = [
    { name: 'Personal', code: 'PERSONAL' },
    { name: 'Work-Related', code: 'WORK' },
    { name: 'Family', code: 'FAMILY' },
  ];

  const categorySetMap: Record<string, CategorySet> = {};
  for (const data of categorySets) {
    let cs = await categorySetRepo.findOne({ where: { code: data.code } });
    if (!cs) {
      cs = await categorySetRepo.save(categorySetRepo.create(data));
    }
    categorySetMap[data.code] = cs;
  }
  console.log(`Seeded ${categorySets.length} category sets`);

  const problemCategoryData = [
    {
      code: 'STRESS',
      name: 'Stress Management',
      description: 'Work-related stress and burnout',
      type: 'work',
      categorySetId: categorySetMap['WORK']?.id,
    },
    {
      code: 'FAMILY',
      name: 'Family Issues',
      description: 'Family and relationship problems',
      type: 'family',
      categorySetId: categorySetMap['FAMILY']?.id,
    },
    {
      code: 'SUBSTANCE',
      name: 'Substance Abuse',
      description: 'Alcohol and drug issues',
      type: 'personal',
      categorySetId: categorySetMap['PERSONAL']?.id,
    },
    {
      code: 'MENTAL',
      name: 'Mental Health',
      description: 'Depression, anxiety, and other mental health concerns',
      type: 'personal',
      categorySetId: categorySetMap['PERSONAL']?.id,
    },
    {
      code: 'WORK',
      name: 'Work-Life Balance',
      description: 'Work-life balance and career issues',
      type: 'work',
      categorySetId: categorySetMap['WORK']?.id,
    },
    {
      code: 'GRIEF',
      name: 'Grief and Loss',
      description: 'Bereavement and loss',
      type: 'personal',
      categorySetId: categorySetMap['PERSONAL']?.id,
    },
    {
      code: 'FINANCIAL',
      name: 'Financial Concerns',
      description: 'Financial stress and planning',
      type: 'personal',
      categorySetId: categorySetMap['PERSONAL']?.id,
    },
    {
      code: 'LEGAL',
      name: 'Legal Issues',
      description: 'Legal concerns and guidance',
      type: 'personal',
      categorySetId: categorySetMap['PERSONAL']?.id,
    },
  ];

  for (const data of problemCategoryData) {
    const existing = await problemCategoryRepo.findOne({ where: { code: data.code } });
    if (!existing) {
      await problemCategoryRepo.save(problemCategoryRepo.create(data));
    }
  }
  console.log(`Seeded ${problemCategoryData.length} problem categories`);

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
      bodyHtml:
        '<p>Your account has been locked after multiple failed login attempts. Please contact support or wait 15 minutes to try again.</p>',
      bodyText:
        'Your account has been locked after multiple failed login attempts. Please contact support or wait 15 minutes to try again.',
      variables: [],
      isActive: true,
    },
  ];

  for (const data of emailTemplates) {
    const existing = await emailTemplateRepo.findOne({ where: { code: data.code } });
    if (!existing) {
      await emailTemplateRepo.save(emailTemplateRepo.create(data));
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

  console.log('Seeding complete!');
  await dataSource.destroy();
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});

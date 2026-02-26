-- PowerVision EAP Platform - Seed Data
-- Matches current TypeORM entity schema (39 entities)
-- Run: npm run db:seed
-- Date: 2026-02-17

-- ============================================
-- ROLES
-- ============================================

INSERT INTO roles (id, name, display_name, description, is_system, is_active) VALUES
  ('00000000-0000-0000-0000-000000000001', 'admin', 'Administrator', 'System administrator with full access', true, true),
  ('00000000-0000-0000-0000-000000000002', 'case_manager', 'Case Manager', 'EAP case manager', true, true),
  ('00000000-0000-0000-0000-000000000003', 'provider', 'Provider', 'EAP service provider (counselor)', true, true),
  ('00000000-0000-0000-0000-000000000004', 'employee', 'Employee', 'Employee with access to mobile app', true, true),
  ('00000000-0000-0000-0000-000000000005', 'account_admin', 'Account Admin', 'Company HR administrator', true, true)
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- ROLE PERMISSIONS (module + CRUD booleans)
-- ============================================

-- Admin (full access to all modules)
INSERT INTO role_permissions (id, role_id, module, can_create, can_read, can_update, can_delete) VALUES
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'users', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'roles', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'accounts', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'employees', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'cases', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'sessions', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'hotline', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'critical_cases', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'providers', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'assessments', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'reports', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'audit', false, true, false, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'category_sets', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'email_templates', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'surveys', true, true, true, true),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', 'content', true, true, true, true)
ON CONFLICT (role_id, module) DO NOTHING;

-- Case Manager
INSERT INTO role_permissions (id, role_id, module, can_create, can_read, can_update, can_delete) VALUES
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', 'cases', true, true, true, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', 'sessions', true, true, true, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', 'hotline', true, true, true, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', 'critical_cases', true, true, true, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', 'providers', false, true, false, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', 'employees', false, true, false, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', 'assessments', true, true, true, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', 'reports', false, true, false, false)
ON CONFLICT (role_id, module) DO NOTHING;

-- Provider
INSERT INTO role_permissions (id, role_id, module, can_create, can_read, can_update, can_delete) VALUES
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000003', 'cases', false, true, true, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000003', 'sessions', false, true, true, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000003', 'assessments', true, true, false, false)
ON CONFLICT (role_id, module) DO NOTHING;

-- Employee (mobile app - minimal permissions)
INSERT INTO role_permissions (id, role_id, module, can_create, can_read, can_update, can_delete) VALUES
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000004', 'cases', false, true, false, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000004', 'sessions', false, true, false, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000004', 'content', false, true, false, false)
ON CONFLICT (role_id, module) DO NOTHING;

-- Account Admin (company HR)
INSERT INTO role_permissions (id, role_id, module, can_create, can_read, can_update, can_delete) VALUES
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000005', 'employees', true, true, true, false),
  (gen_random_uuid(), '00000000-0000-0000-0000-000000000005', 'reports', false, true, false, false)
ON CONFLICT (role_id, module) DO NOTHING;

-- ============================================
-- DEFAULT USERS (FOR DEVELOPMENT ONLY)
-- Password: Admin@123456 (bcrypt cost 12)
-- nosemgrep: generic.secrets.security.detected-bcrypt-hash.detected-bcrypt-hash -- dev-only seed data with well-known test password, never used in staging/prod
-- ============================================

INSERT INTO users (id, email, password_hash, first_name, last_name, role, role_id, is_active, is_first_login) VALUES
  (
    '20000000-0000-0000-0000-000000000001',
    'admin@powervision.com',
    '$2b$12$Rc.J2o0ii2Tp.roYydJbTeHpuqKoZbVST.qeasmRwBPDX1xMRqWyK', -- nosemgrep: generic.secrets.security.detected-bcrypt-hash.detected-bcrypt-hash -- dev-only test password
    'System', 'Admin',
    'admin', '00000000-0000-0000-0000-000000000001',
    true, false
  ),
  (
    '20000000-0000-0000-0000-000000000002',
    'casemanager@powervision.com',
    '$2b$12$Rc.J2o0ii2Tp.roYydJbTeHpuqKoZbVST.qeasmRwBPDX1xMRqWyK', -- nosemgrep: generic.secrets.security.detected-bcrypt-hash.detected-bcrypt-hash -- dev-only test password
    'Demo', 'CaseManager',
    'manager', '00000000-0000-0000-0000-000000000002',
    true, false
  ),
  (
    '20000000-0000-0000-0000-000000000003',
    'provider@powervision.com',
    '$2b$12$Rc.J2o0ii2Tp.roYydJbTeHpuqKoZbVST.qeasmRwBPDX1xMRqWyK', -- nosemgrep: generic.secrets.security.detected-bcrypt-hash.detected-bcrypt-hash -- dev-only test password
    'Dr. Sarah', 'Johnson',
    'consultant', '00000000-0000-0000-0000-000000000003',
    true, false
  )
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- CATEGORY SETS
-- ============================================

INSERT INTO category_sets (id, name, code, is_active) VALUES
  ('30000000-0000-0000-0000-000000000001', 'Problem Categories', 'PROBLEM', true),
  ('30000000-0000-0000-0000-000000000002', 'Session Types', 'SESSION_TYPE', true),
  ('30000000-0000-0000-0000-000000000003', 'Case Status', 'CASE_STATUS', true),
  ('30000000-0000-0000-0000-000000000004', 'Priority Levels', 'PRIORITY', true),
  ('30000000-0000-0000-0000-000000000005', 'Risk Levels', 'RISK_LEVEL', true),
  ('30000000-0000-0000-0000-000000000006', 'Service Modes', 'SERVICE_MODE', true),
  ('30000000-0000-0000-0000-000000000007', 'Referral Sources', 'REFERRAL_SOURCE', true)
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- EMAIL TEMPLATES (global, no account_id)
-- ============================================

INSERT INTO email_templates (id, code, name, subject, body_html, variables, is_active) VALUES
  (
    '40000000-0000-0000-0000-000000000001',
    'welcome_employee',
    'Welcome Employee',
    'Welcome to PowerVision EAP',
    '<h1>Welcome to PowerVision EAP</h1><p>Dear {{firstName}},</p><p>Welcome to PowerVision Employee Assistance Program. Your account has been created successfully.</p><p>You can access our services through the mobile app or by calling our hotline.</p><p>Best regards,<br>PowerVision Team</p>',
    '["firstName"]',
    true
  ),
  (
    '40000000-0000-0000-0000-000000000002',
    'booking_confirmation',
    'Booking Confirmation',
    'Session Booking Confirmed',
    '<h1>Session Booking Confirmed</h1><p>Dear {{firstName}},</p><p>Your counseling session has been confirmed:</p><ul><li>Date: {{sessionDate}}</li><li>Time: {{sessionTime}}</li><li>Provider: {{providerName}}</li><li>Type: {{sessionType}}</li></ul><p>Best regards,<br>PowerVision Team</p>',
    '["firstName", "sessionDate", "sessionTime", "providerName", "sessionType"]',
    true
  ),
  (
    '40000000-0000-0000-0000-000000000003',
    'otp_verification',
    'OTP Verification',
    'Your PowerVision OTP Code',
    '<h1>Verification Code</h1><p>Your OTP code is: <strong>{{otpCode}}</strong></p><p>This code will expire in 5 minutes.</p><p>If you did not request this code, please ignore this email.</p>',
    '["otpCode"]',
    true
  ),
  (
    '40000000-0000-0000-0000-000000000004',
    'password_reset',
    'Password Reset',
    'Reset Your Password',
    '<h1>Password Reset Request</h1><p>Dear {{firstName}},</p><p>We received a request to reset your password. Click the link below:</p><p><a href="{{resetLink}}">Reset Password</a></p><p>This link will expire in 1 hour.</p>',
    '["firstName", "resetLink"]',
    true
  )
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- FAQS
-- ============================================

INSERT INTO faqs (id, category, question, answer, sort_order, is_active) VALUES
  (
    '50000000-0000-0000-0000-000000000001',
    'General',
    'What is the Employee Assistance Program (EAP)?',
    'The Employee Assistance Program (EAP) is a confidential counseling and support service provided by your employer to help you and your family members deal with personal or work-related challenges.',
    1, true
  ),
  (
    '50000000-0000-0000-0000-000000000002',
    'Privacy',
    'Is the EAP confidential?',
    'Yes, all EAP services are completely confidential. Your employer will not know that you contacted the EAP or what you discussed, except in cases where required by law.',
    2, true
  ),
  (
    '50000000-0000-0000-0000-000000000003',
    'Sessions',
    'How many sessions can I have?',
    'Most employees are entitled to up to 6 counseling sessions per issue per year. Check with your HR department for your company''s specific benefits.',
    3, true
  ),
  (
    '50000000-0000-0000-0000-000000000004',
    'General',
    'Can my family members use the EAP?',
    'Yes, immediate family members living in your household can also access EAP services, including your spouse and dependent children.',
    4, true
  ),
  (
    '50000000-0000-0000-0000-000000000005',
    'Booking',
    'How do I schedule a session?',
    'You can schedule a session through the PowerVision mobile app, by calling our 24/7 hotline, or through the web portal.',
    5, true
  ),
  (
    '50000000-0000-0000-0000-000000000006',
    'Sessions',
    'What types of counseling are available?',
    'We offer video counseling, phone counseling, in-person counseling (at selected locations), and text/chat counseling through the mobile app.',
    6, true
  ),
  (
    '50000000-0000-0000-0000-000000000007',
    'General',
    'What issues can the EAP help with?',
    'The EAP can help with work stress, family issues, mental health concerns, addiction, financial problems, legal issues, relationship problems, grief and loss, trauma, and many other personal challenges.',
    7, true
  ),
  (
    '50000000-0000-0000-0000-000000000008',
    'General',
    'Is there a cost for EAP services?',
    'No, EAP services are provided at no cost to you as part of your employee benefits.',
    8, true
  )
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- DEMO ACCOUNT (FOR TESTING)
-- ============================================

INSERT INTO accounts (id, name, industry, country, company_code, headcount, is_active) VALUES
  (
    '60000000-0000-0000-0000-000000000001',
    'Acme Corporation',
    'Technology',
    'Philippines',
    'ACME-001',
    1000,
    true
  )
ON CONFLICT (id) DO NOTHING;

-- Demo account POC
INSERT INTO account_pocs (id, account_id, code, first_name, last_name, email, phone, designation, is_active) VALUES
  (
    '70000000-0000-0000-0000-000000000001',
    '60000000-0000-0000-0000-000000000001',
    'ACME-HR-001',
    'Jane', 'Smith',
    'hr@acmecorp.com',
    '+63-912-345-6789',
    'HR Director',
    true
  )
ON CONFLICT (id) DO NOTHING;

-- Demo provider
INSERT INTO providers (id, user_id, first_name, last_name, email, phone, license_number, specializations, bio, is_active) VALUES
  (
    '80000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000003',
    'Dr. Sarah', 'Johnson',
    'provider@powervision.com',
    '+63-917-555-5678',
    'PSY-12345',
    'Stress Management, Family Therapy, Mental Health',
    'Licensed psychologist with 10+ years of experience in employee wellness and corporate counseling.',
    true
  )
ON CONFLICT (id) DO NOTHING;

-- Demo provider availability (Monday to Friday, 9 AM - 5 PM)
INSERT INTO provider_availabilities (id, provider_id, day_of_week, start_time, end_time, is_recurring, is_blocked) VALUES
  (gen_random_uuid(), '80000000-0000-0000-0000-000000000001', 1, '09:00:00', '17:00:00', true, false),
  (gen_random_uuid(), '80000000-0000-0000-0000-000000000001', 2, '09:00:00', '17:00:00', true, false),
  (gen_random_uuid(), '80000000-0000-0000-0000-000000000001', 3, '09:00:00', '17:00:00', true, false),
  (gen_random_uuid(), '80000000-0000-0000-0000-000000000001', 4, '09:00:00', '17:00:00', true, false),
  (gen_random_uuid(), '80000000-0000-0000-0000-000000000001', 5, '09:00:00', '17:00:00', true, false)
ON CONFLICT DO NOTHING;

-- ============================================
-- TABLE COMMENTS
-- ============================================

COMMENT ON TABLE roles IS 'Seed: 5 system roles (admin, case_manager, provider, employee, account_admin)';
COMMENT ON TABLE role_permissions IS 'Seed: Module-level CRUD permissions per role';
COMMENT ON TABLE users IS 'Seed: Dev users - admin/casemanager/provider @powervision.com (password: Admin@123456)';
COMMENT ON TABLE email_templates IS 'Seed: Global email templates (welcome, booking, OTP, password reset)';
COMMENT ON TABLE faqs IS 'Seed: 8 FAQ entries for mobile app';

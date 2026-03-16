/**
 * Entity factory functions for testing.
 * Uses synthetic/fake data only (Sec 3.3 compliance).
 */

let counter = 0;
function nextId(): string {
  counter++;
  return `00000000-0000-0000-0000-${String(counter).padStart(12, '0')}`;
}

/**
 * Reset the ID counter between test suites.
 */
export function resetFixtures() {
  counter = 0;
}

export function createUser(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    email: `user-${id.slice(-4)}@test.com`,
    passwordHash: '$2b$10$abcdefghijklmnopqrstuuIvEPVXFYjYnFqjHb.d7d7d7d7d7d7e',
    firstName: 'Test',
    lastName: 'User',
    role: 'admin',
    roleId: null,
    isActive: true,
    isFirstLogin: false,
    mfaEnabled: false,
    passwordChangedAt: null,
    failedLoginAttempts: 0,
    lockedUntil: null,
    entraId: null,
    refreshToken: null,
    createdAt: new Date('2025-01-01'),
    createdBy: null,
    updatedAt: new Date('2025-01-01'),
    updatedBy: null,
    deletedAt: null,
    roleEntity: { adminAccess: false, name: 'admin', permissionsVersion: 1 },
    ...overrides,
  };
}

export function createAccount(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    name: `Test Account ${id.slice(-4)}`,
    code: `ACCT${id.slice(-4)}`,
    companyCode: `CC${id.slice(-4)}`,
    industry: 'Technology',
    isActive: true,
    logoUrl: null,
    secondaryLogoUrl: null,
    faviconUrl: null,
    brandColor: null,
    vatStatus: null,
    tin: null,
    createdAt: new Date('2025-01-01'),
    createdBy: null,
    updatedAt: new Date('2025-01-01'),
    updatedBy: null,
    deletedAt: null,
    ...overrides,
  };
}

export function createEmployee(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    accountId: nextId(),
    employeeNumber: `EMP${id.slice(-4)}`,
    firstName: 'Test',
    lastName: 'Employee',
    email: `emp-${id.slice(-4)}@test.com`,
    phone: '+639170000001',
    department: 'Engineering',
    position: 'Developer',
    isActive: true,
    companyCode: null,
    avatarUrl: null,
    nickname: null,
    gender: null,
    dateOfBirth: null,
    civilStatus: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    passwordHash: null,
    createdAt: new Date('2025-01-01'),
    createdBy: null,
    updatedAt: new Date('2025-01-01'),
    updatedBy: null,
    deletedAt: null,
    ...overrides,
  };
}

export function createProvider(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    firstName: 'Dr. Test',
    lastName: 'Provider',
    email: `provider-${id.slice(-4)}@test.com`,
    phone: '+639170000002',
    specialization: 'Clinical Psychology',
    licenseNumber: `LIC${id.slice(-4)}`,
    isActive: true,
    credentials: null,
    photoUrl: null,
    bio: null,
    maxCaseload: 20,
    createdAt: new Date('2025-01-01'),
    createdBy: null,
    updatedAt: new Date('2025-01-01'),
    updatedBy: null,
    deletedAt: null,
    ...overrides,
  };
}

export function createCase(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    caseNumber: `CASE-${id.slice(-4)}`,
    employeeId: nextId(),
    accountId: nextId(),
    status: 'open',
    priority: 'normal',
    createdAt: new Date('2025-01-01'),
    createdBy: null,
    updatedAt: new Date('2025-01-01'),
    updatedBy: null,
    deletedAt: null,
    ...overrides,
  };
}

export function createSession(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    caseId: nextId(),
    providerId: nextId(),
    scheduledAt: new Date('2025-06-15T10:00:00Z'),
    sessionNumber: 1,
    sessionType: 'face_to_face',
    status: 'scheduled',
    attendance: null,
    cancellationReason: null,
    cancelledBy: null,
    followUpRequired: false,
    followUpNotes: null,
    noShowNotes: null,
    problemCategoryId: null,
    createdAt: new Date('2025-01-01'),
    createdBy: null,
    updatedAt: new Date('2025-01-01'),
    updatedBy: null,
    deletedAt: null,
    ...overrides,
  };
}

export function createRole(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    name: `role-${id.slice(-4)}`,
    displayName: `Test Role ${id.slice(-4)}`,
    description: 'Test role description',
    isSystem: false,
    permissions: [],
    createdAt: new Date('2025-01-01'),
    createdBy: null,
    updatedAt: new Date('2025-01-01'),
    updatedBy: null,
    deletedAt: null,
    ...overrides,
  };
}

export function createOtp(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    userId: nextId(),
    code: '123456',
    type: 'login_mfa' as const,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    isUsed: false,
    attempts: 0,
    createdAt: new Date('2025-01-01'),
    ...overrides,
  };
}

export function createContract(overrides: Record<string, any> = {}) {
  const id = nextId();
  return {
    id,
    accountId: nextId(),
    contractNumber: `CON-${id.slice(-4)}`,
    startDate: new Date('2025-01-01'),
    endDate: new Date('2025-12-31'),
    status: 'active',
    sessionLimit: 10,
    contractedHeadcount: 0,
    billingFrequency: null,
    billingTiming: null,
    postEmploymentSessionsAllowed: null,
    casesCompletionWindowMonths: null,
    isExtension: false,
    createdAt: new Date('2025-01-01'),
    createdBy: null,
    updatedAt: new Date('2025-01-01'),
    updatedBy: null,
    deletedAt: null,
    ...overrides,
  };
}

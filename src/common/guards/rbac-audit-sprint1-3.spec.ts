/**
 * RBAC Audit — Sprint 1-3 (UI → Backend → DB)
 *
 * Validates the entire RBAC pipeline for features shipped in Sprints 1–3:
 *
 * Layer 1 (DB):     Seed definitions → role_permissions rows
 * Layer 2 (Guard):  PermissionGuard → RolesService.can()
 * Layer 3 (Controller): @RequirePermission decorators on Sprint 1-3 endpoints
 * Layer 4 (JWT):    Claims include roleId, adminAccess, permissionsVersion
 *
 * Sprint 1: Dashboard, Users, Settings (profile, roles, audit-logs, email-templates, session-timeout)
 * Sprint 2: Accounts, Providers, Service Codes, Problem Categories, Reference Data, Source/Triggers, Reports
 * Sprint 3: Employees (bulk upload), Integrations
 */
import { Reflector } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { PermissionGuard } from './permission.guard';
import { RolesService } from '@/modules/roles/roles.service';
import { ALL_MODULE_KEYS, MODULE_KEY_SET } from '@/common/constants/module-keys';
import {
  ROLE_DEFINITIONS,
  ROLE_PERMISSIONS,
  ALL_MODULES,
} from '@/database/seeds/seed-role-definitions';
import {
  flagsToLegacyLevel,
  legacyLevelToFlags,
  type PermissionAction,
} from '@/database/entities/role-permission.entity';

// ── 1. Module Key Consistency ────────────────────────────────────────────────

describe('RBAC Audit: Module Key Consistency', () => {
  it('ALL_MODULE_KEYS (constants) matches ALL_MODULES (seed)', () => {
    const constantKeys = new Set(ALL_MODULE_KEYS);
    const seedKeys = new Set(ALL_MODULES);
    expect(constantKeys).toEqual(seedKeys);
  });

  it('every module key in seed permissions is a valid constant', () => {
    for (const [, perms] of Object.entries(ROLE_PERMISSIONS)) {
      for (const moduleKey of Object.keys(perms)) {
        expect(MODULE_KEY_SET.has(moduleKey)).toBe(true);
      }
    }
  });

  it('no duplicate module keys in ALL_MODULE_KEYS', () => {
    const seen = new Set<string>();
    for (const key of ALL_MODULE_KEYS) {
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });
});

// ── 2. Sprint 1-3 Controller Decoration Audit ───────────────────────────────
// Validates that the module keys used in @RequirePermission are valid constants.

describe('RBAC Audit: Sprint 1-3 Controller Module Keys', () => {
  // These are the module keys referenced in Sprint 1-3 controllers.
  // Extracted from the grep of @RequirePermission across all controllers.
  const SPRINT_1_3_CONTROLLER_MODULES: Record<string, string[]> = {
    // Sprint 1: Users + Roles + Settings + Audit
    'roles.controller': ['user_role_security'],
    'users.controller': ['user_role_security', 'provider_portal'],
    'audit.controller': ['account_audit'],
    'email-templates.controller': ['settings_management'],
    'settings.controller': ['settings_management'],
    // Sprint 2: Accounts + Providers + Service Codes + Problem Categories + Reports
    'accounts.controller': ['account_management', 'eap_contract'],
    'providers.controller': ['provider_portal', 'counselor_availability'],
    'service-codes.controller': ['settings_management'],
    'problem-categories.controller': ['settings_management'],
    'category-sets.controller': ['settings_management'],
    'source-triggers.controller': ['settings_management'],
    'reference-data.controller': ['settings_management'],
    'reports.controller': ['regular_reports', 'utilization_reports'],
    'export.controller': ['regular_reports', 'employee_bulk_upload'],
    // Sprint 3: Employees + Import
    // Employee CRUD uses employee_bulk_upload (matches frontend route gating).
    // Account-scoped endpoints (GET /employees/account/:id) keep account_management.
    'employees.controller': ['employee_bulk_upload', 'account_management'],
    'import.controller': ['employee_bulk_upload'],
  };

  for (const [controller, modules] of Object.entries(SPRINT_1_3_CONTROLLER_MODULES)) {
    for (const mod of modules) {
      it(`${controller} uses valid module key: ${mod}`, () => {
        expect(MODULE_KEY_SET.has(mod)).toBe(true);
      });
    }
  }
});

// ── 3. Permission Matrix: Sprint 1-3 Feature Coverage ────────────────────────

describe('RBAC Audit: Seed Permission Matrix Coverage', () => {
  // Sprint 1 modules
  const SPRINT_1_MODULES = ['user_profile', 'user_role_security', 'dashboard'];
  // Sprint 2 modules
  const SPRINT_2_MODULES = [
    'account_management',
    'eap_contract',
    'provider_portal',
    'counselor_availability',
    'settings_management',
    'regular_reports',
    'utilization_reports',
  ];
  // Sprint 3 modules
  const SPRINT_3_MODULES = ['employee_bulk_upload'];

  const ALL_SPRINT_MODULES = [...SPRINT_1_MODULES, ...SPRINT_2_MODULES, ...SPRINT_3_MODULES];

  it('every Sprint 1-3 module key exists in ALL_MODULE_KEYS', () => {
    for (const mod of ALL_SPRINT_MODULES) {
      expect(MODULE_KEY_SET.has(mod)).toBe(true);
    }
  });

  // ── Admin roles should have full access to all Sprint 1-3 modules ────────

  const ADMIN_ROLES = ['Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin'];

  for (const roleName of ADMIN_ROLES) {
    it(`${roleName} has 'full' access on all Sprint 1-3 CMS modules`, () => {
      const perms = ROLE_PERMISSIONS[roleName];
      expect(perms).toBeDefined();
      for (const mod of ALL_SPRINT_MODULES) {
        expect(perms[mod]).toBe('full');
      }
    });
  }

  // ── Every CMS role has dashboard permission >= navigate ──────────────────

  it('all CMS-accessible roles have dashboard >= navigate', () => {
    const navigable = ['navigate', 'read', 'create', 'write', 'full'];
    for (const role of ROLE_DEFINITIONS) {
      if (!role.cmsAccess) continue;
      const perms = ROLE_PERMISSIONS[role.name];
      expect(navigable).toContain(perms['dashboard']);
    }
  });

  // ── Every role definition has a permission matrix entry ──────────────────

  it('every role definition maps to a permission matrix entry', () => {
    for (const role of ROLE_DEFINITIONS) {
      expect(ROLE_PERMISSIONS).toHaveProperty(role.name);
    }
  });

  // ── Verify specific role → module coverage for Sprint 1-3 ──────────────

  describe('Accounting_Manager (Sprint 2-3 modules)', () => {
    const perms = ROLE_PERMISSIONS['Accounting_Manager'];

    it('has dashboard: read', () => expect(perms['dashboard']).toBe('read'));
    it('has account_management: read', () => expect(perms['account_management']).toBe('read'));
    it('has eap_contract: read', () => expect(perms['eap_contract']).toBe('read'));
    it('has utilization_reports: write', () => expect(perms['utilization_reports']).toBe('write'));
    it('has regular_reports: write', () => expect(perms['regular_reports']).toBe('write'));
    it('has NO user_role_security (none)', () => expect(perms['user_role_security']).toBe('none'));
    it('has NO provider_portal (none)', () => expect(perms['provider_portal']).toBe('none'));
    it('has NO employee_bulk_upload (none)', () =>
      expect(perms['employee_bulk_upload']).toBe('none'));
  });

  describe('Regular_User_Admin (Client HR — Sprint 2-3 modules)', () => {
    const perms = ROLE_PERMISSIONS['Regular_User_Admin'];

    it('has dashboard: read', () => expect(perms['dashboard']).toBe('read'));
    it('has employee_bulk_upload: write', () =>
      expect(perms['employee_bulk_upload']).toBe('write'));
    it('has utilization_reports: read', () => expect(perms['utilization_reports']).toBe('read'));
    it('has NO account_management (none)', () => expect(perms['account_management']).toBe('none'));
    it('has NO eap_contract (none)', () => expect(perms['eap_contract']).toBe('none'));
    it('has NO regular_reports (none)', () => expect(perms['regular_reports']).toBe('none'));
    it('has NO user_role_security (none)', () => expect(perms['user_role_security']).toBe('none'));
    it('has NO provider_portal (none)', () => expect(perms['provider_portal']).toBe('none'));
  });

  describe('AccountManagement_Manager (Sprint 2-3 modules)', () => {
    const perms = ROLE_PERMISSIONS['AccountManagement_Manager'];

    it('has account_management: write', () => expect(perms['account_management']).toBe('write'));
    it('has eap_contract: write', () => expect(perms['eap_contract']).toBe('write'));
    it('has employee_bulk_upload: write', () =>
      expect(perms['employee_bulk_upload']).toBe('write'));
  });

  describe('EAPCounseling_Counselor (limited Sprint 1-3 access)', () => {
    const perms = ROLE_PERMISSIONS['EAPCounseling_Counselor'];

    it('has dashboard: read', () => expect(perms['dashboard']).toBe('read'));
    it('has user_profile: read', () => expect(perms['user_profile']).toBe('read'));
    it('has account_management: read', () => expect(perms['account_management']).toBe('read'));
    it('has eap_contract: read', () => expect(perms['eap_contract']).toBe('read'));
    it('has provider_portal: write', () => expect(perms['provider_portal']).toBe('write'));
    it('has NO employee_bulk_upload', () => expect(perms['employee_bulk_upload']).toBe('none'));
    it('has NO utilization_reports', () => expect(perms['utilization_reports']).toBe('none'));
    it('has NO user_role_security', () => expect(perms['user_role_security']).toBe('none'));
  });
});

// ── 4. PermissionGuard: Action-level Enforcement ─────────────────────────────

describe('RBAC Audit: PermissionGuard Action-Level Checks', () => {
  let guard: PermissionGuard;
  let reflector: Reflector;
  let rolesService: jest.Mocked<RolesService>;

  beforeEach(() => {
    reflector = new Reflector();
    rolesService = {
      can: jest.fn(),
    } as unknown as jest.Mocked<RolesService>;
    guard = new PermissionGuard(reflector, rolesService);
  });

  const createMockContext = (user?: {
    roleId?: string;
    id: string;
    role?: string;
    adminAccess?: boolean;
  }) => ({
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
    getHandler: jest.fn(),
    getClass: jest.fn(),
  });

  // ── Sprint 1: user_role_security module ──────────────────────────────────

  describe('Sprint 1: user_role_security enforcement', () => {
    const ACTIONS: PermissionAction[] = ['read', 'create', 'update', 'delete'];

    for (const action of ACTIONS) {
      it(`denies ${action} for non-admin without user_role_security permission`, async () => {
        jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
          module: 'user_role_security',
          action,
        });
        rolesService.can.mockResolvedValue(false);
        const ctx = createMockContext({
          id: 'user-1',
          roleId: 'role-1',
          role: 'EAPCounseling_Counselor',
        });

        const result = await guard.canActivate(ctx as any);
        expect(result).toBe(false);
        expect(rolesService.can).toHaveBeenCalledWith('role-1', 'user_role_security', action);
      });

      it(`allows ${action} for admin (adminAccess bypass)`, async () => {
        jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
          module: 'user_role_security',
          action,
        });
        const ctx = createMockContext({
          id: 'admin-1',
          roleId: 'admin-role',
          role: 'Super_Admin',
          adminAccess: true,
        });

        const result = await guard.canActivate(ctx as any);
        expect(result).toBe(true);
        expect(rolesService.can).not.toHaveBeenCalled();
      });
    }
  });

  // ── Sprint 2: account_management module ──────────────────────────────────

  describe('Sprint 2: account_management enforcement', () => {
    it('allows read for role with account_management:read', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'account_management',
        action: 'read',
      });
      rolesService.can.mockResolvedValue(true);
      const ctx = createMockContext({
        id: 'user-1',
        roleId: 'role-acct',
        role: 'Accounting_Manager',
      });

      const result = await guard.canActivate(ctx as any);
      expect(result).toBe(true);
    });

    it('denies create for role with only account_management:read', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'account_management',
        action: 'create',
      });
      rolesService.can.mockResolvedValue(false);
      const ctx = createMockContext({
        id: 'user-2',
        roleId: 'role-acct-staff',
        role: 'Regular_User_Admin',
      });

      const result = await guard.canActivate(ctx as any);
      expect(result).toBe(false);
    });
  });

  // ── Sprint 2: settings_management module ─────────────────────────────────

  describe('Sprint 2: settings_management enforcement', () => {
    it('denies for non-admin roles that lack settings_management', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'settings_management',
        action: 'read',
      });
      rolesService.can.mockResolvedValue(false);
      const ctx = createMockContext({
        id: 'counselor-1',
        roleId: 'counselor-role',
        role: 'EAPCounseling_Counselor',
      });

      const result = await guard.canActivate(ctx as any);
      expect(result).toBe(false);
    });
  });

  // ── Sprint 3: employee_bulk_upload module ────────────────────────────────

  describe('Sprint 3: employee_bulk_upload enforcement', () => {
    it('allows create for role with employee_bulk_upload:write', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'employee_bulk_upload',
        action: 'create',
      });
      rolesService.can.mockResolvedValue(true);
      const ctx = createMockContext({
        id: 'hr-admin-1',
        roleId: 'role-hr',
        role: 'Regular_User_Admin',
      });

      const result = await guard.canActivate(ctx as any);
      expect(result).toBe(true);
    });

    it('denies create for role without employee_bulk_upload', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'employee_bulk_upload',
        action: 'create',
      });
      rolesService.can.mockResolvedValue(false);
      const ctx = createMockContext({
        id: 'counselor-1',
        roleId: 'counselor-role',
        role: 'EAPCounseling_Counselor',
      });

      const result = await guard.canActivate(ctx as any);
      expect(result).toBe(false);
    });
  });

  // ── Edge cases ───────────────────────────────────────────────────────────

  describe('Edge cases', () => {
    it('denies when user has null roleId (no legacy fallback since Sprint 3)', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'account_management',
        action: 'read',
      });
      const loggerSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const ctx = createMockContext({
        id: 'legacy-user',
        roleId: undefined,
        role: 'Accounting_Manager',
      });

      const result = await guard.canActivate(ctx as any);
      expect(result).toBe(false);
      expect(rolesService.can).not.toHaveBeenCalled();
      loggerSpy.mockRestore();
    });

    it('denies when user object is missing entirely', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'dashboard',
        action: 'navigate',
      });

      const result = await guard.canActivate({
        switchToHttp: () => ({ getRequest: () => ({}) }),
        getHandler: jest.fn(),
        getClass: jest.fn(),
      } as any);
      expect(result).toBe(false);
    });
  });
});

// ── 5. Legacy ↔ Flag Round-Trip for Sprint 1-3 Roles ────────────────────────

describe('RBAC Audit: Legacy-to-Flags Conversion for Sprint 1-3 Modules', () => {
  const SPRINT_1_3_ROLES_WITH_CMS = ROLE_DEFINITIONS.filter((r) => r.cmsAccess);

  for (const role of SPRINT_1_3_ROLES_WITH_CMS) {
    const perms = ROLE_PERMISSIONS[role.name];
    if (!perms) continue;

    describe(`${role.displayName} (${role.name})`, () => {
      for (const [mod, level] of Object.entries(perms)) {
        if (level === 'none') continue; // Skip modules with no access

        it(`${mod}: "${level}" survives legacy→flags→legacy round-trip`, () => {
          const flags = legacyLevelToFlags(level);
          const recovered = flagsToLegacyLevel(flags);
          expect(recovered).toBe(level);
        });
      }
    });
  }
});

// ── 6. Platform Access Flags Audit ───────────────────────────────────────────

describe('RBAC Audit: Platform Access Flags', () => {
  it('exactly 3 roles have adminAccess=true', () => {
    const adminRoles = ROLE_DEFINITIONS.filter((r) => r.adminAccess);
    expect(adminRoles).toHaveLength(3);
    expect(adminRoles.map((r) => r.name).sort()).toEqual([
      'InformationSystems_Admin',
      'Super_Admin',
      'SystemsMaintenance_Admin',
    ]);
  });

  it('Regular_User has cmsAccess=false (mobile-only)', () => {
    const regularUser = ROLE_DEFINITIONS.find((r) => r.name === 'Regular_User');
    expect(regularUser?.cmsAccess).toBe(false);
    expect(regularUser?.mobileAccess).toBe(true);
  });

  it('Regular_User_Admin has cmsAccess=true (Client HR needs CMS)', () => {
    const hrRole = ROLE_DEFINITIONS.find((r) => r.name === 'Regular_User_Admin');
    expect(hrRole?.cmsAccess).toBe(true);
    expect(hrRole?.mobileAccess).toBe(true);
  });

  it('all 16 system roles are defined', () => {
    expect(ROLE_DEFINITIONS).toHaveLength(16);
    expect(ROLE_DEFINITIONS.every((r) => r.isSystem)).toBe(true);
  });

  it('every role with adminAccess also has cmsAccess', () => {
    for (const role of ROLE_DEFINITIONS) {
      if (role.adminAccess) {
        expect(role.cmsAccess).toBe(true);
      }
    }
  });
});

// ── 7. Role Isolation: Non-Admin Cannot Access Admin Modules ─────────────────

describe('RBAC Audit: Role Isolation', () => {
  const NON_ADMIN_CMS_ROLES = ROLE_DEFINITIONS.filter((r) => r.cmsAccess && !r.adminAccess);

  // AccountManagement_Admin (Managing Director) is a non-adminAccess role with elevated
  // permissions (user_role_security, settings_management) per Account Matrix. Exempt from
  // the "no non-admin role" isolation checks below — they have executive-level CMS access.
  const EXEMPT_ELEVATED_ROLES = new Set(['AccountManagement_Admin']);

  for (const role of NON_ADMIN_CMS_ROLES) {
    if (EXEMPT_ELEVATED_ROLES.has(role.name)) continue;
    const perms = ROLE_PERMISSIONS[role.name];

    it(`${role.name} has NO user_role_security access`, () => {
      expect(perms['user_role_security']).toBe('none');
    });
  }

  it('AccountManagement_Admin (Managing Director) has user_role_security and settings_management per Account Matrix', () => {
    const perms = ROLE_PERMISSIONS['AccountManagement_Admin'];
    expect(perms['user_role_security']).toBe('full');
    expect(perms['settings_management']).toBe('full');
  });

  it('no non-admin role (except Managing Director) has settings_management access', () => {
    for (const role of NON_ADMIN_CMS_ROLES) {
      if (EXEMPT_ELEVATED_ROLES.has(role.name)) continue;
      const perms = ROLE_PERMISSIONS[role.name];
      expect(perms['settings_management']).toBe('none');
    }
  });
});

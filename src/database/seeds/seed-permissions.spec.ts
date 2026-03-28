/**
 * Seed permission matrix validation tests.
 *
 * These tests run against the exported constants in seed-role-definitions.ts
 * (the single source of truth for roles and permissions) to guard against
 * regressions — e.g. a new role added without a dashboard permission, or
 * an unknown module key introduced by mistake.
 *
 * No database or TypeORM required; pure unit tests.
 */
import { ROLE_DEFINITIONS, ROLE_PERMISSIONS, ALL_MODULES, AL } from './seed-role-definitions';

/** Access levels that satisfy "can navigate to dashboard" */
const NAVIGABLE_LEVELS: AL[] = ['navigate', 'read', 'create', 'write', 'full'];

describe('Seed permission matrix', () => {
  it('every role with cmsAccess=true has dashboard permission >= navigate', () => {
    for (const role of ROLE_DEFINITIONS) {
      if (!role.cmsAccess) continue;

      const perms = ROLE_PERMISSIONS[role.name];
      expect(perms).toBeDefined();

      expect(NAVIGABLE_LEVELS).toContain(perms['dashboard']);
    }
  });

  it('Regular_User has dashboard: navigate (defensive — cmsAccess is false but permission is set)', () => {
    const perms = ROLE_PERMISSIONS['Regular_User'];
    expect(perms).toBeDefined();
    expect(NAVIGABLE_LEVELS).toContain(perms['dashboard']);
  });

  it('every role definition has a corresponding entry in the permission matrix', () => {
    for (const role of ROLE_DEFINITIONS) {
      expect(ROLE_PERMISSIONS).toHaveProperty(role.name);
    }
  });

  it('the permission matrix has exactly 16 roles (matching ROLE_DEFINITIONS length)', () => {
    expect(ROLE_DEFINITIONS).toHaveLength(16);
    expect(Object.keys(ROLE_PERMISSIONS)).toHaveLength(16);
  });

  it('no role in the permission matrix references an unknown module key', () => {
    const validModules = new Set<string>(ALL_MODULES);

    for (const [, perms] of Object.entries(ROLE_PERMISSIONS)) {
      for (const module of Object.keys(perms)) {
        expect(validModules.has(module)).toBe(true);
      }
    }
  });

  it('Regular_User_Admin has dashboard: read (CMS-accessible client HR role)', () => {
    const perms = ROLE_PERMISSIONS['Regular_User_Admin'];
    expect(perms).toBeDefined();
    expect(NAVIGABLE_LEVELS).toContain(perms['dashboard']);
    // Specifically: HR leader should have at least read-level dashboard
    expect(perms['dashboard']).toBe('read');
  });

  it('Regular_User_Admin has employee_bulk_upload and utilization_reports per Account Matrix', () => {
    const perms = ROLE_PERMISSIONS['Regular_User_Admin'];
    expect(NAVIGABLE_LEVELS).toContain(perms['employee_bulk_upload']);
    expect(NAVIGABLE_LEVELS).toContain(perms['utilization_reports']);
    // Account Matrix: Client HR has NO account_management or regular_reports
    expect(perms['account_management']).toBe('none');
    expect(perms['regular_reports']).toBe('none');
  });
});

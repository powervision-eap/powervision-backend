/**
 * RolesService.can() — Comprehensive unit tests
 *
 * Tests the core permission check method that the PermissionGuard delegates to.
 * Covers all Sprint 1-3 module/action combinations, caching behavior,
 * ownership restriction checks, and edge cases.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { DataSource, Repository } from 'typeorm';
import { RolesService } from './roles.service';
import { Role, RolePermission, User } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import type { PermissionAction } from '@/database/entities/role-permission.entity';

// ── Helpers ──────────────────────────────────────────────────────────────────

function makePermission(overrides: Partial<RolePermission> = {}): RolePermission {
  return {
    id: 'perm-1',
    roleId: 'role-1',
    module: 'dashboard',
    canNavigate: false,
    canRead: false,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    isRestricted: false,
    role: {} as Role,
    ...overrides,
  } as RolePermission;
}

describe('RolesService.can()', () => {
  let service: RolesService;
  let permissionRepo: jest.Mocked<Repository<RolePermission>>;
  let mockCacheManager: { del: jest.Mock; get: jest.Mock; set: jest.Mock };

  beforeEach(async () => {
    const mockPermRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
    };

    const mockRoleRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      softDelete: jest.fn(),
    };

    const mockUserRepo = {
      findOne: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    };

    const mockAuditService = { log: jest.fn() };
    mockCacheManager = {
      del: jest.fn().mockResolvedValue(undefined),
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    };
    const mockDataSource = {
      transaction: jest.fn(),
      getRepository: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        { provide: getRepositoryToken(Role), useValue: mockRoleRepo },
        { provide: getRepositoryToken(RolePermission), useValue: mockPermRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: AuditService, useValue: mockAuditService },
        { provide: CACHE_MANAGER, useValue: mockCacheManager },
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get<RolesService>(RolesService);
    permissionRepo = module.get(getRepositoryToken(RolePermission));
  });

  // ── Basic action checks ────────────────────────────────────────────────────

  describe('individual action flag checks', () => {
    const ACTIONS: Array<{ action: PermissionAction; flag: keyof RolePermission }> = [
      { action: 'navigate', flag: 'canNavigate' },
      { action: 'read', flag: 'canRead' },
      { action: 'create', flag: 'canCreate' },
      { action: 'update', flag: 'canUpdate' },
      { action: 'delete', flag: 'canDelete' },
    ];

    for (const { action, flag } of ACTIONS) {
      it(`returns true when ${flag} is true for action "${action}"`, async () => {
        permissionRepo.find.mockResolvedValue([
          makePermission({ module: 'dashboard', [flag]: true }),
        ]);

        const result = await service.can('role-1', 'dashboard', action);
        expect(result).toBe(true);
      });

      it(`returns false when ${flag} is false for action "${action}"`, async () => {
        permissionRepo.find.mockResolvedValue([
          makePermission({ module: 'dashboard', [flag]: false }),
        ]);

        const result = await service.can('role-1', 'dashboard', action);
        expect(result).toBe(false);
      });
    }
  });

  // ── Module not found ───────────────────────────────────────────────────────

  describe('module not in permissions', () => {
    it('returns false when no permission row exists for the module', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({ module: 'dashboard', canRead: true }),
      ]);

      const result = await service.can('role-1', 'user_role_security', 'read');
      expect(result).toBe(false);
    });
  });

  // ── Sprint 1 modules ──────────────────────────────────────────────────────

  describe('Sprint 1: dashboard module', () => {
    it('allows navigate when canNavigate=true', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({ module: 'dashboard', canNavigate: true }),
      ]);

      expect(await service.can('role-1', 'dashboard', 'navigate')).toBe(true);
    });

    it('denies create when only canNavigate=true', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({ module: 'dashboard', canNavigate: true }),
      ]);

      expect(await service.can('role-1', 'dashboard', 'create')).toBe(false);
    });
  });

  describe('Sprint 1: user_role_security module', () => {
    it('allows full CRUD when all flags are true', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'user_role_security',
          canNavigate: true,
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: true,
        }),
      ]);

      expect(await service.can('role-1', 'user_role_security', 'navigate')).toBe(true);
      expect(await service.can('role-1', 'user_role_security', 'read')).toBe(true);
      expect(await service.can('role-1', 'user_role_security', 'create')).toBe(true);
      expect(await service.can('role-1', 'user_role_security', 'update')).toBe(true);
      expect(await service.can('role-1', 'user_role_security', 'delete')).toBe(true);
    });
  });

  // ── Sprint 2 modules ──────────────────────────────────────────────────────

  describe('Sprint 2: account_management module', () => {
    it('allows read but denies create for "read" level', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'account_management',
          canNavigate: true,
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
        }),
      ]);

      expect(await service.can('role-1', 'account_management', 'read')).toBe(true);
      expect(await service.can('role-1', 'account_management', 'create')).toBe(false);
    });

    it('allows create+update but denies delete for "write" level', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'account_management',
          canNavigate: true,
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
        }),
      ]);

      expect(await service.can('role-1', 'account_management', 'create')).toBe(true);
      expect(await service.can('role-1', 'account_management', 'update')).toBe(true);
      expect(await service.can('role-1', 'account_management', 'delete')).toBe(false);
    });
  });

  describe('Sprint 2: provider_portal module', () => {
    it('allows read+navigate for provider_portal:read', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'provider_portal',
          canNavigate: true,
          canRead: true,
        }),
      ]);

      expect(await service.can('role-1', 'provider_portal', 'navigate')).toBe(true);
      expect(await service.can('role-1', 'provider_portal', 'read')).toBe(true);
      expect(await service.can('role-1', 'provider_portal', 'create')).toBe(false);
    });
  });

  // ── Sprint 3 modules ──────────────────────────────────────────────────────

  describe('Sprint 3: employee_bulk_upload module', () => {
    it('allows create for employee_bulk_upload:write (Regular_User_Admin)', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'employee_bulk_upload',
          canNavigate: true,
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
        }),
      ]);

      expect(await service.can('role-1', 'employee_bulk_upload', 'create')).toBe(true);
      expect(await service.can('role-1', 'employee_bulk_upload', 'delete')).toBe(false);
    });
  });

  // ── Ownership restriction (isRestricted) ──────────────────────────────────

  describe('isRestricted scope enforcement', () => {
    it('allows access when isRestricted=true and ownerId matches userId', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'user_profile',
          canRead: true,
          isRestricted: true,
        }),
      ]);

      const result = await service.can('role-1', 'user_profile', 'read', 'user-1', 'user-1');
      expect(result).toBe(true);
    });

    it('denies access when isRestricted=true and ownerId differs from userId', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'user_profile',
          canRead: true,
          isRestricted: true,
        }),
      ]);

      const result = await service.can('role-1', 'user_profile', 'read', 'owner-1', 'user-2');
      expect(result).toBe(false);
    });

    it('allows access when isRestricted=true but ownerId/userId not provided', async () => {
      // When ownership params are not passed, restricted check is skipped
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'user_profile',
          canRead: true,
          isRestricted: true,
        }),
      ]);

      const result = await service.can('role-1', 'user_profile', 'read');
      expect(result).toBe(true);
    });

    it('allows access when isRestricted=false regardless of ownership', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'user_profile',
          canRead: true,
          isRestricted: false,
        }),
      ]);

      const result = await service.can('role-1', 'user_profile', 'read', 'owner-1', 'user-2');
      expect(result).toBe(true);
    });
  });

  // ── Caching behavior (CACHE_MANAGER — Redis-ready) ─────────────────────────

  describe('CACHE_MANAGER permission cache', () => {
    it('does not hit DB when CACHE_MANAGER returns cached data', async () => {
      const cachedPerms = [makePermission({ module: 'dashboard', canNavigate: true })];
      mockCacheManager.get.mockResolvedValue(cachedPerms);

      const result = await service.can('role-1', 'dashboard', 'navigate');

      expect(result).toBe(true);
      expect(mockCacheManager.get).toHaveBeenCalledWith('perm:role-1');
      expect(permissionRepo.find).not.toHaveBeenCalled();
    });

    it('hits DB on cache miss and stores result in CACHE_MANAGER', async () => {
      mockCacheManager.get.mockResolvedValue(null); // cache miss
      permissionRepo.find.mockResolvedValue([
        makePermission({ module: 'dashboard', canNavigate: true }),
      ]);

      await service.can('role-1', 'dashboard', 'navigate');

      expect(permissionRepo.find).toHaveBeenCalledTimes(1);
      expect(mockCacheManager.set).toHaveBeenCalledWith('perm:role-1', expect.any(Array), 30_000);
    });

    it('uses different cache keys for different roleIds', async () => {
      mockCacheManager.get.mockResolvedValue(null);
      permissionRepo.find.mockResolvedValue([
        makePermission({ module: 'dashboard', canNavigate: true }),
      ]);

      await service.can('role-1', 'dashboard', 'navigate');
      await service.can('role-2', 'dashboard', 'navigate');

      expect(mockCacheManager.get).toHaveBeenCalledWith('perm:role-1');
      expect(mockCacheManager.get).toHaveBeenCalledWith('perm:role-2');
      expect(permissionRepo.find).toHaveBeenCalledTimes(2);
    });

    it('falls through to DB when cache read fails', async () => {
      mockCacheManager.get.mockRejectedValue(new Error('Redis down'));
      permissionRepo.find.mockResolvedValue([
        makePermission({ module: 'dashboard', canNavigate: true }),
      ]);

      const result = await service.can('role-1', 'dashboard', 'navigate');

      expect(result).toBe(true);
      expect(permissionRepo.find).toHaveBeenCalledTimes(1);
    });

    it('still returns correct result when cache write fails', async () => {
      mockCacheManager.get.mockResolvedValue(null);
      mockCacheManager.set.mockRejectedValue(new Error('Redis down'));
      permissionRepo.find.mockResolvedValue([
        makePermission({ module: 'dashboard', canRead: true }),
      ]);

      const result = await service.can('role-1', 'dashboard', 'read');

      expect(result).toBe(true);
      // Still tried to write cache, just failed gracefully
      expect(mockCacheManager.set).toHaveBeenCalled();
    });
  });

  // ── isRestricted() helper ─────────────────────────────────────────────────

  describe('isRestricted() helper method', () => {
    it('returns true when permission has isRestricted=true', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'user_profile',
          canRead: true,
          isRestricted: true,
        }),
      ]);

      const result = await service.isRestricted('role-1', 'user_profile');
      expect(result).toBe(true);
    });

    it('returns false when permission has isRestricted=false', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'user_profile',
          canRead: true,
          isRestricted: false,
        }),
      ]);

      const result = await service.isRestricted('role-1', 'user_profile');
      expect(result).toBe(false);
    });

    it('returns false when module not found in permissions', async () => {
      permissionRepo.find.mockResolvedValue([]);

      const result = await service.isRestricted('role-1', 'user_profile');
      expect(result).toBe(false);
    });
  });

  // ── Multiple modules for same role ────────────────────────────────────────

  describe('multiple modules per role', () => {
    it('correctly resolves different permissions for different modules', async () => {
      permissionRepo.find.mockResolvedValue([
        makePermission({
          module: 'dashboard',
          canNavigate: true,
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
        }),
        makePermission({
          id: 'perm-2',
          module: 'account_management',
          canNavigate: true,
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: true,
        }),
        makePermission({
          id: 'perm-3',
          module: 'user_profile',
          canNavigate: true,
          canRead: true,
          canUpdate: true,
          isRestricted: true,
        }),
      ]);

      // dashboard: read only
      expect(await service.can('role-1', 'dashboard', 'read')).toBe(true);
      expect(await service.can('role-1', 'dashboard', 'create')).toBe(false);

      // account_management: full CRUD
      expect(await service.can('role-1', 'account_management', 'delete')).toBe(true);

      // user_profile: restricted update
      expect(await service.can('role-1', 'user_profile', 'update')).toBe(true);
      expect(await service.isRestricted('role-1', 'user_profile')).toBe(true);

      // unknown module: denied
      expect(await service.can('role-1', 'unknown_module', 'read')).toBe(false);
    });
  });
});

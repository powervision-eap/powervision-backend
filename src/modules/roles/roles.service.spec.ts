import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { DataSource } from 'typeorm';
import { RolesService } from './roles.service';
import { Role, RolePermission, User } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createRole } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';

describe('RolesService', () => {
  let service: RolesService;
  let roleRepo: ReturnType<typeof createMockRepository>;
  let permissionRepo: ReturnType<typeof createMockRepository>;
  let userRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;
  let mockCacheDel: jest.Mock;
  let mockManager: {
    delete: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
  };
  let mockDataSource: { transaction: jest.Mock };

  beforeEach(async () => {
    roleRepo = createMockRepository();
    permissionRepo = createMockRepository();
    userRepo = createMockRepository();
    auditService = createMockAuditService();

    // Mock transaction manager — executes callback inline so tests stay synchronous
    mockManager = {
      delete: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((_, data) => ({ ...data })),
      save: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue(undefined),
    };
    mockDataSource = {
      transaction: jest.fn((callback: (manager: typeof mockManager) => Promise<void>) =>
        callback(mockManager),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        { provide: getRepositoryToken(Role), useValue: roleRepo },
        { provide: getRepositoryToken(RolePermission), useValue: permissionRepo },
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: AuditService, useValue: auditService },
        {
          provide: CACHE_MANAGER,
          useValue: { get: jest.fn(), set: jest.fn(), del: (mockCacheDel = jest.fn()) },
        },
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get<RolesService>(RolesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should return all roles with permissions', async () => {
      const roles = [createRole(), createRole()];
      roleRepo.find.mockResolvedValue(roles);

      const result = await service.findAll();

      expect(result).toHaveLength(2);
      expect(roleRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ relations: ['permissions'] }),
      );
    });
  });

  describe('findById', () => {
    it('should return a role by ID', async () => {
      const role = createRole({ id: 'role-1' });
      roleRepo.findOne.mockResolvedValue(role);

      const result = await service.findById('role-1');
      expect(result.id).toBe('role-1');
    });

    it('should throw NotFoundException if role not found', async () => {
      roleRepo.findOne.mockResolvedValue(null);

      await expect(service.findById('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('should create a new role', async () => {
      roleRepo.findOne.mockResolvedValue(null); // no existing
      roleRepo.save.mockResolvedValue(createRole({ name: 'new_role' }));

      const result = await service.create(
        { name: 'new_role', displayName: 'New Role' } as any,
        'actor',
      );

      expect(result.name).toBe('new_role');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'role' }),
      );
    });

    it('should throw ConflictException if role name exists', async () => {
      roleRepo.findOne.mockResolvedValue(createRole({ name: 'existing' }));

      await expect(
        service.create({ name: 'existing', displayName: 'Existing' } as any, 'actor'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('should update a non-system role', async () => {
      const role = createRole({ id: 'role-1', isSystem: false });
      roleRepo.findOne.mockResolvedValue(role);
      roleRepo.save.mockResolvedValue({ ...role, displayName: 'Updated' });

      const result = await service.update('role-1', { displayName: 'Updated' } as any, 'actor');

      expect(result.displayName).toBe('Updated');
    });

    it('should throw BadRequestException when renaming a system role', async () => {
      const systemRole = createRole({ id: 'sys-1', isSystem: true, name: 'admin' });
      roleRepo.findOne.mockResolvedValue(systemRole);

      await expect(
        service.update('sys-1', { name: 'renamed_admin' } as any, 'actor'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    it('should soft-delete a non-system role', async () => {
      const role = createRole({ id: 'role-1', isSystem: false });
      roleRepo.findOne.mockResolvedValue(role);

      await service.remove('role-1', 'actor');

      expect(roleRepo.softDelete).toHaveBeenCalledWith('role-1');
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'DELETE' }));
    });

    it('should throw BadRequestException when deleting a system role', async () => {
      const systemRole = createRole({ id: 'sys-1', isSystem: true });
      roleRepo.findOne.mockResolvedValue(systemRole);

      await expect(service.remove('sys-1', 'actor')).rejects.toThrow(BadRequestException);
    });
  });

  describe('setPermissions', () => {
    it('should replace permissions for a role and convert legacy levels to CRUD flags', async () => {
      const role = createRole({ id: 'role-1' });
      roleRepo.findOne.mockResolvedValue(role);
      // manager.save returns saved permissions; permissionRepo.find used by getPermissions()
      const savedPerms = [
        {
          roleId: 'role-1',
          module: 'user_profile',
          canNavigate: true,
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          isRestricted: false,
        },
        {
          roleId: 'role-1',
          module: 'scheduler_portal',
          canNavigate: true,
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
          isRestricted: false,
        },
      ];
      mockManager.save.mockResolvedValue(savedPerms);
      // getPermissions() at end of setPermissions calls permissionRepo.find
      permissionRepo.find.mockResolvedValue(savedPerms);

      const result = await service.setPermissions(
        'role-1',
        {
          permissions: [
            { module: 'user_profile', accessLevel: 'read' as const },
            { module: 'scheduler_portal', accessLevel: 'write' as const },
          ],
        },
        'actor',
      );

      // Verify transaction manager was used (not direct repo calls)
      expect(mockManager.delete).toHaveBeenCalledWith(RolePermission, { roleId: 'role-1' });
      expect(mockManager.save).toHaveBeenCalledWith(RolePermission, expect.any(Array));
      // permissionsVersion must be updated inside the same transaction
      expect(mockManager.update).toHaveBeenCalledWith(
        Role,
        'role-1',
        expect.objectContaining({ permissionsVersion: expect.any(Date) }),
      );
      // Result includes computed accessLevel (GAP-13)
      expect(result).toHaveLength(2);
      expect(result[0].accessLevel).toBeDefined();
    });

    it('TC-7.6 — busts all relevant HTTP cache keys so changes take effect immediately', async () => {
      const role = createRole({ id: 'role-abc' });
      roleRepo.findOne.mockResolvedValue(role);
      mockManager.save.mockResolvedValue([]);
      permissionRepo.find.mockResolvedValue([]);

      await service.setPermissions('role-abc', { permissions: [] }, 'actor');

      // invalidateCache is called for the roles list + the specific role endpoints
      expect(mockCacheDel).toHaveBeenCalledWith('/roles');
      expect(mockCacheDel).toHaveBeenCalledWith('/roles/role-abc');
      expect(mockCacheDel).toHaveBeenCalledWith('/roles/role-abc/permissions');
    });

    it('rolls back permissions when manager.save throws (transaction atomicity)', async () => {
      const role = createRole({ id: 'role-tx' });
      roleRepo.findOne.mockResolvedValue(role);
      const saveError = new Error('DB save failed');
      mockManager.save.mockRejectedValue(saveError);
      // Override transaction to actually propagate the error
      mockDataSource.transaction.mockImplementation(
        async (callback: (manager: typeof mockManager) => Promise<void>) => {
          await callback(mockManager);
        },
      );

      await expect(
        service.setPermissions(
          'role-tx',
          { permissions: [{ module: 'scheduler_portal', accessLevel: 'read' as const }] },
          'actor',
        ),
      ).rejects.toThrow('DB save failed');

      // delete was called but save threw — transaction rolls back atomically
      expect(mockManager.delete).toHaveBeenCalledWith(RolePermission, { roleId: 'role-tx' });
      // permissionsVersion update should NOT have been called (save threw before it)
      expect(mockManager.update).not.toHaveBeenCalled();
    });

    it('rolls back delete when manager.update (permissionsVersion) throws', async () => {
      const role = createRole({ id: 'role-tx2' });
      roleRepo.findOne.mockResolvedValue(role);
      mockManager.save.mockResolvedValue([]);
      const updateError = new Error('Version update failed');
      mockManager.update.mockRejectedValue(updateError);
      mockDataSource.transaction.mockImplementation(
        async (callback: (manager: typeof mockManager) => Promise<void>) => {
          await callback(mockManager);
        },
      );

      await expect(
        service.setPermissions('role-tx2', { permissions: [] }, 'actor'),
      ).rejects.toThrow('Version update failed');

      // Both delete and save happened, but update threw — transaction rolls back
      expect(mockManager.delete).toHaveBeenCalled();
      expect(mockManager.save).toHaveBeenCalled();
    });
  });

  describe('findByName', () => {
    it('should return a role by name', async () => {
      const role = createRole({ name: 'admin' });
      roleRepo.findOne.mockResolvedValue(role);

      const result = await service.findByName('admin');

      expect(result).toEqual(role);
      expect(roleRepo.findOne).toHaveBeenCalledWith({
        where: { name: 'admin' },
        relations: ['permissions'],
      });
    });

    it('should return null when role not found by name', async () => {
      roleRepo.findOne.mockResolvedValue(null);

      const result = await service.findByName('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('getPermissions', () => {
    it('should return permissions for a role with computed accessLevel', async () => {
      const role = createRole({ id: 'role-1' });
      roleRepo.findOne.mockResolvedValue(role);
      const permissions = [
        {
          roleId: 'role-1',
          module: 'user_profile',
          canNavigate: true,
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          isRestricted: false,
        },
        {
          roleId: 'role-1',
          module: 'provider_portal',
          canNavigate: true,
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
          isRestricted: false,
        },
      ];
      permissionRepo.find.mockResolvedValue(permissions);

      const result = await service.getPermissions('role-1');

      expect(result).toHaveLength(2);
      expect(result[0].accessLevel).toBe('read');
      expect(result[1].accessLevel).toBe('write');
      expect(permissionRepo.find).toHaveBeenCalledWith({
        where: { roleId: 'role-1' },
        order: { module: 'ASC' },
      });
    });

    it('should throw NotFoundException if role not found', async () => {
      roleRepo.findOne.mockResolvedValue(null);
      await expect(service.getPermissions('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('can', () => {
    it('should grant navigate permission when canNavigate is true', async () => {
      const permission = {
        roleId: 'role-1',
        module: 'scheduler_portal',
        canNavigate: true,
        canRead: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isRestricted: false,
      };
      permissionRepo.find.mockResolvedValue([permission]);

      const result = await service.can('role-1', 'scheduler_portal', 'navigate');
      expect(result).toBe(true);
    });

    it('should deny read when only navigate is granted', async () => {
      const permission = {
        module: 'scheduler_portal',
        canNavigate: true,
        canRead: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isRestricted: false,
      };
      permissionRepo.find.mockResolvedValue([permission]);

      const result = await service.can('role-1', 'scheduler_portal', 'read');
      expect(result).toBe(false);
    });

    it('should grant all actions when all flags are true', async () => {
      const permission = {
        module: 'provider_portal',
        canNavigate: true,
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        isRestricted: false,
      };
      permissionRepo.find.mockResolvedValue([permission]);

      expect(await service.can('role-1', 'provider_portal', 'navigate')).toBe(true);
      expect(await service.can('role-1', 'provider_portal', 'read')).toBe(true);
      expect(await service.can('role-1', 'provider_portal', 'create')).toBe(true);
      expect(await service.can('role-1', 'provider_portal', 'update')).toBe(true);
      expect(await service.can('role-1', 'provider_portal', 'delete')).toBe(true);
    });

    it('should return false if no permission record found', async () => {
      permissionRepo.find.mockResolvedValue([]);
      const result = await service.can('role-1', 'user_profile', 'read');
      expect(result).toBe(false);
    });

    it('should enforce restricted scope when checking ownership', async () => {
      const permission = {
        module: 'provider_portal',
        canRead: true,
        isRestricted: true,
        canNavigate: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      };
      permissionRepo.find.mockResolvedValue([permission]);

      const allowed = await service.can(
        'role-1',
        'provider_portal',
        'read',
        'user-123',
        'user-123',
      );
      const denied = await service.can('role-1', 'provider_portal', 'read', 'user-456', 'user-123');

      expect(allowed).toBe(true);
      expect(denied).toBe(false);
    });

    it('should grant access when isRestricted but no ownership check provided', async () => {
      const permission = {
        module: 'provider_portal',
        canRead: true,
        isRestricted: true,
        canNavigate: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      };
      permissionRepo.find.mockResolvedValue([permission]);

      // If no ownerId/userId provided, we don't enforce restriction
      const result = await service.can('role-1', 'provider_portal', 'read');
      expect(result).toBe(true);
    });
  });

  describe('isRestricted', () => {
    it('should return true when permission has isRestricted flag', async () => {
      const permission = {
        module: 'provider_portal',
        canRead: true,
        isRestricted: true,
        canNavigate: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      };
      permissionRepo.find.mockResolvedValue([permission]);

      const result = await service.isRestricted('role-1', 'provider_portal');
      expect(result).toBe(true);
    });

    it('should return false when permission is not restricted', async () => {
      const permission = {
        module: 'provider_portal',
        canRead: true,
        isRestricted: false,
        canNavigate: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      };
      permissionRepo.find.mockResolvedValue([permission]);

      const result = await service.isRestricted('role-1', 'provider_portal');
      expect(result).toBe(false);
    });

    it('should return false when no permission record found', async () => {
      permissionRepo.find.mockResolvedValue([]);
      const result = await service.isRestricted('role-1', 'user_profile');
      expect(result).toBe(false);
    });

    it('should use CACHE_MANAGER on second call (cache hit path)', async () => {
      const permission = {
        module: 'provider_portal',
        canRead: true,
        isRestricted: true,
        canNavigate: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      };

      // First call — cache miss (get returns null), loads from DB
      (service as any).cacheManager.get = jest
        .fn()
        .mockResolvedValueOnce(null) // first call: miss
        .mockResolvedValueOnce([permission]); // second call: hit
      (service as any).cacheManager.set = jest.fn().mockResolvedValue(undefined);
      permissionRepo.find.mockResolvedValue([permission]);

      const result1 = await service.isRestricted('role-1', 'provider_portal');
      expect(result1).toBe(true);
      expect(permissionRepo.find).toHaveBeenCalledTimes(1);

      // Second call — cache hit, no DB query
      const result2 = await service.isRestricted('role-1', 'provider_portal');
      expect(result2).toBe(true);
      expect(permissionRepo.find).toHaveBeenCalledTimes(1); // Still 1, not 2
    });
  });

  describe('getUserCount', () => {
    it('should return the count of users assigned to a role', async () => {
      const role = createRole();
      roleRepo.findOne.mockResolvedValue(role);
      userRepo.count.mockResolvedValue(5);

      const result = await service.getUserCount(role.id);

      expect(result).toBe(5);
      expect(roleRepo.findOne).toHaveBeenCalledWith({
        where: { id: role.id },
        relations: ['permissions'],
      });
      expect(userRepo.count).toHaveBeenCalledWith({ where: { roleId: role.id } });
    });

    it('should throw NotFoundException if role does not exist', async () => {
      roleRepo.findOne.mockResolvedValue(null);

      await expect(service.getUserCount('non-existent-id')).rejects.toThrow(NotFoundException);
    });

    it('should return 0 when no users are assigned to the role', async () => {
      const role = createRole();
      roleRepo.findOne.mockResolvedValue(role);
      userRepo.count.mockResolvedValue(0);

      const result = await service.getUserCount(role.id);

      expect(result).toBe(0);
    });
  });

  describe('assignRoleToUser', () => {
    it('should update both roleId and role string atomically', async () => {
      const role = createRole({ id: 'role-123', name: 'EAPCounseling_Counselor' });
      const user = { id: 'user-456', roleId: 'old-role-id', role: 'Regular_User' } as User;
      const updatedUser = {
        ...user,
        roleId: 'role-123',
        role: 'EAPCounseling_Counselor',
        roleEntity: role,
      };

      roleRepo.findOne.mockResolvedValue(role); // For findById(roleId)
      userRepo.findOne
        .mockResolvedValueOnce(user) // First call: verify user exists
        .mockResolvedValueOnce(updatedUser); // Second call: return updated user
      userRepo.update.mockResolvedValue({ affected: 1 } as any);

      const result = await service.assignRoleToUser('user-456', 'role-123', 'actor-789');

      expect(result.roleId).toBe('role-123');
      expect(result.role).toBe('EAPCounseling_Counselor');
      expect(userRepo.update).toHaveBeenCalledWith('user-456', {
        roleId: 'role-123',
        role: 'EAPCounseling_Counselor',
      });
    });

    it('should throw NotFoundException if user does not exist', async () => {
      const role = createRole({ id: 'role-123' });
      roleRepo.findOne.mockResolvedValue(role);
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.assignRoleToUser('missing-user', 'role-123', 'actor-789'),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.assignRoleToUser('missing-user', 'role-123', 'actor-789'),
      ).rejects.toThrow('User missing-user not found');
    });

    it('should throw NotFoundException if role does not exist', async () => {
      roleRepo.findOne.mockResolvedValue(null);

      await expect(
        service.assignRoleToUser('user-456', 'missing-role', 'actor-789'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should audit the role assignment with before/after values', async () => {
      const role = createRole({ id: 'role-123', name: 'Super_Admin' });
      const user = { id: 'user-456', roleId: 'old-role-id', role: 'Regular_User' } as User;
      const updatedUser = {
        ...user,
        roleId: 'role-123',
        role: 'Super_Admin',
        roleEntity: role,
      };

      roleRepo.findOne.mockResolvedValue(role); // For findById(roleId)
      userRepo.findOne
        .mockResolvedValueOnce(user) // First call: verify user exists
        .mockResolvedValueOnce(updatedUser); // Second call: return updated user
      userRepo.update.mockResolvedValue({ affected: 1 } as any);

      await service.assignRoleToUser('user-456', 'role-123', 'actor-789');

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'user',
          entityId: 'user-456',
          actorId: 'actor-789',
          oldValue: { roleId: 'old-role-id', role: 'Regular_User' },
          newValue: { roleId: 'role-123', role: 'Super_Admin' },
        }),
      );
    });

    it('should sync role string to match roleEntity.name', async () => {
      const role = createRole({ id: 'role-999', name: 'InformationSystems_Admin' });
      const user = {
        id: 'user-111',
        roleId: 'role-999',
        role: 'stale_role_string', // Out of sync
      } as User;
      const updatedUser = {
        ...user,
        roleId: 'role-999',
        role: 'InformationSystems_Admin', // Synced
        roleEntity: role,
      };

      roleRepo.findOne.mockResolvedValue(role); // For findById(roleId)
      userRepo.findOne
        .mockResolvedValueOnce(user) // First call: verify user exists
        .mockResolvedValueOnce(updatedUser); // Second call: return updated user
      userRepo.update.mockResolvedValue({ affected: 1 } as any);

      const result = await service.assignRoleToUser('user-111', 'role-999', 'actor-sync');

      expect(result.role).toBe('InformationSystems_Admin');
      expect(userRepo.update).toHaveBeenCalledWith('user-111', {
        roleId: 'role-999',
        role: 'InformationSystems_Admin',
      });
    });

    it('should throw NotFoundException when user not found after update', async () => {
      const role = createRole({ id: 'role-123', name: 'Super_Admin' });
      const user = { id: 'user-456', roleId: 'old-role-id', role: 'Regular_User' } as User;

      roleRepo.findOne.mockResolvedValue(role); // For findById(roleId)
      userRepo.findOne
        .mockResolvedValueOnce(user) // First call: verify user exists
        .mockResolvedValueOnce(null); // Second call (after update): user mysteriously vanished
      userRepo.update.mockResolvedValue({ affected: 1 } as any);

      await expect(service.assignRoleToUser('user-456', 'role-123', 'actor-789')).rejects.toThrow(
        'User user-456 not found after update',
      );
    });
  });
});

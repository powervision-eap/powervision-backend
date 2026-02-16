import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { RolesService } from './roles.service';
import { Role, RolePermission } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createRole } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';

describe('RolesService', () => {
  let service: RolesService;
  let roleRepo: ReturnType<typeof createMockRepository>;
  let permissionRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    roleRepo = createMockRepository();
    permissionRepo = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        { provide: getRepositoryToken(Role), useValue: roleRepo },
        { provide: getRepositoryToken(RolePermission), useValue: permissionRepo },
        { provide: AuditService, useValue: auditService },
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
    it('should replace permissions for a role', async () => {
      const role = createRole({ id: 'role-1' });
      roleRepo.findOne.mockResolvedValue(role);
      permissionRepo.save.mockResolvedValue([
        {
          roleId: 'role-1',
          module: 'users',
          canCreate: true,
          canRead: true,
          canUpdate: false,
          canDelete: false,
        },
      ]);

      const result = await service.setPermissions(
        'role-1',
        {
          permissions: [
            { module: 'users', canCreate: true, canRead: true, canUpdate: false, canDelete: false },
          ],
        },
        'actor',
      );

      expect(permissionRepo.delete).toHaveBeenCalledWith({ roleId: 'role-1' });
      expect(result).toHaveLength(1);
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
    it('should return permissions for a role', async () => {
      const role = createRole({ id: 'role-1' });
      roleRepo.findOne.mockResolvedValue(role);
      const permissions = [
        {
          roleId: 'role-1',
          module: 'users',
          canCreate: true,
          canRead: true,
          canUpdate: false,
          canDelete: false,
        },
      ];
      permissionRepo.find.mockResolvedValue(permissions);

      const result = await service.getPermissions('role-1');

      expect(result).toEqual(permissions);
      expect(permissionRepo.find).toHaveBeenCalledWith({ where: { roleId: 'role-1' } });
    });

    it('should throw NotFoundException if role not found', async () => {
      roleRepo.findOne.mockResolvedValue(null);

      await expect(service.getPermissions('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('hasPermission', () => {
    it('should return true if permission exists', async () => {
      permissionRepo.findOne.mockResolvedValue({
        roleId: 'role-1',
        module: 'users',
        canCreate: true,
        canRead: true,
        canUpdate: false,
        canDelete: false,
      });

      const result = await service.hasPermission('role-1', 'users', 'canCreate');
      expect(result).toBe(true);
    });

    it('should return false if no permission found', async () => {
      permissionRepo.findOne.mockResolvedValue(null);

      const result = await service.hasPermission('role-1', 'users', 'canDelete');
      expect(result).toBe(false);
    });
  });
});

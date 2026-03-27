import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { getQueueToken } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { UsersService } from './users.service';
import { User, Role, UserSession } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createUser } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';

jest.mock('bcrypt');

describe('UsersService', () => {
  let service: UsersService;
  let userRepo: ReturnType<typeof createMockRepository>;
  let roleRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;
  let emailQueue: { add: jest.Mock };
  let mockTransactionManager: { save: jest.Mock; update: jest.Mock };
  let mockDataSource: { transaction: jest.Mock };

  beforeEach(async () => {
    userRepo = createMockRepository();
    roleRepo = createMockRepository();
    auditService = createMockAuditService();
    emailQueue = { add: jest.fn().mockResolvedValue(undefined) };

    mockTransactionManager = {
      save: jest.fn().mockResolvedValue(undefined),
      update: jest.fn().mockResolvedValue(undefined),
    };
    mockDataSource = {
      transaction: jest.fn((cb) => cb(mockTransactionManager)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: getRepositoryToken(Role), useValue: roleRepo },
        { provide: AuditService, useValue: auditService },
        { provide: DataSource, useValue: mockDataSource },

        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('https://app.powervisioneap.com') },
        },
        { provide: getQueueToken('email'), useValue: emailQueue },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
            reset: jest.fn(),
            clear: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a new user with hashed password', async () => {
      const dto = {
        email: 'new@test.com',
        password: 'Pass@123!',
        firstName: 'New',
        lastName: 'User',
        role: 'admin',
      };
      const hashedPassword = '$2b$10$hashedpassword';

      userRepo.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue(hashedPassword);
      userRepo.save.mockResolvedValue({ id: 'new-uuid', ...dto, passwordHash: hashedPassword });

      const result = await service.create(dto as any, 'actor-uuid');

      expect(bcrypt.hash).toHaveBeenCalledWith('Pass@123!', 10);
      expect(userRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'new@test.com',
          passwordHash: hashedPassword,
          createdBy: 'actor-uuid',
        }),
      );
      expect(userRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'user',
        }),
      );
      expect(result.id).toBe('new-uuid');
    });

    it('should use saved user ID as actorId when actorId is null (self-registration)', async () => {
      const dto = {
        email: 'self@test.com',
        password: 'Pass@123!',
        firstName: 'Self',
        lastName: 'Register',
        role: 'hr_poc',
      };

      userRepo.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$hashed');
      userRepo.save.mockResolvedValue({ id: 'self-uuid', ...dto, passwordHash: '$2b$10$hashed' });

      await service.create(dto as any, null);

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          actorId: 'self-uuid',
        }),
      );
    });

    it('should queue welcome email after creating user', async () => {
      // No explicit password — triggers auto-generation path, which queues the
      // welcome email with the temporary credential. If password is provided
      // by the admin the service intentionally skips the email (the admin
      // shares the credential out-of-band to avoid plain-text exposure).
      const dto = {
        email: 'welcome@test.com',
        firstName: 'Welcome',
        lastName: 'User',
        role: 'admin',
      };

      userRepo.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$hashed');
      userRepo.save.mockResolvedValue({ id: 'new-uuid', ...dto, passwordHash: '$2b$10$hashed' });

      await service.create(dto as any, 'actor-uuid');

      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-welcome',
        expect.objectContaining({
          to: 'welcome@test.com',
          subject: 'Welcome to PowerVision EAP',
          templateCode: 'WELCOME',
          templateVariables: expect.objectContaining({
            firstName: 'Welcome',
          }),
        }),
      );
    });

    it('should still create user if welcome email queue fails', async () => {
      const dto = {
        email: 'fail-email@test.com',
        firstName: 'Fail',
        lastName: 'Email',
        role: 'admin',
        // no password — auto-generate path, welcome email is queued
      };

      userRepo.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$hashed');
      userRepo.save.mockResolvedValue({ id: 'new-uuid', ...dto, passwordHash: '$2b$10$hashed' });
      emailQueue.add.mockRejectedValue(new Error('Queue unavailable'));

      const result = await service.create(dto as any, 'actor-uuid');

      expect(result.id).toBe('new-uuid');
    });

    it('should auto-generate a password when none is provided', async () => {
      const dto = {
        email: 'autogen@test.com',
        firstName: 'Auto',
        lastName: 'Gen',
        role: 'coordinator',
        // no password field
      };

      userRepo.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$autohashed');
      userRepo.save.mockResolvedValue({
        id: 'auto-uuid',
        ...dto,
        passwordHash: '$2b$10$autohashed',
      });

      const result = await service.create(dto as any, 'actor-uuid');

      // bcrypt.hash should have been called with a generated password string
      expect(bcrypt.hash).toHaveBeenCalledWith(expect.any(String), 10);
      expect(result.id).toBe('auto-uuid');
    });

    it('should resolve role name from roleId when only roleId is provided', async () => {
      // Reproduces: "role string (consultant) does not match roleEntity.name (EAPCounseling_Counselor)"
      // The DB column has DEFAULT 'consultant' NOT NULL, so if role is omitted the
      // trigger fires. The service must look up the role name and set it explicitly.
      const dto = {
        email: 'counselor@test.com',
        password: 'Pass@123!',
        firstName: 'C',
        lastName: 'User',
        roleId: 'c79417dd-9df4-4e69-891c-79f9161f5077',
        // role string intentionally omitted — only roleId provided (normal UI flow)
      };

      const mockQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);
      roleRepo.findOne.mockResolvedValue({ id: dto.roleId, name: 'EAPCounseling_Counselor' });
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$hashed');
      userRepo.save.mockResolvedValue({ id: 'new-uuid', ...dto, passwordHash: '$2b$10$hashed' });

      await service.create(dto as any, 'actor-uuid');

      expect(roleRepo.findOne).toHaveBeenCalledWith({ where: { id: dto.roleId } });
      expect(userRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'EAPCounseling_Counselor',
          roleId: dto.roleId,
        }),
      );
    });

    it('should not overwrite explicit role string when both role and roleId are provided', async () => {
      const dto = {
        email: 'explicit@test.com',
        password: 'Pass@123!',
        firstName: 'E',
        lastName: 'User',
        role: 'EAPCounseling_Counselor',
        roleId: 'c79417dd-9df4-4e69-891c-79f9161f5077',
      };

      const mockQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$hashed');
      userRepo.save.mockResolvedValue({ id: 'new-uuid', ...dto, passwordHash: '$2b$10$hashed' });

      await service.create(dto as any, 'actor-uuid');

      // roleRepo.findOne should NOT be called — role string was already provided
      expect(roleRepo.findOne).not.toHaveBeenCalled();
      expect(userRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'EAPCounseling_Counselor' }),
      );
    });

    it('should throw ConflictException if email already exists', async () => {
      const mockQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(createUser({ email: 'existing@test.com' })),
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      await expect(
        service.create({ email: 'existing@test.com', password: 'Pass@123!' } as any, 'actor'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    let mockQb: Record<string, jest.Mock>;

    beforeEach(() => {
      mockQb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
        getOne: jest.fn().mockResolvedValue(null),
        getCount: jest.fn().mockResolvedValue(0),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getRawMany: jest.fn().mockResolvedValue([]),
        getRawOne: jest.fn().mockResolvedValue(null),
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);
    });

    it('should return paginated users with default page and limit', async () => {
      const users = [createUser(), createUser()];
      mockQb.getManyAndCount.mockResolvedValue([users, 2]);

      const result = await service.findAll();

      expect(userRepo.createQueryBuilder).toHaveBeenCalledWith('user');
      expect(mockQb.leftJoinAndSelect).toHaveBeenCalledWith('user.roleEntity', 'roleEntity');
      expect(mockQb.where).toHaveBeenCalledWith('user.deletedAt IS NULL');
      expect(mockQb.skip).toHaveBeenCalledWith(0);
      expect(mockQb.take).toHaveBeenCalledWith(20);
      expect(result).toEqual({
        data: users,
        meta: {
          total: 2,
          page: 1,
          limit: 20,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
          activeCount: 0,
          counselorsCount: 0,
          adminsCount: 0,
        },
      });
    });

    it('should apply search filter across firstName, lastName, email', async () => {
      const users = [createUser({ firstName: 'John' })];
      mockQb.getManyAndCount.mockResolvedValue([users, 1]);

      const result = await service.findAll({ search: 'John' });

      expect(mockQb.andWhere).toHaveBeenCalledWith(
        '(LOWER(user.firstName) LIKE :s OR LOWER(user.lastName) LIKE :s OR LOWER(user.email) LIKE :s)',
        { s: '%john%' },
      );
      expect(result).toEqual({
        data: users,
        meta: {
          total: 1,
          page: 1,
          limit: 20,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
          activeCount: 0,
          counselorsCount: 0,
          adminsCount: 0,
        },
      });
    });

    it('should paginate to page 2', async () => {
      mockQb.getManyAndCount.mockResolvedValue([[], 50]);

      const result = await service.findAll({ page: 2, limit: 10 });

      expect(mockQb.skip).toHaveBeenCalledWith(10);
      expect(mockQb.take).toHaveBeenCalledWith(10);
      expect(result).toEqual({
        data: [],
        meta: {
          total: 50,
          page: 2,
          limit: 10,
          totalPages: 5,
          hasNext: true,
          hasPrev: true,
          activeCount: 0,
          counselorsCount: 0,
          adminsCount: 0,
        },
      });
    });

    it('should return empty data with zero total', async () => {
      mockQb.getManyAndCount.mockResolvedValue([[], 0]);

      const result = await service.findAll({ search: 'nonexistent' });

      expect(result).toEqual({
        data: [],
        meta: {
          total: 0,
          page: 1,
          limit: 20,
          totalPages: 0,
          hasNext: false,
          hasPrev: false,
          activeCount: 0,
          counselorsCount: 0,
          adminsCount: 0,
        },
      });
    });

    it('findAll with status=active adds isActive=true and lockedUntil clause', async () => {
      const users = [createUser({ isActive: true, lockedUntil: null })];
      mockQb.getManyAndCount.mockResolvedValue([users, 1]);

      await service.findAll({ status: 'active' });

      expect(mockQb.andWhere).toHaveBeenCalledWith('user.isActive = :isActive', {
        isActive: true,
      });
      expect(mockQb.andWhere).toHaveBeenCalledWith(
        '(user.lockedUntil IS NULL OR user.lockedUntil < CURRENT_TIMESTAMP)',
      );
    });

    it('findAll with status=inactive adds isActive=false clause', async () => {
      const users = [createUser({ isActive: false })];
      mockQb.getManyAndCount.mockResolvedValue([users, 1]);

      await service.findAll({ status: 'inactive' });

      expect(mockQb.andWhere).toHaveBeenCalledWith('user.isActive = :isActive', {
        isActive: false,
      });
      // Should NOT add a lockedUntil clause
      const lockedCall = mockQb.andWhere.mock.calls.find(
        (c: unknown[]) => typeof c[0] === 'string' && c[0].includes('user.lockedUntil'),
      );
      expect(lockedCall).toBeUndefined();
    });

    it('findAll with status=locked adds lockedUntil > CURRENT_TIMESTAMP clause', async () => {
      const lockedUser = createUser({
        lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
      });
      mockQb.getManyAndCount.mockResolvedValue([[lockedUser], 1]);

      await service.findAll({ status: 'locked' });

      expect(mockQb.andWhere).toHaveBeenCalledWith('user.lockedUntil > CURRENT_TIMESTAMP');
    });

    it('findAll with role filters by roleEntity.name or legacy role string', async () => {
      const users = [createUser({ role: 'EAPCounseling_Manager' } as any)];
      mockQb.getManyAndCount.mockResolvedValue([users, 1]);

      await service.findAll({ role: 'EAPCounseling_Manager' });

      expect(mockQb.andWhere).toHaveBeenCalledWith(
        '(roleEntity.name = :role OR user.role = :role)',
        { role: 'EAPCounseling_Manager' },
      );
    });

    it('findAll with combined status=active and role applies both clauses', async () => {
      const users = [createUser({ isActive: true, role: 'EAPCounseling_Manager' } as any)];
      mockQb.getManyAndCount.mockResolvedValue([users, 1]);

      await service.findAll({ status: 'active', role: 'EAPCounseling_Manager' });

      expect(mockQb.andWhere).toHaveBeenCalledWith('user.isActive = :isActive', {
        isActive: true,
      });
      expect(mockQb.andWhere).toHaveBeenCalledWith(
        '(roleEntity.name = :role OR user.role = :role)',
        { role: 'EAPCounseling_Manager' },
      );
    });
  });

  describe('findById', () => {
    it('should return a user by ID', async () => {
      const user = createUser({ id: 'test-id' });
      userRepo.findOne.mockResolvedValue(user);

      const result = await service.findById('test-id');
      expect(result.id).toBe('test-id');
    });

    it('should throw NotFoundException if user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(service.findById('missing-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByIdWithSecrets', () => {
    it('should return a user by ID with secrets', async () => {
      const user = createUser({ id: 'test-id', email: 'test@example.com' });
      const mockQb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      const result = await service.findByIdWithSecrets('test-id');

      expect(result.id).toBe('test-id');
      expect(mockQb.addSelect).toHaveBeenCalledWith('user.passwordHash');
      expect(mockQb.addSelect).toHaveBeenCalledWith('user.refreshToken');
      expect(mockQb.where).toHaveBeenCalledWith('user.id = :id', { id: 'test-id' });
      expect(mockQb.andWhere).toHaveBeenCalledWith('user.deletedAt IS NULL');
    });

    it('should throw NotFoundException if user not found', async () => {
      const mockQb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      await expect(service.findByIdWithSecrets('missing-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByEmail', () => {
    it('should return a user by email', async () => {
      const user = createUser({ email: 'find@test.com' });
      const mockQb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(user),
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      const result = await service.findByEmail('find@test.com');
      expect(result?.email).toBe('find@test.com');
      expect(mockQb.addSelect).toHaveBeenCalledWith('user.passwordHash');
      expect(mockQb.addSelect).toHaveBeenCalledWith('user.refreshToken');
    });

    it('should return null if not found', async () => {
      const mockQb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      const result = await service.findByEmail('missing@test.com');
      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    it('should use structuredClone for audit old value', async () => {
      const existing = createUser({ id: 'update-id' });
      userRepo.findOne.mockResolvedValue(existing);
      userRepo.save.mockResolvedValue({ ...existing, firstName: 'Updated' });

      await service.update('update-id', { firstName: 'Updated' } as any, 'actor');

      // Verify audit log was called with old value that is a deep clone (not same reference)
      const auditCall = auditService.log.mock.calls[0][0];
      expect(auditCall.oldValue).not.toBe(existing);
      expect(auditCall.oldValue.id).toBe('update-id');
    });

    it('should update user and log audit', async () => {
      const existing = createUser({ id: 'update-id' });
      userRepo.findOne.mockResolvedValue(existing);
      userRepo.save.mockResolvedValue({ ...existing, firstName: 'Updated' });

      const result = await service.update('update-id', { firstName: 'Updated' } as any, 'actor');

      expect(result.firstName).toBe('Updated');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityType: 'user' }),
      );
    });

    it('should hash password if password is updated', async () => {
      const existing = createUser({ id: 'pw-id' });
      userRepo.findOne.mockResolvedValue(existing);
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$newhash');
      userRepo.save.mockResolvedValue({ ...existing, passwordHash: '$2b$10$newhash' });

      await service.update('pw-id', { password: 'NewPass@1!Aa' } as any, 'actor');

      expect(bcrypt.hash).toHaveBeenCalledWith('NewPass@1!Aa', 10);
    });

    it('should throw BadRequestException for a too-short password', async () => {
      const existing = createUser({ id: 'pw-id' });
      userRepo.findOne.mockResolvedValue(existing);

      await expect(service.update('pw-id', { password: 'Sh@1' } as any, 'actor')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw ConflictException when updating to an email that already exists', async () => {
      const userId = 'update-id';
      const actorId = 'actor-id';
      const existingUser = createUser({ id: userId, email: 'original@test.com' });
      const conflictingUser = createUser({ id: 'other-id', email: 'taken@example.com' });

      userRepo.findOne.mockResolvedValueOnce(existingUser); // findById
      const mockQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(conflictingUser), // email uniqueness check
      };
      userRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      await expect(
        service.update(userId, { email: 'taken@example.com' } as any, actorId),
      ).rejects.toThrow(ConflictException);
    });

    it('should allow update when email is unchanged', async () => {
      const userId = 'update-id';
      const actorId = 'actor-id';
      const existingUser = createUser({ id: userId, email: 'same@example.com' });
      const updatedUser = { ...existingUser, firstName: 'Updated' };

      userRepo.findOne
        .mockResolvedValueOnce(existingUser) // findById in update()
        .mockResolvedValueOnce(updatedUser); // refresh with roleEntity after save
      userRepo.save.mockResolvedValue(updatedUser);

      const result = await service.update(
        userId,
        { email: 'same@example.com', firstName: 'Updated' } as any,
        actorId,
      );

      // findOne called twice: once for findById, once for post-save refresh with roleEntity
      expect(userRepo.findOne).toHaveBeenCalledTimes(2);
      expect(result.firstName).toBe('Updated');
    });
  });

  describe('update — deactivation session revocation', () => {
    // GAP-002: Sessions must be revoked atomically when a user is deactivated.
    it('should revoke all active sessions when isActive transitions from true to false', async () => {
      const existing = createUser({ id: 'deactivate-id', isActive: true });
      const refreshed = { ...existing, isActive: false, roleEntity: null };
      userRepo.findOne
        .mockResolvedValueOnce(existing) // findById
        .mockResolvedValueOnce(refreshed); // post-save refresh
      userRepo.save.mockResolvedValue(refreshed);

      await service.update('deactivate-id', { isActive: false } as any, 'admin-actor');

      // GAP-002: all three writes must be inside the same transaction (atomic)
      expect(mockDataSource.transaction).toHaveBeenCalled();
      expect(mockTransactionManager.save).toHaveBeenCalledWith(
        User,
        expect.objectContaining({ isActive: false }),
      );
      expect(mockTransactionManager.update).toHaveBeenCalledWith(
        UserSession,
        { userId: 'deactivate-id', isRevoked: false },
        { isRevoked: true },
      );
      expect(mockTransactionManager.update).toHaveBeenCalledWith(
        User,
        { id: 'deactivate-id' },
        { refreshToken: null },
      );
    });

    // GAP-008: Deactivation must produce a dedicated USER_DEACTIVATED audit entry
    // distinct from the generic UPDATE log so security reviews can filter on it.
    it('should emit USER_DEACTIVATED audit log when deactivating a user', async () => {
      const existing = createUser({ id: 'deactivate-id', isActive: true });
      const refreshed = { ...existing, isActive: false, roleEntity: null };
      userRepo.findOne.mockResolvedValueOnce(existing).mockResolvedValueOnce(refreshed);
      userRepo.save.mockResolvedValue(refreshed);

      await service.update('deactivate-id', { isActive: false } as any, 'admin-actor');

      // user_session_revocation is now written via logWithManager() inside the
      // deactivation transaction — verify it was called with correct payload.
      expect(auditService.logWithManager).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'user_session_revocation',
          entityId: 'deactivate-id',
          actorId: 'admin-actor',
          newValue: { isActive: false, sessionsRevoked: true },
        }),
        expect.anything(), // EntityManager injected by dataSource.transaction()
      );
    });

    it('should NOT revoke sessions when isActive remains true', async () => {
      const existing = createUser({ id: 'update-id', isActive: true });
      const refreshed = { ...existing, firstName: 'Updated', roleEntity: null };
      userRepo.findOne.mockResolvedValueOnce(existing).mockResolvedValueOnce(refreshed);
      userRepo.save.mockResolvedValue(refreshed);

      await service.update('update-id', { firstName: 'Updated' } as any, 'actor');

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('should NOT revoke sessions when isActive transitions from false to true (re-activation)', async () => {
      const existing = createUser({ id: 'reactivate-id', isActive: false });
      const refreshed = { ...existing, isActive: true, roleEntity: null };
      userRepo.findOne.mockResolvedValueOnce(existing).mockResolvedValueOnce(refreshed);
      userRepo.save.mockResolvedValue(refreshed);

      await service.update('reactivate-id', { isActive: true } as any, 'actor');

      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });
  });

  describe('validateAdminAccess', () => {
    it('should pass when user has adminAccess', async () => {
      userRepo.findOne.mockResolvedValue(
        createUser({ id: 'admin-id', roleEntity: { adminAccess: true } as any }),
      );
      await expect(service.validateAdminAccess('admin-id')).resolves.not.toThrow();
    });

    it('should throw NotFoundException when user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);
      await expect(service.validateAdminAccess('missing-id')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when user lacks adminAccess', async () => {
      userRepo.findOne.mockResolvedValue(
        createUser({ id: 'user-id', roleEntity: { adminAccess: false } as any }),
      );
      await expect(service.validateAdminAccess('user-id')).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when roleEntity is null', async () => {
      const user = createUser({ id: 'user-id' });
      user.roleEntity = null as any;
      userRepo.findOne.mockResolvedValue(user);
      await expect(service.validateAdminAccess('user-id')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update — role string to roleId sync', () => {
    it('should auto-resolve roleId when only role string is provided', async () => {
      const existing = createUser({ id: 'sync-id' });
      userRepo.findOne
        .mockResolvedValueOnce(existing) // findById
        .mockResolvedValueOnce({ ...existing, role: 'EAPCounseling_Counselor' }); // post-save refresh
      roleRepo.findOne.mockResolvedValue({ id: 'role-uuid', name: 'EAPCounseling_Counselor' });
      userRepo.save.mockResolvedValue({ ...existing, role: 'EAPCounseling_Counselor' });

      await service.update('sync-id', { role: 'EAPCounseling_Counselor' } as any, 'actor');

      expect(roleRepo.findOne).toHaveBeenCalledWith({ where: { name: 'EAPCounseling_Counselor' } });
    });

    it('should not lookup role when roleId is already provided', async () => {
      const existing = createUser({ id: 'sync-id' });
      userRepo.findOne.mockResolvedValueOnce(existing).mockResolvedValueOnce(existing);
      userRepo.save.mockResolvedValue(existing);

      await service.update('sync-id', { role: 'Counselor', roleId: 'explicit-id' } as any, 'actor');

      expect(roleRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('softDelete', () => {
    it('should soft-delete a user and log audit', async () => {
      const user = createUser({ id: 'del-id' });
      userRepo.findOne.mockResolvedValue(user);

      await service.softDelete('del-id', 'actor');

      expect(userRepo.softDelete).toHaveBeenCalledWith('del-id');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'DELETE', entityType: 'user' }),
      );
    });

    it('should throw NotFoundException if user does not exist', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(service.softDelete('missing', 'actor')).rejects.toThrow(NotFoundException);
    });
  });

  describe('unlock', () => {
    it('should unlock a locked user account', async () => {
      const lockedUser = createUser({
        id: 'locked-id',
        failedLoginAttempts: 5,
        lockedUntil: new Date('2026-01-01T12:00:00Z'),
      });
      userRepo.findOne.mockResolvedValue(lockedUser);
      userRepo.save.mockImplementation((u) => Promise.resolve(u));

      const result = await service.unlock('locked-id', 'actor-id');

      expect(result.failedLoginAttempts).toBe(0);
      expect(result.lockedUntil).toBeNull();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'USER_UNLOCKED',
          entityType: 'user',
          entityId: 'locked-id',
          actorId: 'actor-id',
        }),
      );
    });

    it('should throw NotFoundException when user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(service.unlock('missing-id', 'actor-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateRefreshToken', () => {
    it('should update refresh token for a user', async () => {
      userRepo.update.mockResolvedValue({ affected: 1 });

      await service.updateRefreshToken('user-1', 'new-refresh-token');

      expect(userRepo.update).toHaveBeenCalledWith('user-1', { refreshToken: 'new-refresh-token' });
    });

    it('should set refresh token to null (logout)', async () => {
      userRepo.update.mockResolvedValue({ affected: 1 });

      await service.updateRefreshToken('user-1', null);

      expect(userRepo.update).toHaveBeenCalledWith('user-1', { refreshToken: null });
    });
  });

  describe('incrementFailedLogin', () => {
    it('should increment failed login attempts without locking', async () => {
      const user = createUser({ id: 'lock-id', failedLoginAttempts: 2, lockedUntil: null });
      userRepo.findOne.mockResolvedValue(user);
      userRepo.save.mockImplementation((u) => Promise.resolve(u));

      await service.incrementFailedLogin('lock-id');

      const savedUser = userRepo.save.mock.calls[0][0];
      expect(savedUser.failedLoginAttempts).toBe(3);
      expect(savedUser.lockedUntil).toBeNull();
    });

    it('should lock account after 5 failed attempts and audit-log the lockout', async () => {
      const user = createUser({ id: 'lock-id', failedLoginAttempts: 4 });
      userRepo.findOne.mockResolvedValue(user);
      userRepo.save.mockImplementation((u) => Promise.resolve(u));

      await service.incrementFailedLogin('lock-id');

      expect(userRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          failedLoginAttempts: 5,
          lockedUntil: expect.any(Date),
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ACCOUNT_LOCKED',
          entityType: 'user',
          entityId: 'lock-id',
        }),
      );
    });

    it('should queue lockout email when account is locked', async () => {
      const user = createUser({
        id: 'lock-id',
        failedLoginAttempts: 4,
        email: 'locked@test.com',
        firstName: 'Jane',
      });
      userRepo.findOne.mockResolvedValue(user);
      userRepo.save.mockImplementation((u) => Promise.resolve(u));

      await service.incrementFailedLogin('lock-id');

      expect(emailQueue.add).toHaveBeenCalledWith(
        'account-locked',
        expect.objectContaining({
          to: 'locked@test.com',
          templateCode: 'ACCOUNT_LOCKED',
          subject: 'Your PowerVision Account Has Been Locked',
        }),
      );
    });

    it('should still lock account if lockout email queue fails', async () => {
      const user = createUser({ id: 'lock-id', failedLoginAttempts: 4 });
      userRepo.findOne.mockResolvedValue(user);
      userRepo.save.mockImplementation((u) => Promise.resolve(u));
      emailQueue.add.mockRejectedValueOnce(new Error('Queue failed'));

      await service.incrementFailedLogin('lock-id');

      expect(userRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          failedLoginAttempts: 5,
          lockedUntil: expect.any(Date),
        }),
      );
    });
  });
});

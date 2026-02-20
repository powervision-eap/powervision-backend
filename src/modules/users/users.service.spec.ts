import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';
import { User } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createUser } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';

jest.mock('bcrypt');

describe('UsersService', () => {
  let service: UsersService;
  let userRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    userRepo = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: AuditService, useValue: auditService },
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

    it('should throw ConflictException if email already exists', async () => {
      userRepo.findOne.mockResolvedValue(createUser({ email: 'existing@test.com' }));

      await expect(
        service.create({ email: 'existing@test.com', password: 'Pass@123!' } as any, 'actor'),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('should return all non-deleted users', async () => {
      const users = [createUser(), createUser()];
      userRepo.find.mockResolvedValue(users);

      const result = await service.findAll();

      expect(result).toHaveLength(2);
      expect(userRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: expect.anything() }),
        }),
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

      await service.update('pw-id', { password: 'NewPass@1!' } as any, 'actor');

      expect(bcrypt.hash).toHaveBeenCalledWith('NewPass@1!', 10);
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

    it('should lock account after 5 failed attempts', async () => {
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
    });
  });
});

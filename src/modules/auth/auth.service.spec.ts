import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { OtpService } from '../otp/otp.service';
import { AuditService } from '../audit/audit.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { EntraIdStrategy } from './strategies/entra-id.strategy';
import { User, PasswordResetToken, UserSession, PasswordHistory } from '@/database/entities';
import { UpdateSelfDto } from './dto';
import {
  createMockRepository,
  createMockAuditService,
  createMockJwtService,
} from '../../../test/utils/test-helpers';
import { createUser } from '../../../test/utils/fixtures';

jest.mock('bcrypt');

describe('AuthService', () => {
  let service: AuthService;
  let usersService: Partial<UsersService>;
  let jwtService: ReturnType<typeof createMockJwtService>;
  let otpService: Partial<OtpService>;
  let auditService: ReturnType<typeof createMockAuditService>;
  let entraIdStrategy: Partial<EntraIdStrategy>;
  let azureEmailService: { sendPasswordResetEmail: jest.Mock; sendEmail: jest.Mock };
  let azureBlobService: { uploadFile: jest.Mock; deleteFile: jest.Mock };
  let resetTokenRepo: ReturnType<typeof createMockRepository>;
  let sessionRepo: ReturnType<typeof createMockRepository>;
  let passwordHistoryRepo: ReturnType<typeof createMockRepository>;
  let cacheManager: any;
  let mockTransactionManager: { update: jest.Mock; save: jest.Mock; create: jest.Mock };
  let dataSource: { transaction: jest.Mock; getRepository: jest.Mock };

  const testUser = createUser({
    id: 'user-1',
    email: 'test@test.com',
    passwordHash: '$2b$10$hashedpassword',
    mfaEnabled: false,
    isFirstLogin: false,
  });

  const mockIp = '127.0.0.1';
  const mockUserAgent = 'jest-test-agent';

  beforeEach(async () => {
    jwtService = createMockJwtService();
    auditService = createMockAuditService();
    resetTokenRepo = createMockRepository();
    sessionRepo = createMockRepository();
    passwordHistoryRepo = createMockRepository();

    cacheManager = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
    };

    mockTransactionManager = {
      update: jest.fn().mockResolvedValue(undefined),
      save: jest.fn().mockResolvedValue({}),
      create: jest.fn((_, data) => data),
    };

    const mockRoleRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'role-id-regular-user',
        name: 'Regular_User',
      }),
    };

    dataSource = {
      transaction: jest.fn((cb) => cb(mockTransactionManager)),
      getRepository: jest.fn().mockReturnValue(mockRoleRepository),
    };

    usersService = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      findByIdWithSecrets: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateRefreshToken: jest.fn(),
      incrementFailedLogin: jest.fn(),
    };

    otpService = {
      generate: jest.fn(),
      verify: jest.fn(),
    };

    entraIdStrategy = {
      isConfigured: jest.fn().mockReturnValue(false),
      getAuthorizationUrl: jest.fn(),
      exchangeCode: jest.fn(),
    };

    azureEmailService = {
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
      sendEmail: jest.fn().mockResolvedValue(undefined),
    };

    azureBlobService = {
      uploadFile: jest.fn().mockResolvedValue('local://user-photos/test-avatar.jpg'),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: OtpService, useValue: otpService },
        { provide: AuditService, useValue: auditService },
        { provide: AzureEmailService, useValue: azureEmailService },
        { provide: AzureBlobService, useValue: azureBlobService },
        { provide: EntraIdStrategy, useValue: entraIdStrategy },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, any> = {
                'app.jwtAccessExpiry': '15m',
                'app.jwtRefreshExpiry': '7d',
                'app.isDevelopment': false,
              };
              return config[key];
            }),
          },
        },
        { provide: DataSource, useValue: dataSource },
        { provide: getRepositoryToken(PasswordResetToken), useValue: resetTokenRepo },
        { provide: getRepositoryToken(UserSession), useValue: sessionRepo },
        { provide: getRepositoryToken(PasswordHistory), useValue: passwordHistoryRepo },
        { provide: CACHE_MANAGER, useValue: cacheManager },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('validateUser', () => {
    it('should return user data (without passwordHash) on valid credentials', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.validateUser('test@test.com', 'password');

      expect(result).toBeDefined();
      expect(result).not.toHaveProperty('passwordHash');
      expect(result!.email).toBe('test@test.com');
    });

    it('should return null if user not found', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);

      const result = await service.validateUser('missing@test.com', 'password');
      expect(result).toBeNull();
    });

    it('should return null and increment failed login on wrong password', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.validateUser('test@test.com', 'wrong');

      expect(result).toBeNull();
      expect(usersService.incrementFailedLogin).toHaveBeenCalledWith('user-1');
    });

    it('should throw UnauthorizedException if account is locked', async () => {
      const lockedUser = createUser({
        ...testUser,
        lockedUntil: new Date(Date.now() + 60000),
      });
      (usersService.findByEmail as jest.Mock).mockResolvedValue(lockedUser);

      await expect(service.validateUser('test@test.com', 'password')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    // GAP-006: deactivated accounts must throw, not return null, so the HTTP layer
    // can surface a specific error message rather than a generic "bad credentials" one.
    it('should throw UnauthorizedException and audit-log when account is deactivated', async () => {
      const deactivatedUser = createUser({ ...testUser, isActive: false });
      (usersService.findByEmail as jest.Mock).mockResolvedValue(deactivatedUser);

      await expect(
        service.validateUser('test@test.com', 'password', mockIp, mockUserAgent),
      ).rejects.toThrow(UnauthorizedException);

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_FAILED',
          entityId: deactivatedUser.id,
          newValue: { reason: 'account_deactivated' },
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });
  });

  describe('register', () => {
    it('should create user and return tokens', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue(testUser);
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);

      const result = await service.register(
        {
          email: 'new@test.com',
          password: 'Pass@123!',
          firstName: 'New',
          lastName: 'User',
        },
        mockIp,
        mockUserAgent,
      );

      expect(result.accessToken).toBe('mock-jwt-token');
      expect(result.refreshToken).toBe('mock-jwt-token');
      expect(result.user.email).toBe('test@test.com');
      // Distinct USER_REGISTERED event must be emitted before the LOGIN event from issueTokens
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'USER_REGISTERED',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should fallback to string role when default role is not found in DB', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue({
        ...testUser,
        roleId: undefined,
      });
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);

      // Override getRepository to return null for Role lookup
      const mockRoleRepoNull = { findOne: jest.fn().mockResolvedValue(null) };
      dataSource.getRepository.mockReturnValue(mockRoleRepoNull);

      const result = await service.register(
        {
          email: 'norole@test.com',
          password: 'Pass@123!',
          firstName: 'No',
          lastName: 'Role',
        },
        mockIp,
        mockUserAgent,
      );

      expect(usersService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'Regular_User', // fallback string
          roleId: undefined,
        }),
        null,
      );
      expect(result).toHaveProperty('accessToken');
    });

    it('should throw ConflictException if email exists', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);

      await expect(
        service.register({
          email: 'test@test.com',
          password: 'Pass@123!',
          firstName: 'Test',
          lastName: 'User',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should block registration when assigned role has cmsAccess=false', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue({
        ...testUser,
        roleId: 'role-mobile-only',
      });

      // Override getRepository to return Regular_User for seed lookup, then cmsAccess=false for assertCmsAccess
      const mobileRoleRepo = {
        findOne: jest
          .fn()
          .mockResolvedValueOnce({ id: 'role-mobile-only', name: 'Regular_User' }) // register() role lookup
          .mockResolvedValueOnce({ cmsAccess: false }), // assertCmsAccess() lookup
      };
      dataSource.getRepository.mockReturnValue(mobileRoleRepo);

      await expect(
        service.register(
          {
            email: 'employee@client.com',
            password: 'Pass@123!',
            firstName: 'Employee',
            lastName: 'User',
          },
          mockIp,
          mockUserAgent,
        ),
      ).rejects.toThrow(UnauthorizedException);

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_FAILED',
          newValue: { reason: 'cms_access_denied' },
        }),
      );
    });
  });

  describe('login', () => {
    it('should always require MFA (OTP on every login)', async () => {
      const result = await service.login(testUser as any, mockIp, mockUserAgent);

      expect(result).toHaveProperty('requiresMfa', true);
      expect(result).toHaveProperty('tempToken');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_MFA_REQUIRED',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should return requiresMfa when MFA is enabled', async () => {
      const mfaUser = { ...testUser, mfaEnabled: true } as any;

      const result = await service.login(mfaUser, mockIp, mockUserAgent);

      expect(result).toHaveProperty('requiresMfa', true);
      expect(result).toHaveProperty('tempToken');
      expect(otpService.generate).toHaveBeenCalled();
    });

    it('should still require MFA for first-login users (password change checked after MFA)', async () => {
      const firstLoginUser = { ...testUser, isFirstLogin: true } as any;

      const result = await service.login(firstLoginUser, mockIp, mockUserAgent);

      // login() always demands MFA first; requiresPasswordChange is returned by verifyMfa()
      expect(result).toHaveProperty('requiresMfa', true);
      expect(result).toHaveProperty('tempToken');
    });

    it('should skip OTP and issue tokens directly in development mode', async () => {
      const cfgService = (service as any).configService as { get: jest.Mock };
      const original = cfgService.get.getMockImplementation();
      cfgService.get.mockImplementation((key: string) => {
        if (key === 'app.skipOtp') return true;
        const config: Record<string, any> = {
          'app.jwtAccessExpiry': '15m',
          'app.jwtRefreshExpiry': '7d',
        };
        return config[key];
      });

      const result = await service.login(testUser as any, mockIp, mockUserAgent);

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(otpService.generate).not.toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'LOGIN' }));

      cfgService.get.mockImplementation(original);
    });

    it('should require password change when SKIP_OTP=true and user isFirstLogin=true', async () => {
      const firstLoginUser = { ...testUser, isFirstLogin: true } as any;
      const cfgService = (service as any).configService as { get: jest.Mock };
      const original = cfgService.get.getMockImplementation();
      cfgService.get.mockImplementation((key: string) => {
        if (key === 'app.skipOtp') return true;
        const config: Record<string, any> = {
          'app.jwtAccessExpiry': '15m',
          'app.jwtRefreshExpiry': '7d',
        };
        return config[key];
      });

      const result = await service.login(firstLoginUser, mockIp, mockUserAgent);

      // OTP is skipped but first-login password change must still be enforced —
      // otherwise the frontend gets full tokens with isFirstLogin=true and traps
      // the user in a redirect loop (dashboard ↔ set-password).
      expect(result).toHaveProperty('requiresPasswordChange', true);
      expect(result).toHaveProperty('tempToken');
      expect(result).not.toHaveProperty('accessToken');
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'LOGIN' }));

      cfgService.get.mockImplementation(original);
    });

    it('should throw UnauthorizedException and log cms_access_denied when role has cmsAccess=false', async () => {
      const mobileOnlyUser = createUser({
        id: 'user-mobile',
        roleId: 'role-mobile-only',
        roleEntity: { adminAccess: false, cmsAccess: false, name: 'Regular_User' },
      });

      // Override getRepository to return a role with cmsAccess: false
      const mobileRoleRepo = {
        findOne: jest.fn().mockResolvedValue({ cmsAccess: false }),
      };
      dataSource.getRepository.mockReturnValue(mobileRoleRepo);

      await expect(service.login(mobileOnlyUser as any, mockIp, mockUserAgent)).rejects.toThrow(
        UnauthorizedException,
      );

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_FAILED',
          entityId: 'user-mobile',
          newValue: { reason: 'cms_access_denied' },
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should allow login when role has cmsAccess=true', async () => {
      const cmsUser = createUser({
        id: 'user-cms',
        roleId: 'role-cms',
        roleEntity: { adminAccess: false, cmsAccess: true, name: 'EAPCounseling_Counselor' },
      });

      const cmsRoleRepo = {
        findOne: jest.fn().mockResolvedValue({ cmsAccess: true }),
      };
      dataSource.getRepository.mockReturnValue(cmsRoleRepo);

      const result = await service.login(cmsUser as any, mockIp, mockUserAgent);

      // Should proceed to MFA step (not throw)
      expect(result).toHaveProperty('requiresMfa', true);
    });

    it('should allow login when user has no roleId (pre-RBAC backward compat)', async () => {
      // testUser has roleId: null — assertCmsAccess should pass through without blocking
      const result = await service.login(testUser as any, mockIp, mockUserAgent);
      expect(result).toHaveProperty('requiresMfa', true);
    });
  });

  describe('changePassword', () => {
    it('should change password when current password is valid', async () => {
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(testUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      // First call: compare current password (true), subsequent: password history checks (false)
      (bcrypt.compare as jest.Mock)
        .mockResolvedValueOnce(true) // current password valid
        .mockResolvedValue(false); // no history match
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$newhash');
      (usersService.update as jest.Mock).mockResolvedValue(testUser);
      passwordHistoryRepo.find.mockResolvedValue([]);
      passwordHistoryRepo.create.mockReturnValue({
        userId: 'user-1',
        passwordHash: '$2b$10$hashedpassword',
      });
      passwordHistoryRepo.save.mockResolvedValue({ id: 'ph-1' });

      const result = await service.changePassword(
        'user-1',
        'oldPass',
        'NewPass@1!',
        mockIp,
        mockUserAgent,
      );

      expect(result.message).toContain('Password changed');
      expect(usersService.update).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ isFirstLogin: false }),
        'user-1',
      );
      expect(passwordHistoryRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PASSWORD_CHANGED',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should throw BadRequestException on wrong current password', async () => {
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(testUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.changePassword('user-1', 'wrong', 'NewPass@1!')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw ConflictException if password was recently used', async () => {
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(testUser);
      (bcrypt.compare as jest.Mock)
        .mockResolvedValueOnce(true) // current password valid
        .mockResolvedValueOnce(true); // history match found
      passwordHistoryRepo.find.mockResolvedValue([
        { id: 'ph-1', userId: 'user-1', passwordHash: '$2b$10$oldhash' },
      ]);

      await expect(service.changePassword('user-1', 'oldPass', 'ReusedPass@1!')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('setInitialPassword', () => {
    it('should set initial password and return tokens with isFirstLogin false', async () => {
      const firstLoginUser = createUser({
        ...testUser,
        isFirstLogin: true,
      });
      const updatedUser = createUser({
        ...testUser,
        isFirstLogin: false,
      });

      jwtService.verify.mockReturnValue({ sub: 'user-1', purpose: 'password_change' });
      (usersService.findByIdWithSecrets as jest.Mock)
        .mockResolvedValueOnce(firstLoginUser) // first call: get user
        .mockResolvedValueOnce(updatedUser); // second call: re-fetch after update
      (bcrypt.hash as jest.Mock).mockResolvedValue('$2b$10$newhash');
      (usersService.update as jest.Mock).mockResolvedValue(updatedUser);
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);
      passwordHistoryRepo.find.mockResolvedValue([]);
      passwordHistoryRepo.create.mockReturnValue({
        userId: 'user-1',
        passwordHash: '$2b$10$hashedpassword',
      });
      passwordHistoryRepo.save.mockResolvedValue({ id: 'ph-1' });

      const result = await service.setInitialPassword(
        'temp-token',
        'NewSecurePass@1!',
        mockIp,
        mockUserAgent,
      );

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(usersService.update).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ isFirstLogin: false }),
        'user-1',
      );
      expect(passwordHistoryRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'INITIAL_PASSWORD_SET',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should throw UnauthorizedException if token purpose is invalid', async () => {
      jwtService.verify.mockReturnValue({ sub: 'user-1', purpose: 'mfa' });

      await expect(service.setInitialPassword('temp-token', 'NewSecurePass@1!')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw ConflictException if password was recently used', async () => {
      jwtService.verify.mockReturnValue({ sub: 'user-1', purpose: 'password_change' });
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(testUser);
      (bcrypt.compare as jest.Mock).mockResolvedValueOnce(true); // history match found
      passwordHistoryRepo.find.mockResolvedValue([
        { id: 'ph-1', userId: 'user-1', passwordHash: '$2b$10$oldhash' },
      ]);

      await expect(service.setInitialPassword('temp-token', 'ReusedPass@1!')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('logout', () => {
    it('should clear refresh token and revoke sessions', async () => {
      const userWithToken = { ...testUser, refreshToken: 'refresh-token-123' };
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(userWithToken);
      cacheManager.set.mockResolvedValue(undefined);

      // Mock transaction manager
      const mockManager = {
        update: jest.fn().mockResolvedValue({ affected: 1 }),
      };
      dataSource.transaction.mockImplementation(async (cb) => await cb(mockManager));

      const result = await service.logout('user-1', mockIp, mockUserAgent);

      expect(result.message).toContain('Logged out');
      expect(usersService.findByIdWithSecrets).toHaveBeenCalledWith('user-1');
      expect(cacheManager.set).toHaveBeenCalledWith(
        expect.stringContaining('blacklist:refresh:'),
        '1',
        7 * 24 * 60 * 60 * 1000,
      );
      expect(dataSource.transaction).toHaveBeenCalled();
      expect(mockManager.update).toHaveBeenCalledTimes(2); // User + UserSession
      expect(mockManager.update).toHaveBeenCalledWith(
        expect.anything(), // User entity
        { id: 'user-1' },
        { refreshToken: null },
      );
      expect(mockManager.update).toHaveBeenCalledWith(
        expect.anything(), // UserSession entity
        { userId: 'user-1', isRevoked: false },
        { isRevoked: true },
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGOUT',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });
  });

  describe('getProfile', () => {
    /** Helper: mock getRepository to return a User repo and a RolePermission repo */
    const mockGetProfileRepos = (userRepoOverride: Record<string, jest.Mock>) => {
      const mockPermRepo = { find: jest.fn().mockResolvedValue([]) };
      dataSource.getRepository.mockImplementation((entity: unknown) => {
        const entityName = typeof entity === 'function' ? entity.name : String(entity);
        if (entityName === 'RolePermission') return mockPermRepo;
        return userRepoOverride;
      });
      return mockPermRepo;
    };

    it('should return user profile without sensitive fields', async () => {
      const mockUserRepo = {
        findOne: jest.fn().mockResolvedValue({
          ...testUser,
          roleEntity: {
            name: 'Regular_User',
            displayName: 'Regular User',
            adminAccess: false,
            cmsAccess: false,
            mobileAccess: true,
            permissionsVersion: new Date('2025-01-01'),
          },
        }),
      };
      mockGetProfileRepos(mockUserRepo);

      const result = (await service.getProfile('user-1')) as any;

      expect(result.passwordHash).toBeUndefined();
      expect(result.refreshToken).toBeUndefined();
      expect(result.email).toBe('test@test.com');
      expect(mockUserRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'user-1', deletedAt: expect.anything() },
        relations: ['roleEntity'],
      });
    });

    it('should not include failedLoginAttempts, lockedUntil, or entraId in profile response', async () => {
      const sensitiveUser = {
        ...testUser,
        failedLoginAttempts: 3,
        lockedUntil: new Date('2026-03-08T10:00:00Z'),
        entraId: 'entra-object-id-secret',
        roleEntity: {
          name: 'Regular_User',
          displayName: 'Regular User',
          adminAccess: false,
          cmsAccess: false,
          mobileAccess: true,
          permissionsVersion: new Date('2025-01-01'),
        },
      };
      const mockUserRepo = {
        findOne: jest.fn().mockResolvedValue(sensitiveUser),
      };
      mockGetProfileRepos(mockUserRepo);

      const result = (await service.getProfile('user-1')) as any;

      // Security fields stripped at service layer
      expect(result).not.toHaveProperty('failedLoginAttempts');
      expect(result).not.toHaveProperty('lockedUntil');
      expect(result).not.toHaveProperty('entraId');
      expect(result).not.toHaveProperty('passwordHash');
      expect(result).not.toHaveProperty('refreshToken');

      // Safe fields preserved
      expect(result).toHaveProperty('id', 'user-1');
      expect(result).toHaveProperty('email', 'test@test.com');
      expect(result).toHaveProperty('firstName', 'Test');
      expect(result).toHaveProperty('mfaEnabled', false); // User can see own MFA status
    });

    it('should throw NotFoundException when user is not found', async () => {
      const mockUserRepo = {
        findOne: jest.fn().mockResolvedValue(null),
      };
      mockGetProfileRepos(mockUserRepo);

      await expect(service.getProfile('nonexistent-user')).rejects.toThrow(NotFoundException);
    });

    it('should return exactly the ProfileResponseDto fields (no extra fields leak)', async () => {
      const fullUser = {
        id: 'user-1',
        email: 'test@test.com',
        firstName: 'Test',
        lastName: 'User',
        role: 'Regular_User',
        roleId: 'role-uuid',
        isActive: true,
        isFirstLogin: false,
        mfaEnabled: true,
        passwordChangedAt: new Date('2026-01-01'),
        avatarUrl: null,
        createdAt: new Date('2025-01-01'),
        updatedAt: new Date('2026-01-01'),
        // sensitive fields — must not appear in result
        passwordHash: 'hashed-pw',
        refreshToken: 'token-xyz',
        failedLoginAttempts: 5,
        lockedUntil: new Date('2026-03-08'),
        entraId: 'azure-entra-id',
        deletedAt: null,
        deletedBy: null,
        roleEntity: {
          name: 'Regular_User',
          displayName: 'Regular User',
          adminAccess: false,
          cmsAccess: true,
          mobileAccess: true,
          permissionsVersion: new Date('2025-01-01'),
        },
      };
      const mockUserRepo = { findOne: jest.fn().mockResolvedValue(fullUser) };
      mockGetProfileRepos(mockUserRepo);

      const result = (await service.getProfile('user-1')) as any;

      // Allowed fields present
      expect(result).toHaveProperty('id', 'user-1');
      expect(result).toHaveProperty('email', 'test@test.com');
      expect(result).toHaveProperty('mfaEnabled', true); // intentionally exposed
      expect(result).toHaveProperty('isActive', true);
      expect(result).toHaveProperty('roleEntity');
      expect(result).toHaveProperty('modulePermissions');

      // Sensitive fields must be absent
      expect(result).not.toHaveProperty('passwordHash');
      expect(result).not.toHaveProperty('refreshToken');
      expect(result).not.toHaveProperty('failedLoginAttempts');
      expect(result).not.toHaveProperty('lockedUntil');
      expect(result).not.toHaveProperty('entraId');

      // permissionsVersion must be a millisecond epoch number, not a raw Date
      expect(typeof result.roleEntity.permissionsVersion).toBe('number');
      expect(result.roleEntity.permissionsVersion).toBe(new Date('2025-01-01').getTime());
    });
  });

  describe('getEntraLoginUrl', () => {
    it('should throw BadRequestException if Entra ID not configured', async () => {
      (entraIdStrategy.isConfigured as jest.Mock).mockReturnValue(false);

      await expect(service.getEntraLoginUrl()).rejects.toThrow(BadRequestException);
    });

    it('should return authorization URL when Entra ID is configured', async () => {
      (entraIdStrategy.isConfigured as jest.Mock).mockReturnValue(true);
      (entraIdStrategy.getAuthorizationUrl as jest.Mock).mockResolvedValue(
        'https://login.microsoftonline.com/authorize',
      );

      const result = await service.getEntraLoginUrl();

      expect(result.url).toBe('https://login.microsoftonline.com/authorize');
      expect(entraIdStrategy.getAuthorizationUrl).toHaveBeenCalled();
    });
  });

  describe('verifyMfa', () => {
    it('should verify MFA and return tokens if not first login', async () => {
      const mfaPayload = { sub: 'user-1', purpose: 'mfa' };
      jwtService.verify.mockReturnValue(mfaPayload);
      (usersService.findById as jest.Mock).mockResolvedValue(testUser);
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);
      (otpService.verify as jest.Mock).mockResolvedValue(undefined);

      const result = await service.verifyMfa('temp-token', '123456', mockIp, mockUserAgent);

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(otpService.verify).toHaveBeenCalledWith('user-1', '123456', 'login_mfa');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_MFA_VERIFIED',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should return requiresPasswordChange if user is first login after MFA', async () => {
      const mfaPayload = { sub: 'user-1', purpose: 'mfa' };
      const firstLoginUser = { ...testUser, isFirstLogin: true };
      jwtService.verify.mockReturnValue(mfaPayload);
      (usersService.findById as jest.Mock).mockResolvedValue(firstLoginUser);
      (otpService.verify as jest.Mock).mockResolvedValue(undefined);

      const result = await service.verifyMfa('temp-token', '123456', mockIp, mockUserAgent);

      expect(result).toHaveProperty('requiresPasswordChange', true);
      expect(result).toHaveProperty('tempToken');
    });

    it('should throw UnauthorizedException if token purpose is invalid', async () => {
      const invalidPayload = { sub: 'user-1', purpose: 'wrong' };
      jwtService.verify.mockReturnValue(invalidPayload);

      await expect(service.verifyMfa('temp-token', '123456')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if token is invalid', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await expect(service.verifyMfa('bad-token', '123456')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('resendOtp', () => {
    it('should resend OTP when user exists', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);
      (otpService.generate as jest.Mock).mockResolvedValue(undefined);

      const result = await service.resendOtp('test@test.com');

      expect(result.message).toBe('OTP resent successfully.');
      expect(otpService.generate).toHaveBeenCalledWith('user-1', 'login_mfa', 'test@test.com');
    });

    it('should return success message even for non-existent email (prevent enumeration)', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);

      const result = await service.resendOtp('nonexistent@test.com');

      expect(result.message).toBe('If the account exists, a new OTP has been sent.');
      expect(otpService.generate).not.toHaveBeenCalled();
    });
  });

  describe('forgotPassword', () => {
    it('should generate reset token and send email for valid email', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-token');
      resetTokenRepo.count.mockResolvedValue(0); // No recent tokens
      resetTokenRepo.update.mockResolvedValue(undefined);
      resetTokenRepo.create.mockReturnValue({ userId: 'user-1', tokenHash: 'hashed-token' });
      resetTokenRepo.save.mockResolvedValue({ id: 'token-1' });

      const result = await service.forgotPassword('test@test.com', mockIp, mockUserAgent);

      expect(result.message).toBe('If the email exists, a reset link has been sent.');
      expect(azureEmailService.sendPasswordResetEmail).toHaveBeenCalledWith(
        'test@test.com',
        expect.any(String),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PASSWORD_RESET_REQUESTED',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should return success message even for non-existent email (prevent enumeration)', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);

      const result = await service.forgotPassword('nonexistent@test.com');

      expect(result.message).toBe('If the email exists, a reset link has been sent.');
      expect(azureEmailService.sendPasswordResetEmail).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('should enforce rate limit of 5 password reset requests per day', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);
      resetTokenRepo.count.mockResolvedValue(5); // At limit
      const loggerSpy = jest.spyOn((service as any).logger, 'warn');

      const result = await service.forgotPassword('test@test.com');

      expect(result.message).toBe('If the email exists, a reset link has been sent.');
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('Password reset rate limit exceeded'),
      );
      expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('t***@test.com'));
      expect(azureEmailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('should count all tokens including used/expired in rate limit', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);
      resetTokenRepo.count.mockResolvedValue(3); // Below limit
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-token');
      resetTokenRepo.update.mockResolvedValue(undefined);
      resetTokenRepo.create.mockReturnValue({ userId: 'user-1', tokenHash: 'hashed-token' });
      resetTokenRepo.save.mockResolvedValue({ id: 'token-1' });

      const result = await service.forgotPassword('test@test.com', mockIp, mockUserAgent);

      expect(result.message).toBe('If the email exists, a reset link has been sent.');
      expect(resetTokenRepo.count).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          createdAt: expect.anything(), // MoreThan(oneDayAgo)
        },
      });
      expect(azureEmailService.sendPasswordResetEmail).toHaveBeenCalled();
    });

    it('should still succeed when email sending fails', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);
      resetTokenRepo.count.mockResolvedValue(0); // No recent tokens
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-token');
      resetTokenRepo.update.mockResolvedValue(undefined);
      resetTokenRepo.create.mockReturnValue({ userId: 'user-1', tokenHash: 'hashed-token' });
      resetTokenRepo.save.mockResolvedValue({ id: 'token-1' });
      azureEmailService.sendPasswordResetEmail.mockRejectedValue(new Error('Email service down'));
      const loggerSpy = jest.spyOn((service as any).logger, 'error');

      const result = await service.forgotPassword('test@test.com', mockIp, mockUserAgent);

      expect(result.message).toBe('If the email exists, a reset link has been sent.');
      expect(loggerSpy).toHaveBeenCalledWith(
        'Failed to send password reset email',
        expect.objectContaining({
          email: 't***@test.com',
          error: 'Email service down',
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PASSWORD_RESET_REQUESTED',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should handle non-Error exceptions when email sending fails', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(testUser);
      resetTokenRepo.count.mockResolvedValue(0); // No recent tokens
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-token');
      resetTokenRepo.update.mockResolvedValue(undefined);
      resetTokenRepo.create.mockReturnValue({ userId: 'user-1', tokenHash: 'hashed-token' });
      resetTokenRepo.save.mockResolvedValue({ id: 'token-1' });
      azureEmailService.sendPasswordResetEmail.mockRejectedValue('String error');
      const loggerSpy = jest.spyOn((service as any).logger, 'error');

      const result = await service.forgotPassword('test@test.com', mockIp, mockUserAgent);

      expect(result.message).toBe('If the email exists, a reset link has been sent.');
      expect(loggerSpy).toHaveBeenCalledWith(
        'Failed to send password reset email',
        expect.objectContaining({
          email: 't***@test.com',
          error: 'String error',
        }),
      );
    });
  });

  describe('resetPassword', () => {
    it('should reset password with valid token', async () => {
      const resetToken = {
        id: 'token-1',
        userId: 'user-1',
        tokenHash: 'hashed-token',
        tokenPrefix: 'raw-token01234567'.substring(0, 16),
        isUsed: false,
        expiresAt: new Date(Date.now() + 10000),
      };
      resetTokenRepo.findOne.mockResolvedValue(resetToken);
      (bcrypt.compare as jest.Mock)
        .mockResolvedValueOnce(true) // token hash match
        .mockResolvedValue(false); // no password history match
      (bcrypt.hash as jest.Mock).mockResolvedValue('new-hashed-password');
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(testUser);
      (usersService.update as jest.Mock).mockResolvedValue(testUser);
      resetTokenRepo.update.mockResolvedValue(undefined);
      passwordHistoryRepo.find.mockResolvedValue([]);
      passwordHistoryRepo.create.mockReturnValue({
        userId: 'user-1',
        passwordHash: '$2b$10$hashedpassword',
      });
      passwordHistoryRepo.save.mockResolvedValue({ id: 'ph-1' });

      const result = await service.resetPassword(
        'raw-token01234567abcdef',
        'NewPass@123!',
        mockIp,
        mockUserAgent,
      );

      expect(result.message).toContain('Password reset successful');
      expect(usersService.update).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ passwordHash: 'new-hashed-password', failedLoginAttempts: 0 }),
        'user-1',
      );
      expect(resetTokenRepo.update).toHaveBeenCalledWith('token-1', { isUsed: true });
      expect(passwordHistoryRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PASSWORD_RESET_COMPLETED',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should throw BadRequestException for invalid or expired token', async () => {
      resetTokenRepo.findOne.mockResolvedValue(null);

      await expect(service.resetPassword('invalid-token-pad', 'NewPass@123!')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when token hash does not match', async () => {
      const resetToken = {
        id: 'token-1',
        userId: 'user-1',
        tokenHash: 'hashed-token',
        tokenPrefix: 'raw-token01234567'.substring(0, 16),
        isUsed: false,
        expiresAt: new Date(Date.now() + 10000),
      };
      resetTokenRepo.findOne.mockResolvedValue(resetToken);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.resetPassword('raw-token01234567abcdef', 'NewPass@123!'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.resetPassword('raw-token01234567abcdef', 'NewPass@123!'),
      ).rejects.toThrow('Invalid or expired reset token');
    });

    it('should unlock account if it was locked', async () => {
      const lockedUser = { ...testUser, lockedUntil: new Date(Date.now() + 10000) };
      const resetToken = {
        id: 'token-1',
        userId: 'user-1',
        tokenHash: 'hashed-token',
        tokenPrefix: 'raw-token01234567'.substring(0, 16),
        isUsed: false,
        expiresAt: new Date(Date.now() + 10000),
      };
      resetTokenRepo.findOne.mockResolvedValue(resetToken);
      (bcrypt.compare as jest.Mock)
        .mockResolvedValueOnce(true) // token hash match
        .mockResolvedValue(false); // no password history match
      (bcrypt.hash as jest.Mock).mockResolvedValue('new-hashed-password');
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(lockedUser);
      (usersService.update as jest.Mock).mockResolvedValue(lockedUser);
      resetTokenRepo.update.mockResolvedValue(undefined);
      passwordHistoryRepo.find.mockResolvedValue([]);
      passwordHistoryRepo.create.mockReturnValue({
        userId: 'user-1',
        passwordHash: '$2b$10$hashedpassword',
      });
      passwordHistoryRepo.save.mockResolvedValue({ id: 'ph-1' });

      await service.resetPassword('raw-token01234567abcdef', 'NewPass@123!', mockIp, mockUserAgent);

      expect(usersService.update).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ lockedUntil: null }),
        'user-1',
      );
    });
  });

  // ── validateResetToken ──────────────────────────────────────────────────────
  // Pre-flight check called by the reset-password page on mount.
  // Determines whether "Link Expired or Invalid" UI shows before the user
  // interacts with the form (TC-3.7).  Zero tests here was the reason every
  // reset link ever showed "Link Expired or Invalid" — the hash-mismatch and
  // not-found paths were never verified at the service layer.

  describe('validateResetToken', () => {
    const RAW_TOKEN = 'abcdefghijklmnop_suffix';
    const TOKEN_PREFIX = RAW_TOKEN.substring(0, 16); // 'abcdefghijklmnop'

    const validDbToken = {
      id: 'token-1',
      userId: 'user-1',
      tokenHash: 'hashed-token',
      tokenPrefix: TOKEN_PREFIX,
      isUsed: false,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    };

    it('returns { valid: true } when token exists, is unused, not expired, and hash matches', async () => {
      resetTokenRepo.findOne.mockResolvedValue(validDbToken);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.validateResetToken(RAW_TOKEN);

      expect(result).toEqual({ valid: true });
      expect(resetTokenRepo.findOne).toHaveBeenCalledWith({
        where: expect.objectContaining({ tokenPrefix: TOKEN_PREFIX, isUsed: false }),
      });
      expect(bcrypt.compare).toHaveBeenCalledWith(RAW_TOKEN, validDbToken.tokenHash);
    });

    it('returns { valid: false } when token is not found (used, expired, or non-existent)', async () => {
      // Covers all three "not found" cases: isUsed:true, expiresAt<=now, no record.
      resetTokenRepo.findOne.mockResolvedValue(null);

      const result = await service.validateResetToken(RAW_TOKEN);

      expect(result).toEqual({ valid: false });
      // bcrypt.compare must NOT be called on a null record — would throw with null hash
      expect(bcrypt.compare).not.toHaveBeenCalled();
    });

    it('returns { valid: false } when token record exists but hash does not match (tampered token)', async () => {
      resetTokenRepo.findOne.mockResolvedValue(validDbToken);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.validateResetToken(RAW_TOKEN);

      expect(result).toEqual({ valid: false });
    });
  });

  describe('refreshToken', () => {
    it('should return new tokens with valid refresh token', async () => {
      const rawToken = 'valid-refresh-token';
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const payload = { sub: 'user-1', email: 'test@test.com', role: 'hr_poc' };
      const userWithToken = { ...testUser, refreshToken: tokenHash };
      jwtService.verify.mockReturnValue(payload);
      cacheManager.get.mockResolvedValue(null); // Not blacklisted
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(userWithToken);
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);

      const result = await service.refreshToken(rawToken, mockIp, mockUserAgent);

      expect(cacheManager.get).toHaveBeenCalledWith(`blacklist:refresh:${tokenHash}`);
      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      // IP and user-agent must propagate through refreshToken → issueTokens → audit log
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should throw UnauthorizedException if refresh token is blacklisted', async () => {
      const payload = { sub: 'user-1', email: 'test@test.com', role: 'hr_poc' };
      jwtService.verify.mockReturnValue(payload);
      cacheManager.get.mockResolvedValue('1'); // Blacklisted

      await expect(service.refreshToken('blacklisted-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if refresh token does not match', async () => {
      const payload = { sub: 'user-1', email: 'test@test.com', role: 'hr_poc' };
      const userWithDifferentToken = { ...testUser, refreshToken: 'different-token' };
      jwtService.verify.mockReturnValue(payload);
      cacheManager.get.mockResolvedValue(null);
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(userWithDifferentToken);

      await expect(service.refreshToken('wrong-token')).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if user not found', async () => {
      const payload = { sub: 'user-1', email: 'test@test.com', role: 'hr_poc' };
      jwtService.verify.mockReturnValue(payload);
      cacheManager.get.mockResolvedValue(null);
      (usersService.findByIdWithSecrets as jest.Mock).mockImplementation(() => {
        throw new NotFoundException('User not found');
      });

      await expect(service.refreshToken('valid-refresh-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if token is invalid', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await expect(service.refreshToken('invalid-token')).rejects.toThrow(UnauthorizedException);
    });

    // GAP-001: deactivated user must not be able to extend session via refresh token
    it('should throw UnauthorizedException when user account is deactivated', async () => {
      const rawToken = 'valid-refresh-token';
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const payload = { sub: 'user-1', email: 'test@test.com', role: 'admin' };
      const deactivatedUser = createUser({ ...testUser, isActive: false, refreshToken: tokenHash });
      jwtService.verify.mockReturnValue(payload);
      cacheManager.get.mockResolvedValue(null); // not blacklisted
      (usersService.findByIdWithSecrets as jest.Mock).mockResolvedValue(deactivatedUser);

      // Assert both class and message — message assertion guards against the broad
      // catch block silently overwriting the deactivation error (NEW-001 / GAP-001).
      await expect(service.refreshToken(rawToken)).rejects.toThrow(UnauthorizedException);
      await expect(service.refreshToken(rawToken)).rejects.toThrow(
        'Your account has been deactivated',
      );
    });
  });

  describe('handleEntraCallback', () => {
    it('should create new user and return tokens for new Entra ID user', async () => {
      const entraUser = {
        oid: 'entra-id-123',
        email: 'newuser@company.com',
        name: 'John Doe',
        preferred_username: 'johndoe',
      };
      (entraIdStrategy.exchangeCode as jest.Mock).mockResolvedValue(entraUser);
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue({
        ...testUser,
        id: 'new-user-1',
        email: 'newuser@company.com',
      });
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);

      const result = await service.handleEntraCallback('auth-code', mockIp, mockUserAgent);

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(usersService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'newuser@company.com',
          firstName: 'John',
          lastName: 'Doe',
        }),
        null,
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_ENTRA_ID',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should link Entra ID to existing user without entraId', async () => {
      const entraUser = {
        oid: 'entra-id-123',
        email: 'test@test.com',
        name: 'Test User',
        preferred_username: 'testuser',
      };
      const existingUser = { ...testUser, entraId: null };
      (entraIdStrategy.exchangeCode as jest.Mock).mockResolvedValue(entraUser);
      (usersService.findByEmail as jest.Mock).mockResolvedValue(existingUser);
      (usersService.update as jest.Mock).mockResolvedValue(existingUser);
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);

      const result = await service.handleEntraCallback('auth-code', mockIp, mockUserAgent);

      expect(result).toHaveProperty('accessToken');
      expect(usersService.update).toHaveBeenCalledWith(
        'user-1',
        { entraId: 'entra-id-123' },
        'user-1',
      );
    });

    it('should use preferred_username as firstName when name is empty', async () => {
      const entraUser = {
        oid: 'entra-id-456',
        email: 'noname@company.com',
        name: '',
        preferred_username: 'noname_user',
      };
      (entraIdStrategy.exchangeCode as jest.Mock).mockResolvedValue(entraUser);
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue({
        ...testUser,
        id: 'new-user-2',
        email: 'noname@company.com',
      });
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);

      await service.handleEntraCallback('auth-code', mockIp, mockUserAgent);

      expect(usersService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'noname@company.com',
          firstName: 'noname_user',
          lastName: '',
        }),
        null,
      );
    });

    it('should throw BadRequestException when default role is missing for new Entra user', async () => {
      const entraUser = {
        oid: 'entra-id-999',
        email: 'norole@company.com',
        name: 'No Role User',
        preferred_username: 'norole',
      };
      (entraIdStrategy.exchangeCode as jest.Mock).mockResolvedValue(entraUser);
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);

      // Mock the Role repository to return null (Regular_User role doesn't exist)
      const mockRoleRepoNoRole = {
        findOne: jest.fn().mockResolvedValue(null),
      };
      dataSource.getRepository.mockReturnValue(mockRoleRepoNoRole);

      await expect(service.handleEntraCallback('auth-code', mockIp, mockUserAgent)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should not update entraId if already linked', async () => {
      const entraUser = {
        oid: 'entra-id-123',
        email: 'test@test.com',
        name: 'Test User',
        preferred_username: 'testuser',
      };
      const existingUser = { ...testUser, entraId: 'entra-id-123' };
      (entraIdStrategy.exchangeCode as jest.Mock).mockResolvedValue(entraUser);
      (usersService.findByEmail as jest.Mock).mockResolvedValue(existingUser);
      (usersService.updateRefreshToken as jest.Mock).mockResolvedValue(undefined);

      const result = await service.handleEntraCallback('auth-code', mockIp, mockUserAgent);

      expect(result).toHaveProperty('accessToken');
      expect(usersService.update).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ entraId: expect.anything() }),
        expect.anything(),
      );
    });

    it('should throw UnauthorizedException when Entra user role has cmsAccess=false', async () => {
      const entraUser = {
        oid: 'entra-123',
        email: 'test@test.com',
        name: 'Test',
        preferred_username: 'test',
      };
      const mobileOnlyUser = { ...testUser, roleId: 'role-mobile' };
      (entraIdStrategy.exchangeCode as jest.Mock).mockResolvedValue(entraUser);
      (usersService.findByEmail as jest.Mock).mockResolvedValue(mobileOnlyUser);
      dataSource.getRepository.mockReturnValue({
        findOne: jest.fn().mockResolvedValue({ cmsAccess: false }),
      });

      await expect(service.handleEntraCallback('auth-code', mockIp, mockUserAgent)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_FAILED',
          entityId: 'user-1',
          newValue: { reason: 'cms_access_denied' },
        }),
      );
    });

    // GAP-007: SSO login must respect PowerVision account status even when Entra ID
    // successfully authenticates the identity.
    it('should throw UnauthorizedException and audit-log when existing Entra user is deactivated', async () => {
      const entraUser = {
        oid: 'entra-id-123',
        email: 'test@test.com',
        name: 'Test User',
        preferred_username: 'testuser',
      };
      const deactivatedUser = createUser({ ...testUser, isActive: false, entraId: 'entra-id-123' });
      (entraIdStrategy.exchangeCode as jest.Mock).mockResolvedValue(entraUser);
      (usersService.findByEmail as jest.Mock).mockResolvedValue(deactivatedUser);

      await expect(service.handleEntraCallback('auth-code', mockIp, mockUserAgent)).rejects.toThrow(
        UnauthorizedException,
      );

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN_FAILED',
          entityId: deactivatedUser.id,
          newValue: { reason: 'account_deactivated' },
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });
  });

  describe('validateUser - reset failed attempts', () => {
    it('should reset failed login attempts on successful login', async () => {
      const userWithFailedAttempts = { ...testUser, failedLoginAttempts: 3 };
      (usersService.findByEmail as jest.Mock).mockResolvedValue(userWithFailedAttempts);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await service.validateUser('test@test.com', 'password');

      expect(usersService.update).toHaveBeenCalledWith(
        'user-1',
        { failedLoginAttempts: 0 },
        'user-1',
      );
    });
  });

  describe('issueTokens - NC1 refresh token hashing', () => {
    it('should store SHA-256 hash of refresh token, not the raw token', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue(testUser);

      await service.register(
        {
          email: 'new@test.com',
          password: 'Pass@123!',
          firstName: 'New',
          lastName: 'User',
        },
        mockIp,
        mockUserAgent,
      );

      // The mock jwtService.sign returns 'mock-jwt-token'
      // NC1: refreshToken hash must be written inside the transaction via manager.update(User, ...)
      const expectedHash = crypto.createHash('sha256').update('mock-jwt-token').digest('hex');
      expect(mockTransactionManager.update).toHaveBeenCalledWith(
        User,
        { id: testUser.id },
        { refreshToken: expectedHash },
      );
    });
  });

  describe('parseExpiry', () => {
    it('should parse seconds', () => {
      expect(service['parseExpiry']('30s')).toBe(30_000);
    });

    it('should parse minutes', () => {
      expect(service['parseExpiry']('15m')).toBe(15 * 60_000);
    });

    it('should parse hours', () => {
      expect(service['parseExpiry']('1h')).toBe(3_600_000);
    });

    it('should parse days', () => {
      expect(service['parseExpiry']('7d')).toBe(7 * 86_400_000);
    });

    it('should return 7d default for invalid format', () => {
      expect(service['parseExpiry']('invalid')).toBe(7 * 86_400_000);
    });

    it('should handle unknown unit with 1000ms fallback', () => {
      // The regex only matches s/m/h/d, so unknown units won't match
      // and will return the default 7d
      expect(service['parseExpiry']('10x')).toBe(7 * 86_400_000);
    });
  });

  describe('issueTokens - fallback when jwtRefreshExpiry is undefined', () => {
    it('should default to 7d when jwtRefreshExpiry config is not set', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue(testUser);

      // Override configService.get to return undefined for jwtRefreshExpiry
      const cfgService = (service as any).configService as { get: jest.Mock };
      const originalGet = cfgService.get;
      cfgService.get = jest.fn((key: string) => {
        if (key === 'app.jwtRefreshExpiry') return undefined;
        return originalGet(key);
      });

      await service.register(
        {
          email: 'fallback@test.com',
          password: 'Pass@123!',
          firstName: 'Fallback',
          lastName: 'Test',
        },
        mockIp,
        mockUserAgent,
      );

      // Session creation happens inside the DataSource transaction via the manager
      expect(mockTransactionManager.create).toHaveBeenCalledWith(
        UserSession,
        expect.objectContaining({
          expiresAt: expect.any(Date) as Date,
        }),
      );

      cfgService.get = originalGet;
    });
  });

  describe('issueTokens - creates UserSession', () => {
    it('TC-9.7 — revokes all existing active sessions before creating a new one (single-session enforcement)', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue(testUser);

      await service.register(
        { email: 'single@test.com', password: 'Pass@123!', firstName: 'S', lastName: 'T' },
        mockIp,
        mockUserAgent,
      );

      // The transaction must revoke ALL existing active sessions for this user
      // BEFORE the new session is saved (Req 9.7: one session per user)
      expect(mockTransactionManager.update).toHaveBeenCalledWith(
        UserSession,
        { userId: testUser.id, isRevoked: false },
        { isRevoked: true },
      );
      // AND then create+save the new session atomically within the same transaction
      expect(mockTransactionManager.save).toHaveBeenCalled();
    });

    it('should create a UserSession record when issuing tokens', async () => {
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue(testUser);

      await service.register(
        {
          email: 'session@test.com',
          password: 'Pass@123!',
          firstName: 'Session',
          lastName: 'Test',
        },
        mockIp,
        mockUserAgent,
      );

      // Session creation happens inside the DataSource transaction via the manager
      expect(mockTransactionManager.create).toHaveBeenCalledWith(
        UserSession,
        expect.objectContaining({
          userId: testUser.id,
          refreshTokenHash: expect.any(String) as string,
          lastActivityAt: expect.any(Date) as Date,
          expiresAt: expect.any(Date) as Date,
        }),
      );
      expect(mockTransactionManager.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN',
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });
  });

  describe('issueTokens - roleId branch coverage', () => {
    it('should fetch roleEntity from DB when user has a roleId', async () => {
      const userWithRoleId = {
        ...testUser,
        roleId: 'role-id-regular-user',
        role: 'Regular_User',
      };
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue(userWithRoleId);

      // getRepository(Role).findOne() is called by both register() and issueTokens()
      // The role repo mock is already set up in beforeEach to return Regular_User
      const result = await service.register(
        {
          email: 'withrole@test.com',
          password: 'Pass@123!',
          firstName: 'With',
          lastName: 'Role',
        },
        mockIp,
        mockUserAgent,
      );

      expect(result).toHaveProperty('accessToken');
      // roleEntity was fetched from DB, so role name should come from entity
      expect(result.user.role).toBe('Regular_User');
    });

    it('should set roleEntity to null when user has no roleId', async () => {
      const userWithoutRoleId = { ...testUser, roleId: null, role: 'admin' };
      (usersService.findByEmail as jest.Mock).mockResolvedValue(null);
      (usersService.create as jest.Mock).mockResolvedValue(userWithoutRoleId);

      const result = await service.register(
        {
          email: 'norole@test.com',
          password: 'Pass@123!',
          firstName: 'No',
          lastName: 'RoleId',
        },
        mockIp,
        mockUserAgent,
      );

      expect(result).toHaveProperty('accessToken');
      // user.role should be used as fallback when roleEntity is null
      expect(result.user.role).toBe('admin');
    });
  });

  describe('validateEntraState', () => {
    it('should validate and consume a valid state nonce', async () => {
      cacheManager.get.mockResolvedValue('1');
      cacheManager.del.mockResolvedValue(undefined);

      await expect(service.validateEntraState('valid-state')).resolves.toBeUndefined();

      expect(cacheManager.get).toHaveBeenCalledWith('entra:state:valid-state');
      expect(cacheManager.del).toHaveBeenCalledWith('entra:state:valid-state');
    });

    it('should throw UnauthorizedException for invalid state', async () => {
      cacheManager.get.mockResolvedValue(null);

      await expect(service.validateEntraState('invalid-state')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('maskEmail', () => {
    it('should mask normal email addresses', () => {
      const result = (service as any).maskEmail('john.doe@example.com');
      expect(result).toBe('j***@example.com');
    });

    it('should fully mask single character local part', () => {
      const result = (service as any).maskEmail('a@example.com');
      expect(result).toBe('***@example.com');
    });

    it('should fully mask two character local part', () => {
      const result = (service as any).maskEmail('ab@example.com');
      expect(result).toBe('***@example.com');
    });

    it('should handle missing @ symbol', () => {
      const result = (service as any).maskEmail('johndoe');
      expect(result).toBe('***');
    });

    it('should handle empty email', () => {
      const result = (service as any).maskEmail('');
      expect(result).toBe('***');
    });

    it('should handle malformed email with multiple @', () => {
      const result = (service as any).maskEmail('john@doe@example.com');
      // split('@') takes only the first part as local and rest as domain
      expect(result).toBe('j***@doe');
    });
  });

  // ---------------------------------------------------------------------------
  // getLoginHistory
  // ---------------------------------------------------------------------------
  describe('getLoginHistory', () => {
    const userId = 'user-1';

    /** Build a fluent mock query-builder that returns `this` for every chain method. */
    function makeQb(overrides: Partial<Record<string, jest.Mock>> = {}) {
      const qb: Record<string, jest.Mock> = {
        where: jest.fn(),
        andWhere: jest.fn(),
        orderBy: jest.fn(),
        skip: jest.fn(),
        take: jest.fn(),
        select: jest.fn(),
        addSelect: jest.fn(),
        getCount: jest.fn().mockResolvedValue(0),
        getMany: jest.fn().mockResolvedValue([]),
        getRawOne: jest.fn().mockResolvedValue(null),
        ...overrides,
      };
      // Make every builder method return `this` (the qb object) so chains work
      for (const key of Object.keys(qb)) {
        if (!['getCount', 'getMany', 'getRawOne'].includes(key)) {
          qb[key].mockReturnValue(qb);
        }
      }
      return qb;
    }

    /** Wire `dataSource.getRepository` so the first call (paginated qb) and the
     *  second call (summary aggregation qb) each return the right mock. */
    function setupRepos(mainQb: ReturnType<typeof makeQb>, summaryQb: ReturnType<typeof makeQb>) {
      const mainRepo = { createQueryBuilder: jest.fn().mockReturnValue(mainQb) };
      const summaryRepo = { createQueryBuilder: jest.fn().mockReturnValue(summaryQb) };
      dataSource.getRepository
        .mockReturnValueOnce(mainRepo) // getRepository(AuditLog) — paginated query
        .mockReturnValueOnce(summaryRepo); // getRepository(AuditLog) — summary aggregation
    }

    it('should return paginated login history with mapped fields', async () => {
      const logEntry = {
        id: 'log-1',
        action: 'LOGIN',
        userAgent: 'Mozilla/5.0 Chrome/120',
        ipAddress: '10.0.0.1',
        createdAt: new Date('2026-02-01T12:00:00Z'),
      };
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([logEntry]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '1', failedAttempts: '0', uniqueLocations: '1' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 1, 20);

      expect(result.data).toHaveLength(1);
      expect(result.data[0]).toMatchObject({
        id: 'log-1',
        action: 'Successful Login', // humanizeAction('LOGIN')
        device: 'Chrome Desktop', // parseDevice recognises Chrome
        ip: '10.0.0.1',
        status: 'success', // deriveStatus('LOGIN')
        location: 'Unknown',
      });
      expect(result.meta).toEqual({ total: 1, hasNext: false });
      expect(result.summary).toEqual({ totalLogins: 1, failedAttempts: 0, uniqueLocations: 1 });
    });

    it('should apply the 30-day time-window filter via andWhere', async () => {
      const mainQb = makeQb();
      const summaryQb = makeQb();
      setupRepos(mainQb, summaryQb);

      await service.getLoginHistory(userId, 1, 20);

      // The query builder must receive the 30-day cutoff andWhere clause
      const andWhereCalls: string[] = mainQb.andWhere.mock.calls.map(
        (c: [string, ...unknown[]]) => c[0],
      );
      expect(andWhereCalls).toContain('log.createdAt >= :since');
    });

    it('should apply correct pagination offset and capped limit', async () => {
      const mainQb = makeQb();
      const summaryQb = makeQb();
      setupRepos(mainQb, summaryQb);

      // page=3, limit=10 → skip=20, take=10
      await service.getLoginHistory(userId, 3, 10);

      expect(mainQb.skip).toHaveBeenCalledWith(20);
      expect(mainQb.take).toHaveBeenCalledWith(10);
    });

    it('should cap safeLimit to 100 regardless of requested limit', async () => {
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(500),
        getMany: jest.fn().mockResolvedValue([]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '0', failedAttempts: '0', uniqueLocations: '0' }),
      });
      setupRepos(mainQb, summaryQb);

      await service.getLoginHistory(userId, 1, 999999);

      // take() must be called with 100, not 999999
      expect(mainQb.take).toHaveBeenCalledWith(100);
    });

    it('should compute hasNext correctly at page boundary', async () => {
      // 25 total, page=2, limit=10 → page*limit=20 < 25 → hasNext=true
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(25),
        getMany: jest.fn().mockResolvedValue([]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '0', failedAttempts: '0', uniqueLocations: '0' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 2, 10);

      expect(result.meta.hasNext).toBe(true);
    });

    it('should set hasNext=false when on the last page', async () => {
      // 20 total, page=2, limit=10 → page*limit=20, NOT < 20 → hasNext=false
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(20),
        getMany: jest.fn().mockResolvedValue([]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '0', failedAttempts: '0', uniqueLocations: '0' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 2, 10);

      expect(result.meta.hasNext).toBe(false);
    });

    it('should return empty data and zero summary for empty result set', async () => {
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(0),
        getMany: jest.fn().mockResolvedValue([]),
      });
      const summaryQb = makeQb({
        getRawOne: jest.fn().mockResolvedValue(null), // DB returns null for empty aggregate
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 1, 20);

      expect(result.data).toHaveLength(0);
      expect(result.meta).toEqual({ total: 0, hasNext: false });
      expect(result.summary).toEqual({ totalLogins: 0, failedAttempts: 0, uniqueLocations: 0 });
    });

    it.each([
      ['LOGIN', 'Successful Login'],
      ['LOGIN_MFA_REQUIRED', 'MFA Code Sent'],
      ['LOGIN_MFA_VERIFIED', 'MFA Verified — Login Complete'],
      ['LOGIN_ENTRA_ID', 'SSO Login (Entra ID)'],
      ['LOGOUT', 'Logged Out'],
      ['ACCOUNT_LOCKED', 'Account Locked'],
      ['UNKNOWN_ACTION', 'UNKNOWN_ACTION'], // falls back to raw action
    ])('humanizeAction maps %s → "%s"', async (action, expected) => {
      const logEntry = {
        id: 'log-x',
        action,
        userAgent: null,
        ipAddress: null,
        createdAt: new Date(),
      };
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([logEntry]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '0', failedAttempts: '0', uniqueLocations: '0' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 1, 20);

      expect(result.data[0].action).toBe(expected);
    });

    it.each([
      [null, 'Unknown Device'],
      ['', 'Unknown Device'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 17)', 'Mobile Browser'],
      ['Mozilla/5.0 (Linux; Android 14)', 'Mobile Browser'],
      ['Mozilla/5.0 Chrome/120', 'Chrome Desktop'],
      ['Mozilla/5.0 Firefox/121', 'Firefox Desktop'],
      ['Mozilla/5.0 Safari/537.36', 'Safari Desktop'],
      [
        'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120 Safari/537.36 Edg/120',
        'Edge Desktop',
      ], // Chromium-based Edge — contains "Chrome" but Edg/ check must win
      ['curl/7.68.0', 'Desktop Browser'],
    ])('parseDevice maps userAgent "%s" → "%s"', async (userAgent, expected) => {
      const logEntry = {
        id: 'log-y',
        action: 'LOGIN',
        userAgent,
        ipAddress: null,
        createdAt: new Date(),
      };
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([logEntry]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '0', failedAttempts: '0', uniqueLocations: '0' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 1, 20);

      expect(result.data[0].device).toBe(expected);
    });

    it('parseDevice returns Safari Desktop for pure Safari UA (no Chrome/Edge/Firefox)', async () => {
      const logEntry = {
        id: 'log-safari',
        action: 'LOGIN',
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        ipAddress: null,
        createdAt: new Date(),
      };
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([logEntry]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '1', failedAttempts: '0', uniqueLocations: '1' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 1, 20);

      expect(result.data[0].device).toBe('Safari Desktop');
    });

    it('parseDevice returns Desktop Browser for unrecognized UA', async () => {
      const logEntry = {
        id: 'log-unknown',
        action: 'LOGIN',
        userAgent: 'SomeUnknownBot/1.0',
        ipAddress: null,
        createdAt: new Date(),
      };
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([logEntry]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '1', failedAttempts: '0', uniqueLocations: '1' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 1, 20);

      expect(result.data[0].device).toBe('Desktop Browser');
    });

    it.each([
      ['LOGIN', 'success'],
      ['LOGIN_MFA_VERIFIED', 'success'],
      ['LOGIN_ENTRA_ID', 'success'],
      ['ACCOUNT_LOCKED', 'failed'],
      ['LOGIN_MFA_REQUIRED', 'info'],
      ['LOGOUT', 'info'],
    ] as [string, 'success' | 'failed' | 'info'][])(
      'deriveStatus maps %s → "%s"',
      async (action, expected) => {
        const logEntry = {
          id: 'log-z',
          action,
          userAgent: null,
          ipAddress: null,
          createdAt: new Date(),
        };
        const mainQb = makeQb({
          getCount: jest.fn().mockResolvedValue(1),
          getMany: jest.fn().mockResolvedValue([logEntry]),
        });
        const summaryQb = makeQb({
          getRawOne: jest
            .fn()
            .mockResolvedValue({ totalLogins: '0', failedAttempts: '0', uniqueLocations: '0' }),
        });
        setupRepos(mainQb, summaryQb);

        const result = await service.getLoginHistory(userId, 1, 20);

        expect(result.data[0].status).toBe(expected);
      },
    );

    it('parseDevice returns Edge Desktop for legacy EdgeHTML UA (contains "Edge" without "Edg/")', async () => {
      const logEntry = {
        id: 'log-edge-legacy',
        action: 'LOGIN',
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/64.0.3282.140 Safari/537.36 Edge/17.17134',
        ipAddress: null,
        createdAt: new Date(),
      };
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([logEntry]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '1', failedAttempts: '0', uniqueLocations: '1' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 1, 20);

      expect(result.data[0].device).toBe('Edge Desktop');
    });

    it('uses default page=1 and limit=20 when called without pagination args', async () => {
      const logEntry = {
        id: 'log-default',
        action: 'LOGIN',
        userAgent: null,
        ipAddress: '1.2.3.4',
        createdAt: new Date(),
      };
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([logEntry]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '1', failedAttempts: '0', uniqueLocations: '1' }),
      });
      setupRepos(mainQb, summaryQb);

      // Call without page/limit to exercise default parameter values (lines 539-540)
      const result = await service.getLoginHistory(userId);

      // meta only has { total, hasNext } — defaults are exercised if no TS error and result returns
      expect(result.meta.total).toBe(1);
      expect(result.meta.hasNext).toBe(false);
    });

    it('should use "Unknown" for null ipAddress in data rows', async () => {
      const logEntry = {
        id: 'log-null-ip',
        action: 'LOGIN',
        userAgent: null,
        ipAddress: null,
        createdAt: new Date(),
      };
      const mainQb = makeQb({
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([logEntry]),
      });
      const summaryQb = makeQb({
        getRawOne: jest
          .fn()
          .mockResolvedValue({ totalLogins: '0', failedAttempts: '0', uniqueLocations: '0' }),
      });
      setupRepos(mainQb, summaryQb);

      const result = await service.getLoginHistory(userId, 1, 20);

      expect(result.data[0].ip).toBe('Unknown');
    });
  });

  // ---------------------------------------------------------------------------
  // updateProfile
  // ---------------------------------------------------------------------------
  describe('updateProfile', () => {
    const userId = 'user-1';

    /** Shared mock profile returned by the inner getProfile() call. */
    const mockProfileUser = {
      ...testUser,
      roleEntity: null,
    };

    /** Wire dataSource.getRepository(User) so getProfile() resolves successfully. */
    function setupUserRepo() {
      const mockUserRepo = {
        findOne: jest.fn().mockResolvedValue(mockProfileUser),
      };
      dataSource.getRepository.mockReturnValue(mockUserRepo);
      return mockUserRepo;
    }

    it('should update firstName and lastName, emit audit log, and return updated profile', async () => {
      (usersService.findById as jest.Mock).mockResolvedValue(testUser);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      setupUserRepo();

      const dto: UpdateSelfDto = { firstName: 'Updated', lastName: 'Name' };
      const result = (await service.updateProfile(userId, dto, mockIp, mockUserAgent)) as any;

      expect(usersService.update).toHaveBeenCalledWith(
        userId,
        { firstName: 'Updated', lastName: 'Name' },
        userId,
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'user',
          entityId: userId,
          actorId: userId,
          oldValue: { firstName: testUser.firstName, lastName: testUser.lastName },
          newValue: { firstName: 'Updated', lastName: 'Name' },
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
      // Result comes from getProfile(); email must be present, passwordHash must not
      expect(result.email).toBe(testUser.email);
      expect(result.passwordHash).toBeUndefined();
    });

    it('should skip update and audit log when dto has no fields (no-op guard)', async () => {
      (usersService.findById as jest.Mock).mockResolvedValue(testUser);
      setupUserRepo();

      const dto: UpdateSelfDto = {}; // no fields provided
      await service.updateProfile(userId, dto, mockIp, mockUserAgent);

      expect(usersService.update).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('should perform a partial update with only firstName', async () => {
      (usersService.findById as jest.Mock).mockResolvedValue(testUser);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      setupUserRepo();

      const dto: UpdateSelfDto = { firstName: 'OnlyFirst' };
      await service.updateProfile(userId, dto, mockIp, mockUserAgent);

      expect(usersService.update).toHaveBeenCalledWith(
        userId,
        { firstName: 'OnlyFirst' }, // lastName NOT included
        userId,
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          newValue: { firstName: 'OnlyFirst' },
        }),
      );
    });

    it('should perform a partial update with only lastName', async () => {
      (usersService.findById as jest.Mock).mockResolvedValue(testUser);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      setupUserRepo();

      const dto: UpdateSelfDto = { lastName: 'OnlyLast' };
      await service.updateProfile(userId, dto, mockIp, mockUserAgent);

      expect(usersService.update).toHaveBeenCalledWith(
        userId,
        { lastName: 'OnlyLast' }, // firstName NOT included
        userId,
      );
    });

    it('should forward to getProfile() on success and return its result', async () => {
      (usersService.findById as jest.Mock).mockResolvedValue(testUser);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      const mockUserRepo = setupUserRepo();

      const dto: UpdateSelfDto = { firstName: 'Jane' };
      await service.updateProfile(userId, dto, mockIp, mockUserAgent);

      // getProfile always calls dataSource.getRepository(User).findOne(...)
      expect(mockUserRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: userId, deletedAt: expect.anything() },
        }),
      );
    });

    it('should also forward to getProfile() on no-op (empty dto)', async () => {
      (usersService.findById as jest.Mock).mockResolvedValue(testUser);
      const mockUserRepo = setupUserRepo();

      const dto: UpdateSelfDto = {};
      await service.updateProfile(userId, dto);

      expect(mockUserRepo.findOne).toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------------------
  // uploadProfilePhoto
  // ---------------------------------------------------------------------------
  describe('uploadProfilePhoto', () => {
    const userId = 'user-1';
    const validBuffer = Buffer.alloc(100); // 100 bytes — well under 2MB
    const largBuffer = Buffer.alloc(2 * 1024 * 1024 + 1); // 1 byte over 2MB

    it('should upload photo and return avatarUrl', async () => {
      const userWithNoAvatar = createUser({ id: userId, avatarUrl: null });
      (usersService.findById as jest.Mock).mockResolvedValue(userWithNoAvatar);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      azureBlobService.uploadFile.mockResolvedValue('local://user-photos/user-1-12345.jpg');

      const result = await service.uploadProfilePhoto(
        userId,
        validBuffer,
        'avatar.jpg',
        'image/jpeg',
        mockIp,
        mockUserAgent,
      );

      expect(result).toEqual({ avatarUrl: 'local://user-photos/user-1-12345.jpg' });
      expect(azureBlobService.uploadFile).toHaveBeenCalledWith(
        expect.stringMatching(/^user-1-\d+\.jpg$/),
        validBuffer,
        'user-photos',
        'image/jpeg',
      );
      expect(usersService.update).toHaveBeenCalledWith(
        userId,
        { avatarUrl: 'local://user-photos/user-1-12345.jpg' },
        userId,
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PROFILE_PHOTO_UPLOADED',
          entityType: 'user',
          entityId: userId,
          actorId: userId,
          oldValue: { avatarUrl: null },
          newValue: { avatarUrl: 'local://user-photos/user-1-12345.jpg' },
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should reject invalid MIME type (application/pdf)', async () => {
      await expect(
        service.uploadProfilePhoto(userId, validBuffer, 'file.pdf', 'application/pdf'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject file larger than 2MB', async () => {
      await expect(
        service.uploadProfilePhoto(userId, largBuffer, 'big.jpg', 'image/jpeg'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should delete old avatar blob when uploading a new one', async () => {
      const existingAvatarUrl = 'local://user-photos/user-1-99999.jpg';
      const userWithAvatar = createUser({ id: userId, avatarUrl: existingAvatarUrl });
      (usersService.findById as jest.Mock).mockResolvedValue(userWithAvatar);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      azureBlobService.uploadFile.mockResolvedValue('local://user-photos/user-1-12345.jpg');

      await service.uploadProfilePhoto(userId, validBuffer, 'new.png', 'image/png');

      expect(azureBlobService.deleteFile).toHaveBeenCalledWith('user-1-99999.jpg', 'user-photos');
    });

    it('should not throw if deleting old blob fails (non-fatal)', async () => {
      const userWithAvatar = createUser({
        id: userId,
        avatarUrl: 'local://user-photos/user-1-old.jpg',
      });
      (usersService.findById as jest.Mock).mockResolvedValue(userWithAvatar);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      azureBlobService.uploadFile.mockResolvedValue('local://user-photos/user-1-new.jpg');
      azureBlobService.deleteFile.mockRejectedValue(new Error('Blob not found'));

      // Should resolve without throwing
      await expect(
        service.uploadProfilePhoto(userId, validBuffer, 'new.jpg', 'image/jpeg'),
      ).resolves.toBeDefined();
    });

    it('should accept PNG mimetype', async () => {
      (usersService.findById as jest.Mock).mockResolvedValue(
        createUser({ id: userId, avatarUrl: null }),
      );
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      azureBlobService.uploadFile.mockResolvedValue('local://user-photos/user-1-12345.png');

      const result = await service.uploadProfilePhoto(
        userId,
        validBuffer,
        'photo.png',
        'image/png',
      );
      expect(result.avatarUrl).toContain('.png');
    });

    it('should accept GIF mimetype', async () => {
      (usersService.findById as jest.Mock).mockResolvedValue(
        createUser({ id: userId, avatarUrl: null }),
      );
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      azureBlobService.uploadFile.mockResolvedValue('local://user-photos/user-1-12345.gif');

      const result = await service.uploadProfilePhoto(
        userId,
        validBuffer,
        'animated.gif',
        'image/gif',
      );
      expect(result.avatarUrl).toContain('.gif');
    });
  });

  // ---------------------------------------------------------------------------
  // deleteProfilePhoto
  // ---------------------------------------------------------------------------
  describe('deleteProfilePhoto', () => {
    const userId = 'user-1';

    it('should delete photo, update user to null avatarUrl, and emit audit log', async () => {
      const existingAvatarUrl = 'local://user-photos/user-1-12345.jpg';
      const userWithAvatar = createUser({ id: userId, avatarUrl: existingAvatarUrl });
      (usersService.findById as jest.Mock).mockResolvedValue(userWithAvatar);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);

      const result = await service.deleteProfilePhoto(userId, mockIp, mockUserAgent);

      expect(result).toEqual({ message: 'Profile photo removed' });
      expect(azureBlobService.deleteFile).toHaveBeenCalledWith('user-1-12345.jpg', 'user-photos');
      expect(usersService.update).toHaveBeenCalledWith(userId, { avatarUrl: null }, userId);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PROFILE_PHOTO_DELETED',
          entityType: 'user',
          entityId: userId,
          actorId: userId,
          oldValue: { avatarUrl: existingAvatarUrl },
          newValue: { avatarUrl: null },
          ipAddress: mockIp,
          userAgent: mockUserAgent,
        }),
      );
    });

    it('should return a "no photo" message when avatarUrl is already null', async () => {
      const userWithNoAvatar = createUser({ id: userId, avatarUrl: null });
      (usersService.findById as jest.Mock).mockResolvedValue(userWithNoAvatar);

      const result = await service.deleteProfilePhoto(userId);

      expect(result).toEqual({ message: 'No profile photo to remove' });
      expect(azureBlobService.deleteFile).not.toHaveBeenCalled();
      expect(usersService.update).not.toHaveBeenCalled();
    });

    it('should not throw if blob deletion fails (non-fatal)', async () => {
      const userWithAvatar = createUser({
        id: userId,
        avatarUrl: 'local://user-photos/user-1-broken.jpg',
      });
      (usersService.findById as jest.Mock).mockResolvedValue(userWithAvatar);
      (usersService.update as jest.Mock).mockResolvedValue(undefined);
      azureBlobService.deleteFile.mockRejectedValue(new Error('Blob gone'));

      // Should resolve successfully — blob errors are non-fatal
      await expect(service.deleteProfilePhoto(userId)).resolves.toEqual({
        message: 'Profile photo removed',
      });
      // DB update should still happen
      expect(usersService.update).toHaveBeenCalledWith(userId, { avatarUrl: null }, userId);
    });
  });
});

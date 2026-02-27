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
import { EntraIdStrategy } from './strategies/entra-id.strategy';
import { User, PasswordResetToken, UserSession, PasswordHistory } from '@/database/entities';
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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: OtpService, useValue: otpService },
        { provide: AuditService, useValue: auditService },
        { provide: AzureEmailService, useValue: azureEmailService },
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
        if (key === 'app.isDevelopment') return true;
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
      dataSource.getRepository.mockReturnValue(mockUserRepo);

      const result = (await service.getProfile('user-1')) as any;

      expect(result.passwordHash).toBeUndefined();
      expect(result.refreshToken).toBeUndefined();
      expect(result.email).toBe('test@test.com');
      expect(mockUserRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'user-1', deletedAt: expect.anything() },
        relations: ['roleEntity'],
      });
    });

    it('should throw NotFoundException when user is not found', async () => {
      const mockUserRepo = {
        findOne: jest.fn().mockResolvedValue(null),
      };
      dataSource.getRepository.mockReturnValue(mockUserRepo);

      await expect(service.getProfile('nonexistent-user')).rejects.toThrow(NotFoundException);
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
});

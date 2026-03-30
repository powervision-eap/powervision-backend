import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { UsersService } from '@/modules/users/users.service';
import { EmployeesService } from '@/modules/employees/employees.service';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let mockConfigService: Partial<ConfigService>;
  let mockUsersService: Partial<UsersService>;
  let mockEmployeesService: Partial<EmployeesService>;

  beforeEach(async () => {
    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.jwtSecret': 'test-secret-key',
        };
        return config[key];
      }),
      getOrThrow: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.jwtSecret': 'test-secret-key',
        };
        if (config[key] === undefined) throw new Error(`Missing: ${key}`);
        return config[key];
      }),
    };

    mockUsersService = {
      findById: jest.fn(),
    };

    mockEmployeesService = {
      findById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtStrategy,
        { provide: ConfigService, useValue: mockConfigService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: EmployeesService, useValue: mockEmployeesService },
      ],
    }).compile();

    strategy = module.get<JwtStrategy>(JwtStrategy);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize with JWT secret from config', () => {
      expect(mockConfigService.getOrThrow).toHaveBeenCalledWith('app.jwtSecret');
    });

    it('should throw if JWT_SECRET not set (no fallback)', async () => {
      const noSecretConfigService = {
        get: jest.fn(() => undefined),
        getOrThrow: jest.fn(() => {
          throw new Error('Missing required config: app.jwtSecret');
        }),
      };

      await expect(
        Test.createTestingModule({
          providers: [
            JwtStrategy,
            { provide: ConfigService, useValue: noSecretConfigService },
            { provide: UsersService, useValue: mockUsersService },
            { provide: EmployeesService, useValue: mockEmployeesService },
          ],
        }).compile(),
      ).rejects.toThrow();
    });
  });

  describe('validate', () => {
    it('should validate payload with purpose and return payload directly', async () => {
      const payload = {
        purpose: 'mfa-verification',
        sub: 'user-123',
        email: 'user@example.com',
      };

      const result = await strategy.validate(payload);

      expect(result).toEqual(payload);
      expect(mockUsersService.findById).not.toHaveBeenCalled();
    });

    it('should validate regular JWT payload and return user data', async () => {
      const payload = {
        sub: 'user-123',
        email: 'user@example.com',
        role: 'consultant',
        roleId: 'role-456',
      };

      const mockUser = {
        id: 'user-123',
        email: 'user@example.com',
        isActive: true,
        role: 'consultant',
      };

      (mockUsersService.findById as jest.Mock).mockResolvedValue(mockUser);

      const result = await strategy.validate(payload);

      expect(mockUsersService.findById).toHaveBeenCalledWith('user-123');
      expect(result).toEqual({
        sub: payload.sub,
        email: payload.email,
        role: payload.role,
        roleId: payload.roleId,
        adminAccess: false,
        cmsAccess: false,
        mobileAccess: false,
        permissionsVersion: undefined,
        jti: undefined,
      });
    });

    it('should throw UnauthorizedException if user not found', async () => {
      const payload = {
        sub: 'user-123',
        email: 'user@example.com',
        role: 'consultant',
        roleId: 'role-456',
      };

      (mockUsersService.findById as jest.Mock).mockResolvedValue(null);

      await expect(strategy.validate(payload)).rejects.toThrow(UnauthorizedException);
      expect(mockUsersService.findById).toHaveBeenCalledWith('user-123');
    });

    it('should throw UnauthorizedException if user is inactive', async () => {
      const payload = {
        sub: 'user-123',
        email: 'user@example.com',
        role: 'consultant',
        roleId: 'role-456',
      };

      const mockUser = {
        id: 'user-123',
        email: 'user@example.com',
        isActive: false,
        role: 'consultant',
      };

      (mockUsersService.findById as jest.Mock).mockResolvedValue(mockUser);

      await expect(strategy.validate(payload)).rejects.toThrow(UnauthorizedException);
      expect(mockUsersService.findById).toHaveBeenCalledWith('user-123');
    });

    it('should handle payload with all required fields', async () => {
      const payload = {
        sub: 'user-456',
        email: 'admin@example.com',
        role: 'admin',
        roleId: 'role-789',
      };

      const mockUser = {
        id: 'user-456',
        email: 'admin@example.com',
        isActive: true,
        role: 'admin',
      };

      (mockUsersService.findById as jest.Mock).mockResolvedValue(mockUser);

      const result = await strategy.validate(payload);

      expect(result).toEqual({
        sub: 'user-456',
        email: 'admin@example.com',
        role: 'admin',
        roleId: 'role-789',
        adminAccess: false,
        cmsAccess: false,
        mobileAccess: false,
        permissionsVersion: undefined,
        jti: undefined,
      });
    });

    it('should validate mobile token type — looks up employee, not user', async () => {
      const mobilePayload = {
        sub: 'employee-uuid',
        type: 'mobile',
        role: 'Regular_User',
        roleId: 'role-uuid',
        mobileAccess: true,
        adminAccess: false,
        cmsAccess: false,
        jti: 'some-jti',
        email: 'emp@company.com',
        permissionsVersion: '2024-01-01T00:00:00.000Z',
      };

      const mockEmployee = { id: 'employee-uuid', status: 'active' };
      (mockEmployeesService.findById as jest.Mock).mockResolvedValue(mockEmployee);

      const result = await strategy.validate(mobilePayload);

      expect(mockEmployeesService.findById).toHaveBeenCalledWith('employee-uuid');
      expect(mockUsersService.findById).not.toHaveBeenCalled();
      expect(result).toEqual({
        sub: 'employee-uuid',
        email: 'emp@company.com',
        role: 'Regular_User',
        roleId: 'role-uuid',
        adminAccess: false,
        cmsAccess: false,
        mobileAccess: true,
        permissionsVersion: '2024-01-01T00:00:00.000Z',
        jti: 'some-jti',
      });
    });

    it('should reject mobile token if employee is inactive', async () => {
      const mobilePayload = { sub: 'employee-uuid', type: 'mobile', role: 'Regular_User' };
      const inactiveEmployee = { id: 'employee-uuid', status: 'inactive' };
      (mockEmployeesService.findById as jest.Mock).mockResolvedValue(inactiveEmployee);

      await expect(strategy.validate(mobilePayload)).rejects.toThrow(UnauthorizedException);
      expect(mockUsersService.findById).not.toHaveBeenCalled();
    });

    it('should reject mobile token if employee not found', async () => {
      const mobilePayload = { sub: 'missing-uuid', type: 'mobile', role: 'Regular_User' };
      (mockEmployeesService.findById as jest.Mock).mockResolvedValue(null);

      await expect(strategy.validate(mobilePayload)).rejects.toThrow(UnauthorizedException);
    });

    it('should skip user lookup for temporary tokens with purpose', async () => {
      const payloads = [
        { purpose: 'mfa-verification', sub: 'user-1', code: '123456' },
        { purpose: 'password-reset', sub: 'user-2', resetToken: 'token-123' },
        { purpose: 'email-verification', sub: 'user-3', verificationToken: 'token-456' },
      ];

      for (const payload of payloads) {
        const result = await strategy.validate(payload);
        expect(result).toEqual(payload);
      }

      expect(mockUsersService.findById).not.toHaveBeenCalled();
    });
  });
});

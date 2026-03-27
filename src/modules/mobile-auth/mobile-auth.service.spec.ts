import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { MobileAuthService } from './mobile-auth.service';
import { OtpService } from '../otp/otp.service';
import { AuditService } from '../audit/audit.service';
import { Employee, Account, Dependent, DataPrivacyConsent, Role } from '@/database/entities';
import {
  createMockRepository,
  createMockAuditService,
  createMockJwtService,
} from '../../../test/utils/test-helpers';
import { createEmployee, createAccount } from '../../../test/utils/fixtures';

jest.mock('bcrypt');

// eslint-disable-next-line @typescript-eslint/no-require-imports
const bcrypt = require('bcrypt');

describe('MobileAuthService', () => {
  let service: MobileAuthService;
  let employeeRepository: ReturnType<typeof createMockRepository>;
  let accountRepository: ReturnType<typeof createMockRepository>;
  let dependentRepository: ReturnType<typeof createMockRepository>;
  let consentRepository: ReturnType<typeof createMockRepository>;
  let roleRepository: ReturnType<typeof createMockRepository>;
  let jwtService: ReturnType<typeof createMockJwtService>;
  let otpService: { generate: jest.Mock; verify: jest.Mock };
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    employeeRepository = createMockRepository();
    accountRepository = createMockRepository();
    dependentRepository = createMockRepository();
    consentRepository = createMockRepository();
    roleRepository = createMockRepository();
    jwtService = createMockJwtService();
    otpService = {
      generate: jest.fn().mockResolvedValue(undefined),
      verify: jest.fn().mockResolvedValue(undefined),
    };
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MobileAuthService,
        {
          provide: getRepositoryToken(Employee),
          useValue: employeeRepository,
        },
        {
          provide: getRepositoryToken(Account),
          useValue: accountRepository,
        },
        {
          provide: getRepositoryToken(Dependent),
          useValue: dependentRepository,
        },
        {
          provide: getRepositoryToken(DataPrivacyConsent),
          useValue: consentRepository,
        },
        {
          provide: getRepositoryToken(Role),
          useValue: roleRepository,
        },
        {
          provide: JwtService,
          useValue: jwtService,
        },
        {
          provide: OtpService,
          useValue: otpService,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, any> = {
                'app.jwtAccessExpiry': '15m',
                'app.jwtRefreshExpiry': '7d',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    service = module.get<MobileAuthService>(MobileAuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('register', () => {
    const registerDto = {
      companyCode: 'COMP001',
      employeeNumber: 'EMP001',
      email: 'john.doe@company.com',
      password: 'SecurePassword123!',
      firstName: 'John',
      lastName: 'Doe',
    };

    const mockAccount = createAccount({ companyCode: 'COMP001' });
    const ipAddress = '192.168.1.1';

    it('should successfully register a new employee', async () => {
      const newEmployee = createEmployee({
        id: 'employee-uuid',
        employeeNumber: 'EMP001',
        accountId: mockAccount.id,
      });
      accountRepository.findOne.mockResolvedValue(mockAccount);
      employeeRepository.findOne.mockResolvedValue(null);
      employeeRepository.create.mockReturnValue(newEmployee);
      employeeRepository.save.mockResolvedValue(newEmployee);
      bcrypt.hash = jest.fn().mockResolvedValue('hashed-password');
      jwtService.sign.mockReturnValue('temp-token');

      const result = await service.register(registerDto, ipAddress);

      expect(accountRepository.findOne).toHaveBeenCalled();
      expect(employeeRepository.findOne).toHaveBeenCalled();
      expect(bcrypt.hash).toHaveBeenCalledWith('SecurePassword123!', 10);
      expect(employeeRepository.save).toHaveBeenCalled();
      expect(otpService.generate).toHaveBeenCalledWith(
        newEmployee.id,
        'login_mfa',
        registerDto.email,
      );
      expect(jwtService.sign).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'MOBILE_REGISTER',
        entityType: 'employee',
        entityId: newEmployee.id,
        actorId: newEmployee.id,
        newValue: { companyCode: 'COMP001', employeeNumber: 'EMP001' },
        ipAddress,
        userAgent: undefined,
      });
      expect(result).toEqual({
        message: 'Verification code sent to your email',
        tempToken: 'temp-token',
        employeeId: newEmployee.id,
      });
    });

    it('should throw BadRequestException for invalid company code', async () => {
      accountRepository.findOne.mockResolvedValue(null);

      await expect(service.register(registerDto, ipAddress)).rejects.toThrow(
        new BadRequestException('Invalid company code'),
      );
    });

    it('should throw ConflictException if employee already registered', async () => {
      const existingEmployee = createEmployee({
        employeeNumber: 'EMP001',
        email: 'john.doe@company.com',
      });
      accountRepository.findOne.mockResolvedValue(mockAccount);
      employeeRepository.findOne.mockResolvedValue(existingEmployee);

      await expect(service.register(registerDto, ipAddress)).rejects.toThrow(
        new ConflictException('Employee already registered'),
      );
    });

    it('should update existing employee without email', async () => {
      const existingEmployee = createEmployee({
        id: 'employee-uuid',
        employeeNumber: 'EMP001',
        email: null,
        accountId: mockAccount.id,
      });
      accountRepository.findOne.mockResolvedValue(mockAccount);
      employeeRepository.findOne.mockResolvedValue(existingEmployee);
      employeeRepository.save.mockResolvedValue({ ...existingEmployee, email: registerDto.email });
      bcrypt.hash = jest.fn().mockResolvedValue('hashed-password');
      jwtService.sign.mockReturnValue('temp-token');

      const result = await service.register(registerDto, ipAddress);

      expect(employeeRepository.save).toHaveBeenCalledWith({
        ...existingEmployee,
        email: registerDto.email,
        firstName: registerDto.firstName,
        lastName: registerDto.lastName,
        phone: null,
        companyCode: registerDto.companyCode,
        status: 'active',
      });
      expect(result).toHaveProperty('message', 'Verification code sent to your email');
      expect(result).toHaveProperty('tempToken');
      expect(result).toHaveProperty('employeeId');
    });
  });

  describe('login', () => {
    const loginDto = {
      companyCode: 'COMP001',
      employeeNumber: 'EMP001',
      password: 'SecurePassword123!',
    };

    const mockAccount = createAccount({ companyCode: 'COMP001' });
    const mockEmployee = createEmployee({
      id: 'employee-uuid',
      employeeNumber: 'EMP001',
      email: 'john.doe@company.com',
      accountId: mockAccount.id,
    });

    it('should successfully login and require MFA', async () => {
      accountRepository.findOne.mockResolvedValue(mockAccount);
      employeeRepository.findOne.mockResolvedValue(mockEmployee);
      jwtService.sign.mockReturnValue('temp-token');

      const result = await service.login(loginDto);

      expect(accountRepository.findOne).toHaveBeenCalled();
      expect(employeeRepository.findOne).toHaveBeenCalled();
      expect(otpService.generate).toHaveBeenCalledWith(
        mockEmployee.id,
        'login_mfa',
        mockEmployee.email,
      );
      expect(jwtService.sign).toHaveBeenCalledWith(
        { sub: mockEmployee.id, purpose: 'mobile_mfa', accountId: mockAccount.id },
        { expiresIn: '10m' },
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'MOBILE_LOGIN_MFA_REQUIRED',
        entityType: 'employee',
        entityId: mockEmployee.id,
        actorId: mockEmployee.id,
      });
      expect(result).toEqual({
        requiresMfa: true,
        tempToken: 'temp-token',
      });
    });

    it('should throw UnauthorizedException for invalid company code', async () => {
      accountRepository.findOne.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(
        new UnauthorizedException('Invalid credentials'),
      );
    });

    it('should throw UnauthorizedException for invalid credentials', async () => {
      accountRepository.findOne.mockResolvedValue(mockAccount);
      employeeRepository.findOne.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(
        new UnauthorizedException('Invalid credentials'),
      );
    });

    it('should throw UnauthorizedException if employee has no email', async () => {
      const employeeWithoutEmail = createEmployee({
        id: 'employee-uuid',
        employeeNumber: 'EMP001',
        email: null,
        accountId: mockAccount.id,
      });
      accountRepository.findOne.mockResolvedValue(mockAccount);
      employeeRepository.findOne.mockResolvedValue(employeeWithoutEmail);

      await expect(service.login(loginDto)).rejects.toThrow(
        new UnauthorizedException('Invalid credentials'),
      );
    });
  });

  describe('verifyOtp', () => {
    const tempToken = 'temp-token';
    const code = '123456';
    const mockEmployee = createEmployee({
      id: 'employee-uuid',
      email: 'john.doe@company.com',
      employeeNumber: 'EMP001',
      accountId: 'account-uuid',
    });

    it('should successfully verify OTP and issue tokens for mobile_mfa', async () => {
      const mockRole = {
        id: 'role-uuid',
        name: 'Regular_User',
        mobileAccess: true,
        adminAccess: false,
        cmsAccess: false,
        permissionsVersion: new Date('2024-01-01'),
      };
      jwtService.verify.mockReturnValue({
        sub: 'employee-uuid',
        purpose: 'mobile_mfa',
        accountId: 'account-uuid',
      });
      employeeRepository.findOne.mockResolvedValue({
        ...mockEmployee,
        roleEntity: mockRole,
        roleId: mockRole.id,
      });
      roleRepository.findOne.mockResolvedValue(mockRole);
      jwtService.sign.mockReturnValueOnce('access-token').mockReturnValueOnce('refresh-token');

      const result = await service.verifyOtp(tempToken, code);

      expect(jwtService.verify).toHaveBeenCalledWith(tempToken);
      expect(otpService.verify).toHaveBeenCalledWith('employee-uuid', code, 'login_mfa');
      expect(jwtService.sign).toHaveBeenCalledTimes(2);
      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'Regular_User',
          roleId: 'role-uuid',
          mobileAccess: true,
          adminAccess: false,
          cmsAccess: false,
          email: mockEmployee.email,
          jti: expect.any(String),
          permissionsVersion: expect.any(String),
        }),
        expect.anything(),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'MOBILE_LOGIN',
        entityType: 'employee',
        entityId: mockEmployee.id,
        actorId: mockEmployee.id,
      });
      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        employee: {
          id: mockEmployee.id,
          firstName: mockEmployee.firstName,
          lastName: mockEmployee.lastName,
          email: mockEmployee.email,
          employeeNumber: mockEmployee.employeeNumber,
          accountId: mockEmployee.accountId,
          role: 'Regular_User',
        },
      });
    });

    it('issueTokens() uses employee.roleEntity when present', async () => {
      const counselorRole = {
        id: 'counselor-role-uuid',
        name: 'EAPCounseling_Counselor',
        mobileAccess: true,
        adminAccess: false,
        cmsAccess: true,
        permissionsVersion: new Date('2024-06-01'),
      };
      jwtService.verify.mockReturnValue({ sub: 'employee-uuid', purpose: 'mobile_mfa' });
      employeeRepository.findOne.mockResolvedValue({
        ...mockEmployee,
        roleId: counselorRole.id,
        roleEntity: counselorRole,
      });
      jwtService.sign.mockReturnValueOnce('at').mockReturnValueOnce('rt');

      await service.verifyOtp(tempToken, code);

      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'EAPCounseling_Counselor', roleId: 'counselor-role-uuid' }),
        expect.anything(),
      );
    });

    it('issueTokens() falls back to Regular_User when employee.roleId is null', async () => {
      const regularUserRole = {
        id: 'regular-role-uuid',
        name: 'Regular_User',
        mobileAccess: true,
        adminAccess: false,
        cmsAccess: false,
        permissionsVersion: new Date('2024-01-01'),
      };
      jwtService.verify.mockReturnValue({ sub: 'employee-uuid', purpose: 'mobile_mfa' });
      employeeRepository.findOne.mockResolvedValue({
        ...mockEmployee,
        roleId: null,
        roleEntity: null,
      });
      roleRepository.findOne.mockResolvedValue(regularUserRole);
      jwtService.sign.mockReturnValueOnce('at').mockReturnValueOnce('rt');

      await service.verifyOtp(tempToken, code);

      expect(roleRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: { name: 'Regular_User' } }),
      );
      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'Regular_User', roleId: 'regular-role-uuid' }),
        expect.anything(),
      );
    });

    it('should successfully verify OTP for mobile_registration', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'employee-uuid',
        purpose: 'mobile_registration',
      });
      employeeRepository.findOne.mockResolvedValue(mockEmployee);
      jwtService.sign.mockReturnValueOnce('access-token').mockReturnValueOnce('refresh-token');

      const result = await service.verifyOtp(tempToken, code);

      expect(jwtService.verify).toHaveBeenCalledWith(tempToken);
      expect(otpService.verify).toHaveBeenCalledWith('employee-uuid', code, 'login_mfa');
      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(result).toHaveProperty('employee');
    });

    it('should throw UnauthorizedException for invalid temp token', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await expect(service.verifyOtp(tempToken, code)).rejects.toThrow(
        new UnauthorizedException('Invalid or expired token'),
      );
    });

    it('should throw UnauthorizedException for wrong token purpose', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'employee-uuid',
        purpose: 'mobile_access',
      });

      await expect(service.verifyOtp(tempToken, code)).rejects.toThrow(
        new UnauthorizedException('Invalid token purpose'),
      );
    });

    it('should throw NotFoundException if employee not found', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'employee-uuid',
        purpose: 'mobile_mfa',
      });
      employeeRepository.findOne.mockResolvedValue(null);

      await expect(service.verifyOtp(tempToken, code)).rejects.toThrow(
        new NotFoundException('Employee not found'),
      );
    });
  });

  describe('refreshToken', () => {
    const refreshToken = 'refresh-token';
    const mockEmployee = createEmployee({
      id: 'employee-uuid',
      email: 'john.doe@company.com',
      employeeNumber: 'EMP001',
      accountId: 'account-uuid',
    });

    it('should successfully refresh tokens', async () => {
      const mockRole = {
        id: 'role-uuid',
        name: 'Regular_User',
        mobileAccess: true,
        adminAccess: false,
        cmsAccess: false,
        permissionsVersion: new Date('2024-01-01'),
      };
      jwtService.verify.mockReturnValue({
        sub: 'employee-uuid',
        type: 'mobile_refresh',
        accountId: 'account-uuid',
      });
      employeeRepository.findOne.mockResolvedValue({
        ...mockEmployee,
        roleEntity: mockRole,
        roleId: mockRole.id,
      });
      jwtService.sign
        .mockReturnValueOnce('new-access-token')
        .mockReturnValueOnce('new-refresh-token');

      const result = await service.refreshToken(refreshToken);

      expect(jwtService.verify).toHaveBeenCalledWith(refreshToken);
      expect(employeeRepository.findOne).toHaveBeenCalled();
      expect(result).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        employee: {
          id: mockEmployee.id,
          firstName: mockEmployee.firstName,
          lastName: mockEmployee.lastName,
          email: mockEmployee.email,
          employeeNumber: mockEmployee.employeeNumber,
          accountId: mockEmployee.accountId,
          role: 'Regular_User',
        },
      });
    });

    it('should throw UnauthorizedException for invalid refresh token', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await expect(service.refreshToken(refreshToken)).rejects.toThrow(
        new UnauthorizedException('Invalid or expired refresh token'),
      );
    });

    it('should throw UnauthorizedException for wrong token type', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'employee-uuid',
        type: 'mobile_access',
      });

      await expect(service.refreshToken(refreshToken)).rejects.toThrow(
        new UnauthorizedException('Invalid token type'),
      );
    });

    it('should throw UnauthorizedException if employee not found or inactive', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'employee-uuid',
        type: 'mobile_refresh',
      });
      employeeRepository.findOne.mockResolvedValue(null);

      await expect(service.refreshToken(refreshToken)).rejects.toThrow(
        new UnauthorizedException('Employee not found or inactive'),
      );
    });
  });

  describe('acceptConsent', () => {
    const employeeId = 'employee-uuid';
    const version = '1.0';
    const consentText = 'I agree to the terms';
    const ipAddress = '192.168.1.1';

    it('should successfully record consent', async () => {
      const savedConsent = {
        id: 'consent-uuid',
        employeeId,
        version,
        consentText,
        isAccepted: true,
        acceptedAt: new Date(),
        ipAddress,
        createdBy: employeeId,
      };
      consentRepository.create.mockReturnValue(savedConsent);
      consentRepository.save.mockResolvedValue(savedConsent);

      const result = await service.acceptConsent(employeeId, version, consentText, ipAddress);

      expect(consentRepository.create).toHaveBeenCalledWith({
        employeeId,
        version,
        consentText,
        isAccepted: true,
        acceptedAt: expect.any(Date),
        ipAddress,
        createdBy: employeeId,
      });
      expect(consentRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'data_privacy_consent',
        entityId: savedConsent.id,
        actorId: employeeId,
        newValue: { version },
        ipAddress,
        userAgent: undefined,
      });
      expect(result).toEqual(savedConsent);
    });
  });

  describe('getConsent', () => {
    const employeeId = 'employee-uuid';

    it('should return latest consents', async () => {
      const mockConsents = [
        {
          id: 'consent-uuid-1',
          version: '1.0',
          acceptedAt: new Date('2024-01-02'),
        },
        {
          id: 'consent-uuid-2',
          version: '1.1',
          acceptedAt: new Date('2024-01-01'),
        },
      ];
      consentRepository.find.mockResolvedValue(mockConsents);

      const result = await service.getConsent(employeeId);

      expect(consentRepository.find).toHaveBeenCalled();
      expect(result).toEqual(mockConsents);
    });

    it('should return empty array if no consent found', async () => {
      consentRepository.find.mockResolvedValue([]);

      const result = await service.getConsent(employeeId);

      expect(result).toEqual([]);
    });
  });

  describe('registerDependent', () => {
    const employeeId = 'employee-uuid';
    const registerDependentDto = {
      registrationCode: 'ABC123',
      firstName: 'Jane',
      lastName: 'Doe',
      relationship: 'daughter',
      dateOfBirth: '2010-01-01',
    };

    it('should successfully register dependent', async () => {
      const mockDependent = {
        id: 'dependent-uuid',
        employeeId,
        registrationCode: 'ABC123',
        registrationCodeExpiresAt: new Date(Date.now() + 86400000),
        isActive: true,
        deletedAt: null,
      };
      const savedDependent = {
        ...mockDependent,
        firstName: registerDependentDto.firstName,
        lastName: registerDependentDto.lastName,
        relationship: registerDependentDto.relationship,
        dateOfBirth: new Date(registerDependentDto.dateOfBirth),
        gender: null,
        registrationCode: null,
        registrationCodeExpiresAt: null,
      };
      dependentRepository.findOne.mockResolvedValue(mockDependent);
      dependentRepository.save.mockResolvedValue(savedDependent);

      const result = await service.registerDependent(employeeId, registerDependentDto);

      expect(dependentRepository.findOne).toHaveBeenCalled();
      expect(dependentRepository.save).toHaveBeenCalledWith({
        ...mockDependent,
        firstName: registerDependentDto.firstName,
        lastName: registerDependentDto.lastName,
        relationship: registerDependentDto.relationship,
        dateOfBirth: expect.any(Date),
        gender: null,
        registrationCode: null,
        registrationCodeExpiresAt: null,
      });
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'dependent',
        entityId: savedDependent.id,
        actorId: employeeId,
      });
      expect(result).toEqual(savedDependent);
    });

    it('should handle registerDependent without dateOfBirth and gender', async () => {
      const dtoWithoutOptional = {
        registrationCode: 'ABC123',
        firstName: 'Bob',
        lastName: 'Smith',
        relationship: 'son',
        // No dateOfBirth or gender
      };
      const mockDependent = {
        id: 'dependent-uuid-2',
        employeeId,
        registrationCode: 'ABC123',
        registrationCodeExpiresAt: new Date(Date.now() + 86400000),
        isActive: true,
        deletedAt: null,
      };
      const savedDependent = {
        ...mockDependent,
        firstName: 'Bob',
        lastName: 'Smith',
        relationship: 'son',
        dateOfBirth: null,
        gender: null,
        registrationCode: null,
        registrationCodeExpiresAt: null,
      };
      dependentRepository.findOne.mockResolvedValue(mockDependent);
      dependentRepository.save.mockResolvedValue(savedDependent);

      const result = await service.registerDependent(employeeId, dtoWithoutOptional);

      expect(dependentRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          dateOfBirth: null,
          gender: null,
        }),
      );
      expect(result).toEqual(savedDependent);
    });

    it('should throw BadRequestException if registration code is invalid', async () => {
      dependentRepository.findOne.mockResolvedValue(null);

      await expect(service.registerDependent(employeeId, registerDependentDto)).rejects.toThrow(
        new BadRequestException('Invalid or expired registration code'),
      );
    });

    it('should throw BadRequestException if registration code does not belong to employee', async () => {
      const mockDependent = {
        id: 'dependent-uuid',
        employeeId: 'different-employee-uuid',
        registrationCode: 'ABC123',
        registrationCodeExpiresAt: new Date(Date.now() + 86400000),
        isActive: true,
        deletedAt: null,
      };
      dependentRepository.findOne.mockResolvedValue(mockDependent);

      await expect(service.registerDependent(employeeId, registerDependentDto)).rejects.toThrow(
        new BadRequestException('Registration code does not belong to this employee'),
      );
    });
  });
});

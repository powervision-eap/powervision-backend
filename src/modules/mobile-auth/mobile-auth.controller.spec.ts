import { Test, TestingModule } from '@nestjs/testing';
import { MobileAuthController } from './mobile-auth.controller';
import { MobileAuthService } from './mobile-auth.service';

const mockIp = '192.168.1.1';

describe('MobileAuthController', () => {
  let controller: MobileAuthController;
  let service: {
    register: jest.Mock;
    login: jest.Mock;
    verifyOtp: jest.Mock;
    refreshToken: jest.Mock;
    acceptConsent: jest.Mock;
    getConsent: jest.Mock;
    registerDependent: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      register: jest.fn(),
      login: jest.fn(),
      verifyOtp: jest.fn(),
      refreshToken: jest.fn(),
      acceptConsent: jest.fn(),
      getConsent: jest.fn(),
      registerDependent: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MobileAuthController],
      providers: [{ provide: MobileAuthService, useValue: service }],
    }).compile();

    controller = module.get<MobileAuthController>(MobileAuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('register', () => {
    it('should register employee via company code', async () => {
      const dto = {
        companyCode: 'ACME01',
        employeeNumber: 'EMP001',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        password: 'Password123!',
        phone: '+1234567890',
      };
      const ip = '192.168.1.1';
      const result = { tempToken: 'temp-token', message: 'OTP sent' };
      service.register.mockResolvedValue(result as any);

      expect(await controller.register(dto, ip, undefined, undefined)).toEqual(result);
      expect(service.register).toHaveBeenCalledWith(dto, ip, undefined);
    });
  });

  describe('login', () => {
    it('should login employee with company code and employee number', async () => {
      const dto = {
        companyCode: 'ACME01',
        employeeNumber: 'EMP001',
        password: 'Password123!',
      };
      const result = { tempToken: 'temp-token', message: 'OTP sent' };
      service.login.mockResolvedValue(result as any);

      expect(await controller.login(dto, mockIp, undefined, undefined)).toEqual(result);
      expect(service.login).toHaveBeenCalledWith(dto, mockIp, undefined);
    });
  });

  describe('verifyOtp', () => {
    it('should verify OTP and return tokens', async () => {
      const dto = {
        tempToken: 'temp-token',
        code: '123456',
      };
      const result = { accessToken: 'token', refreshToken: 'refresh' };
      service.verifyOtp.mockResolvedValue(result as any);

      expect(await controller.verifyOtp(dto, mockIp, undefined, undefined)).toEqual(result);
      expect(service.verifyOtp).toHaveBeenCalledWith(dto.tempToken, dto.code, mockIp, undefined);
    });
  });

  describe('refreshToken', () => {
    it('should refresh mobile access token', async () => {
      const dto = { refreshToken: 'refresh-token' };
      const result = { accessToken: 'new-token' };
      service.refreshToken.mockResolvedValue(result as any);

      expect(await controller.refreshToken(dto, mockIp, undefined, undefined)).toEqual(result);
      expect(service.refreshToken).toHaveBeenCalledWith(dto.refreshToken, mockIp, undefined);
    });
  });

  describe('acceptConsent', () => {
    it('should accept data privacy consent', async () => {
      const employeeId = 'employee-uuid';
      const body = { version: '1.0', consentText: 'I agree' };
      const ip = '192.168.1.1';
      const result = { id: 'consent-uuid' };
      service.acceptConsent.mockResolvedValue(result as any);

      expect(await controller.acceptConsent(employeeId, body, ip, undefined, undefined)).toEqual(
        result,
      );
      expect(service.acceptConsent).toHaveBeenCalledWith(
        employeeId,
        body.version,
        body.consentText,
        ip,
        undefined,
      );
    });
  });

  describe('getConsent', () => {
    it('should get consent history', async () => {
      const employeeId = 'employee-uuid';
      const result = [{ id: 'consent-uuid', version: '1.0' }];
      service.getConsent.mockResolvedValue(result as any);

      expect(await controller.getConsent(employeeId)).toEqual(result);
      expect(service.getConsent).toHaveBeenCalledWith(employeeId);
    });
  });

  describe('registerDependent', () => {
    it('should register a dependent using time-limited code', async () => {
      const employeeId = 'employee-uuid';
      const dto = {
        registrationCode: 'DEP123',
        firstName: 'Jane',
        lastName: 'Doe',
        relationship: 'spouse',
      };
      const result = { id: 'dependent-uuid' };
      service.registerDependent.mockResolvedValue(result as any);

      expect(await controller.registerDependent(employeeId, dto)).toEqual(result);
      expect(service.registerDependent).toHaveBeenCalledWith(employeeId, dto);
    });
  });
});

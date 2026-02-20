import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  let service: {
    register: jest.Mock;
    validateUser: jest.Mock;
    login: jest.Mock;
    verifyMfa: jest.Mock;
    forgotPassword: jest.Mock;
    resetPassword: jest.Mock;
    changePassword: jest.Mock;
    setInitialPassword: jest.Mock;
    resendOtp: jest.Mock;
    refreshToken: jest.Mock;
    logout: jest.Mock;
    getProfile: jest.Mock;
    getEntraLoginUrl: jest.Mock;
    handleEntraCallback: jest.Mock;
    validateEntraState: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      register: jest.fn(),
      validateUser: jest.fn(),
      login: jest.fn(),
      verifyMfa: jest.fn(),
      forgotPassword: jest.fn(),
      resetPassword: jest.fn(),
      changePassword: jest.fn(),
      setInitialPassword: jest.fn(),
      resendOtp: jest.fn(),
      refreshToken: jest.fn(),
      logout: jest.fn(),
      getProfile: jest.fn(),
      getEntraLoginUrl: jest.fn(),
      handleEntraCallback: jest.fn(),
      validateEntraState: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: service }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('register', () => {
    it('should register a new user', async () => {
      const dto = {
        email: 'test@test.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'consultant',
      };
      const result = { id: 'user-uuid', email: 'test@test.com' };
      service.register.mockResolvedValue(result as any);

      expect(await controller.register(dto)).toEqual(result);
      expect(service.register).toHaveBeenCalledWith(dto);
    });
  });

  describe('login', () => {
    it('should validate user and return tokens', async () => {
      const dto = { email: 'test@test.com', password: 'Password123!' };
      const user = { id: 'user-uuid', email: 'test@test.com' };
      const tokens = { accessToken: 'token', refreshToken: 'refresh' };

      service.validateUser.mockResolvedValue(user as any);
      service.login.mockResolvedValue(tokens as any);

      expect(await controller.login(dto)).toEqual(tokens);
      expect(service.validateUser).toHaveBeenCalledWith(dto.email, dto.password);
      expect(service.login).toHaveBeenCalledWith(user);
    });

    it('should throw error for invalid credentials', async () => {
      const dto = { email: 'test@test.com', password: 'wrong' };
      service.validateUser.mockResolvedValue(null);

      await expect(controller.login(dto)).rejects.toThrow('Invalid credentials');
    });
  });

  describe('verifyMfa', () => {
    it('should verify MFA code and return tokens', async () => {
      const dto = { tempToken: 'temp-token', code: '123456' };
      const result = { accessToken: 'token', refreshToken: 'refresh' };
      service.verifyMfa.mockResolvedValue(result as any);

      expect(await controller.verifyMfa(dto)).toEqual(result);
      expect(service.verifyMfa).toHaveBeenCalledWith(dto.tempToken, dto.code);
    });
  });

  describe('forgotPassword', () => {
    it('should send password reset email', async () => {
      const dto = { email: 'test@test.com' };
      const result = { message: 'Reset email sent' };
      service.forgotPassword.mockResolvedValue(result as any);

      expect(await controller.forgotPassword(dto)).toEqual(result);
      expect(service.forgotPassword).toHaveBeenCalledWith(dto.email);
    });
  });

  describe('resetPassword', () => {
    it('should reset password with token', async () => {
      const dto = { token: 'reset-token', newPassword: 'NewPass123!' };
      const result = { message: 'Password reset' };
      service.resetPassword.mockResolvedValue(result as any);

      expect(await controller.resetPassword(dto)).toEqual(result);
      expect(service.resetPassword).toHaveBeenCalledWith(dto.token, dto.newPassword);
    });
  });

  describe('changePassword', () => {
    it('should change password for authenticated user', async () => {
      const dto = { currentPassword: 'OldPass123!', newPassword: 'NewPass123!' };
      const userId = 'user-uuid';
      const result = { message: 'Password changed' };
      service.changePassword.mockResolvedValue(result as any);

      expect(await controller.changePassword(dto, userId)).toEqual(result);
      expect(service.changePassword).toHaveBeenCalledWith(
        userId,
        dto.currentPassword,
        dto.newPassword,
      );
    });
  });

  describe('setInitialPassword', () => {
    it('should set initial password using tempToken', async () => {
      const dto = { tempToken: 'temp-token', newPassword: 'NewPass123!' };
      const result = { accessToken: 'token', refreshToken: 'refresh' };
      service.setInitialPassword.mockResolvedValue(result as any);

      expect(await controller.setInitialPassword(dto)).toEqual(result);
      expect(service.setInitialPassword).toHaveBeenCalledWith(dto.tempToken, dto.newPassword);
    });
  });

  describe('resendOtp', () => {
    it('should resend OTP for the given email', async () => {
      const dto = { email: 'test@test.com' };
      const result = { message: 'OTP resent successfully.' };
      service.resendOtp.mockResolvedValue(result as any);

      expect(await controller.resendOtp(dto)).toEqual(result);
      expect(service.resendOtp).toHaveBeenCalledWith(dto.email);
    });
  });

  describe('refresh', () => {
    it('should refresh access token', async () => {
      const dto = { refreshToken: 'refresh-token' };
      const result = { accessToken: 'new-token' };
      service.refreshToken.mockResolvedValue(result as any);

      expect(await controller.refresh(dto)).toEqual(result);
      expect(service.refreshToken).toHaveBeenCalledWith(dto.refreshToken);
    });
  });

  describe('logout', () => {
    it('should logout user and revoke sessions', async () => {
      const userId = 'user-uuid';
      const result = { message: 'Logged out' };
      service.logout.mockResolvedValue(result as any);

      expect(await controller.logout(userId)).toEqual(result);
      expect(service.logout).toHaveBeenCalledWith(userId);
    });
  });

  describe('getProfile', () => {
    it('should return current user profile', async () => {
      const userId = 'user-uuid';
      const profile = { id: 'user-uuid', email: 'test@test.com' };
      service.getProfile.mockResolvedValue(profile as any);

      expect(await controller.getProfile(userId)).toEqual(profile);
      expect(service.getProfile).toHaveBeenCalledWith(userId);
    });
  });

  describe('entraLogin', () => {
    it('should return Entra ID SSO login URL', async () => {
      const result = { url: 'https://login.microsoftonline.com/...' };
      service.getEntraLoginUrl.mockResolvedValue(result as any);

      expect(await controller.entraLogin()).toEqual(result);
      expect(service.getEntraLoginUrl).toHaveBeenCalled();
    });
  });

  describe('entraCallback', () => {
    it('should handle Entra ID SSO callback with valid state', async () => {
      const code = 'auth-code';
      const state = 'valid-state-nonce';
      const result = { accessToken: 'token', refreshToken: 'refresh' };
      service.validateEntraState.mockResolvedValue(undefined);
      service.handleEntraCallback.mockResolvedValue(result as any);

      expect(await controller.entraCallback(code, state)).toEqual(result);
      expect(service.validateEntraState).toHaveBeenCalledWith(state);
      expect(service.handleEntraCallback).toHaveBeenCalledWith(code);
    });

    it('should throw UnauthorizedException when state is missing', async () => {
      const code = 'auth-code';
      await expect(controller.entraCallback(code, undefined as any)).rejects.toThrow(
        'Missing OAuth state parameter',
      );
    });
  });
});

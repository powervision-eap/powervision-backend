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
    getLoginHistory: jest.Mock;
    updateProfile: jest.Mock;
    uploadProfilePhoto: jest.Mock;
    deleteProfilePhoto: jest.Mock;
    getEntraLoginUrl: jest.Mock;
    handleEntraCallback: jest.Mock;
    validateEntraState: jest.Mock;
  };

  const mockIp = '127.0.0.1';
  const mockUserAgent = 'test-agent';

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
      getLoginHistory: jest.fn(),
      updateProfile: jest.fn(),
      uploadProfilePhoto: jest.fn(),
      deleteProfilePhoto: jest.fn(),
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

      // xff=undefined → resolveIp falls back to ip
      expect(await controller.register(dto, mockIp, undefined, mockUserAgent)).toEqual(result);
      expect(service.register).toHaveBeenCalledWith(dto, mockIp, mockUserAgent);
    });

    it('should resolve client IP from X-Forwarded-For header when present', async () => {
      const dto = {
        email: 'test@test.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'consultant',
      };
      service.register.mockResolvedValue({ id: 'user-uuid' } as any);

      // XFF with multiple hops — first entry is the real client IP
      await controller.register(dto, '10.0.0.1', '203.0.113.42, 10.0.0.1', mockUserAgent);
      expect(service.register).toHaveBeenCalledWith(dto, '203.0.113.42', mockUserAgent);
    });
  });

  describe('resolveIp (tested via register)', () => {
    const dto = {
      email: 'test@test.com',
      password: 'Password123!',
      firstName: 'John',
      lastName: 'Doe',
      role: 'consultant',
    };

    beforeEach(() => {
      service.register.mockResolvedValue({ id: 'user-uuid' } as any);
    });

    it('falls back to Fastify ip when xff is undefined', async () => {
      await controller.register(dto, '1.2.3.4', undefined, mockUserAgent);
      expect(service.register).toHaveBeenCalledWith(dto, '1.2.3.4', mockUserAgent);
    });

    it('falls back to Fastify ip when xff is an empty string', async () => {
      await controller.register(dto, '1.2.3.4', '', mockUserAgent);
      expect(service.register).toHaveBeenCalledWith(dto, '1.2.3.4', mockUserAgent);
    });

    it('falls back to Fastify ip when xff is whitespace-only', async () => {
      await controller.register(dto, '1.2.3.4', '   ', mockUserAgent);
      expect(service.register).toHaveBeenCalledWith(dto, '1.2.3.4', mockUserAgent);
    });

    it('extracts the first entry from a multi-hop XFF header', async () => {
      await controller.register(
        dto,
        '10.0.0.1',
        '203.0.113.42, 10.0.0.1, 172.16.0.5',
        mockUserAgent,
      );
      expect(service.register).toHaveBeenCalledWith(dto, '203.0.113.42', mockUserAgent);
    });
  });

  describe('login', () => {
    it('should validate user and return tokens', async () => {
      const dto = { email: 'test@test.com', password: 'Password123!' };
      const user = { id: 'user-uuid', email: 'test@test.com' };
      const tokens = { accessToken: 'token', refreshToken: 'refresh' };

      service.validateUser.mockResolvedValue(user as any);
      service.login.mockResolvedValue(tokens as any);

      expect(await controller.login(dto, mockIp, undefined, mockUserAgent)).toEqual(tokens);
      expect(service.validateUser).toHaveBeenCalledWith(
        dto.email,
        dto.password,
        mockIp,
        mockUserAgent,
      );
      expect(service.login).toHaveBeenCalledWith(user, mockIp, mockUserAgent);
    });

    it('should throw error for invalid credentials', async () => {
      const dto = { email: 'test@test.com', password: 'wrong' };
      service.validateUser.mockResolvedValue(null);

      await expect(controller.login(dto, mockIp, undefined, mockUserAgent)).rejects.toThrow(
        "Sorry, we couldn't sign you in. Please check if you entered a correct email and password, or reset your password.",
      );
    });
  });

  describe('verifyMfa', () => {
    it('should verify MFA code and return tokens', async () => {
      const dto = { tempToken: 'temp-token', code: '123456' };
      const result = { accessToken: 'token', refreshToken: 'refresh' };
      service.verifyMfa.mockResolvedValue(result as any);

      expect(await controller.verifyMfa(dto, mockIp, undefined, mockUserAgent)).toEqual(result);
      expect(service.verifyMfa).toHaveBeenCalledWith(
        dto.tempToken,
        dto.code,
        mockIp,
        mockUserAgent,
      );
    });
  });

  describe('forgotPassword', () => {
    it('should send password reset email', async () => {
      const dto = { email: 'test@test.com' };
      const result = { message: 'Reset email sent' };
      service.forgotPassword.mockResolvedValue(result as any);

      expect(await controller.forgotPassword(dto, mockIp, undefined, mockUserAgent)).toEqual(
        result,
      );
      expect(service.forgotPassword).toHaveBeenCalledWith(dto.email, mockIp, mockUserAgent);
    });
  });

  describe('resetPassword', () => {
    it('should reset password with token', async () => {
      const dto = { token: 'reset-token', newPassword: 'NewPass123!' };
      const result = { message: 'Password reset' };
      service.resetPassword.mockResolvedValue(result as any);

      expect(await controller.resetPassword(dto, mockIp, undefined, mockUserAgent)).toEqual(result);
      expect(service.resetPassword).toHaveBeenCalledWith(
        dto.token,
        dto.newPassword,
        mockIp,
        mockUserAgent,
      );
    });
  });

  describe('changePassword', () => {
    it('should change password for authenticated user', async () => {
      const dto = { currentPassword: 'OldPass123!', newPassword: 'NewPass123!' };
      const userId = 'user-uuid';
      const result = { message: 'Password changed' };
      service.changePassword.mockResolvedValue(result as any);

      expect(
        await controller.changePassword(dto, userId, mockIp, undefined, mockUserAgent),
      ).toEqual(result);
      expect(service.changePassword).toHaveBeenCalledWith(
        userId,
        dto.currentPassword,
        dto.newPassword,
        mockIp,
        mockUserAgent,
      );
    });
  });

  describe('setInitialPassword', () => {
    it('should set initial password using tempToken', async () => {
      const dto = { tempToken: 'temp-token', newPassword: 'NewPass123!' };
      const result = { accessToken: 'token', refreshToken: 'refresh' };
      service.setInitialPassword.mockResolvedValue(result as any);

      expect(await controller.setInitialPassword(dto, mockIp, undefined, mockUserAgent)).toEqual(
        result,
      );
      expect(service.setInitialPassword).toHaveBeenCalledWith(
        dto.tempToken,
        dto.newPassword,
        mockIp,
        mockUserAgent,
      );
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

      expect(await controller.refresh(dto, mockIp, undefined, mockUserAgent)).toEqual(result);
      expect(service.refreshToken).toHaveBeenCalledWith(dto.refreshToken, mockIp, mockUserAgent);
    });
  });

  describe('logout', () => {
    it('should logout user and revoke sessions', async () => {
      const userId = 'user-uuid';
      const result = { message: 'Logged out' };
      service.logout.mockResolvedValue(result as any);

      expect(await controller.logout(userId, mockIp, undefined, mockUserAgent)).toEqual(result);
      expect(service.logout).toHaveBeenCalledWith(userId, mockIp, mockUserAgent);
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

  describe('getLoginHistory', () => {
    it('should return login history for current user', async () => {
      const userId = 'user-uuid';
      const result = {
        data: [
          {
            id: '1',
            action: 'Successful Login',
            device: 'Chrome Desktop',
            location: 'Unknown',
            ip: '127.0.0.1',
            timestamp: '2026-03-01T00:00:00Z',
            status: 'success',
          },
        ],
        meta: { total: 1, hasNext: false },
        summary: { totalLogins: 1, failedAttempts: 0, uniqueLocations: 1 },
      };
      service.getLoginHistory.mockResolvedValue(result);

      expect(await controller.getLoginHistory(userId, 1, 20)).toEqual(result);
      expect(service.getLoginHistory).toHaveBeenCalledWith(userId, 1, 20);
    });
  });

  describe('updateProfile', () => {
    it('should update own profile and return updated data', async () => {
      const userId = 'user-uuid';
      const dto = { firstName: 'Jane', lastName: 'Smith' };
      const result = { id: userId, email: 'test@test.com', firstName: 'Jane', lastName: 'Smith' };
      service.updateProfile.mockResolvedValue(result as any);

      expect(await controller.updateProfile(dto, userId, mockIp, undefined, mockUserAgent)).toEqual(
        result,
      );
      expect(service.updateProfile).toHaveBeenCalledWith(userId, dto, mockIp, mockUserAgent);
    });
  });

  describe('uploadProfilePhoto', () => {
    it('should call authService.uploadProfilePhoto and return avatarUrl', async () => {
      const userId = 'user-uuid';
      const mockFile = {
        filename: 'avatar.jpg',
        mimetype: 'image/jpeg',
        toBuffer: jest.fn().mockResolvedValue(Buffer.alloc(100)),
      };
      const mockReq = { file: jest.fn().mockResolvedValue(mockFile) } as any;
      const result = { avatarUrl: 'local://user-photos/user-uuid-12345.jpg' };
      service.uploadProfilePhoto.mockResolvedValue(result as any);

      const response = await controller.uploadProfilePhoto(
        userId,
        mockReq,
        mockIp,
        undefined,
        mockUserAgent,
      );

      expect(mockReq.file).toHaveBeenCalled();
      expect(mockFile.toBuffer).toHaveBeenCalled();
      expect(service.uploadProfilePhoto).toHaveBeenCalledWith(
        userId,
        expect.any(Buffer),
        'avatar.jpg',
        'image/jpeg',
        mockIp,
        mockUserAgent,
      );
      expect(response).toEqual(result);
    });

    it('should throw BadRequestException when no file is provided', async () => {
      const userId = 'user-uuid';
      const mockReq = { file: jest.fn().mockResolvedValue(undefined) } as any;

      await expect(
        controller.uploadProfilePhoto(userId, mockReq, mockIp, undefined, mockUserAgent),
      ).rejects.toThrow('No file uploaded');
    });

    it('should throw BadRequestException when req.file is not available (non-multipart request)', async () => {
      const userId = 'user-uuid';
      const mockReq = {} as any; // no .file method — not a multipart request

      await expect(
        controller.uploadProfilePhoto(userId, mockReq, mockIp, undefined, mockUserAgent),
      ).rejects.toThrow('No file uploaded');
    });
  });

  describe('deleteProfilePhoto', () => {
    it('should call authService.deleteProfilePhoto and return message', async () => {
      const userId = 'user-uuid';
      const result = { message: 'Profile photo removed' };
      service.deleteProfilePhoto.mockResolvedValue(result as any);

      const response = await controller.deleteProfilePhoto(
        userId,
        mockIp,
        undefined,
        mockUserAgent,
      );

      expect(service.deleteProfilePhoto).toHaveBeenCalledWith(userId, mockIp, mockUserAgent);
      expect(response).toEqual(result);
    });

    it('should return "no photo" message when user has no avatar', async () => {
      const userId = 'user-uuid';
      const result = { message: 'No profile photo to remove' };
      service.deleteProfilePhoto.mockResolvedValue(result as any);

      const response = await controller.deleteProfilePhoto(
        userId,
        mockIp,
        undefined,
        mockUserAgent,
      );

      expect(response).toEqual(result);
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

      expect(await controller.entraCallback(code, state, mockIp, undefined, mockUserAgent)).toEqual(
        result,
      );
      expect(service.validateEntraState).toHaveBeenCalledWith(state);
      expect(service.handleEntraCallback).toHaveBeenCalledWith(code, mockIp, mockUserAgent);
    });

    it('should throw UnauthorizedException when state is missing', async () => {
      const code = 'auth-code';
      await expect(
        controller.entraCallback(code, undefined as any, mockIp, undefined, mockUserAgent),
      ).rejects.toThrow('Missing OAuth state parameter');
    });
  });
});

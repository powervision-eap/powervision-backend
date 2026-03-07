import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { BadRequestException } from '@nestjs/common';
import { OtpService } from './otp.service';
import { Otp } from '@/database/entities';
import { createMockRepository, createMockQueue } from '../../../test/utils/test-helpers';
import { createOtp } from '../../../test/utils/fixtures';

describe('OtpService', () => {
  let service: OtpService;
  let otpRepo: ReturnType<typeof createMockRepository>;
  let emailQueue: ReturnType<typeof createMockQueue>;

  beforeEach(async () => {
    otpRepo = createMockRepository();
    emailQueue = createMockQueue();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OtpService,
        { provide: getRepositoryToken(Otp), useValue: otpRepo },
        { provide: getQueueToken('email'), useValue: emailQueue },
      ],
    }).compile();

    service = module.get<OtpService>(OtpService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generate', () => {
    it('should invalidate existing OTPs and create a new one', async () => {
      otpRepo.save.mockResolvedValue(createOtp());

      await service.generate('user-1', 'login_mfa', 'user@test.com');

      // Should invalidate existing
      expect(otpRepo.update).toHaveBeenCalledWith(
        { userId: 'user-1', type: 'login_mfa', isUsed: false },
        { isUsed: true },
      );

      // Should create new OTP
      expect(otpRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          type: 'login_mfa',
          code: expect.stringMatching(/^\d{6}$/),
          expiresAt: expect.any(Date),
        }),
      );

      // Should queue email
      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-otp',
        expect.objectContaining({
          to: 'user@test.com',
          subject: expect.stringContaining('Login Verification'),
        }),
      );
    });

    it('should use password reset subject for password_reset type', async () => {
      otpRepo.save.mockResolvedValue(createOtp({ type: 'password_reset' }));

      await service.generate('user-1', 'password_reset', 'user@test.com');

      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-otp',
        expect.objectContaining({
          subject: expect.stringContaining('Password Reset'),
        }),
      );
    });

    it('should throw TOO_MANY_REQUESTS when rate limit exceeded in non-test environments', async () => {
      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      try {
        // Mock 10 recent OTPs to trigger rate limit (threshold active in dev/staging/prod)
        otpRepo.count.mockResolvedValue(10);

        await expect(service.generate('user-1', 'login_mfa', 'user@test.com')).rejects.toThrow(
          'Too many OTP requests. Please try again later.',
        );

        // Should not create new OTP when rate limited
        expect(otpRepo.create).not.toHaveBeenCalled();
        expect(emailQueue.add).not.toHaveBeenCalled();
      } finally {
        process.env.NODE_ENV = origEnv;
      }
    });

    it('should skip rate limit when NODE_ENV is test', async () => {
      // Test environment skips rate limit — SKIP_OTP=true handles dev bypass for OTP verification
      // Rate limiting is a separate abuse-prevention control; test mode skips it for test isolation
      otpRepo.count.mockResolvedValue(20);
      otpRepo.update.mockResolvedValue({ affected: 1 } as any);
      otpRepo.create.mockReturnValue({ id: 'otp-1' } as any);
      otpRepo.save.mockResolvedValue({ id: 'otp-1' } as any);
      emailQueue.add.mockResolvedValue({} as any);

      // NODE_ENV is already 'test' in this Jest context
      await expect(service.generate('user-1', 'login_mfa', 'user@test.com')).resolves.not.toThrow();
      expect(otpRepo.create).toHaveBeenCalled();
    });
  });

  describe('verify', () => {
    it('should verify a valid OTP and mark it as used', async () => {
      const otp = createOtp({
        userId: 'user-1',
        code: '123456',
        type: 'login_mfa',
        attempts: 0,
      });
      otpRepo.findOne.mockResolvedValue(otp);

      const result = await service.verify('user-1', '123456', 'login_mfa');

      expect(result).toBe(true);
      expect(otpRepo.update).toHaveBeenCalledWith(otp.id, { isUsed: true });
    });

    it('should throw BadRequestException if no valid OTP found', async () => {
      otpRepo.findOne.mockResolvedValue(null);

      await expect(service.verify('user-1', '000000', 'login_mfa')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException and mark as used after 3 failed attempts', async () => {
      const otp = createOtp({ attempts: 3, code: '123456' });
      otpRepo.findOne.mockResolvedValue(otp);

      await expect(service.verify(otp.userId, '123456', 'login_mfa')).rejects.toThrow(
        BadRequestException,
      );

      expect(otpRepo.update).toHaveBeenCalledWith(otp.id, { isUsed: true });
    });

    it('should increment attempts on wrong code', async () => {
      const otp = createOtp({ attempts: 1, code: '123456' });
      otpRepo.findOne.mockResolvedValue(otp);

      await expect(service.verify(otp.userId, '999999', 'login_mfa')).rejects.toThrow(
        BadRequestException,
      );

      expect(otpRepo.update).toHaveBeenCalledWith(otp.id, { attempts: 2 });
    });
  });

  describe('cleanupExpired', () => {
    it('should delete expired OTPs and return count', async () => {
      otpRepo.delete.mockResolvedValue({ affected: 5 });

      const result = await service.cleanupExpired();

      expect(result).toBe(5);
      expect(otpRepo.delete).toHaveBeenCalled();
    });

    it('should return 0 when affected is undefined', async () => {
      otpRepo.delete.mockResolvedValue({ affected: undefined });

      const result = await service.cleanupExpired();

      expect(result).toBe(0);
    });
  });
});

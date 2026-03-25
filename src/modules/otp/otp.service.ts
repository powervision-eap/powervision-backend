import { Injectable, BadRequestException, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Repository, LessThan, MoreThan } from 'typeorm';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { Otp, OtpType } from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    @InjectRepository(Otp)
    private readonly otpRepository: Repository<Otp>,
    @InjectQueue('email')
    private readonly emailQueue: Queue,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  async generate(userId: string, type: OtpType, email: string): Promise<void> {
    // Rate limiting: Check OTP generation count in last hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentOtpCount = await this.otpRepository.count({
      where: {
        userId,
        type,
        createdAt: MoreThan(oneHourAgo),
      },
    });

    // Rate limit enforced in all environments except test (SOC 2 / NIST 800-63B)
    if (!this.configService.get<boolean>('app.isTest') && recentOtpCount >= 10) {
      this.logger.warn(`OTP rate limit exceeded for user ${userId} (type: ${type})`);
      throw new HttpException(
        'Too many OTP requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Invalidate existing unused OTPs for this user+type
    await this.otpRepository.update({ userId, type, isUsed: false }, { isUsed: true });

    // Generate cryptographically secure 6-digit code
    const code = String(crypto.randomInt(100000, 999999));

    const otp = this.otpRepository.create({
      userId,
      code,
      type,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
    });
    const savedOtp = await this.otpRepository.save(otp);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'otp',
      entityId: savedOtp.id,
      actorId: userId,
      newValue: { type },
    });

    // Queue email delivery via template
    const isLogin = type === 'login_mfa';
    await this.emailQueue.add('send-otp', {
      to: email,
      templateCode: isLogin ? 'OTP_LOGIN' : 'OTP_PASSWORD_RESET',
      templateVariables: { otpCode: code },
      subject: isLogin
        ? 'PowerVision - Login Verification Code'
        : 'PowerVision - Password Reset Code',
      htmlContent: `<p>Your verification code is: <strong>${code}</strong></p><p>This code expires in 5 minutes.</p>`,
    });

    this.logger.log(`OTP generated for user ${userId} (type: ${type})`);
  }

  async verify(userId: string, code: string, type: OtpType): Promise<boolean> {
    // Find the most recent unused OTP regardless of expiry so we can give a specific error
    const otp = await this.otpRepository.findOne({
      where: { userId, type, isUsed: false },
      order: { createdAt: 'DESC' },
    });

    if (!otp) {
      throw new BadRequestException('No valid OTP found. Please request a new one.');
    }

    // Check expiry separately for a specific error message
    if (otp.expiresAt < new Date()) {
      throw new BadRequestException('This code has expired. Please request a new one.');
    }

    if (otp.attempts >= 3) {
      await this.otpRepository.update(otp.id, { isUsed: true });
      throw new BadRequestException('Too many attempts. Please request a new code.');
    }

    // Timing-safe comparison to prevent timing attacks
    if (!crypto.timingSafeEqual(Buffer.from(otp.code), Buffer.from(code))) {
      await this.otpRepository.update(otp.id, { attempts: otp.attempts + 1 });
      throw new BadRequestException('Invalid code.');
    }

    await this.otpRepository.update(otp.id, { isUsed: true });

    await this.auditService.log({
      action: 'OTP_VERIFIED',
      entityType: 'otp',
      entityId: otp.id,
      actorId: userId,
    });

    return true;
  }

  /**
   * Permanently delete expired OTPs.
   *
   * Intentional hard delete — the Otp entity is an ephemeral credential
   * that does NOT extend BaseEntity (no deletedAt column). Expired codes
   * have zero business value and retaining them would bloat the table.
   * OTP creation/verification is already audit-logged via AuditService.
   */
  async cleanupExpired(): Promise<number> {
    const result = await this.otpRepository.delete({
      expiresAt: LessThan(new Date()),
    });
    return result.affected ?? 0;
  }
}

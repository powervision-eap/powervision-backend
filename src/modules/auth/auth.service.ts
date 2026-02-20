import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { OtpService } from '../otp/otp.service';
import { AuditService } from '../audit/audit.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';
import { EntraIdStrategy } from './strategies/entra-id.strategy';
import { RegisterDto } from './dto';
import { User, PasswordResetToken, UserSession, PasswordHistory } from '@/database/entities';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly otpService: OtpService,
    private readonly auditService: AuditService,
    private readonly azureEmailService: AzureEmailService,
    private readonly entraIdStrategy: EntraIdStrategy,
    private readonly configService: ConfigService,
    @InjectRepository(PasswordResetToken)
    private readonly resetTokenRepository: Repository<PasswordResetToken>,
    @InjectRepository(UserSession)
    private readonly sessionRepository: Repository<UserSession>,
    @InjectRepository(PasswordHistory)
    private readonly passwordHistoryRepository: Repository<PasswordHistory>,
    @Inject(CACHE_MANAGER)
    private readonly cacheManager: Cache,
  ) {}

  async validateUser(email: string, password: string): Promise<Omit<User, 'passwordHash'> | null> {
    const user = await this.usersService.findByEmail(email);

    if (!user) {
      return null;
    }

    // Check if account is locked
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Account is locked. Try again later.');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      await this.usersService.incrementFailedLogin(user.id);
      return null;
    }

    // Reset failed attempts on successful login
    if (user.failedLoginAttempts > 0) {
      await this.usersService.update(user.id, { failedLoginAttempts: 0 }, user.id);
    }

    const { passwordHash: _hash, ...result } = user;
    return result;
  }

  async register(dto: RegisterDto) {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('Email already exists');
    }

    const user = await this.usersService.create({ ...dto, role: 'hr_poc' }, null);

    return this.issueTokens(user);
  }

  async login(user: User) {
    // Check if MFA is enabled
    if (user.mfaEnabled) {
      const tempToken = this.jwtService.sign(
        { sub: user.id, purpose: 'mfa' },
        { expiresIn: '10m' },
      );

      await this.otpService.generate(user.id, 'login_mfa', user.email);

      await this.auditService.log({
        action: 'LOGIN_MFA_REQUIRED',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
      });

      return { requiresMfa: true, tempToken };
    }

    // Check if first login — force password change
    if (user.isFirstLogin) {
      const tempToken = this.jwtService.sign(
        { sub: user.id, purpose: 'password_change' },
        { expiresIn: '30m' },
      );

      return { requiresPasswordChange: true, tempToken };
    }

    const tokens = await this.issueTokens(user);

    // NI3: Nudge users without MFA to enroll (non-breaking — clients still get tokens)
    // Note: This point is only reached when mfaEnabled=false (mfaEnabled=true returns early above)
    return { ...tokens, mfaEnrollmentRequired: true };
  }

  async verifyMfa(tempToken: string, code: string) {
    const payload = this.verifyTempToken(tempToken, 'mfa');

    await this.otpService.verify(payload.sub, code, 'login_mfa');

    const user = await this.usersService.findById(payload.sub);

    await this.auditService.log({
      action: 'LOGIN_MFA_VERIFIED',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
    });

    // After MFA, still check first login
    if (user.isFirstLogin) {
      const newTempToken = this.jwtService.sign(
        { sub: user.id, purpose: 'password_change' },
        { expiresIn: '30m' },
      );
      return { requiresPasswordChange: true, tempToken: newTempToken };
    }

    return this.issueTokens(user);
  }

  async resendOtp(email: string) {
    const user = await this.usersService.findByEmail(email);
    // Always return success to prevent email enumeration
    if (!user) {
      return { message: 'If the account exists, a new OTP has been sent.' };
    }
    await this.otpService.generate(user.id, 'login_mfa', user.email);
    return { message: 'OTP resent successfully.' };
  }

  async forgotPassword(email: string) {
    const user = await this.usersService.findByEmail(email);

    // Always return success to prevent email enumeration
    if (!user) {
      return { message: 'If the email exists, a reset code has been sent.' };
    }

    // Generate token
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = await bcrypt.hash(rawToken, 10);
    const tokenPrefix = rawToken.substring(0, 16);

    // Invalidate existing tokens
    await this.resetTokenRepository.update({ userId: user.id, isUsed: false }, { isUsed: true });

    // Save hashed token with prefix for efficient lookup
    const resetToken = this.resetTokenRepository.create({
      userId: user.id,
      tokenHash,
      tokenPrefix,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour (OWASP recommendation for healthcare)
    });
    await this.resetTokenRepository.save(resetToken);

    // Send reset link email (non-fatal)
    try {
      await this.azureEmailService.sendPasswordResetEmail(user.email, rawToken);
    } catch {
      // Non-fatal — token is saved; user can retry
    }

    // Send OTP for password reset verification
    await this.otpService.generate(user.id, 'password_reset', user.email);

    await this.auditService.log({
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
    });

    return {
      message: 'If the email exists, a reset code has been sent.',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    // Extract prefix for efficient lookup
    const tokenPrefix = token.substring(0, 16);

    // Find token by prefix first (narrows to 1 record)
    const resetToken = await this.resetTokenRepository.findOne({
      where: {
        tokenPrefix,
        isUsed: false,
        expiresAt: MoreThan(new Date()),
      },
    });

    if (!resetToken) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Verify full token hash (constant-time comparison via bcrypt)
    const isValid = await bcrypt.compare(token, resetToken.tokenHash);
    if (!isValid) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // NI2: Check password history (last 5)
    const user = await this.usersService.findByIdWithSecrets(resetToken.userId);
    await this.checkPasswordHistory(user.id, newPassword);

    // Save old password hash to history before changing
    if (user.passwordHash) {
      await this.passwordHistoryRepository.save(
        this.passwordHistoryRepository.create({
          userId: user.id,
          passwordHash: user.passwordHash,
        }),
      );
    }

    // Update password
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.usersService.update(
      user.id,
      {
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        passwordChangedAt: new Date(),
      },
      user.id,
    );

    // Mark token as used
    await this.resetTokenRepository.update(resetToken.id, { isUsed: true });

    // Unlock account if locked
    if (user.lockedUntil) {
      await this.usersService.update(user.id, { lockedUntil: null }, user.id);
    }

    await this.auditService.log({
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
    });

    return { message: 'Password reset successful. Please login with your new password.' };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.usersService.findByIdWithSecrets(userId);

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    // NI2: Check password history (last 5)
    await this.checkPasswordHistory(userId, newPassword);

    // Save old password hash to history before changing
    await this.passwordHistoryRepository.save(
      this.passwordHistoryRepository.create({
        userId,
        passwordHash: user.passwordHash,
      }),
    );

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.usersService.update(
      userId,
      {
        passwordHash,
        isFirstLogin: false,
        passwordChangedAt: new Date(),
      },
      userId,
    );

    await this.auditService.log({
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: userId,
      actorId: userId,
    });

    return { message: 'Password changed successfully.' };
  }

  async setInitialPassword(tempToken: string, newPassword: string) {
    const payload = this.verifyTempToken(tempToken, 'password_change');
    const user = await this.usersService.findByIdWithSecrets(payload.sub);

    // Check password history (last 5)
    await this.checkPasswordHistory(user.id, newPassword);

    // Archive current hash to history
    if (user.passwordHash) {
      await this.passwordHistoryRepository.save(
        this.passwordHistoryRepository.create({
          userId: user.id,
          passwordHash: user.passwordHash,
        }),
      );
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.usersService.update(
      user.id,
      { passwordHash, isFirstLogin: false, passwordChangedAt: new Date() },
      user.id,
    );

    await this.auditService.log({
      action: 'INITIAL_PASSWORD_SET',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
    });

    // Re-fetch updated user so issueTokens returns isFirstLogin: false
    const updatedUser = await this.usersService.findByIdWithSecrets(user.id);
    return this.issueTokens(updatedUser);
  }

  async refreshToken(token: string) {
    try {
      const payload = this.jwtService.verify<{ sub: string }>(token);

      // NC1: Hash incoming token for comparison (stored token is SHA-256 hash)
      const incomingHash = crypto.createHash('sha256').update(token).digest('hex');

      // Check if token is blacklisted
      const isBlacklisted = await this.cacheManager.get(`blacklist:refresh:${incomingHash}`);
      if (isBlacklisted) {
        throw new UnauthorizedException('Token has been revoked');
      }

      const user = await this.usersService.findByIdWithSecrets(payload.sub);

      if (!user || user.refreshToken !== incomingHash) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      return this.issueTokens(user);
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(userId: string) {
    // Get the user's refresh token before nullifying it
    const user = await this.usersService.findByIdWithSecrets(userId);

    // Blacklist the refresh token if it exists (stored value is already SHA-256 hash)
    if (user.refreshToken) {
      const blacklistKey = `blacklist:refresh:${user.refreshToken}`;

      // TTL = 7 days (refresh token expiry) in milliseconds
      const ttl = 7 * 24 * 60 * 60 * 1000;
      await this.cacheManager.set(blacklistKey, '1', ttl);
    }

    await this.usersService.updateRefreshToken(userId, null);

    // Revoke all active sessions
    await this.sessionRepository.update({ userId, isRevoked: false }, { isRevoked: true });

    await this.auditService.log({
      action: 'LOGOUT',
      entityType: 'user',
      entityId: userId,
      actorId: userId,
    });

    return { message: 'Logged out successfully' };
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findById(userId);
    const { passwordHash: _pw, refreshToken: _rt, ...profile } = user;
    return profile;
  }

  // --- Entra ID (CMS Staff SSO) ---

  async getEntraLoginUrl(): Promise<{ url: string }> {
    if (!this.entraIdStrategy.isConfigured()) {
      throw new BadRequestException('Entra ID SSO is not configured');
    }
    const url = await this.entraIdStrategy.getAuthorizationUrl();
    return { url };
  }

  async handleEntraCallback(code: string) {
    const entraUser = await this.entraIdStrategy.exchangeCode(code);

    // Find or create user by Entra ID
    let user = await this.usersService.findByEmail(entraUser.email);

    if (!user) {
      // Auto-create CMS staff user from Entra ID
      const nameParts = entraUser.name.split(' ');
      user = await this.usersService.create(
        {
          email: entraUser.email,
          password: crypto.randomBytes(32).toString('hex'), // random password — SSO only
          firstName: nameParts[0] || entraUser.preferred_username,
          lastName: nameParts.slice(1).join(' ') || '',
          role: 'consultant', // default, admin assigns proper role
        },
        null,
      );
    }

    // Link Entra ID if not yet linked
    if (!user.entraId) {
      await this.usersService.update(user.id, { entraId: entraUser.oid }, user.id);
    }

    await this.auditService.log({
      action: 'LOGIN_ENTRA_ID',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
    });

    return this.issueTokens(user);
  }

  // --- Private helpers ---

  private async issueTokens(user: User) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      roleId: user.roleId,
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('app.jwtAccessExpiry'),
    });
    const refreshToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('app.jwtRefreshExpiry'),
    });

    // NC1: Hash refresh token with SHA-256 before DB storage
    const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    await this.usersService.updateRefreshToken(user.id, refreshTokenHash);

    // Create a session record so the SessionActivityGuard can track inactivity
    const refreshExpiry = this.configService.get<string>('app.jwtRefreshExpiry') || '7d';
    const expiresMs = this.parseExpiry(refreshExpiry);
    await this.sessionRepository.save(
      this.sessionRepository.create({
        userId: user.id,
        refreshTokenHash,
        lastActivityAt: new Date(),
        expiresAt: new Date(Date.now() + expiresMs),
      }),
    );

    await this.auditService.log({
      action: 'LOGIN',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        roleId: user.roleId,
      },
    };
  }

  /**
   * Parse a JWT expiry string (e.g. '7d', '15m', '1h') into milliseconds.
   */
  private parseExpiry(expiry: string): number {
    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match) return 7 * 24 * 60 * 60 * 1000; // default 7d
    const value = parseInt(match[1], 10);
    const unit = match[2] as 's' | 'm' | 'h' | 'd';
    const multipliers: Record<string, number> = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000,
    };
    return value * multipliers[unit];
  }

  private verifyTempToken(
    token: string,
    purpose: string,
  ): { sub: string; purpose: string; [key: string]: unknown } {
    try {
      const payload = this.jwtService.verify<{
        sub: string;
        purpose: string;
        [key: string]: unknown;
      }>(token);
      if (payload.purpose !== purpose) {
        throw new UnauthorizedException('Invalid token purpose');
      }
      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  /**
   * NI2: Check new password against last 5 passwords in history.
   * Throws ConflictException if the new password matches any recent hash.
   */
  private async checkPasswordHistory(userId: string, newPassword: string) {
    const recentPasswords = await this.passwordHistoryRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 5,
    });

    for (const entry of recentPasswords) {
      const isReused = await bcrypt.compare(newPassword, entry.passwordHash);
      if (isReused) {
        throw new ConflictException(
          'This password was recently used. Please choose a different password.',
        );
      }
    }
  }

  /**
   * NC2: Validate CSRF state parameter for Entra ID OAuth flow.
   * Checks cache and deletes state nonce after validation.
   */
  async validateEntraState(state: string): Promise<void> {
    const cacheKey = `entra:state:${state}`;
    const stored = await this.cacheManager.get(cacheKey);
    if (!stored) {
      throw new UnauthorizedException('Invalid or expired OAuth state');
    }
    await this.cacheManager.del(cacheKey);
  }
}

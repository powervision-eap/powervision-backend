import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  NotFoundException,
  Inject,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, DataSource, IsNull } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { OtpService } from '../otp/otp.service';
import { AuditService } from '../audit/audit.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { EntraIdStrategy } from './strategies/entra-id.strategy';
import { RegisterDto, UpdateSelfDto, ProfileResponseDto } from './dto';
import {
  User,
  PasswordResetToken,
  UserSession,
  PasswordHistory,
  Role,
  AuditLog,
} from '@/database/entities';
import { RolePermission, flagsToLegacyLevel } from '@/database/entities/role-permission.entity';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly MAX_DAILY_RESET_REQUESTS = 5;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly otpService: OtpService,
    private readonly auditService: AuditService,
    private readonly azureEmailService: AzureEmailService,
    private readonly azureBlobService: AzureBlobService,
    private readonly entraIdStrategy: EntraIdStrategy,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    @InjectRepository(PasswordResetToken)
    private readonly resetTokenRepository: Repository<PasswordResetToken>,
    @InjectRepository(PasswordHistory)
    private readonly passwordHistoryRepository: Repository<PasswordHistory>,
    @Inject(CACHE_MANAGER)
    private readonly cacheManager: Cache,
  ) {}

  async validateUser(
    email: string,
    password: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<Omit<User, 'passwordHash'> | null> {
    const user = await this.usersService.findByEmail(email);

    if (!user) {
      return null;
    }

    // Check if account is deactivated — throw (not null) so the HTTP layer
    // can surface a specific error message instead of a generic "bad credentials" response.
    if (!user.isActive) {
      await this.auditService.log({
        action: 'LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        ipAddress,
        userAgent,
        newValue: { reason: 'account_deactivated' },
      });
      throw new UnauthorizedException(
        'Your account has been deactivated. Please contact your administrator.',
      );
    }

    // Check if account is currently locked
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.auditService.log({
        action: 'LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        ipAddress,
        userAgent,
        newValue: { reason: 'account_locked', lockedUntil: user.lockedUntil },
      });
      throw new UnauthorizedException(
        'Your account has been temporarily locked due to multiple failed login attempts. Please try again in 15 minutes or reset your password.',
      );
    }

    // Reset failed attempts if lockout period has expired
    if (user.lockedUntil && user.lockedUntil <= new Date()) {
      await this.usersService.update(
        user.id,
        { failedLoginAttempts: 0, lockedUntil: null },
        user.id,
      );
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      await this.auditService.log({
        action: 'LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        ipAddress,
        userAgent,
        newValue: { reason: 'invalid_password', failedAttempts: user.failedLoginAttempts + 1 },
      });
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

  async validateResetToken(token: string): Promise<{ valid: boolean }> {
    const tokenPrefix = token.substring(0, 16);
    const resetToken = await this.resetTokenRepository.findOne({
      where: { tokenPrefix, isUsed: false, expiresAt: MoreThan(new Date()) },
    });
    if (!resetToken) return { valid: false };
    const isValid = await bcrypt.compare(token, resetToken.tokenHash);
    return { valid: isValid };
  }

  async register(dto: RegisterDto, ipAddress?: string, userAgent?: string) {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('Email already exists');
    }

    // Find the default role (Regular_User for new registrations via public signup)
    const defaultRole = await this.dataSource.getRepository(Role).findOne({
      where: { name: 'Regular_User' },
      select: ['id', 'name'],
    });

    const user = await this.usersService.create(
      {
        ...dto,
        role: defaultRole?.name || 'Regular_User', // Keep string for backward compat
        roleId: defaultRole?.id || undefined,
      },
      null,
    );

    // USER_REGISTERED is emitted *before* issueTokens() — this ordering is intentional.
    // SOC 2 / audit trail: account creation is a distinct security event from the subsequent
    // session creation produced by issueTokens(). If issueTokens() later throws (e.g. a DB
    // write failure), the USER_REGISTERED entry will already be persisted — which is correct,
    // because the account genuinely exists and a future login will generate its own audit event.
    // Do NOT reorder these calls.
    await this.auditService.log({
      action: 'USER_REGISTERED',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ipAddress,
      userAgent,
    });

    // Gate: self-registered users get Regular_User which has cmsAccess=false.
    // Without this check the endpoint would issue CMS tokens to mobile-only roles,
    // bypassing the assertCmsAccess guard that login() enforces.
    await this.assertCmsAccess(user, ipAddress, userAgent);

    return this.issueTokens(user, ipAddress, userAgent);
  }

  async login(user: User, ipAddress?: string, userAgent?: string) {
    // Gate: only users whose role grants cmsAccess may log into the web CMS.
    // Mobile-only roles (e.g. Regular_User with cmsAccess=false) must use the mobile app.
    await this.assertCmsAccess(user, ipAddress, userAgent);

    // Skip OTP when SKIP_OTP=true — opt-in flag for local dev without email service.
    // Never set this in staging or prod ConfigMaps.
    if (this.configService.get<boolean>('app.skipOtp')) {
      await this.auditService.log({
        action: 'LOGIN',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        ipAddress,
        userAgent,
      });

      // Even when OTP is skipped, first-login password-change is still required.
      // verifyMfa() normally handles this gate, but when SKIP_OTP=true that
      // function is never called, leaving isFirstLogin=true users with full
      // tokens — their profile then traps them in a redirect loop on the frontend.
      if (user.isFirstLogin) {
        const tempToken = this.jwtService.sign(
          { sub: user.id, purpose: 'password_change' },
          { expiresIn: '30m' },
        );
        return { requiresPasswordChange: true, tempToken };
      }

      return this.issueTokens(user, ipAddress, userAgent);
    }

    // Option A: OTP required on EVERY login (regardless of mfa_enabled flag)
    const tempToken = this.jwtService.sign({ sub: user.id, purpose: 'mfa' }, { expiresIn: '10m' });

    await this.otpService.generate(user.id, 'login_mfa', user.email);

    await this.auditService.log({
      action: 'LOGIN_MFA_REQUIRED',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ipAddress,
      userAgent,
    });

    return { requiresMfa: true, tempToken };
  }

  async verifyMfa(tempToken: string, code: string, ipAddress?: string, userAgent?: string) {
    const payload = this.verifyTempToken(tempToken, 'mfa');

    await this.otpService.verify(payload.sub, code, 'login_mfa');

    const user = await this.usersService.findById(payload.sub);

    await this.auditService.log({
      action: 'LOGIN_MFA_VERIFIED',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ipAddress,
      userAgent,
    });

    // After MFA, still check first login
    if (user.isFirstLogin) {
      const newTempToken = this.jwtService.sign(
        { sub: user.id, purpose: 'password_change' },
        { expiresIn: '30m' },
      );
      return { requiresPasswordChange: true, tempToken: newTempToken };
    }

    return this.issueTokens(user, ipAddress, userAgent);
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

  async forgotPassword(email: string, ipAddress?: string, userAgent?: string) {
    const user = await this.usersService.findByEmail(email);

    // Always return success to prevent email enumeration
    if (!user) {
      return { message: 'If the email exists, a reset link has been sent.' };
    }

    /**
     * Sprint 1 Req 3.2: Daily rate limiting (max 5 requests per day)
     *
     * Security Strategy:
     * - Intentionally counts ALL tokens created in last 24 hours (including used/expired)
     * - This prevents abuse scenarios like repeatedly requesting resets to spam email
     * - Anti-enumeration: Always return generic success message (see below)
     *
     * Rationale:
     * - If we only counted unused tokens, an attacker could bypass the limit by
     *   using each token immediately and requesting a new one
     * - Counting all tokens enforces a true daily limit per user account
     *
     * @see Sprint 1 Req 3.2 for compliance requirements
     */
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    // Count ALL tokens (used and unused) created in last 24 hours to prevent abuse
    const recentTokensCount = await this.resetTokenRepository.count({
      where: {
        userId: user.id,
        createdAt: MoreThan(oneDayAgo), // MoreThan filters tokens created after oneDayAgo
      },
    });

    if (recentTokensCount >= this.MAX_DAILY_RESET_REQUESTS) {
      this.logger.warn(
        `Password reset rate limit exceeded for user ${user.id} (email: ${this.maskEmail(email)})`,
      );
      // Still return generic success message (anti-enumeration)
      return { message: 'If the email exists, a reset link has been sent.' };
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
      // Password reset token expires in 1 hour.
      // OWASP recommendation for healthcare environments; aligns with SOC 2 Type II
      // and HIPAA guidelines. Short window minimises exposure if a reset link is
      // intercepted or leaked. Do NOT extend without a security/compliance review.
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    await this.resetTokenRepository.save(resetToken);

    // Send reset link email with proper error handling
    try {
      await this.azureEmailService.sendPasswordResetEmail(user.email, rawToken);
    } catch (error) {
      this.logger.error('Failed to send password reset email', {
        email: this.maskEmail(email),
        error: error instanceof Error ? error.message : String(error),
      });
      // Non-fatal — token is saved; user can retry
      // Still return generic success message
    }

    await this.auditService.log({
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ipAddress,
      userAgent,
    });

    return {
      message: 'If the email exists, a reset link has been sent.',
    };
  }

  async resetPassword(token: string, newPassword: string, ipAddress?: string, userAgent?: string) {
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

    // TC-4.6 / NI2: The current hash is archived AFTER this check, so it would
    // not be caught by checkPasswordHistory alone. Guard against reusing the
    // current (or temp) password explicitly before the history check.
    if (user.passwordHash) {
      const isSameAsCurrent = await bcrypt.compare(newPassword, user.passwordHash);
      if (isSameAsCurrent) {
        throw new ConflictException(
          'This password was recently used. Please choose a different password.',
        );
      }
    }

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
      ipAddress,
      userAgent,
    });

    return { message: 'Password reset successful. Please login with your new password.' };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const user = await this.usersService.findByIdWithSecrets(userId);

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    // TC-4.6 / NI2: Guard against reusing the current password (not yet in history).
    const isSameAsCurrent = await bcrypt.compare(newPassword, user.passwordHash);
    if (isSameAsCurrent) {
      throw new ConflictException(
        'This password was recently used. Please choose a different password.',
      );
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
      ipAddress,
      userAgent,
    });

    return { message: 'Password changed successfully.' };
  }

  async setInitialPassword(
    tempToken: string,
    newPassword: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const payload = this.verifyTempToken(tempToken, 'password_change');
    const user = await this.usersService.findByIdWithSecrets(payload.sub);

    // TC-4.6 / NI2: Guard against reusing the temp/initial password.
    // The current hash is archived AFTER this check, so it would not be caught
    // by checkPasswordHistory alone — compare explicitly before the history check.
    if (user.passwordHash) {
      const isSameAsCurrent = await bcrypt.compare(newPassword, user.passwordHash);
      if (isSameAsCurrent) {
        throw new ConflictException(
          'This password was recently used. Please choose a different password.',
        );
      }
    }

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
      ipAddress,
      userAgent,
    });

    // Re-fetch updated user so issueTokens returns isFirstLogin: false
    const updatedUser = await this.usersService.findByIdWithSecrets(user.id);
    return this.issueTokens(updatedUser, ipAddress, userAgent);
  }

  async refreshToken(token: string, ipAddress?: string, userAgent?: string) {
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

      // GAP-001: Reject refresh attempts from deactivated accounts. The access
      // token may still be valid for up to 15 min after deactivation — blocking
      // refresh here ensures the session cannot silently extend.
      if (!user.isActive) {
        throw new UnauthorizedException(
          'Your account has been deactivated. Please contact your administrator.',
        );
      }

      // Req 9.7 — Single-session enforcement applies across all tabs.
      // When the active tab refreshes its token, the old session is revoked and a new one is
      // issued. Other open tabs will be forcibly logged out the next time they attempt to
      // refresh their access token (typically within 15 min when it expires), because their
      // refresh token is now stale.
      return this.issueTokens(user, ipAddress, userAgent);
    } catch (error) {
      // Re-throw deactivation and other specific auth errors as-is so the
      // caller receives the correct message (e.g. "Your account has been
      // deactivated") instead of the generic "Invalid refresh token" fallback.
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(userId: string, ipAddress?: string, userAgent?: string) {
    // Get the user's refresh token before nullifying it
    const user = await this.usersService.findByIdWithSecrets(userId);

    // Blacklist the refresh token if it exists (stored value is already SHA-256 hash)
    // Note: Cache blacklist is a secondary safeguard; DB is the source of truth
    if (user.refreshToken) {
      const blacklistKey = `blacklist:refresh:${user.refreshToken}`;

      // TTL = 7 days (refresh token expiry) in milliseconds
      const ttl = 7 * 24 * 60 * 60 * 1000;
      await this.cacheManager.set(blacklistKey, '1', ttl);
    }

    // Atomic DB writes: nullify refresh token and revoke all sessions in a transaction
    // to prevent partial state where token is cleared but sessions remain active
    await this.dataSource.transaction(async (manager) => {
      await manager.update(User, { id: userId }, { refreshToken: null });
      await manager.update(UserSession, { userId, isRevoked: false }, { isRevoked: true });
    });

    await this.auditService.log({
      action: 'LOGOUT',
      entityType: 'user',
      entityId: userId,
      actorId: userId,
      ipAddress,
      userAgent,
    });

    return { message: 'Logged out successfully' };
  }

  async getProfile(userId: string) {
    // Single query with JOIN to avoid N+1 issue (called on every page load via /api/auth/me)
    const user = await this.dataSource.getRepository(User).findOne({
      where: { id: userId, deletedAt: IsNull() },
      relations: ['roleEntity'],
    });

    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    // Build role data from joined entity
    let roleData: ProfileResponseDto['roleEntity'] = null;
    if (user.roleEntity) {
      roleData = {
        name: user.roleEntity.name,
        displayName: user.roleEntity.displayName,
        adminAccess: user.roleEntity.adminAccess,
        cmsAccess: user.roleEntity.cmsAccess,
        mobileAccess: user.roleEntity.mobileAccess,
        permissionsVersion: user.roleEntity.permissionsVersion?.getTime() ?? Date.now(),
      };
    }

    // Explicit allowlist — only permitted fields returned. Any new User column must be
    // consciously added to ProfileResponseDto to appear here (safe-by-default).
    const dto = new ProfileResponseDto();
    dto.id = user.id;
    dto.email = user.email;
    dto.firstName = user.firstName;
    dto.lastName = user.lastName;
    dto.role = user.role;
    dto.roleId = user.roleId;
    dto.isActive = user.isActive;
    dto.isFirstLogin = user.isFirstLogin;
    dto.mfaEnabled = user.mfaEnabled; // intentionally included — user sees own MFA status
    dto.passwordChangedAt = user.passwordChangedAt;
    dto.avatarUrl = user.avatarUrl;
    dto.createdAt = user.createdAt;
    dto.updatedAt = user.updatedAt;
    dto.isProvider = user.isProvider ?? false;
    dto.isHrPoc = user.isHrPoc ?? false;
    dto.accountId = user.accountId ?? null;
    dto.roleEntity = roleData;

    // Load module permissions for SSR layout guards (assertPermission).
    // Admin users bypass permission checks entirely, but we include the map
    // for all roles so the frontend can show/hide UI elements consistently.
    dto.modulePermissions = {};
    if (user.roleId) {
      const permissions = await this.dataSource
        .getRepository(RolePermission)
        .find({ where: { roleId: user.roleId }, order: { module: 'ASC' } });

      for (const p of permissions) {
        dto.modulePermissions[p.module] = {
          canNavigate: p.canNavigate,
          canRead: p.canRead,
          canCreate: p.canCreate,
          canUpdate: p.canUpdate,
          canDelete: p.canDelete,
          accessLevel: flagsToLegacyLevel(p),
        };
      }
    }

    return dto;
  }

  async getLoginHistory(
    userId: string,
    page: number = 1,
    limit: number = 20,
  ): Promise<{
    data: Array<{
      id: string;
      action: string;
      device: string;
      location: string;
      ip: string;
      timestamp: string;
      status: 'success' | 'failed' | 'info';
    }>;
    meta: { total: number; hasNext: boolean };
    summary: { totalLogins: number; failedAttempts: number; uniqueLocations: number };
  }> {
    const loginActions = [
      'LOGIN',
      'LOGIN_MFA_REQUIRED',
      'LOGIN_MFA_VERIFIED',
      'LOGIN_ENTRA_ID',
      'LOGOUT',
      'ACCOUNT_LOCKED',
    ];

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const qb = this.dataSource
      .getRepository(AuditLog)
      .createQueryBuilder('log')
      .where('log.actorId = :userId', { userId })
      .andWhere('log.action IN (:...actions)', { actions: loginActions })
      .andWhere('log.createdAt >= :since', { since: thirtyDaysAgo })
      .orderBy('log.createdAt', 'DESC');

    // Cap page size to prevent large row fetches (DoS mitigation)
    const safeLimit = Math.min(limit, 100);

    const total = await qb.getCount();
    const logs = await qb
      .skip((page - 1) * safeLimit)
      .take(safeLimit)
      .getMany();

    const data = logs.map((log) => ({
      id: log.id,
      action: this.humanizeAction(log.action),
      device: this.parseDevice(log.userAgent),
      location: 'Unknown', // Geo-IP not implemented yet
      ip: log.ipAddress || 'Unknown',
      timestamp: log.createdAt.toISOString(),
      status: this.deriveStatus(log.action),
    }));

    // Compute summary with a single SQL round-trip (avoids loading all rows into memory)
    const summaryResult = await this.dataSource
      .getRepository(AuditLog)
      .createQueryBuilder('log')
      .select(
        "SUM(CASE WHEN log.action IN ('LOGIN', 'LOGIN_MFA_VERIFIED', 'LOGIN_ENTRA_ID') THEN 1 ELSE 0 END)",
        'totalLogins',
      )
      // failedAttempts counts ACCOUNT_LOCKED events (one lock-out event per threshold breach,
      // not the raw number of wrong-password attempts before the lock triggered).
      .addSelect("SUM(CASE WHEN log.action = 'ACCOUNT_LOCKED' THEN 1 ELSE 0 END)", 'failedAttempts')
      .addSelect('COUNT(DISTINCT log.ipAddress)', 'uniqueLocations')
      .where('log.actorId = :userId', { userId })
      .andWhere('log.action IN (:...actions)', { actions: loginActions })
      .andWhere('log.createdAt >= :since', { since: thirtyDaysAgo })
      .getRawOne<{ totalLogins: string; failedAttempts: string; uniqueLocations: string }>();

    return {
      data,
      meta: { total, hasNext: page * safeLimit < total },
      summary: {
        totalLogins: parseInt(summaryResult?.totalLogins ?? '0', 10),
        failedAttempts: parseInt(summaryResult?.failedAttempts ?? '0', 10),
        uniqueLocations: parseInt(summaryResult?.uniqueLocations ?? '0', 10),
      },
    };
  }

  async updateProfile(userId: string, dto: UpdateSelfDto, ipAddress?: string, userAgent?: string) {
    const user = await this.usersService.findById(userId);
    const oldValue = { firstName: user.firstName, lastName: user.lastName };

    // Only update fields that are actually provided
    const updateData: Partial<{ firstName: string; lastName: string }> = {};
    if (dto.firstName !== undefined) updateData.firstName = dto.firstName;
    if (dto.lastName !== undefined) updateData.lastName = dto.lastName;

    if (Object.keys(updateData).length === 0) {
      return this.getProfile(userId);
    }

    await this.usersService.update(userId, updateData, userId);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'user',
      entityId: userId,
      actorId: userId,
      oldValue,
      newValue: updateData,
      ipAddress,
      userAgent,
    });

    // Invalidate the GET /auth/profile cache so the next fetchUser call
    // returns the freshly-saved name rather than a 5-minute stale response
    // from the global CacheInterceptor.
    try {
      await this.cacheManager.del('/auth/profile');
    } catch {
      // Cache invalidation is non-critical — the data is already in the DB
    }

    return this.getProfile(userId);
  }

  // --- Profile Photo ---

  async uploadProfilePhoto(
    userId: string,
    fileBuffer: Buffer,
    filename: string,
    mimetype: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ avatarUrl: string }> {
    // Validate MIME type server-side (defense in depth)
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/gif'];
    if (!allowedMimeTypes.includes(mimetype)) {
      throw new BadRequestException('Invalid file type. Only JPEG, PNG, and GIF are allowed.');
    }

    // Validate file size (2MB max)
    const MAX_SIZE = 2 * 1024 * 1024;
    if (fileBuffer.length > MAX_SIZE) {
      throw new BadRequestException('File too large. Maximum size is 2MB.');
    }

    const user = await this.usersService.findById(userId);
    const oldAvatarUrl = user.avatarUrl ?? null;

    // Generate unique filename: {userId}-{timestamp}.{ext} for the user-photos container
    const ext = (filename.split('.').pop() || 'jpg').toLowerCase();
    const safeName = `${userId}-${Date.now()}.${ext}`;
    const avatarUrl = await this.azureBlobService.uploadFile(
      safeName,
      fileBuffer,
      'user-photos',
      mimetype,
    );

    // Delete old avatar blob if one existed (ignore errors — blob may already be gone)
    if (oldAvatarUrl) {
      const oldBlobName = oldAvatarUrl.split('/').pop() ?? '';
      if (oldBlobName) {
        try {
          await this.azureBlobService.deleteFile(oldBlobName, 'user-photos');
        } catch {
          /* non-fatal */
        }
      }
    }

    await this.usersService.update(userId, { avatarUrl }, userId);

    // Defensive cache invalidation — matches updateProfile() for consistency.
    // @NoCache() on GET /auth/profile already prevents URL-key caching, but
    // clearing the key symmetrically keeps the two methods consistent for
    // future cache strategy changes.
    try {
      await this.cacheManager.del('/auth/profile');
    } catch {
      // Cache invalidation is non-critical — the data is already in the DB
    }

    await this.auditService.log({
      action: 'PROFILE_PHOTO_UPLOADED',
      entityType: 'user',
      entityId: userId,
      actorId: userId,
      oldValue: { avatarUrl: oldAvatarUrl },
      newValue: { avatarUrl },
      ipAddress,
      userAgent,
    });

    return { avatarUrl };
  }

  async deleteProfilePhoto(
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ message: string }> {
    const user = await this.usersService.findById(userId);

    if (!user.avatarUrl) {
      return { message: 'No profile photo to remove' };
    }

    const oldAvatarUrl = user.avatarUrl;

    // Delete blob (ignore errors — blob may already be gone)
    const oldBlobName = oldAvatarUrl.split('/').pop() ?? '';
    if (oldBlobName) {
      try {
        await this.azureBlobService.deleteFile(oldBlobName, 'user-photos');
      } catch {
        /* non-fatal */
      }
    }

    await this.usersService.update(userId, { avatarUrl: null }, userId);

    // Defensive cache invalidation — matches updateProfile() for consistency.
    try {
      await this.cacheManager.del('/auth/profile');
    } catch {
      // Cache invalidation is non-critical — the data is already in the DB
    }

    await this.auditService.log({
      action: 'PROFILE_PHOTO_DELETED',
      entityType: 'user',
      entityId: userId,
      actorId: userId,
      oldValue: { avatarUrl: oldAvatarUrl },
      newValue: { avatarUrl: null },
      ipAddress,
      userAgent,
    });

    return { message: 'Profile photo removed' };
  }

  // --- Entra ID (CMS Staff SSO) ---

  async getEntraLoginUrl(): Promise<{ url: string }> {
    if (!this.entraIdStrategy.isConfigured()) {
      throw new BadRequestException('Entra ID SSO is not configured');
    }
    const url = await this.entraIdStrategy.getAuthorizationUrl();
    return { url };
  }

  async handleEntraCallback(code: string, ipAddress?: string, userAgent?: string) {
    const entraUser = await this.entraIdStrategy.exchangeCode(code);

    // Find or create user by Entra ID
    let user = await this.usersService.findByEmail(entraUser.email);

    if (!user) {
      // Auto-create CMS staff user from Entra ID
      const nameParts = entraUser.name.split(' ');

      // Look up default role for SSO-provisioned users
      const defaultRole = await this.dataSource.getRepository(Role).findOne({
        where: { name: 'Regular_User' },
        select: ['id', 'name'],
      });

      if (!defaultRole) {
        this.logger.error('Regular_User role not found in database during Entra ID auto-provision');
        throw new BadRequestException('System configuration error: default role missing');
      }

      user = await this.usersService.create(
        {
          email: entraUser.email,
          password: crypto.randomBytes(32).toString('hex'), // random password — SSO only
          firstName: nameParts[0] || entraUser.preferred_username,
          lastName: nameParts.slice(1).join(' ') || '',
          role: defaultRole.name,
          roleId: defaultRole.id,
        },
        null,
      );
    }

    // Link Entra ID if not yet linked
    if (!user.entraId) {
      await this.usersService.update(user.id, { entraId: entraUser.oid }, user.id);
    }

    // GAP-007: Block deactivated accounts from SSO login — Entra ID authenticates
    // the identity, but account status is authoritative in PowerVision's DB.
    if (!user.isActive) {
      await this.auditService.log({
        action: 'LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        ipAddress,
        userAgent,
        newValue: { reason: 'account_deactivated' },
      });
      throw new UnauthorizedException(
        'Your account has been deactivated. Please contact your administrator.',
      );
    }

    // Gate: SSO-provisioned users must also have cmsAccess to reach the web portal.
    await this.assertCmsAccess(user, ipAddress, userAgent);

    await this.auditService.log({
      action: 'LOGIN_ENTRA_ID',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ipAddress,
      userAgent,
    });

    return this.issueTokens(user, ipAddress, userAgent);
  }

  // --- Private helpers ---

  private humanizeAction(action: string): string {
    const map: Record<string, string> = {
      LOGIN: 'Successful Login',
      LOGIN_MFA_REQUIRED: 'MFA Code Sent',
      LOGIN_MFA_VERIFIED: 'MFA Verified — Login Complete',
      LOGIN_ENTRA_ID: 'SSO Login (Entra ID)',
      LOGOUT: 'Logged Out',
      ACCOUNT_LOCKED: 'Account Locked',
    };
    return map[action] || action;
  }

  private parseDevice(userAgent: string | null): string {
    if (!userAgent) return 'Unknown Device';
    if (
      userAgent.includes('Mobile') ||
      userAgent.includes('Android') ||
      userAgent.includes('iPhone')
    )
      return 'Mobile Browser';
    if (userAgent.includes('Edg/')) return 'Edge Desktop'; // Chromium-based Edge (e.g. Edg/120)
    if (userAgent.includes('Edge')) return 'Edge Desktop'; // Legacy EdgeHTML
    if (userAgent.includes('Chrome')) return 'Chrome Desktop';
    if (userAgent.includes('Firefox')) return 'Firefox Desktop';
    if (userAgent.includes('Safari')) return 'Safari Desktop';
    return 'Desktop Browser';
  }

  private deriveStatus(action: string): 'success' | 'failed' | 'info' {
    if (['LOGIN', 'LOGIN_MFA_VERIFIED', 'LOGIN_ENTRA_ID'].includes(action)) return 'success';
    if (['ACCOUNT_LOCKED'].includes(action)) return 'failed';
    return 'info';
  }

  private async issueTokens(user: User, ipAddress?: string, userAgent?: string) {
    // Fetch role entity to get actual role name and platform flags
    const roleEntity = user.roleId
      ? await this.dataSource.getRepository(Role).findOne({
          where: { id: user.roleId },
          select: [
            'name',
            'displayName',
            'adminAccess',
            'cmsAccess',
            'mobileAccess',
            'permissionsVersion',
          ],
        })
      : null;

    // Generate the session ID before signing — it is embedded as jti in the access
    // token so SessionActivityGuard can verify this exact token against this exact
    // session row, rather than just checking whether any active session exists for
    // the user (which would let a revoked browser pass if another browser is logged in).
    const sessionId = crypto.randomUUID();

    const payload = {
      sub: user.id,
      email: user.email,
      role: roleEntity?.name || user.role, // Use role entity name (PascalCase)
      roleId: user.roleId,
      adminAccess: roleEntity?.adminAccess || false,
      cmsAccess: roleEntity?.cmsAccess || false,
      mobileAccess: roleEntity?.mobileAccess || false,
      permissionsVersion: roleEntity?.permissionsVersion?.getTime() ?? Date.now(),
      accountId: user.accountId ?? null, // Company scoping for employee/POC users
      jti: sessionId,
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('app.jwtAccessExpiry'),
    });
    const refreshToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('app.jwtRefreshExpiry'),
    });

    // NC1: Hash refresh token with SHA-256 before DB storage
    const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    // Create a session record so the SessionActivityGuard can track inactivity
    const refreshExpiry = this.configService.get<string>('app.jwtRefreshExpiry') || '7d';
    const expiresMs = this.parseExpiry(refreshExpiry);

    // Req 9.7: Single session enforcement — revoke all existing active sessions for this user,
    // then create the new one atomically so a partial failure never leaves the user locked out.
    // updateRefreshToken is also inside this transaction to guarantee atomicity: if the session
    // save fails and rolls back, the users.refresh_token column is also rolled back, preventing
    // a state where the hash is stored in the user row but no matching active session exists
    // (which would leave the user effectively locked out with an unresolvable token mismatch).
    await this.dataSource.transaction(async (manager) => {
      await manager.update(User, { id: user.id }, { refreshToken: refreshTokenHash });
      await manager.update(UserSession, { userId: user.id, isRevoked: false }, { isRevoked: true });
      await manager.save(
        manager.create(UserSession, {
          id: sessionId,
          userId: user.id,
          refreshTokenHash,
          lastActivityAt: new Date(),
          expiresAt: new Date(Date.now() + expiresMs),
        }),
      );
    });

    await this.auditService.log({
      action: 'LOGIN',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
      ipAddress,
      userAgent,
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
        // Additive: include roleEntity so non-OTP login path can set permissionsVersion
        // immediately (without waiting for the subsequent fetchUser() call).
        // Existing clients that don't parse this field are unaffected.
        ...(roleEntity && user.roleId
          ? {
              roleEntity: {
                id: user.roleId,
                name: roleEntity.name,
                displayName: roleEntity.displayName,
                adminAccess: roleEntity.adminAccess,
                cmsAccess: roleEntity.cmsAccess,
                mobileAccess: roleEntity.mobileAccess,
                // Use getTime() to serialise as a numeric ms-epoch value, consistent
                // with getProfile() (line ~560) and the JWT payload. Without this the
                // raw Date object would be JSON-serialised as an ISO string, causing a
                // type mismatch with User.roleEntity.permissionsVersion: number.
                permissionsVersion: roleEntity.permissionsVersion?.getTime() ?? Date.now(),
              },
            }
          : {}),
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

  /**
   * CMS access gate — throws UnauthorizedException if the user's role has
   * cmsAccess=false (mobile-only roles must use the mobile app, not the web portal).
   *
   * Only blocks when a roleEntity is found AND cmsAccess is explicitly false.
   * Users with no roleId (pre-RBAC legacy accounts) pass through for backward
   * compatibility — those accounts should be migrated to a role with cmsAccess=true.
   *
   * Called from both login() (password auth) and handleEntraCallback() (SSO auth).
   */
  private async assertCmsAccess(user: User, ipAddress?: string, userAgent?: string): Promise<void> {
    const roleEntity = user.roleId
      ? await this.dataSource.getRepository(Role).findOne({
          where: { id: user.roleId },
          select: ['cmsAccess'],
        })
      : null;

    if (roleEntity !== null && roleEntity.cmsAccess === false) {
      await this.auditService.log({
        action: 'LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
        ipAddress,
        userAgent,
        newValue: { reason: 'cms_access_denied' },
      });
      throw new UnauthorizedException(
        'Your account does not have access to the web portal. Please use the mobile app.',
      );
    }
  }

  /**
   * Mask email address for PII compliance in logs.
   * Example: john.doe@example.com → j***@example.com
   * Example: a@example.com → ***@example.com (single char)
   * Example: ab@example.com → ***@example.com (two chars)
   */
  private maskEmail(email: string): string {
    const [localPart, domain] = email.split('@');
    if (!localPart || !domain) return '***';
    if (localPart.length <= 2) {
      return `***@${domain}`;
    }
    const masked = localPart.charAt(0) + '***';
    return `${masked}@${domain}`;
  }
}

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IS_PUBLIC_KEY, JwtPayload } from '@/common/decorators';
import { User, UserSession } from '@/database/entities';
import { SettingsService, SessionTimeoutConfig } from '@/modules/settings/settings.service';

interface RequestWithUser {
  user?: JwtPayload & { purpose?: string };
}

/**
 * Session inactivity timeout guard — role-aware, configurable via SettingsService.
 *
 * - Admin users (adminAccess=true in JWT) use adminTimeoutMinutes from system_settings.
 * - All other users use defaultTimeoutMinutes from system_settings.
 * - Settings are cached for 60 seconds to avoid a DB hit on every request.
 * - Falls back to hardcoded 15 / 30 min defaults if SettingsService is unreachable.
 *
 * Skips @Public() routes and temp-token requests (MFA, password change).
 */
@Injectable()
export class SessionActivityGuard implements CanActivate {
  private static readonly CACHE_TTL_MS = 60_000; // 60 seconds

  private readonly logger = new Logger(SessionActivityGuard.name);
  private cachedConfig: SessionTimeoutConfig | null = null;
  private cacheExpiresAt = 0;

  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(UserSession)
    private readonly sessionRepository: Repository<UserSession>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly settingsService: SettingsService,
  ) {}

  private async getTimeoutConfig(): Promise<SessionTimeoutConfig> {
    const now = Date.now();
    if (this.cachedConfig && now < this.cacheExpiresAt) {
      return this.cachedConfig;
    }
    try {
      const config = await this.settingsService.getSessionTimeoutConfig();
      this.cachedConfig = config;
      this.cacheExpiresAt = now + SessionActivityGuard.CACHE_TTL_MS;
      return config;
    } catch {
      // DB unreachable — use hardcoded fallbacks matching the DB seed values.
      // These are deliberately conservative: 15 min admin / 30 min default.
      // The brief cache (CACHE_TTL_MS) prevents every request from hitting a
      // failed DB query, and the values are IDENTICAL to the seed — so the
      // security posture is unchanged during a brief DB outage.
      this.logger.warn(
        '[SessionActivity] SettingsService unavailable, using fallback timeouts: admin=15min, default=30min',
      );
      const fallback: SessionTimeoutConfig = {
        adminTimeoutMinutes: 15,
        defaultTimeoutMinutes: 30,
      };
      this.cachedConfig = fallback;
      this.cacheExpiresAt = now + SessionActivityGuard.CACHE_TTL_MS;
      return fallback;
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    // Let JwtAuthGuard handle missing user
    if (!user?.sub) {
      return true;
    }

    // Skip for temp tokens (MFA, password change)
    if (user.purpose) {
      return true;
    }

    // Look up the exact session this token was issued for via jti.
    // Tokens issued before this change lack jti — fall back to the old
    // "any active session" check so existing sessions survive the deploy.
    const session = user.jti
      ? await this.sessionRepository.findOne({
          where: { id: user.jti, userId: user.sub, isRevoked: false },
        })
      : await this.sessionRepository.findOne({
          where: { userId: user.sub, isRevoked: false },
          order: { lastActivityAt: 'DESC' },
        });

    if (!session) {
      // No matching active session — either this exact session was revoked by a
      // concurrent login from another browser/device, or it was forcibly ended.
      // Distinct message so the frontend shows a specific security warning.
      throw new UnauthorizedException('Session revoked by concurrent login');
    }

    // GAP-005: Re-validate account status on every authenticated request.
    // A deactivated user's access token (valid up to 15 min) must be rejected
    // immediately — not just at next refresh. Primary key lookup is fast and
    // the guard already performs a DB read for the session.
    const liveUser = await this.userRepository.findOne({
      where: { id: user.sub },
      select: ['id', 'isActive'],
    });

    if (!liveUser || !liveUser.isActive) {
      await this.sessionRepository.update(session.id, { isRevoked: true });
      throw new UnauthorizedException(
        'Your account has been deactivated. Please contact your administrator.',
      );
    }

    const config = await this.getTimeoutConfig();
    const timeoutMs = user.adminAccess
      ? config.adminTimeoutMinutes * 60 * 1000
      : config.defaultTimeoutMinutes * 60 * 1000;

    const elapsed = Date.now() - session.lastActivityAt.getTime();
    if (elapsed > timeoutMs) {
      await this.sessionRepository.update(session.id, { isRevoked: true });
      throw new UnauthorizedException('Session expired due to inactivity');
    }

    // Update last activity timestamp
    await this.sessionRepository.update(session.id, {
      lastActivityAt: new Date(),
    });

    return true;
  }
}

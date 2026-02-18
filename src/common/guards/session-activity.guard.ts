import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IS_PUBLIC_KEY, JwtPayload } from '@/common/decorators';
import { UserSession } from '@/database/entities';

interface RequestWithUser {
  user?: JwtPayload & { purpose?: string };
}

/**
 * Session inactivity timeout guard (30 minutes)
 * Checks lastActivityAt on the user's most recent active session.
 * Skips @Public() routes and temp-token requests (MFA, password change).
 */
@Injectable()
export class SessionActivityGuard implements CanActivate {
  private static readonly INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(UserSession)
    private readonly sessionRepository: Repository<UserSession>,
  ) {}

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

    const session = await this.sessionRepository.findOne({
      where: { userId: user.sub, isRevoked: false },
      order: { lastActivityAt: 'DESC' },
    });

    if (!session) {
      throw new UnauthorizedException('Session expired due to inactivity');
    }

    const elapsed = Date.now() - session.lastActivityAt.getTime();
    if (elapsed > SessionActivityGuard.INACTIVITY_TIMEOUT_MS) {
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

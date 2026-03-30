import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Custom throttle guard that uses user ID for authenticated users
 * Falls back to IP address for unauthenticated users.
 * Disabled in test environment so e2e tests aren't rate-limited.
 */
@Injectable()
export class ThrottleBehindLoginGuard extends ThrottlerGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (process.env.NODE_ENV === 'test') {
      return true;
    }
    return super.canActivate(context);
  }

  protected getTracker(req: Record<string, unknown>): Promise<string> {
    const user = req.user as { sub?: string } | undefined;
    const ip = req.ip as string | undefined;
    return Promise.resolve(user?.sub || ip || 'unknown');
  }
}

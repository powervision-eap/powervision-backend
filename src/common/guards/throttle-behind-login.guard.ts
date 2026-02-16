import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Custom throttle guard that uses user ID for authenticated users
 * Falls back to IP address for unauthenticated users
 */
@Injectable()
export class ThrottleBehindLoginGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, unknown>): Promise<string> {
    const user = req.user as { sub?: string } | undefined;
    const ip = req.ip as string | undefined;
    return Promise.resolve(user?.sub || ip || 'unknown');
  }
}

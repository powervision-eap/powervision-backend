import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Custom throttle guard that uses user ID for authenticated users
 * Falls back to IP address for unauthenticated users
 */
@Injectable()
export class ThrottleBehindLoginGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, any>): Promise<string> {
    // Use user ID if authenticated, otherwise use IP
    return Promise.resolve(req.user?.sub || req.ip);
  }
}

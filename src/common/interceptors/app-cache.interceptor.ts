import { Injectable, ExecutionContext } from '@nestjs/common';
import { CacheInterceptor } from '@nestjs/cache-manager';
import { NO_CACHE_KEY } from '../decorators/no-cache.decorator';

/**
 * AppCacheInterceptor — extends NestJS's CacheInterceptor to honour @NoCache().
 *
 * The base CacheInterceptor uses the request URL as the cache key for GET requests.
 * This works fine for truly public/shared data (roles list, settings), but is
 * WRONG for user-scoped endpoints like GET /auth/profile — every authenticated
 * user hits the same URL, so the first user's response would be served to all
 * subsequent users until the TTL expires.
 *
 * Routes decorated with @NoCache() return `undefined` from trackBy(), which
 * instructs the base class to bypass the cache entirely for that handler.
 *
 * Registered as APP_INTERCEPTOR in app.module.ts in place of CacheInterceptor.
 */
@Injectable()
export class AppCacheInterceptor extends CacheInterceptor {
  protected override trackBy(context: ExecutionContext): string | undefined {
    const skipCache = this.reflector.get<boolean>(NO_CACHE_KEY, context.getHandler());
    if (skipCache) return undefined;
    return super.trackBy(context);
  }
}

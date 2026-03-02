import { SetMetadata } from '@nestjs/common';

/**
 * @NoCache() — opt a specific GET route handler out of the global CacheInterceptor.
 *
 * Use on any endpoint where:
 *  - The response is user-specific (e.g. GET /auth/profile): the default
 *    URL-based cache key is shared across ALL users, which means User B could
 *    receive User A's cached profile if they both hit the endpoint within the TTL.
 *  - The data changes frequently and staleness is unacceptable (e.g. user list
 *    after a role change).
 *
 * The AppCacheInterceptor checks this metadata and returns `undefined` from
 * `trackBy()`, which tells the base CacheInterceptor to skip caching entirely.
 */
export const NO_CACHE_KEY = 'NO_CACHE';
export const NoCache = () => SetMetadata(NO_CACHE_KEY, true);

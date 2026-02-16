import { Module, Global } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { redisStore } from 'cache-manager-ioredis-yet';

/**
 * Redis module - Global cache + BullMQ connection
 * Single Responsibility: Provides Redis connectivity for caching and job queues
 *
 * Uses Azure Cache for Redis in production (port 6380 with TLS)
 */
@Global()
@Module({
  imports: [
    // Cache store backed by Redis
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        // Validate required Redis config
        const host = configService.get<string>('redis.host');
        const port = configService.get<number>('redis.port');
        if (!host || !port) {
          throw new Error('Redis configuration incomplete: REDIS_HOST and REDIS_PORT are required');
        }

        return {
          store: await redisStore({
            host,
            port,
            password: configService.get<string>('redis.password'),
            tls: configService.get<boolean>('redis.tls')
              ? { rejectUnauthorized: configService.get<string>('app.nodeEnv') === 'production' }
              : undefined,
            db: configService.get<number>('redis.db'),
            // Reconnection strategy with exponential backoff (max 3 retries)
            retryStrategy: (times: number) => {
              if (times > 3) {
                // Stop retrying after 3 attempts
                return null;
              }
              // Exponential backoff: 2^times * 100ms (100ms, 200ms, 400ms, 800ms)
              const delay = Math.min(Math.pow(2, times) * 100, 3000);
              return delay;
            },
          }),
          ttl: 5 * 60 * 1000, // 5 minutes default TTL
        };
      },
    }),

    // BullMQ connection (shared Redis)
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        // Validate required Redis config
        const host = configService.get<string>('redis.host');
        const port = configService.get<number>('redis.port');
        if (!host || !port) {
          throw new Error('Redis configuration incomplete: REDIS_HOST and REDIS_PORT are required');
        }

        return {
          connection: {
            host,
            port,
            password: configService.get<string>('redis.password'),
            tls: configService.get<boolean>('redis.tls')
              ? { rejectUnauthorized: configService.get<string>('app.nodeEnv') === 'production' }
              : undefined,
            maxRetriesPerRequest: null, // Required for BullMQ workers
            enableReadyCheck: false, // Required for Azure Redis
          },
        };
      },
    }),
  ],
  exports: [CacheModule, BullModule],
})
export class RedisModule {}

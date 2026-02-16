import { Module, Global, Logger } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { redisStore } from 'cache-manager-ioredis-yet';

/**
 * Redis module - Global cache + BullMQ connection
 * Single Responsibility: Provides Redis connectivity for caching and job queues
 *
 * When REDIS_HOST is not set, falls back to in-memory cache (no BullMQ queues).
 * Uses Azure Cache for Redis in production (port 6380 with TLS).
 */
@Global()
@Module({
  imports: [
    // Cache store — Redis when available, in-memory fallback
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        const enabled = configService.get<boolean>('redis.enabled');
        const host = configService.get<string>('redis.host');
        const port = configService.get<number>('redis.port');

        if (!enabled || !host) {
          new Logger('RedisModule').warn(
            'REDIS_HOST not set — using in-memory cache (no BullMQ queues)',
          );
          return { ttl: 5 * 60 * 1000 };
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
            retryStrategy: (times: number) => {
              if (times > 3) {
                return null;
              }
              const delay = Math.min(Math.pow(2, times) * 100, 3000);
              return delay;
            },
          }),
          ttl: 5 * 60 * 1000,
        };
      },
    }),

    // BullMQ connection — only when Redis is available
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const enabled = configService.get<boolean>('redis.enabled');
        const host = configService.get<string>('redis.host');
        const port = configService.get<number>('redis.port');

        if (!enabled || !host) {
          // Return a dummy connection that won't be used
          // BullMQ queues will fail silently without Redis
          return {
            connection: {
              host: 'localhost',
              port: 6379,
              maxRetriesPerRequest: 0,
              retryStrategy: () => null,
              lazyConnect: true,
            },
          };
        }

        return {
          connection: {
            host,
            port,
            password: configService.get<string>('redis.password'),
            tls: configService.get<boolean>('redis.tls')
              ? { rejectUnauthorized: configService.get<string>('app.nodeEnv') === 'production' }
              : undefined,
            maxRetriesPerRequest: null,
            enableReadyCheck: false,
          },
        };
      },
    }),
  ],
  exports: [CacheModule, BullModule],
})
export class RedisModule {}

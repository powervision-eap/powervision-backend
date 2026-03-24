import { Module, Global, Logger, DynamicModule } from '@nestjs/common';
import { CacheModule, CacheModuleOptions } from '@nestjs/cache-manager';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { getQueueToken } from '@nestjs/bullmq';
import KeyvRedis from '@keyv/redis';

/** All BullMQ queue definitions used across the app */
const BULL_QUEUES = [
  {
    name: 'email',
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential' as const, delay: 60_000 }, // 1m → 2m → 4m → 8m → 16m (handles ACS 429 rate limits)
      removeOnComplete: 100,
      removeOnFail: 500,
    },
  },
  {
    name: 'notification',
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential' as const, delay: 1000 },
      removeOnComplete: 100,
      removeOnFail: 500,
    },
  },
  { name: 'import', defaultJobOptions: { attempts: 1, removeOnComplete: 50, removeOnFail: 100 } },
  {
    name: 'report',
    defaultJobOptions: {
      attempts: 2,
      backoff: { type: 'exponential' as const, delay: 5000 },
      removeOnComplete: 50,
      removeOnFail: 100,
    },
  },
  {
    name: 'scheduled',
    defaultJobOptions: {
      attempts: 2,
      backoff: { type: 'fixed' as const, delay: 10000 },
      removeOnComplete: 10,
      removeOnFail: 50,
    },
  },
];
const QUEUE_NAMES = BULL_QUEUES.map((q) => q.name);

/**
 * Whether Redis is available. Read from process.env at module load time
 * because this runs before the NestJS DI container initializes.
 * This is an accepted exception to the "no direct process.env" rule.
 * The value is consistent with redis.config.ts which reads the same env var.
 */
export const REDIS_ENABLED = !!process.env.REDIS_HOST;

/** No-op Queue stub for when Redis is disabled */
function createNullQueue(name: string) {
  const logger = new Logger(`NullQueue:${name}`);
  return {
    name,
    add: (jobName: string) => {
      logger.warn(`Job "${jobName}" dropped — Queue "${name}" unavailable (Redis disabled)`);
      return Promise.resolve(undefined);
    },
    addBulk: (jobs: Array<{ name: string }>) => {
      logger.warn(`${jobs.length} job(s) dropped — Queue "${name}" unavailable (Redis disabled)`);
      return Promise.resolve([]);
    },
    getJobCounts: () => Promise.resolve({}),
    upsertJobScheduler: () => Promise.resolve({}),
    getRepeatableJobs: () => Promise.resolve([]),
    removeRepeatableByKey: () => Promise.resolve(),
    obliterate: () => Promise.resolve(),
    close: () => Promise.resolve(),
    on: () => ({}),
  };
}

/**
 * Redis module - Global cache + BullMQ connection
 * Single Responsibility: Provides Redis connectivity for caching and job queues
 *
 * When REDIS_HOST is not set, falls back to in-memory cache and provides
 * no-op Queue stubs so @InjectQueue() still resolves (but jobs are dropped).
 * Uses Azure Cache for Redis in production (port 6380 with TLS).
 */
@Global()
@Module({})
export class RedisModule {
  static forRoot(): DynamicModule {
    const logger = new Logger('RedisModule');

    const cacheModule = CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): CacheModuleOptions => {
        const host = configService.get<string>('redis.host');
        const port = configService.get<number>('redis.port');

        if (!REDIS_ENABLED || !host) {
          logger.warn('REDIS_HOST not set — using in-memory cache');
          return { ttl: 5 * 60 * 1000 };
        }

        const password = configService.get<string>('redis.password');
        const useTls = configService.get<boolean>('redis.tls');
        const protocol = useTls ? 'rediss' : 'redis';
        const auth = password ? `:${password}@` : '';
        const url = `${protocol}://${auth}${host}:${port}`;

        return {
          stores: new KeyvRedis(url),
          ttl: 5 * 60 * 1000,
        };
      },
    });

    if (REDIS_ENABLED) {
      return {
        module: RedisModule,
        global: true,
        imports: [
          cacheModule,
          BullModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => ({
              connection: {
                host: configService.get<string>('redis.host'),
                port: configService.get<number>('redis.port'),
                password: configService.get<string>('redis.password'),
                tls: configService.get<boolean>('redis.tls')
                  ? {
                      rejectUnauthorized: configService.get<string>('app.nodeEnv') === 'production',
                    }
                  : undefined,
                maxRetriesPerRequest: null,
                enableReadyCheck: false,
              },
            }),
          }),
          // Register all queues globally so @InjectQueue() resolves in any module
          BullModule.registerQueue(...BULL_QUEUES),
        ],
        exports: [CacheModule, BullModule],
      };
    }

    // Redis disabled — provide null queue stubs for DI resolution
    logger.warn('BullMQ disabled — background queues will drop jobs silently');
    const nullProviders = QUEUE_NAMES.map((name) => ({
      provide: getQueueToken(name),
      useValue: createNullQueue(name),
    }));

    return {
      module: RedisModule,
      global: true,
      imports: [cacheModule],
      providers: nullProviders,
      exports: [CacheModule, ...nullProviders.map((p) => p.provide)],
    };
  }
}

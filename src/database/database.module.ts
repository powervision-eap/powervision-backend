import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ALL_ENTITIES } from './entities';

/**
 * Database module - Global TypeORM setup
 * Single Responsibility: Provides database connection only
 *
 * @Global decorator makes this available throughout the app
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        // Validate required database config
        const host = configService.get<string>('database.host');
        const database = configService.get<string>('database.database');
        if (!host || !database) {
          throw new Error('Database configuration incomplete: DB_HOST and DB_NAME are required');
        }

        return {
          type: 'postgres',
          host,
          port: configService.get<number>('database.port'),
          database,
          username: configService.get<string>('database.username'),
          password: configService.get<string>('database.password'),
          entities: ALL_ENTITIES,
          synchronize:
            (configService.get<string>('app.nodeEnv') === 'development' ||
              configService.get<string>('app.nodeEnv') === 'test') &&
            process.env.TYPEORM_SYNCHRONIZE === 'true',
          logging:
            configService.get<string>('app.nodeEnv') === 'development'
              ? ['error', 'warn', 'migration']
              : false,
          ssl: configService.get<boolean>('database.ssl')
            ? {
                rejectUnauthorized: configService.get<string>('app.nodeEnv') === 'production',
              }
            : false,

          // ✅ CONNECTION POOLING (Azure Best Practice #1)
          // Reuses connections instead of creating new ones per request
          extra: {
            max: configService.get<number>('database.pool.max'), // Maximum pool size (default: 20)
            min: configService.get<number>('database.pool.min'), // Minimum pool size (default: 5)
            idleTimeoutMillis: configService.get<number>('database.pool.idleTimeoutMillis'), // Close idle connections after timeout
            connectionTimeoutMillis: configService.get<number>(
              'database.pool.connectionTimeoutMillis',
            ), // Timeout for acquiring connection
          },
        };
      },
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}

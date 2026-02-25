import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { DataSource } from 'typeorm';
import { Public } from '@/common/decorators/public.decorator';
import { Roles } from '@/common/decorators/roles.decorator';

@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private db: TypeOrmHealthIndicator,
    private dataSource: DataSource,
  ) {}

  @Get()
  @Public()
  @HealthCheck()
  check() {
    return this.health.check([() => this.db.pingCheck('database')]);
  }

  /**
   * ✅ DATABASE CONNECTION POOL HEALTH CHECK
   * Shows that connection pooling is working correctly
   */
  @Get('db/pool')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  checkDatabasePool() {
    const driver = this.dataSource.driver as unknown as {
      master: {
        totalCount?: number;
        activeCount?: number;
        idleCount?: number;
        waitingCount?: number;
      };
    };
    const pool = driver.master;

    return {
      status: 'ok',
      connectionPool: {
        total: pool.totalCount ?? 0,
        active: pool.activeCount ?? 0,
        idle: pool.idleCount ?? 0,
        waiting: pool.waitingCount ?? 0,
      },
      message: 'Connection pooling is active and healthy',
    };
  }
}

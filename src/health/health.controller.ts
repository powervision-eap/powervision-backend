import { Controller, Get, Inject, HttpStatus, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cache } from 'cache-manager';
import { FastifyReply } from 'fastify';
import { Public } from '@/common/decorators';

interface HealthStatus {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  version: string;
  uptime: number;
  checks?: {
    database?: 'up' | 'down';
    redis?: 'up' | 'down';
    queue?: 'up' | 'down';
  };
}

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  private readonly startTime = Date.now();
  private readonly version: string;

  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    @InjectQueue('email') private readonly emailQueue: Queue,
  ) {
    this.version = this.configService.get<string>('app.version') || '0.1.0';
  }

  /**
   * Basic health check - used by AKS liveness probe
   */
  @Get()
  @ApiOperation({ summary: 'Basic health check' })
  @ApiResponse({ status: 200, description: 'Service is healthy' })
  health(): HealthStatus {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: this.version,
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
    };
  }

  /**
   * Readiness check - used by AKS readiness probe
   * Verifies database, Redis, and BullMQ queue connections
   */
  @Get('ready')
  @ApiOperation({ summary: 'Readiness check with dependency status' })
  @ApiResponse({ status: 200, description: 'Service is ready' })
  @ApiResponse({ status: 503, description: 'Service is not ready' })
  async ready(@Res() reply: FastifyReply): Promise<void> {
    const checks: { database: 'up' | 'down'; redis: 'up' | 'down'; queue: 'up' | 'down' } = {
      database: 'down',
      redis: 'down',
      queue: 'down',
    };

    // Check PostgreSQL
    try {
      await this.dataSource.query('SELECT 1');
      checks.database = 'up';
    } catch {
      checks.database = 'down';
    }

    // Check Redis
    try {
      await this.cacheManager.set('health:ping', 'pong', 5000);
      const val = await this.cacheManager.get('health:ping');
      checks.redis = val === 'pong' ? 'up' : 'down';
    } catch {
      checks.redis = 'down';
    }

    // Check BullMQ queue (uses Redis connection)
    try {
      await this.emailQueue.getJobCounts();
      checks.queue = 'up';
    } catch {
      checks.queue = 'down';
    }

    const allHealthy = Object.values(checks).every((s) => s === 'up');
    const status: HealthStatus = {
      status: allHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      version: this.version,
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      checks,
    };

    await reply.status(allHealthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).send(status);
  }

  /**
   * Detailed health check - for monitoring dashboards
   */
  @Get('details')
  @ApiOperation({ summary: 'Detailed health information' })
  details() {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: this.version,
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      environment: this.configService.get<string>('app.nodeEnv'),
      memory: {
        used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
        unit: 'MB',
      },
      cpu: process.cpuUsage(),
    };
  }
}
